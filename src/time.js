// All planning uses "naive minutes": the wall-clock time a student reads on
// their phone, stored as minutes since 1970-01-01 with no time zone attached.
// A deadline of 23:59 stays 23:59, and day arithmetic never meets DST.

export const DAY = 1440;
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const pad = (n) => String(n).padStart(2, '0');

/** Day index for a calendar date, or null when the date does not exist. */
export function dayFrom(year, month, day) {
  const ms = Date.UTC(year, month - 1, day);
  const d = new Date(ms);
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return ms / 60000 / DAY;
}

/** "2027-01-15T10:00" -> naive minutes, or null when malformed. */
export function parseLocal(text) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(text ?? '');
  if (!m) return null;
  const day = dayFrom(+m[1], +m[2], +m[3]);
  if (day === null || +m[4] > 23 || +m[5] > 59) return null;
  return day * DAY + +m[4] * 60 + +m[5];
}

function parts(min) {
  const d = new Date(min * 60000);
  return {
    year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(),
    weekday: d.getUTCDay(), hour: d.getUTCHours(), minute: d.getUTCMinutes(),
  };
}

export function toLocal(min) {
  const p = parts(min);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

/** The device's current wall-clock time as naive minutes. */
export function localNow(date = new Date()) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), date.getMinutes()) / 60000;
}

export const dayIndex = (min) => Math.floor(min / DAY);
export const weekday = (min) => parts(min).weekday;
export const ceil5 = (n) => Math.ceil(n / 5) * 5;

/** "08:30" -> 510, or null when malformed. */
export function clockToMin(text) {
  const m = /^(\d{2}):(\d{2})$/.exec(text ?? '');
  if (!m || +m[1] > 23 || +m[2] > 59) return null;
  return +m[1] * 60 + +m[2];
}

export function fmtClock(min) {
  const p = parts(min);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

export function fmtDay(min) {
  const p = parts(min);
  return `${WEEKDAYS[p.weekday].slice(0, 3)} ${p.day} ${MONTHS[p.month - 1]}`;
}

export const fmtWhen = (min) => `${fmtDay(min)}, ${fmtClock(min)}`;

/** 150 -> "2h 30m" */
export function fmtDur(min) {
  const n = Math.round(Math.abs(min));
  const h = Math.floor(n / 60);
  const m = n % 60;
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}
