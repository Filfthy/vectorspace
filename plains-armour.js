'use strict';
// v3067 PLAINS ARMOUR (Dave: is there ever on-planet hostiles to deal with; 1 and 2, optional
// encounters). Two optional encounters on the plains of board jobs:
//   ARMOUR PATROL  now and then a group of Partition War armour (the same walkers and tanks as
//                  the dune fields) walks a loop off to one side of the route. Leave it alone
//                  and it leaves you alone unless you fly close. Fire on it, or come within
//                  about fifty, and it fights. Destroy the whole patrol for a little extra pay.
//   JAMMER CRAWLER relay jobs only, now and then: once the first mast is reset a tracked jammer
//                  rolls in and drives from mast to mast undoing your resets (a reset mast it
//                  sits beside for a few seconds goes red again). Kill it, or out-pace it and
//                  reset the last masts before it gets back to them. It has no guns.
// A second GroundAssaultController runs the units with the plains' own ground (the rolling
// hills) under them. It only runs on the plains (phase destinationApproach).
(()=>{
// ---------- the jammer crawler ----------
GA_KINDS.crawler={label:'JAMMER',tank:true,s:.9,hp:10,speed:4.2,turn:.9,range:0,fire:[9,9],volley:0,
  radius:1.9,bodyBottom:0,top:3.6,muzzles:[],spheres:[[0,.8,0,1.9],[0,2.6,.5,.9]],col:C.r,score:800,
  body(m){
    // two tracks, a low hull, and a lattice mast with a jammer dish on its back
    for(const sx of[-1,1])m.loft([[[sx*.95,.05,-1.8],[sx*1.45,.05,-1.8],[sx*1.45,.65,-2.05],[sx*.95,.65,-2.05]],[[sx*.95,.05,1.7],[sx*1.45,.05,1.7],[sx*1.45,.65,1.95],[sx*.95,.65,1.95]]]);
    m.loft([[[-1.0,.3,-1.9],[1.0,.3,-1.9],[1.0,.9,-1.5],[-1.0,.9,-1.5]],[[-1.0,.3,1.8],[1.0,.3,1.8],[1.0,1.0,1.6],[-1.0,1.0,1.6]]]);
    const mz=.5;for(const[x,z]of[[-.3,mz-.3],[.3,mz-.3],[.3,mz+.3],[-.3,mz+.3]])gaLine(m,[[x,1.0,z],[x*.4,3.0,mz+(z-mz)*.4]]);
    for(const y of[1.6,2.2,2.8]){const k=1-(y-1)/2*.6;gaLine(m,[[-.3*k,y,mz-.3*k],[.3*k,y,mz-.3*k],[.3*k,y,mz+.3*k],[-.3*k,y,mz+.3*k]],true)}
    gaLine(m,m.ringXY(0,3.1,mz-.05,.7,10),true);gaLine(m,m.ringXY(0,3.1,mz-.05,.25,6),true);
    for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4;gaLine(m,[[Math.cos(a)*.7,3.1+Math.sin(a)*.7,mz-.05],[0,3.1,mz-.6]])}
  }};

// The units' controller, standing on the plains.
const A=new GroundAssaultController();
globalThis.plainsArmour=A;
const S=()=>typeof surfaceDestination!=='undefined'?surfaceDestination:null;   // a top-level const, not on globalThis
A.groundH=function(x,z){const s=S();return(s?.hillAt?s.hillAt(x,z):0)+((s?.groundY??GA_GROUND_Y)-GA_GROUND_Y)};
A.live=function(){return !!(this.active&&S()?.active&&phase==='destinationApproach')};
// A patrol keeps to itself: it turns on the drone within about fifty (or once fired on), not at
// the dune fields' hundred and more, so it can be passed by. Done by scaling the distance think()
// judges by while it decides, not the distances guns fire at.
const baseThink=A.think;
A.think=function(u,dt){this._judge=u;baseThink.call(this,u,dt);this._judge=null};
const basePlanar=A.planarToShip;
A.planarToShip=function(u){
  const d=basePlanar.call(this,u);if(this._judge!==u||u.provoked)return d;
  const K=u.K,aggro=K.shells?165:(K.heavy?110:(u.kind==='hound'?120:95));return d*aggro/50
};
const baseHit=A.hit;
A.hit=function(c,bp,amount,force){
  const u=c?.target;if(u?.group)for(const o of this.units)if(o.group===u.group)o.provoked=true;
  const r=baseHit.call(this,c,bp,amount,force);this.checkGroups();return r
};

// v3069 (Dave: land units, you can fly through them without taking any damage). The dune
// fields' test was made for a drone flying well above the armour: it counted a hit only when the
// drone's eye was below a unit's top, and for walkers only at the feet and the hull. On the
// plains the drone cruises about two up, so it skimmed through the tanks' turrets and the
// walkers' legs untouched. Here the drone's own body counts (its belly hangs below the eye), the
// hull is solid from the ground to its top, and every walker leg is solid along its whole length,
// hip to knee to foot.
const SHIP_BELLY=.9,LEG_R=.75;
const segDist=(p,a,b)=>{const ab=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],ap=[p[0]-a[0],p[1]-a[1],p[2]-a[2]],L=ab[0]*ab[0]+ab[1]*ab[1]+ab[2]*ab[2]||1,t=clamp((ap[0]*ab[0]+ap[1]*ab[1]+ap[2]*ab[2])/L,0,1);
  return Math.hypot(ap[0]-ab[0]*t,ap[1]-ab[1]*t,ap[2]-ab[2]*t)};
