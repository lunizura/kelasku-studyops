// Turns a student's week into "cells": the real intervals they could study in.
import { DAY, ceil5, clockToMin, dayIndex, weekday } from './time.js';

const MIN_CELL = 15; // a gap shorter than this is not study time

/** Study cells for one day: free time, split by breaks, up to the daily limit. */
export function dayCells(day, settings, commitments, now) {
  const base = day * DAY;
  const end = base + clockToMin(settings.end);
  let cursor = base + clockToMin(settings.start);
  if (now > cursor) cursor = ceil5(now);
  if (cursor >= end) return [];

  const busy = commitments
    .filter((c) => c.day === weekday(base))
    .map((c) => ({ start: base + clockToMin(c.start), end: base + clockToMin(c.end) }))
    .sort((a, b) => a.start - b.start);

  const free = [];
  for (const b of busy) {
    if (b.start >= end) break;
    if (b.start > cursor) free.push([cursor, b.start]);
    cursor = Math.max(cursor, b.end);
  }
  if (cursor < end) free.push([cursor, end]);

  // Every task can start now, so any day's work can be moved to that day's
  // earliest cells without missing a deadline. Keeping only the earliest
  // `maxPerDay` minutes therefore loses no feasible plan.
  const cells = [];
  let left = settings.maxPerDay;
  for (const [from, to] of free) {
    for (let t = from; to - t >= MIN_CELL && left > 0; t += settings.focus + settings.rest) {
      const length = Math.min(settings.focus, to - t, left);
      cells.push({ start: t, end: t + length });
      left -= length;
    }
  }
  return cells;
}

export function buildCells(settings, commitments, now, until) {
  const cells = [];
  for (let day = dayIndex(now); day <= dayIndex(until); day++) {
    cells.push(...dayCells(day, settings, commitments, now));
  }
  return cells;
}

/** Returns capAt(t): study minutes available before time t. */
export function capacityCurve(cells) {
  const before = [0];
  for (const c of cells) before.push(before[before.length - 1] + c.end - c.start);
  return (t) => {
    let lo = 0;
    let hi = cells.length; // finds the first cell starting at or after t
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cells[mid].start < t) lo = mid + 1;
      else hi = mid;
    }
    if (lo === 0) return 0;
    const last = cells[lo - 1];
    return before[lo - 1] + Math.min(last.end, t) - last.start;
  };
}
