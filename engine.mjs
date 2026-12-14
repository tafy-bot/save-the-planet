import {advancePlanetSpin} from './rolling.mjs';
import {planetRadius,planetScoreMultiplier} from './planet-sizes.mjs';
import {anchorOrbit,advanceOrbits,initialOrbit,startingPosition,randomizeInitialOrbits} from './orbits.mjs';
import {planetGravityAt,gravitySpeedFactor,GRAVITY_STOP_SPEED} from './gravity.mjs';
import {WORLD,wrap,shortest,spaceDistance,spaceSegmentDistance,segmentDistance} from './space.mjs';
export {WORLD,segmentDistance};
export const SUN={x:700,y:390,r:53};
export const MAX_BONUS=6000, BONUS_DECAY=20, END_DURATION=6.4, STARTING_LIVES=3, FINAL_PLUNGE_POINTS=1000, MAX_ROUNDS=5, ROUNDS_TO_WIN=3;
const movingSourceStrength=b=>gravitySpeedFactor(Math.hypot(b.vx,b.vy));
export const SPECS=[
 {id:'pluto',name:'Pluto',color:'#d2a77e',r:planetRadius('pluto'),mass:1,points:250},
 {id:'mercury',name:'Mercury',color:'#aca297',r:planetRadius('mercury'),mass:1,points:100},
 {id:'venus',name:'Venus',color:'#edc38b',r:planetRadius('venus'),mass:1.3,points:150},
 {id:'mars',name:'Mars',color:'#c76c44',r:planetRadius('mars'),mass:1.2,points:200},
 {id:'jupiter',name:'Jupiter',color:'#d8b18b',r:planetRadius('jupiter'),mass:2.4,points:600},
 {id:'saturn',name:'Saturn',color:'#dbb778',r:planetRadius('saturn'),mass:1.9,points:500},
 {id:'uranus',name:'Uranus',color:'#99d5d7',r:planetRadius('uranus'),mass:1.6,points:350},
 {id:'neptune',name:'Neptune',color:'#588ad9',r:planetRadius('neptune'),mass:1.6,points:400},
 {id:'earth',name:'Earth',color:'#66a6c3',r:planetRadius('earth'),mass:1.4,points:1000}
].map(b=>({...b,...startingPosition(b.id,SUN,WORLD)}));
export const TARGET_COUNT=SPECS.length-1;
export const PLANET_COUNT=SPECS.length-1;
export const timeBonus=seconds=>Math.max(0,Math.round(MAX_BONUS-Math.max(0,seconds)*BONUS_DECAY));
export const defaultAIPlanet=playerId=>playerId==='mars'?'earth':'mars';

