import { analyse, toItem } from './planner.js';
import { capture, TYPES } from './capture.js';
import { backupName, extensionMessage, toIcs } from './exporters.js';
import { emptyState, load, newId, readState, save, taskProblems } from './store.js';
import { SAMPLE_TEXT, sampleState } from './sample.js';
import { clockToMin, DAY, fmtClock, fmtDay, fmtDur, fmtWhen, localNow, parseLocal, toLocal, WEEKDAYS } from './time.js';

const $ = (id) => document.getElementById(id);
const loaded = load(localStorage);
let state = loaded.state;
const ui = { view: 'forecast', text: '', result: null };

const now = () => state.clock ?? localNow();
const nameOf = (task) => (task.course ? `${task.course}: ${task.title}` : task.title);
const points = (n) => (n > 0 && n < 0.1 ? 'under 0.1' : n.toFixed(1));

/** Builds an element. Text always goes in as text, never as HTML. */
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key !== 'value') el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  if ('value' in props) el.value = props.value; // after children, so <select> works
  return el;
}
const button = (label, onclick, extra = {}) => h('button', { type: 'button', onclick, ...extra }, label);
const field = (label, input, hint) => h('label', {}, label, hint && h('small', {}, hint), input);

function say(text) { $('status').textContent = text; }

function commit(message, change) {
  change();
  try {
    save(localStorage, state);
    say(message);
  } catch {
    say('This browser refused to save. Export a backup from My week before closing the page.');
  }
  render();
  $('main').focus({ preventScroll: true });
}

function show(view) {
  ui.view = view;
  say('');
  render();
  $('main').focus();
  window.scrollTo(0, 0);
}

function download(name, type, text) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------- dialogs ----------

/** `read` returns a list of problems, or an empty list after saving. */
function openDialog(title, body, submitLabel, read) {
  const dialog = $('dialog');
  const errors = h('div', { class: 'errors', role: 'alert' });
  const form = h('form', {
    novalidate: true,
    onsubmit: (event) => {
      event.preventDefault();
      const problems = read(new FormData(form));
      if (problems.length) errors.replaceChildren(...problems.map((p) => h('p', {}, p)));
    },
  },
  h('h2', { id: 'dialog-title' }, title), body, errors,
  h('div', { class: 'row' },
    submitLabel && h('button', { class: 'primary' }, submitLabel),
    button(submitLabel ? 'Cancel' : 'Close', () => dialog.close())));
  dialog.replaceChildren(form);
  dialog.showModal();
}

function taskDialog(task, onSave) {
  const input = (name, type, extra = {}) => h('input', { name, type, value: task[name], ...extra });
  openDialog(task.title ? 'Edit task' : 'Add a task', h('div', { class: 'fields' },
    field('Title', input('title', 'text', { maxlength: 200 })),
    field('Course', input('course', 'text', { maxlength: 60 })),
    field('Type', h('select', { name: 'type', value: task.type },
      Object.entries(TYPES).map(([key, t]) => h('option', { value: key }, t.label)))),
    field('Due', input('due', 'datetime-local')),
    field('Weight', input('weight', 'number', { min: 0, max: 100, step: 'any' }), '% of the course grade'),
    field('Effort', input('estimate', 'number', { min: 5, max: 6000 }), 'your guess, in minutes')),
  'Save task', (data) => {
    const text = (key) => String(data.get(key)).trim();
    const num = (key) => (text(key) === '' ? NaN : Number(text(key)));
    const next = {
      title: text('title'), course: text('course'), type: text('type'), due: text('due'),
      weight: num('weight'), estimate: num('estimate'),
    };
    const problems = taskProblems(next);
    if (!problems.length) {
      $('dialog').close();
      onSave(next);
    }
    return problems;
  });
}

const addTask = (fields) => state.tasks.push({
  id: newId(), title: fields.title, course: fields.course, type: fields.type, due: fields.due,
  weight: fields.weight, estimate: fields.estimate, done: 0, trim: 0, status: 'open',
});

