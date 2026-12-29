// Feasibility, triage and scheduling. Pure functions: same input, same plan.
import { DAY, ceil5, dayIndex, parseLocal } from './time.js';
import { buildCells, capacityCurve, dayCells } from './capacity.js';
import { factorFor } from './calibration.js';

const MAX_EXTENSION_DAYS = 7;
const MAX_DAILY_MINUTES = 720;
const MAX_HORIZON_DAYS = 400; // keeps a mistyped year from stalling the page
const FIXED_TYPES = new Set(['exam', 'quiz']); // sat at a set time, not handed in

/** Adds the numbers planning needs to a stored task. */
export function toItem(task, logs) {
  const { factor, count } = factorFor(task.type, logs);
  const total = ceil5(task.estimate * factor);
  // An open task that has used up its estimate still needs some time.
  const base = Math.max(15, total - task.done);
  return {
    id: task.id, task, factor, evidence: count, total,
    due: parseLocal(task.due),
    remaining: Math.max(0, base - task.trim),
    density: task.weight / total, // grade points per minute, assumed linear
  };
}

const byDue = (a, b) => a.due - b.due || b.density - a.density || (a.id < b.id ? -1 : 1);

/**
 * One row per deadline: work due by then against study time before then.
 * Every task can start now, so the week fits exactly when no row is short.
 */
export function pressure(items, capAt) {
  const rows = [];
  let demand = 0;
  for (const item of [...items].sort(byDue)) {
    demand += item.remaining;
    const last = rows[rows.length - 1];
    if (last && last.due === item.due) {
      last.demand = demand;
      last.slack = last.capacity - demand;
      last.items.push(item);
    } else {
      const capacity = capAt(item.due);
      rows.push({ due: item.due, demand, capacity, slack: capacity - demand, items: [item] });
    }
  }
  return rows;
}

export const fits = (rows) => rows.every((r) => r.slack >= 0);

/**
 * Chooses how many minutes each task gets so the fewest grade points are lost.
 * Taking tasks by points per minute, each as far as every later deadline
 * allows, is optimal here: the deadline limits are nested (a polymatroid).
 * tests/planner.test.js checks this against brute force.
 */
export function triage(items, capAt) {
  const dues = [...new Set(items.map((i) => i.due))].sort((a, b) => a - b);
  const room = new Map(dues.map((d) => [d, capAt(d)]));
  const minutes = new Map();
  const order = [...items].sort((a, b) => b.density - a.density || a.due - b.due || (a.id < b.id ? -1 : 1));
  for (const item of order) {
    const later = dues.filter((d) => d >= item.due);
    const give = Math.max(0, Math.min(item.remaining, ...later.map((d) => room.get(d))));
    for (const d of later) room.set(d, room.get(d) - give);
    minutes.set(item.id, give);
  }
  return minutes;
}

/** What happens by default: finish whatever is due first, then the next. */
export function deadlineOrder(items, capAt) {
  const minutes = new Map();
  let used = 0;
  for (const item of [...items].sort(byDue)) {
    const give = Math.max(0, Math.min(item.remaining, capAt(item.due) - used));
    used += give;
    minutes.set(item.id, give);
  }
  return minutes;
}

export const pointsLost = (items, minutes) =>
  items.reduce((sum, i) => sum + (i.remaining - minutes.get(i.id)) * i.density, 0);

/** Lays minutes into cells, earliest deadline first. */
export function schedule(items, minutes, cells) {
  const blocks = [];
  const queue = [...items].sort(byDue).map((i) => ({ item: i, left: minutes.get(i.id) })).filter((q) => q.left > 0);
  let q = 0;
  for (const cell of cells) {
    let t = cell.start;
    while (t < cell.end && q < queue.length) {
      const take = Math.min(cell.end - t, queue[q].left);
      blocks.push({ id: queue[q].item.id, task: queue[q].item.task, start: t, end: t + take });
      t += take;
      queue[q].left -= take;
      if (queue[q].left === 0) q++;
    }
    if (q >= queue.length) break;
  }
  return blocks;
}

/** Single extensions that would make everything fit, shortest first. */
export function extensionOptions(items, capAt) {
  const options = [];
  for (const item of items) {
    if (FIXED_TYPES.has(item.task.type)) continue;
    for (let days = 1; days <= MAX_EXTENSION_DAYS; days++) {
      const due = item.due + days * DAY;
      const moved = items.map((i) => (i === item ? { ...i, due } : i));
      if (fits(pressure(moved, capAt))) {
        options.push({ item, days, due });
        break;
      }
    }
  }
  return options.sort((a, b) => a.days - b.days || a.item.task.weight - b.item.task.weight);
}

/** Smallest daily study limit that makes everything fit, or null. */
export function dailyLimitFix(items, settings, commitments, now, until) {
  for (let max = settings.maxPerDay + 15; max <= MAX_DAILY_MINUTES; max += 15) {
    const capAt = capacityCurve(buildCells({ ...settings, maxPerDay: max }, commitments, now, until));
    if (fits(pressure(items, capAt))) return max;
  }
  return null;
}

/** Everything the forecast screen shows, from one saved state and one clock. */
export function analyse(state, now) {
  const all = state.tasks.filter((t) => t.status === 'open').map((t) => toItem(t, state.logs));
  const overdue = all.filter((i) => i.due <= now).sort(byDue);
  const items = all.filter((i) => i.due > now);
  const lastDue = Math.max(now, ...items.map((i) => i.due));
  const until = Math.min(lastDue + (MAX_EXTENSION_DAYS + 1) * DAY, now + MAX_HORIZON_DAYS * DAY);

  const cells = buildCells(state.settings, state.commitments, now, until);
  const capAt = capacityCurve(cells);
  const rows = pressure(items, capAt);
  const feasible = fits(rows);
  const tightest = rows.reduce((a, b) => (!a || b.slack < a.slack ? b : a), null);

  const minutes = triage(items, capAt);
  const blocks = schedule(items, minutes, cells);
  const cuts = items
    .map((i) => ({ item: i, planned: minutes.get(i.id), cut: i.remaining - minutes.get(i.id) }))
    .filter((c) => c.cut > 0)
    .sort((a, b) => b.cut - a.cut);

  const days = [];
  for (let d = dayIndex(now); d < dayIndex(now) + 7; d++) {
    const own = blocks.filter((b) => dayIndex(b.start) === d);
    days.push({
      day: d,
      capacity: dayCells(d, state.settings, state.commitments, now).reduce((s, c) => s + c.end - c.start, 0),
      planned: own.reduce((s, b) => s + b.end - b.start, 0),
      blocks: own,
    });
  }

  return {
    now, items, overdue, rows, feasible, tightest, minutes, blocks, days, cuts,
    lost: pointsLost(items, minutes),
    lostByDefault: pointsLost(items, deadlineOrder(items, capAt)),
    extensions: feasible ? [] : extensionOptions(items, capAt),
    dailyLimit: feasible ? null : dailyLimitFix(items, state.settings, state.commitments, now, until),
  };
}
