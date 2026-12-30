// Read only the selected ICE pair. Never expose candidate addresses.
export async function connectionRoute(pc){
 if(!pc?.getStats)return null;
 try{
  const stats=await pc.getStats();
  let pair;
  for(const s of stats.values())if(s.type==='transport'&&s.selectedCandidatePairId)pair=stats.get(s.selectedCandidatePairId);
  if(!pair)for(const s of stats.values())if(s.type==='candidate-pair'&&s.state==='succeeded'&&s.nominated){pair=s;break}
  if(!pair)return null;
  const local=stats.get(pair.localCandidateId),remote=stats.get(pair.remoteCandidateId);
  const types=[local?.candidateType,remote?.candidateType];
  const route=types.includes('relay')?'relay':types.every(t=>['host','srflx','prflx'].includes(t))?'direct':'unknown';
  const rtt=Number.isFinite(pair.currentRoundTripTime)?Math.round(pair.currentRoundTripTime*1000):null;
  return {route,rtt};
 }catch{return null}
}