function logDialog(task, minutes, finished) {
  openDialog(`Log work on ${nameOf(task)}`, h('div', { class: 'fields' },
    field('Minutes worked', h('input', { name: 'minutes', type: 'number', min: 0, max: 1440, value: minutes }),
      `${fmtDur(task.done)} logged so far`),
    h('label', {}, h('input', { name: 'finished', type: 'checkbox', checked: finished }), 'This task is finished')),
  'Save', (data) => {
    const worked = Number(data.get('minutes') || 0);
    if (!Number.isInteger(worked) || worked < 0 || worked > 1440) return ['Enter whole minutes from 0 to 1440.'];
    $('dialog').close();
    commit(data.has('finished') ? 'Finished. Your plan is updated.' : 'Logged. Your plan is updated.', () => {
      task.done += worked;
      if (state.timer?.taskId === task.id) state.timer = null;
      if (data.has('finished')) {
        task.status = 'done';
        // A task that was cut short says nothing about how long the full one takes.
        if (task.done > 0 && task.trim === 0) {
          state.logs.push({ taskId: task.id, type: task.type, estimate: task.estimate, actual: task.done });
        }
      }
    });
    return [];
  });
}

function messageDialog(option, tightest) {
  const text = h('textarea', { 'aria-label': 'Message', rows: 14 });
  const write = (language) => { text.value = extensionMessage(option, tightest, now(), language); };
  write('en');
  openDialog('Draft an extension request', h('div', {},
    h('p', { class: 'muted' }, 'Fill in the brackets, then copy it into your own email. KelasKu does not send anything.'),
    h('div', { class: 'fields' }, field('Language', h('select', { onchange: (e) => write(e.target.value) },
      h('option', { value: 'en' }, 'English'), h('option', { value: 'id' }, 'Bahasa Indonesia')))),
    text,
    h('p', { class: 'row' }, button('Copy text', async (event) => {
      try {
        await navigator.clipboard.writeText(text.value);
        event.target.textContent = 'Copied';
      } catch {
        text.select();
        event.target.textContent = 'Press Ctrl+C to copy';
      }
    }))), null, () => []);
}

// ---------- forecast ----------

function startTimer(task) {
  commit(`Timer started for ${nameOf(task)}.`, () => { state.timer = { taskId: task.id, startedAt: Date.now() }; });
}

/** Joins blocks of one task that are separated only by a short break. */
function sessions(blocks) {
  const out = [];
  for (const b of blocks) {
    const last = out[out.length - 1];
    if (last && last.task === b.task && b.start - last.end <= state.settings.rest) {
      last.end = b.end;
      last.minutes += b.end - b.start;
    } else out.push({ task: b.task, start: b.start, end: b.end, minutes: b.end - b.start });
  }
  return out;
}

function fixCards(a) {
  const cards = [];
  if (a.cuts.length) {
    cards.push(h('div', { class: 'fix' },
      h('h3', {}, 'Cut the work that costs least'),
      h('ul', {}, a.cuts.map((c) => h('li', {}, h('strong', {}, nameOf(c.item.task)), h('br'),
        `Do ${fmtDur(c.planned)} of the remaining ${fmtDur(c.item.remaining)}`))),
      h('p', {}, `Puts about ${points(a.lost)} grade points at risk. Working in deadline order would risk ${points(a.lostByDefault)}.`),
      button('Use this plan', () => commit('Plan accepted. You can restore full scope from Tasks.', () => {
        for (const c of a.cuts) c.item.task.trim += c.cut;
      }), { class: 'primary' })));
  }
  cards.push(h('div', { class: 'fix' },
    h('h3', {}, 'Ask for more time'),
    a.extensions.length
      ? h('ul', {}, a.extensions.slice(0, 3).map((o) => h('li', {}, h('strong', {}, nameOf(o.item.task)), h('br'),
        `${o.days} more day${o.days === 1 ? '' : 's'}, to ${fmtWhen(o.due)}`,
        h('div', { class: 'row' },
          button('Draft request', () => messageDialog(o, a.tightest)),
          button('It was granted', () => commit('Deadline moved. Your plan is updated.', () => { o.item.task.due = toLocal(o.due); }))))))
      : h('p', {}, 'No single extension of a week or less makes everything fit.')));
  cards.push(h('div', { class: 'fix' },
    h('h3', {}, 'Study longer each day'),
    a.dailyLimit === null
      ? h('p', {}, 'Longer days do not fix this. There is not enough free time in your study hours.')
      : h('p', {}, `Everything fits if your daily limit goes from ${fmtDur(state.settings.maxPerDay)} to ${fmtDur(a.dailyLimit)}.`),
    a.dailyLimit !== null && button('Raise my limit', () => commit('Daily limit raised. Your plan is updated.', () => {
      state.settings.maxPerDay = a.dailyLimit;
    }))));
  return cards;
}

