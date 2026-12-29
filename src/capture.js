// Reads deadlines out of pasted syllabus text or class-chat messages, in
// English and Indonesian. Rules only: it never invents a value silently.
// Anything assumed is listed in `guessed` or `notes`, and unread lines are
// returned in `skipped` so the student can see what was left out.
import { DAY, dayFrom, dayIndex, fmtDay, toLocal, weekday, WEEKDAYS } from './time.js';

export const TYPES = {
  assignment: { label: 'Assignment', estimate: 150 },
  essay: { label: 'Essay', estimate: 300 },
  report: { label: 'Report', estimate: 240 },
  exam: { label: 'Exam', estimate: 360 },
  quiz: { label: 'Quiz', estimate: 90 },
  presentation: { label: 'Presentation', estimate: 180 },
  project: { label: 'Project', estimate: 480 },
  reading: { label: 'Reading', estimate: 60 },
};
const DEFAULT_WEIGHT = 5;

const TYPE_RULES = [
  ['presentation', /\b(presentations?|presentasi|slides?)\b/i],
  ['project', /\b(projects?|proyek)\b/i],
  ['quiz', /\b(quiz|quizzes|kuis)\b/i],
  ['report', /\b(reports?|laporan)\b/i],
  ['essay', /\b(essays?|esai|papers?|makalah)\b/i],
  ['exam', /\b(exams?|midterms?|finals?|ujian|uts|uas)\b/i],
  ['assignment', /\b(assignments?|homework|hw|problem sets?|psets?|tugas|latihan)\b/i],
  ['assignment', /\bPR\b/],
  ['reading', /\b(read|readings?|baca|bacaan)\b/i],
];

const MONTH_NAMES = {
  january: 1, januari: 1, jan: 1, february: 2, februari: 2, feb: 2, march: 3, maret: 3, mar: 3,
  april: 4, apr: 4, may: 5, mei: 5, june: 6, juni: 6, jun: 6, july: 7, juli: 7, jul: 7,
  august: 8, agustus: 8, aug: 8, agu: 8, agt: 8, september: 9, sept: 9, sep: 9,
  october: 10, oktober: 10, oct: 10, okt: 10, november: 11, nopember: 11, nov: 11,
  december: 12, desember: 12, dec: 12, des: 12,
};
const MONTH = Object.keys(MONTH_NAMES).sort((a, b) => b.length - a.length).join('|');

