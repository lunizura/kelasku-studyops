// An invented student's week for demos. The clock is frozen at Monday 11 Jan
// 2027, 16:00, so every demo, screenshot and test shows the same numbers.
import { parseLocal } from './time.js';
import { emptyState } from './store.js';

const task = (id, course, title, type, due, weight, estimate) =>
  ({ id, course, title, type, due, weight, estimate, done: 0, trim: 0, status: 'open' });
const busy = (id, title, day, start, end) => ({ id, title, day, start, end });

export function sampleState() {
  return {
    ...emptyState(),
    clock: parseLocal('2027-01-11T16:00'),
    commitments: [
      busy('c1', 'CS201 lecture', 1, '09:00', '12:00'),
      busy('c2', 'BIO110 lab', 1, '13:00', '15:00'),
      busy('c3', 'Café shift', 1, '18:00', '20:00'),
      busy('c4', 'ENG205 seminar', 2, '10:00', '12:00'),
      busy('c5', 'STAT210 lecture', 2, '13:00', '15:00'),
      busy('c6', 'CS201 lecture', 3, '09:00', '11:00'),
      busy('c7', 'Café shift', 3, '18:00', '21:00'),
      busy('c8', 'BIO110 lecture', 4, '10:00', '12:00'),
      busy('c9', 'STAT210 tutorial', 4, '14:00', '16:00'),
      busy('c10', 'ENG205 seminar', 5, '13:00', '15:00'),
      busy('c11', 'Café shift', 6, '10:00', '16:00'),
    ],
    tasks: [
      task('t1', 'BIO110', 'Lab report 3', 'report', '2027-01-13T23:59', 8, 150),
      task('t2', 'ENG205', 'Essay on migration', 'essay', '2027-01-14T23:59', 20, 240),
      task('t3', 'STAT210', 'Problem set 4', 'assignment', '2027-01-14T23:59', 5, 180),
      task('t4', 'CS201', 'Midterm', 'exam', '2027-01-15T10:00', 25, 480),
      task('t5', 'BIO110', 'Read chapter 6', 'reading', '2027-01-17T23:59', 2, 60),
      task('t6', 'ENG205', 'Group slides', 'presentation', '2027-01-19T23:59', 10, 120),
    ],
    logs: [
      { taskId: 'p1', type: 'essay', estimate: 200, actual: 300 },
      { taskId: 'p2', type: 'essay', estimate: 240, actual: 360 },
      { taskId: 'p3', type: 'essay', estimate: 180, actual: 270 },
    ],
  };
}

export const SAMPLE_TEXT = `CS201 Algorithms
Problem set 5 due Fri 22 Jan 17:00, 5%, 3 hours
Final project due 2027-02-12, 30%

[11/01/27, 10.15] Class rep: Tugas STAT210 dikumpulkan besok jam 10
[11/01/27, 10.17] Class rep: Kuis BIO110 Jumat pukul 13.00, bobot 5%
[11/01/27, 10.20] Class rep: Don't forget the lab coats!
ENG205 presentation date to be announced`;
