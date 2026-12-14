import {PoolGame} from './engine.mjs';
import {spaceVector,spaceDistance,spaceSegmentDistance,shortest,wrap} from './space.mjs';

export const AI_DIFFICULTIES=['easy','normal','hard'];
const TAU=Math.PI*2;
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const cloneBall=b=>({...b,rotation:[...(b.rotation||[0,0,0,1])],orbit:b.orbit?{...b.orbit}:null});
const cloneContender=c=>c?{...c,sunk:[...(c.sunk||[])]}:null;

export function rayHitsSun(p,targetPoint,sun,bounds,extraMargin=4){
 const dx=shortest(targetPoint.x-p.x,bounds.width),dy=shortest(targetPoint.y-p.y,bounds.height);
 return spaceSegmentDistance(p.x,p.y,p.x+dx,p.y+dy,sun.x,sun.y,bounds)<sun.r+p.r*0.16+extraMargin;
}

export function rayAngleHitsSun(p,angle,distance,sun,bounds,extraMargin=4){
 return spaceSegmentDistance(p.x,p.y,p.x+Math.cos(angle)*distance,p.y+Math.sin(angle)*distance,sun.x,sun.y,bounds)<sun.r+p.r*0.16+extraMargin;
}

export function cloneGameForSimulation(game){
 const sim=new PoolGame(()=>{},game.playerId,{mode:game.mode||'solo',difficulty:game.difficulty||'normal',aiId:game.aiId});
 sim.bounds={...game.bounds};
 sim.sun={...game.sun};
 sim.state=game.state;
 sim.previousState=game.previousState;
 sim.started=game.started;
 sim.elapsed=game.elapsed;
 sim.shots=game.shots;
 sim.score=game.score;
 sim.bonus=game.bonus;
 sim.total=game.total;
 sim.lives=game.lives;
 sim.combo=game.combo;
 sim.misses=game.misses;
 sim.shotSinks=game.shotSinks;
 sim.shotBaseScore=game.shotBaseScore;
 sim.shotScore=game.shotScore;
 sim.shotCombo=game.shotCombo;
 sim.finishTime=game.finishTime;
 sim.endClock=game.endClock;
 sim.shotClock=game.shotClock;
 sim.reason=game.reason;
 sim.aiId=game.aiId;
 sim.eliminatedId=game.eliminatedId??null;
 sim.turn=game.turn||'human';
 sim.lastShooter=game.lastShooter||'human';
 sim.winner=game.winner??null;
 sim.plungeBonus=game.plungeBonus||0;
 sim.plunger=game.plunger??null;
 sim.sunkBy={...(game.sunkBy||{})};
 sim.round=game.round||1;sim.maxRounds=game.maxRounds||3;sim.roundsToWin=game.roundsToWin||2;
 sim.roundStarter=game.roundStarter||'human';sim.roundWinner=game.roundWinner??null;
 sim.matchOver=!!game.matchOver;sim.matchWinner=game.matchWinner??null;sim._roundRecorded=!!game._roundRecorded;
 if(game.roundWins)sim.roundWins={...game.roundWins};
 if(game.totalScores)sim.totalScores={...game.totalScores};
 if(game.solarKnockouts)sim.solarKnockouts={...game.solarKnockouts};
 if(game.roundHistory)sim.roundHistory=[...game.roundHistory];
 if(game.contenders)sim.contenders={human:cloneContender(game.contenders.human),ai:cloneContender(game.contenders.ai)};
 sim.balls=game.balls.map(cloneBall);
 return sim;
}