function forecastView() {
  if (!state.tasks.some((t) => t.status === 'open')) {
    return [h('section', { class: 'hero' },
      h('h1', {}, state.tasks.length ? 'You have no open work.' : 'Does your week actually fit?'),
      h('p', {}, 'Add your deadlines and fixed commitments. KelasKu works out whether there is enough time, and what to do when there is not.'),
      h('div', { class: 'row next' },
        button('Paste deadlines', () => show('add'), { class: 'primary' }),
        button('Load a sample week', loadSample)))];
  }

  const a = analyse(state, now());
  const t = a.tightest;
  const next = a.blocks[0];
  const out = [h('section', { class: 'hero' },
    h('h1', {}, !t ? 'Your open work is past its deadline.'
      : a.feasible ? `Everything fits, with ${fmtDur(t.slack)} to spare.`
        : `You are ${fmtDur(t.slack)} short before ${fmtWhen(t.due)}.`),
    t && h('p', {}, `You have ${fmtDur(t.demand)} of work due by ${a.feasible ? fmtWhen(t.due) : 'then'} and ${fmtDur(t.capacity)} to do it in.`,
      a.feasible && ' This is your tightest deadline.'),
    next && !state.timer && h('div', { class: 'row next' },
      button(`Start ${nameOf(next.task)}`, () => startTimer(next.task), { class: 'primary' }),
      h('span', { class: 'muted' }, `Planned for ${fmtWhen(next.start)}`)))];

  if (a.overdue.length) {
    out.push(h('section', {}, h('h2', {}, 'Past the deadline'),
      h('p', { class: 'muted' }, 'These are not in the plan. Finish them, or give them a new date.'),
      a.overdue.map((i) => taskRow(i.task))));
  }
  if (!a.feasible) {
    out.push(h('section', {}, h('h2', {}, 'Ways to make it fit'),
      h('p', { class: 'muted' }, 'Pick one. Grade points assume marks are earned evenly across the work, so treat them as a guide.'),
      h('div', { class: 'fixes' }, fixCards(a))));
  }
  out.push(h('section', {}, h('h2', {}, 'The next seven days'),
    h('p', { class: 'muted' }, a.feasible ? 'Planned study against the time you have.' : 'This plan already leaves out the least costly work suggested above.'),
    a.days.map((d) => {
      const fill = h('i');
      fill.style.width = `${d.capacity ? (100 * d.planned) / d.capacity : 0}%`;
      return h('div', { class: 'day' },
        h('h3', {}, fmtDay(d.day * DAY)),
        h('div', {}, h('div', { class: 'meter', 'aria-hidden': 'true' }, fill),
          h('small', {}, d.capacity ? `${fmtDur(d.planned)} of ${fmtDur(d.capacity)}` : 'No study time left')),
        h('ul', {}, sessions(d.blocks).map((s) => h('li', { class: 'block' },
          h('time', {}, `${fmtClock(s.start)}–${fmtClock(s.end)}`), h('span', {}, nameOf(s.task)),
          h('span', { class: 'muted num' }, fmtDur(s.minutes))))));
    }),
    a.blocks.length > 0 && button('Export plan to calendar (.ics)', () => download('kelasku-plan.ics', 'text/calendar', toIcs(a.blocks)))));

  if (a.rows.length) {
    out.push(h('section', {}, h('h2', {}, 'Every deadline, checked'),
      h('p', { class: 'muted' }, 'All work due by each date, against all the study time before it.'),
      h('div', { class: 'scroll', tabindex: 0, role: 'group', 'aria-label': 'Deadline table' }, h('table', {},
        h('thead', {}, h('tr', {}, ['Deadline', 'Due then', 'Work by then', 'Time by then', 'Result'].map((x) => h('th', { scope: 'col' }, x)))),
        h('tbody', {}, a.rows.map((r) => h('tr', {},
          h('th', { scope: 'row' }, fmtWhen(r.due)),
          h('td', {}, r.items.map((i) => nameOf(i.task)).join(', ')),
          h('td', { class: 'num' }, fmtDur(r.demand)),
          h('td', { class: 'num' }, fmtDur(r.capacity)),
          h('td', { class: r.slack < 0 ? 'num short' : 'num' },
            h('span', { class: `mark ${r.slack < 0 ? 'bad' : 'ok'}`, 'aria-hidden': 'true' }, r.slack < 0 ? '!' : '✓'),
            `${fmtDur(r.slack)} ${r.slack < 0 ? 'short' : 'spare'}`))))))));
  }
  return out;
}

