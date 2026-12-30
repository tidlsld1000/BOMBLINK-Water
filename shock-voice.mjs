// Browser speech synthesis voices differ by device. Keep reactions brief and optional.
const reactions=[
 {text:'으앗! 따거!',pitch:1.48,rate:1.22},
 {text:'앗! 깜짝이야!',pitch:1.36,rate:1.26},
 {text:'아야앗! 전기야!',pitch:1.53,rate:1.17},
 {text:'으아악! 따거!',pitch:1.42,rate:1.25}
];
export function speakShock({synth,Utterance,enabled,volume=1,now,last,active,random=Math.random}){
 if(!enabled||!active||!synth||typeof Utterance!=='function'||now-last<1.8||synth.speaking)return last;
 try{
  const cue=reactions[Math.max(0,Math.min(reactions.length-1,Math.floor(random()*reactions.length)))];
  const utterance=new Utterance(cue.text);utterance.lang='ko-KR';utterance.rate=cue.rate;utterance.pitch=cue.pitch;
  utterance.volume=Math.max(0,Math.min(1,volume));
  const voice=(synth.getVoices?.()??[]).find(v=>v.lang?.toLowerCase().startsWith('ko'));
  if(voice)utterance.voice=voice;
  synth.speak(utterance);return now;
 }catch{return last;}
}
