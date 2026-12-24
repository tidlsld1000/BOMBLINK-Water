// Optional recorded Korean countdown clips. Set the URLs when recordings
// are available. Each cue is played at most once per countdown.
export const COUNTDOWN_CLIPS=Object.freeze({3:null,2:null,1:null,start:null});
export function countdownCue(state,remaining,elapsed){
 if(state==='countdown')return String(Math.max(1,Math.min(3,Math.ceil(remaining-1e-8))));
 if(state==='running'&&elapsed<.75)return 'start';
 return null;
}
export function createCountdownCues(clips=COUNTDOWN_CLIPS){
 let last=null,playing=null;
 function stop(){if(playing){playing.pause();playing=null;}}
 return {
  sync(state,remaining,elapsed,enabled,volume){
   const cue=countdownCue(state,remaining,elapsed);
   if(!cue){last=null;stop();return;}
   if(cue===last)return;
   last=cue;stop();
   if(!enabled||volume<=0||!clips[cue]||typeof Audio==='undefined')return;
   playing=new Audio(clips[cue]);playing.volume=Math.max(0,Math.min(1,volume));
   const p=playing.play();p?.catch?.(()=>{});
  },stop
 };
}