export function simulateShot(game,angle,power,{maxSeconds=5.5}={}){
 const sim=cloneGameForSimulation(game);
 const shooterSide=game.isVS?(game.turn||'human'):'human';
 const shooterId=game.activePlayerId||game.playerId;
 const opponentId=game.isVS?(shooterSide==='ai'?game.playerId:game.aiId):null;
 const shooterBall=sim.balls.find(b=>b.id===shooterId);
 const opponentBall=opponentId?sim.balls.find(b=>b.id===opponentId):null;
 if(!shooterBall){
  return {angle,power,utility:-1e10,sunkCount:0,sunkPoints:0,sunkIds:[],multiSink:false,selfSunkEarly:false,opponentEliminated:false,lostByMisses:false,wonFinale:false,collisions:0,firstHitId:null,minSunClearance:0,finalPlayerSunDist:0,targetProgress:0,opponentProgress:0};
 }
 const sunkIds=[];
 let collisions=0;
 let firstHitId=null;
 let minSunClearance=Infinity;
 let minOpponentSunClearance=Infinity;
 const sunThreshold=sim.sun.r+shooterBall.r*0.16;
 const oppSunThreshold=opponentBall?sim.sun.r+opponentBall.r*0.16:0;
 const initialShooterSunDist=spaceDistance(shooterBall,sim.sun,sim.bounds)-sunThreshold;
 const initialOpponentSunDist=opponentBall&&!opponentBall.sunk?spaceDistance(opponentBall,sim.sun,sim.bounds)-oppSunThreshold:Infinity;
 const beforeSunDistances=new Map();
 for(const b of game.balls){
  if(!b.sunk&&b.id!==game.playerId&&(!game.isVS||b.id!==game.aiId)){
   beforeSunDistances.set(b.id,spaceDistance(b,sim.sun,sim.bounds));
  }
 }
 sim.onEvent=(type,data)=>{
  if(type==='sink')sunkIds.push(data.id);
  if(type==='collision')collisions++;
 };
 if(!sim.shoot(angle,power)){
  return {angle,power,utility:-1e10,sunkCount:0,sunkPoints:0,sunkIds:[],multiSink:false,selfSunkEarly:false,opponentEliminated:false,lostByMisses:false,wonFinale:false,collisions:0,firstHitId:null,minSunClearance:0,finalPlayerSunDist:0,targetProgress:0,opponentProgress:0};
 }
 const stepDt=1/240;
 const maxSteps=Math.round(240*maxSeconds);
 for(let i=0;i<maxSteps&&sim.state==='rolling';i++){
  if(sim.started&&sim.finishTime===null)sim.elapsed+=stepDt;
  sim.physics(stepDt);
  if(i%6===0||sim.state!=='rolling'){
   const dx=shortest(shooterBall.x-sim.sun.x,sim.bounds.width),dy=shortest(shooterBall.y-sim.sun.y,sim.bounds.height);
   const d=Math.hypot(dx,dy)-sunThreshold;
   if(d<minSunClearance)minSunClearance=d;
   if(opponentBall&&!opponentBall.sunk){
    const odx=shortest(opponentBall.x-sim.sun.x,sim.bounds.width),ody=shortest(opponentBall.y-sim.sun.y,sim.bounds.height);
    const od=Math.hypot(odx,ody)-oppSunThreshold;
    if(od<minOpponentSunClearance)minOpponentSunClearance=od;
   }
   if(!firstHitId){
    for(const b of sim.balls){
     if(b.id!==shooterId&&b.struck){firstHitId=b.id;break;}
    }
   }
  }
 }
 if(sim.state==='rolling')sim.settleShot();
 if(!Number.isFinite(minSunClearance)){
  const dx=shortest(shooterBall.x-sim.sun.x,sim.bounds.width),dy=shortest(shooterBall.y-sim.sun.y,sim.bounds.height);
  minSunClearance=Math.hypot(dx,dy)-sunThreshold;
 }
 let targetProgress=0;
 for(const b of sim.balls){
  if(b.sunk||b.id===game.playerId||(game.isVS&&b.id===game.aiId))continue;
  const before=beforeSunDistances.get(b.id);
  if(before===undefined)continue;
  const after=spaceDistance(b,sim.sun,sim.bounds);
  targetProgress+=(before-after)*(b.points/250);
 }
 const fdx=shortest(shooterBall.x-sim.sun.x,sim.bounds.width),fdy=shortest(shooterBall.y-sim.sun.y,sim.bounds.height);
 const finalShooterSunDist=Math.hypot(fdx,fdy)-sunThreshold;
 const finalOpponentSunDist=opponentBall&&!opponentBall.sunk?spaceDistance(opponentBall,sim.sun,sim.bounds)-oppSunThreshold:0;
 const opponentProgress=opponentBall&&!opponentBall.sunk&&Number.isFinite(initialOpponentSunDist)?initialOpponentSunDist-finalOpponentSunDist:0;

 const shooterEliminated=(sim.state==='lost'&&(!sim.isVS||sim.winner!==shooterSide))||(shooterBall.sunk&&!game.finalReady);
 const opponentEliminated=sim.isVS&&sim.winner===shooterSide&&(sim.state==='lost'||(opponentBall&&opponentBall.sunk));
 const wonFinale=game.finalReady&&(((sim.state==='ending'||sim.state==='won')&&(!sim.isVS||sim.winner===shooterSide))||opponentEliminated);
 const lostFinale=game.finalReady&&(sim.state==='ending'||sim.state==='won')&&sim.isVS&&sim.winner!==shooterSide;
 const lostByMisses=sim.state==='lost'&&['misses','ai-misses'].includes(sim.reason);
 const sunkCount=sunkIds.length;
 const sunkPoints=sim.shotScore;

 let utility=0;
 if(shooterEliminated||lostFinale){
  utility=-1e9+minSunClearance;
 }else if(lostByMisses){
  utility=-5e8+targetProgress*10+opponentProgress*15;
 }else if(wonFinale){
  utility=1e8-(sim.elapsed-game.elapsed)*500+power*100;
 }else if(opponentEliminated){
  utility=8e7-(sim.elapsed-game.elapsed)*400;
 }else{
  utility=sunkCount*35000+sunkPoints*140+(sunkCount>=2?40000:0);
  utility+=(firstHitId?900:-400)+targetProgress*22;
  if(sim.isVS&&opponentBall&&!opponentBall.sunk){
   utility+=Math.max(-20,opponentProgress)*28;
   if(finalOpponentSunDist<55)utility+=(55-finalOpponentSunDist)*75;
   if(firstHitId===opponentId&&opponentProgress>15)utility+=1400;
  }
  if(!game.finalReady){
   if(minSunClearance<26)utility-=(26-minSunClearance)*200;
   if(finalShooterSunDist<42)utility-=(42-finalShooterSunDist)*110;
   utility+=Math.min(150,Math.max(0,minSunClearance))*3;
   if(initialShooterSunDist<48&&finalShooterSunDist>initialShooterSunDist+25)utility+=2200;
  }
  utility-=(sim.elapsed-game.elapsed)*15;
 }
 return {angle,power,utility,sunkCount,sunkPoints,sunkIds,multiSink:sunkCount>=2,selfSunkEarly:shooterEliminated,opponentEliminated,lostByMisses,wonFinale,collisions,firstHitId,minSunClearance,finalPlayerSunDist:finalShooterSunDist,targetProgress,opponentProgress};
}

