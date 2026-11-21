import {surfaceMatrix} from './rolling.mjs';
const TAU=Math.PI*2,W=512,H=256,CELL=192;
const randomFor=id=>{let n=[...id].reduce((a,c)=>a*31+c.charCodeAt(0),7)>>>0;return()=>{n=(n*1664525+1013904223)>>>0;return n/4294967296;};};
const shade=(hex,f)=>{const n=parseInt(hex.slice(1),16);return `rgb(${[n>>16,n>>8&255,n&255].map(v=>Math.min(255,Math.round(v*f))).join(',')})`;};
function polygon(c,points,color){c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=color;c.fill();}

// Full, unlit longitude/latitude maps. Every hemisphere has its own details.
function makeMap(spec){
 const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
 const c=canvas.getContext('2d',{willReadFrequently:true}),random=randomFor(spec.id);
 c.fillStyle=spec.color;c.fillRect(0,0,W,H);
 if(['jupiter','saturn','venus','uranus','neptune'].includes(spec.id)){
  const bands=spec.id==='jupiter'?31:spec.id==='saturn'?38:23;
  for(let i=0;i<bands;i++){
   const y=i*H/bands;c.beginPath();c.moveTo(0,y);
   for(let x=0;x<=W;x+=4)c.lineTo(x,y+Math.sin(x/W*TAU*3+i)*2.3+Math.sin(x/W*TAU*7+i*2)*1.2);
   c.lineTo(W,y+H/bands+4);c.lineTo(0,y+H/bands+4);c.closePath();c.globalAlpha=spec.id==='uranus'?.27:.62;c.fillStyle=shade(spec.color,.62+random()*.68);c.fill();
  }
  c.globalAlpha=spec.id==='uranus'?.16:.3;
  for(let i=0;i<30;i++){c.fillStyle=i%2?'#fff4da':'#1a294b';c.beginPath();c.ellipse(random()*W,20+random()*(H-40),10+random()*35,1+random()*3,0,0,TAU);c.fill();}
  c.globalAlpha=.8;
  if(spec.id==='jupiter'){c.fillStyle='#b36f4e';c.beginPath();c.ellipse(371,159,25,11,-.1,0,TAU);c.fill();c.strokeStyle='#edd1aa';c.lineWidth=3;c.stroke();c.fillStyle='#c18a67';c.beginPath();c.ellipse(113,97,12,5,0,0,TAU);c.fill();}
  if(spec.id==='neptune'){c.fillStyle='#294f99';c.beginPath();c.ellipse(350,163,23,9,-.12,0,TAU);c.fill();c.fillStyle='#a5c7e4';c.fillRect(340,177,35,2);}
 }
 if(spec.id==='earth'){
  c.globalAlpha=1;c.fillStyle='#286fa1';c.fillRect(0,0,W,H);
  const lands=[[[20,52],[49,23],[90,18],[128,32],[166,36],[169,60],[146,80],[131,102],[114,108],[93,87],[68,83],[54,63]],[[127,108],[161,116],[182,139],[176,168],[154,203],[141,221],[132,190],[126,161],[114,137]],[[195,29],[219,18],[227,40],[211,59],[194,52]],[[244,67],[255,43],[278,31],[299,44],[318,27],[352,28],[380,46],[409,38],[449,62],[484,60],[498,83],[477,100],[449,106],[425,88],[399,119],[382,114],[363,94],[343,114],[324,97],[301,92],[278,77],[260,89]],[[246,96],[276,94],[300,110],[311,141],[293,172],[273,191],[255,166],[249,138],[233,118]],[[423,173],[448,164],[475,177],[481,198],[458,210],[434,205],[419,188]],[[317,178],[324,170],[329,192],[320,203]]];
  for(const p of lands){polygon(c,p,'#7c9c6c');c.globalAlpha=.28;polygon(c,p.map(([x,y])=>[x+3,y+2]),'#d6bb86');c.globalAlpha=1;}
  c.fillStyle='#e4eee7';c.fillRect(0,0,W,13);polygon(c,[[0,237],[60,230],[119,241],[184,233],[245,243],[305,230],[372,240],[435,232],[512,238],[512,256],[0,256]],'#d7e5de');
  c.strokeStyle='#eff7f1';c.globalAlpha=.6;c.lineWidth=2.5;
  for(let i=0;i<58;i++){c.beginPath();c.ellipse(random()*W,20+random()*210,8+random()*25,1+random()*2,-.12,0,Math.PI*1.7);c.stroke();}
 }
 if(['mercury','mars','pluto'].includes(spec.id)){
  c.globalAlpha=.25;
  for(let i=0;i<30;i++){c.fillStyle=i%2?shade(spec.color,.57):shade(spec.color,1.3);c.beginPath();c.ellipse(random()*W,random()*H,10+random()*37,4+random()*18,random()*3,0,TAU);c.fill();}
  for(let i=0;i<180;i++){
   const x=random()*W,y=12+random()*(H-24),r=1+random()*7;
   for(const shift of [-W,0,W]){c.globalAlpha=.14+random()*.15;c.fillStyle='#25292b';c.beginPath();c.ellipse(x+shift,y,r*1.6,r,0,0,TAU);c.fill();c.globalAlpha=.3;c.strokeStyle='#e8ddc9';c.lineWidth=.8;c.beginPath();c.ellipse(x+shift,y,r*1.6,r,0,Math.PI,TAU);c.stroke();}
  }
  if(spec.id==='mars'){c.globalAlpha=.24;polygon(c,[[20,143],[70,123],[120,142],[158,113],[193,139],[232,129],[251,155],[199,176],[153,157],[110,171],[61,151]],'#412d29');c.globalAlpha=.8;c.fillStyle='#decdb8';c.fillRect(0,0,W,8);c.fillRect(0,H-5,W,5);}
  // Pluto deliberately has only irregular geology and craters, no heart marking.
 }
 c.globalAlpha=1;
 for(let i=0;i<10000;i++){c.globalAlpha=.03+random()*.05;c.fillStyle=i%2?'#fff7e2':'#0a1822';c.fillRect(random()*W,random()*H,1,1);}
 c.globalAlpha=1;return {canvas,pixels:c.getImageData(0,0,W,H).data};
}

