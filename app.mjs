import {planetScoreMultiplier} from './planet-sizes.mjs';
import {PoolGame,SPECS,PLANET_COUNT,FINAL_PLUNGE_POINTS,defaultAIPlanet,timeBonus} from './engine.mjs';
import {PoolRenderer} from './render.mjs';
import {PoolAudio} from './audio.mjs';
import {aimAt,pullShot} from './aim.mjs';
import {chooseAIShot} from './ai.mjs';
import {spaceVector} from './space.mjs';
import {stellarStage} from './stellar.mjs';
import {PORTRAIT_QUERY,pointerToWorld,responsiveFieldSize} from './viewport.mjs';
import {createGuideProgress} from './guide-progress.mjs';
import {installControlModes} from './control-modes.mjs';
import {createIntroPlayer} from './intro.mjs';
let controlMode=null;
const $=id=>document.getElementById(id),canvas=$('table'),renderer=new PoolRenderer(canvas);
let preferences={sound:true,music:true,labels:matchMedia('(min-width:701px)').matches},record={score:0,time:null},lastTime=0,visualTime=0,toastUntil=0,helpPaused=false,recordMessage='',pendingPlayer='pluto',pendingAI=defaultAIPlanet('pluto'),pendingMode='solo',pendingDifficulty='normal',pendingLoss=false;
let tutorialPaused=false,guideAfterHelp=false,tutorialMode='mouse';
const guideProgress=createGuideProgress(()=>localStorage),inputMode=()=>matchMedia('(pointer:coarse)').matches?'touch':'mouse';
try{const p=JSON.parse(localStorage.getItem('plutos-revenge-preferences'));if(p){preferences.sound=p.sound!==false;preferences.music=p.music!==false;preferences.labels=p.labels!==false;}const saved=localStorage.getItem('planet-wars-world');if(SPECS.some(b=>b.id===saved))pendingPlayer=saved;const savedDiff=localStorage.getItem('cosmic-pool-ai-difficulty');if(['easy','normal','hard'].includes(savedDiff))pendingDifficulty=savedDiff;const savedMode=localStorage.getItem('cosmic-pool-game-mode');if(['solo','vs'].includes(savedMode))pendingMode=savedMode;else if(['easy','normal','hard'].includes(savedMode)){pendingMode='vs';pendingDifficulty=savedMode;}const savedAI=localStorage.getItem('cosmic-pool-cpu-world');if(SPECS.some(b=>b.id===savedAI)&&savedAI!==pendingPlayer)pendingAI=savedAI;else pendingAI=defaultAIPlanet(pendingPlayer);}catch{}
const modeSpec=(mode,diff)=>({mode:mode==='vs'?'vs':'solo',difficulty:['easy','normal','hard'].includes(diff)?diff:'normal'});
const audio=new PoolAudio(preferences.sound,preferences.music),game=new PoolGame(onEvent,pendingPlayer,{...modeSpec(pendingMode,pendingDifficulty),aiId:pendingAI});
const mars=game.balls.find(b=>b.id==='mars')||game.balls.find(b=>b.id!==game.playerId),aim={angle:Math.atan2(mars.y-game.player.y,mars.x-game.player.x),power:.48,labels:preferences.labels,dragging:false,highlight:null,pointer:null,start:null,previousPower:.48,dragDistance:0,hoverPoint:null,aiPreview:false};
const aiTurn={active:false,elapsed:0,duration:.82};
function resetAITurn(){aiTurn.active=false;aiTurn.elapsed=0;aim.aiPreview=false;}
function previewAITarget(){
 const shooter=game.activePlayer||game.player;
 const target=game.finalReady?(game.isVS?game.humanPlayer:game.sun):(game.balls.find(b=>!b.sunk&&b.id!==game.playerId&&(!game.isVS||b.id!==game.aiId))||game.sun);
 const v=spaceVector(shooter,target,game.bounds);
 return Math.atan2(v.y,v.x);
}
function stepAITurn(dt){
 if(!game.isVS||!game.isAITurn||['lost','won','ending'].includes(game.state)){if(aiTurn.active)resetAITurn();return;}
 if(game.state!=='ready'||$('planetDialog').open||$('helpDialog').open||$('tutorialDialog').open||!$('roundOverlay').hidden)return;
 if(!aiTurn.active){aiTurn.active=true;aiTurn.elapsed=0;aim.aiPreview=true;aim.angle=previewAITarget();aim.power=.52;syncPower();}
 aiTurn.elapsed+=dt;
 const targetAngle=previewAITarget(),delta=Math.atan2(Math.sin(targetAngle-aim.angle),Math.cos(targetAngle-aim.angle));
 aim.angle+=delta*Math.min(1,dt*7);
 if(aiTurn.elapsed>=aiTurn.duration){
  const shot=chooseAIShot(game,game.difficulty)||{angle:aim.angle,power:.5};
  resetAITurn();aim.angle=shot.angle;aim.power=shot.power;syncPower();audio.unlock();game.shoot(shot.angle,shot.power);updateUI();
 }
}
const number=n=>Math.round(n).toLocaleString('en-US'),clock=seconds=>{seconds=Math.max(0,Math.floor(seconds));return `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;};
const text=(id,value)=>{if($(id).textContent!==String(value))$(id).textContent=value;};
const htmlCache=new Map();
function html(id,value){if(htmlCache.get(id)!==value){$(id).innerHTML=value;htmlCache.set(id,value);}}
function storePreferences(){try{localStorage.setItem('plutos-revenge-preferences',JSON.stringify(preferences));}catch{}}
function notify(message,duration=2700){text('toast',message);$('toast').classList.add('show');toastUntil=performance.now()+duration;}
let roundTransitionTimers=[];
function clearRoundTransition(){for(const id of roundTransitionTimers)clearTimeout(id);roundTransitionTimers=[];$('roundOverlay').hidden=true;$('roundOverlayFight').hidden=true;}
function roundReasonLabel(reason){
 return reason==='knockout-ai'?'1P Solar Knockout!':reason==='knockout-human'?'CPU Solar Knockout!':reason==='player'?'1P entered the Sun too early.':reason==='ai-player'?'CPU entered the Sun too early.':reason==='misses'?'1P ran out of lives.':reason==='ai-misses'?'CPU ran out of lives.':'Final Plunge settled!';
}
function startRoundTransition(){
 clearRoundTransition();
 cancelDrag();resetAITurn();$('toast').classList.remove('show');
 const wonRound=game.roundWinner==='human';
 text('roundOverlayKicker',`ROUND ${game.round} COMPLETE · SERIES ${game.roundWins.human} – ${game.roundWins.ai}`);
 text('roundOverlayTitle',wonRound?`ROUND ${game.round} WON!`:`CPU WINS ROUND ${game.round}!`);
 text('roundOverlaySub',roundReasonLabel(game.reason));
 $('roundOverlayFight').hidden=true;$('roundOverlay').hidden=false;
 audio.unlock();audio.tone(wonRound?523:240,.22,.11,'triangle',0,wonRound?660:180);
 roundTransitionTimers.push(setTimeout(()=>{
  if(!game.nextRound({randomize:true}))return;
  resetAITurn();worldChips();resetAim();updateUI();
  text('roundOverlayKicker',`SERIES ${game.roundWins.human} – ${game.roundWins.ai} · ${game.turn==='human'?'1P SHOOTS FIRST':'CPU SHOOTS FIRST'}`);
  text('roundOverlayTitle',game.round===game.maxRounds?'FINAL ROUND':'ROUND '+game.round);
  text('roundOverlaySub',`${game.player.name.toUpperCase()} vs ${game.aiPlayer.name.toUpperCase()}`);
  $('roundOverlayFight').hidden=false;
  audio.tone(330,.12,.1,'triangle',0,494);audio.tone(660,.2,.11,'sine',.08,880);
  roundTransitionTimers.push(setTimeout(()=>{
   $('roundOverlay').hidden=true;$('roundOverlayFight').hidden=true;
   game.startRun();updateUI();focusPlayfield();
  },renderer.reduced?300:950));
 },renderer.reduced?350:1150));
}
function onEvent(type,data){
 renderer.effect(type,data);audio.event(type,data);
 if(type==='start'){pendingLoss=false;clearRoundTransition();resetAITurn();renderer.effects=[];renderer.solarPulse=0;recordMessage='';$('resultOverlay').hidden=true;notify(game.isVS?`ROUND 1 · 1P ${game.player.name.toUpperCase()} vs CPU ${game.aiPlayer.name.toUpperCase()} · FIRST TO 2 ROUNDS.`:'YOU ARE '+game.player.name.toUpperCase()+'. FEED THE SUN.',3400);}
 if(type==='round-start'){pendingLoss=false;renderer.effects=[];renderer.solarPulse=0;$('resultOverlay').hidden=true;notify(`${data.finalRound?'FINAL ROUND':'ROUND '+data.round} · ${data.starter==='human'?'1P FIRST':'CPU FIRST'}.`,2600);}
 if(type==='sink'){const actor=game.isVS?(data.shooter==='ai'?'CPU · ':'1P · '):'';notify(`${actor}${data.name.toUpperCase()} · +1 LIFE · ${number(data.shotBaseScore)} ×${data.combo}${data.multiSink?' ×2':''} ×${data.planetMultiplier} = +${number(data.shotScore)}`,2400);}
 if(type==='miss'){const actor=game.isVS?(data.shooter==='ai'?'CPU · ':'1P · '):'';notify(`${actor}EMPTY SHOT · −1 LIFE · ${data.lives} LEFT · COMBO RESET`,2600);}
 if(type==='player-ready')notify(game.isVS?`ALL 7 TARGETS GONE! KNOCK OUT CPU OR PLUNGE FOR +${number(Math.round(FINAL_PLUNGE_POINTS*game.activeMultiplier))}!`:'ALL WORLDS GONE. NOW SEND '+game.player.name.toUpperCase()+' INTO THE SUN.',5600);
 if(type==='settled'&&game.isVS&&data.turn==='ai')cancelDrag();
 if(type==='collapse'){resetAITurn();$('toast').classList.remove('show');cancelDrag();}
 if(type==='lose'){resetAITurn();cancelDrag();pendingLoss=true;$('toast').classList.remove('show');}
 if(type==='win'){
  resetAITurn();
  if(game.isVS){
   if(game.matchOver)showResult(game.matchWinner==='human');
   else startRoundTransition();
  }else{
   const newBest=game.total>record.score,fastest=record.time===null||game.finishTime<record.time;
   if(newBest)record.score=game.total;if(fastest)record.time=game.finishTime;
   try{localStorage.setItem(recordKey(),JSON.stringify(record));}catch{}
   recordMessage=newBest?'A NEW PERSONAL BEST. SMALL PLANET, BIG NUMBERS.':fastest?'YOUR FASTEST UNIVERSE YET.':'ANOTHER UNIVERSE, SETTLED.';showResult(true);
  }
 }
 updateUI();
}
function showResult(won){
 if(game.isVS){
  clearRoundTransition();
  const humanWon=game.matchWinner?game.matchWinner==='human':game.winner==='human';
  $('resultOverlay').hidden=false;$('resultOverlay').classList.toggle('lost',!humanWon);$('resultOverlay').classList.add('vs-mode');
  text('resultKicker',`BEST OF 3 · SERIES ${game.roundWins.human} – ${game.roundWins.ai}`);
  text('resultTitle',humanWon?'MATCH VICTORY!':'CPU WINS!');
  const lastRound=game.roundHistory.at(-1);
  text('resultReason',lastRound?`Decided in Round ${lastRound.round}: ${roundReasonLabel(lastRound.reason)}`:`Match finished ${game.roundWins.human} – ${game.roundWins.ai}.`);
  text('resultTotal',`${game.roundWins.human} – ${game.roundWins.ai}`);
  $('resultCellBase').firstChild.nodeValue='ROUND RESULTS ';text('resultBase',game.roundHistory.map(r=>`R${r.round} ${r.winner==='human'?'1P':'CPU'}`).join(' · ')||'—');
  $('resultCellBonus').firstChild.nodeValue='TOTAL SCORE ';text('resultBonus',`${number(game.totalScores.human)} – ${number(game.totalScores.ai)}`);
  $('resultCellTime').firstChild.nodeValue='SOLAR KNOCKOUTS ';text('resultTime',`1P ${game.solarKnockouts.human} · CPU ${game.solarKnockouts.ai}`);
  $('resultCellShots').firstChild.nodeValue='DIFFICULTY ';text('resultShots',`${game.difficulty.toUpperCase()} (${game.player.name.toUpperCase()} / ${game.aiPlayer.name.toUpperCase()})`);
  text('recordNote',humanWon?`1P ${game.player.name.toUpperCase()} (×${game.humanMultiplier}) DEFEATED CPU ${game.aiPlayer.name.toUpperCase()} (×${game.aiMultiplier})`:`CPU ${game.aiPlayer.name.toUpperCase()} TOOK THE BEST OF 3 SERIES.`);
  $('rematchButton').hidden=false;text('rematchButton','REMATCH  ↻');
  $('againButton').classList.add('secondary-action');text('againButton','MAIN MENU  ↗');
  $('rematchButton').focus({preventScroll:true});
  return;
 }
 $('rematchButton').hidden=true;$('againButton').classList.remove('secondary-action');
 $('resultOverlay').hidden=false;$('resultOverlay').classList.toggle('lost',!won);$('resultOverlay').classList.remove('vs-mode');const outOfLives=!won&&game.reason==='misses';
 text('resultKicker',won?game.player.name.toUpperCase()+' · MISSION COMPLETE':outOfLives?'OUT OF LIVES':'A COSMIC MISCALCULATION');
 text('resultTitle',won?'Your world. Last word.':outOfLives?'Your planet is dead!':'Too soon, '+game.player.name+'.');
 text('resultReason',won?'The star is a black hole. Your world had the final say.':outOfLives?'Empty shots cost one life. Send a planet into the Sun to earn one back.':'Send all eight other worlds into the Sun before '+game.player.name+'.');
 text('resultTotal',number(won?game.total:game.score));
 $('resultCellBase').firstChild.nodeValue='PLANET SCORE ';text('resultBase',number(game.score));
 $('resultCellBonus').firstChild.nodeValue='TIME BONUS ';text('resultBonus',won?'+'+number(game.bonus):'NO BONUS');
 $('resultCellTime').firstChild.nodeValue='RUN TIME ';text('resultTime',clock(game.finishTime??game.elapsed));
 $('resultCellShots').firstChild.nodeValue='SHOTS ';text('resultShots',game.shots);
 text('recordNote',won?recordMessage:'THE UNIVERSE OFFERS UNLIMITED REMATCHES.');text('againButton',won?'ONE MORE UNIVERSE  ↻':'TAKE ANOTHER SHOT AT IT  ↻');$('againButton').focus({preventScroll:true});
}
function cancelDrag(){controlMode?.cancel();if(!aim.dragging)return;aim.dragging=false;aim.pointer=null;aim.start=null;canvas.style.cursor='default';}
function recordKey(){return 'planet-wars-record-'+game.playerId;}
function readRecord(){record={score:0,time:null};try{const r=JSON.parse(localStorage.getItem(recordKey()));if(r&&Number.isFinite(r.score)&&r.score>=0)record={score:r.score,time:Number.isFinite(r.time)&&r.time>=0?r.time:null};}catch{}}
function resetAim(){const target=game.balls.find(b=>!b.sunk&&b.id!==game.playerId&&(!game.isVS||b.id!==game.aiId))||game.sun;aim.angle=Math.atan2(target.y-game.player.y,target.x-game.player.x);aim.power=.48;aim.hoverPoint=null;syncPower();}
function syncPower(){const pct=Math.round(aim.power*100);$('power').value=Math.max(5,pct);text('powerValue',pct+'%');}
function shoot(){if($('planetDialog').open||$('tutorialDialog').open||!$('roundOverlay').hidden||game.isAITurn)return;audio.unlock();if(game.shoot(aim.angle,aim.power)){canvas.focus({preventScroll:true});updateUI();}}
function updateUI(){
 const ending=['ending','won'].includes(game.state)||game.state==='paused'&&game.previousState==='ending',ready=game.state==='ready',done=['lost','won'].includes(game.state),aiTurn=game.isAITurn,humanReady=ready&&!aiTurn&&$('roundOverlay').hidden;
 $('roundStatus').hidden=!game.isVS;
 if(game.isVS){
  text('roundLabel',game.round===game.maxRounds?'FINAL ROUND':'ROUND '+game.round);
  [...$('pipsHuman').children].forEach((pip,i)=>pip.classList.toggle('won',i<game.roundWins.human));
  [...$('pipsAI').children].forEach((pip,i)=>pip.classList.toggle('won',i<game.roundWins.ai));
  const h=game.contenders.human,a=game.contenders.ai;
  text('scoreLabel',`1P · ${game.player.name.toUpperCase()}`);text('score',number(h.score));
  text('timerLabel',`CPU · ${game.aiPlayer.name.toUpperCase()} (${game.difficulty.toUpperCase()})`);text('timer',number(a.score));
  html('bonusLabel','ROUND <small>'+clock(game.finishTime??game.elapsed)+'</small>');
  text('bonus',done?(game.winner==='human'?'1P ROUND':'CPU ROUND'):ending?(game.plunger==='human'?'1P PLUNGE':'CPU PLUNGE'):aiTurn?'CPU AIMING':'1P TURN');
  text('lives',`1P ${h.lives} · CPU ${a.lives}`);text('combo',`${h.combo?'×'+h.combo:'—'} · CPU ${a.combo?'×'+a.combo:'—'}`);
  document.querySelector('.lives-status').classList.toggle('critical',(aiTurn?a.lives:h.lives)<=1);
  document.querySelector('.combo-status').classList.toggle('active',(aiTurn?a.combo:h.combo)>=2);
 }else{
  text('scoreLabel','SCORE');text('score',String(ending?game.total:game.score).padStart(5,'0'));
  text('timerLabel','RUN TIME');text('timer',clock(game.finishTime??game.elapsed));
  html('bonusLabel','TIME BONUS <small>IF YOU WIN</small>');text('bonus','+'+number(ending?game.bonus:timeBonus(game.elapsed)));
  text('lives',game.lives);text('combo',game.combo?'×'+game.combo:'—');
  document.querySelector('.lives-status').classList.toggle('critical',game.lives<=1);
  document.querySelector('.combo-status').classList.toggle('active',game.combo>=2);
 }
 text('shotCount','SHOT '+String(game.shots).padStart(2,'0'));
 const phase=game.state==='paused'?game.previousState:game.state;
 const extraTurn=game.isVS&&ready&&game.shots>0&&game.lastShooter===game.turn;
 if(game.isVS){
  text('shotReward',ending?`FINAL PLUNGE (+${number(game.plungeBonus)} · ${game.plunger==='human'?'1P':'CPU'})`:done?'DUEL COMPLETE':aiTurn?(extraTurn?`CPU SCORED · TAKES ANOTHER SHOT…`:`CPU (${game.aiPlayer.name.toUpperCase()}) IS PLANNING ITS SHOT…`):game.finalReady?`SHOWDOWN! PLUNGE OR KNOCK OUT ${game.aiPlayer.name.toUpperCase()}`:extraTurn?`TARGET SUNK (+${number(game.shotScore)}) · 1P SHOOTS AGAIN!`:game.shotSinks>0?`LAST SHOT (${game.lastShooter==='ai'?'CPU':'1P'}): +${number(game.shotScore)}`:phase==='ready'&&game.shots>0&&game.lastShooter==='ai'?'CPU MISSED · 1P SHOT':'SINK A TARGET TO KEEP YOUR TURN');
 }else{
  text('shotReward',ending?'THE FINAL PLUNGE':done?'RUN OVER':game.shotSinks>0?number(game.shotBaseScore)+' ×'+game.shotCombo+(game.shotSinks>=2?' ×2':'')+' ×'+game.planetMultiplier+' = +'+number(game.shotScore):phase==='ready'&&game.shots>0?'EMPTY SHOT · −1 LIFE · COMBO RESET':game.combo?'NEXT SUCCESS ×'+(game.combo+1):'SINK A PLANET: +1 LIFE');
 }
 const charge=game.solarCharge,stage=stellarStage(game.finalReady?8:Math.round(charge*8)).name;
 text('solarStatusTitle','SUN: '+stage);text('solarStatusText',game.finalReady?(game.isVS?'Showdown! Plunge or knock out CPU!':'The Sun is ready for '+game.player.name):game.absorbed+' / '+game.targetCount+' WORLDS ABSORBED');$('solarStatus').classList.toggle('critical',charge>=.75);$('solarStatus').classList.toggle('warm',charge>0);
 $('helpButton').disabled=pendingLoss;$('aimingGuideButton').disabled=pendingLoss;$('restartButton').disabled=pendingLoss;$('shootButton').disabled=!humanReady;$('power').disabled=!humanReady;$('pauseButton').disabled=done;$('pauseButton').setAttribute('aria-label',game.state==='paused'?'Resume game':'Pause game');text('pauseButton',game.state==='paused'?'▷':'Ⅱ');$('pauseOverlay').hidden=game.state!=='paused'||$('planetDialog').open||$('tutorialDialog').open||introPlayer.active;$('skipEnding').hidden=game.state!=='ending';
 const label=game.state==='rolling'?(game.isVS&&game.lastShooter==='ai'?'CPU SHOT IN MOTION':'TABLE IN MOTION'):game.state==='paused'?'PAUSED':ending?'THE LAST LAUGH':game.state==='lost'?(game.isVS?'DUEL OVER':'GAME OVER'):aiTurn?(extraTurn?'CPU BONUS SHOT · ':'CPU THINKING · ')+game.aiPlayer.name.toUpperCase():game.finalReady?(game.isVS?'FINAL SHOWDOWN':game.player.name.toUpperCase()+'’S FINAL SHOT'):(game.isVS?(extraTurn?'1P BONUS SHOT · ORBITS IN MOTION':'1P TURN · ORBITS IN MOTION'):'ORBITS IN MOTION');html('tableState',`<i></i> ${label}`);
 text('controlTitle',pendingLoss?(renderer.deathAnimation.age<.48?'CRITICAL MASS.':'WORLD SHATTERED.'):aiTurn&&ready?`CPU (${game.aiPlayer.name.toUpperCase()}) IS AIMING…`:ready?(controlMode?.isPush()?'PRESS. PUSH. RELEASE.':'PULL BACK. RELEASE.'):game.state==='rolling'?'LET THE UNIVERSE SETTLE.':ending?'A SMALL PLANET’S BIG MOMENT.':game.state==='paused'?'YOUR CLOCK IS PAUSED.':'ONE MORE UNIVERSE?');
 text('controlSubtitle',pendingLoss?'A world is going out with a bang.':aiTurn&&ready?'Watch the trajectory as CPU lines up its own planet.':ready?(game.finalReady?(game.isVS?`Showdown! Sink ${game.player.name} or knock ${game.aiPlayer.name} into the Sun.`:'The Sun is ready. Sink '+game.player.name+' to finish.'):(controlMode?.isPush()?'Press your planet ('+game.player.name+'). Push toward your target, then release.':'Pull away from your world ('+game.player.name+'). Release to launch the other way.')):game.state==='rolling'?'Your next shot is ready when every ball stops.':game.state==='paused'?'Press P or resume to continue.':ending?'Your world went all in. War complete.':'Start a new game whenever you’re ready.');
 text('clearedCount',`${game.absorbed} / ${game.targetCount} CLEARED`);
 for(const b of game.balls){const chip=$('world-'+b.id);if(!chip)continue;chip.classList.toggle('sunk',b.sunk);const owner=b.sunk&&game.isVS?game.sunkBy?.[b.id]:null,badge=chip.querySelector('.chip-owner');if(owner){chip.dataset.owner=owner;if(badge){badge.hidden=false;badge.textContent=owner==='human'?'1P':'CPU';}}else{chip.removeAttribute('data-owner');if(badge)badge.hidden=true;}chip.setAttribute('aria-label',b.name+', '+b.points+' points, '+(b.sunk?(owner==='ai'?'absorbed by CPU':owner==='human'?'absorbed by 1P':'absorbed'):'on table'));}
 text('playerIdentity',game.isVS?`1P ${game.player.name.toUpperCase()} (×${game.humanMultiplier}) VS CPU ${game.aiPlayer.name.toUpperCase()} (×${game.aiMultiplier})`:'YOU ARE '+game.player.name.toUpperCase()+' · SCORE ×'+game.planetMultiplier);
 text('helpIdentity',game.isVS?`VS AI (${game.difficulty.toUpperCase()}) · 1P: ${game.player.name} (×${game.humanMultiplier}) vs CPU: ${game.aiPlayer.name} (×${game.aiMultiplier}).`:'Your world: '+game.player.name+' · Planet score bonus ×'+game.planetMultiplier+'. The other eight may enter in any order.');
 audio.syncMusic(game.state);$('musicButton').setAttribute('aria-label',audio.musicEnabled?'Mute music':'Enable music');$('musicButton').setAttribute('aria-pressed',String(audio.musicEnabled));$('musicButton').title=(audio.musicEnabled?'Music on':'Music off')+' · Afterlight';$('soundButton').setAttribute('aria-label',audio.enabled?'Mute sound':'Enable sound');$('soundButton').setAttribute('aria-pressed',String(audio.enabled));$('soundButton').title=audio.enabled?'Sound on':'Sound off';html('soundButton','<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/>'+(audio.enabled?'<path d="M15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14"/>':'<path d="m16 9 5 6m0-6-5 6"/>')+'</svg>');$('labelsButton').setAttribute('aria-pressed',String(aim.labels));
 html('best',game.isVS?`DUEL (${game.difficulty.toUpperCase()}) <b>1P ×${game.humanMultiplier} · CPU ×${game.aiMultiplier}</b><span> / FINAL +${number(Math.round(FINAL_PLUNGE_POINTS*game.humanMultiplier))}</span>`:`PERSONAL BEST <b>${record.score?number(record.score):'—'}</b>${record.time!==null?` <span> / ${clock(record.time)}</span>`:''}`);
}
function worldChips(){const list=game.balls.filter(b=>b.id!==game.playerId&&(!game.isVS||b.id!==game.aiId));$('worlds').replaceChildren(...list.map(b=>{const item=document.createElement('div');item.className='world-chip';item.id='world-'+b.id;item.style.setProperty('--planet',b.color);item.innerHTML=`<i></i><span>${b.name}</span><b>${number(b.points)}</b><em class="chip-owner" hidden></em>`;return item;}));}
const position=e=>pointerToWorld(e,canvas.getBoundingClientRect(),renderer.portrait,game.bounds);
function syncField(){
 const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return;
 const size=responsiveFieldSize(rect,matchMedia(PORTRAIT_QUERY).matches,matchMedia('(max-width:700px), (pointer:coarse)').matches),shift=game.resizeField(size.width,size.height);
 if(shift){if(aim.dragging){aim.power=aim.previousPower;cancelDrag();syncPower();}aim.hoverPoint=null;renderer.setField(game.bounds,game.sun,shift);}
}
renderer.onResize=syncField;
function updatePull(point){const pull=pullShot(game.player,aim.angle,aim.start,point,aim.freeDrag,aim.anchor);aim.dragDistance=pull.distance;aim.dragTravel=pull.travel;aim.angle=pull.angle;aim.power=pull.power;syncPower();}
canvas.addEventListener('pointerdown',e=>{if(e.button!==0||game.state!=='ready'||!$('roundOverlay').hidden||introPlayer.active||game.isAITurn||aim.dragging)return;e.preventDefault();audio.unlock();const p=position(e);aim.hoverPoint=e.pointerType==='touch'?null:p;aim.freeDrag=e.pointerType==='touch';if(!aim.freeDrag)aim.angle=aimAt(game.player,p,aim.angle);aim.start=p;aim.anchor={x:game.player.x,y:game.player.y};aim.pointer=e.pointerId;aim.previousPower=aim.power;aim.power=0;aim.dragDistance=0;aim.dragTravel=0;aim.dragging=true;syncPower();canvas.setPointerCapture(e.pointerId);canvas.focus({preventScroll:true});canvas.style.cursor='default';});
canvas.addEventListener('pointermove',e=>{if(game.state!=='ready'||!$('roundOverlay').hidden||game.isAITurn)return;const p=position(e);if(e.pointerType!=='touch')aim.hoverPoint=p;if(aim.dragging){if(aim.pointer===e.pointerId)updatePull(p);}else if(e.pointerType!=='touch')aim.angle=aimAt(game.player,p,aim.angle);});
canvas.addEventListener('pointerup',e=>{if(!aim.dragging||aim.pointer!==e.pointerId)return;const p=position(e);updatePull(p);const moved=aim.dragDistance,travel=aim.dragTravel,oldPower=aim.previousPower,freeDrag=aim.freeDrag;cancelDrag();if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);if(moved>=8){aim.power=Math.max(.04,aim.power);shoot();}else{aim.power=oldPower;if(freeDrag&&travel<8)aim.angle=aimAt(game.player,p,aim.angle);syncPower();}});
canvas.addEventListener('pointerleave',()=>{if(!aim.dragging)aim.hoverPoint=null;});
canvas.addEventListener('pointercancel',()=>{if(aim.dragging){aim.power=aim.previousPower;cancelDrag();syncPower();}});canvas.addEventListener('lostpointercapture',()=>{if(aim.dragging){aim.power=aim.previousPower;cancelDrag();syncPower();}});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
$('power').addEventListener('input',()=>{if(!game.isAITurn){aim.power=Number($('power').value)/100;syncPower();}});$('shootButton').onclick=shoot;$('restartButton').onclick=openPicker;$('againButton').onclick=openPicker;$('pauseButton').onclick=()=>{cancelDrag();game.pause();};$('resumeButton').onclick=()=>game.pause();$('skipEnding').onclick=()=>game.skipEnding();
$('musicButton').onclick=()=>{audio.setMusicEnabled(!audio.musicEnabled);preferences.music=audio.musicEnabled;storePreferences();updateUI();};$('soundButton').onclick=()=>{audio.setEnabled(!audio.enabled);preferences.sound=audio.enabled;storePreferences();updateUI();};$('labelsButton').onclick=()=>{aim.labels=!aim.labels;preferences.labels=aim.labels;storePreferences();updateUI();};
$('helpButton').onclick=()=>{cancelDrag();helpPaused=['ready','rolling','ending'].includes(game.state);if(helpPaused)game.pause();$('helpDialog').showModal();};$('closeHelp').onclick=()=> $('helpDialog').close();$('gotIt').onclick=()=> $('helpDialog').close();$('helpDialog').addEventListener('close',()=>{if(helpPaused&&game.state==='paused')game.pause();helpPaused=false;if(guideAfterHelp){guideAfterHelp=false;openTutorial();}else canvas.focus({preventScroll:true});});
$('replayGuide').onclick=()=>{guideAfterHelp=true;$('helpDialog').close();};
function focusPlayfield(){canvas.focus({preventScroll:true});if(matchMedia(PORTRAIT_QUERY).matches)document.querySelector('.game-layout').scrollIntoView({block:'start',behavior:'instant'});}
function keepMobileFrameVisible(){requestAnimationFrame(()=>{if(!matchMedia(PORTRAIT_QUERY).matches||document.querySelector('dialog[open]'))return;const panel=document.querySelector('.game-layout');if(Math.abs(panel.getBoundingClientRect().top)<100)panel.scrollIntoView({block:'start',behavior:'instant'});});}
window.addEventListener('resize',keepMobileFrameVisible);
window.visualViewport?.addEventListener('resize',keepMobileFrameVisible);
function openTutorial(){controlMode?.prepareGuide();cancelDrag();tutorialMode=controlMode?.guideMode(inputMode())||inputMode();tutorialPaused=['ready','rolling','ending'].includes(game.state);if(tutorialPaused)game.pause();$('tutorialDialog').showModal();updateUI();$('tryShot').focus({preventScroll:true});}
$('aimingGuideButton').onclick=openTutorial;
$('tryShot').onclick=()=>$('tutorialDialog').close();
$('tutorialDialog').addEventListener('close',()=>{guideProgress.markSeen(tutorialMode);if(tutorialPaused&&game.state==='paused')game.pause();tutorialPaused=false;updateUI();focusPlayfield();});
$('fullButton').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await $('tableWrap').requestFullscreen();}catch{notify('Fullscreen is not available in this browser.');}};
window.addEventListener('keydown',e=>{if($('helpDialog').open||$('planetDialog').open||$('tutorialDialog').open||!$('roundOverlay').hidden||introPlayer.active)return;if(e.target instanceof HTMLInputElement)return;if(e.code==='Escape'&&aim.dragging){e.preventDefault();aim.power=aim.previousPower;cancelDrag();syncPower();return;}if(['KeyP','Escape'].includes(e.code)&&!e.repeat){e.preventDefault();cancelDrag();game.pause();}if(e.code==='Space'&&!(e.target instanceof HTMLButtonElement)){e.preventDefault();if(!e.repeat&&!game.isAITurn)shoot();}if(game.state==='ready'&&!game.isAITurn&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code)){e.preventDefault();aim.hoverPoint=null;const step=e.shiftKey?.008:.04;if(e.code==='ArrowLeft')aim.angle-=step;if(e.code==='ArrowRight')aim.angle+=step;if(e.code==='ArrowUp')aim.power=Math.min(1,aim.power+.05);if(e.code==='ArrowDown')aim.power=Math.max(.05,aim.power-.05);syncPower();}});

const planetMyths={
 mercury:['DIVINE DELIVERY','Mercury: messenger of the gods.'],
 venus:['LOVES DRAMA','Venus: goddess of love.'],
 earth:['MOM MODE','Gaia: Mother Earth.'],
 mars:['WAR BRO','Mars: god of war.'],
 jupiter:['THUNDER BOSS','Jupiter: king of the gods and lord of thunder.'],
 saturn:['GOD GRANDPA','Saturn: father of Jupiter.'],
 uranus:['SKY DAD','Uranus: primordial god of the sky.'],
 neptune:['SPLASH BOSS','Neptune: god of the sea.'],
 pluto:['UNDERWORLD CEO','Pluto: ruler of the underworld.']
};
const modeRadios=[['solo','modeSolo'],['vs','modeVS']];
const difficultyRadios=[['easy','difficultyEasy'],['normal','difficultyNormal'],['hard','difficultyHard']];
const currentModeValue=()=>game.isVS?'vs':'solo';
const syncModeRadios=()=>{
 for(const [val,id] of modeRadios){const el=$(id);if(el)el.checked=val===pendingMode;}
 for(const [val,id] of difficultyRadios){const el=$(id);if(el)el.checked=val===pendingDifficulty;}
 $('aiDifficultyFieldset').hidden=pendingMode!=='vs';
};
const planetPickerOrder=['mercury','venus','earth','mars','jupiter','saturn','uranus','neptune','pluto'];
let rouletteTimer=null,rouletteFinalAI=null,vsLaunchTimer=null;
function stopCPURoulette(){if(rouletteTimer){clearInterval(rouletteTimer);rouletteTimer=null;}$('fighterCPU')?.classList.remove('scanning');}
function stopVSScreen(){if(vsLaunchTimer){clearTimeout(vsLaunchTimer);vsLaunchTimer=null;}$('vsScreen').hidden=true;}
function drawFighterPortrait(canvasEl,planetId){
 if(!canvasEl)return;
 const spec=SPECS.find(b=>b.id===planetId)||SPECS[0],ctx=canvasEl.getContext('2d'),w=canvasEl.width,h=canvasEl.height;
 ctx.clearRect(0,0,w,h);
 const body={...spec,x:w/2,y:h/2,r:Math.min(w*0.36,Math.max(22,spec.r*1.12))};
 renderer.rings(ctx,body);renderer.surfaces.draw(ctx,body);renderer.rings(ctx,body,true);
}
function updateFighterCards(roulettePreviewId=null){
 const isVS=pendingMode==='vs';
 $('aiDifficultyFieldset').hidden=!isVS;
 $('selectStage').classList.toggle('vs-active',isVS);
 $('fighterCPU').hidden=!isVS;
 const pSpec=SPECS.find(b=>b.id===pendingPlayer)||SPECS[0];
 drawFighterPortrait($('portrait1P'),pSpec.id);
 text('fighter1PName',pSpec.name.toUpperCase());text('fighter1PMyth',planetMyths[pSpec.id][0]);
 text('fighter1PMult','×'+planetScoreMultiplier(pSpec.id));text('fighter1PMass','MASS '+pSpec.mass.toFixed(1));text('fighter1PRadius','R '+Math.round(pSpec.r));
 if(isVS){
  if(pendingAI===pendingPlayer)pendingAI=defaultAIPlanet(pendingPlayer);
  const cpuId=roulettePreviewId||pendingAI,cSpec=SPECS.find(b=>b.id===cpuId)||SPECS[1];
  drawFighterPortrait($('portraitCPU'),cSpec.id);
  text('fighterCPUBadge',rouletteTimer?'CPU SCAN…':'CPU · '+pendingDifficulty.toUpperCase());
  text('fighterCPUName',cSpec.name.toUpperCase());text('fighterCPUMyth',planetMyths[cSpec.id][0]);
  text('fighterCPUMult','×'+planetScoreMultiplier(cSpec.id));text('fighterCPUMass','MASS '+cSpec.mass.toFixed(1));text('fighterCPURadius','R '+Math.round(cSpec.r));
 }
 const group=$('planetOptions');
 for(const choice of group.children){
  const id=choice.dataset.planet;
  choice.setAttribute('aria-pressed',String(id===pendingPlayer));
  if(isVS&&!rouletteTimer&&id===pendingAI)choice.dataset.cpu='true';else delete choice.dataset.cpu;
  if(isVS&&rouletteTimer&&id===roulettePreviewId)choice.dataset.cpuRoulette='true';else delete choice.dataset.cpuRoulette;
 }
 text('startPlanet',planetButtonLabel(pSpec));
}
function finishCPURoulette(){
 if(!rouletteTimer)return;
 clearInterval(rouletteTimer);rouletteTimer=null;
 if(rouletteFinalAI&&rouletteFinalAI!==pendingPlayer)pendingAI=rouletteFinalAI;
 if(pendingAI===pendingPlayer)pendingAI=defaultAIPlanet(pendingPlayer);
 rouletteFinalAI=null;
 $('fighterCPU').classList.remove('scanning');
 updateFighterCards();
}
function runCPURoulette(excludeId,immediate=false){
 stopCPURoulette();
 const pool=planetPickerOrder.filter(id=>id!==excludeId);
 const chosen=pool[Math.floor(Math.random()*pool.length)]||defaultAIPlanet(excludeId);
 rouletteFinalAI=chosen;
 if(immediate||renderer.reduced){pendingAI=chosen;rouletteFinalAI=null;updateFighterCards();return;}
 $('fighterCPU').classList.add('scanning');
 let step=0;const totalSteps=6;
 rouletteTimer=setInterval(()=>{
  step++;
  if(step>=totalSteps){
   pendingAI=chosen;rouletteFinalAI=null;stopCPURoulette();audio.tone(540,.09,.08,'triangle',0,720);updateFighterCards();return;
  }
  const preview=pool[(step*3+pool.indexOf(chosen))%pool.length];
  audio.tone(320+step*35,.045,.05,'triangle');
  updateFighterCards(preview);
 },62);
}
for(const [val,id] of modeRadios){const el=$(id);if(el)el.addEventListener('change',()=>{if(el.checked){pendingMode=val;try{localStorage.setItem('cosmic-pool-game-mode',pendingMode);}catch{}if(val==='vs')runCPURoulette(pendingPlayer);else{stopCPURoulette();updateFighterCards();}}});}
for(const [val,id] of difficultyRadios){const el=$(id);if(el)el.addEventListener('change',()=>{if(el.checked){pendingDifficulty=val;try{localStorage.setItem('cosmic-pool-ai-difficulty',pendingDifficulty);}catch{}updateFighterCards();}});}
const planetButtonLabel=spec=>pendingMode==='solo'?'PLAY AS '+spec.name.toUpperCase()+' · ×'+planetScoreMultiplier(spec.id)+'  ↗':'VS AI ('+pendingDifficulty.toUpperCase()+') · '+spec.name.toUpperCase()+' VS '+((SPECS.find(b=>b.id===pendingAI)?.name)||'CPU').toUpperCase()+'  ↗';
function renderPlanetOptions(){
 const group=$('planetOptions');group.replaceChildren();renderer.surfaces.update(SPECS.map(b=>({...b,sunk:false,rotation:[0,0,0,1]})));
 for(const spec of planetPickerOrder.map(id=>SPECS.find(b=>b.id===id))){const button=document.createElement('button');button.type='button';button.className='planet-option';button.dataset.planet=spec.id;button.setAttribute('aria-label','Choose '+spec.name);button.setAttribute('aria-pressed',String(spec.id===pendingPlayer));const thumb=document.createElement('canvas');thumb.width=96;thumb.height=96;thumb.setAttribute('aria-hidden','true');const ctx=thumb.getContext('2d'),body={...spec,x:48,y:48,r:Math.min(32,spec.r*.75)};renderer.rings(ctx,body);renderer.surfaces.draw(ctx,body);renderer.rings(ctx,body,true);const name=document.createElement('span');name.textContent=spec.name;const kind=document.createElement('small');kind.textContent=planetMyths[spec.id][0];kind.title=planetMyths[spec.id][1];const bonus=document.createElement('b');bonus.className='planet-multiplier';bonus.textContent='×'+planetScoreMultiplier(spec.id);bonus.title='Planet score bonus';button.append(thumb,name,kind,bonus);button.onclick=()=>{pendingPlayer=spec.id;if(pendingMode==='vs')runCPURoulette(pendingPlayer);else updateFighterCards();};group.append(button);}
 updateFighterCards();
}
function launchMatch(){
 stopVSScreen();stopCPURoulette();$('planetDialog').close();
 const {mode,difficulty}=modeSpec(pendingMode,pendingDifficulty);
 game.setMode(mode,difficulty);
 if(mode==='vs'){if(pendingAI===pendingPlayer)pendingAI=defaultAIPlanet(pendingPlayer);game.selectMatchPlanets(pendingPlayer,pendingAI);}
 else game.selectPlanet(pendingPlayer);
 game.randomizeStart();game.startRun();resetAITurn();readRecord();worldChips();resetAim();updateUI();
 try{localStorage.setItem('planet-wars-world',pendingPlayer);localStorage.setItem('cosmic-pool-game-mode',pendingMode);localStorage.setItem('cosmic-pool-ai-difficulty',pendingDifficulty);if(mode==='vs')localStorage.setItem('cosmic-pool-cpu-world',pendingAI);}catch{}
 audio.unlock();if(!guideProgress.hasSeen(controlMode?.guideMode(inputMode())||inputMode()))openTutorial();else focusPlayfield();
}
function showVSScreen(){
 finishCPURoulette();
 if(pendingAI===pendingPlayer)pendingAI=defaultAIPlanet(pendingPlayer);
 const pSpec=SPECS.find(b=>b.id===pendingPlayer),cSpec=SPECS.find(b=>b.id===pendingAI);
 drawFighterPortrait($('vsPortrait1P'),pSpec.id);drawFighterPortrait($('vsPortraitCPU'),cSpec.id);
 text('vsTitle',`VS AI DUEL · ${pendingDifficulty.toUpperCase()}`);
 text('vsName1P',pSpec.name.toUpperCase());text('vsMyth1P',planetMyths[pSpec.id][0]);text('vsSpecs1P',`×${planetScoreMultiplier(pSpec.id)} · MASS ${pSpec.mass.toFixed(1)}`);
 text('vsNameCPU',cSpec.name.toUpperCase());text('vsMythCPU',planetMyths[cSpec.id][0]);text('vsSpecsCPU',`×${planetScoreMultiplier(cSpec.id)} · MASS ${cSpec.mass.toFixed(1)}`);
 $('planetDialog').scrollTop=0;$('vsScreen').hidden=false;
 audio.unlock();audio.tone(220,.14,.12,'triangle',0,330);audio.tone(440,.22,.11,'sine',.08,523);
 if(vsLaunchTimer)clearTimeout(vsLaunchTimer);
 vsLaunchTimer=setTimeout(launchMatch,renderer.reduced?300:1050);
}
function startRematch(){
 clearRoundTransition();$('resultOverlay').hidden=true;
 game.setMode('vs',game.difficulty);game.selectMatchPlanets(game.playerId,game.aiId);
 game.randomizeStart();resetAITurn();worldChips();resetAim();updateUI();
 text('roundOverlayKicker',`BEST OF 3 · ${game.difficulty.toUpperCase()}`);
 text('roundOverlayTitle','ROUND 1');
 text('roundOverlaySub',`${game.player.name.toUpperCase()} vs ${game.aiPlayer.name.toUpperCase()}`);
 $('roundOverlayFight').hidden=false;$('roundOverlay').hidden=false;
 audio.unlock();audio.tone(330,.12,.1,'triangle',0,494);audio.tone(660,.2,.11,'sine',.08,880);
 roundTransitionTimers.push(setTimeout(()=>{
  $('roundOverlay').hidden=true;$('roundOverlayFight').hidden=true;
  game.startRun();updateUI();focusPlayfield();
 },renderer.reduced?250:700));
}
const introPlayer=createIntroPlayer({overlay:$('introOverlay'),canvas:$('introCanvas'),kickerEl:$('introKicker'),captionEl:$('introCaption'),logoEl:$('introLogo'),skipBtn:$('skipIntroButton'),promptEl:$('introStartPrompt'),audio,reducedMotion:renderer.reduced});
let introBooted=false;
function openPicker(){cancelDrag();clearRoundTransition();stopVSScreen();stopCPURoulette();if(['ready','rolling','ending'].includes(game.state))game.pause();if(!introBooted){introBooted=true;updateUI();introPlayer.start({forceFull:true,onFinish:()=>openPicker()});return;}pendingPlayer=game.playerId;if(game.isVS&&game.aiId!==pendingPlayer)pendingAI=game.aiId;else if(pendingAI===pendingPlayer)pendingAI=defaultAIPlanet(pendingPlayer);pendingMode=currentModeValue();if(game.isVS)pendingDifficulty=game.difficulty;syncModeRadios();renderPlanetOptions();$('planetDialog').showModal();$('planetOptions').querySelector('[aria-pressed="true"]').focus({preventScroll:true});}
$('planetDialog').addEventListener('cancel',e=>e.preventDefault());
$('replayIntroButton').onclick=()=>{audio.unlock();stopVSScreen();stopCPURoulette();$('planetDialog').close();updateUI();introPlayer.start({forceFull:true,onFinish:()=>openPicker()});};
$('startPlanet').onclick=()=>{if(pendingMode==='solo')launchMatch();else showVSScreen();};
$('vsFightButton').onclick=launchMatch;
$('rematchButton').onclick=startRematch;

document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelDrag();if(['ready','rolling','ending'].includes(game.state))game.pause();}});window.addEventListener('blur',()=>{cancelDrag();if(['ready','rolling','ending'].includes(game.state))game.pause();});
function frame(now){const dt=Math.max(0,Math.min((now-lastTime)/1000||0,.05));lastTime=now;if(introPlayer.active){introPlayer.tick(dt);requestAnimationFrame(frame);return;}if(game.state!=='paused')visualTime+=dt;game.tick(dt);stepAITurn(dt);if(game.state==='ready'&&$('roundOverlay').hidden&&!game.isAITurn&&aim.hoverPoint){if(aim.dragging)updatePull(aim.hoverPoint);else aim.angle=aimAt(game.player,aim.hoverPoint,aim.angle);}renderer.draw(game,aim,visualTime,dt);if(pendingLoss&&renderer.deathFinished){pendingLoss=false;if(game.isVS&&!game.matchOver)startRoundTransition();else showResult(false);}updateUI();if(now>toastUntil)$('toast').classList.remove('show');requestAnimationFrame(frame);}
controlMode=installControlModes({canvas,game,aim,position,shoot,cancelDrag,syncPower,hitRadius:()=>Math.max(game.player.r+10,28/renderer.cssScale)});
syncField();readRecord();worldChips();resetAim();updateUI();openPicker();requestAnimationFrame(frame);
