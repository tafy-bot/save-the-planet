export function pushShot(start,point,fallback=0){
 const dx=point.x-start.x,dy=point.y-start.y,distance=Math.hypot(dx,dy);
 return {angle:distance>4?Math.atan2(dy,dx):fallback,distance,power:Math.min(1,distance/235)};
}

export function installControlModes({canvas,game,aim,position,shoot,cancelDrag,syncPower=()=>{},hitRadius=()=>Math.max(game.player.r+10,28),doc=document,storage=()=>localStorage,getText=null}={}){
 const pull=doc.getElementById('controlModePull'),push=doc.getElementById('controlModePush');
 push.checked=false;pull.checked=true;
 try{const saved=storage().getItem('cosmic-pool-controls');push.checked=saved==='push';pull.checked=!push.checked;}catch{}
 const isPush=()=>push.checked;
 let pointer=null,start=null,previousPower=aim.power;
 const block=e=>{e.preventDefault();e.stopImmediatePropagation();};
 function cancel(restore=true){
  if(pointer===null)return;
  const id=pointer;pointer=null;start=null;cancelDrag();aim.dragCancel=false;
  if(restore){aim.power=previousPower;syncPower();}
  if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
 }
 const accessibleHint=()=>canvas.setAttribute?.('aria-label',getText?getText(isPush()?'canvasPushAria':'canvasPullAria'):(isPush()?'Open galaxy playfield. Press your planet, push toward your target and release. Push farther for more power.':'Open galaxy playfield. Pull backwards and release to launch in the opposite direction.'));
 aim.hideTrajectory=isPush();accessibleHint();
 const remember=()=>{cancel();aim.hideTrajectory=isPush();accessibleHint();try{storage().setItem('cosmic-pool-controls',isPush()?'push':'pull');}catch{}};
 pull.addEventListener('change',remember);push.addEventListener('change',remember);
 const canAim=()=>game.state==='ready'&&!game.isAITurn&&!doc.getElementById('planetDialog').open&&!doc.getElementById('tutorialDialog').open&&doc.getElementById('roundOverlay')?.hidden!==false;
 function update(e){const shot=pushShot(start,position(e),aim.angle);aim.angle=shot.angle;aim.power=shot.power;aim.dragCancel=shot.distance<8;syncPower();return shot;}
 canvas.addEventListener('pointerdown',e=>{
  if(!isPush())return;block(e);
  if(e.button!==0||!canAim()||pointer!==null)return;
  const point=position(e);
  let dx=point.x-game.player.x,dy=point.y-game.player.y;
  if(game.bounds){dx-=Math.round(dx/game.bounds.width)*game.bounds.width;dy-=Math.round(dy/game.bounds.height)*game.bounds.height;}
  if(Math.hypot(dx,dy)>hitRadius())return;
  pointer=e.pointerId;start=point;previousPower=aim.power;
  aim.dragging=true;aim.dragCancel=true;aim.pointer=pointer;aim.hoverPoint=null;aim.power=0;syncPower();
  canvas.setPointerCapture(pointer);canvas.focus({preventScroll:true});
 },true);
 canvas.addEventListener('pointermove',e=>{if(!isPush())return;block(e);if(pointer===e.pointerId&&canAim())update(e);},true);
 canvas.addEventListener('pointerup',e=>{
  if(!isPush())return;block(e);if(pointer!==e.pointerId)return;
  const fire=canAim()&&update(e).distance>=8;cancel(!fire);if(fire)shoot();
 },true);
 for(const type of ['pointercancel','lostpointercapture'])canvas.addEventListener(type,e=>{if(isPush()&&pointer===e.pointerId){block(e);cancel();}},true);
 doc.addEventListener('visibilitychange',()=>{if(doc.hidden)cancel();});
 const guide=doc.getElementById('tutorialDialog'),title=doc.getElementById('tutorialTitle'),copy=doc.getElementById('tutorialCopy'),tip=guide.querySelector('.tutorial-tip'),demo=guide.querySelector('.aim-demo');
 const original={title:title.textContent,copy:copy.innerHTML,tip:tip.innerHTML};
 function prepareGuide(){
  guide.classList.toggle('push-guide',isPush());demo.hidden=isPush();
  const pushDemo=guide.querySelector('.push-demo');if(pushDemo)pushDemo.hidden=!isPush();
  if(getText){
   title.textContent=getText(isPush()?'tutorialPushTitle':'tutorialPullTitle');
   copy.innerHTML=getText(isPush()?'tutorialPushCopy':'tutorialPullCopy');
   tip.innerHTML=getText(isPush()?'tutorialPushTip':'tutorialPullTip');
   return;
  }
  title.textContent=isPush()?'Press. Push. Release.':original.title;
  copy.innerHTML=isPush()?'Press your planet, slide toward your target, then release. Your planet launches <strong>in the same direction.</strong>':original.copy;
  tip.innerHTML=isPush()?'A longer push means more power.<br>A tap alone does not shoot.':original.tip;
 }
 return {
  isPush,cancel,
  guideMode(input){return isPush()?'push-demo-v2':input;},
  prepareGuide,
  refreshTranslations(){accessibleHint();if(guide.open)prepareGuide();}
 };
}
