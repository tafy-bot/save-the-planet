import {WORLD,spaceVector,spaceDistance,shortest,wrap} from './space.mjs';
import {planetGravityAt} from './gravity.mjs';
// Compressed distances keep all nine nested starting tracks inside the field.
// Phases spread the worlds out while preserving near-to-far order at reset.
export const SOLAR_ORDER=['mercury','venus','earth','mars','jupiter','saturn','uranus','neptune','pluto'];
const STARTING_PHASES=[-.3,2.6,.9,3.85,.62,2.5,-.5,3.4,-.1];
export function initialOrbit(id){
 const index=SOLAR_ORDER.indexOf(id);if(index<0)throw new RangeError('Unknown planet');
 const a=115+index*65,b=72+index*35;
 return {a,b,phase:STARTING_PHASES[index],rate:Math.max(.018,Math.min(.11,.055*(330/a)**1.3)),direction:1};
}
export function startingPosition(id,sun,bounds=WORLD){const orbit=initialOrbit(id);return orbitPoint({orbit},sun,bounds,orbit.phase);}
export function randomizeInitialOrbits(balls,sun,bounds=WORLD,random=Math.random){
 const placed=[],turn=Math.PI*2,goldenAngle=Math.PI*(3-Math.sqrt(5));
 for(const id of SOLAR_ORDER){
  const body=balls.find(b=>b.id===id),orbit=initialOrbit(id),base=random()*turn;let chosen=null;
  for(let attempt=0;attempt<256;attempt++){
   const phase=(base+attempt*goldenAngle)%turn,candidate={...body,...orbitPoint({orbit},sun,bounds,phase),orbit:{...orbit,phase}};
   if(placed.every(other=>spaceDistance(candidate,other,bounds)>candidate.r+other.r+8)){chosen=candidate;break;}
  }
  if(!chosen)throw new Error('No clear position on '+id+' orbit');
  placed.push(chosen);
 }
 for(const candidate of placed){const body=balls.find(b=>b.id===candidate.id);body.x=candidate.x;body.y=candidate.y;body.orbit=candidate.orbit;}
}
// Arcade-scale softened gravity across the continuous, wrapping space.
export function gravityAt(body,balls){
 return planetGravityAt(body,balls);
}
export function anchorOrbit(b,sun,bounds,index=0){
 const {x:dx,y:dy}=spaceVector(sun,b,bounds),d=Math.hypot(dx,dy),inner=Math.min(d,sun.r+b.r*.16+8);
 let flat=.4+(index%5)*.03;if(Math.abs(dx)>1e-6)flat=Math.max(flat,Math.min(1,Math.sqrt(Math.max(0,inner*inner-dy*dy))/Math.abs(dx)));
 const a=Math.hypot(dx,dy/flat),minor=a*flat;
 b.orbit={a,b:minor,phase:Math.atan2(dy/minor,dx/a),rate:Math.max(.018,Math.min(.11,.055*(330/a)**1.3)),direction:1};
}
export function orbitPoint(b,sun,bounds,phase){
 const o=b.orbit;
 return {x:wrap(sun.x+o.a*Math.cos(phase),bounds.left,bounds.right),y:wrap(sun.y+o.b*Math.sin(phase),bounds.top,bounds.bottom)};
}
export function advanceOrbits(balls,sun,bounds,dt){
 const live=balls.filter(b=>!b.sunk),next=new Map();
 for(const b of live){if(!b.orbit)anchorOrbit(b,sun,bounds,balls.indexOf(b));b.orbit.direction=1;const phase=b.orbit.phase+Math.abs(b.orbit.rate)*dt;next.set(b,{...orbitPoint(b,sun,bounds,phase),phase});}
 const hold=b=>Object.assign(next.get(b),{x:b.x,y:b.y,phase:b.orbit.phase});
 // Let the leading planet through; the follower yields instead of reversing.
 for(let pass=0;pass<3;pass++)for(let i=0;i<live.length;i++)for(let j=i+1;j<live.length;j++){
  const a=live[i],b=live[j],na=next.get(a),nb=next.get(b),gap=a.r+b.r+.05,d=spaceDistance(na,nb,bounds);
  if(d>=gap||d>=spaceDistance(a,b,bounds))continue;
  const aOnly=spaceDistance(na,b,bounds),bOnly=spaceDistance(a,nb,bounds);
  if(aOnly>=a.r+b.r&&aOnly>=bOnly)hold(b);
  else if(bOnly>=a.r+b.r)hold(a);
  else{hold(a);hold(b);}
 }
 for(const b of live){const n=next.get(b);b.orbit.phase=n.phase;b.orbitDX=shortest(n.x-b.x,bounds.width);b.orbitDY=shortest(n.y-b.y,bounds.height);b.x=n.x;b.y=n.y;}
}
