import test from 'node:test';
import assert from 'node:assert/strict';
import { analyse, deadlineOrder, extensionOptions, fits, pointsLost, pressure, schedule, toItem, triage } from '../src/planner.js';
import { buildCells, capacityCurve, dayCells } from '../src/capacity.js';
import { factorFor } from '../src/calibration.js';
import { DEFAULT_SETTINGS } from '../src/store.js';
import { sampleState } from '../src/sample.js';
import { DAY, dayIndex, parseLocal, toLocal } from '../src/time.js';

const at = (text) => parseLocal(text);
const sum = (cells) => cells.reduce((s, c) => s + c.end - c.start, 0);

/** Small seeded generator, so a failing case can be reproduced. */
function random(seed) {
  let s = seed;
  return (n) => {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    return Math.floor((s / 0x80000000) * n);
  };
}

test('a day is split around commitments, breaks and the current time', () => {
  const commitments = [{ id: 'c', title: 'Class', day: 1, start: '10:00', end: '20:00' }];
  const monday = dayIndex(at('2027-01-11T00:00'));
  const cells = dayCells(monday, DEFAULT_SETTINGS, commitments, at('2027-01-11T08:58'));
  assert.deepEqual(cells.map((c) => [toLocal(c.start).slice(11), toLocal(c.end).slice(11)]), [['09:00', '09:50'], ['20:00', '20:50']]);
});

test('the daily limit caps study time, and overlapping commitments count once', () => {
  const day = dayIndex(at('2027-01-12T00:00'));
  assert.equal(sum(dayCells(day, DEFAULT_SETTINGS, [], 0)), 240);
  const overlapping = [
    { day: 2, start: '08:00', end: '18:00' },
    { day: 2, start: '09:00', end: '20:00' },
  ];
  assert.equal(sum(dayCells(day, DEFAULT_SETTINGS, overlapping, 0)), 50);
});

test('capacityCurve counts part of a cell when the deadline falls inside it', () => {
  const capAt = capacityCurve([{ start: 100, end: 150 }, { start: 160, end: 210 }]);
  assert.deepEqual([50, 100, 120, 155, 170, 999].map(capAt), [0, 0, 20, 50, 60, 100]);
});

test('estimates learn from finished work, cautiously', () => {
  const log = { type: 'essay', estimate: 200, actual: 300 };
  assert.deepEqual(factorFor('essay', []), { factor: 1, count: 0 });
  const one = factorFor('essay', [log]).factor;
  const three = factorFor('essay', [log, log, log]).factor;
  assert.ok(one > 1 && one < three && three < 1.5);
  assert.equal(factorFor('quiz', [log]).factor, 1);
});

test('the sample week is short by 2h 30m before the midterm', () => {
  const state = sampleState();
  const a = analyse(state, state.clock);
  assert.equal(a.feasible, false);
  assert.equal(toLocal(a.tightest.due), '2027-01-15T10:00');
  assert.deepEqual([a.tightest.demand, a.tightest.capacity, a.tightest.slack], [1120, 970, -150]);
  assert.deepEqual(a.rows.map((r) => r.slack), [480, 230, -150, 410, 770]);
});

test('the sample week offers the documented fixes', () => {
  const state = sampleState();
  const a = analyse(state, state.clock);
  assert.deepEqual(a.cuts.map((c) => [c.item.id, c.planned, c.cut]), [['t3', 30, 150]]);
  assert.equal(a.lost.toFixed(1), '4.2');
  assert.equal(a.lostByDefault.toFixed(1), '7.8');
  assert.deepEqual(a.extensions.map((o) => [o.item.id, o.days]), [['t3', 2], ['t2', 2], ['t1', 3]]);
  assert.equal(a.dailyLimit, 300);
});