export class PoolGame{
 constructor(onEvent=()=>{},playerId='pluto',options={}){
  if(!SPECS.some(b=>b.id===playerId))throw new RangeError('Unknown planet');
  this.bounds={...WORLD};this.sun={...SUN};this.onEvent=onEvent;this.playerId=playerId;
  this.starterRandom=options.starterRandom??Math.random;
  this.mode=options.mode==='vs'?'vs':'solo';
  this.difficulty=['easy','normal','hard'].includes(options.difficulty)?options.difficulty:'normal';
  if(options.aiId!==undefined){
   if(!SPECS.some(b=>b.id===options.aiId))throw new RangeError('Unknown planet');
   if(options.aiId===playerId)throw new RangeError('1P and CPU cannot select the same planet');
   this.aiId=options.aiId;
  }else this.aiId=defaultAIPlanet(playerId);
  this.reset(false);
 }
 setMode(mode='solo',difficulty=this.difficulty){
  if(!['solo','vs'].includes(mode))throw new RangeError('Unknown mode');
  if(!['easy','normal','hard'].includes(difficulty))throw new RangeError('Unknown difficulty');
  this.mode=mode;this.difficulty=difficulty;
  if(this.aiId===this.playerId)this.aiId=defaultAIPlanet(this.playerId);
  this.reset(false);
 }
 selectPlanet(id){
  if(!SPECS.some(b=>b.id===id))throw new RangeError('Unknown planet');
  this.playerId=id;
  if(this.aiId===id)this.aiId=defaultAIPlanet(id);
  this.reset();
 }
 selectAIPlanet(id){
  if(!SPECS.some(b=>b.id===id))throw new RangeError('Unknown planet');
  if(id===this.playerId)throw new RangeError('1P and CPU cannot select the same planet');
  this.aiId=id;
  this.reset();
 }
 selectMatchPlanets(playerId,aiId){
  if(!SPECS.some(b=>b.id===playerId)||!SPECS.some(b=>b.id===aiId))throw new RangeError('Unknown planet');
  if(playerId===aiId)throw new RangeError('1P and CPU cannot select the same planet');
  this.playerId=playerId;this.aiId=aiId;
  this.reset();
 }
 reset(announce=true){
  if(this.aiId===this.playerId)this.aiId=defaultAIPlanet(this.playerId);
  this.round=1;this.maxRounds=MAX_ROUNDS;this.roundsToWin=ROUNDS_TO_WIN;
  this.roundWins={human:0,ai:0};this.totalScores={human:0,ai:0};this.solarKnockouts={human:0,ai:0};
  this.roundHistory=[];this.matchOver=false;this.matchWinner=null;
  this.firstStarter=this.isVS&&this.starterRandom()>=.5?'ai':'human';
  this.setupRound(1,announce);
 }
 determineRoundStarter(round=this.round){
  if(!this.isVS)return 'human';
  if(round===1)return this.firstStarter;
  return this.roundHistory[round-2].winner==='human'?'ai':'human';
 }
 setupRound(round=1,announce=true){
  if(this.aiId===this.playerId)this.aiId=defaultAIPlanet(this.playerId);
  this.round=round;this._roundRecorded=false;this.roundWinner=null;
  this.balls=SPECS.map(b=>({...b,...startingPosition(b.id,this.sun,this.bounds),points:(b.id===this.playerId||(this.isVS&&b.id===this.aiId))?0:b.points,vx:0,vy:0,sunk:false,struck:false,spin:0,rotation:[0,0,0,1]}));
  this.state='ready';this.previousState=null;this.started=false;this.elapsed=0;this.shots=0;this.score=0;this.bonus=0;this.total=0;this.lives=STARTING_LIVES;this.combo=0;this.misses=0;this.shotSinks=0;this.shotBaseScore=0;this.shotScore=0;this.shotCombo=1;this.finishTime=null;this.endClock=0;this.shotClock=0;this.reason='';
  this.roundStarter=this.determineRoundStarter(round);
  this.turn=this.roundStarter;this.lastShooter=this.roundStarter;
  this.winner=null;this.plungeBonus=0;this.plunger=null;this.eliminatedId=null;this.sunkBy={};
  this.contenders={human:{id:'human',score:0,lives:STARTING_LIVES,combo:0,misses:0,shots:0,sunk:[]},ai:{id:'ai',score:0,lives:STARTING_LIVES,combo:0,misses:0,shots:0,sunk:[]}};
  this.prepareOrbits(true);
  if(announce){
   if(round<=1)this.emit('start');
   else this.emit('round-start',{round:this.round,finalRound:this.round===this.maxRounds,starter:this.turn,roundWins:{...this.roundWins}});
  }
 }
 nextRound({randomize=false,random=Math.random,announce=true}={}){
  if(!this.isVS||!this._roundRecorded||!['lost','won'].includes(this.state)||this.matchOver||this.round>=this.maxRounds)return false;
  this.setupRound(this.round+1,false);
  if(randomize)this.randomizeStart(random);
  if(announce)this.emit('round-start',{round:this.round,finalRound:this.round===this.maxRounds,starter:this.turn,roundWins:{...this.roundWins}});
  return true;
 }
 completeVSRound(winnerSide,reason=this.reason){
  if(!this.isVS||this._roundRecorded||!['human','ai'].includes(winnerSide))return;
  this._roundRecorded=true;
  this.roundWinner=winnerSide;this.winner=winnerSide;
  this.roundWins[winnerSide]++;
  const knockout=reason==='knockout-ai'||reason==='knockout-human';
  if(knockout)this.solarKnockouts[winnerSide]++;
  this.roundHistory.push({round:this.round,starter:this.roundStarter,winner:winnerSide,reason:reason||'plunge',humanScore:this.contenders.human.score,aiScore:this.contenders.ai.score,knockout});
  if(this.roundWins[winnerSide]>=this.roundsToWin){this.matchOver=true;this.matchWinner=winnerSide;}
  else{this.matchOver=false;this.matchWinner=null;}
 }
 prepareOrbits(initial=false){this.balls.forEach((b,i)=>{if(!b.sunk){if(initial)b.orbit=initialOrbit(b.id);else anchorOrbit(b,this.sun,this.bounds,i);}});}
 get isVS(){return this.mode==='vs';}
 get isAITurn(){return this.mode==='vs'&&this.turn==='ai';}
 get activeContender(){return this.contenders?.[this.turn]??null;}
 get humanPlayer(){return this.balls.find(b=>b.id===this.playerId);}
 get aiPlayer(){return this.isVS?this.balls.find(b=>b.id===this.aiId):null;}
 get activePlayerId(){return this.isAITurn?this.aiId:this.playerId;}
 get activePlayer(){return this.isAITurn?this.aiPlayer:this.humanPlayer;}
 get player(){return this.humanPlayer;}
 get targetCount(){return this.isVS?SPECS.length-2:PLANET_COUNT;}
 get remaining(){return this.balls.filter(b=>!b.sunk&&b.id!==this.playerId&&(!this.isVS||b.id!==this.aiId)).length;}
 get planetsRemaining(){return this.remaining;}
 get absorbed(){return this.targetCount-this.planetsRemaining;}
 get solarCharge(){return this.absorbed/this.targetCount;}
 get finalReady(){return this.planetsRemaining===0;}
 get planetMultiplier(){return planetScoreMultiplier(this.playerId);}
 get humanMultiplier(){return planetScoreMultiplier(this.playerId);}
 get aiMultiplier(){return planetScoreMultiplier(this.aiId);}
 get activeMultiplier(){return planetScoreMultiplier(this.activePlayerId);}
 get shotMultiplier(){return this.shotCombo*(this.shotSinks>=2?2:1);}
 get moving(){return this.balls.some(b=>!b.sunk&&Math.hypot(b.vx,b.vy)>0);}
 get gravitySources(){return this.state==='rolling'?this.balls.filter(b=>!b.sunk&&b.struck&&Math.hypot(b.vx,b.vy)>GRAVITY_STOP_SPEED):[];}
 emit(type,data={}){this.onEvent(type,data);}
 startRun(){if(this.state!=='ready'||this.started)return false;this.started=true;return true;}
 randomizeStart(random=Math.random){if(this.state!=='ready'||this.started||this.shots!==0)return false;randomizeInitialOrbits(this.balls,this.sun,this.bounds,random);return true;}
 resizeField(width,height){
  if(!Number.isFinite(width+height)||width<WORLD.width-1e-6||height<WORLD.height-1e-6)throw new RangeError('Field must contain the base arena');
  if(Math.abs(width-this.bounds.width)<.01&&Math.abs(height-this.bounds.height)<.01)return null;
  const dx=(width-this.bounds.width)/2,dy=(height-this.bounds.height)/2;
  this.bounds={width,height,left:0,right:width,top:0,bottom:height};this.sun={...SUN,x:width/2,y:height/2};
  this.balls.forEach((b,i)=>{const x=b.x+dx,y=b.y+dy;b.x=wrap(x,0,width);b.y=wrap(y,0,height);if(b.orbit&&(Math.abs(x-b.x)>1e-6||Math.abs(y-b.y)>1e-6))anchorOrbit(b,this.sun,this.bounds,i);});
  return {dx,dy};
 }
 shoot(angle,power){
  if(this.state!=='ready'||!Number.isFinite(angle)||!Number.isFinite(power)||power<.025)return false;
  const cue=this.activePlayer;
  if(!cue||cue.sunk)return false;
  power=Math.min(1,Math.max(0,power));
  for(const b of this.balls)b.struck=false;
  cue.struck=true;cue.vx=Math.cos(angle)*(140+power*900);cue.vy=Math.sin(angle)*(140+power*900);
  this.started=true;this.shots++;this.lastShooter=this.isVS?this.turn:'human';
  const actor=this.isVS?this.contenders[this.lastShooter]:null;
  if(actor)actor.shots++;
  this.shotClock=0;this.shotSinks=0;this.shotBaseScore=0;this.shotScore=0;
  this.shotCombo=(actor?actor.combo:this.combo)+1;this.state='rolling';
  this.emit('shot',this.isVS?{power,shooter:this.lastShooter,planetId:cue.id}:{power});
  return true;
 }
 pause(){if(['ready','rolling','ending'].includes(this.state)){this.previousState=this.state;this.state='paused';this.emit('pause');return true;}if(this.state==='paused'){this.state=this.previousState;this.previousState=null;this.emit('resume');return true;}return false;}
 lose(reason,doomedPlanet=this.player){
  if(['lost','won'].includes(this.state))return;
  this.reason=reason;this.state='lost';this.bonus=0;this.total=this.score;
  const deadId=doomedPlanet?.id??this.playerId;
  this.eliminatedId=deadId;
  for(const [i,b] of this.balls.entries()){b.vx=0;b.vy=0;b.struck=false;if(!b.sunk&&b.id!==deadId)anchorOrbit(b,this.sun,this.bounds,i);}
  if(this.isVS)this.completeVSRound(this.winner,reason);
  this.emit('lose',{reason,...(this.isVS?{winner:this.winner,eliminatedId:deadId,round:this.round,roundWinner:this.roundWinner,roundWins:{...this.roundWins},matchOver:this.matchOver,matchWinner:this.matchWinner}:{}),planet:{...doomedPlanet,rotation:[...doomedPlanet.rotation],sunk:false}});
 }
 capture(ids){
  if(this.state!=='rolling')return;
  const batch=this.balls.filter(b=>!b.sunk&&ids.includes(b.id));if(!batch.length)return;
  if(!this.isVS){
   // The selected world goes last; every other target may enter in any order.
   if(batch.some(b=>b.id===this.playerId)){const legal=this.finalReady;this.player.sunk=true;this.player.vx=0;this.player.vy=0;if(legal){this.finishTime=this.elapsed;this.beginEnding();}else this.lose('player');return;}
   for(const b of batch){
    b.sunk=true;b.vx=0;b.vy=0;this.lives++;this.shotSinks++;this.combo=this.shotCombo;this.shotBaseScore+=b.points;
    // Reprice the whole shot when its second planet sinks, including planets
    // captured earlier in another simulation step. Never multiply banked shots.
    const reward=Math.round(this.shotBaseScore*this.shotMultiplier*this.planetMultiplier),points=reward-this.shotScore;
    this.score+=points;this.shotScore=reward;
    this.emit('sink',{id:b.id,name:b.name,points,basePoints:b.points,shotBaseScore:this.shotBaseScore,shotScore:this.shotScore,combo:this.combo,planetMultiplier:this.planetMultiplier,multiSink:this.shotSinks>=2,lives:this.lives,x:b.x,y:b.y,color:b.color,charge:this.solarCharge});
   }
   if(this.finalReady)this.emit('player-ready');
   return;
  }
  const wasFinalReady=this.finalReady;
  const commonTargets=batch.filter(b=>b.id!==this.playerId&&b.id!==this.aiId);
  const humanHit=batch.some(b=>b.id===this.playerId),aiHit=batch.some(b=>b.id===this.aiId);
  if(humanHit||aiHit){
   if(humanHit&&aiHit){
    this.humanPlayer.sunk=true;this.humanPlayer.vx=0;this.humanPlayer.vy=0;
    this.aiPlayer.sunk=true;this.aiPlayer.vx=0;this.aiPlayer.vy=0;
    const loserBall=this.lastShooter==='human'?this.humanPlayer:this.aiPlayer;
    this.winner=this.lastShooter==='human'?'ai':'human';
    this.lose(this.lastShooter==='human'?'player':'ai-player',loserBall);
    return;
   }
   if(!wasFinalReady){
    if(humanHit){
     this.humanPlayer.sunk=true;this.humanPlayer.vx=0;this.humanPlayer.vy=0;
     this.winner='ai';
     this.lose(this.lastShooter==='ai'?'knockout-human':'player',this.humanPlayer);
     return;
    }
    this.aiPlayer.sunk=true;this.aiPlayer.vx=0;this.aiPlayer.vy=0;
    this.winner='human';
    this.lose(this.lastShooter==='human'?'knockout-ai':'ai-player',this.aiPlayer);
    return;
   }
   const actor=this.contenders[this.lastShooter];
   const actorMult=this.lastShooter==='ai'?this.aiMultiplier:this.humanMultiplier;
   const opponentHit=(this.lastShooter==='human'&&aiHit)||(this.lastShooter==='ai'&&humanHit);
   if(opponentHit){
    const victim=aiHit?this.aiPlayer:this.humanPlayer;
    victim.sunk=true;victim.vx=0;victim.vy=0;
    this.plungeBonus=Math.round(FINAL_PLUNGE_POINTS*actorMult);
    this.plunger=this.lastShooter;
    actor.score+=this.plungeBonus;this.totalScores[this.lastShooter]+=this.plungeBonus;this.shotScore+=this.plungeBonus;
    this.score=this.contenders.human.score;
    this.winner=this.lastShooter;
    this.lose(aiHit?'knockout-ai':'knockout-human',victim);
    return;
   }
   const diver=humanHit?this.humanPlayer:this.aiPlayer;
   diver.sunk=true;diver.vx=0;diver.vy=0;
   this.plungeBonus=Math.round(FINAL_PLUNGE_POINTS*actorMult);
   this.plunger=this.lastShooter;
   actor.score+=this.plungeBonus;this.totalScores[this.lastShooter]+=this.plungeBonus;this.shotScore+=this.plungeBonus;
   this.score=this.contenders.human.score;
   const h=this.contenders.human.score,a=this.contenders.ai.score;
   this.winner=h>a?'human':a>h?'ai':this.lastShooter;
   this.finishTime=this.elapsed;this.beginEnding();
   return;
  }
  const actor=this.contenders[this.lastShooter];
  const actorMult=this.lastShooter==='ai'?this.aiMultiplier:this.humanMultiplier;
  for(const b of commonTargets){
   b.sunk=true;b.vx=0;b.vy=0;this.shotSinks++;this.shotBaseScore+=b.points;
   actor.lives++;actor.combo=this.shotCombo;actor.sunk.push(b.id);this.sunkBy[b.id]=this.lastShooter;
   const reward=Math.round(this.shotBaseScore*this.shotMultiplier*actorMult),points=reward-this.shotScore;
   actor.score+=points;this.totalScores[this.lastShooter]+=points;this.shotScore=reward;
   this.score=this.contenders.human.score;this.lives=this.contenders.human.lives;this.combo=this.contenders.human.combo;
   this.emit('sink',{id:b.id,name:b.name,points,basePoints:b.points,shotBaseScore:this.shotBaseScore,shotScore:this.shotScore,combo:actor.combo,planetMultiplier:actorMult,multiSink:this.shotSinks>=2,lives:actor.lives,x:b.x,y:b.y,color:b.color,charge:this.solarCharge,shooter:this.lastShooter,actorScore:actor.score,actorLives:actor.lives,actorCombo:actor.combo});
  }
  if(this.finalReady)this.emit('player-ready');
 }
 beginEnding(){this.state='ending';this.endClock=0;if(this.isVS){this.bonus=this.plunger==='human'?this.plungeBonus:0;this.total=this.contenders.human.score;this.completeVSRound(this.winner,'plunge');}else{this.bonus=timeBonus(this.finishTime??this.elapsed);this.total=this.score+this.bonus;}this.emit('collapse');}
 skipEnding(){if(this.state!=='ending')return;this.endClock=END_DURATION;this.state='won';this.emit('win',this.isVS?{winner:this.winner,humanScore:this.contenders.human.score,aiScore:this.contenders.ai.score,round:this.round,roundWinner:this.roundWinner,roundWins:{...this.roundWins},matchOver:this.matchOver,matchWinner:this.matchWinner}:{});}
 settleShot(){
  if(this.state!=='rolling')return;
  for(const b of this.balls){b.vx=0;b.vy=0;b.struck=false;}
  if(this.isVS){
   const actor=this.contenders[this.lastShooter];
   const extraShot=this.shotSinks>0;
   if(!extraShot){
    this.misses++;actor.misses++;actor.lives=Math.max(0,actor.lives-1);actor.combo=0;
    this.lives=this.contenders.human.lives;this.combo=this.contenders.human.combo;
    this.emit('miss',{lives:actor.lives,shooter:this.lastShooter});
    if(actor.lives===0){
     this.winner=this.lastShooter==='human'?'ai':'human';
     const doomed=this.lastShooter==='human'?this.humanPlayer:this.aiPlayer;
     this.lose(this.lastShooter==='human'?'misses':'ai-misses',doomed);
     return;
    }
   }
   this.turn=extraShot?this.lastShooter:(this.lastShooter==='human'?'ai':'human');
   this.state='ready';this.prepareOrbits();
   this.emit('settled',{lives:actor.lives,combo:actor.combo,points:this.shotScore,shooter:this.lastShooter,turn:this.turn,extraShot});
   return;
  }
  if(this.shotSinks===0){this.misses++;this.lives=Math.max(0,this.lives-1);this.combo=0;this.emit('miss',{lives:this.lives});if(this.lives===0){this.lose('misses');return;}}
  this.state='ready';this.prepareOrbits();this.emit('settled',{lives:this.lives,combo:this.combo,points:this.shotScore});
 }
 advanceOrbitalMotion(dt,balls=this.balls){
  let left=dt;while(left>1e-8){const step=Math.min(left,1/120);advanceOrbits(balls,this.sun,this.bounds,step);left-=step;}
 }
 tick(dt){
  if(!Number.isFinite(dt)||dt<=0||['paused','won'].includes(this.state))return;
  dt=Math.min(dt,.1);
  const deadId=this.eliminatedId||this.playerId;
  for(const b of this.balls)if(!b.sunk&&!(this.state==='lost'&&b.id===deadId))advancePlanetSpin(b,dt);
  // The run is over; only the surviving worlds keep orbiting behind the result.
  if(this.state==='lost'){this.advanceOrbitalMotion(dt,this.balls.filter(b=>!b.sunk&&b.id!==deadId));return;}
  if(this.state==='ending'){this.endClock+=dt;if(this.endClock>=END_DURATION){this.state='won';this.emit('win',this.isVS?{winner:this.winner,humanScore:this.contenders.human.score,aiScore:this.contenders.ai.score,round:this.round,roundWinner:this.roundWinner,roundWins:{...this.roundWins},matchOver:this.matchOver,matchWinner:this.matchWinner}:{});}return;}
  if(this.started&&this.finishTime===null)this.elapsed+=dt;
  if(this.state==='ready'){this.advanceOrbitalMotion(dt);return;}
  if(this.state!=='rolling')return;
  let left=dt;while(left>1e-8&&this.state==='rolling'){const step=Math.min(left,1/240);this.physics(step);left-=step;}
 }
 physics(dt){
  this.shotClock+=dt;
  const captures=[];
  // A cue hit or collision activates a planet for this shot. Mere drift from
  // gravity does not; each struck source fades with its own current speed.
  const sources=this.gravitySources;
  const forces=this.balls.map(b=>b.sunk?{x:0,y:0}:planetGravityAt(b,sources,movingSourceStrength,this.bounds));
  for(let index=0;index<this.balls.length;index++){const b=this.balls[index];if(b.sunk)continue;const px=b.x,py=b.y;b.vx+=forces[index].x*dt;b.vy+=forces[index].y*dt;const nx=b.x+b.vx*dt,ny=b.y+b.vy*dt;b.x=wrap(nx,this.bounds.left,this.bounds.right);b.y=wrap(ny,this.bounds.top,this.bounds.bottom);
   if(spaceSegmentDistance(px,py,nx,ny,this.sun.x,this.sun.y,this.bounds)<this.sun.r+b.r*.16){captures.push(b.id);continue;}
   // Smooth low-speed drag lets gravity wake a stationary neighbour instead
   // of deleting its small impulse on every simulation step.
   const speed=Math.hypot(b.vx,b.vy),next=Math.max(0,speed-Math.min(145,speed*3)*dt),factor=speed?next/speed:0;b.vx*=factor;b.vy*=factor;
  }
  this.capture(captures);if(this.state!=='rolling')return;
  for(let pass=0;pass<3;pass++)for(let i=0;i<this.balls.length;i++)for(let j=i+1;j<this.balls.length;j++){
   const a=this.balls[i],b=this.balls[j];if(a.sunk||b.sunk)continue;let dx=shortest(b.x-a.x,this.bounds.width),dy=shortest(b.y-a.y,this.bounds.height),distanceSquared=dx*dx+dy*dy,radius=a.r+b.r;if(distanceSquared>=radius*radius)continue;let d=Math.sqrt(distanceSquared);if(d<1e-6){dx=1;dy=0;d=1;}
   const nx=dx/d,ny=dy/d,ia=1/a.mass,ib=1/b.mass,fix=Math.max(0,radius-d+.01)/(ia+ib);a.x-=nx*fix*ia;a.y-=ny*fix*ia;b.x+=nx*fix*ib;b.y+=ny*fix*ib;a.x=wrap(a.x,this.bounds.left,this.bounds.right);a.y=wrap(a.y,this.bounds.top,this.bounds.bottom);b.x=wrap(b.x,this.bounds.left,this.bounds.right);b.y=wrap(b.y,this.bounds.top,this.bounds.bottom);
   const relative=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
   if(relative<0){const impulse=-(1+.95)*relative/(ia+ib);a.vx-=impulse*nx*ia;a.vy-=impulse*ny*ia;b.vx+=impulse*nx*ib;b.vy+=impulse*ny*ib;a.struck=true;b.struck=true;if(pass===0&&-relative>30)this.emit('collision',{x:(a.x+b.x)/2,y:(a.y+b.y)/2,speed:-relative});}
  }
  // Include displacements caused by contact correction at the Sun's edge.
  this.capture(this.balls.filter(b=>!b.sunk&&spaceDistance(b,this.sun,this.bounds)<this.sun.r+b.r*.16).map(b=>b.id));if(this.state!=='rolling')return;
  if(this.shotClock>18){for(const b of this.balls){b.vx=0;b.vy=0;}}
  if(this.balls.every(b=>b.sunk||Math.hypot(b.vx,b.vy)<7))this.settleShot();
 }
}

