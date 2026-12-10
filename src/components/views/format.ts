/** Short "Nov 27" label for a Cairo calendar day, shared by the analytics panels. */
export const shortDay = (day: string): string => {
  const t = Date.parse(day + 'T12:00:00Z');
  if (!Number.isFinite(t)) return day;
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'Africa/Cairo' }).format(
    new Date(t)
  );
};

/**
 * Keeps roughly `max` axis labels for a chart; empty strings keep the flex layout aligned (the
 * chart primitives skip them).
 */
export const thin = (labels: string[], max = 9): string[] => {
  const step = Math.max(1, Math.ceil(labels.length / max));
  return labels.map((l, i) => (i % step === 0 || i === labels.length - 1 ? l : ''));
};
