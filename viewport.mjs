import {WORLD} from './space.mjs';

// Rotate the camera, rather than stretching the field or changing its physics.
export const PORTRAIT_QUERY='(max-width:700px) and (orientation:portrait)';
export const viewSize=(portrait,bounds=WORLD)=>portrait?{width:bounds.height,height:bounds.width}:{width:bounds.width,height:bounds.height};
export const worldToView=(point,portrait,bounds=WORLD)=>portrait?{x:bounds.height-point.y,y:point.x}:{x:point.x,y:point.y};
export const viewToWorld=(point,portrait,bounds=WORLD)=>portrait?{x:point.y,y:bounds.height-point.x}:{x:point.x,y:point.y};
export function responsiveFieldSize(rect,portrait,fill=portrait){
 if(!fill)return {width:WORLD.width,height:WORLD.height};
 const size=viewSize(portrait),scale=Math.min(rect.width/size.width,rect.height/size.height);
 return portrait?{width:Math.max(WORLD.width,rect.height/scale),height:Math.max(WORLD.height,rect.width/scale)}:{width:Math.max(WORLD.width,rect.width/scale),height:Math.max(WORLD.height,rect.height/scale)};
}
export function fitView(rect,portrait,bounds=WORLD){
 const size=viewSize(portrait,bounds),scale=Math.min(rect.width/size.width,rect.height/size.height);
 return {scale,x:(rect.width-size.width*scale)/2,y:(rect.height-size.height*scale)/2,width:size.width*scale,height:size.height*scale};
}
export function pointerToWorld(point,rect,portrait,bounds=WORLD){
 const fit=fitView(rect,portrait,bounds);
 return viewToWorld({x:(point.clientX-rect.left-fit.x)/fit.scale,y:(point.clientY-rect.top-fit.y)/fit.scale},portrait,bounds);
}
