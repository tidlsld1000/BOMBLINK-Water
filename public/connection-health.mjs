export const PING_INTERVAL_MS=5000;
export const PONG_TIMEOUT_MS=12000;
export function retryDelay(attempt,random=Math.random){
 const base=Math.min(15000,1000*2**Math.min(Math.max(0,attempt),4));
 return Math.round(base*(0.8+0.2*random()));
}
export function isStale(lastPong,now){return now-lastPong>PONG_TIMEOUT_MS;}
