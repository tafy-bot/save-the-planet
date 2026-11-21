export const WORLD={width:1400,height:780,left:0,right:1400,top:0,bottom:780};
export const wrap=(value,min,max)=>min+((value-min)%(max-min)+(max-min))%(max-min);
export const shortest=(delta,span)=>delta-Math.round(delta/span)*span;
export const spaceVector=(from,to,bounds=WORLD)=>({x:shortest(to.x-from.x,bounds.width),y:shortest(to.y-from.y,bounds.height)});
export const spaceDistance=(a,b,bounds=WORLD)=>{const d=spaceVector(a,b,bounds);return Math.hypot(d.x,d.y);};
export function segmentDistance(ax,ay,bx,by,x,y){const dx=bx-ax,dy=by-ay,d=dx*dx+dy*dy,t=d?Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/d)):0;return Math.hypot(ax+t*dx-x,ay+t*dy-y);}
export function spaceSegmentDistance(ax,ay,bx,by,x,y,bounds=WORLD){let distance=Infinity;for(const ox of [-bounds.width,0,bounds.width])for(const oy of [-bounds.height,0,bounds.height])distance=Math.min(distance,segmentDistance(ax,ay,bx,by,x+ox,y+oy));return distance;}
export function imageOffsets(body,extent=body.r,bounds=WORLD){const xs=[0],ys=[0];if(body.x<bounds.left+extent)xs.push(bounds.width);if(body.x>bounds.right-extent)xs.push(-bounds.width);if(body.y<bounds.top+extent)ys.push(bounds.height);if(body.y>bounds.bottom-extent)ys.push(-bounds.height);return xs.flatMap(x=>ys.map(y=>({x,y})));}
