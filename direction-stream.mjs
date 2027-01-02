// Sampled on input events and each running frame. No delayed callback can
// send a stale stop after a new drag, room change, or reconnection.
export function directionStream(send,changed,clock=()=>performance.now()){
 let last,at,repeats;
 function reset(){last=undefined;at=0;repeats=0}
 reset();
 function update(value,relay=false){
  const dir=value??null,now=clock(),change=dir!==last;
  if(!change){
   if(dir===null){
    if(!repeats||now-at<32)return;
   }else if(now-at<90)return;
  }
  if(!send({type:'input',dir}))return;
  if(change){
   repeats=relay&&dir===null&&last!=null?2:0;
   changed(dir);
  }else if(dir===null)repeats--;
  last=dir;at=now;
 }
 return {update,reset};
}
