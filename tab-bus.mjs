// Same browser profile only. Deliver signals to other tabs, never to self.
export class TabBus {
 constructor(open,closed,signal){this.signal=signal;queueMicrotask(()=>{if(!this.closed)open()})}
 join(code,done){
  this.leave();
  try{
   const room=this.room=new BroadcastChannel('bomblink-local-14-'+code);
   room.onmessage=e=>{if(room===this.room)this.signal(e.data)};
   queueMicrotask(()=>{if(room===this.room)done(true)})
  }catch{done(false)}
 }
 post(topic,event,data,done){if(!this.closed&&event==='heartbeat')queueMicrotask(()=>done(true))}
 broadcast(data){this.room?.postMessage(data)}
 leave(){this.room?.close();this.room=null}
 close(){this.closed=true;this.leave()}
}
