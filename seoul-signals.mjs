// Only wake confirmed animation playback. Never accept coordinates or game commands.
const endpoint='wss://kwoswmympvdbbzcagsja.supabase.co/realtime/v1/websocket?vsn=1.0.0&apikey=sb_publishable_EFUzTCJAQ7tffrDNbMXqVA_l3-TwVlQ';
export function seoulSignals({Socket=globalThis.WebSocket,notify=()=>{},clock=()=>performance.now()}={}){
 let session=null;
 function close(){
  const s=session;session=null;
  if(!s)return;
  clearTimeout(s.deadline);clearInterval(s.keep);clearTimeout(s.retry);
  try{s.ws?.close()}catch{}
  notify('OFF');
 }
 function open(s){
  if(session!==s)return;
  let ws;
  const fail=()=>{
   if(session!==s||s.ws!==ws)return;
   s.ws=null;s.ready=false;s.until.clear();
   clearTimeout(s.deadline);clearInterval(s.keep);
   try{ws?.close()}catch{}
   notify('OFF');
   if(s.attempt++<2)s.retry=setTimeout(()=>open(s),2500*s.attempt);
  };
  const send=packet=>{
   if(s!==session||s.ws!==ws||ws?.readyState!==1)return false;
   try{ws.send(JSON.stringify(packet));return true}catch{fail();return false}
  };
  try{ws=new Socket(endpoint)}catch{s.ws=undefined;fail();return}
  s.ws=ws;s.send=send;
  notify('...');
  s.deadline=setTimeout(fail,9000);
  ws.onerror=ws.onclose=fail;
  ws.onopen=()=>send({topic:s.topic,event:'phx_join',ref:'1',payload:{config:{
   broadcast:{ack:false,self:false},presence:{enabled:false},postgres_changes:[],private:false}}});
  ws.onmessage=({data})=>{
   if(session!==s||s.ws!==ws||typeof data!=='string'||data.length>4096)return;
   let m;try{m=JSON.parse(data)}catch{return}
   if(m?.topic==='phoenix'&&m.event==='phx_reply'&&m.ref===s.pending&&m.payload?.status==='ok'){s.pending=null;return}
   if(m?.topic!==s.topic)return;
   if(m.event==='phx_error'||m.event==='phx_close'||m.payload?.status==='error')return fail();
   if(!s.ready&&m.event==='phx_reply'&&m.ref==='1'&&m.payload?.status==='ok'){
    clearTimeout(s.deadline);s.ready=true;s.pending=null;notify('ON');
    s.keep=setInterval(()=>{
     if(s.pending)return fail();
     s.pending=String(++s.ref);send({topic:'phoenix',event:'heartbeat',payload:{},ref:s.pending});
    },15000);return;
   }
   if(!s.ready||m.event!=='broadcast'||m.payload?.event!=='stride')return;
   const id=m.payload.payload?.id;
   if(id===s.me||!s.ids.has(id))return;
   const now=clock();
   if((s.until.get(id)??0)>now+s.interval*.65)return;
   s.until.set(id,now+s.interval+120);
   notify('ON · '+(++s.count));
  };
 }
 function sync(lobby,me){
  const match=lobby?.matchId;
  const ids=new Set((lobby?.members??[]).map(m=>m.id).filter(Number.isInteger));
  if(lobby?.phase!=='playing'||!ids.has(me)||ids.size<2||ids.size>12||!/^[a-f0-9]{32}$/.test(match??'')){close();return}
  const interval=Math.max(400,Math.ceil(ids.size*ids.size*1000/55));
  if(session?.match===match&&session.me===me){session.ids=ids;session.interval=interval;return}
  close();
  session={match,me,ids,interval,topic:'realtime:bl-seoul-'+match,attempt:0,count:0,ref:1,last:-Infinity,until:new Map()};
  open(session);
 }
 function stride(){
  const s=session,now=clock();
  if(!s?.ready||now-s.last<s.interval||s.ws.bufferedAmount>4096)return;
  if(s.send({topic:s.topic,event:'broadcast',payload:{type:'broadcast',event:'stride',payload:{id:s.me}},ref:String(++s.ref)}))s.last=now;
 }
 return {sync,close,stride,early:(id,now)=>!!session?.ready&&session.ids.has(id)&&now<(session.until.get(id)??0)};
}
