import {SPECS} from './engine.mjs';
import {paintStar} from './stellar.mjs';

export const INTRO_STORAGE_KEY='cosmic-pool-intro-seen-v2';
export const INTRO_DURATION_FULL=16.0;
export const INTRO_DURATION_SHORT=3.6;
export const INTRO_ALLOW_SHORT_MODE=false;
export const INTRO_PHASES=Object.freeze(['void','charge','bigbang','nebula','planets','chaos','title']);

const FULL_SCHEDULE=[
 {phase:'void',start:0,end:1.8,kicker:'BEFORE TIME',caption:'In the beginning\u2026 there was nothing.',showLogo:false},
 {phase:'charge',start:1.8,end:3.8,kicker:'SINGULARITY',caption:'A single point of impossible energy\u2026',showLogo:false},
 {phase:'bigbang',start:3.8,end:6.2,kicker:'COSMIC IGNITION',caption:'THE BIG BANG.',showLogo:false},
 {phase:'nebula',start:6.2,end:8.8,kicker:'STARBIRTH',caption:'From dust and fire, a hungry star was born.',showLogo:false},
 {phase:'planets',start:8.8,end:11.8,kicker:'ORBITAL DAWN',caption:'Nine worlds took their orbits\u2026',showLogo:false},
 {phase:'chaos',start:11.8,end:13.7,kicker:'THEN CAME THE CHAOS.',caption:'Then\u2026 the planets went to war.',showLogo:false},
 {phase:'title',start:13.7,end:INTRO_DURATION_FULL,kicker:'SOLAR ARENA READY',caption:'',showLogo:true}
];

const SHORT_SCHEDULE=[
 {phase:'void',start:0,end:0.25,kicker:'COSMIC POOL',caption:'In the beginning\u2026',showLogo:false},
 {phase:'charge',start:0.25,end:0.7,kicker:'SINGULARITY',caption:'Infinite pressure\u2026',showLogo:false},
 {phase:'bigbang',start:0.7,end:1.3,kicker:'COSMIC IGNITION',caption:'THE BIG BANG.',showLogo:false},
 {phase:'nebula',start:1.3,end:1.85,kicker:'STARBIRTH',caption:'A hungry star was born.',showLogo:false},
 {phase:'planets',start:1.85,end:2.4,kicker:'ORBITAL DAWN',caption:'Nine worlds took their orbits\u2026',showLogo:false},
 {phase:'chaos',start:2.4,end:3.0,kicker:'THEN CAME THE CHAOS.',caption:'Then\u2026 the planets went to war.',showLogo:false},
 {phase:'title',start:3.0,end:INTRO_DURATION_SHORT,kicker:'SOLAR ARENA READY',caption:'',showLogo:true}
];

const STARFIELD=Array.from({length:52},(_,i)=>{
 const a=(i*137.508)*Math.PI/180,d=0.14+((i*37)%100)/100*0.84;
 return{x:0.5+Math.cos(a)*d*0.48,y:0.5+Math.sin(a)*d*0.45,r:0.8+(i%3)*0.65,twinkle:(i*1.7)%6.28};
});

