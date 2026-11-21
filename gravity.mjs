import {spaceVector,WORLD} from './space.mjs';

export const GRAVITY_STOP_SPEED=7,GRAVITY_FULL_SPEED=600;
// Fade continuously to zero at rest so a slow near-contact cannot feed a
// repeating attraction/collision loop. Fast shots retain the existing pull.
export function gravitySpeedFactor(speed){
 return Number.isFinite(speed)?Math.max(0,Math.min(1,(speed-GRAVITY_STOP_SPEED)/(GRAVITY_FULL_SPEED-GRAVITY_STOP_SPEED))):0;
}

// Softened local attraction from the supplied sources only. The game supplies
// moving planets struck during this shot, each with its own speed multiplier.
export function planetGravityAt(body,sources,strength=1,bounds=WORLD){
 let x=0,y=0;
 for(const other of sources){
  if(other.sunk||other.id===body.id)continue;
  const d=spaceVector(body,other,bounds),distance=Math.hypot(d.x,d.y);
  if(distance>=320)continue;
  const soft=Math.max(38,((body.r||0)+(other.r||0))*.6),r2=distance*distance+soft*soft;
  const scale=typeof strength==='function'?strength(other):strength;
  const fade=(1-distance/320)**2,f=800000*other.mass*fade*scale/(r2*Math.sqrt(r2));
  x+=d.x*f;y+=d.y*f;
 }
 return {x,y};
}