A.collide=function(u){
  if(u.hitCD>0||u.state!=='alive'&&u.state!=='collapsing')return;
  const K=u.K,alt=shipY-this.ug(u),d=this.planarToShip(u);let hit=false;
  if(K.heavy){
    // the hull: a disc from its belly to its top; the legs: lines hip, knee, foot
    if(d<K.radius*u.s*.85&&alt>K.bodyBottom*u.s-SHIP_BELLY&&alt<K.top*u.s+.3)hit=true;
    else if(u.legs&&d<K.radius*u.s*3){
      this.pose(u);const B=this.bodyTransform(u),me=[shipX,shipY,0];
      for(let i=0;i<K.legs.length&&!hit;i++){
        const st=u.legs[i],hip=this.worldPoint(u,B(K.legs[i].hip)),knee=this.worldPoint(u,u.poseKnees[i]),foot=[st.cx,GA_GROUND_Y+this.groundH(st.cx,st.cz),st.cz-travel],r=Math.max(LEG_R,K.legs[i].t*u.s);
        if(segDist(me,hip,knee)<r||segDist(me,knee,foot)<r)hit=true
      }
    }
  }else if(d<K.radius*u.s*.85&&alt<K.top*u.s+SHIP_BELLY)hit=true;
  if(hit){damage('COLLISION');u.hitCD=1.2}
};

