import http from 'node:http';
import os from 'node:os';
import { timingSafeEqual } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from '../vendor/ws/wrapper.mjs';
import { Rooms } from './rooms.mjs';
import { APP_VERSION } from '../public/version.mjs';
const root=fileURLToPath(new URL('../public/',import.meta.url));
const mime={'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.ico':'image/x-icon','.mp3':'audio/mpeg'};
export function createServer(){
 const rooms=new Rooms();
 let requestDesktopStop=()=>{};
 const desktopToken=process.env.BOMBLINK_DESKTOP_TOKEN||'';
 function desktopAuthorized(req){
  const address=req.socket.remoteAddress;
  if(!desktopToken||!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(address))return false;
  const expected=Buffer.from('Bearer '+desktopToken),actual=Buffer.from(req.headers.authorization||'');
  return expected.length===actual.length&&timingSafeEqual(expected,actual);
 }
 const server=http.createServer(async(req,res)=>{
  try{
   if(req.url==='/_desktop/status'||req.url==='/_desktop/stop'){
    if(!desktopAuthorized(req)){res.writeHead(403).end();return;}
    if(req.url==='/_desktop/status'&&req.method==='GET'){
     res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'}).end('{"running":true}');return;
    }
    if(req.url==='/_desktop/stop'&&req.method==='POST'){
     res.writeHead(200).end('stopping');setImmediate(requestDesktopStop);return;
    }
    res.writeHead(405).end();return;
   }
   if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return;}
   const url=new URL(req.url,'http://localhost');
   if(url.pathname==='/network'){
    if(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)||! /^(localhost|127\.0\.0\.1|\[::1\])(:[0-9]+)?$/i.test(req.headers.host||'')){res.writeHead(403).end();return;}
    let network={};
    try{network=os.networkInterfaces();}catch{/* LAN discovery can be blocked in a sandbox. */}
    const addresses=[...new Set(Object.values(network).flat().filter(a=>a&&!a.internal&&(a.family==='IPv4'||a.family===4)&&!a.address.startsWith('169.254.')).map(a=>a.address))];
    res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'}).end(JSON.stringify({addresses}));return;
   }
   if(url.pathname==='/health'){
    // The static GitHub Pages launcher may probe readiness after idle startup.
    // Never grant cross-origin access to room commands, desktop controls or WebSockets.
    const headers={'content-type':'application/json','cache-control':'no-store','vary':'Origin'};
    if(req.headers.origin==='https://tidlsld1000.github.io')headers['access-control-allow-origin']=req.headers.origin;
    res.writeHead(200,headers).end(JSON.stringify({ok:true,version:APP_VERSION,rooms:rooms.rooms.size}));return;
   }
   const relative=decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname);
   const file=path.resolve(root,'.'+relative);
   if(!file.startsWith(root)||!mime[path.extname(file)]){res.writeHead(404).end();return;}
   const info=await stat(file),ext=path.extname(file);
   if(!info.isFile()){res.writeHead(404).end();return;}
   const etag='"'+info.size.toString(16)+'-'+Math.trunc(info.mtimeMs).toString(16)+'"';
   const cache=/\.(webp|png|svg|mp3)$/.test(file)?'public, max-age=86400':'no-cache';
   const headers={'content-type':mime[ext],'x-content-type-options':'nosniff','cache-control':cache,'etag':etag,'content-length':info.size};
   if(!req.headers.range&&req.headers['if-none-match']===etag){delete headers['content-length'];res.writeHead(304,headers).end();return;}
   const body=req.method==='HEAD'?null:await readFile(file);
   if(path.extname(file)==='.mp3'){
    headers['accept-ranges']='bytes';
    if(req.headers.range){
     const match=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
     let start=0,end=info.size-1;
     if(match&&(match[1]||match[2])){
      if(match[1]){start=Number(match[1]);if(match[2])end=Math.min(end,Number(match[2]));}
      else start=Math.max(0,info.size-Number(match[2]));
     }else start=info.size;
     if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>end||start>=info.size){
      res.writeHead(416,{'content-range':'bytes */'+info.size,'accept-ranges':'bytes'}).end();return;
     }
     headers['content-range']='bytes '+start+'-'+end+'/'+info.size;
     headers['content-length']=end-start+1;
     res.writeHead(206,headers).end(req.method==='HEAD'?undefined:body.subarray(start,end+1));return;
    }
   }
   res.writeHead(200,headers);res.end(req.method==='HEAD'?undefined:body);
  }catch{res.writeHead(404).end();}
 });
 const wss=new WebSocketServer({noServer:true,maxPayload:2048,
  // Do not spend CPU compressing tiny control packets or share history between frames.
  perMessageDeflate:{
   serverNoContextTakeover:true,clientNoContextTakeover:true,
   threshold:1024,zlibDeflateOptions:{level:1,memLevel:5},concurrencyLimit:4
  }});
 server.on('upgrade',(req,socket,head)=>{
  try{
   const origin=new URL(req.headers.origin);
   const host=req.headers.host;
   // Reverse proxies should preserve the public Host header.
   if(new URL(req.url,'http://localhost').pathname!=='/socket'||origin.host!==host){socket.destroy();return;}
   wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req));
  }catch{socket.destroy();}
 });
 wss.on('connection',ws=>{
  let room=null,member=null,count=0,windowStart=Date.now(),alive=true;
  ws.on('pong',()=>{alive=true;});
  ws.on('error',()=>{});
  ws.on('message',raw=>{
   const now=Date.now();if(now-windowStart>1000){count=0;windowStart=now;}
   if(++count>80){ws.close(1008,'Rate limit');return;}
   try{
    const msg=JSON.parse(raw.toString());
    if(!msg||typeof msg!=='object'||Array.isArray(msg))throw Error('잘못된 요청입니다.');
    if(msg.type==='ping'){
     if(Number.isSafeInteger(msg.id)&&msg.id>=0)ws.send(JSON.stringify({type:'pong',id:msg.id}),{compress:false});
     return;
    }
    if(['create','join','resume','spectate'].includes(msg.type)){
     if(room)throw Error('먼저 방에서 나가세요.');
     room=rooms[msg.type](ws,msg);member=[...room.members,...room.spectators].find(m=>m.ws===ws);return;
    }
    if(!room||!member||member.ws!==ws)throw Error('먼저 방에 참가하세요.');
    if(member.role==='spectator'&&!['leave'].includes(msg.type))throw Error('관전자는 경기를 조작할 수 없습니다.');
    if(msg.type==='team')rooms.chooseTeam(room,member,msg.team);
    else if(msg.type==='difficulty')rooms.setDifficulty(room,member,msg.difficulty);
    else if(msg.type==='map')rooms.setMap(room,member,msg.map);
    else if(msg.type==='character')rooms.chooseCharacter(room,member,msg.character);
    else if(msg.type==='ai')rooms.setAI(room,member,msg.team,msg.count);
    else if(msg.type==='aiDelta')rooms.changeAI(room,member,msg.team,msg.delta);
    else if(msg.type==='fillBots')rooms.setFillBots(room,member,msg.value);
    else if(msg.type==='ready')rooms.ready(room,member,msg.value);
    else if(msg.type==='start')rooms.start(room,member,msg.fillBots===true);
    else if(msg.type==='resultsClosed')rooms.resultsClosed(room,member,msg.matchId);
    else if(msg.type==='rematch')rooms.rematch(room,member,msg.matchId);
    else if(msg.type==='leave'){rooms.leave(room,member);room=null;member=null;ws.send(JSON.stringify({type:'left'}));}
    else if(msg.type==='input'||msg.type==='throw'||msg.type==='ability')rooms.input(room,member,msg);
    else throw Error('지원하지 않는 요청입니다. 서버와 화면 버전을 확인하세요.');
   }catch(e){ws.send(JSON.stringify({type:'error',message:e instanceof SyntaxError?'잘못된 요청입니다.':e.message}));}
  });
  ws.on('close',()=>{if(room&&member?.ws===ws)rooms.disconnect(room,member);});
  ws.heartbeat=()=>{if(!alive){ws.terminate();return;}alive=false;ws.ping();};
 });
 requestDesktopStop=()=>{
  for(const ws of wss.clients)ws.terminate();
  server.close(()=>process.exit(0));
  setTimeout(()=>process.exit(0),1500).unref();
 };
 let previousTick=performance.now(),lastSnapshot=previousTick;
 const tick=setInterval(()=>{
  const now=performance.now(),dt=Math.min(.25,Math.max(.001,(now-previousTick)/1000));previousTick=now;
  rooms.tick(dt);
  // Keep full state near 20 Hz while accepting input on a shorter tick.
  if(now-lastSnapshot>=50){lastSnapshot=now-((now-lastSnapshot)%50);
   for(const room of rooms.rooms.values())if(room.phase==='playing')rooms.snapshot(room,{periodic:true});
  }
 },12);
 const heartbeat=setInterval(()=>{for(const ws of wss.clients)ws.heartbeat?.();},15000);
 tick.unref();heartbeat.unref();
 server.on('close',()=>{clearInterval(tick);clearInterval(heartbeat);wss.close();});
 return {server,rooms,wss,close:()=>{for(const ws of wss.clients)ws.terminate();server.close();}};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const port=Number(process.env.PORT||3000),host=process.env.HOST||'0.0.0.0';
 createServer().server.listen(port,host,()=>console.log('BOMBLINK multiplayer listening on http://localhost:'+port));
}