function buildTargetPlans(game,includeWrapped){
 const bounds=game.bounds,sun=game.sun,p=game.activePlayer||game.player;
 const opponentId=game.isVS?(game.isAITurn?game.playerId:game.aiId):null;
 const plans=[];
 for(const b of game.balls){
  if(b.sunk||b.id===p.id)continue;
  const isOpponent=opponentId&&b.id===opponentId;
  const toSun=spaceVector(b,sun,bounds);
  const distSun=Math.hypot(toSun.x,toSun.y)||1;
  const ux=toSun.x/distSun,uy=toSun.y/distSun;
  const gx=wrap(b.x-ux*(b.r+p.r+0.2),bounds.left,bounds.right);
  const gy=wrap(b.y-uy*(b.r+p.r+0.2),bounds.top,bounds.bottom);
  const ghostPoint={x:gx,y:gy};
  const toGhost=spaceVector(p,ghostPoint,bounds);
  let distGhost=Math.hypot(toGhost.x,toGhost.y);
  let baseAngle=Math.atan2(toGhost.y,toGhost.x);
  let blockedBySun=rayHitsSun(p,ghostPoint,sun,bounds);
  if(includeWrapped&&blockedBySun){
   const seamOffsets=[[-bounds.width,0],[bounds.width,0],[0,-bounds.height],[0,bounds.height]];
   let bestWrapDist=Infinity;
   for(const [ox,oy] of seamOffsets){
    const vx=toGhost.x+ox,vy=toGhost.y+oy,vd=Math.hypot(vx,vy);
    if(vd>=1100)continue;
    const va=Math.atan2(vy,vx);
    if(!rayAngleHitsSun(p,va,vd,sun,bounds)&&vd<bestWrapDist){
     bestWrapDist=vd;distGhost=vd;baseAngle=va;blockedBySun=false;
    }
   }
  }
  const toDirect=spaceVector(p,b,bounds);
  const directAngle=Math.atan2(toDirect.y,toDirect.x);
  const massFactor=Math.sqrt((b.mass||1)/(p.mass||1));
  const idealPower=clamp((0.25+(distGhost+distSun*0.65)/1080)*clamp(massFactor,0.82,1.28),0.3,0.95);
  let priority=(blockedBySun?-20:20)+b.points/250-(distGhost+distSun)/350;
  if(isOpponent){
   const oppBonus=includeWrapped?(distSun<220?14+(220-distSun)/14:4):(distSun<140?10:-6);
   priority=(blockedBySun?-18:16)+oppBonus-distGhost/380;
  }
  plans.push({target:b,isOpponent,baseAngle,directAngle,distGhost,distSun,idealPower,priority,blockedBySun});
 }
 plans.sort((a,b)=>b.priority-a.priority);
 return plans;
}

