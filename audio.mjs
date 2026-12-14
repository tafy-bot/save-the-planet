export class PoolAudio{
 constructor(enabled=true,musicEnabled=true){this.enabled=enabled;this.musicEnabled=musicEnabled;this.musicState='paused';this.musicDuck=1;this.ctx=null;this.lastImpact=-10;}
 unlock(){if(!this.enabled)return;try{if(!this.ctx){this.ctx=new (window.AudioContext||window.webkitAudioContext)();this.master=this.ctx.createGain();this.master.gain.value=.32;if(typeof this.ctx.createDynamicsCompressor==='function'){this.limiter=this.ctx.createDynamicsCompressor();this.limiter.threshold?.setValueAtTime?.(-6,this.ctx.currentTime||0);this.limiter.knee?.setValueAtTime?.(12,this.ctx.currentTime||0);this.limiter.ratio?.setValueAtTime?.(4,this.ctx.currentTime||0);this.limiter.attack?.setValueAtTime?.(.003,this.ctx.currentTime||0);this.limiter.release?.setValueAtTime?.(.12,this.ctx.currentTime||0);this.master.connect(this.limiter);this.limiter.connect(this.ctx.destination);}else{this.master.connect(this.ctx.destination);}this.musicGain=this.ctx.createGain();this.musicGain.gain.value=0;this.musicGain.connect(this.master);}if(this.ctx.state==='suspended')Promise.resolve(this.ctx.resume?.()).then(()=>this.applyMusicState()).catch(()=>{});this.loadMusic();this.applyMusicState();}catch{this.enabled=false;}}
 loadMusic(){
  if(!this.ctx||!this.musicEnabled||this.musicSource)return Promise.resolve();if(this.musicLoading)return this.musicLoading;
  this.musicLoading=(async()=>{const response=await fetch(new URL('./assets/black-hole-sun-theme.mp3',import.meta.url));if(!response.ok)throw new Error('Soundtrack HTTP '+response.status);const buffer=await this.ctx.decodeAudioData(await response.arrayBuffer()),source=this.ctx.createBufferSource();source.buffer=buffer;source.loop=true;source.loopStart=0;source.loopEnd=buffer.duration;source.connect(this.musicGain);source.start();this.musicSource=source;this.applyMusicState();})().catch(error=>{console.warn('Soundtrack unavailable',error);}).finally(()=>{this.musicLoading=null;});
  return this.musicLoading;
 }
 applyMusicState(fadeOverride=null){
  if(!this.musicGain)return;
  const base=!this.musicEnabled||['intro','paused','lost','won'].includes(this.musicState)?0:this.musicState==='menu'?.25:this.musicState==='ending'?.15:.3;
  const duck=['ready','rolling'].includes(this.musicState)?this.musicDuck:1;
  const level=base*duck;
  const fade=fadeOverride!==null?fadeOverride:(this.musicState==='intro'?.04:['lost','won'].includes(this.musicState)?.6:.2);
  this.musicGain.gain.setTargetAtTime(level,this.ctx.currentTime,fade);
 }
 syncMusic(state){if(state===this.musicState)return;this.musicState=state;this.applyMusicState();}
 setMusicDuck(factor=1){
  const next=Math.max(.25,Math.min(1,Number.isFinite(factor)?factor:1));
  if(Math.abs(next-this.musicDuck)<.015)return;
  const rising=next>this.musicDuck;
  this.musicDuck=next;
  this.applyMusicState(rising?.35:.22);
 }
 setMusicEnabled(on){this.musicEnabled=on;if(on)this.unlock();this.applyMusicState();}
 tone(freq,duration=.12,gain=.2,type='sine',delay=0,end=freq){if(!this.enabled||!this.ctx||this.ctx.state==='closed')return;if(this.ctx.state==='suspended')this.ctx.resume?.().catch(()=>{});const now=this.ctx.currentTime+delay,o=this.ctx.createOscillator(),g=this.ctx.createGain();o.type=type;o.frequency.setValueAtTime(freq,now);o.frequency.exponentialRampToValueAtTime(Math.max(15,end),now+duration);g.gain.setValueAtTime(.0001,now);g.gain.exponentialRampToValueAtTime(Math.max(.001,gain),now+.008);g.gain.exponentialRampToValueAtTime(.0001,now+duration);o.connect(g);g.connect(this.master);o.start(now);o.stop(now+duration+.02);}
 explosion(){if(!this.enabled||!this.ctx||this.ctx.state==='closed')return;if(this.ctx.state==='suspended')this.ctx.resume?.().catch(()=>{});const ctx=this.ctx,at=ctx.currentTime+.48,length=Math.floor(ctx.sampleRate*.65),buffer=ctx.createBuffer(1,length,ctx.sampleRate),samples=buffer.getChannelData(0);for(let i=0;i<length;i++)samples[i]=(Math.random()*2-1)*(1-i/length)**2;const noise=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();noise.buffer=buffer;filter.type='lowpass';filter.frequency.setValueAtTime(2000,at);filter.frequency.exponentialRampToValueAtTime(100,at+.65);gain.gain.setValueAtTime(.24,at);gain.gain.exponentialRampToValueAtTime(.001,at+.65);noise.connect(filter);filter.connect(gain);gain.connect(this.master);noise.start(at);this.tone(100,.7,.2,'sine',.48,22);}
 event(type,data={}){if(!this.enabled||!this.ctx)return;const now=this.ctx.currentTime;
  if(['collision','rail'].includes(type)){if(now-this.lastImpact<.035)return;this.lastImpact=now;this.tone(type==='rail'?170:700,.055,Math.min(.25,.035+(data.speed||100)/1800),'triangle',0,type==='rail'?90:200);}
  if(type==='miss')this.tone(180,.22,.09,'triangle',0,90);
  if(type==='shot')this.tone(130,.08,.14,'triangle',0,60);
  if(type==='sink'){const heat=data.charge||0;[440,660,880].forEach((f,i)=>this.tone(f*(1+heat*.35),.26,.12,'sine',i*.065));this.tone(42+heat*65,.7,.08,'sine',.08,30+heat*45);}
  if(type==='player-ready'){[392,494,622].forEach((f,i)=>this.tone(f,.8,.12,'triangle',i*.14));}
  if(type==='lose'){this.explosion();this.tone(160,.65,.22,'triangle',0,32);this.tone(83,.9,.16,'sine',.1,25);}
  if(type==='collapse'){this.tone(62,3,.21,'sine',0,24);this.tone(170,2.5,.09,'triangle',.15,400);[196,294,392].forEach((f,i)=>this.tone(f,2.9,.08,'sine',2+i*.15));}
 }
 clockTick({intensity=.2,tock=false,phase='calm'}={}){
  if(!this.enabled||!this.ctx||this.ctx.state==='closed')return;
  if(this.ctx.state==='suspended')this.ctx.resume?.().catch(()=>{});
  const ctx=this.ctx,now=ctx.currentTime||0,k=Math.max(0,Math.min(1,Number.isFinite(intensity)?intensity:.2));
  // Layer 1: dry mechanical escapement impulse (TIK 2900 Hz / TAK 2050 Hz) + pallet micro-click
  if(typeof ctx.createBuffer==='function'&&typeof ctx.createBufferSource==='function'&&ctx.sampleRate&&typeof ctx.createBiquadFilter==='function'){
   try{
    const fireImpulse=(at,freq,peak)=>{
     const dur=.008,len=Math.max(24,Math.floor(ctx.sampleRate*dur)),buf=ctx.createBuffer(1,len,ctx.sampleRate),ch=buf.getChannelData(0);
     for(let i=0;i<len;i++)ch[i]=(Math.random()*2-1)*Math.exp(-i/(len*.22));
     const src=ctx.createBufferSource(),bp=ctx.createBiquadFilter(),g=ctx.createGain();
     src.buffer=buf;bp.type='bandpass';bp.frequency.setValueAtTime(freq,at);bp.Q.setValueAtTime(3.8,at);
     g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(peak,at+.0005);g.gain.exponentialRampToValueAtTime(.0001,at+dur);
     src.connect(bp);bp.connect(g);g.connect(this.master);src.start(at);
    };
    const center=tock?2050:2900;
    fireImpulse(now,center,.22+k*.48);
    fireImpulse(now+.0025,center*1.12,.08+k*.16);
   }catch{}
  }
  // Layer 2: short dry woody/metallic escapement ping (no bass sweep)
  this.tone(tock?920:1320,.016,.045+k*.14,'triangle',0,tock?860:1240);
  // Layer 3: tight dry case resonance (<10s) and crisp metallic accent (<5s)
  if(phase==='low'||phase==='critical'){
   this.tone(tock?410:520,.02,.035+k*.085,'triangle',0,tock?390:490);
   if(phase==='critical')this.tone(tock?1680:2180,.012,.075,'sine',0,tock?1680:2180);
  }
 }
 countdownTick(second){
  const sec=Math.max(1,Math.min(5,Number(second)||5));
  this.clockTick({intensity:.82+(5-sec)*.045,tock:sec%2===0,phase:'critical'});
 }
 timeout(){
  if(!this.enabled||!this.ctx||this.ctx.state==='closed')return;
  if(this.ctx.state==='suspended')this.ctx.resume?.().catch(()=>{});
  const ctx=this.ctx,now=ctx.currentTime||0;
  // Weighty cinematic lock + mid-range finality (audible on phone speakers & headphones)
  this.tone(115,.45,.38,'sine',0,46);
  this.tone(290,.28,.28,'triangle',0,110);
  this.tone(440,.18,.14,'triangle',0,196);
  if(typeof ctx.createBuffer==='function'&&typeof ctx.createBufferSource==='function'&&ctx.sampleRate&&typeof ctx.createBiquadFilter==='function'){
   try{
    const dur=.18,len=Math.max(64,Math.floor(ctx.sampleRate*dur)),buf=ctx.createBuffer(1,len,ctx.sampleRate),ch=buf.getChannelData(0);
    for(let i=0;i<len;i++)ch[i]=(Math.random()*2-1)*Math.pow(1-i/len,2.2);
    const src=ctx.createBufferSource(),lp=ctx.createBiquadFilter(),g=ctx.createGain();
    src.buffer=buf;lp.type='lowpass';lp.frequency.setValueAtTime(1400,now);lp.frequency.exponentialRampToValueAtTime(240,now+dur);
    g.gain.setValueAtTime(.24,now);g.gain.exponentialRampToValueAtTime(.0001,now+dur);
    src.connect(lp);lp.connect(g);g.connect(this.master);src.start(now);
   }catch{}
  }
 }
 setEnabled(on){this.enabled=on;if(this.master)this.master.gain.setTargetAtTime(on?.32:.0001,this.ctx.currentTime,.03);if(on)this.unlock();}
}