// ---------- add work ----------

function addView() {
  const area = h('textarea', { value: ui.text, oninput: (e) => { ui.text = e.target.value; } });
  const read = () => {
    ui.result = capture(ui.text, now());
    say(`Found ${ui.result.drafts.length} deadline${ui.result.drafts.length === 1 ? '' : 's'}.`);
    render();
  };
  const accept = (drafts) => commit(`Added ${drafts.length} task${drafts.length === 1 ? '' : 's'}.`, () => {
    drafts.forEach(addTask);
    ui.result.drafts = ui.result.drafts.filter((d) => !drafts.includes(d));
  });

  const out = [h('section', { class: 'hero' },
    h('h1', {}, 'Paste what you were given.'),
    h('p', {}, 'Syllabus lines or class-chat messages, in English or Indonesian. Check what was found before it joins your plan.')),
  h('section', {}, field('Text', area, 'One deadline per line'),
    h('div', { class: 'row' },
      button('Find deadlines', read, { class: 'primary' }),
      button('Use example text', () => { ui.text = SAMPLE_TEXT; read(); }),
      button('Add one by hand', () => taskDialog(
        { title: '', course: '', type: 'assignment', due: toLocal((Math.floor(now() / DAY) + 7) * DAY + 1439), weight: 5, estimate: 150 },
        (fields) => commit('Task added.', () => addTask(fields))))))];

  if (ui.result) {
    const { drafts, skipped } = ui.result;
    out.push(h('section', {}, h('h2', {}, drafts.length ? 'Check these' : 'Nothing left to check'),
      drafts.map((d) => h('div', { class: 'item' },
        h('div', {}, h('strong', {}, nameOf(d)),
          h('p', {}, `${TYPES[d.type].label}, due ${fmtWhen(parseLocal(d.due))}, ${d.weight}%, about ${fmtDur(d.estimate)}`),
          d.guessed.length > 0 && h('p', {}, `Not in the text, so assumed: ${d.guessed.join(', ')}.`),
          d.notes.map((n) => h('p', {}, `${n}.`)),
          h('p', { class: 'source' }, d.source)),
        h('div', { class: 'row' },
          button('Add', () => accept([d]), { 'aria-label': `Add ${nameOf(d)}` }),
          button('Edit', () => taskDialog(d, (fields) => { Object.assign(d, fields, { guessed: [], notes: [] }); render(); }), { 'aria-label': `Edit ${nameOf(d)}` }),
          button('Discard', () => { ui.result.drafts = drafts.filter((x) => x !== d); render(); }, { 'aria-label': `Discard ${nameOf(d)}` })))),
      drafts.length > 1 && button(`Add all ${drafts.length}`, () => accept([...drafts]), { class: 'primary' })));
    if (skipped.length) {
      out.push(h('section', {}, h('h2', {}, 'Lines not used'),
        skipped.map((s) => h('div', { class: 'item' }, h('div', {}, s.reason, h('p', { class: 'source' }, s.source))))));
    }
  }
  return out;
}

// ---------- tasks ----------

function taskRow(task) {
  const open = task.status === 'open';
  const item = toItem(task, state.logs);
  const label = (verb) => ({ 'aria-label': `${verb} ${nameOf(task)}` });
  return h('div', { class: 'item' },
    h('div', {}, h('strong', {}, nameOf(task)),
      h('p', { class: 'muted' }, `${TYPES[task.type].label}, due ${fmtWhen(item.due)}, ${task.weight}% of the grade`),
      h('p', {}, open ? `${fmtDur(item.remaining)} to plan, ${fmtDur(task.done)} logged` : `Finished after ${fmtDur(task.done)}`),
      open && item.evidence > 0 && item.total !== task.estimate && h('p', { class: 'muted' },
        `Your guess was ${fmtDur(task.estimate)}. Planned as ${fmtDur(item.total)}, based on ${item.evidence} finished ${TYPES[task.type].label.toLowerCase()} task${item.evidence === 1 ? '' : 's'}.`),
      open && task.trim > 0 && h('p', { class: 'muted' }, `Cut by ${fmtDur(task.trim)}.`)),
    h('div', { class: 'row' },
      open && !state.timer && button('Start timer', () => startTimer(task), label('Start timer for')),
      open && button('Log work', () => logDialog(task, 0, false), label('Log work on')),
      open && button('Finish', () => logDialog(task, 0, true), label('Finish')),
      open && task.trim > 0 && button('Restore full scope', () => commit('Full scope restored.', () => { task.trim = 0; }), label('Restore full scope of')),
      open && button('Edit', () => taskDialog(task, (fields) => commit('Task saved.', () => Object.assign(task, fields))), label('Edit')),
      !open && button('Reopen', () => commit('Task reopened.', () => {
        task.status = 'open';
        state.logs = state.logs.filter((l) => l.taskId !== task.id);
      }), label('Reopen')),
      button('Delete', () => {
        if (!confirm(`Delete "${nameOf(task)}"? This cannot be undone.`)) return;
        commit('Task deleted.', () => {
          state.tasks = state.tasks.filter((x) => x !== task);
          if (state.timer?.taskId === task.id) state.timer = null;
        });
      }, label('Delete'))));
}

