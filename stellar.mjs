import {clockwiseAngle} from './rolling.mjs';
// Arcade visual chapters inspired by massive-star life-cycle diagrams.
export const STELLAR_STAGES=[
 {name:'MAIN SEQUENCE',mode:'surface',colors:['#fff3ad','#ffca45','#ce5411'],halo:[255,161,43],reach:2.7},
 {name:'SUBGIANT',mode:'flares',colors:['#ffe8a0','#ff8b2d','#b43816'],halo:[255,102,32],reach:3.2},
 {name:'RED GIANT',mode:'clouds',colors:['#ffc679','#ef462c','#7a1533'],halo:[242,49,44],reach:3.7},
 {name:'RED SUPERGIANT',mode:'giant',colors:['#ffe3b9','#d12c41','#4f1341'],halo:[210,35,98],reach:4.2},
 {name:'SHELL BURNING',mode:'shells',colors:['#fff8dc','#ffb45e','#c94628'],halo:[255,160,75],reach:3.7},
 {name:'BLUE SUPERGIANT',mode:'blue',colors:['#ffffff','#a7e8ff','#365aca'],halo:[76,163,255],reach:4.4},
 {name:'CORE COLLAPSE',mode:'collapse',colors:['#ffffff','#c4b0ff','#52329b'],halo:[157,94,255],reach:3.8},
 {name:'SUPERNOVA',mode:'nova',colors:['#ffffff','#f9f0e3','#87c5ff'],halo:[154,195,255],reach:4.8},
 {name:'STELLAR REMNANT',mode:'remnant',colors:['#ffffff','#a1efff','#4779ca'],halo:[75,153,241],reach:3.4}
];
export const stellarStage=count=>STELLAR_STAGES[Math.max(0,Math.min(8,Math.floor(count)))];
const TAU=Math.PI*2;
function disk(c,x,y,r,fill){c.beginPath();c.arc(x,y,r,0,TAU);c.fillStyle=fill;c.fill();}
function aura(c,x,y,r,color,alpha){const [red,green,blue]=color,g=c.createRadialGradient(x,y,r*.13,x,y,r);g.addColorStop(0,`rgba(${red},${green},${blue},${alpha})`);g.addColorStop(.45,`rgba(${red},${green},${blue},${alpha*.25})`);g.addColorStop(1,`rgba(${red},${green},${blue},0)`);disk(c,x,y,r,g);}
function shell(c,r,color,alpha,angle=0,wide=1){c.save();c.rotate(angle);c.beginPath();c.ellipse(0,0,r,r*wide,0,0,TAU);c.strokeStyle=color;c.globalAlpha=alpha;c.lineWidth=1.4;c.stroke();c.restore();}

