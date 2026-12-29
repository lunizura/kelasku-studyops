import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, load, readState, save, taskProblems } from '../src/store.js';
import { extensionMessage, toIcs } from '../src/exporters.js';
import { analyse } from '../src/planner.js';
import { sampleState } from '../src/sample.js';
import { localNow, parseLocal, toLocal } from '../src/time.js';

const memory = () => {
  const map = new Map();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) };
};

test('state survives saving and loading', () => {
  const storage = memory();
  save(storage, sampleState());
  assert.deepEqual(load(storage), { state: sampleState(), error: null });
  assert.deepEqual(load(memory()), { state: emptyState(), error: null });
});

test('a damaged save is reported and a copy is kept', () => {
  const storage = memory();
  storage.setItem('kelasku-studyops', '{broken');
  const { state, error } = load(storage);
  assert.deepEqual(state, emptyState());
  assert.match(error, /could not be read/);
  assert.equal(storage.getItem('kelasku-studyops-damaged'), '{broken');
});

test('backups with bad entries are refused and unknown fields are dropped', () => {
  assert.throws(() => readState({ version: 2 }), /unknown version/);
  const bad = sampleState();
  bad.tasks[1].due = 'soon';
  assert.throws(() => readState(bad), /entry 2 in tasks/);
  const twice = sampleState();
  twice.tasks[1].id = twice.tasks[0].id;
  assert.throws(() => readState(twice), /share an id/);
  const extra = sampleState();
  extra.tasks[0].surprise = true;
  assert.equal('surprise' in readState(extra).tasks[0], false);
});

test('task checks explain each problem', () => {
  const [task] = sampleState().tasks;
  assert.deepEqual(taskProblems(task), []);
  assert.equal(taskProblems({ ...task, title: ' ', weight: NaN, estimate: 2.5, type: 'toString', due: '2027-02-30T10:00' }).length, 5);
});

test('calendar export escapes text, folds long lines and keeps local time', () => {
  const block = {
    id: 't1', start: parseLocal('2027-01-11T16:00'), end: parseLocal('2027-01-11T16:50'),
    task: { course: 'BIO110', title: `Report; part 1, ${'é'.repeat(60)}` },
  };
  const ics = toIcs([block], new Date('2027-01-11T09:00:00Z'));
  assert.ok(ics.includes('DTSTART:20270111T160000\r\n'));
  assert.ok(ics.includes('DTSTAMP:20270111T090000Z\r\n'));
  assert.ok(ics.includes('SUMMARY:BIO110: Report\\; part 1\\, '));
  assert.ok(ics.split('\r\n').every((line) => Buffer.byteLength(line) <= 75));
  assert.ok(ics.replaceAll('\r\n ', '').includes('é'.repeat(60)));
});

test('the extension draft states real figures and leaves the reason to the student', () => {
  const state = sampleState();
  const a = analyse(state, state.clock);
  const english = extensionMessage(a.extensions[0], a.tightest, state.clock, 'en');
  assert.match(english, /Problem set 4 \(STAT210\), due Thu 14 Jan, 23:59/);
  assert.match(english, /3 days ahead/);
  assert.match(english, /18h 40m of coursework and 16h 10m of study time/);
  assert.match(english, /by Sat 16 Jan, 23:59 instead/);
  assert.match(english, /\[Explain your situation truthfully/);
  assert.match(extensionMessage(a.extensions[0], a.tightest, state.clock, 'id'), /3 hari sebelum tenggat/);
});

test('times round-trip and impossible ones are refused', () => {
  assert.equal(toLocal(parseLocal('2028-02-29T07:05')), '2028-02-29T07:05');
  assert.equal(parseLocal('2027-02-29T07:05'), null);
  assert.equal(parseLocal('2027-01-01T24:00'), null);
  assert.equal(toLocal(localNow(new Date(2027, 0, 11, 16, 0))), '2027-01-11T16:00');
});