A.setupPlains=function(s){
  this.reset();this.hCache=new Map();this.variant='plains';this.patrolSaid=false;this.crawler=null;this.crawlerPlan=false;this.lastTravel=travel;
  const m=campaign.currentMission;
  if(!m||m.training||m.devGroundTest||m.kind==='story'||!m.templateId)return;
  if(!['city','field','forest','canyon'].includes(s.destination)||s.scenery==='swamp')return;
  const risk=Math.max(1,Number(m.risk)||level||1),T=s.targetWorldZ,X=s.targetX;
  // armour patrols: about one landing in three, a second patrol at higher risk now and then
  const patrols=Math.random()<.33?(risk>=6&&Math.random()<.35?2:1):0;
  for(let p=0;p<patrols;p++){
    const z=T*(.3+Math.random()*.45),side=Math.random()<.5?-1:1,x=X*clamp(z/T,0,1)+side*(55+Math.random()*45);
    const mix=risk<=3?(Math.random()<.5?['stilt','stilt']:['wedge','stilt'])
      :risk<=6?(Math.random()<.5?['ram','stilt','stilt']:['crab','stilt'])
      :(Math.random()<.5?['strider','stilt','stilt']:['crab','ram','stilt']);
    const g={id:p,name:'PATROL',cx:x,cwz:z,navX:x,navWZ:z,ids:[],cleared:false,plains:true};this.groups.push(g);
    mix.forEach((kind,i)=>{const a=i*2.1,u=this.spawn(kind,x+Math.sin(a)*6,z+Math.cos(a)*6,Math.random()*6.28,g);u.leash=60;this.seat(u,0,true);g.ids.push(u.id)})
  }
  // the jammer crawler: relay jobs, about one in two, once the first mast is reset
  if(s.surveyMode==='relay'&&(s.survey?.length||0)>=2&&Math.random()<.5)this.crawlerPlan=true;
  this.active=!!(this.groups.length||this.crawlerPlan)
};
A.spawnCrawler=function(s){
  const done=s.survey.filter(p=>p.done);if(!done.length)return;
  // in from the side, well clear of the drone
  const a=Math.random()*6.28,base=done[0];let x=base.x+Math.sin(a)*70,z=base.worldZ+Math.cos(a)*70;
  if(Math.hypot(x-shipX,z-travel)<55){x=base.x-Math.sin(a)*70;z=base.worldZ-Math.cos(a)*70}
  const g={id:99,name:'JAMMER',cx:x,cwz:z,navX:x,navWZ:z,ids:[],cleared:false,plains:true,crawler:true};this.groups.push(g);
  const u=this.spawn('crawler',x,z,Math.atan2(base.x-x,base.worldZ-z),g);
  u.hp=Math.round(10*(campaign.contractToughnessScale?.(level)||1)*(globalThis.AgentXDifficulty?.hullMult()||1));u.maxHp=u.hp;u.jamT=0;u.target=null;u.provoked=true;
  this.seat(u,0,true);g.ids.push(u.id);this.crawler=u;
  callout('JAMMER CRAWLER ON THE PLAIN · IT IS UNDOING YOUR RESETS',2.6);
  if(audio?.hasVoice?.('jammerCrawler'))audio.playVoice('jammerCrawler',{once:false,priority:true})
};
// The crawler drives to the nearest reset mast and jams it; with none reset it waits by the
// nearest open one.
A.crawl=function(u,dt,s){
  const done=s.survey.filter(p=>p.done),pool=done.length?done:s.survey;if(!pool.length)return;
  if(!u.target||!pool.includes(u.target))u.target=pool.slice().sort((a,b)=>Math.hypot(a.x-u.x,a.worldZ-u.wz)-Math.hypot(b.x-u.x,b.worldZ-u.wz))[0];
  // the mast stands a little to the side of its marker; pull up beside it, not inside it
  const t=u.target,mx=t.x+(t.off||0),d=Math.hypot(mx-u.x,t.worldZ-u.wz),want=Math.atan2(mx-u.x,t.worldZ-u.wz),diff=wrapAngle(want-u.h);
  u.h=wrapAngle(u.h+clamp(diff,-u.K.turn*dt,u.K.turn*dt));
  if(d>7){u.jamT=0;u.speed=moveToward(u.speed,u.K.speed*(Math.abs(diff)>1.2?.4:1),dt*2);return}
  u.speed=moveToward(u.speed,0,dt*4);
  if(!t.done)return;
  if(u.jamT===0)callout('JAMMING A MAST',1.2);
  u.jamT+=dt;
  if(u.jamT>=3.2){t.done=false;u.jamT=0;u.target=null;const left=s.surveyLeft().length;
    callout(`MAST JAMMED · ${left} TO RESET`,1.8);SoundFX.terminalRed?.();
    if(audio?.hasVoice?.('mastJammed'))audio.playVoice('mastJammed',{once:false,priority:false})}
};
A.checkGroups=function(){
  for(const g of this.groups){
    if(g.cleared)continue;const gone=id=>{const u=this.units.find(x=>x.id===id);return!u||u.state!=='alive'};
    if(!g.ids.every(gone))continue;g.cleared=true;
    const m=campaign.currentMission;if(!m)continue;
    const o=g.crawler?{outcome:'jammer',text:'Jammer crawler destroyed',pay:.06,say:'JAMMER DESTROYED'}:{outcome:'patrol',text:'Armour patrol destroyed',pay:.08,say:'ARMOUR PATROL DESTROYED'};
    const pay=Math.round((m.pay*o.pay)/50)*50;(m.diversions||(m.diversions=[])).push({kind:'plainsArmour',outcome:o.outcome,text:o.text,pay,xp:0,rep:0,repFaction:null});
    callout(o.say,1.8);SoundFX.objectiveComplete?.()
  }
};
A.updatePlains=function(dt){
  const s=S();if(!this.live())return;
  this.t+=dt;
  if(this.crawlerPlan&&!this.crawler&&s.survey?.some(p=>p.done))this.spawnCrawler(s);
  // first sight of a patrol
  if(!this.patrolSaid)for(const g of this.groups)if(!g.crawler&&!g.cleared&&Math.hypot(g.cx-shipX,g.cwz-travel)<140){this.patrolSaid=true;callout('ARMOUR PATROL ON THE PLAIN · ENGAGE OR STEER CLEAR',2.4);
    if(audio?.hasVoice?.('armourPatrol'))audio.playVoice('armourPatrol',{once:false,priority:false});break}
  for(const u of this.units){
    if(u.dead)continue;
    u.z=u.wz-travel;u.hitFx=Math.max(0,u.hitFx-dt);u.hitCD=Math.max(0,u.hitCD-dt);
    if(u.knees)for(const k of u.knees)k.hitFx=Math.max(0,k.hitFx-dt);
    if(u.state==='collapsing'){this.updateCollapse(u,dt);continue}
    if(u.state!=='alive')continue;
    if(u.stunT>0){u.stunT-=dt;u.speed=moveToward(u.speed,0,dt*4);u.volleyLeft=0;this.move(u,dt);this.gait(u,dt);this.collide(u);continue}
    if(u.kind==='crawler'){this.crawl(u,dt,s);this.move(u,dt);this.collide(u);continue}
    this.think(u,dt);this.move(u,dt);this.gait(u,dt);this.fire(u,dt);this.collide(u)
  }
  for(const u of this.units)if(u.state==='gone')u.dead=true;
  this.checkGroups();
  // the plains run no shared bolt update of their own
  for(const b of bolts)if(!b.dead)advanceHostileBolt(b,dt);
  for(let i=bolts.length-1;i>=0;i--)if(bolts[i].dead)bolts.splice(i,1)
};
A.appendPlains=function(scene){
  if(!this.live())return;
  for(const u of this.units){
    if(u.dead||Math.hypot(u.x-shipX,u.wz-travel)>GA_UNIT_SIGHT)continue;
    u.z=u.wz-travel;const q=camPoint([u.x,this.ug(u)+u.K.top*u.s*.5,u.z]),R=Math.max(u.K.radius,u.K.top*.6)*u.s*1.3;
    if(q[2]<=.18-R||Math.abs(q[0])>Math.max(0,q[2])*1.1+R)continue;
    scene.push({z:Math.max(.19,q[2]),draw:()=>{this.drawUnit(u);if(u.kind==='crawler'&&u.jamT>0&&Math.sin(this.t*14)>0){const p=proj([u.x,this.ug(u)+3.1*u.s,u.z]);if(p){const r=Math.max(3,p.k*.5);ctx.save();ctx.strokeStyle=C.r;ctx.lineWidth=VECTOR_LINE_WIDTH;ctx.beginPath();ctx.arc(p.x,p.y,r*1.6,0,6.283);ctx.stroke();ctx.restore()}}}})
  }
};

// ---------- hooks into the plains ----------
const P=SurfaceDestinationApproachController.prototype;
const baseHills=P.setupHills;
P.setupHills=function(ax,az){const r=baseHills.call(this,ax,az);if(this.hills)A.setupPlains(this);return r};
const baseUpdate=P.update;
P.update=function(dt){baseUpdate.call(this,dt);if(mode==='play')A.updatePlains(dt)};
const baseEnv=P.appendEnvironmentObjects;
P.appendEnvironmentObjects=function(scene){const r=baseEnv.call(this,scene);A.appendPlains(scene);return r};
})();
