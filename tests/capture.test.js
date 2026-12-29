import test from 'node:test';
import assert from 'node:assert/strict';
import { capture } from '../src/capture.js';
import { SAMPLE_TEXT } from '../src/sample.js';
import { parseLocal } from '../src/time.js';

const NOW = parseLocal('2027-01-11T16:00'); // a Monday
const one = (text) => {
  const { drafts } = capture(text, NOW);
  assert.equal(drafts.length, 1, `expected one deadline in: ${text}`);
  return drafts[0];
};

test('reads a full English line', () => {
  const d = one('- ENG205: Essay on migration due 22 January 2027 at 5pm, 20%, 4 hours');
  assert.deepEqual(
    [d.title, d.course, d.type, d.due, d.weight, d.estimate, d.guessed],
    ['Essay on migration', 'ENG205', 'essay', '2027-01-22T17:00', 20, 240, []],
  );
});

test('reads Indonesian, telling "jam 10" from "2 jam"', () => {
  const d = one('Tugas STAT210 dikumpulkan besok jam 10, 2 jam, bobot 5%');
  assert.deepEqual([d.title, d.course, d.due, d.estimate, d.weight], ['Tugas', 'STAT210', '2027-01-12T10:00', 120, 5]);
  assert.equal(one('Laporan lab 15 Januari pukul 23.59').due, '2027-01-15T23:59');
});

test('accepts the usual date formats', () => {
  for (const text of ['Quiz 2027-01-22', 'Quiz 22/1', 'Quiz 22/01/2027', 'Quiz Jan 22', 'Quiz 22nd of January', 'Quiz Fri 22 Jan']) {
    assert.equal(one(text).due, '2027-01-22T23:59', text);
  }
});

test('says what it assumed', () => {
  const d = one('Essay due Friday');
  assert.equal(d.due, '2027-01-15T23:59');
  assert.deepEqual(d.guessed, ['time', 'weight', 'effort']);
  assert.match(d.notes[0], /Friday.*Fri 15 Jan/);
  assert.match(one('Quiz 3/4').notes[0], /day-first, as Sat 3 Apr/);
});

test('points out a weekday that contradicts the date', () => {
  assert.match(one('Quiz Monday 22 Jan').notes[0], /Friday/);
});

test('a date with no year rolls into next year only when long past', () => {
  assert.equal(one('Quiz 5 Jan').due.slice(0, 4), '2027');
  const december = capture('Quiz 5 Jan', parseLocal('2026-12-29T09:00')).drafts[0];
  assert.equal(december.due.slice(0, 10), '2027-01-05');
});

test('rejects dates that do not exist', () => {
  const { drafts, skipped } = capture('Essay due 31 February', NOW);
  assert.equal(drafts.length, 0);
  assert.equal(skipped[0].reason, 'No date found');
});

test('"tomorrow" in a chat export counts from when the message was sent', () => {
  const d = one('[08/01/27, 21.05] Class rep: quiz besok');
  assert.equal(d.due, '2027-01-09T23:59');
  assert.ok(d.notes.includes('This deadline has already passed'));
});

test('labels that look like course codes are not treated as courses', () => {
  assert.equal(one('HW 10 due 22 Jan').course, '');
  assert.equal(one('ESSAY DUE JAN 22').course, '');
});

test('the example text gives four deadlines and shows every unused line', () => {
  const { drafts, skipped } = capture(SAMPLE_TEXT, NOW);
  assert.deepEqual(drafts.map((d) => [d.course, d.title, d.due]), [
    ['CS201', 'Problem set 5', '2027-01-22T17:00'],
    ['CS201', 'Final project', '2027-02-12T23:59'],
    ['STAT210', 'Tugas', '2027-01-12T10:00'],
    ['BIO110', 'Kuis', '2027-01-15T13:00'],
  ]);
  assert.deepEqual(skipped.map((s) => s.reason), ['No deadline found', 'No date found']);
});
