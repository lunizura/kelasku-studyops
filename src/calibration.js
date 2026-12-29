// Learns how far a student's guesses are from reality, per kind of work.

const PRIOR = 2; // behaves like two past tasks that were guessed perfectly
const MIN = 0.5;
const MAX = 2.5;

/**
 * Geometric mean of actual/estimate, pulled toward 1 while evidence is thin.
 * One bad night should nudge the plan, not double it.
 */
export function factorFor(type, logs) {
  const ratios = logs
    .filter((l) => l.type === type && l.estimate > 0 && l.actual > 0)
    .map((l) => Math.log(l.actual / l.estimate));
  if (!ratios.length) return { factor: 1, count: 0 };
  const mean = ratios.reduce((a, b) => a + b, 0) / (ratios.length + PRIOR);
  return { factor: Math.min(MAX, Math.max(MIN, Math.exp(mean))), count: ratios.length };
}
