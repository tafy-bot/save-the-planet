// Pull from behind the world: release sends it opposite the pointer.
export function aimAt(ball, point, fallback) {
 const dx=point.x-ball.x,dy=point.y-ball.y;
 return Math.hypot(dx,dy)>ball.r+6?Math.atan2(-dy,-dx):fallback;
}

export function pullShot(ball,angle,start,point,freeAim=false,anchor=ball) {
 const dx=start.x-point.x,dy=start.y-point.y;
 const travel=Math.hypot(dx,dy);
 const startRadius=Math.max(ball.r+6,Math.hypot(start.x-anchor.x,start.y-anchor.y));
 const distance=freeAim?travel:Math.max(0,Math.hypot(point.x-anchor.x,point.y-anchor.y)-startRadius);
 const direction=freeAim?(travel>4?Math.atan2(dy,dx):angle):aimAt(ball,point,angle);
 return {angle:direction,distance,travel,power:Math.min(1,distance/235)};
}
