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
// changed at any time in Options. Weekend Flyer is the default.
const AgentXDifficulty={
  KEY:'agentXDifficulty',
  LEVELS:[
    {id:'kiddie',name:'Drone Kiddie',line:'Enemy fire stays gentle and misses more, whatever the risk. Fighters are a little softer.'},
    {id:'flyer',name:'Weekend Flyer',line:'Enemy fire grows with contract risk: faster, more accurate and more often.'},
    {id:'hired',name:'Hired Gun',line:'As Weekend Flyer, with faster, tighter fire and tougher fighters.'},
    {id:'reaper',name:'FPV Reaper',line:'The hardest. Fire is fastest and tightest, fighters toughest, and from risk 7 a hit costs two shield pips.'}
  ],
  id(){const v=localStorage.getItem(this.KEY);return this.LEVELS.some(l=>l.id===v)?v:'flyer'},
  level(){return this.LEVELS.find(l=>l.id===this.id())},
  set(id){if(!this.LEVELS.some(l=>l.id===id))return;localStorage.setItem(this.KEY,id);this.refreshUi()},
  risk(r){return Math.max(1,Number(r)||1)},
  // 1 to 10. Weekend Flyer: 4 at risk 1, 5 at risk 3 (where the old fixed 5 sat), 8 at risk 9.
  attackLevel(r){
    const id=this.id(),base=clamp(Math.round(4+(this.risk(r)-1)*.5),4,9);
    if(id==='kiddie')return 3;
    return clamp(base+(id==='hired'?1:id==='reaper'?2:0),1,10)
  },
  // Multiplies the old bolt speed (6.35 + risk x 0.11).
  boltSpeedMult(r){
    const id=this.id();if(id==='kiddie')return .9;
    return (1+.03*(this.risk(r)-1))*(id==='hired'?1.1:id==='reaper'?1.2:1)
  },
  // 0 to 1: how far aim has tightened. The old curve reached its best at risk 13.
  skill(r){const k=clamp((this.risk(r)-1)/8,0,1);return this.id()==='kiddie'?k*.5:k},
  // Multiplies the miss radius.
  missMult(){const id=this.id();return id==='kiddie'?1.25:id==='hired'?.9:id==='reaper'?.8:1},
  hullMult(){const id=this.id();return id==='kiddie'?.8:id==='hired'?1.15:id==='reaper'?1.3:1},
  heavyHits(r){return this.id()==='reaper'&&this.risk(r)>=7},

  // ---------- Options ----------
  refreshUi(){
    const row=document.getElementById('difficultyRow'),note=document.getElementById('difficultyNote');if(!row)return;
    const cur=this.id();for(const b of row.querySelectorAll('button'))b.classList.toggle('active',b.dataset.difficulty===cur);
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
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>AgentXDifficulty.initUi());else AgentXDifficulty.initUi();
