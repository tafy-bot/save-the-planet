// Canvas Y points down: increasing visual angles turn clockwise.
export const clockwiseAngle=(time,rate,offset=0)=>offset+Math.max(0,time)*Math.abs(rate);
export const PLANET_SPIN_RATE=.18;
export function clockwiseOrientation(angle){
 // The sphere shader uses Y-up coordinates, so its Z quaternion has the
 // opposite sign. A slower longitude turn keeps revealing new hemispheres.
 const z=-angle/2,y=-angle*.35/2,sz=Math.sin(z),cz=Math.cos(z),sy=Math.sin(y),cy=Math.cos(y);
 return [-sz*sy,cz*sy,sz*cy,cz*cy];
}
export function advancePlanetSpin(body,dt){body.spin=clockwiseAngle(dt,PLANET_SPIN_RATE,body.spin||0);body.rotation=clockwiseOrientation(body.spin);}

// Column-major inverse rotation, shared by GPU and CPU sphere projection.
export function surfaceMatrix(q){
 const [x,y,z,w]=q;
 return [1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)];
}
