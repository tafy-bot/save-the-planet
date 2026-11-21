// Mouse and touch need their own introduction, even in the same browser.
// The old shared acknowledgement does not mean both controls were learned.
export function createGuideProgress(getStorage){
 const acknowledged=new Set(),key=mode=>'save-the-planet-aiming-guide-v2-'+mode;
 return {
  hasSeen(mode){if(acknowledged.has(mode))return true;try{return getStorage().getItem(key(mode))==='1';}catch{return false;}},
  markSeen(mode){acknowledged.add(mode);try{getStorage().setItem(key(mode),'1');}catch{}}
 };
}
