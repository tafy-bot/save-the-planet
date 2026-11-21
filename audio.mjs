export class PoolAudio{
 constructor(enabled=true,musicEnabled=true){this.enabled=enabled;this.musicEnabled=musicEnabled;this.musicState='paused';this.ctx=null;this.lastImpact=-10;}
 unlock(){if(!this.enabled)return;try{if(!this.ctx){this.ctx=new (window.AudioContext||window.webkitAudioContext)();this.master=this.ctx.createGain();this.master.gain.value=.32;this.master.connect(this.ctx.destination);this.musicGain=this.ctx.createGain();this.musicGain.gain.value=0;this.musicGain.connect(this.master);}if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{});this.loadMusic();this.applyMusicState();}catch{this.enabled=false;}}
 loadMusic(){
  if(!this.ctx||!this.musicEnabled||this.musicSource)return Promise.resolve();if(this.musicLoading)return this.musicLoading;
  this.musicLoading=(async()=>{const response=await fetch(new URL('./assets/black-hole-sun-theme.mp3',import.meta.url));if(!response.ok)throw new Error('Soundtrack HTTP '+response.status);const buffer=await this.ctx.decodeAudioData(await response.arrayBuffer()),source=this.ctx.createBufferSource();source.buffer=buffer;source.loop=true;source.loopStart=0;source.loopEnd=buffer.duration;source.connect(this.musicGain);source.start();this.musicSource=source;this.applyMusicState();})().catch(error=>{console.warn('Soundtrack unavailable',error);}).finally(()=>{this.musicLoading=null;});
  return this.musicLoading;
 }
 applyMusicState(){if(!this.musicGain)return;const level=!this.musicEnabled||['paused','lost','won'].includes(this.musicState)?0:this.musicState==='ending'?.18:.42;this.musicGain.gain.setTargetAtTime(level,this.ctx.currentTime,['lost','won'].includes(this.musicState)?.6:.2);}
 syncMusic(state){if(state===this.musicState)return;this.musicState=state;this.applyMusicState();}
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
 setEnabled(on){this.enabled=on;if(this.master)this.master.gain.setTargetAtTime(on?.32:.0001,this.ctx.currentTime,.03);if(on)this.unlock();}
}
