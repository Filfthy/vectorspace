'use strict';
// v3065 DIFFICULTY (Dave: it's too easy, especially as you level up; projectiles may need to level
// up too; a user selectable difficulty; Drone Kiddie, Weekend Flyer, Hired Gun, FPV Reaper; it
// gives no advantage, just the level the player finds more interesting).
//
// Before this, only enemy hull grew with contract risk. Enemy fire did not: the same two bolts in
// the air and the same gap between shots at risk 1 and risk 9, so higher risk only made fights
// longer. Now enemy fire grows with risk on every level, and the chosen level sets how hard:
//   attack level  drives the gap between shots, how many bolts can be in the air (1 to 3) and how
//                 hard fighters press their attack passes (core.js enemyAttackPressure)
//   bolt speed    how fast fighter bolts travel
//   accuracy      how tight fighter aim is (skill) and how wide their misses fall
//   hull          fighter hull, on top of the risk scaling
//   heavy hits    FPV Reaper only, risk 7 and up: a fighter bolt costs two shield pips
// Pay, XP and standing are the same on every level. The choice is kept per browser and can be
// changed at any time in Options.
//
// v3082 (Dave: still too easy, three harder levels, FPV Reaper the default). Kill Switch, Black Ops
// and Agent X go past where FPV Reaper tops out (the top attack level from risk 7, three bolts in
// the air), with more bolts in the air, a shorter gap between shots, an extra fighter attacking,
// tougher hulls, heavy hits from lower risk and slower shield repair. They also push the fire that
// the first four levels leave alone: ground guns, bunker and tunnel guns, walkers and the hive's
// spit fire more often, faster and tighter (spawnBolt in runtime.js). FPV Reaper is the default.
const AgentXDifficulty={
  KEY:'agentXDifficulty',
  LEVELS:[
    {id:'kiddie',name:'Drone Kiddie',line:'Enemy fire stays gentle and misses more, whatever the risk. Fighters are a little softer.'},
    {id:'flyer',name:'Weekend Flyer',line:'Enemy fire grows with contract risk: faster, more accurate and more often.'},
    {id:'hired',name:'Hired Gun',line:'As Weekend Flyer, with faster, tighter fire and tougher fighters.'},
    {id:'reaper',name:'FPV Reaper',line:'Fire is fast and tight, fighters are tough, and from risk 7 a hit costs two shield pips.'},
    {id:'killswitch',name:'Kill Switch',line:'More fire in the air and an extra fighter on you. Ground guns join in, and from risk 4 a hit costs two pips.'},
    {id:'blackops',name:'Black Ops',line:'Every hit costs two shield pips, shields repair slower, and everything shoots faster and straighter.'},
    {id:'agentx',name:'Agent X',line:'The hardest. Everything at full force from the first contract, and shields repair at half speed.'}
  ],
  DEFAULT:'reaper',
  // 0 Drone Kiddie to 6 Agent X
  tier(){return this.LEVELS.findIndex(l=>l.id===this.id())},
  // The training simulator stays at Weekend Flyer whatever is chosen: it teaches the controls.
  id(){if(typeof campaign!=='undefined'&&campaign.currentMission?.training)return 'flyer';const v=localStorage.getItem(this.KEY);return this.LEVELS.some(l=>l.id===v)?v:this.DEFAULT},
  level(){return this.LEVELS.find(l=>l.id===this.id())},
  set(id){if(!this.LEVELS.some(l=>l.id===id))return;localStorage.setItem(this.KEY,id);this.refreshUi()},
  // v3082: the contract's own risk (1 to 9). Callers pass the game's level, which is only a 1 to 5
  // grade of it (campaign.js), so FPV Reaper's risk 7 heavy hits could never happen and fire never
  // reached its top settings. The level is the fallback outside a contract.
  risk(r){const m=typeof campaign!=='undefined'?campaign.currentMission:null;return Math.max(1,Number(m?.risk)||Number(r)||1)},
  // 1 to 10. Weekend Flyer: 4 at risk 1, 5 at risk 3 (where the old fixed 5 sat), 8 at risk 9.
  attackLevel(r){
    const id=this.id(),base=clamp(Math.round(4+(this.risk(r)-1)*.5),4,9);
    if(id==='kiddie')return 3;
    const t=this.tier();if(t>=6)return 10;if(t===5)return clamp(Math.max(base+3,9),1,10);if(t===4)return clamp(Math.max(base+2,8),1,10);
    return clamp(base+(id==='hired'?1:id==='reaper'?2:0),1,10)
  },
  // Multiplies the old bolt speed (6.35 + risk x 0.11).
  boltSpeedMult(r){
    const id=this.id();if(id==='kiddie')return .9;
    return (1+.03*(this.risk(r)-1))*([1,1,1.1,1.2,1.3,1.38,1.45][this.tier()]||1)
  },
  // 0 to 1: how far aim has tightened. The old curve reached its best at risk 13.
  skill(r){const k=clamp((this.risk(r)-1)/8,0,1),t=this.tier();return t===0?k*.5:t>=6?1:t===5?Math.max(k,.75):t===4?Math.max(k,.5):k},
  // Multiplies the miss radius.
  missMult(){return [1.25,1,.9,.8,.72,.65,.58][this.tier()]??1},
  hullMult(){return [.8,1,1.15,1.3,1.5,1.6,1.75][this.tier()]??1},
  // the risk from which a hit costs two shield pips (none below FPV Reaper)
  heavyHits(r){const from=[99,99,99,7,4,1,1][this.tier()]??99;return this.risk(r)>=from},
  // v3082, the three hardest levels only (1 and 0 on the others):
  extraBolts(){return [0,0,0,0,1,1,2][this.tier()]||0},          // more bolts in the air at once
  fireGapMult(){return [1,1,1,1,.85,.75,.65][this.tier()]||1},    // the shared gap between fighter shots
  extraFighters(){return [0,0,0,0,1,1,2][this.tier()]||0},       // fighters attacking at once
  regenMult(){return [1,1,1,1,1.2,1.5,2][this.tier()]||1},       // shield repair interval
  // ground guns, bunker and tunnel guns, walkers and hive spit
  groundRate(){return [1,1,1,1,1.18,1.33,1.5][this.tier()]||1},  // how fast their cooldowns run down
  groundSpeed(){return [1,1,1,1,1.12,1.2,1.3][this.tier()]||1},
  groundAim(){return [0,0,0,0,.04,.07,.1][this.tier()]||0},      // added to their chance of a shot on target

  // ---------- Options ----------
  refreshUi(){
    const row=document.getElementById('difficultyRow'),note=document.getElementById('difficultyNote');if(!row)return;
    const v=localStorage.getItem(this.KEY),cur=this.LEVELS.some(l=>l.id===v)?v:this.DEFAULT;for(const b of row.querySelectorAll('button'))b.classList.toggle('active',b.dataset.difficulty===cur);
    // every line is built once at start-up (the vector lettering is applied then) and shown or hidden
    if(note)for(const p of note.children)p.hidden=p.dataset.difficulty!==cur
  },
  initUi(){
    const row=document.getElementById('difficultyRow');if(!row)return;
    row.innerHTML='';
    for(const l of this.LEVELS){const b=document.createElement('button');b.type='button';b.dataset.difficulty=l.id;b.textContent=l.name;b.addEventListener('click',()=>this.set(l.id));row.appendChild(b)}
    const note=document.getElementById('difficultyNote');
    if(note){note.innerHTML='';for(const l of this.LEVELS){const p=document.createElement('span');p.dataset.difficulty=l.id;p.textContent=l.line;note.appendChild(p)}}
    this.refreshUi()
  }
};
globalThis.AgentXDifficulty=AgentXDifficulty;
// how fast ground, bunker, walker and hive gun cooldowns run down (v3082)
function groundFireRate(){return AgentXDifficulty.groundRate()}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>AgentXDifficulty.initUi());else AgentXDifficulty.initUi();
