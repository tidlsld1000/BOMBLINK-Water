// Local play has no room; its results must navigate to the actual online lobby.
// An online room instead keeps its original WebSocket and waits for acknowledgments.
export function onlineLobbyURL(href){
 const url=new URL(href);
 url.search='';url.searchParams.set('online','1');url.hash='';
 return url.href;
}
export function returnFromResults({online,reset,stop,location}){
 if(online){online.closeResults();reset();return 'room';}
 stop();
 location.assign(onlineLobbyURL(location.href));
 return 'lobby';
}

// A server-issued round ID scopes confirmations and survives reconnect/refresh.
// Lobby transitions are authoritative; never apply a stale round's packets.
export function createResultsAcknowledgment({closedMatchId=null,persist=()=>{}}={}){
 let activeMatchId=null,dismissed=typeof closedMatchId==='string'?closedMatchId:null;
 const remember=value=>{if(dismissed!==value){dismissed=value;persist(value);}};
 const ack=send=>activeMatchId?send({type:'resultsClosed',matchId:activeMatchId}):false;
 return {
  get matchId(){return activeMatchId;},
  get closedMatchId(){return dismissed;},
  get closed(){return activeMatchId!==null&&dismissed===activeMatchId;},
  close(send){if(!activeMatchId)return false;remember(activeMatchId);return ack(send);},
  clear(){activeMatchId=null;remember(null);},
  onLobby(phase,matchId,serverClosed=false){
   const next=phase==='lobby'?null:(typeof matchId==='string'?matchId:null);
   const changed=activeMatchId!==next;
   activeMatchId=next;
   if(dismissed!==next)remember(null);
   if(next&&phase==='ended'&&serverClosed)remember(next);
   return changed;
  },
  onSnapshot(state,matchId,send){
   if(!activeMatchId||matchId!==activeMatchId)return true;
   if(state==='ended'&&dismissed===activeMatchId){ack(send);return true;}
   return dismissed===activeMatchId;
  }
 };
}
