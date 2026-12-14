export const CHESS_CLOCK_LIMITS=Object.freeze({easy:60,normal:45,medium:45,hard:30});
export const LOW_TIME_THRESHOLD=10;
export const COUNTDOWN_BEEP_THRESHOLD=5;

const clamp01=v=>Math.max(0,Math.min(1,Number.isFinite(v)?v:0));
const lerp=(a,b,t)=>a+(b-a)*clamp01(t);

export function clockLimitForDifficulty(difficulty='normal'){
 const key=String(difficulty||'normal').toLowerCase();
 return CHESS_CLOCK_LIMITS[key]??CHESS_CLOCK_LIMITS.normal;
}

export function formatChessClock(seconds){
 const total=Math.ceil(Math.max(0,Number.isFinite(seconds)?seconds:0));
 const mins=Math.floor(total/60),secs=total%60;
 return `${mins}:${String(secs).padStart(2,'0')}`;
}

export function clockTickProfile(remaining,limit=45){
 const rem=Math.max(0,Number.isFinite(remaining)?remaining:0);
 const cap=Math.max(LOW_TIME_THRESHOLD+1,Number.isFinite(limit)?limit:45);
 if(rem>LOW_TIME_THRESHOLD){
  const q=clamp01((cap-rem)/Math.max(1,cap-LOW_TIME_THRESHOLD));
  return {interval:lerp(1.0,0.72,q),intensity:lerp(0.14,0.34,q),phase:'calm'};
 }
 if(rem>COUNTDOWN_BEEP_THRESHOLD){
  const q=clamp01((LOW_TIME_THRESHOLD-rem)/(LOW_TIME_THRESHOLD-COUNTDOWN_BEEP_THRESHOLD));
  return {interval:lerp(0.62,0.46,q),intensity:lerp(0.48,0.72,q),phase:'low'};
 }
 const q=clamp01((COUNTDOWN_BEEP_THRESHOLD-rem)/COUNTDOWN_BEEP_THRESHOLD);
 return {interval:lerp(0.42,0.24,q),intensity:lerp(0.82,1.0,q),phase:'critical'};
}

export function createChessClock(initialDifficulty='normal'){
 let limit=clockLimitForDifficulty(initialDifficulty);
 let remaining={human:limit,ai:limit};
 let activeSide=null;
 let timedOut=null;
 let pulseTimer={human:0,ai:0};
 let beatIndex={human:0,ai:0};

 function reset(difficulty=initialDifficulty){
  limit=clockLimitForDifficulty(difficulty);
  remaining={human:limit,ai:limit};
  activeSide=null;
  timedOut=null;
  pulseTimer={human:0,ai:0};
  beatIndex={human:0,ai:0};
  return snapshot();
 }

 function tick(dt,{active=false,side=null}={}){
  if(!active||timedOut||(side!=='human'&&side!=='ai')||!Number.isFinite(dt)||dt<=0){
   activeSide=null;
   return {expired:null,tickPulse:null,remaining:{...remaining}};
  }
  activeSide=side;
  const next=Math.max(0,remaining[side]-dt);
  remaining[side]=next;
  if(next<=0){
   timedOut=side;
   activeSide=null;
   return {expired:side,tickPulse:null,remaining:{...remaining}};
  }
  const profile=clockTickProfile(next,limit);
  pulseTimer[side]+=dt;
  let tickPulse=null;
  if(pulseTimer[side]>=profile.interval){
   pulseTimer[side]=0;
   const tock=(beatIndex[side]%2)===1;
   beatIndex[side]++;
   tickPulse={
    side,
    remaining:next,
    intensity:profile.intensity,
    interval:profile.interval,
    phase:profile.phase,
    tock
   };
  }
  return {expired:null,tickPulse,remaining:{...remaining}};
 }

 function isLow(side){
  if(side!=='human'&&side!=='ai')return false;
  return remaining[side]<=LOW_TIME_THRESHOLD;
 }

 function snapshot(){
  return {
   limit,
   remaining:{human:remaining.human,ai:remaining.ai},
   activeSide,
   timedOut,
   low:{human:isLow('human'),ai:isLow('ai')}
  };
 }

 return {reset,tick,isLow,snapshot};
}