export function paintStar(c,sun,count,time,{reduced=false,pulse=0,label=true}={}){
 const stage=stellarStage(count),t=reduced?0:time,mode=stage.mode,R=sun.r;
 c.save();c.translate(sun.x,sun.y);aura(c,0,0,R*(stage.reach+pulse*.6),stage.halo,.5+pulse*.18);
 if(['clouds','giant','nova','remnant'].includes(mode)){
  const clouds=mode==='giant'?26:20,extent=mode==='remnant'?1.8:mode==='nova'?2.5:1.4;
  for(let i=0;i<clouds;i++){const a=clockwiseAngle(t,mode==='nova'?.04:.025,i/clouds*TAU),r=R*(extent+.16*Math.sin(i*1.9+t*.55)),size=R*(mode==='giant'?.67:.51);aura(c,Math.cos(a)*r,Math.sin(a)*r*.85,size,i%3===0&&mode==='nova'?[255,72,75]:stage.halo,.14+.05*Math.sin(i));}
 }
 if(mode==='shells')for(let i=0;i<5;i++)shell(c,R*(1.15+i*.2),i%2?'#f0b3a3':'#ffe3a4',.55-i*.08,clockwiseAngle(t,.035,i*.24),.82+i*.035);
 if(mode==='blue'){
  for(let i=0;i<22;i++){const a=clockwiseAngle(t,.09,i/22*TAU),spread=R*(1.2+.55*(.5+.5*Math.sin(t*.6+i)));c.save();c.rotate(a);c.beginPath();c.moveTo(R-2,0);c.quadraticCurveTo(spread,-10,spread+9,0);c.quadraticCurveTo(spread,10,R-2,0);c.strokeStyle='#b3e9ff88';c.lineWidth=1;c.stroke();c.restore();}
 }
 if(mode==='collapse'){
  for(let i=0;i<8;i++){const a=clockwiseAngle(t,.22,i/8*TAU);c.beginPath();for(let n=0;n<36;n++){const q=n/35,r=R*(2.2-q*1.65),angle=a+q*1.7,x=Math.cos(angle)*r,y=Math.sin(angle)*r;if(n)c.lineTo(x,y);else c.moveTo(x,y);}c.strokeStyle=i%2?'#b092ef77':'#e9d2ff88';c.lineWidth=1.8;c.stroke();}
 }
 if(mode==='nova'){
  for(let i=0;i<4;i++){const phase=reduced?(i+1)/5:((t*.19+i*.25)%1),r=R*(1.1+phase*2.7);shell(c,r,i%2?'#ff8d77':'#c4eaff',(1-phase)*.55,clockwiseAngle(t,.03,i),.86+.1*(i%2));}
  for(let i=0;i<28;i++){const a=clockwiseAngle(t,.025,i*2.39996),r=R*(1.4+(i%6)*.22);disk(c,Math.cos(a)*r,Math.sin(a)*r,1.2+(i%3)*.7,i%2?'#b9dfffaa':'#ffb38caa');}
 }
 if(mode==='remnant'){
  c.save();c.rotate(clockwiseAngle(t,.04,-.34));const jet=c.createLinearGradient(0,-R*2.7,0,R*2.7);jet.addColorStop(0,'#96ddff00');jet.addColorStop(.37,'#9bdfff77');jet.addColorStop(.5,'#ffffffcc');jet.addColorStop(.63,'#9bdfff77');jet.addColorStop(1,'#96ddff00');c.fillStyle=jet;c.beginPath();c.moveTo(-3,0);c.lineTo(-12,-R*2.7);c.lineTo(12,-R*2.7);c.lineTo(3,0);c.lineTo(12,R*2.7);c.lineTo(-12,R*2.7);c.closePath();c.fill();c.restore();for(let i=0;i<3;i++)shell(c,R*(1.17+i*.12),'#9fbaff',.3-i*.07,clockwiseAngle(t,.04,-.34),.3);
 }
 const coreRadius=R*(mode==='collapse'?.69:mode==='remnant'?.51:1),core=c.createRadialGradient(-R*.22,-R*.27,1,0,0,coreRadius);core.addColorStop(0,stage.colors[0]);core.addColorStop(.38,stage.colors[1]);core.addColorStop(1,stage.colors[2]);
 c.save();c.shadowColor=stage.colors[1];c.shadowBlur=mode==='nova'?40:22+pulse*12;disk(c,0,0,coreRadius,core);c.shadowBlur=0;c.beginPath();c.arc(0,0,coreRadius,0,TAU);c.clip();
 const spots=mode==='giant'?44:90;
 for(let i=0;i<spots;i++){const a=clockwiseAngle(t,mode==='giant'?.07:.13,i*2.39996),r=Math.sqrt(i/spots)*coreRadius,size=(mode==='giant'?4:1.4)+(i%5)*.8;disk(c,Math.cos(a)*r,Math.sin(a)*r,size,i%2?stage.colors[0]+'66':stage.colors[2]+'88');}c.restore();
 if(['surface','flares','clouds','giant'].includes(mode))for(let i=0;i<14+count*3;i++){const a=clockwiseAngle(t,.06,i/(14+count*3)*TAU);c.save();c.rotate(a);const length=mode==='surface'?4:(mode==='giant'?23:12)*(1+.35*Math.sin(t*1.3+i));c.beginPath();c.moveTo(R,-3);c.bezierCurveTo(R+length,-10,R+length,10,R,4);c.strokeStyle=stage.colors[1]+'bb';c.lineWidth=mode==='giant'?2:1.2;c.stroke();c.restore();}
 // Stable collection boundary keeps the growing outer layers readable as atmosphere.
 c.beginPath();c.arc(0,0,R+3,0,TAU);c.setLineDash([3,9]);c.strokeStyle=stage.colors[0]+'aa';c.lineWidth=1;c.stroke();c.setLineDash([]);
 if(pulse>0&&!reduced){shell(c,R*(1+(1-pulse)*2),stage.colors[0],pulse*.7);}
 if(label){c.textAlign='center';c.font='8px monospace';c.fillStyle=stage.colors[0];c.fillText(stage.name,0,R+29);}
 c.restore();
}
