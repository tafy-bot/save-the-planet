// NASA equatorial diameters in km. Compression preserves order and readability.
// https://nssdc.gsfc.nasa.gov/planetary/factsheet/
export const DIAMETERS={pluto:2376,mercury:4879,mars:6792,venus:12104,earth:12756,neptune:49528,uranus:51118,saturn:120536,jupiter:142984};
export const planetRadius=id=>44*Math.pow(DIAMETERS[id]/DIAMETERS.jupiter,.4);
export const SCORE_MULTIPLIERS=Object.freeze(Object.fromEntries(Object.keys(DIAMETERS).sort((a,b)=>DIAMETERS[b]-DIAMETERS[a]).map((id,index)=>[id,(10+index)/10])));
export const planetScoreMultiplier=id=>SCORE_MULTIPLIERS[id]??1;