function tasksView() {
  const sorted = [...state.tasks].sort((a, b) => a.due.localeCompare(b.due));
  const open = sorted.filter((t) => t.status === 'open');
  const done = sorted.filter((t) => t.status === 'done');
  return [
    h('section', { class: 'hero' }, h('h1', {}, open.length ? `${open.length} open task${open.length === 1 ? '' : 's'}` : 'No open tasks'),
      h('div', { class: 'row next' }, button('Add work', () => show('add'), { class: 'primary' }))),
    open.length > 0 && h('section', {}, h('h2', {}, 'Open'), open.map(taskRow)),
    done.length > 0 && h('section', {}, h('h2', {}, 'Finished'), done.map(taskRow)),
  ];
}

// ---------- my week ----------

function settingsForm() {
  const s = state.settings;
  const errors = h('div', { class: 'errors', role: 'alert' });
  const num = (name, min, max) => h('input', { name, type: 'number', min, max, value: s[name] });
  const form = h('form', {
    novalidate: true,
    onsubmit: (event) => {
      event.preventDefault();
      const d = new FormData(form);
      const next = {
        start: d.get('start'), end: d.get('end'),
        maxPerDay: Number(d.get('maxPerDay')), focus: Number(d.get('focus')), rest: d.get('rest') === '' ? NaN : Number(d.get('rest')),
      };
      try {
        readState({ ...emptyState(), settings: next });
      } catch {
        errors.textContent = 'Check the values: start before end, 30 to 720 minutes a day, focus 15 to 180, breaks 0 to 60.';
        return;
      }
      commit('Study hours saved.', () => { state.settings = next; });
    },
  }, h('div', { class: 'fields' },
    field('Earliest study', h('input', { name: 'start', type: 'time', value: s.start })),
    field('Latest study', h('input', { name: 'end', type: 'time', value: s.end })),
    field('Daily limit', num('maxPerDay', 30, 720), 'minutes'),
    field('Focus block', num('focus', 15, 180), 'minutes'),
    field('Break', num('rest', 0, 60), 'minutes')),
  errors, h('button', { class: 'primary' }, 'Save study hours'));
  return form;
}

function commitmentForm() {
  const errors = h('div', { class: 'errors', role: 'alert' });
  const form = h('form', {
    novalidate: true,
    onsubmit: (event) => {
      event.preventDefault();
      const d = new FormData(form);
      const c = { id: newId(), title: String(d.get('title')).trim(), day: Number(d.get('day')), start: d.get('start'), end: d.get('end') };
      const from = clockToMin(c.start);
      const to = clockToMin(c.end);
      if (!c.title || from === null || to === null || from >= to) {
        errors.textContent = 'Give it a name, and a start time that is before the end time.';
        return;
      }
      commit('Commitment added.', () => state.commitments.push(c));
    },
  }, h('div', { class: 'fields' },
    field('What', h('input', { name: 'title', type: 'text', maxlength: 100 })),
    field('Day', h('select', { name: 'day', value: '1' }, WEEKDAYS.map((w, i) => h('option', { value: i }, w)))),
    field('From', h('input', { name: 'start', type: 'time', value: '09:00' })),
    field('To', h('input', { name: 'end', type: 'time', value: '11:00' }))),
  errors, h('button', {}, 'Add commitment'));
  return form;
}

function loadSample() {
  if (state.tasks.length + state.commitments.length > 0
    && !confirm('Replace your current plan with the sample week? Export a backup first if you want to keep it.')) return;
  ui.view = 'forecast';
  ui.result = null;
  commit('Sample week loaded.', () => { state = sampleState(); });
}

