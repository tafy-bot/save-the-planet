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
import {installArcade} from './arcade.mjs';
import {createIntroPlayer} from './intro.mjs';
import {LANG_STORAGE_KEY,difficultyButtonLabel,difficultyLabel,getIntroCopy,getRules,loadLang,planetName,saveLang,stellarStageName,t} from './i18n.mjs';
import {createChessClock,formatChessClock} from './chess-clock.mjs';
let controlMode=null,currentLang=loadLang(()=>localStorage);
const $=id=>document.getElementById(id),canvas=$('table'),renderer=new PoolRenderer(canvas);
let preferences={sound:true,music:true,labels:matchMedia('(min-width:701px)').matches},record={score:0,time:null},lastTime=0,visualTime=0,toastUntil=0,helpPaused=false,recordMessage='',pendingPlayer='pluto',pendingAI=defaultAIPlanet('pluto'),pendingMode='solo',pendingDifficulty='normal',pendingLoss=false;
let tutorialPaused=false,guideAfterHelp=false,tutorialMode='mouse';
const guideProgress=createGuideProgress(()=>localStorage),inputMode=()=>matchMedia('(pointer:coarse)').matches?'touch':'mouse';
try{const p=JSON.parse(localStorage.getItem('plutos-revenge-preferences'));if(p){preferences.sound=p.sound!==false;preferences.music=p.music!==false;preferences.labels=p.labels!==false;}const saved=localStorage.getItem('planet-wars-world');if(SPECS.some(b=>b.id===saved))pendingPlayer=saved;const savedDiff=localStorage.getItem('cosmic-pool-ai-difficulty');if(['easy','normal','hard'].includes(savedDiff))pendingDifficulty=savedDiff;const savedMode=localStorage.getItem('cosmic-pool-game-mode');if(['solo','vs'].includes(savedMode))pendingMode=savedMode;else if(['easy','normal','hard'].includes(savedMode)){pendingMode='vs';pendingDifficulty=savedMode;}const savedAI=localStorage.getItem('cosmic-pool-cpu-world');if(SPECS.some(b=>b.id===savedAI)&&savedAI!==pendingPlayer)pendingAI=savedAI;else pendingAI=defaultAIPlanet(pendingPlayer);}catch{}
const modeSpec=(mode,diff)=>({mode:mode==='vs'?'vs':'solo',difficulty:['easy','normal','hard'].includes(diff)?diff:'normal'});
const audio=new PoolAudio(preferences.sound,preferences.music),game=new PoolGame(onEvent,pendingPlayer,{...modeSpec(pendingMode,pendingDifficulty),aiId:pendingAI}),chessClock=createChessClock(pendingDifficulty);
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
const number=n=>Math.round(n).toLocaleString(currentLang==='tr'?'tr-TR':'en-US'),clock=seconds=>{seconds=Math.max(0,Math.floor(seconds));return `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;};
const text=(id,value)=>{if($(id).textContent!==String(value))$(id).textContent=value;};
const htmlCache=new Map();
function html(id,value){if(htmlCache.get(id)!==value){$(id).innerHTML=value;htmlCache.set(id,value);}}
const pName=id=>planetName(id,currentLang);
const sName=name=>stellarStageName(name,currentLang);
function syncRendererLabels(){
 renderer.labels={
  planetName:pName,
  stellarStageName:sName,
  you:t('youTag',currentLang),
  cpu:t('cpuTag',currentLang),
  finaleQuote:t('finaleQuote',currentLang),
  victory1P:t('victory1P',currentLang),
  victoryCPU:t('victoryCPU',currentLang),
  missionComplete:t('missionComplete',currentLang)
 };
}
syncRendererLabels();
function desiredMusicState(){
 if(introPlayer.active)return 'intro';
 if($('planetDialog').open)return 'menu';
 return game.state;
}
function isChessClockRunning(){
 return game.isVS&&game.state==='ready'&&game.started&&!pendingLoss&&!introPlayer.active&&!$('planetDialog').open&&!$('helpDialog').open&&!$('tutorialDialog').open&&$('roundOverlay').hidden&&$('resultOverlay').hidden&&!document.hidden;
}
function desiredMusicDuck(){
 if(!isChessClockRunning())return 1;
 const rem=chessClock.snapshot().remaining[game.turn]??0;
 if(rem>10)return 1;
 if(rem>5)return 1-((10-rem)/5)*.45;
 return .55-((5-Math.max(0,rem))/5)*.23;
}
function stepChessClock(dt){
 const tick=chessClock.tick(dt,{active:isChessClockRunning(),side:game.turn});
 audio.setMusicDuck(desiredMusicDuck());
 if(tick.tickPulse)audio.clockTick(tick.tickPulse);
 if(tick.expired){
  cancelDrag();resetAITurn();
  audio.timeout();
  notify(t('timesUp',currentLang),2600);
  const winner=tick.expired==='human'?'ai':'human';
  const doomed=tick.expired==='human'?game.humanPlayer:game.aiPlayer;
  game.winner=winner;
  game.lose(tick.expired==='human'?'timeout-human':'timeout-ai',doomed);
 }
}
function storePreferences(){try{localStorage.setItem('plutos-revenge-preferences',JSON.stringify(preferences));}catch{}}
function notify(message,duration=2700){text('toast',message);$('toast').classList.add('show');toastUntil=performance.now()+duration;}
let roundTransitionTimers=[];
function clearRoundTransition(){for(const id of roundTransitionTimers)clearTimeout(id);roundTransitionTimers=[];$('roundOverlay').hidden=true;$('roundOverlayFight').hidden=true;}
function roundReasonLabel(reason){
 return reason==='knockout-ai'?t('reasonKnockoutAI',currentLang):reason==='knockout-human'?t('reasonKnockoutHuman',currentLang):reason==='player'?t('reasonPlayer',currentLang):reason==='ai-player'?t('reasonAIPlayer',currentLang):reason==='misses'?t('reasonMisses',currentLang):reason==='ai-misses'?t('reasonAIMisses',currentLang):reason==='timeout-human'?t('reasonTimeoutHuman',currentLang):reason==='timeout-ai'?t('reasonTimeoutAI',currentLang):t('reasonFinal',currentLang);
}
function startRoundTransition(){
 clearRoundTransition();
 cancelDrag();resetAITurn();$('toast').classList.remove('show');
 const wonRound=game.roundWinner==='human';
 text('roundOverlayKicker',t('roundCompleteKicker',currentLang,{round:game.round,h:game.roundWins.human,a:game.roundWins.ai}));
 text('roundOverlayTitle',t(wonRound?'roundWonTitle':'roundCPUTitle',currentLang,{round:game.round}));
 text('roundOverlaySub',roundReasonLabel(game.reason));
 $('roundOverlayFight').hidden=true;$('roundOverlay').hidden=false;
 audio.unlock();audio.tone(wonRound?523:240,.22,.11,'triangle',0,wonRound?660:180);
 roundTransitionTimers.push(setTimeout(()=>{
  if(!game.nextRound({randomize:true}))return;
  chessClock.reset(game.difficulty);
  resetAITurn();worldChips();resetAim();updateUI();
  text('roundOverlayKicker',t('roundNextKicker',currentLang,{h:game.roundWins.human,a:game.roundWins.ai,opener:t(game.turn==='human'?'openerHuman':'openerCPU',currentLang)}));
  text('roundOverlayTitle',game.round===game.maxRounds?t('roundFinalTitle',currentLang,{max:game.maxRounds}):t('roundNumberTitle',currentLang,{round:game.round}));
  text('roundOverlaySub',`${pName(game.playerId).toUpperCase()} vs ${pName(game.aiId).toUpperCase()}`);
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
 if(type==='start'){pendingLoss=false;clearRoundTransition();resetAITurn();if(game.isVS)chessClock.reset(game.difficulty);renderer.effects=[];renderer.solarPulse=0;recordMessage='';$('resultOverlay').hidden=true;notify(game.isVS?t('startToastVS',currentLang,{p1:pName(game.playerId).toUpperCase(),p2:pName(game.aiId).toUpperCase(),opener:t(game.roundStarter==='human'?'starterYou':'starterCPU',currentLang)}):t('startToastSolo',currentLang,{planet:pName(game.playerId).toUpperCase()}),3400);}
 if(type==='round-start'){pendingLoss=false;if(game.isVS)chessClock.reset(game.difficulty);renderer.effects=[];renderer.solarPulse=0;$('resultOverlay').hidden=true;notify(t('roundStartToast',currentLang,{label:data.finalRound?t('finalRoundLabel',currentLang):t('roundToastLabel',currentLang,{round:data.round}),opener:t(data.starter==='human'?'openerHuman':'openerCPU',currentLang)}),2600);}
 if(type==='sink'){const actor=game.isVS?(data.shooter==='ai'?'CPU · ':'1P · '):'';notify(t('sinkToast',currentLang,{actor,planet:pName(data.id).toUpperCase(),base:number(data.shotBaseScore),combo:data.combo,multi:data.multiSink?' ×2':'',mult:data.planetMultiplier,total:number(data.shotScore)}),2400);}
 if(type==='miss'){const actor=game.isVS?(data.shooter==='ai'?'CPU · ':'1P · '):'';notify(t('missToast',currentLang,{actor,lives:data.lives}),2600);}
 if(type==='player-ready')notify(game.isVS?t('playerReadyVS',currentLang,{points:number(Math.round(FINAL_PLUNGE_POINTS*game.activeMultiplier))}):t('playerReadySolo',currentLang,{planet:pName(game.playerId).toUpperCase()}),5600);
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
   recordMessage=newBest?'best':fastest?'fast':'settled';showResult(true);
  }
 }
 updateUI();
}
function showResult(won){
 if(game.isVS){
  clearRoundTransition();
  const humanWon=game.matchWinner?game.matchWinner==='human':game.winner==='human';
  $('resultOverlay').hidden=false;$('resultOverlay').classList.toggle('lost',!humanWon);$('resultOverlay').classList.add('vs-mode');
  text('resultKicker',t('vsResultKicker',currentLang,{h:game.roundWins.human,a:game.roundWins.ai}));
  text('resultTitle',t(humanWon?'vsWinTitle':'vsLoseTitle',currentLang));
  const lastRound=game.roundHistory.at(-1);
  text('resultReason',lastRound?t('vsDecidedReason',currentLang,{round:lastRound.round,reason:roundReasonLabel(lastRound.reason)}):t('vsFinishedReason',currentLang,{h:game.roundWins.human,a:game.roundWins.ai}));
  text('resultTotal',`${game.roundWins.human} – ${game.roundWins.ai}`);
  $('resultCellBase').firstChild.nodeValue=t('cellRoundResults',currentLang);text('resultBase',game.roundHistory.map(r=>`R${r.round} ${r.winner==='human'?'1P':'CPU'}`).join(' · ')||'—');
  $('resultCellBonus').firstChild.nodeValue=t('cellTotalScore',currentLang);text('resultBonus',`${number(game.totalScores.human)} – ${number(game.totalScores.ai)}`);
  $('resultCellTime').firstChild.nodeValue=t('cellSolarKO',currentLang);text('resultTime',`1P ${game.solarKnockouts.human} · CPU ${game.solarKnockouts.ai}`);
  $('resultCellShots').firstChild.nodeValue=t('cellDifficulty',currentLang);text('resultShots',`${difficultyLabel(game.difficulty,currentLang)} (${pName(game.playerId).toUpperCase()} / ${pName(game.aiId).toUpperCase()})`);
  text('recordNote',humanWon?t('vsWinNote',currentLang,{p1:pName(game.playerId).toUpperCase(),m1:game.humanMultiplier,p2:pName(game.aiId).toUpperCase(),m2:game.aiMultiplier}):t('vsLoseNote',currentLang,{p2:pName(game.aiId).toUpperCase()}));
  $('rematchButton').hidden=false;text('rematchButton',t('rematch',currentLang));
  $('againButton').classList.add('secondary-action');text('againButton',t('mainMenuArrow',currentLang));
  $('rematchButton').focus({preventScroll:true});
  return;
 }
 $('rematchButton').hidden=true;$('againButton').classList.remove('secondary-action');
 $('resultOverlay').hidden=false;$('resultOverlay').classList.toggle('lost',!won);$('resultOverlay').classList.remove('vs-mode');const outOfLives=!won&&game.reason==='misses';
 const pLabel=pName(game.playerId);
 text('resultKicker',won?t('soloWinKicker',currentLang,{planet:pLabel.toUpperCase()}):outOfLives?t('soloOutOfLives',currentLang):t('soloEarlyKicker',currentLang));
 text('resultTitle',won?t('soloWinTitle',currentLang):outOfLives?t('soloDeadTitle',currentLang):t('soloEarlyTitle',currentLang,{planet:pLabel}));
 text('resultReason',won?t('soloWinReason',currentLang):outOfLives?t('soloDeadReason',currentLang):t('soloEarlyReason',currentLang,{planet:pLabel}));
 text('resultTotal',number(won?game.total:game.score));
 $('resultCellBase').firstChild.nodeValue=t('cellPlanetScore',currentLang);text('resultBase',number(game.score));
 $('resultCellBonus').firstChild.nodeValue=t('cellTimeBonus',currentLang);text('resultBonus',won?'+'+number(game.bonus):t('noBonus',currentLang));
 $('resultCellTime').firstChild.nodeValue=t('cellRunTime',currentLang);text('resultTime',clock(game.finishTime??game.elapsed));
 $('resultCellShots').firstChild.nodeValue=t('cellShots',currentLang);text('resultShots',game.shots);
 const recText=recordMessage==='best'?t('newPersonalBest',currentLang):recordMessage==='fast'?t('fastestUniverse',currentLang):t('anotherUniverse',currentLang);
 text('recordNote',won?recText:t('unlimitedRematches',currentLang));text('againButton',t(won?'oneMoreUniverse':'takeAnotherShot',currentLang));$('againButton').focus({preventScroll:true});
}
function cancelDrag(){controlMode?.cancel();if(!aim.dragging)return;aim.dragging=false;aim.pointer=null;aim.start=null;canvas.style.cursor='default';}
function recordKey(){return 'planet-wars-record-'+game.playerId;}
function readRecord(){record={score:0,time:null};try{const r=JSON.parse(localStorage.getItem(recordKey()));if(r&&Number.isFinite(r.score)&&r.score>=0)record={score:r.score,time:Number.isFinite(r.time)&&r.time>=0?r.time:null};}catch{}}
function resetAim(){const target=game.balls.find(b=>!b.sunk&&b.id!==game.playerId&&(!game.isVS||b.id!==game.aiId))||game.sun;aim.angle=Math.atan2(target.y-game.player.y,target.x-game.player.x);aim.power=.48;aim.hoverPoint=null;syncPower();}
function syncPower(){const pct=Math.round(aim.power*100);$('power').value=Math.max(5,pct);text('powerValue',pct+'%');}
function shoot(){if($('planetDialog').open||$('tutorialDialog').open||!$('roundOverlay').hidden||game.isAITurn)return;audio.unlock();if(game.shoot(aim.angle,aim.power)){canvas.focus({preventScroll:true});updateUI();}}
function updateUI(){
 const ending=['ending','won'].includes(game.state)||game.state==='paused'&&game.previousState==='ending',ready=game.state==='ready',done=['lost','won'].includes(game.state),aiTurn=game.isAITurn,humanReady=ready&&!aiTurn&&$('roundOverlay').hidden;
 const pLabel=pName(game.playerId),aiLabel=pName(game.aiId);
 $('roundStatus').hidden=!game.isVS;
 $('chessClocks').hidden=!game.isVS;
 if(game.isVS){
  const clk=chessClock.snapshot();
  const clockActive=isChessClockRunning();
  text('clockHumanLabel',`1P · ${pLabel.toUpperCase()}`);
  text('clockAILabel',`CPU · ${aiLabel.toUpperCase()}`);
  text('clockHumanTime',formatChessClock(clk.remaining.human));
  text('clockAITime',formatChessClock(clk.remaining.ai));
  $('clockHuman').classList.toggle('active',clockActive&&game.turn==='human');
  $('clockAI').classList.toggle('active',clockActive&&game.turn==='ai');
  $('clockHuman').classList.toggle('low',clk.low.human);
  $('clockAI').classList.toggle('low',clk.low.ai);
  $('clockHuman').classList.toggle('low-pulse',clockActive&&game.turn==='human'&&clk.remaining.human>5&&clk.remaining.human<=10);
  $('clockAI').classList.toggle('low-pulse',clockActive&&game.turn==='ai'&&clk.remaining.ai>5&&clk.remaining.ai<=10);
  $('clockHuman').classList.toggle('critical',clockActive&&game.turn==='human'&&clk.remaining.human>0&&clk.remaining.human<=5);
  $('clockAI').classList.toggle('critical',clockActive&&game.turn==='ai'&&clk.remaining.ai>0&&clk.remaining.ai<=5);
  text('roundLabel',t('roundLabelHUD',currentLang,{round:game.round,max:game.maxRounds}));
  text('seriesScore',t('seriesScoreHUD',currentLang,{h:game.roundWins.human,a:game.roundWins.ai}));
  text('roundOpener',t('roundOpenerHUD',currentLang,{opener:t(game.roundStarter==='human'?'starterYou':'starterCPU',currentLang)}));
  [...$('pipsHuman').children].forEach((pip,i)=>pip.classList.toggle('won',i<game.roundWins.human));
  [...$('pipsAI').children].forEach((pip,i)=>pip.classList.toggle('won',i<game.roundWins.ai));
  const h=game.contenders.human,a=game.contenders.ai;
  text('scoreLabel',`1P · ${pLabel.toUpperCase()}`);text('score',number(h.score));
  text('timerLabel',`CPU · ${aiLabel.toUpperCase()}`);text('timer',number(a.score));
  text('bonusLabel',t('turnLabel',currentLang));
  text('bonus',done?t(game.winner==='human'?'turnHumanRound':'turnCPURound',currentLang):ending?t(game.plunger==='human'?'turnHumanPlunge':'turnCPUPlunge',currentLang):aiTurn?'CPU':t('starterYou',currentLang));
  text('lives',`1P ${h.lives} · CPU ${a.lives}`);text('combo',`${h.combo?'×'+h.combo:'—'} · CPU ${a.combo?'×'+a.combo:'—'}`);
  document.querySelector('.lives-status').classList.toggle('critical',(aiTurn?a.lives:h.lives)<=1);
  document.querySelector('.combo-status').classList.toggle('active',(aiTurn?a.combo:h.combo)>=2);
 }else{
  text('scoreLabel',t('score',currentLang));text('score',String(ending?game.total:game.score).padStart(5,'0'));
  text('timerLabel',t('runTime',currentLang));text('timer',clock(game.finishTime??game.elapsed));
  html('bonusLabel',t('timeBonusHtml',currentLang));text('bonus','+'+number(ending?game.bonus:timeBonus(game.elapsed)));
  text('lives',game.lives);text('combo',game.combo?'×'+game.combo:'—');
  document.querySelector('.lives-status').classList.toggle('critical',game.lives<=1);
  document.querySelector('.combo-status').classList.toggle('active',game.combo>=2);
 }
 text('shotCount',t('shotCount',currentLang,{n:String(game.shots).padStart(2,'0')}));
 const phase=game.state==='paused'?game.previousState:game.state;
 const extraTurn=game.isVS&&ready&&game.shots>0&&game.lastShooter===game.turn;
 if(game.isVS){
  text('shotReward',ending?t('vsRewardEnding',currentLang,{bonus:number(game.plungeBonus),actor:game.plunger==='human'?'1P':'CPU'}):done?t('vsRewardDone',currentLang):aiTurn?t(extraTurn?'vsRewardAIBonus':'vsRewardAIPlan',currentLang,{planet:aiLabel.toUpperCase()}):game.finalReady?t('vsRewardShowdown',currentLang,{planet:aiLabel.toUpperCase()}):extraTurn?t('vsRewardHumanBonus',currentLang,{score:number(game.shotScore)}):game.shotSinks>0?t('vsRewardLastShot',currentLang,{actor:game.lastShooter==='ai'?'CPU':'1P',score:number(game.shotScore)}):phase==='ready'&&game.shots>0&&game.lastShooter==='ai'?t('vsRewardCPUMissed',currentLang):t('vsRewardDefault',currentLang));
 }else{
  text('shotReward',ending?t('soloRewardEnding',currentLang):done?t('soloRewardDone',currentLang):game.shotSinks>0?number(game.shotBaseScore)+' ×'+game.shotCombo+(game.shotSinks>=2?' ×2':'')+' ×'+game.planetMultiplier+' = +'+number(game.shotScore):phase==='ready'&&game.shots>0?t('soloRewardEmpty',currentLang):game.combo?t('soloRewardNextCombo',currentLang,{next:game.combo+1}):t('shotRewardDefault',currentLang));
 }
 const charge=game.solarCharge,stage=sName(stellarStage(game.finalReady?8:Math.round(charge*8)).name);
 text('solarStatusTitle',t('sunTitle',currentLang,{stage}));text('solarStatusText',game.finalReady?(game.isVS?t('sunReadyVS',currentLang):t('sunReadySolo',currentLang,{planet:pLabel})):t('worldsAbsorbed',currentLang,{absorbed:game.absorbed,total:game.targetCount}));$('solarStatus').classList.toggle('critical',charge>=.75);$('solarStatus').classList.toggle('warm',charge>0);
 $('helpButton').disabled=pendingLoss;$('aimingGuideButton').disabled=pendingLoss;$('restartButton').disabled=pendingLoss;$('shootButton').disabled=!humanReady;$('power').disabled=!humanReady;$('pauseButton').disabled=done||!$('roundOverlay').hidden;$('playMenu').disabled=$('pauseButton').disabled;$('pauseButton').setAttribute('aria-label',t(game.state==='paused'?'resumeAria':'pauseAria',currentLang));text('pauseButton',game.state==='paused'?'▷':'Ⅱ');$('pauseOverlay').hidden=game.state!=='paused'||$('planetDialog').open||$('tutorialDialog').open||introPlayer.active;$('skipEnding').hidden=game.state!=='ending';
 const label=game.state==='rolling'?t(game.isVS&&game.lastShooter==='ai'?'tableStateCPURoll':'tableStateRoll',currentLang):game.state==='paused'?t('tableStatePaused',currentLang):ending?t('tableStateEnding',currentLang):game.state==='lost'?t(game.isVS?'tableStateLostVS':'tableStateLostSolo',currentLang):aiTurn?t(extraTurn?'tableStateAIBonus':'tableStateAIThink',currentLang)+aiLabel.toUpperCase():game.finalReady?(game.isVS?t('tableStateFinalVS',currentLang):t('tableStateFinalSolo',currentLang,{planet:pLabel.toUpperCase()})):(game.isVS?t(extraTurn?'tableStateHumanBonus':'tableStateHumanTurn',currentLang):t('orbitsInMotion',currentLang));html('tableState',`<i></i> ${label}`);
 const isTimeoutLoss=game.reason==='timeout-human'||game.reason==='timeout-ai';
 text('controlTitle',pendingLoss?(isTimeoutLoss?t('controlTitleTimeout',currentLang):t(renderer.deathAnimation.age<.48?'controlTitleCrit':'controlTitleShattered',currentLang)):aiTurn&&ready?t('controlTitleAIAim',currentLang,{planet:aiLabel.toUpperCase()}):ready?t(controlMode?.isPush()?'controlTitlePush':'controlTitlePull',currentLang):game.state==='rolling'?t('controlTitleRolling',currentLang):ending?t('controlTitleEnding',currentLang):game.state==='paused'?t('controlTitlePaused',currentLang):t('controlTitleDone',currentLang));
 text('controlSubtitle',pendingLoss?t(isTimeoutLoss?'controlSubTimeout':'controlSubLoss',currentLang):aiTurn&&ready?t('controlSubAIAim',currentLang):ready?(game.finalReady?(game.isVS?t('controlSubFinalVS',currentLang,{p1:pLabel,p2:aiLabel}):t('controlSubFinalSolo',currentLang,{planet:pLabel})):t(controlMode?.isPush()?'controlSubPush':'controlSubPull',currentLang,{planet:pLabel})):game.state==='rolling'?t('controlSubRolling',currentLang):game.state==='paused'?t('controlSubPaused',currentLang):ending?t('controlSubEnding',currentLang):t('controlSubDone',currentLang));
 text('clearedCount',t('clearedCount',currentLang,{absorbed:game.absorbed,total:game.targetCount}));
 for(const b of game.balls){const chip=$('world-'+b.id);if(!chip)continue;chip.classList.toggle('sunk',b.sunk);const nameSpan=chip.querySelector('span');if(nameSpan)nameSpan.textContent=pName(b.id);const owner=b.sunk&&game.isVS?game.sunkBy?.[b.id]:null,badge=chip.querySelector('.chip-owner');if(owner){chip.dataset.owner=owner;if(badge){badge.hidden=false;badge.textContent=owner==='human'?'1P':'CPU';}}else{chip.removeAttribute('data-owner');if(badge)badge.hidden=true;}const st=b.sunk?(owner==='ai'?t('chipAbsorbedByCPU',currentLang):owner==='human'?t('chipAbsorbedBy1P',currentLang):t('chipAbsorbed',currentLang)):t('chipOnTable',currentLang);chip.setAttribute('aria-label',t('chipAria',currentLang,{planet:pName(b.id),points:b.points,status:st}));}
 text('playerIdentity',game.isVS?t('playerIdentityVS',currentLang,{p1:pLabel.toUpperCase(),m1:game.humanMultiplier,p2:aiLabel.toUpperCase(),m2:game.aiMultiplier}):t('playerIdentitySolo',currentLang,{planet:pLabel.toUpperCase(),mult:game.planetMultiplier}));
 text('helpIdentity',$('planetDialog').open?t('helpIdentityMenu',currentLang):game.isVS?t('helpIdentityVS',currentLang,{diff:difficultyLabel(game.difficulty,currentLang),p1:pLabel,m1:game.humanMultiplier,p2:aiLabel,m2:game.aiMultiplier}):t('helpIdentitySolo',currentLang,{planet:pLabel,mult:game.planetMultiplier}));
 audio.syncMusic(desiredMusicState());audio.setMusicDuck(desiredMusicDuck());$('musicButton').setAttribute('aria-label',t(audio.musicEnabled?'musicMuteAria':'musicEnableAria',currentLang));$('musicButton').setAttribute('aria-pressed',String(audio.musicEnabled));$('musicButton').title=t(audio.musicEnabled?'musicOn':'musicOff',currentLang);$('soundButton').setAttribute('aria-label',t(audio.enabled?'soundMuteAria':'soundEnableAria',currentLang));$('soundButton').setAttribute('aria-pressed',String(audio.enabled));$('soundButton').title=t(audio.enabled?'soundOn':'soundOff',currentLang);html('soundButton','<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/>'+(audio.enabled?'<path d="M15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14"/>':'<path d="m16 9 5 6m0-6-5 6"/>')+'</svg>');$('labelsButton').setAttribute('aria-pressed',String(aim.labels));
 html('best',game.isVS?t('duelBestHtml',currentLang,{diff:difficultyLabel(game.difficulty,currentLang),hMult:game.humanMultiplier,aMult:game.aiMultiplier,plunge:number(Math.round(FINAL_PLUNGE_POINTS*game.humanMultiplier))}):t('personalBestHtml',currentLang,{score:record.score?number(record.score):'—',time:record.time!==null?` <span> / ${clock(record.time)}</span>`:''}));
}
function worldChips(){const list=game.balls.filter(b=>b.id!==game.playerId&&(!game.isVS||b.id!==game.aiId));$('worlds').replaceChildren(...list.map(b=>{const item=document.createElement('div');item.className='world-chip';item.id='world-'+b.id;item.style.setProperty('--planet',b.color);item.innerHTML=`<i></i><span>${pName(b.id)}</span><b>${number(b.points)}</b><em class="chip-owner" hidden></em>`;return item;}));}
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
$('helpButton').onclick=()=>{cancelDrag();helpPaused=['ready','rolling','ending'].includes(game.state);if(helpPaused)game.pause();$('helpDialog').showModal();};$('closeHelp').onclick=()=> $('helpDialog').close();$('gotIt').onclick=()=> $('helpDialog').close();$('helpDialog').addEventListener('close',()=>{if(helpPaused&&game.state==='paused')game.pause();helpPaused=false;if(guideAfterHelp){guideAfterHelp=false;openTutorial();}else if(!$('planetDialog').open)canvas.focus({preventScroll:true});});
$('replayGuide').onclick=()=>{guideAfterHelp=true;$('helpDialog').close();};
function focusPlayfield(){if($('planetDialog').open)return;canvas.focus({preventScroll:true});if(matchMedia(PORTRAIT_QUERY).matches)document.querySelector('.game-layout').scrollIntoView({block:'start',behavior:'instant'});}
function keepMobileFrameVisible(){requestAnimationFrame(()=>{if(!matchMedia(PORTRAIT_QUERY).matches||document.querySelector('dialog[open]'))return;const panel=document.querySelector('.game-layout');if(Math.abs(panel.getBoundingClientRect().top)<100)panel.scrollIntoView({block:'start',behavior:'instant'});});}
window.addEventListener('resize',keepMobileFrameVisible);
window.visualViewport?.addEventListener('resize',keepMobileFrameVisible);
function openTutorial(){controlMode?.prepareGuide();cancelDrag();tutorialMode=controlMode?.guideMode(inputMode())||inputMode();tutorialPaused=['ready','rolling','ending'].includes(game.state);if(tutorialPaused)game.pause();$('tutorialDialog').showModal();updateUI();$('tryShot').focus({preventScroll:true});}
$('aimingGuideButton').onclick=openTutorial;
$('tryShot').onclick=()=>$('tutorialDialog').close();
$('tutorialDialog').addEventListener('close',()=>{guideProgress.markSeen(tutorialMode);if(tutorialPaused&&game.state==='paused')game.pause();tutorialPaused=false;updateUI();focusPlayfield();});
$('fullButton').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await $('tableWrap').requestFullscreen();}catch{notify(t('fullscreenUnavailable',currentLang));}};
window.addEventListener('keydown',e=>{if($('helpDialog').open||$('planetDialog').open||$('tutorialDialog').open||!$('roundOverlay').hidden||introPlayer.active)return;if(e.target instanceof HTMLInputElement)return;if(e.code==='Escape'&&aim.dragging){e.preventDefault();aim.power=aim.previousPower;cancelDrag();syncPower();return;}if(['KeyP','Escape'].includes(e.code)&&!e.repeat){e.preventDefault();cancelDrag();game.pause();}if(e.code==='Space'&&!(e.target instanceof HTMLButtonElement)){e.preventDefault();if(!e.repeat&&!game.isAITurn)shoot();}if(game.state==='ready'&&!game.isAITurn&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code)){e.preventDefault();aim.hoverPoint=null;const step=e.shiftKey?.008:.04;if(e.code==='ArrowLeft')aim.angle-=step;if(e.code==='ArrowRight')aim.angle+=step;if(e.code==='ArrowUp')aim.power=Math.min(1,aim.power+.05);if(e.code==='ArrowDown')aim.power=Math.max(.05,aim.power-.05);syncPower();}});

function launchMatch(mode,level,player,opponent){
 pendingMode=mode;pendingDifficulty=level;pendingPlayer=player;
 pendingAI=opponent||defaultAIPlanet(player);
 audio.unlock();clearRoundTransition();cancelDrag();resetAITurn();
 game.setMode(mode,level);
 chessClock.reset(level);
 if(mode==='vs')game.selectMatchPlanets(player,pendingAI);
 else game.selectPlanet(player);
 try{
  localStorage.setItem('planet-wars-world',player);
  localStorage.setItem('cosmic-pool-game-mode',mode);
  localStorage.setItem('cosmic-pool-ai-difficulty',level);
  if(opponent)localStorage.setItem('cosmic-pool-cpu-world',opponent);
 }catch{}
 game.randomizeStart();readRecord();worldChips();resetAim();
 if(game.isVS)announceDuel();
 else {game.startRun();updateUI();focusPlayfield();}
}
function announceDuel(){
 $('toast').classList.remove('show');
 text('roundOverlayKicker',t('duelKicker',currentLang,{diff:difficultyLabel(game.difficulty,currentLang)}));
 text('roundOverlayTitle',t(game.roundStarter==='human'?'duelYouFirst':'duelCPUFirst',currentLang));
 text('roundOverlaySub',t('duelSub',currentLang,{p1:pName(game.playerId),p2:pName(game.aiId)}));
 $('roundOverlayFight').hidden=true;$('roundOverlay').hidden=false;
 audio.tone(330,.12,.1,'triangle',0,494);audio.tone(660,.2,.11,'sine',.08,880);
 updateUI();focusPlayfield();
 roundTransitionTimers.push(setTimeout(()=>{
  $('roundOverlay').hidden=true;game.startRun();updateUI();focusPlayfield();
 },1200));
}
function restartMatch(){
 launchMatch(game.mode,game.difficulty,game.playerId,game.isVS?game.aiId:null);
}
const introPlayer=createIntroPlayer({overlay:$('introOverlay'),canvas:$('introCanvas'),kickerEl:$('introKicker'),captionEl:$('introCaption'),logoEl:$('introLogo'),skipBtn:$('skipIntroButton'),promptEl:$('introStartPrompt'),audio,reducedMotion:renderer.reduced,translateState:s=>getIntroCopy(s.phase,currentLang,s)});
let introBooted=false;
const arcade=installArcade({
 renderer,launch:launchMatch,
 help:()=>{$('helpButton').click();},
 replay:()=>{audio.syncMusic('intro');audio.unlock();introPlayer.start({forceFull:true,onFinish:openPicker});updateUI();},
 getLang:()=>currentLang,
 onLanguageChange:lang=>applyLanguage(lang),
 t,planetName,difficultyLabel
});
function applyLanguage(nextLang){
 currentLang=saveLang(nextLang,()=>localStorage);
 document.documentElement.lang=currentLang;
 document.title=t('pageTitle',currentLang);
 $('metaDescription').setAttribute('content',t('metaDescription',currentLang));
 syncRendererLabels();
 html('skipIntroButton',`${t('skipIntro',currentLang)} <span>↗</span>`);
 html('introStartPrompt',`${t('introPrompt',currentLang)} <span>✦</span>`);
 text('introLogoTag',t('introLogoTag',currentLang));
 text('introLogoSub',t('introSubTitle',currentLang));
 $('langSwitch').setAttribute('aria-label',t('langAria',currentLang));
 html('helpButton',`${t('topbarRules',currentLang)} <span>↗</span>`);
 text('topbarIntroEyebrow',t('topbarIntroEyebrow',currentLang));
 text('topbarSubtitle',t('topbarSubtitle',currentLang));
 html('restartButton',`${t('mainMenu',currentLang)} <span>↻</span>`);
 html('aimingGuideButton',`${t('howToPlay',currentLang)} <span>?</span>`);
 text('livesLabel',t('lives',currentLang));
 text('comboLabel',t('combo',currentLang));
 text('pauseKicker',t('pauseKicker',currentLang));
 text('pauseTitle',t('pauseTitle',currentLang));
 text('pauseText',t('pauseText',currentLang));
 html('resumeButton',`${t('resume',currentLang)} <span>↗</span>`);
 text('restartMatch',t('restart',currentLang));
 text('pauseMenu',t('mainMenu',currentLang));
 text('roundOverlayFight',t('roundFight',currentLang));
 text('skipEnding',`${t('skipFinale',currentLang)} ↗`);
 $('powerLabel').firstChild.nodeValue=t('powerLabel',currentLang)+' ';
 html('shootButton',`${t('shoot',currentLang)} <span>↗</span>`);
 text('labelsButtonText',t('labels',currentLang));
 $('labelsButton').title=t('labelsTitle',currentLang);
 text('worldsTitle',t('worldsTitle',currentLang));
 html('footerTagline',`${t('footerTagline',currentLang)} <span class="footer-moon">✦</span>`);
 html('footerControls',t('footerControlsHtml',currentLang));
 text('menuBack',t('menuBack',currentLang));
 text('homeOrbitTitle',t('introSubTitle',currentLang));
 text('modeSolo',t('modeSolo',currentLang));
 text('modeVS',t('modeVS',currentLang));
 text('menuHelp',t('howToPlay',currentLang));
 text('menuSettings',t('menuSettings',currentLang));
 text('levelOrbitTitle',t('modeVS',currentLang));
 text('levelHeading',t('levelTitle',currentLang));
 for(const b of document.querySelectorAll('#levelScreen [data-level]'))b.textContent=difficultyButtonLabel(b.dataset.level,currentLang);
 text('levelNote',t('levelNote',currentLang));
 $('chessClocks').setAttribute('aria-label',t('clockAria',currentLang));
 text('planetTitle',t('planetTitle',currentLang));
 text('startPlanet',t('start',currentLang));
 text('settingsHeading',t('settingsTitle',currentLang));
 text('shotControlsLegend',t('shotControlsLegend',currentLang));
 text('pullModeTitle',t('pullTitle',currentLang));
 text('pullModeDesc',t('pullDesc',currentLang));
 text('pushModeTitle',t('pushTitle',currentLang));
 text('pushModeDesc',t('pushDesc',currentLang));
 text('menuMusic',t('menuMusic',currentLang));
 text('menuSound',t('menuSound',currentLang));
 text('menuLabels',t('menuLabels',currentLang));
 html('replayIntroButton',`${t('watchIntro',currentLang)} <span>↗</span>`);
 text('helpEyebrow',t('helpEyebrow',currentLang));
 text('helpTitle',t('helpTitle',currentLang));
 $('helpRules').replaceChildren(...getRules(currentLang).map(([bold,desc])=>{const li=document.createElement('li'),b=document.createElement('b'),s=document.createElement('span');b.textContent=bold;s.textContent=desc;li.append(b,s);return li;}));
 text('helpControlsTitle',t('helpControlsTitle',currentLang));
 text('helpControlsBody',t('helpControlsBody',currentLang));
 text('helpFinePrint',t('helpFinePrint',currentLang));
 html('replayGuide',`${t('replayGuide',currentLang)} <span>↗</span>`);
 html('gotIt',`${t('gotIt',currentLang)} <span>↗</span>`);
 text('tutorialEyebrow',t('tutorialEyebrow',currentLang));
 text('demoLaunchText',t('demoLaunch',currentLang));
 text('demoPullText',t('demoPullBack',currentLang));
 html('demoStep1',`<b>1</b> ${t('demoHold',currentLang)}`);
 html('demoStep2',`<b>2</b> ${t('demoPull',currentLang)}`);
 html('demoStep3',`<b>3</b> ${t('demoRelease',currentLang)}`);
 text('pushPhase1',t('pushPress',currentLang));
 text('pushPhase2',t('pushSlide',currentLang));
 text('pushPhase3',t('pushRelease',currentLang));
 text('pushDemoCaption',t('pushCaption',currentLang));
 html('tryShot',`${t('tryShot',currentLang)} <span>↗</span>`);
 text('guideNote',t('guideNote',currentLang));
 if(!controlMode?.isPush()){
  text('tutorialTitle',t('tutorialPullTitle',currentLang));
  html('tutorialCopy',t('tutorialPullCopy',currentLang));
  html('tutorialTip',t('tutorialPullTip',currentLang));
 }
 controlMode?.refreshTranslations?.();
 arcade.refresh();
 worldChips();
 updateUI();
 if(!$('resultOverlay').hidden)showResult(game.isVS?game.matchWinner==='human':game.state==='won');
 document.dispatchEvent(new CustomEvent('cosmic-lang-change',{detail:{lang:currentLang}}));
}
function openPicker(){
 cancelDrag();clearRoundTransition();resetAITurn();
 if(['ready','rolling','ending'].includes(game.state))game.pause();
 if(!introBooted){
  introBooted=true;
  audio.syncMusic('intro');introPlayer.start({forceFull:true,onFinish:openPicker});updateUI();return;
 }
 $('toast').classList.remove('show');$('resultOverlay').hidden=true;
 arcade.open(game.playerId,pendingDifficulty);updateUI();
 if(audio.enabled&&audio.musicEnabled)audio.unlock();
}
const unlockOnGesture=()=>{if(introPlayer.active)return;if(audio.enabled&&(!audio.ctx||audio.ctx.state==='suspended'||(audio.musicEnabled&&!audio.musicSource)))audio.unlock();};
window.addEventListener('pointerdown',unlockOnGesture,{capture:true});
window.addEventListener('keydown',unlockOnGesture,{capture:true});
$('rematchButton').onclick=restartMatch;
$('restartMatch').onclick=restartMatch;
$('pauseMenu').onclick=openPicker;
$('playMenu').onclick=()=>{$('pauseButton').click();};
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelDrag();if(['ready','rolling','ending'].includes(game.state))game.pause();}});window.addEventListener('blur',()=>{cancelDrag();if(['ready','rolling','ending'].includes(game.state))game.pause();});
function frame(now){const dt=Math.max(0,Math.min((now-lastTime)/1000||0,.05));lastTime=now;if(introPlayer.active){introPlayer.tick(dt);requestAnimationFrame(frame);return;}if($('planetDialog').open){requestAnimationFrame(frame);return;}if(game.state!=='paused')visualTime+=dt;game.tick(dt);stepChessClock(dt);stepAITurn(dt);if(game.state==='ready'&&$('roundOverlay').hidden&&!game.isAITurn&&aim.hoverPoint){if(aim.dragging)updatePull(aim.hoverPoint);else aim.angle=aimAt(game.player,aim.hoverPoint,aim.angle);}renderer.draw(game,aim,visualTime,dt);if(pendingLoss&&renderer.deathFinished){pendingLoss=false;if(game.isVS&&!game.matchOver)startRoundTransition();else showResult(false);}updateUI();if(now>toastUntil)$('toast').classList.remove('show');requestAnimationFrame(frame);}
controlMode=installControlModes({canvas,game,aim,position,shoot,cancelDrag,syncPower,hitRadius:()=>Math.max(game.player.r+10,28/renderer.cssScale),getText:key=>t(key,currentLang)});
applyLanguage(currentLang);
syncField();readRecord();worldChips();resetAim();updateUI();openPicker();requestAnimationFrame(frame);