const vertex=`attribute vec2 a_position;varying vec2 v_uv;void main(){v_uv=a_position*.5+.5;gl_Position=vec4(a_position,0.,1.);}`;
const fragment=`precision mediump float;varying vec2 v_uv;uniform sampler2D u_map;uniform mat3 u_inverse;
void main(){vec2 p=(v_uv-.5)*2.;float rr=dot(p,p);if(rr>1.)discard;vec3 n=vec3(p,sqrt(max(0.,1.-rr)));vec3 local=u_inverse*n;
vec2 uv=vec2(atan(local.z,local.x)/6.28318530718+.5,.5-asin(clamp(local.y,-1.,1.))/3.14159265359);
vec3 base=texture2D(u_map,uv).rgb;float light=.29+.71*max(0.,dot(n,normalize(vec3(-.47,.58,.82))));float gloss=pow(max(0.,dot(n,normalize(vec3(-.36,.43,.9)))),32.)*.15;
float edge=(1.-smoothstep(.965,1.,rr));gl_FragColor=vec4(base*light+vec3(gloss),edge);}`;

export class PlanetSurfaces{
 constructor(specs,{forceCPU=false}={}){
  this.canvas=document.createElement('canvas');this.canvas.width=CELL*3;this.canvas.height=CELL*3;
  this.maps=new Map(specs.map((spec,i)=>[spec.id,{...makeMap(spec),index:i,last:null}]));
  this.gl=forceCPU?null:this.canvas.getContext('webgl',{alpha:true,antialias:false,preserveDrawingBuffer:true,premultipliedAlpha:false});
  if(this.gl)try{this.setup();}catch{this.gl=null;}
  if(!this.gl){this.canvas=document.createElement('canvas');this.canvas.width=CELL*3;this.canvas.height=CELL*3;this.ctx=this.canvas.getContext('2d');}
 }
 setup(){
  const g=this.gl,compile=(type,src)=>{const s=g.createShader(type);g.shaderSource(s,src);g.compileShader(s);if(!g.getShaderParameter(s,g.COMPILE_STATUS))throw new Error('Planet shader unavailable');return s;};
  this.program=g.createProgram();g.attachShader(this.program,compile(g.VERTEX_SHADER,vertex));g.attachShader(this.program,compile(g.FRAGMENT_SHADER,fragment));g.linkProgram(this.program);if(!g.getProgramParameter(this.program,g.LINK_STATUS))throw new Error('Planet program unavailable');g.useProgram(this.program);
  const buffer=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,buffer);g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),g.STATIC_DRAW);const attr=g.getAttribLocation(this.program,'a_position');g.enableVertexAttribArray(attr);g.vertexAttribPointer(attr,2,g.FLOAT,false,0,0);
  this.inverse=g.getUniformLocation(this.program,'u_inverse');g.uniform1i(g.getUniformLocation(this.program,'u_map'),0);g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT);
  for(const map of this.maps.values()){map.texture=g.createTexture();g.bindTexture(g.TEXTURE_2D,map.texture);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.LINEAR);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.REPEAT);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,map.canvas);}
 }
 update(balls){
  for(const b of balls){if(b.sunk)continue;const map=this.maps.get(b.id),q=b.rotation||[0,0,0,1];if(map.last&&q.every((v,i)=>Math.abs(v-map.last[i])<1e-7))continue;map.last=[...q];const matrix=surfaceMatrix(q);
   if(this.gl){const g=this.gl,x=map.index%3*CELL,y=(2-Math.floor(map.index/3))*CELL;g.viewport(x,y,CELL,CELL);g.bindTexture(g.TEXTURE_2D,map.texture);g.uniformMatrix3fv(this.inverse,false,new Float32Array(matrix));g.drawArrays(g.TRIANGLE_STRIP,0,4);}
   else this.cpu(map,matrix);
  }
 }
 cpu(map,m){
  const n=96,out=new ImageData(n,n),data=out.data;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const nx=(x+.5)/n*2-1,ny=1-(y+.5)/n*2,rr=nx*nx+ny*ny;if(rr>1)continue;const nz=Math.sqrt(1-rr),lx=m[0]*nx+m[3]*ny+m[6]*nz,ly=m[1]*nx+m[4]*ny+m[7]*nz,lz=m[2]*nx+m[5]*ny+m[8]*nz;
   const u=((Math.atan2(lz,lx)/TAU+.5)*W|0)%W,v=Math.max(0,Math.min(H-1,(.5-Math.asin(Math.max(-1,Math.min(1,ly)))/Math.PI)*H|0)),src=(v*W+u)*4,dst=(y*n+x)*4;
   const light=.29+.71*Math.max(0,-.424*nx+.524*ny+.74*nz),gloss=Math.pow(Math.max(0,-.339*nx+.405*ny+.848*nz),32)*38;
   for(let k=0;k<3;k++)data[dst+k]=Math.min(255,map.pixels[src+k]*light+gloss);data[dst+3]=255;
  }
  if(!map.sphere){map.sphere=document.createElement('canvas');map.sphere.width=n;map.sphere.height=n;}map.sphere.getContext('2d').putImageData(out,0,0);
  const x=map.index%3*CELL,y=Math.floor(map.index/3)*CELL;this.ctx.clearRect(x,y,CELL,CELL);this.ctx.drawImage(map.sphere,x,y,CELL,CELL);
 }
 draw(c,b){const map=this.maps.get(b.id);c.drawImage(this.canvas,map.index%3*CELL,Math.floor(map.index/3)*CELL,CELL,CELL,b.x-b.r,b.y-b.r,b.r*2,b.r*2);}
}