function chooseFinalPlungeShot(game,level){
 const bounds=game.bounds,sun=game.sun,p=game.activePlayer||game.player;
 const opponentId=game.isVS?(game.isAITurn?game.playerId:game.aiId):null;
 const opponent=opponentId?game.balls.find(b=>b.id===opponentId&&!b.sunk):null;
 const toSun=spaceVector(p,sun,bounds);
 const direct=Math.atan2(toSun.y,toSun.x);
 const evaluated=[];
 const evalAdd=(angle,power)=>{
  const res=simulateShot(game,((angle%TAU)+TAU)%TAU,clamp(power,0.03,1));
  evaluated.push(res);
  return res;
 };
 if(level==='hard'){
  // Check opponent knockout plans first when opponent is present (especially useful if trailing on points)
  if(opponent){
   const oppPlans=buildTargetPlans(game,true).filter(pl=>pl.isOpponent);
   if(oppPlans.length){
    const pl=oppPlans[0];
    for(const o of [0,-0.02,0.02]){
     const r=evalAdd(pl.baseAngle+o,pl.idealPower);
     if(r.wonFinale&&r.utility>9.99e7)return {...r,difficulty:level};
    }
   }
  }
  const offsets=[0,-0.02,0.02,-0.05,0.05];
  const powers=[0.45,0.72,0.95];
  for(const o of offsets){
   for(const pwr of powers){
    const r=evalAdd(direct+o,pwr);
    if(r.wonFinale&&r.utility>9.99e7)return {...r,difficulty:level};
   }
  }
  if(!evaluated.some(e=>e.wonFinale)){
   for(const ox of [-bounds.width,0,bounds.width])for(const oy of [-bounds.height,0,bounds.height]){
    if(ox===0&&oy===0)continue;
    const r=evalAdd(Math.atan2(sun.y+oy-p.y,sun.x+ox-p.x),0.8);
    if(r.wonFinale)break;
   }
  }
  evaluated.sort((a,b)=>b.utility-a.utility);
  return {...evaluated[0],difficulty:level};
 }
 if(level==='normal'){
  for(const o of [0,-0.025,0.025])evalAdd(direct+o,0.65);
  if(opponent){
   const opp=buildTargetPlans(game,false).find(pl=>pl.isOpponent);
   if(opp)evalAdd(opp.baseAngle,opp.idealPower);
  }
  evaluated.sort((a,b)=>b.utility-a.utility);
  return {...evaluated[0],difficulty:level};
 }
 const res=evalAdd(direct,0.55);
 return {...res,difficulty:level};
}

