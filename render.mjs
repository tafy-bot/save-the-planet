import {WORLD,SUN,SPECS,predict} from './engine.mjs';
import {PlanetSurfaces} from './surface.mjs';
import {orbitPoint} from './orbits.mjs';
import {paintStar,stellarStage} from './stellar.mjs';
import {imageOffsets,wrap} from './space.mjs';
import {PORTRAIT_QUERY,viewSize,fitView} from './viewport.mjs';
import {galaxyFrame} from './galaxy.mjs';
import {clockwiseAngle} from './rolling.mjs';
const TAU=Math.PI*2;
const blendColor=(a,b,t)=>{a=parseInt(a.slice(1),16);b=parseInt(b.slice(1),16);return `rgb(${[16,8,0].map(n=>Math.round((a>>n&255)*(1-t)+(b>>n&255)*t)).join(',')})`;};
function rng(seed){return()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};}
function color(hex,factor){const n=parseInt(hex.slice(1),16);return `rgb(${[n>>16,(n>>8)&255,n&255].map(v=>Math.max(0,Math.min(255,Math.round(v*factor)))).join(',')})`;}
function disk(c,x,y,r,fill){c.beginPath();c.arc(x,y,r,0,TAU);c.fillStyle=fill;c.fill();}
function poly(c,pts,fill){c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=fill;c.fill();}
function rounded(c,x,y,w,h,r,fill,stroke){c.beginPath();c.roundRect(x,y,w,h,r);if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.stroke();}}
function spaceBackdrop(){
 const out=document.createElement('canvas');out.width=1600;out.height=1600;const c=out.getContext('2d'),random=rng(90210),size=out.width;
 const stars=()=>{c.fillStyle='#060b18';c.fillRect(0,0,size,size);for(let i=0;i<1800;i++){c.globalAlpha=.1+random()*.45;disk(c,random()*size,random()*size,.25+random()*.65,i%3?'#aac8e4':'#e7d9c5');}c.globalAlpha=1;};stars();
 const galaxy=new Image();galaxy.onload=()=>{const scale=Math.max(size/galaxy.width,size/galaxy.height),width=galaxy.width*scale,height=galaxy.height*scale;c.drawImage(galaxy,(size-width)/2,(size-height)/2,width,height);c.fillStyle='#03071555';c.fillRect(0,0,size,size);const vignette=c.createRadialGradient(size/2,size/2,size*.12,size/2,size/2,size*.7);vignette.addColorStop(0,'#02051300');vignette.addColorStop(1,'#02051366');c.fillStyle=vignette;c.fillRect(0,0,size,size);};galaxy.src=new URL('./assets/galaxy-centered.png',import.meta.url).href;return out;
}
export class PoolRenderer{
 orbits(c,game){
  if(['ending','won'].includes(game.state))return;if(!this.orbitPaths)this.orbitPaths=new Map();c.save();
  const deadId=game.eliminatedId||game.playerId;
  for(const b of game.balls){if(b.sunk||!b.orbit||game.state==='lost'&&b.id===deadId)continue;const signature=b.orbit.a.toFixed(4)+':'+b.orbit.b.toFixed(4);let cached=this.orbitPaths.get(b.id);if(!cached||cached.signature!==signature){cached={signature,points:Array.from({length:181},(_,i)=>orbitPoint(b,this.star,this.bounds,i/180*TAU))};this.orbitPaths.set(b.id,cached);}
   const is1P=b.id===game.playerId,isCPU=game.isVS&&b.id===game.aiId,isPlayer=is1P||isCPU;
   c.beginPath();cached.points.forEach((p,i)=>{const prev=cached.points[i-1];if(!prev||Math.abs(p.x-prev.x)>this.bounds.width/2||Math.abs(p.y-prev.y)>this.bounds.height/2)c.moveTo(p.x,p.y);else c.lineTo(p.x,p.y);});c.strokeStyle=is1P?'#d4ed97':isCPU?'#f3b86c':b.color;c.globalAlpha=game.state==='ready'?(isPlayer?.19:.10):.045;c.lineWidth=isPlayer?1:.65;c.setLineDash(isPlayer?[3,8]:[2,7]);c.stroke();
  }c.restore();
 }
 constructor(canvas){this.bounds={...WORLD};this.star={...SUN};this.canvas=canvas;this.ctx=canvas.getContext('2d');this.backdrop=spaceBackdrop();this.surfaces=new PlanetSurfaces(SPECS);this.effects=[];this.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;this.resize();this.observer=new ResizeObserver(()=>{this.resize();this.onResize?.();});this.observer.observe(canvas);}
 resize(){this.portrait=matchMedia(PORTRAIT_QUERY).matches;const r=this.canvas.getBoundingClientRect(),size=viewSize(this.portrait,this.bounds),ratio=Math.min(devicePixelRatio||1,2),width=Math.min(2800,Math.max(400,Math.round((r.width||size.width)*ratio))),height=Math.max(1,Math.round(width*(r.height||size.height)/(r.width||size.width)));if(this.canvas.width!==width)this.canvas.width=width;if(this.canvas.height!==height)this.canvas.height=height;const fit=fitView({width,height},this.portrait,this.bounds);this.scale=fit.scale;this.offsetX=fit.x;this.offsetY=fit.y;this.cssScale=this.scale*(r.width||size.width)/width;this.mobile=matchMedia('(max-width:700px), (pointer:coarse)').matches;}
 uprightText(c,text,x,y){c.save();c.translate(x,y);if(this.portrait)c.rotate(-Math.PI/2);c.fillText(text,0,0);c.restore();}
 setField(bounds,star,shift){
  this.bounds={...bounds};this.star={...star};this.orbitPaths?.clear();
  if(shift){for(const point of [...this.effects,this.deathAnimation?.body])if(point&&Number.isFinite(point.x+point.y)){point.x=wrap(point.x+shift.dx,0,bounds.width);point.y=wrap(point.y+shift.dy,0,bounds.height);}}
  this.resize();
 }
 screenOffset(x,y,dx,dy){return this.portrait?{x:x+dy,y:y-dx}:{x:x+dx,y:y+dy};}
 effect(type,data){
  if(type==='start'||type==='round-start'){this.deathAnimation=null;return;}
  if(type==='lose'&&data.planet){const random=rng(718);this.deathAnimation={body:{...data.planet,sunk:false},age:0,duration:this.reduced?.35:1.5,shards:Array.from({length:36},(_,i)=>({angle:i/36*TAU+random()*.2,speed:65+random()*195,size:2+random()*5,spin:2+random()*8,color:i%3===0?'#ffe4aa':i%3===1?data.planet.color:'#ed875b'}))};return;}
  if(this.reduced)return;if(type==='sink'){this.solarPulse=1;this.effects.push({type:'sink',...data,life:.75,max:.75});}if(type==='collision'&&data.speed>160)this.effects.push({type:'spark',...data,life:.22,max:.22});this.effects=this.effects.slice(-35);
 }
 get deathFinished(){return !!this.deathAnimation&&this.deathAnimation.age>=this.deathAnimation.duration;}
 paintDeath(c,dt){
  const e=this.deathAnimation;if(!e)return;e.age=Math.min(e.duration,e.age+dt);if(this.deathFinished)return;
  const b=e.body,shakeTime=.48;
  for(const offset of imageOffsets(b,210,this.bounds)){
   c.save();c.translate(offset.x,offset.y);
   if(this.reduced||e.age<shakeTime){
    const q=this.reduced?e.age/e.duration:e.age/shakeTime,shake=this.reduced?0:4+q*3;
    const body={...b,x:b.x+Math.sin(e.age*93)*shake,y:b.y+Math.cos(e.age*117)*shake*.7,r:b.r*(1+q*.12)};
    c.globalAlpha=this.reduced?1-q:1;this.rings(c,body);this.surfaces.draw(c,body);this.rings(c,body,true);
    c.beginPath();c.arc(body.x,body.y,body.r+5+q*4,0,TAU);c.strokeStyle='#ffb092';c.lineWidth=1.5;c.shadowColor='#f26649';c.shadowBlur=10;c.stroke();
    if(!this.reduced){c.globalAlpha=q*.5;c.beginPath();c.moveTo(body.x-body.r*.5,body.y-body.r*.8);c.lineTo(body.x+body.r*.1,body.y-body.r*.15);c.lineTo(body.x-body.r*.15,body.y+body.r*.3);c.lineTo(body.x+body.r*.6,body.y+body.r*.8);c.strokeStyle='#fff2ca';c.stroke();}
   }else{
    const age=e.age-shakeTime,q=age/(e.duration-shakeTime),radius=b.r+age*150;
    const glow=c.createRadialGradient(b.x,b.y,0,b.x,b.y,Math.max(1,radius));glow.addColorStop(0,'#fff0c066');glow.addColorStop(.3,'#f2894c33');glow.addColorStop(1,'#ef754000');c.globalAlpha=(1-q)**2;disk(c,b.x,b.y,radius,glow);
    c.beginPath();c.arc(b.x,b.y,radius,0,TAU);c.strokeStyle='#ffd6a2';c.lineWidth=3*(1-q)+.5;c.shadowColor='#ed7d49';c.shadowBlur=12;c.stroke();
    for(const shard of e.shards){const distance=age*shard.speed,x=b.x+Math.cos(shard.angle)*distance,y=b.y+Math.sin(shard.angle)*distance+age*age*24,size=shard.size*(1-q*.5);c.save();c.translate(x,y);c.rotate(clockwiseAngle(age,shard.spin,shard.angle));c.globalAlpha=1-q;c.shadowColor=shard.color;c.shadowBlur=6;poly(c,[[-size,-size*.6],[size*.8,0],[-size*.3,size]],shard.color);c.restore();}
    c.globalAlpha=Math.max(0,1-age*6);disk(c,b.x,b.y,b.r+18,'#fff7dc');
   }
   c.restore();
  }
 }
 sun(c,t,game){
  const ending=['ending','won'].includes(game.state)||(game.state==='paused'&&game.previousState==='ending'),clock=game.endClock,heat=game.solarCharge||0,pulse=this.reduced?0:(this.solarPulse||0),motion=this.reduced?0:t;
  if(ending&&clock>1.8){
   const fade=Math.min(1,(clock-1.8)/1.1);c.save();c.translate(this.star.x,this.star.y);const aura=c.createRadialGradient(0,0,30,0,0,140);aura.addColorStop(0,'#f6d9ac11');aura.addColorStop(.5,'#b377be10');aura.addColorStop(.7,'#d7ac7920');aura.addColorStop(1,'#0000');disk(c,0,0,140,aura);c.rotate(clockwiseAngle(motion,.08,-.22));
   for(let i=0;i<16;i++){c.beginPath();c.ellipse(0,0,70+i*2.6,18+i*1.1,0,0,TAU);c.strokeStyle=`rgba(241,${170+i*3},${92+i*5},${(.45-i*.02)*fade})`;c.lineWidth=1.6;c.stroke();}
   disk(c,0,0,47*fade+4,'#020607');c.beginPath();c.arc(0,0,49,0,TAU);c.strokeStyle='#ffe1ad';c.lineWidth=1.4;c.shadowColor='#ffc78d';c.shadowBlur=12;c.stroke();c.shadowBlur=0;c.beginPath();c.ellipse(0,-2,67,15,0,0,Math.PI);c.strokeStyle='#fff0cc';c.lineWidth=2.3;c.stroke();c.restore();
   if(clock>3.1){c.save();c.globalAlpha=Math.min(1,(clock-3.1)/1.2);c.fillStyle='#dfdfc9';c.textAlign='center';c.font=`italic ${this.portrait?30:22}px Georgia,serif`;let p=this.screenOffset(this.star.x,this.star.y,0,-155);this.uprightText(c,this.labels?.finaleQuote||'One world. Last word.',p.x,p.y);c.font=`${this.portrait?17:9}px monospace`;c.fillStyle='#aebca6';p=this.screenOffset(this.star.x,this.star.y,0,-122);const winnerBall=game.isVS?(game.winner==='ai'?game.aiPlayer:game.humanPlayer):game.player;const winnerName=(this.labels?.planetName?this.labels.planetName(winnerBall.id):winnerBall.name).toUpperCase();this.uprightText(c,winnerName+(game.isVS?(game.winner==='human'?(this.labels?.victory1P||' · 1P VICTORY.'):(this.labels?.victoryCPU||' · CPU VICTORY.')):(this.labels?.missionComplete||' · MISSION COMPLETE.')),p.x,p.y);c.restore();}return;
  }
  const stageIndex=game.finalReady?8:Math.round((game.solarCharge||0)*8);
  let radius=this.star.r;if(ending)radius*=clock<.65?1+clock*.4:Math.max(.05,1-(clock-.65)/1.15);
  paintStar(c,{...this.star,r:radius},ending?(clock<.65?7:6):stageIndex,motion,{reduced:this.reduced,pulse,label:false});
  if(!ending){c.save();c.textAlign='center';c.font=`${this.portrait?17:8}px monospace`;c.fillStyle=stellarStage(stageIndex).colors[0];const p=this.screenOffset(this.star.x,this.star.y,0,radius+(this.portrait?37:29));const stageTitle=this.labels?.stellarStageName?this.labels.stellarStageName(stellarStage(stageIndex).name):stellarStage(stageIndex).name;this.uprightText(c,stageTitle,p.x,p.y);c.restore();}
 }

