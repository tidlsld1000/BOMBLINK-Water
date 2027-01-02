// Snapshot events can arrive ahead of the interpolated render clock.
// Only draw effects inside their own presentation lifetime.
export function effectProgress(time, at, duration) {
  if (![time, at, duration].every(Number.isFinite) || duration <= 0) return null;
  const age = time - at;
  if (age < 0 || age >= duration) return null;
  return age / duration;
}

// Match-based accumulation is independent of the local cinematic clock.
export const RESORT_END=3.8, FINALE_SECONDS=4.2;
export function accumulationProgress(map,elapsed,duration) {
  if (!Number.isFinite(elapsed)||!Number.isFinite(duration)||duration<=0) return 0;
  const start=map==='sky'?20:0;
  return Math.max(0,Math.min(1,(elapsed-start)/Math.max(1e-8,duration-start)));
}
export function finaleDuration(map,elapsed,duration,reduced=false) {
  const complete=accumulationProgress(map,elapsed,duration)>=1-1e-8;
  if(map==='beach')return RESORT_END; // lightning at every match end
  if(map==='space')return reduced?.45:1.65; // planetary explosion at every match end
  if(!complete)return 0;
  if(map==='volcano')return reduced?.45:FINALE_SECONDS;
  if(['aqua','desert','sky'].includes(map))return reduced?.45:.95;
  return 0;
}
