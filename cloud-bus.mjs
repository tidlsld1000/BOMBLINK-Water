const endpoint='wss://kwoswmympvdbbzcagsja.supabase.co/realtime/v1/websocket?vsn=1.0.0&apikey=sb_publishable_EFUzTCJAQ7tffrDNbMXqVA_l3-TwVlQ';
export class Bus{
 constructor(open,closed,signal){
  const ws=this.ws=new WebSocket(endpoint);
  this.ref=0;this.pending=new Map();
  ws.onopen=()=>{
   this.timer=setInterval(()=>{if(this.waiting){this.close();return}this.waiting=true;this.post('phoenix','heartbeat',{},ok=>{if(ok)this.waiting=false})},15000);
   open();
  };
  ws.onclose=()=>{clearInterval(this.timer);closed()};
  ws.onmessage=e=>{
   let m;try{m=JSON.parse(e.data)}catch{return}
   if(m?.event==='phx_reply'){
    const fn=this.pending.get(m.ref);
    this.pending.delete(m.ref);fn?.(m.payload?.status==='ok');
   }else if(m?.topic===this.topic&&m.event==='broadcast'&&m.payload?.event==='link')signal(m.payload.payload);
   else if(m?.topic===this.topic&&['phx_close','phx_error'].includes(m.event))this.close();
  };
 }
 post(topic,event,payload,fn){
  if(this.ws.readyState!==1)return;
  const ref=String(++this.ref);
  if(fn)this.pending.set(ref,fn);
  this.ws.send(JSON.stringify({topic,event,payload,ref}));
 }
 join(code,fn){
  this.leave();this.topic='realtime:bw1-'+code;
  this.post(this.topic,'phx_join',{config:{broadcast:{ack:false,self:false},presence:{enabled:false},postgres_changes:[],private:false}},fn);
 }
 leave(){
  if(this.topic)this.post(this.topic,'phx_leave',{});
  this.topic=null;
 }
 broadcast(payload){if(this.topic)this.post(this.topic,'broadcast',{type:'broadcast',event:'link',payload})}
 close(){clearInterval(this.timer);this.ws.close()}
}
