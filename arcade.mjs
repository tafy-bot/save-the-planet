import {SPECS} from './engine.mjs';
import {planetRadius,planetScoreMultiplier} from './planet-sizes.mjs';

const PICKER_MIN_RADIUS=planetRadius('pluto');
const PICKER_MAX_RADIUS=planetRadius('jupiter');

export function pickerPlanetRadiusRatio(id){
 const scaled=.11+((planetRadius(id)-PICKER_MIN_RADIUS)/(PICKER_MAX_RADIUS-PICKER_MIN_RADIUS))*.26;
 if(id==='saturn')return Math.min(scaled,.286);
 if(id==='uranus')return Math.min(scaled,.345);
 return scaled;
}

export function installArcade({renderer,launch,help,replay,getLang=()=>'en',onLanguageChange,t=(k)=>k,planetName,difficultyLabel}){
 const $=id=>document.getElementById(id),dialog=$('planetDialog');
 const pages=['home','level','planet','settings'];
 const planets=['mercury','venus','earth','mars','jupiter','saturn','uranus','neptune','pluto'];
 let mode,level,player,screen;
 const optionButtons=new Map();
 const labelFor=id=>planetName?planetName(id,getLang()):SPECS.find(s=>s.id===id).name;
 function portrait(canvas,id,hero=false){
  const spec=SPECS.find(x=>x.id===id),ctx=canvas.getContext('2d');
  const radius=hero?(id==='saturn'?.276:id==='uranus'?.34:.423):pickerPlanetRadiusRatio(id);
  const body={...spec,x:canvas.width/2,y:canvas.height/2,r:canvas.width*radius,spin:0};
  ctx.clearRect(0,0,canvas.width,canvas.height);
  renderer.rings(ctx,body);
  ctx.save();ctx.beginPath();ctx.arc(body.x,body.y,body.r*.976,0,2*Math.PI);ctx.clip();
  renderer.surfaces.draw(ctx,body);ctx.restore();
  renderer.rings(ctx,body,true);
 }
 function syncSettings(){
  for(const [id,tool] of [['menuMusic','musicButton'],['menuSound','soundButton'],['menuLabels','labelsButton']])
   $(id).setAttribute('aria-pressed',$(tool).getAttribute('aria-pressed'));
 }
 function syncLang(){
  const lang=getLang();
  for(const b of dialog.querySelectorAll('[data-lang]'))b.setAttribute('aria-pressed',String(b.dataset.lang===lang));
 }
 function syncMatchMode(){
  if(!mode)return;
  const lang=getLang();
  const diff=difficultyLabel?difficultyLabel(level,lang):String(level||'normal').toUpperCase();
  $('matchMode').textContent=mode==='solo'?t('matchSolo',lang):t('matchVS',lang,{diff});
 }
 function select(id){
  player=id;
  for(const [key,button] of optionButtons)button.setAttribute('aria-pressed',String(key===id));
  $('chosenWorld').textContent=labelFor(id)+'  ·  ×'+planetScoreMultiplier(id);
 }
 function refresh(){
  for(const [id,button] of optionButtons){const span=button.querySelector('span');if(span)span.textContent=labelFor(id);}
  if(player)select(player);
  syncMatchMode();
  syncSettings();
  syncLang();
 }
 function show(page){
  screen=page;dialog.dataset.page=page;
  for(const id of pages)$(id+'Screen').hidden=id!==page;
  $('menuBack').hidden=page==='home';
  syncLang();
  if(page==='settings')syncSettings();
  if(page==='level')for(const b of dialog.querySelectorAll('[data-level]'))b.setAttribute('aria-pressed',String(b.dataset.level===level));
  if(page==='planet'){
   syncMatchMode();
   select(player);
  }
  dialog.setAttribute('aria-labelledby',$(page+'Screen').querySelector('h1,h2').id);
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
  const target=$(page+'Screen').querySelector('[aria-pressed=true],button, input');
  (page==='planet'?optionButtons.get(player):page==='level'?dialog.querySelector('[data-level][aria-pressed=true]'):target)?.focus({preventScroll:true});
 }
 for(const id of pages){
  const heading=$(id+'Screen').querySelector('h1,h2');
  if(!heading.id)heading.id=id+'Heading';
 }
 for(const button of dialog.querySelectorAll('[data-lang]'))button.onclick=()=>{onLanguageChange?.(button.dataset.lang);};
 function back(){show(screen==='planet'&&mode==='vs'?'level':'home');}
 $('menuBack').onclick=back;
 dialog.addEventListener('cancel',e=>{e.preventDefault();if(screen!=='home')back();});
 $('modeSolo').onclick=()=>{mode='solo';show('planet');};
 $('modeVS').onclick=()=>{mode='vs';show('level');};
 for(const button of dialog.querySelectorAll('[data-level]'))button.onclick=()=>{
  level=button.dataset.level;show('planet');
 };
 $('menuSettings').onclick=()=>show('settings');
 $('menuHelp').onclick=help;
 $('replayIntroButton').onclick=()=>{dialog.close();replay();};
 for(const [id,tool] of [['menuMusic','musicButton'],['menuSound','soundButton'],['menuLabels','labelsButton']])
  $(id).onclick=()=>{$(tool).click();syncSettings();};
 $('startPlanet').onclick=()=>{
  const other=planets.filter(id=>id!==player);
  dialog.close();
  launch(mode,level,player,mode==='vs'?other[Math.floor(Math.random()*other.length)]:null);
 };
 function draw(){
  renderer.surfaces.update(SPECS.map(b=>({...b,sunk:false,rotation:[0,0,0,1]})));
  portrait($('heroPlanet'),'saturn',true);
  for(const id of planets){
   const b=document.createElement('button'),canvas=document.createElement('canvas'),label=document.createElement('span');
   canvas.width=canvas.height=224;canvas.setAttribute('aria-hidden','true');
   b.dataset.planet=id;label.textContent=labelFor(id);
   portrait(canvas,id);b.append(canvas,label);b.onclick=()=>select(id);
   optionButtons.set(id,b);$('planetOptions').append(b);
  }
 }
 return {
  open(selected,difficulty){
   if(!optionButtons.size)draw();
   player=selected;level=difficulty;show('home');
  },
  refresh,
  back(){if(!dialog.open||screen==='home')return false;back();return true;}
 };
}