test('each suggested fix, once applied, makes the sample week fit', () => {
  const cut = sampleState();
  for (const c of analyse(cut, cut.clock).cuts) c.item.task.trim += c.cut;
  assert.equal(analyse(cut, cut.clock).feasible, true);

  for (const { item, due } of analyse(sampleState(), sampleState().clock).extensions) {
    const moved = sampleState();
    moved.tasks.find((t) => t.id === item.id).due = toLocal(due);
    assert.equal(analyse(moved, moved.clock).feasible, true, item.id);
  }

  const longer = sampleState();
  longer.settings.maxPerDay = analyse(longer, longer.clock).dailyLimit;
  assert.equal(analyse(longer, longer.clock).feasible, true);
});

test('exams and quizzes are never suggested for an extension', () => {
  const state = sampleState();
  assert.ok(analyse(state, state.clock).extensions.every((o) => !['exam', 'quiz'].includes(o.item.task.type)));
});

test('planned blocks never overlap, clash with a commitment, or run past a deadline', () => {
  const state = sampleState();
  const a = analyse(state, state.clock);
  const free = buildCells(state.settings, state.commitments, state.clock, state.clock + 30 * DAY);
  let last = 0;
  for (const b of a.blocks) {
    assert.ok(b.start >= last && b.end > b.start);
    assert.ok(b.end <= at(b.task.due));
    assert.ok(free.some((c) => b.start >= c.start && b.end <= c.end));
    last = b.end;
  }
  const planned = a.blocks.reduce((s, b) => s + b.end - b.start, 0);
  assert.equal(planned, [...a.minutes.values()].reduce((x, y) => x + y, 0));
});

test('triage matches brute force, never loses to deadline order, and can be scheduled', () => {
  const rand = random(20270119);
  for (let round = 0; round < 300; round++) {
    const cells = Array.from({ length: 3 }, (_, i) => ({ start: i * 10, end: i * 10 + 1 + rand(4) }));
    const capAt = capacityCurve(cells);
    const items = Array.from({ length: 4 }, (_, i) => ({
      id: `i${i}`, task: { type: 'essay' }, due: 1 + rand(30), remaining: rand(6), density: (1 + rand(9)) / 10,
    }));
    const chosen = triage(items, capAt);

    let best = Infinity;
    const tryAll = (i, minutes) => {
      if (i === items.length) {
        const trimmed = items.map((x) => ({ ...x, remaining: minutes.get(x.id) }));
        if (fits(pressure(trimmed, capAt))) best = Math.min(best, pointsLost(items, minutes));
        return;
      }
      for (let m = 0; m <= items[i].remaining; m++) tryAll(i + 1, new Map(minutes).set(items[i].id, m));
    };
    tryAll(0, new Map());

    const lost = pointsLost(items, chosen);
    assert.ok(Math.abs(lost - best) < 1e-9, `round ${round}: greedy ${lost}, best ${best}`);
    assert.ok(lost <= pointsLost(items, deadlineOrder(items, capAt)) + 1e-9);

    const done = new Map(items.map((i) => [i.id, 0]));
    for (const b of schedule(items, chosen, cells)) {
      assert.ok(b.end <= items.find((i) => i.id === b.id).due);
      done.set(b.id, done.get(b.id) + b.end - b.start);
    }
    assert.deepEqual(done, chosen);
  }
});

test('extensionOptions returns nothing when no single extension is enough', () => {
  const capAt = () => 10;
  const items = ['a', 'b'].map((id) => ({ id, task: { type: 'essay', weight: 5 }, due: 100, remaining: 50, density: 1 }));
  assert.deepEqual(extensionOptions(items, capAt), []);
});

test('overdue work is reported, not planned, and an empty plan is fine', () => {
  const state = sampleState();
  state.tasks[0].due = '2027-01-10T23:59';
  const a = analyse(state, state.clock);
  assert.deepEqual(a.overdue.map((i) => i.id), ['t1']);
  assert.ok(a.blocks.every((b) => b.id !== 't1'));

  const empty = analyse({ ...sampleState(), tasks: [] }, sampleState().clock);
  assert.deepEqual([empty.feasible, empty.tightest, empty.blocks.length], [true, null, 0]);
});

test('an open task that has used up its estimate still gets time', () => {
  const task = { ...sampleState().tasks[0], done: 400 };
  assert.equal(toItem(task, []).remaining, 15);
});
