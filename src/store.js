// Saved state: one JSON object in this browser's localStorage, nowhere else.
import { clockToMin, parseLocal } from './time.js';
import { TYPES } from './capture.js';

const KEY = 'kelasku-studyops';

export const DEFAULT_SETTINGS = { start: '08:00', end: '21:00', maxPerDay: 240, focus: 50, rest: 10 };

export const emptyState = () => ({
  version: 1, clock: null, settings: { ...DEFAULT_SETTINGS }, commitments: [], tasks: [], logs: [], timer: null,
});

export function newId() {
  return globalThis.crypto?.randomUUID?.() ?? `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

const isText = (v, max) => typeof v === 'string' && v.length <= max;
const inRange = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const isWhole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const isId = (v) => isText(v, 80) && v !== '';
const isSpan = (v) => clockToMin(v?.start) !== null && clockToMin(v?.end) !== null && clockToMin(v.start) < clockToMin(v.end);

/** Problems with a task, in words a student can act on. */
export function taskProblems(t) {
  const problems = [];
  if (!isText(t.title, 200) || !t.title.trim()) problems.push('Give the task a title (up to 200 characters).');
  if (!isText(t.course, 60)) problems.push('Keep the course name under 60 characters.');
  if (!Object.hasOwn(TYPES, t.type)) problems.push('Choose a type from the list.');
  if (parseLocal(t.due) === null) problems.push('Enter a full due date and time.');
  if (!inRange(t.weight, 0, 100)) problems.push('Weight must be between 0 and 100.');
  if (!isWhole(t.estimate, 5, 6000)) problems.push('Effort must be a whole number from 5 to 6000 minutes.');
  return problems;
}

const isTask = (t) => t && isId(t.id) && !taskProblems(t).length && isWhole(t.done, 0, 100000)
  && isWhole(t.trim, 0, 100000) && ['open', 'done'].includes(t.status);
const isCommitment = (c) => c && isId(c.id) && isText(c.title, 100) && isWhole(c.day, 0, 6) && isSpan(c);
const isLog = (l) => l && isId(l.taskId) && Object.hasOwn(TYPES, l.type) && isWhole(l.estimate, 5, 6000) && isWhole(l.actual, 1, 100000);
const isSettings = (s) => s && isSpan(s) && isWhole(s.maxPerDay, 30, 720) && isWhole(s.focus, 15, 180) && isWhole(s.rest, 0, 60);

/**
 * Checks untrusted JSON (a backup file or localStorage) and copies only known
 * fields. Throws rather than loading part of a file and losing the rest.
 */
export function readState(raw) {
  const fail = (what) => { throw new Error(`This is not a usable KelasKu backup: ${what}.`); };
  if (!raw || typeof raw !== 'object' || raw.version !== 1) fail('unknown version');
  if (!isSettings(raw.settings)) fail('study settings are invalid');
  for (const [key, check] of [['commitments', isCommitment], ['tasks', isTask], ['logs', isLog]]) {
    if (!Array.isArray(raw[key]) || raw[key].length > 2000) fail(`${key} is not a list`);
    const bad = raw[key].findIndex((v) => !check(v));
    if (bad >= 0) fail(`entry ${bad + 1} in ${key} is invalid`);
  }
  if (new Set(raw.tasks.map((t) => t.id)).size !== raw.tasks.length) fail('two tasks share an id');

  const { start, end, maxPerDay, focus, rest } = raw.settings;
  const timer = raw.timer && raw.tasks.some((t) => t.id === raw.timer.taskId) && inRange(raw.timer.startedAt, 0, Number.MAX_SAFE_INTEGER)
    ? { taskId: raw.timer.taskId, startedAt: raw.timer.startedAt } : null;
  return {
    version: 1,
    clock: Number.isInteger(raw.clock) && raw.clock > 0 ? raw.clock : null,
    settings: { start, end, maxPerDay, focus, rest },
    commitments: raw.commitments.map((c) => ({ id: c.id, title: c.title, day: c.day, start: c.start, end: c.end })),
    tasks: raw.tasks.map((t) => ({
      id: t.id, title: t.title, course: t.course, type: t.type, due: t.due, weight: t.weight,
      estimate: t.estimate, done: t.done, trim: t.trim, status: t.status,
    })),
    logs: raw.logs.map((l) => ({ taskId: l.taskId, type: l.type, estimate: l.estimate, actual: l.actual })),
    timer,
  };
}

/** Returns { state, error }. A damaged save is reported and a copy is kept. */
export function load(storage) {
  let text = null;
  try {
    text = storage.getItem(KEY);
    return { state: text ? readState(JSON.parse(text)) : emptyState(), error: null };
  } catch (error) {
    try {
      if (text) storage.setItem(`${KEY}-damaged`, text);
    } catch { /* storage is unavailable, so there is nothing to protect */ }
    return { state: emptyState(), error: `Your saved plan could not be read. ${error.message}` };
  }
}

export const save = (storage, state) => storage.setItem(KEY, JSON.stringify(state));