function weekView() {
  const sorted = [...state.commitments].sort((a, b) => (a.day + 6) % 7 - (b.day + 6) % 7 || a.start.localeCompare(b.start));
  const importFile = async (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    try {
      const next = readState(JSON.parse(await file.text()));
      if (!confirm('Replace your current plan with this backup?')) return;
      commit('Backup restored.', () => { state = next; });
    } catch (error) {
      say(error instanceof SyntaxError ? 'That file is not valid JSON. Nothing was changed.' : `${error.message} Nothing was changed.`);
    }
  };
  return [
    h('section', { class: 'hero' }, h('h1', {}, 'When can you study?'),
      h('p', {}, 'Classes, work, commuting, family, prayer, sport. Whatever is fixed, the plan goes around it.')),
    h('section', {}, h('h2', {}, 'Study hours'), settingsForm()),
    h('section', {}, h('h2', {}, 'Fixed commitments'), commitmentForm(),
      sorted.map((c) => h('div', { class: 'item' },
        h('div', {}, h('strong', {}, c.title), h('p', { class: 'muted' }, `${WEEKDAYS[c.day]}, ${c.start}–${c.end}`)),
        button('Remove', () => commit('Commitment removed.', () => { state.commitments = state.commitments.filter((x) => x !== c); }),
          { 'aria-label': `Remove ${c.title} on ${WEEKDAYS[c.day]}` })))),
    h('section', {}, h('h2', {}, 'Your data'),
      h('p', { class: 'muted' }, 'Clearing your browser data also clears this plan, so keep a backup.'),
      h('div', { class: 'row' },
        button('Export backup', () => download(backupName(now()), 'application/json', JSON.stringify(state, null, 2))),
        h('label', { class: 'file' }, 'Restore backup', h('input', { type: 'file', accept: '.json,application/json', onchange: importFile })),
        button('Load sample week', loadSample),
        button('Delete everything', () => {
          if (confirm('Delete all tasks, commitments and history from this browser? This cannot be undone.')) {
            commit('Everything was deleted.', () => { state = emptyState(); });
          }
        }))),
  ];
}

// ---------- page ----------

function banner() {
  const out = [];
  if (loaded.error) out.push(h('div', { class: 'note alert' }, h('span', {}, loaded.error), button('Dismiss', () => { loaded.error = null; render(); })));
  if (state.clock !== null) {
    out.push(h('div', { class: 'note' }, h('span', {}, `Sample week. The clock is frozen at ${fmtWhen(state.clock)}.`),
      button('Start my own plan', () => {
        if (confirm('Clear the sample week and start with an empty plan?')) commit('Ready for your own plan.', () => { state = emptyState(); });
      })));
  }
  if (state.timer) {
    const task = state.tasks.find((t) => t.id === state.timer.taskId);
    const elapsed = () => Math.max(0, Math.round((Date.now() - state.timer.startedAt) / 60000));
    out.push(h('div', { class: 'note' }, h('span', {}, `Working on ${nameOf(task)}, ${fmtDur(elapsed())}`),
      h('div', { class: 'row' },
        button('Stop and log', () => logDialog(task, Math.min(1440, elapsed()), false), { class: 'primary' }),
        button('Discard timer', () => commit('Timer discarded.', () => { state.timer = null; })))));
  }
  return out;
}

const VIEWS = { forecast: forecastView, add: addView, tasks: tasksView, week: weekView };

function render() {
  for (const b of document.querySelectorAll('nav button')) {
    if (b.dataset.view === ui.view) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
  $('banner').replaceChildren(...banner());
  const main = $('main');
  const hadFocus = main.contains(document.activeElement);
  main.replaceChildren(...VIEWS[ui.view]().filter(Boolean));
  if (hadFocus) main.focus({ preventScroll: true }); // the focused control was replaced
}

for (const b of document.querySelectorAll('nav button')) b.addEventListener('click', () => show(b.dataset.view));

// Time passes: refresh the clock-driven parts without disturbing anyone typing.
setInterval(() => {
  if ($('dialog').open) return;
  const active = document.activeElement;
  const usingControl = active !== $('main') && $('main').contains(active);
  if (ui.view === 'forecast' && !usingControl) render();
  else $('banner').replaceChildren(...banner());
}, 60000);

render();