export function predict(game,angle,maxDistance=380,power=.5){
 const bounds=game.bounds||WORLD,sun=game.sun||SUN;
 const p=game.activePlayer||game.player,probe={id:p.id,x:p.x,y:p.y,r:p.r},points=[{x:p.x,y:p.y}],dt=1/120;
 let vx=Math.cos(angle)*(140+power*900),vy=Math.sin(angle)*(140+power*900),distance=0,hit=null;
 for(let i=0;i<900&&distance<maxDistance;i++){
  // Planning begins with only the active shooter activated and ends at first contact.
  const px=probe.x,py=probe.y,nx=probe.x+vx*dt,ny=probe.y+vy*dt;probe.x=wrap(nx,bounds.left,bounds.right);probe.y=wrap(ny,bounds.top,bounds.bottom);distance+=Math.hypot(nx-px,ny-py);
  if(spaceSegmentDistance(px,py,nx,ny,sun.x,sun.y,bounds)<sun.r+p.r*.16)hit='sun';
  if(!hit)for(const b of game.balls)if(!b.sunk&&b.id!==p.id&&spaceSegmentDistance(px,py,nx,ny,b.x,b.y,bounds)<b.r+p.r){hit=b.id;break;}
  if(i%5===0||hit)points.push({x:probe.x,y:probe.y});
  if(hit)break;const speed=Math.hypot(vx,vy),next=Math.max(0,speed-Math.min(145,speed*3)*dt);if(next<7)break;vx*=next/speed;vy*=next/speed;
 }
 if(points.at(-1).x!==probe.x||points.at(-1).y!==probe.y)points.push({x:probe.x,y:probe.y});
 return {x:probe.x,y:probe.y,distance,hit,points};
}
