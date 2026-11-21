// Overscan by the field diagonal so rotation never exposes a corner.
export function galaxyFrame(bounds,time,reduced=false){
 return {x:bounds.width/2,y:bounds.height/2,size:Math.hypot(bounds.width,bounds.height)*1.03,angle:reduced?0:clockwiseAngle(time,.008)};
}
import {clockwiseAngle} from './rolling.mjs';