 rings(c,b,front=false){if(!['saturn','uranus'].includes(b.id))return;c.save();c.translate(b.x,b.y);c.rotate(clockwiseAngle(b.spin||0,1,b.id==='saturn'?-.39:-1.15));for(let i=0;i<(b.id==='saturn'?10:3);i++){c.beginPath();c.ellipse(0,0,b.r*(1.38+i*.042),b.r*(.45+i*.014),0,front?0:Math.PI,front?Math.PI:TAU);c.strokeStyle=b.id==='saturn'?`rgba(212,186,137,${.45+i*.025})`:'#b7d9d06b';c.lineWidth=b.id==='saturn'?1.5:.8;c.stroke();}c.restore();}
 ball(c,b,t,labels,game,aim){
  if(b.sunk)return;c.save();c.globalAlpha=1;const shadow=c.createRadialGradient(b.x+4,b.y+7,0,b.x+4,b.y+7,b.r*1.23);shadow.addColorStop(0,'#00000099');shadow.addColorStop(1,'#00000000');disk(c,b.x+4,b.y+7,b.r*1.23,shadow);
  const is1P=b.id===game.playerId,isCPU=game.isVS&&b.id===game.aiId;
  if((is1P||isCPU)&&['ready','paused','rolling'].includes(game.state)){
   const activeTurn=(is1P&&!game.isAITurn)||(isCPU&&game.isAITurn),readyState=['ready','paused'].includes(game.state);
   const pulse=activeTurn&&readyState&&!this.reduced?Math.sin(t*2)*1.5:0;
   c.save();c.beginPath();c.arc(b.x,b.y,Math.max(b.r+7,20)+pulse,0,TAU);
   c.strokeStyle=isCPU?'#f3b86c':'#d4ed97';c.shadowColor=isCPU?'#e09a4b':'#bfd98b';
   c.shadowBlur=activeTurn&&readyState?14:0;c.lineWidth=activeTurn&&readyState?1.9:1.2;
   c.globalAlpha=activeTurn&&readyState?1:.72;c.stroke();c.restore();
  }
  if(b.id===aim.highlight){c.beginPath();c.arc(b.x,b.y,b.r+5,0,TAU);c.strokeStyle='#ecedd58a';c.lineWidth=1;c.stroke();}
  this.rings(c,b);this.surfaces.draw(c,b);this.rings(c,b,true);
  if(labels||is1P||isCPU){
   c.textAlign='center';c.font=(is1P||isCPU)?`bold ${this.portrait?22:11}px monospace`:`${this.portrait?22:12}px Arial,sans-serif`;
   c.fillStyle=isCPU?'#ffe2b5':is1P?'#deefb9':'#dbe2d0';c.shadowColor='#061814';c.shadowBlur=4;
   const p=this.screenOffset(b.x,b.y,0,b.r+(this.portrait?31:20));
   const displayName=this.labels?.planetName?this.labels.planetName(b.id):b.name;
   const cpuTag=this.labels?.cpu||'CPU',youTag=this.labels?.you||'YOU';
   const tag=isCPU?displayName.toUpperCase()+' · '+cpuTag:is1P?displayName.toUpperCase()+(game.isVS?' · 1P':' · '+youTag):displayName;
   this.uprightText(c,tag,p.x,p.y);
  }
  c.restore();
 }
 draw(game,aim,t,dt){
  if(game.bounds&&(this.bounds.width!==game.bounds.width||this.bounds.height!==game.bounds.height))this.setField(game.bounds,game.sun);
  if(game.state!=='paused')this.solarPulse=Math.max(0,(this.solarPulse||0)-dt*1.8);this.surfaces.update(game.balls);const c=this.ctx;c.setTransform(1,0,0,1,0,0);c.fillStyle='#040713';c.fillRect(0,0,this.canvas.width,this.canvas.height);c.save();if(this.portrait)c.setTransform(0,this.scale,-this.scale,0,this.offsetX+this.bounds.height*this.scale,this.offsetY);else c.setTransform(this.scale,0,0,this.scale,this.offsetX,this.offsetY);c.beginPath();c.rect(0,0,this.bounds.width,this.bounds.height);c.clip();const galaxy=galaxyFrame(this.bounds,t,this.reduced);c.save();c.translate(galaxy.x,galaxy.y);c.rotate(galaxy.angle);c.drawImage(this.backdrop,-galaxy.size/2,-galaxy.size/2,galaxy.size,galaxy.size);c.restore();this.orbits(c,game);this.sun(c,t,game);
  const aiPreview=game.state==='ready'&&game.isAITurn&&!!aim.aiPreview;
  const active=!aim.hideTrajectory&&(aiPreview||(game.state==='ready'&&!game.isAITurn&&aim.dragging&&!aim.dragCancel));
  let prediction=null;if(active){prediction=predict(game,aim.angle,aim.dragging||aiPreview?470:340,aim.power);aim.highlight=prediction.hit;
   const p=game.activePlayer||game.player,danger=prediction.hit==='sun'&&!game.finalReady,unit=this.mobile?1/this.cssScale:1;c.save();c.lineCap='round';c.lineJoin='round';c.setLineDash(this.mobile?[6*unit,5*unit]:[3,8]);c.beginPath();let begun=false,previous=null;for(const point of prediction.points){if(Math.hypot(point.x-p.x,point.y-p.y)<p.r+10)continue;if(!begun||previous&&(Math.abs(point.x-previous.x)>this.bounds.width/2||Math.abs(point.y-previous.y)>this.bounds.height/2)){c.moveTo(point.x,point.y);begun=true;}else c.lineTo(point.x,point.y);previous=point;}if(this.mobile){c.lineWidth=(aim.dragging||aiPreview?5.5:4.8)*unit;c.strokeStyle='#030711e6';c.stroke();}c.lineWidth=this.mobile?(aim.dragging||aiPreview?2.7:2.2)*unit:1.2;c.strokeStyle=this.mobile?(danger?'#ffb18e':aiPreview?'#ffd494':'#efffc2'):(danger?'#f0a17b99':aiPreview?'#f3b86c99':'#e1edbd7c');c.stroke();c.restore();
  }else aim.highlight=null;
  const deadId=game.eliminatedId||game.playerId;
  for(const b of game.balls){if(game.state==='lost'&&b.id===deadId)continue;for(const offset of imageOffsets(b,b.r*1.95+8,this.bounds))this.ball(c,{...b,x:b.x+offset.x,y:b.y+offset.y},t,aim.labels,game,aim);}
  this.paintDeath(c,game.state==='paused'?0:dt);
  for(const e of this.effects){if(game.state!=='paused')e.life-=dt;const q=Math.max(0,e.life/e.max);c.save();c.globalAlpha=q;if(e.type==='sink'){for(let i=0;i<12;i++){const a=clockwiseAngle(t,1,i/12*TAU),r=this.star.r+(1-q)*65;disk(c,this.star.x+Math.cos(a)*r,this.star.y+Math.sin(a)*r,1.5+q*2,e.color);}c.font=`bold ${this.portrait?26:18}px monospace`;c.fillStyle='#d5eb9e';c.textAlign='center';const p=this.screenOffset(this.star.x,this.star.y,0,-this.star.r-17-(1-q)*35);this.uprightText(c,'+'+e.points,p.x,p.y);}else{for(let i=0;i<5;i++){const a=i*1.24,r=(1-q)*14;disk(c,e.x+Math.cos(a)*r,e.y+Math.sin(a)*r,1,'#f0deb2');}}c.restore();}this.effects=this.effects.filter(e=>e.life>0);c.restore();
 }
}
