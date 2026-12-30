// Snapshot events can arrive ahead of the interpolated render clock.
// Only draw effects inside their own presentation lifetime.
export function effectProgress(time, at, duration) {
  if (![time, at, duration].every(Number.isFinite) || duration <= 0) return null;
  const age = time - at;
  if (age < 0 || age >= duration) return null;
  return age / duration;
}