// "minggu" is Sunday, but "minggu depan" is next week and "minggu 3" is week 3.
const WEEKDAY_RULES = [
  /\b(sunday|sun|ahad|minggu(?!\s*(?:depan|ini|\d)))\b/i,
  /\b(monday|mon|senin)\b/i,
  /\b(tuesday|tues|tue|selasa)\b/i,
  /\b(wednesday|wed|rabu)\b/i,
  /\b(thursday|thurs|thur|thu|kamis)\b/i,
  /\b(friday|fri|jum'?at)\b/i,
  /\b(saturday|sat|sabtu)\b/i,
];

// Letters-plus-digits that look like a course code but are not one.
const NOT_COURSE = new Set(['HW', 'PR', 'UTS', 'UAS', 'DUE', 'LAB', 'QUIZ', 'KUIS', 'JAM', 'WEEK', 'BAB', 'CH', 'PAGE', 'ROOM', 'AT', 'BY', 'ON', 'WIB']);

const CHAT_PREFIX = /^\[?(\d{1,2})[/.](\d{1,2})[/.](\d{4}|\d{2}),?\s+\d{1,2}[:.]\d{2}(?:[:.]\d{2})?\]?\s*(?:-\s*)?[^:]{1,40}:\s+/;

const fullYear = (text) => (text.length === 2 ? 2000 + Number(text) : Number(text));

/** With no year given, prefer this year unless that is over a month ago. */
function inferDay(month, day, yearText, ref) {
  if (yearText) return dayFrom(fullYear(yearText), month, day);
  const year = Number(toLocal(ref * DAY).slice(0, 4));
  const guess = dayFrom(year, month, day);
  if (guess !== null && guess < ref - 30) return dayFrom(year + 1, month, day);
  return guess;
}

/** A string that patterns are removed from as they are understood. */
function reader(text) {
  let rest = text;
  return {
    take(re, read) {
      const m = re.exec(rest);
      if (!m) return null;
      const value = read(m);
      if (value === null || value === undefined) return null;
      rest = `${rest.slice(0, m.index)} ${rest.slice(m.index + m[0].length)}`;
      return value;
    },
    get rest() { return rest; },
  };
}

function readDay(r, ref, notes) {
  const calendar =
    r.take(/\b(\d{4})-(\d{2})-(\d{2})\b/, (m) => dayFrom(+m[1], +m[2], +m[3])) ??
    r.take(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH})\\b\\.?(?:,?\\s+(\\d{4}))?`, 'i'),
      (m) => inferDay(MONTH_NAMES[m[2].toLowerCase()], +m[1], m[3], ref)) ??
    r.take(new RegExp(`\\b(${MONTH})\\b\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?![:.]\\d)(?:,?\\s+(\\d{4}))?`, 'i'),
      (m) => inferDay(MONTH_NAMES[m[1].toLowerCase()], +m[2], m[3], ref)) ??
    r.take(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/, (m) => {
      const day = inferDay(+m[2], +m[1], m[3], ref);
      if (day !== null && +m[1] <= 12 && m[1] !== m[2]) notes.push(`Read ${m[0]} day-first, as ${fmtDay(day * DAY)}`);
      return day;
    });

  let named = null;
  for (let w = 0; w < 7 && named === null; w++) named = r.take(WEEKDAY_RULES[w], (m) => ({ w, word: m[1] }));

  if (calendar !== null) {
    if (named && weekday(calendar * DAY) !== named.w) {
      notes.push(`The text says ${named.word}, but that date is a ${WEEKDAYS[weekday(calendar * DAY)]}`);
    }
    return calendar;
  }
  const relative =
    r.take(/\b(day after tomorrow|lusa)\b/i, () => 2) ??
    r.take(/\b(tomorrow|besok)\b/i, () => 1) ??
    r.take(/\b(today|tonight|hari ini|nanti malam)\b/i, () => 0);
  if (relative !== null) return ref + relative;
  if (named) {
    const day = ref + (((named.w - weekday(ref * DAY) + 7) % 7) || 7);
    notes.push(`Read "${named.word}" as ${fmtDay(day * DAY)}`);
    return day;
  }
  return null;
}

function readTime(r) {
  const make = (h, m) => (h <= 23 && m <= 59 ? h * 60 + m : null);
  return (
    r.take(/\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)\b/i, (m) =>
      (+m[1] >= 1 && +m[1] <= 12 ? make((+m[1] % 12) + (m[3].toLowerCase() === 'pm' ? 12 : 0), +(m[2] ?? 0)) : null)) ??
    r.take(/\b(?:jam|pukul|pkl\.?)\s*(\d{1,2})(?:[:.](\d{2}))?\b/i, (m) => make(+m[1], +(m[2] ?? 0))) ??
    r.take(/\b(\d{1,2}):(\d{2})\b/, (m) => make(+m[1], +m[2])) ??
    r.take(/\b([01]\d|2[0-3])\.([0-5]\d)\b/, (m) => make(+m[1], +m[2]))
  );
}

function readCourse(r) {
  const bracket = r.take(/^\s*\[([^\]]{2,40})\]/, (m) => m[1].trim());
  if (bracket) return bracket;
  for (const m of r.rest.matchAll(/\b([A-Z]{2,5})[ -]?(\d{2,4}[A-Z]?)\b/g)) {
    const isDate = MONTH_NAMES[m[1].toLowerCase()] || WEEKDAY_RULES.some((re) => re.test(m[1]));
    if (NOT_COURSE.has(m[1]) || isDate) continue;
    return r.take(new RegExp(`\\b${m[0]}\\b`), () => m[1] + m[2]);
  }
  return null;
}

function cleanTitle(text) {
  let out = text
    .replace(/\b(due|deadline|tenggat|dikumpulkan|dikumpul|paling lambat|worth|bobot|weight|WIB|WITA|WIT)\b:?/gi, ' ')
    .replace(/[([]\s*[,;:]*\s*[)\]]/g, ' ')
    .replace(/\s+/g, ' ');
  let before;
  do { // peel off punctuation and prepositions left hanging at either end
    before = out;
    out = out
      .replace(/^[\s,;:|.–—-]+/, '')
      .replace(/[\s,;:|.–—-]+$/, '')
      .replace(/\s+(at|by|on|before|for|is|pada|sebelum|tanggal|tgl|hari)$/i, '');
  } while (out !== before);
  return out.replace(/\s*[,;|]\s*(?=[,;|])/g, '').replace(/\s+([,;])/g, '$1');
}

const number = (text) => Number(text.replace(',', '.'));

function readLine(source, now, heading) {
  let ref = dayIndex(now);
  let line = source.trim().replace(/^(?:[-*•–]|\d+[.)])\s+/, '');

  // In a chat export, "tomorrow" means the day after the message was sent.
  const chat = CHAT_PREFIX.exec(line);
  if (chat) {
    const sent = dayFrom(fullYear(chat[3]), +chat[2], +chat[1]);
    if (sent !== null) ref = sent;
    line = line.slice(chat[0].length);
  }

  const notes = [];
  const guessed = [];
  const type = TYPE_RULES.find(([, re]) => re.test(line))?.[0] ?? null;
  const r = reader(line);
  const ownCourse = readCourse(r);
  let weight = r.take(/(\d{1,3}(?:[.,]\d+)?)\s*%/, (m) => (number(m[1]) <= 100 ? number(m[1]) : null));
  const day = readDay(r, ref, notes);
  let estimate = r.take(/\b(\d+(?:[.,]\d+)?)\s*(hours?|hrs?|h|jam(?!\s*\d)|minutes?|mins?|menit)\b/i, (m) => {
    const minutes = Math.round(number(m[1]) * (/^(h|j)/i.test(m[2]) ? 60 : 1));
    return minutes >= 5 && minutes <= 6000 ? minutes : null;
  });

  if (day === null) {
    if (ownCourse && !type) return { heading: ownCourse };
    return { skipped: { source: source.trim(), reason: type ? 'No date found' : 'No deadline found' } };
  }

  let time = readTime(r);
  if (time === null) { time = 23 * 60 + 59; guessed.push('time'); }
  if (weight === null) { weight = DEFAULT_WEIGHT; guessed.push('weight'); }
  if (estimate === null) { estimate = TYPES[type ?? 'assignment'].estimate; guessed.push('effort'); }
  if (!type) guessed.push('type');
  if (!ownCourse && heading) notes.push(`Course taken from the heading "${heading}"`);
  const due = day * DAY + time;
  if (due <= now) notes.push('This deadline has already passed');

  return {
    draft: {
      title: cleanTitle(r.rest) || TYPES[type ?? 'assignment'].label,
      course: ownCourse ?? heading ?? '',
      type: type ?? 'assignment',
      due: toLocal(due), weight, estimate, guessed, notes, source: source.trim(),
    },
  };
}

export function capture(text, now) {
  const drafts = [];
  const skipped = [];
  let heading = null;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const result = readLine(line, now, heading);
    if (result.heading) heading = result.heading;
    else if (result.draft) drafts.push(result.draft);
    else skipped.push(result.skipped);
  }
  return { drafts, skipped };
}
