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

// Keep a user's result dismissal across transport reconnects for the same match.
// A new countdown or a server-confirmed lobby establishes the next cycle.
export function createResultsAcknowledgment(){
 let closed=false;
 const ack=send=>send({type:'resultsClosed'});
 return {
  get closed(){return closed;},
  close(send){closed=true;return ack(send);},
  clear(){closed=false;},
  onLobby(phase){if(phase==='lobby')closed=false;},
  onSnapshot(state,send){
   if(state==='countdown'||state==='running')closed=false;
   if(state==='ended'&&closed){ack(send);return true;}
   return false;
  }
 };
}