const clamp01=v=>Math.max(0,Math.min(1,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const easeOut=t=>1-Math.pow(1-clamp01(t),3);
const easeInOut=t=>t<0.5?2*t*t:1-Math.pow(-2*t+2,2)/2;

function resolveStorage(storage){
 if(typeof storage==='function'){try{return storage();}catch{return null;}}
 return storage||null;
}

export function hasSeenIntro(storage){
 try{return resolveStorage(storage)?.getItem?.(INTRO_STORAGE_KEY)==='1';}catch{return false;}
}

export function markIntroSeen(storage){
 try{resolveStorage(storage)?.setItem?.(INTRO_STORAGE_KEY,'1');return true;}catch{return false;}
}

export function introStateAt(time,{condensed=false}={}){
 const schedule=condensed?SHORT_SCHEDULE:FULL_SCHEDULE;
 const duration=condensed?INTRO_DURATION_SHORT:INTRO_DURATION_FULL;
 const t=Math.max(0,Math.min(duration,Number.isFinite(time)?time:0));
 let idx=schedule.length-1;
 for(let i=0;i<schedule.length;i++){
  if(t<schedule[i].end||i===schedule.length-1){idx=i;break;}
 }
 const seg=schedule[idx];
 const span=Math.max(0.0001,seg.end-seg.start);
 const phaseProgress=clamp01((t-seg.start)/span);
 const flash=seg.phase==='bigbang'?Math.pow(1-phaseProgress,2.4)*0.72:seg.phase==='charge'&&phaseProgress>0.85?((phaseProgress-0.85)/0.15)*0.28:0;
 return{
  condensed:Boolean(condensed),
  duration,
  time:t,
  progress:clamp01(t/duration),
  phase:seg.phase,
  phaseIndex:idx,
  phaseProgress,
  kicker:seg.kicker,
  caption:seg.caption,
  showLogo:seg.showLogo,
  flash:clamp01(flash),
  done:t>=duration
 };
}

function setParam(param,value,time){
 if(!param)return;
 try{
  if(typeof param.setValueAtTime==='function')param.setValueAtTime(value,time);
  else param.value=value;
 }catch{param.value=value;}
}

function rampParam(param,value,time,exp=false){
 if(!param)return;
 try{
  if(exp&&typeof param.exponentialRampToValueAtTime==='function'){
   param.exponentialRampToValueAtTime(Math.max(0.0001,value),time);
   return;
  }
  if(typeof param.linearRampToValueAtTime==='function'){
   param.linearRampToValueAtTime(value,time);
   return;
  }
  if(typeof param.setTargetAtTime==='function'){
   param.setTargetAtTime(value,time,0.05);
   return;
  }
  param.value=value;
 }catch{param.value=value;}
}

function disconnectSafe(node){
 try{node?.disconnect?.();}catch{}
}

function stopSafe(node,at){
 try{node?.stop?.(at);}catch{}
}

export function createIntroSoundtrack(audio){
 const ctx=audio?.ctx;
 if(!audio?.enabled||audio?.musicEnabled===false||!ctx||typeof ctx.createOscillator!=='function'){
  return{get active(){return false;},get nodesCreated(){return 0;},start(){},setPhase(){},stop(){}};
 }
 let active=false,musicBus=null,filter=null,nodesCreated=0;
 const liveNodes=[];
 const voices={};
 const timers=new Set();

 const clearTimers=()=>{
  for(const id of timers)clearInterval(id);
  timers.clear();
 };

 const register=(node)=>{
  liveNodes.push(node);
  nodesCreated++;
  return node;
 };

 const voiceTone=(freq,duration,gainVal,type='triangle',delay=0,endFreq=freq)=>{
  if(!active||!musicBus)return;
  const at=(ctx.currentTime||0)+delay;
  const o=register(ctx.createOscillator()),g=register(ctx.createGain());
  o.type=type;
  setParam(o.frequency,freq,at);
  if(endFreq!==freq)rampParam(o.frequency,Math.max(18,endFreq),at+duration,true);
  setParam(g.gain,0.0001,at);
  rampParam(g.gain,Math.max(0.001,gainVal),at+0.012,true);
  rampParam(g.gain,0.0001,at+duration,true);
  o.connect(g);
  g.connect(musicBus);
  o.start(at);
  o.stop(at+duration+0.03);
 };

 const triggerBigBangHit=(condensed)=>{
  if(!active||!musicBus)return;
  const now=ctx.currentTime||0;
  // Sub-bass punch + boom
  voiceTone(135,condensed?0.55:1.35,0.48,'sine',0,34);
  voiceTone(98,condensed?0.45:0.95,0.34,'triangle',0,49);
  voiceTone(293.66,0.45,0.14,'sine',0.04,587.33);
  // Filtered cosmic shockwave sweep
  if(typeof ctx.createBuffer==='function'&&ctx.sampleRate){
   try{
    const dur=condensed?0.55:1.4,len=Math.max(128,Math.floor(ctx.sampleRate*dur));
    const buf=ctx.createBuffer(1,len,ctx.sampleRate),ch=buf.getChannelData(0);
    for(let i=0;i<len;i++)ch[i]=(Math.random()*2-1)*Math.pow(1-i/len,1.6);
    const src=register(ctx.createBufferSource()),g=register(ctx.createGain());
    src.buffer=buf;
    if(typeof ctx.createBiquadFilter==='function'){
     const nf=register(ctx.createBiquadFilter());
     nf.type='lowpass';
     setParam(nf.frequency,2400,now);
     rampParam(nf.frequency,180,now+dur,true);
     src.connect(nf);
     nf.connect(g);
    }else{
     src.connect(g);
    }
    setParam(g.gain,0.22,now);
    rampParam(g.gain,0.0001,now+dur,true);
    g.connect(musicBus);
    src.start(now);
   }catch{}
  }
 };

 function stop(){
  clearTimers();
  if(!active&&!liveNodes.length)return;
  active=false;
  const now=ctx.currentTime||0;
  if(musicBus?.gain){
   setParam(musicBus.gain,musicBus.gain.value||0.01,now);
   rampParam(musicBus.gain,0.0001,now+0.04,false);
  }
  for(const node of liveNodes){
   stopSafe(node,now+0.05);
   disconnectSafe(node);
  }
  liveNodes.length=0;
  musicBus=null;
  filter=null;
  for(const k of Object.keys(voices))delete voices[k];
 }

 function start({condensed=false}={}){
  stop();
  if(ctx.state==='suspended')ctx.resume?.().catch(()=>{});
  active=true;
  const now=ctx.currentTime||0;
  const dest=audio.master||ctx.destination;
  musicBus=register(ctx.createGain());
  setParam(musicBus.gain,0.001,now);
  rampParam(musicBus.gain,0.52,now+0.02,false);

  if(typeof ctx.createBiquadFilter==='function'){
   filter=register(ctx.createBiquadFilter());
   filter.type='lowpass';
   setParam(filter.frequency,750,now);
   if(filter.Q)setParam(filter.Q,1.4,now);
   musicBus.connect(filter);
   filter.connect(dest);
  }else{
   musicBus.connect(dest);
  }

  // Immediate multi-layered cosmic drone pad (D minor / suspended mystery)
  const specs=[
   ['d2',73.42,'triangle',0.28,0],
   ['a2',110.0,'sine',0.22,0],
   ['d3',146.83,'sawtooth',0.11,0],
   ['f3',174.61,'triangle',0.10,0],
   ['a3',220.0,'sawtooth',0.08,7],
   ['d5',587.33,'sine',0.045,-5]
  ];
  for(const [key,freq,type,gainVal,det] of specs){
   const osc=register(ctx.createOscillator()),g=register(ctx.createGain());
   osc.type=type;
   setParam(osc.frequency,freq,now);
   if(osc.detune&&det)setParam(osc.detune,det,now);
   setParam(g.gain,0.0001,now);
   rampParam(g.gain,gainVal,now+0.025,true);
   osc.connect(g);
   g.connect(musicBus);
   osc.start(now);
   voices[key]={osc,gain:g};
  }
  setPhase('void',{condensed});
 }

 function setPhase(phase,{condensed=false}={}){
  if(!active||!musicBus)return;
  clearTimers();
  const now=ctx.currentTime||0;
  switch(phase){
   case 'void':
    if(filter?.frequency){
     setParam(filter.frequency,750,now);
     rampParam(filter.frequency,950,now+(condensed?0.24:1.7),true);
    }
    break;
   case 'charge':{
    const dur=condensed?0.44:1.95;
    if(filter?.frequency)rampParam(filter.frequency,2400,now+dur,true);
    if(voices.d3?.osc?.frequency)rampParam(voices.d3.osc.frequency,293.66,now+dur,true);
    if(voices.f3?.osc?.frequency)rampParam(voices.f3.osc.frequency,220.0,now+dur,true);
    // Singularity rhythmic pulse
    const lfo=register(ctx.createOscillator()),lfoGain=register(ctx.createGain());
    lfo.type='sine';
    setParam(lfo.frequency,3.8,now);
    setParam(lfoGain.gain,0.06,now);
    lfo.connect(lfoGain);
    lfoGain.connect(musicBus.gain);
    lfo.start(now);
    lfo.stop(now+dur);
    break;
   }
   case 'bigbang':
    if(filter?.frequency){
     setParam(filter.frequency,3200,now);
     rampParam(filter.frequency,1650,now+(condensed?0.55:2.1),true);
    }
    if(voices.d3?.osc?.frequency)setParam(voices.d3.osc.frequency,146.83,now);
    if(voices.f3?.osc?.frequency)rampParam(voices.f3.osc.frequency,185.0,now+0.08,true); // Major 3rd bloom (F#3)
    if(voices.d2?.gain)rampParam(voices.d2.gain,0.34,now+0.1,true);
    triggerBigBangHit(condensed);
    break;
   case 'nebula':{
    const notes=[293.66,440.0,369.99,587.33];
    if(filter?.frequency)rampParam(filter.frequency,1450,now+(condensed?0.5:2.2),true);
    notes.forEach((f,i)=>voiceTone(f,condensed?0.28:0.75,0.085,'sine',i*(condensed?0.12:0.52)));
    break;
   }
   case 'planets':{
    if(filter?.frequency)rampParam(filter.frequency,1850,now+(condensed?0.5:2.6),true);
    const motif=[293.66,369.99,440.0,493.88,587.33,440.0,369.99,329.63,293.66];
    const stepDur=condensed?0.055:0.31;
    motif.forEach((f,i)=>voiceTone(f,condensed?0.22:0.42,0.085,'triangle',i*stepDur));
    break;
   }
   case 'chaos':{
    if(filter?.frequency)rampParam(filter.frequency,2200,now+0.25,true);
    const groove=[146.83,293.66,220.0,196.0,174.61,146.83,174.61,220.0];
    let step=0;
    const playStep=()=>{
     if(!active)return;
     const freq=groove[step%groove.length];
     voiceTone(freq,0.16,step%2===0?0.15:0.10,step%2===0?'square':'triangle',0,freq*0.99);
     if(step%4===0)voiceTone(587.33,0.1,0.065,'square',0,587.33);
     step++;
    };
    playStep();
    const id=setInterval(playStep,condensed?110:210);
    timers.add(id);
    break;
   }
   case 'title':{
    if(filter?.frequency)rampParam(filter.frequency,1350,now+0.6,true);
    if(voices.f3?.osc?.frequency)setParam(voices.f3.osc.frequency,185.0,now);
    const chord=[293.66,369.99,440.0,587.33];
    const sustain=condensed?0.55:2.1;
    chord.forEach((f,i)=>voiceTone(f,sustain,0.075,'triangle',i*0.045));
    voiceTone(880.0,sustain*0.8,0.06,'sine',0.22,882.0);
    break;
   }
   default:
    break;
  }
 }

 return{
  get active(){return active;},
  get nodesCreated(){return nodesCreated;},
  start,
  setPhase,
  stop
 };
}

export function playIntroCue(audio,phase){
 if(!audio||typeof audio.tone!=='function')return;
 // Subtle accent transients layered under the continuous soundtrack
 switch(phase){
  case 'charge':
   audio.tone(184,1.2,0.03,'sine',0.1,440);
   break;
  case 'bigbang':
   audio.tone(98,0.7,0.06,'triangle',0,28);
   audio.tone(1174.66,0.35,0.045,'sine',0.03,587.33);
   break;
  case 'nebula':
   audio.tone(440,0.45,0.035,'sine',0.05,442);
   break;
  case 'planets':
   audio.tone(587.33,0.18,0.04,'triangle',0.02,590);
   break;
  case 'chaos':
   audio.tone(170,0.1,0.065,'square',0.12,96);
   audio.tone(660,0.08,0.055,'triangle',0.55,440);
   break;
  case 'title':
   audio.tone(587.33,0.35,0.055,'triangle',0,587.33);
   audio.tone(783.99,0.45,0.06,'sine',0.12,786);
   break;
  default:
   break;
 }
}

function makeParticlePool(count){
 return Array.from({length:count},(_,i)=>({
  angle:(i/count)*Math.PI*2+(i%5)*0.21,
  radius:0.18+((i*29)%100)/100*0.82,
  speed:0.75+((i*17)%10)*0.08,
  size:1.5+((i*13)%5)*0.9,
  color:i%4===0?'#fff4d6':i%4===1?'#d7b47e':i%4===2?'#66d2d6':'#d4ed97'
 }));
}

function drawPlanetBody(ctx,x,y,r,spec,alpha){
 ctx.save();
 ctx.globalAlpha=alpha;
 if(spec.id==='saturn'||spec.id==='uranus'){
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(spec.id==='saturn'?-0.35:0.42);
  ctx.strokeStyle=spec.id==='saturn'?'rgba(235,208,150,0.75)':'rgba(170,228,232,0.55)';
  ctx.lineWidth=Math.max(1.5,r*0.24);
  ctx.beginPath();
  ctx.ellipse(0,0,r*1.85,r*0.58,0,0,Math.PI*2);
  ctx.stroke();
  ctx.restore();
 }
 const grad=ctx.createRadialGradient(x-r*0.32,y-r*0.32,r*0.1,x,y,r);
 grad.addColorStop(0,'#fff8ea');
 grad.addColorStop(0.28,spec.color);
 grad.addColorStop(1,'#141b19');
 ctx.fillStyle=grad;
 ctx.beginPath();
 ctx.arc(x,y,r,0,Math.PI*2);
 ctx.fill();
 ctx.strokeStyle='rgba(255,248,234,0.28)';
 ctx.lineWidth=1;
 ctx.stroke();
 ctx.restore();
}

function drawSparks(ctx,x,y,progress,count,color){
 if(progress<=0||progress>=1)return;
 ctx.save();
 ctx.globalAlpha=Math.max(0,1-progress);
 for(let i=0;i<count;i++){
  const a=(i/count)*Math.PI*2+0.4;
  const dist=8+progress*76*(0.7+(i%3)*0.22);
  const sx=x+Math.cos(a)*dist,sy=y+Math.sin(a)*dist;
  ctx.fillStyle=i%2===0?'#fff7df':color;
  ctx.beginPath();
  ctx.arc(sx,sy,2.4*(1-progress*0.55),0,Math.PI*2);
  ctx.fill();
 }
 ctx.strokeStyle=color;
 ctx.lineWidth=2.5*(1-progress);
 ctx.beginPath();
 ctx.arc(x,y,14+progress*56,0,Math.PI*2);
 ctx.stroke();
 ctx.restore();
}

function drawIntroCanvas(ctx,w,h,state,particles,reduced){
 if(!ctx)return;
 const cx=w*0.5,cy=h*0.44;
 const p=state.phaseProgress;

 // Base cosmic void
 ctx.clearRect(0,0,w,h);
 const bgAlpha=state.phaseIndex<=1?1:0.96;
 ctx.fillStyle=state.phaseIndex===0?'#050706':'#0c1210';
 ctx.fillRect(0,0,w,h);
 if(state.phaseIndex>=2){
  const bg=ctx.createRadialGradient(cx,cy,20,cx,cy,w*0.65);
  bg.addColorStop(0,state.phaseIndex>=3?'rgba(32,54,48,0.65)':'rgba(215,180,126,0.25)');
  bg.addColorStop(0.55,'rgba(17,23,21,0.92)');
  bg.addColorStop(1,`rgba(8,12,11,${bgAlpha})`);
  ctx.fillStyle=bg;
  ctx.fillRect(0,0,w,h);
 }

 // Background starfield fades in smoothly during Big Bang
 if(state.phaseIndex>=2){
  const starFade=state.phaseIndex===2?easeOut(p):1;
  const titleDim=state.phase==='title'?lerp(1,0.52,p):1;
  ctx.save();
  for(const st of STARFIELD){
   const tw=reduced?0.75:0.45+0.45*Math.sin(state.time*2.1+st.twinkle);
   ctx.globalAlpha=starFade*titleDim*tw*0.78;
   ctx.fillStyle='#eee9d8';
   ctx.beginPath();
   ctx.arc(st.x*w,st.y*h,st.r,0,Math.PI*2);
   ctx.fill();
  }
  ctx.restore();
 }

 // Phase 0: Void micro-embers right before singularity
 if(state.phase==='void'&&p>0.58){
  const k=(p-0.58)/0.42;
  ctx.save();
  ctx.globalAlpha=k*0.72;
  ctx.fillStyle='#d7b47e';
  ctx.beginPath();
  ctx.arc(cx,cy,1.5+k*3.5,0,Math.PI*2);
  ctx.fill();
  ctx.restore();
 }

 // Phase 1: Singularity charge & inward spiral particles
 if(state.phase==='charge'){
  const coreR=lerp(4,26,easeInOut(p));
  ctx.save();
  for(const pt of particles){
   const reach=(1-p*0.84)*pt.radius*Math.min(w,h)*0.55;
   const ang=pt.angle+(reduced?0.2:p*3.8*pt.speed);
   const px=cx+Math.cos(ang)*reach,py=cy+Math.sin(ang)*reach;
   ctx.globalAlpha=0.28+p*0.65;
   ctx.strokeStyle=pt.color;
   ctx.lineWidth=pt.size*0.75;
   ctx.beginPath();
   ctx.moveTo(px,py);
   ctx.lineTo(lerp(px,cx,0.18),lerp(py,cy,0.18));
   ctx.stroke();
  }
  const glow=ctx.createRadialGradient(cx,cy,2,cx,cy,coreR*4.4);
  glow.addColorStop(0,'#ffffff');
  glow.addColorStop(0.35,'#f3d48c');
  glow.addColorStop(1,'rgba(215,180,126,0)');
  ctx.fillStyle=glow;
  ctx.beginPath();
  ctx.arc(cx,cy,coreR*4.4,0,Math.PI*2);
  ctx.fill();
  ctx.restore();
 }

 // Phase 2: Big Bang shockwave rings, core expansion & burst particles (2.4s readable bloom)
 if(state.phase==='bigbang'){
  const burst=1-Math.pow(1-clamp01(p),2.2);
  ctx.save();
  // Expanding golden nebula fireball
  const core=ctx.createRadialGradient(cx,cy,8,cx,cy,lerp(48,Math.min(w,h)*0.42,burst));
  core.addColorStop(0,'rgba(255,248,225,0.85)');
  core.addColorStop(0.32,'rgba(215,180,126,0.42)');
  core.addColorStop(0.68,'rgba(102,210,214,0.14)');
  core.addColorStop(1,'rgba(17,23,21,0)');
  ctx.globalAlpha=Math.max(0.25,1-p*0.55);
  ctx.fillStyle=core;
  ctx.beginPath();
  ctx.arc(cx,cy,lerp(48,Math.min(w,h)*0.42,burst),0,Math.PI*2);
  ctx.fill();

  const ringColors=['#fff7df','#d7b47e','#66d2d6'];
  for(let ring=0;ring<3;ring++){
   const rp=clamp01((p-ring*0.12)/0.88);
   if(rp<=0)continue;
   ctx.globalAlpha=(1-rp)*0.82;
   ctx.strokeStyle=ringColors[ring];
   ctx.lineWidth=lerp(11,2,rp);
   ctx.beginPath();
   ctx.arc(cx,cy,easeOut(rp)*Math.min(w,h)*0.72,0,Math.PI*2);
   ctx.stroke();
  }
  for(const pt of particles){
   const dist=burst*pt.radius*Math.min(w,h)*0.72*(reduced?0.55:1);
   const px=cx+Math.cos(pt.angle)*dist,py=cy+Math.sin(pt.angle)*dist;
   ctx.globalAlpha=(1-p*0.55)*0.92;
   ctx.fillStyle=pt.color;
   ctx.beginPath();
   ctx.arc(px,py,pt.size*(1.35-p*0.45),0,Math.PI*2);
   ctx.fill();
  }
  ctx.restore();
 }

 // Phase 3+: Dual accretion nebula rings & smooth Sun ignition
 if(state.phaseIndex>=3){
  const nebulaFade=state.phase==='nebula'?easeOut(p):state.phase==='title'?0.34:0.72;
  ctx.save();
  ctx.globalAlpha=nebulaFade*0.44;
  const neb=ctx.createRadialGradient(cx,cy,26,cx,cy,Math.min(w,h)*0.5);
  neb.addColorStop(0,'rgba(215,180,126,0.5)');
  neb.addColorStop(0.45,'rgba(102,210,214,0.18)');
  neb.addColorStop(1,'rgba(17,23,21,0)');
  ctx.fillStyle=neb;
  ctx.beginPath();
  ctx.ellipse(cx,cy,Math.min(w,h)*0.52,Math.min(w,h)*0.32,reduced?0:state.time*0.09,0,Math.PI*2);
  ctx.fill();

  if(state.phase==='nebula'){
   // Counter-rotating proto-solar dust rings contracting toward star
   for(let rIdx=0;rIdx<2;rIdx++){
    const squeeze=1-easeInOut(p)*0.42;
    ctx.globalAlpha=0.28*(1-p*0.35);
    ctx.strokeStyle=rIdx===0?'#d7b47e':'#66d2d6';
    ctx.lineWidth=2.5-rIdx;
    ctx.beginPath();
    ctx.ellipse(cx,cy,(160+rIdx*65)*squeeze,(86+rIdx*36)*squeeze,reduced?0:(rIdx===0?state.time*0.25:-state.time*0.18),0,Math.PI*2);
    ctx.stroke();
   }
  }
  ctx.restore();

  const starScale=state.phase==='nebula'?lerp(0.18,1.0,easeOut(p)):state.phase==='title'?0.84:1;
  const sunDim=state.phase==='title'?0.48:1;
  ctx.save();
  ctx.globalAlpha=sunDim;
  paintStar(ctx,{x:cx,y:cy,r:46*starScale},state.phaseIndex>=4?9:6,state.time,{reduced,pulse:state.phase==='nebula'?p:0.25,label:false});
  ctx.restore();
 }

 // Phase 4+: Nine worlds condense staggered onto orbits
 if(state.phaseIndex>=4){
  const orbitAppear=state.phase==='planets'?p:1;
  const dimFactor=state.phase==='title'?0.34:1;
  const orbitStart=state.condensed?1.85:8.8;
  const orbitPositions=SPECS.map((spec,i)=>{
   const ringR=92+i*30;
   const baseAngle=i*0.78+0.4;
   const speed=reduced?0:(0.22-i*0.015);
   const a=baseAngle+(state.time-orbitStart)*speed;
   return{
    spec,ringR,
    x:cx+Math.cos(a)*ringR*1.28,
    y:cy+Math.sin(a)*ringR*0.62,
    r:Math.max(8,spec.r*0.76)
   };
  });

  // Draw dashed orbital tracks
  ctx.save();
  ctx.setLineDash([4,7]);
  ctx.lineWidth=1;
  for(let i=0;i<orbitPositions.length;i++){
   const appear=state.phase==='planets'?clamp01((orbitAppear*1.15-i*0.085)/0.35):1;
   if(appear<=0)continue;
   const pos=orbitPositions[i];
   ctx.globalAlpha=appear*0.24*dimFactor;
   ctx.strokeStyle='#d7b47e';
   ctx.beginPath();
   ctx.ellipse(cx,cy,pos.ringR*1.28,pos.ringR*0.62,0,0,Math.PI*2);
   ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();

  // Phase 5 ('chaos'): 3-stage Pluto break shot colliding with Jupiter & Earth!
  let plutoOverride=null,jupiterOverride=null,earthOverride=null;
  if(state.phase==='chaos'){
   const plutoBase=orbitPositions[8],jupBase=orbitPositions[4],earthBase=orbitPositions[2];
   const aimT=clamp01(p/0.28),shot1=clamp01((p-0.28)/0.32),shot2=clamp01((p-0.60)/0.40);
   const strikePos={x:lerp(jupBase.x,cx,0.18),y:lerp(jupBase.y,cy,0.18)};
   if(p<0.28){
    plutoOverride={x:plutoBase.x,y:plutoBase.y};
    ctx.save();
    ctx.strokeStyle='rgba(212,237,151,0.88)';
    ctx.lineWidth=2.5;
    ctx.setLineDash([8,6]);
    ctx.beginPath();
    ctx.moveTo(plutoBase.x,plutoBase.y);
    ctx.lineTo(lerp(plutoBase.x,strikePos.x,aimT),lerp(plutoBase.y,strikePos.y,aimT));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
   }else if(p<0.60){
    plutoOverride={x:lerp(plutoBase.x,strikePos.x,easeInOut(shot1)),y:lerp(plutoBase.y,strikePos.y,easeInOut(shot1))};
   }else{
    const reboundX=strikePos.x-135*shot2,reboundY=strikePos.y+82*shot2;
    plutoOverride={x:reboundX,y:reboundY};
    jupiterOverride={x:lerp(jupBase.x,earthBase.x,easeOut(shot2)*0.9),y:lerp(jupBase.y,earthBase.y,easeOut(shot2)*0.9)};
    earthOverride={x:earthBase.x+Math.max(0,shot2-0.45)*110,y:earthBase.y-Math.max(0,shot2-0.45)*58};
   }
   if(shot2>0)drawSparks(ctx,strikePos.x,strikePos.y,clamp01(shot2*2.2),10,'#d4ed97');
   if(shot2>0.48)drawSparks(ctx,earthBase.x,earthBase.y,clamp01((shot2-0.48)*2.5),10,'#66d2d6');
  }

  for(let i=0;i<orbitPositions.length;i++){
   const appear=state.phase==='planets'?clamp01((orbitAppear*1.15-i*0.085)/0.35):1;
   if(appear<=0)continue;
   let pos=orbitPositions[i];
   if(i===8&&plutoOverride)pos={...pos,...plutoOverride};
   if(i===4&&jupiterOverride)pos={...pos,...jupiterOverride};
   if(i===2&&earthOverride)pos={...pos,...earthOverride};
   drawPlanetBody(ctx,pos.x,pos.y,pos.r*(0.45+0.55*easeOut(appear)),pos.spec,appear*dimFactor);
   if(state.phase==='planets'&&appear>0.05&&appear<0.98){
    ctx.save();
    ctx.globalAlpha=(1-appear)*0.75;
    ctx.strokeStyle='#fff7df';
    ctx.lineWidth=1.8;
    ctx.beginPath();
    ctx.arc(pos.x,pos.y,pos.r*(1+appear*1.3),0,Math.PI*2);
    ctx.stroke();
    ctx.restore();
   }
  }
 }

 // Full-screen Big Bang flash overlay
 if(state.flash>0.01&&!reduced){
  ctx.save();
  ctx.globalAlpha=state.flash;
  ctx.fillStyle='#fff9e8';
  ctx.fillRect(0,0,w,h);
  ctx.restore();
 }
}

export function createIntroPlayer({overlay,canvas,kickerEl,captionEl,logoEl,skipBtn,promptEl=null,audio,storage=()=>globalThis.localStorage,allowShort=INTRO_ALLOW_SHORT_MODE,reducedMotion=false,doc=globalThis.document,translateState=null}={}){
 let active=false,finished=false,condensed=false,waitingForAudio=false,elapsed=0,lastPhase=null,onFinishCb=null;
 let soundtrack=null,runToken=0;
 const ctx=canvas?.getContext?.('2d')||null;
 const w=canvas?.width||1400,h=canvas?.height||780;
 const particleCount=reducedMotion||((globalThis.window?.innerWidth||1024)<=700)?36:60;
 const particles=makeParticlePool(particleCount);

 const renderDOM=state=>{
  const localized=translateState?translateState(state):state;
  const kicker=localized?.kicker??state.kicker;
  const caption=localized?.caption??state.caption;
  if(overlay?.dataset){
   overlay.dataset.phase=state.phase;
   overlay.dataset.mode=state.condensed?'short':'full';
   overlay.dataset.waiting=waitingForAudio?'true':'false';
  }
  if(kickerEl)kickerEl.textContent=kicker;
  if(captionEl){
   captionEl.textContent=caption;
   captionEl.hidden=!caption;
  }
  if(logoEl)logoEl.hidden=!state.showLogo;
  if(promptEl)promptEl.hidden=!waitingForAudio;
 };

 function beginPlayback(){
  if(!active||finished||!waitingForAudio)return;
  waitingForAudio=false;
  elapsed=0;
  const state=introStateAt(0,{condensed});
  lastPhase=state.phase;
  renderDOM(state);
  drawIntroCanvas(ctx,w,h,state,particles,Boolean(reducedMotion));
  soundtrack=createIntroSoundtrack(audio);
  soundtrack.start({condensed});
  playIntroCue(audio,state.phase);
 }

 const unlockAndStart=()=>{
  audio?.unlock?.();
  if(waitingForAudio){
   const res=audio?.ctx?.resume?.();
   if(res&&typeof res.then==='function'){
    const tok=runToken;
    res.then(()=>{
     if(tok===runToken&&active&&!finished&&waitingForAudio)beginPlayback();
    }).catch(()=>{
     if(tok===runToken&&active&&!finished&&waitingForAudio)beginPlayback();
    });
    if(audio?.ctx?.state==='running')beginPlayback();
   }else{
    beginPlayback();
   }
  }
 };

 const onKeyDown=e=>{
  if(!active)return;
  if(waitingForAudio){
   e.preventDefault?.();
   e.stopPropagation?.();
   if(e?.key==='Escape'){skip();return;}
   unlockAndStart();
   return;
  }
  if(e?.key==='Escape'||e?.key==='Enter'||e?.key===' '||e?.key==='Spacebar'){
   e.preventDefault?.();
   e.stopPropagation?.();
   skip();
  }
 };

 const onOverlayPointer=e=>{
  if(skipBtn&&e?.target&&(e.target===skipBtn||skipBtn.contains?.(e.target)))return;
  unlockAndStart();
 };
 const onPromptClick=e=>{
  e?.stopPropagation?.();
  unlockAndStart();
 };
 const onSkipClick=e=>{
  e?.stopPropagation?.();
  audio?.unlock?.();
  skip();
 };

 function detachListeners(){
  skipBtn?.removeEventListener?.('click',onSkipClick);
  promptEl?.removeEventListener?.('click',onPromptClick);
  overlay?.removeEventListener?.('pointerdown',onOverlayPointer);
  doc?.removeEventListener?.('keydown',onKeyDown,true);
 }

 function attachListeners(){
  detachListeners();
  skipBtn?.addEventListener?.('click',onSkipClick);
  promptEl?.addEventListener?.('click',onPromptClick);
  overlay?.addEventListener?.('pointerdown',onOverlayPointer);
  doc?.addEventListener?.('keydown',onKeyDown,true);
 }

 function finish(skipped){
  if(finished)return;
  runToken++;
  active=false;
  waitingForAudio=false;
  finished=true;
  soundtrack?.stop?.();
  soundtrack=null;
  detachListeners();
  if(overlay)overlay.hidden=true;
  if(promptEl)promptEl.hidden=true;
  markIntroSeen(storage);
  const cb=onFinishCb;
  onFinishCb=null;
  cb?.({skipped,condensed});
 }

 function start({forceFull=false,allowShort:startAllowShort=allowShort,onFinish=null}={}){
  runToken++;
  const tok=runToken;
  soundtrack?.stop?.();
  soundtrack=null;
  const seen=hasSeenIntro(storage);
  condensed=Boolean(startAllowShort)&&!forceFull&&seen;
  elapsed=0;
  lastPhase=null;
  finished=false;
  active=true;
  onFinishCb=onFinish;
  audio?.unlock?.();

  const audioCtx=audio?.ctx;
  const blocked=Boolean(audio?.enabled&&audioCtx&&audioCtx.state&&audioCtx.state!=='running');
  waitingForAudio=blocked;

  if(overlay)overlay.hidden=false;
  attachListeners();
  const state=introStateAt(0,{condensed});
  lastPhase=state.phase;
  renderDOM(state);
  drawIntroCanvas(ctx,w,h,state,particles,Boolean(reducedMotion));
  if(!blocked){
   soundtrack=createIntroSoundtrack(audio);
   soundtrack.start({condensed});
   playIntroCue(audio,state.phase);
  }else if(typeof audioCtx?.resume==='function'){
   Promise.resolve(audioCtx.resume()).then(()=>{
    if(tok===runToken&&active&&!finished&&waitingForAudio&&audioCtx.state==='running'){
     beginPlayback();
    }
   }).catch(()=>{});
  }
  try{(waitingForAudio&&promptEl?promptEl:skipBtn)?.focus?.({preventScroll:true});}catch{}
 }

 function skip(){
  if(!active||finished)return;
  finish(true);
 }

 function tick(dt){
  if(!active||finished)return false;
  if(waitingForAudio){
   if(!audio?.enabled||!audio?.ctx||audio.ctx.state==='running'){
    beginPlayback();
   }else{
    return true;
   }
  }
  elapsed+=Math.max(0,Number(dt)||0);
  const state=introStateAt(elapsed,{condensed});
  renderDOM(state);
  if(state.phase!==lastPhase){
   lastPhase=state.phase;
   soundtrack?.setPhase?.(state.phase,{condensed});
   playIntroCue(audio,state.phase);
  }
  drawIntroCanvas(ctx,w,h,state,particles,Boolean(reducedMotion));
  if(state.done){
   finish(false);
   return false;
  }
  return true;
 }

 return{
  get active(){return active;},
  get condensed(){return condensed;},
  get waitingForAudio(){return waitingForAudio;},
  get soundtrack(){return soundtrack;},
  get elapsed(){return elapsed;},
  start,
  skip,
  tick
 };
}