export function chooseAIShot(game,difficulty=game.difficulty||'normal',{random=Math.random}={}){
 const level=AI_DIFFICULTIES.includes(difficulty)?difficulty:'normal';
 if(game.state!=='ready')return null;
 if(game.finalReady)return chooseFinalPlungeShot(game,level);

 const bounds=game.bounds,sun=game.sun,p=game.activePlayer||game.player;
 const plans=buildTargetPlans(game,level==='hard');
 const evaluated=[];
 const seen=new Set();
 const evalUnique=(angle,power,plan=null)=>{
  const norm=((angle%TAU)+TAU)%TAU;
  const pwr=clamp(power,0.03,1);
  const key=`${Math.round(norm*250)}:${Math.round(pwr*100)}`;
  if(seen.has(key))return null;
  seen.add(key);
  const res=simulateShot(game,norm,pwr);
  res._plan=plan;
  evaluated.push(res);
  return res;
 };

 if(level==='hard'){
  // Stage 1: Scout targets & offensive knockout plans (up to 8 rollouts)
  let scouts=0;
  for(let i=0;i<plans.length&&scouts<8;i++){
   const plan=plans[i];
   if(evalUnique(plan.baseAngle,plan.idealPower,plan))scouts++;
  }
  evaluated.sort((a,b)=>b.utility-a.utility);

  // Stage 2: Fine angle/power refinement on top candidate (+ escape check if shooter starts near Sun)
  const refinePlans=[];
  for(const res of evaluated){
   if(res._plan&&!refinePlans.includes(res._plan)){
    refinePlans.push(res._plan);
    break;
   }
  }
  if(plans.length&&!refinePlans.includes(plans[0])&&(!evaluated[0]||(evaluated[0].sunkCount===0&&!evaluated[0].opponentEliminated)))refinePlans.push(plans[0]);

  let refinements=0;
  const fineOffsets=[-0.018,0.018];
  for(const plan of refinePlans){
   const checkDist=Math.min(plan.distGhost,420);
   const powers=[plan.idealPower,clamp(plan.idealPower+0.16,0.4,0.98)];
   if(refinements<4&&!rayAngleHitsSun(p,plan.baseAngle,checkDist,sun,bounds)){
    if(evalUnique(plan.baseAngle,powers[1],plan))refinements++;
   }
   for(const o of fineOffsets){
    if(refinements>=4)break;
    const a=plan.baseAngle+o;
    if(rayAngleHitsSun(p,a,checkDist,sun,bounds))continue;
    if(evalUnique(a,powers[0],plan))refinements++;
   }
   if(refinements>=4)break;
  }

  // Fallback defensive escape / compass sweep if no safe contact or all evaluated shots risk the Sun
  const shooterSunDist=spaceDistance(p,sun,bounds)-(sun.r+p.r*0.16);
  if(shooterSunDist<55||!evaluated.some(e=>e.firstHitId!==null&&!e.selfSunkEarly)||evaluated.every(e=>e.selfSunkEarly)){
   const away=spaceVector(sun,p,bounds);
   const awayAngle=Math.atan2(away.y,away.x);
   if(shooterSunDist<55)evalUnique(awayAngle,0.55);
   let added=0;
   for(let i=0;i<10&&added<4;i++){
    const a=i/10*TAU;
    if(rayAngleHitsSun(p,a,380,sun,bounds))continue;
    if(evalUnique(a,0.5))added++;
   }
  }

  if(!evaluated.length)return {angle:0,power:0.45,utility:0,difficulty:level,sunkCount:0,sunkPoints:0,sunkIds:[],selfSunkEarly:false,opponentEliminated:false,wonFinale:false};
  evaluated.sort((a,b)=>b.utility-a.utility);
  // Before the opponent's first visit, play the best safe positional or
  // scoring shot instead of deliberately ending the round on the break.
  const opening=game.isAITurn&&!game.finalReady&&game.contenders.human.shots===0;
  const choice=opening?evaluated.find(e=>!e.selfSunkEarly&&!e.lostByMisses&&!e.opponentEliminated):null;
  const best={...(choice??evaluated[0]),difficulty:level};
  delete best._plan;
  return best;
 }

 if(level==='normal'){
  let scouts=0;
  for(let i=0;i<plans.length&&scouts<8;i++){
   const plan=plans[i];
   if(evalUnique(plan.baseAngle,plan.idealPower,plan))scouts++;
   if(i<2&&scouts<8){
    if(evalUnique(plan.baseAngle,clamp(plan.idealPower+0.15,0.35,0.95),plan))scouts++;
   }
  }
  if(!evaluated.length)evalUnique(0,0.5);
  evaluated.sort((a,b)=>b.utility-a.utility);
  const safe=evaluated.filter(e=>!e.selfSunkEarly&&!e.lostByMisses);
  const pool=safe.length?safe:evaluated;
  const pick=(pool.length>1&&random()<0.25&&(pool[1].sunkCount>0||pool[0].sunkCount===0))?pool[1]:pool[0];
  let angle=((pick.angle+(random()-0.5)*0.044)%TAU+TAU)%TAU;
  let power=clamp(pick.power+(random()-0.5)*0.09,0.08,1);
  if(rayAngleHitsSun(p,angle,780,sun,bounds)||(!pick.selfSunkEarly&&simulateShot(game,angle,power).selfSunkEarly)){
   angle=pick.angle;
   power=pick.power;
  }
  const out={...pick,angle,power,difficulty:level};
  delete out._plan;
  return out;
 }

 // Easy difficulty: up to 5 basic candidates + novice execution jitter
 let easyCount=0;
 for(let i=0;i<plans.length&&easyCount<5;i++){
  const plan=plans[i];
  if(evalUnique(plan.baseAngle,0.5,plan))easyCount++;
  if(easyCount<5&&evalUnique(plan.directAngle,0.5,plan))easyCount++;
 }
 if(!evaluated.length)evalUnique(0,0.45);
 evaluated.sort((a,b)=>b.utility-a.utility);
 const safe=evaluated.filter(e=>!e.selfSunkEarly&&!e.lostByMisses);
 const pool=safe.length?safe:evaluated;
 const topCount=Math.min(3,pool.length);
 const pick=pool[Math.min(topCount-1,Math.floor(random()*topCount))];
 const angle=((pick.angle+(random()-0.5)*0.18)%TAU+TAU)%TAU;
 const power=clamp(pick.power+(random()-0.5)*0.24,0.08,0.95);
 const out={...pick,angle,power,difficulty:level};
 delete out._plan;
 return out;
}
