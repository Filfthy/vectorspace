'use strict';
// v3041 OSD PICKET FORT (Dave: organisations should have their own depots in space, distinct to
// the business, not copies of the Free Traders depot). OSD deliveries used to end at a picket
// that was the freight depot's hull with OSD paint, docked the same way. The fort is OSD's own:
//   an armoured octagonal keep with four gun bastions on arms, a command spire, searchlights
//   that sweep the approach and patrol drones circling it;
//   an inspection lane, a gantry with scan arches running out from the keep, which the drone is
//   flown into and held while a scan sweeps it (SECURITY SCAN), and only then, once cleared,
//   the evidence hatch at the end of the lane opens (a case) or the uplink opens (data);
//   weapons safe: firing near the fort is logged (PICKET CONTROL . WEAPONS SAFE), and every
//   time it happens the inspection runs longer (EXTENDED INSPECTION).
// The same FreeTradersDepotController flies it (stage.facility 'osd'), with the fort's own
// layout (geo) and the scan stage added. The Resolute keeps its own hull for now.
(()=>{
const D=FreeTradersDepotController.prototype;
const R8=Math.cos(Math.PI/8);                    // a face of the octagonal keep sits at R*cos(22.5)
const FACE=-1.0*R8,LANE_X=.34,LANE_Y0=-.66,LANE_Y1=.02,ARCHES=[-1.2,-1.8,-2.5];
const FORT_GEO=Object.freeze({terminal:[0,-.12,FACE-.012],hatch:[0,-.4,FACE-.006],rest:[0,-.4,FACE+.09],nav:[0,0,-2.9],marker:[0,1.7,-1.0],
  display:{z:FACE-.01,left:-.13,right:.13,bottom:-.2,top:-.04},door:{x0:-.14,x1:.14,y0:-.5,y1:-.3,z:FACE-.006,back:FACE+.13}});
const LIGHTS=[[-1.75,.95,-.2],[1.75,.95,-.2]];     // searchlights on the front bastions

function buildOsdFortMesh(){
  const m=gaBuilder(true),PI=Math.PI,line=(p,c)=>gaLine(m,p,c),cols=[];
  const mark=(col,fn)=>{const a=m.e.length;fn();cols.push([a,m.e.length,col])};
  const oct=(cx,y,cz,r)=>m.ringXZ(cx,y,cz,r,r,8,PI/8);
  // The keep: an octagonal armoured tower, a skirt under it and a chamfered crown.
  mark(C.w,()=>{
    m.loft([oct(0,-1.32,0,.62),oct(0,-1.12,0,.92),oct(0,-1.0,0,1.0),oct(0,.92,0,1.0),oct(0,1.12,0,.82)],true,true);
    for(const y of[-.62,.3])line(oct(0,y,0,1.006),true);
  });
  // Window band round the crown, in cyan.
  mark(C.c,()=>line(oct(0,.72,0,1.008),true));
  // Command spire, mast with its cross bars, and a radar bar.
  mark(C.w,()=>{
    m.loft([oct(0,1.12,.1,.46),oct(0,1.62,.1,.36),oct(0,1.86,.1,.24)],false,true);
    line([[0,1.86,.1],[0,2.85,.1]]);for(const[y,w]of[[2.15,.26],[2.42,.18],[2.66,.11]])line([[-w,y,.1],[w,y,.1]]);
    line([[.34,1.62,.3],[.34,1.9,.3]]);line([[.1,1.9,.3],[.58,1.9,.3]]);
  });
  mark(C.r,()=>{const y=2.93;line([[0,y+.08,.1],[.06,y,.1],[0,y-.08,.1],[-.06,y,.1]],true)});
  // Four bastions on arms: smaller octagonal towers, each with a domed turret and twin barrels
  // laid out over the approach.
  const bastions=[[-1.75,-.2],[1.75,-.2],[-1.3,1.45],[1.3,1.45]];
  for(const[bx,bz]of bastions){
    mark(C.w,()=>{
      m.beam([bx*.5,0,bz*.5],[bx*.86,0,bz*.86],.18,.16);
      m.loft([oct(bx,-.86,bz,.26),oct(bx,-.7,bz,.38),oct(bx,.66,bz,.38),oct(bx,.8,bz,.3)],true,true);
      m.loft([[0,.3],[.1,.3],[.18,.24],[.24,.14],[.26,.04]].map(([dy,r])=>m.ringXZ(bx,.8+dy,bz,r,r,10)),false,true);
    });
    const out=Math.atan2(bx,-bz)*.35;   // barrels lean outward a little from straight ahead
    mark(C.c,()=>{for(const dx of[-.06,.06]){const x0=bx+dx,z0=bz-.18;m.beam([x0,.95,z0],[x0+Math.sin(out)*.9,.95,z0-Math.cos(out)*.9],.035,.035)}});
    mark(C.r,()=>line([[bx-.2,.3,bz-.36],[bx+.2,.3,bz-.36]]));
  }
  // The inspection lane: four rails running out from the keep face and three square scan arches.
  mark(C.c,()=>{
    for(const x of[-LANE_X,LANE_X])for(const y of[LANE_Y0,LANE_Y1])m.beam([x,y,FACE-.02],[x,y,ARCHES[2]],.026,.026);
    for(const z of ARCHES){const w=LANE_X+.05,y0=LANE_Y0-.05,y1=LANE_Y1+.05;
      m.beam([-w,y0,z],[w,y0,z],.05,.05);m.beam([-w,y1,z],[w,y1,z],.05,.05);m.beam([-w,y0,z],[-w,y1,z],.05,.05);m.beam([w,y0,z],[w,y1,z],.05,.05)}
  });
  // The scan box between the first two arches: hazard chevrons along both floor rails.
  mark(C.y,()=>{for(const x of[-LANE_X,LANE_X])for(let z=ARCHES[1]+.04;z<ARCHES[0]-.08;z+=.12)line([[x-.06,LANE_Y0+.03,z],[x,LANE_Y0+.03,z+.06],[x+.06,LANE_Y0+.03,z]])});
  // Red lights on the lane mouth.
  mark(C.r,()=>{for(const x of[-1,1])for(const y of[LANE_Y0-.05,LANE_Y1+.05]){const z=ARCHES[2]-.03,px=x*(LANE_X+.05);line([[px,y+.05,z],[px+.05,y,z],[px,y-.05,z],[px-.05,y,z]],true)}});
  // On the keep face: the terminal housing over the evidence hatch frame, and the OSD emblem.
  mark(C.w,()=>{line([[-.17,-.23,FACE-.008],[.17,-.23,FACE-.008],[.17,-.01,FACE-.008],[-.17,-.01,FACE-.008]],true)});
  mark(C.c,()=>{const z=FACE-.007;line([[-.17,-.53,z],[.17,-.53,z],[.17,-.27,z],[-.17,-.27,z]],true)});
  mark(C.w,()=>surfaceLogoEdges(m,'security',.3,0,.45,FACE-.01));
  const edgeColors=m.e.map((_,i)=>{for(const[a,b,c]of cols)if(i>=a&&i<b)return c;return C.w});
  return{name:'OSD Picket Fort',v:m.v,e:m.e,faces:m.faces,edgeColors}
}
// A patrol drone: an angular hull, swept wings and a fin.
// Built on first use: gaBuilder lives in system-ground-assault.js, which loads after this file.
let fortDroneMeshCache=null;
const fortDroneMesh=()=>fortDroneMeshCache||(fortDroneMeshCache=(()=>{
  const m=gaBuilder(true),PI=Math.PI,ringZ=(z,rx,ry)=>Array.from({length:4},(_,i)=>{const t=2*PI*i/4+PI/4;return[Math.cos(t)*rx,Math.sin(t)*ry,z]});
  m.loft([[-1.1,.04,.03],[-.7,.24,.12],[.2,.34,.17],[1.05,.28,.14],[1.35,.12,.08]].map(([z,rx,ry])=>ringZ(z,rx,ry)),true,true);
  for(const s of[-1,1])gaLine(m,[[s*.26,-.02,.0],[s*1.05,-.06,.85],[s*1.0,-.06,1.15],[s*.24,-.02,1.0]],true);
  gaLine(m,[[0,.16,.75],[0,.5,1.25],[0,.46,1.38],[0,.14,1.3]],true);
  return{v:m.v,e:m.e,faces:m.faces}
})());
globalThis.buildOsdFortMesh=buildOsdFortMesh;
// v3052 THE RESOLUTE (Dave: v3051 looked like a cross between a WW2 cruiser and a junk, not a space
// battlecruiser). A dagger warship, nothing naval about it: an arrowhead hull with flat armoured
// top and belly plates and chamfered edges, narrowing to a point ahead; a raised dorsal spine with
// a low armoured bridge blister; twin engine nacelles on pylons either side of the stern plus a
// main engine block; gun blisters along the spine and under the belly; armour plate seams; a
// sensor spike at the tip; running lights. Docking is the standard terminal and cargo hatch, on
// a recessed panel in the wide rear flank (RESOLUTE_GEO).
const RES_DOCK_X=-1.55;   // forward of the port nacelle, on the straight flank
const RESOLUTE_GEO=Object.freeze({terminal:[RES_DOCK_X,.065,-1.815],hatch:[RES_DOCK_X,-.72,-1.63],rest:[RES_DOCK_X,-.73,-1.555],nav:[0,0,-3.6],marker:[RES_DOCK_X,1.7,-1.6],
  display:{z:-1.804,left:RES_DOCK_X-.22,right:RES_DOCK_X+.22,bottom:-.07,top:.20},door:{x0:RES_DOCK_X-.15,x1:RES_DOCK_X+.15,y0:-.82,y1:-.62,z:-1.627,back:-1.50}});
function buildResoluteMesh(){
  const m=gaBuilder(true),PI=Math.PI,line=(p,c)=>gaLine(m,p,c),cols=[];
  const mark=(col,fn)=>{const a=m.e.length;fn();cols.push([a,m.e.length,col])};
  const box=(x0,y0,z0,x1,y1,z1)=>m.box([(x0+x1)/2,(y0+y1)/2,(z0+z1)/2],[x1-x0,y1-y0,z1-z0]);
  const rect=(x0,y0,x1,y1,z)=>line([[x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z]],true);
  // Hull section in (z,y): belly plate, vertical flanks, chamfers, top plate.
  const Q=[[-1.0,-1.1],[-1.6,-.85],[-1.6,.5],[-1.2,.75],[1.2,.75],[1.6,.5],[1.6,-.85],[1.0,-1.1]];
  const ring=(x,kz,ky)=>Q.map(([z,y])=>[x,y*ky,z*kz]);
  // Plan: a constant-width rear block (the dock is on its flank), then a long taper to the point.
  const ST=[[-7.0,.9,.9],[-6.6,1,1],[-1.0,1,1],[2.6,.62,.82],[5.4,.28,.6],[7.7,.02,.3]];
  mark(C.w,()=>{
    m.loft(ST.map(([x,kz,ky])=>ring(x,kz,ky)),true,true);
    // armour plate seams: chevrons on the top plate pointing forward, a belt along each flank
    for(const x of[-5.6,-3.8,-1.6,.8,3.2])line([[x-.5,.751,-1.18],[x+.3,.751,0],[x-.5,.751,1.18]].map(([px,py,pz])=>{const k=x>-1?Math.max(.2,1-(x+1)/8.7):1;return[px,py*(x>-1?Math.max(.5,1-(x+1)/12):1),pz*k]}));
    for(const s of[-1,1])line([[-6.6,.1,s*1.608],[-1.0,.1,s*1.608],[2.6,.08,s*.997],[5.4,.06,s*.45]]);
    line([[7.7,0,0],[9.0,0,0]]);   // sensor spike at the tip
  });
  // The dorsal spine: a raised wedge running most of the length, a low bridge blister aft on it.
  mark(C.w,()=>{
    const sp=(x,w,h)=>[[x,.74,-w],[x,.74+h,-w*.45],[x,.74+h,w*.45],[x,.74,w]];
    m.loft([sp(-6.4,.55,.38),sp(-1.0,.55,.38),sp(3.4,.3,.2),sp(5.6,.06,.04)],true,true);
    box(-5.7,1.1,-.38,-4.3,1.36,.38);
  });
  mark(C.c,()=>{line([[-5.69,1.25,-.381],[-4.31,1.25,-.381]]);line([[-5.69,1.25,.381],[-4.31,1.25,.381]]);line([[-4.29,1.25,-.38],[-4.29,1.25,.38]])});
  // Engine nacelles on pylons either side of the stern, and the main engine block.
  const ringX=(x,cy,cz,r,n,rot=0)=>Array.from({length:n},(_,i)=>{const t=2*PI*i/n+rot;return[x,cy+Math.sin(t)*r,cz+Math.cos(t)*r]});
  mark(C.w,()=>{for(const s of[-1,1]){const z=s*2.35;
    m.loft([ringX(-2.4,-.15,z,.08,8,PI/8),ringX(-2.9,-.15,z,.44,8,PI/8),ringX(-7.2,-.15,z,.48,8,PI/8),ringX(-7.5,-.15,z,.4,8,PI/8)],true,false);
    m.beam([-4.2,-.15,s*1.6],[-4.2,-.15,s*1.95],.9,.14);m.beam([-6.2,-.15,s*1.6],[-6.2,-.15,s*1.95],.7,.14)}});
  mark(C.c,()=>{for(const s of[-1,1])m.loft([ringX(-7.5,-.15,s*2.35,.36,10),ringX(-7.85,-.15,s*2.35,.42,10)],false,false);
    for(const[cy,cz]of[[-.35,-.55],[-.35,.55],[.3,0]])m.loft([ringX(-7.0,cy,cz,.26,10),ringX(-7.4,cy,cz,.32,10)],false,false)});
  // Gun blisters: twin turrets along the spine's shoulders, and under the belly.
  const blister=(x,y,z,flip=1,R=.34,len=1.5)=>{
    mark(C.w,()=>m.loft([[0,1],[.22,.92],[.4,.6],[.48,.2]].map(([dy,k])=>m.ringXZ(x,y+dy*flip*R,z,R*k,R*k,10)),false,true));
    mark(C.c,()=>{for(const dz of[-.1,.1])m.beam([x+R*.4,y+.25*R*flip,z+dz],[x+R*.4+len,y+.25*R*flip,z+dz],.06,.06)});
  };
  for(const s of[-1,1])for(const x of[-2.6,-.2,2.2])blister(x,.75,s*.9);
  for(const x of[-3.2,.6])blister(x,-1.1,0,-1,.4,1.6);
  // The docking panel in the port flank: recessed frame, the standard terminal and hatch.
  mark(C.w,()=>{rect(RES_DOCK_X-.42,-.95,RES_DOCK_X+.42,.42,-1.606);rect(RES_DOCK_X-.48,-1.0,RES_DOCK_X+.48,.47,-1.604);box(RES_DOCK_X-.32,-.18,-1.785,RES_DOCK_X+.32,.31,-1.615)});
  mark(C.c,()=>{rect(RES_DOCK_X-.23,-.08,RES_DOCK_X+.23,.21,-1.797);rect(RES_DOCK_X-.16,-.83,RES_DOCK_X+.16,-.61,-1.625);rect(RES_DOCK_X-.17,-.84,RES_DOCK_X+.17,-.60,-1.62)});
  mark(C.y,()=>{for(let x=RES_DOCK_X-.36;x<RES_DOCK_X+.3;x+=.12)line([[x,-.92,-1.612],[x+.06,-.86,-1.612],[x+.12,-.92,-1.612]])});
  // The running lights.
  // v3054 (Dave: the logo is taller than the surface it is painted on): flat on the top armour
  // plate, on the port side of the spine, reading forward. Drawn upright, then laid down.
  mark(C.w,()=>{const n0=m.v.length;surfaceLogoEdges(m,'security',.5,0,0,0);
    for(let i=n0;i<m.v.length;i++){const[x,y]=m.v[i];m.v[i]=[-3.4+y,.752,-.9+x]}});
  mark(C.r,()=>{line([[5.4,.06,-.47],[5.7,.05,-.4]]);line([[-7.3,-.15,-2.84],[-7.3,.05,-2.84]])});
  mark(C.g,()=>{line([[5.4,.06,.47],[5.7,.05,.4]]);line([[-7.3,-.15,2.84],[-7.3,.05,2.84]])});
  const edgeColors=m.e.map((_,i)=>{for(const[a,b,c]of cols)if(i>=a&&i<b)return c;return C.w});
  return{name:'OSD Battlecruiser Resolute',v:m.v,e:m.e,faces:m.faces,edgeColors}
}
globalThis.buildResoluteMesh=buildResoluteMesh;


D.fort=function(){return this.stage?.facility==='osd'};
const baseGeo=D.geo;D.geo=function(){return this.fort()?FORT_GEO:(this.cruiser()?RESOLUTE_GEO:baseGeo.call(this))};
const basePrepare=D.prepare;
D.prepare=function(stage){const r=basePrepare.call(this,stage);if(this.cruiser())this.mesh=buildResoluteMesh();if(this.fort()){this.mesh=buildOsdFortMesh();this.scanT=0;this.scanDone=false;this.violations=0;this.laneOk=false;this.safeCD=0;this.lastKick=0;this.lastMissiles=0}return r};
const baseName=D.facilityName;D.facilityName=function(){return this.fort()?'OSD PICKET FORT':baseName.call(this)};
const baseShort=D.shortName;D.shortName=function(){return this.fort()?'PICKET FORT':baseShort.call(this)};
const baseAuto=D.autopilotActive;D.autopilotActive=function(){return baseAuto.call(this)||!!(this.active&&this.fort()&&(this.state==='securityScan'||this.state==='scanCleared'))};
// The fort holds the drone in the scan box first. Only a cleared drone gets the hatch or uplink.
const baseApproach=D.updateTerminalApproach;
D.updateTerminalApproach=function(dt){
  if(!this.fort())return baseApproach.call(this,dt);
  const stop=this.terminalStopPoint(),terminal=this.terminalPoint();if(!stop||!terminal)return;
  const auto=this.flyLane(dt,terminal,stop,52);   // v3044: out on the lane's axis first, then straight in
  if(auto.arrived){this.state='securityScan';this.stateT=0;this.scanT=0;this.scanSecs=3.0+1.3*Math.min(3,this.violations||0);
    say(this.violations?'EXTENDED INSPECTION · HOLD STILL':'SECURITY SCAN · HOLD STILL',.7);if(audio.hasVoice?.('holdForSecurityScan'))audio.playVoice('holdForSecurityScan',{once:false,priority:true})}
};
// v3045 (Dave: I was able to fly sideways through the cage). The fort is solid when the drone is
// flown by hand: the keep, the four bastions and the inspection lane's cage, whose sides, roof
// and floor can only be entered through its mouth. A hit puts the drone back where it was, costs
// a shield (as the plains stacks do) and says to use the lane.
D.fortLocal=function(){const d=this.depot;if(!d)return null;const rel=[shipX-d.x,shipY-d.y,-d.z],ax=[rotate([1,0,0],d.rot),rotate([0,1,0],d.rot),rotate([0,0,1],d.rot)];return ax.map(a=>(rel[0]*a[0]+rel[1]*a[1]+rel[2]*a[2])/d.s)};
const M=.06;   // the drone's own size, in fort units
const inLaneBox=L=>Math.abs(L[0])<LANE_X+M&&L[1]>LANE_Y0-M&&L[1]<LANE_Y1+M&&L[2]>ARCHES[2]&&L[2]<FACE;
// v3047: pushed out to the surface by the shortest way (so the drone slides and can turn away),
// as at every station. The cage: entered other than through its mouth, the drone is pushed back
// out of the nearest side, roof or floor.
D.fortPush=function(L,prev){
  const solids=[{cyl:[0,0],r:1.0,y0:-1.35,y1:1.15},...[[-1.75,-.2],[1.75,-.2],[-1.3,1.45],[1.3,1.45]].map(([x,z])=>({cyl:[x,z],r:.4,y0:-.9,y1:1.12}))];
  let best=null;for(const s of solids){const p=solidPush(s,L,M);if(p&&(!best||v3len(p)<v3len(best)))best=p}
  // The cage: the drone may be inside it only if it came in through the mouth (laneOk, kept
  // while it stays inside). Otherwise it is pushed out of the nearest side, roof or floor, on
  // top of any push off the keep (sliding along the keep face must not take it in sideways).
  const inside=inLaneBox(L);
  if(inside&&!this.laneOk&&prev&&!inLaneBox(prev)&&prev[2]<=ARCHES[2]+.02&&Math.abs(prev[0])<LANE_X&&prev[1]>LANE_Y0&&prev[1]<LANE_Y1)this.laneOk=true;
  if(!inside)this.laneOk=false;
  if(inside&&!this.laneOk){
    const out=[LANE_X+M-Math.abs(L[0]),L[1]-(LANE_Y0-M),(LANE_Y1+M)-L[1]],i=out.indexOf(Math.min(...out));
    const cage=i===0?[Math.sign(L[0]||1)*out[0],0,0]:(i===1?[0,-out[1],0]:[0,out[2],0]);
    best=best?v3add(best,cage):cage}
  return best
};
D.fortSolidHit=function(L,prev){return!!this.fortPush(L,prev)};
D.fortCollide=function(){
  const L=this.fortLocal();if(!L)return;const prev=this.fortPrev;
  const push=this.fortPush(L,prev);if(!push){this.fortPrev=L;this.fortFree=(this.fortFree||0)+1;return}
  moveOutOfSolid(this.depot,push,d=>this.shiftDepot(d));this.fortPrev=this.fortLocal();
  shake=Math.max(shake||0,3);
  if((this.fortFree??99)>12){this.fortFree=0;damage('STRUCTURE');say('PICKET CONTROL · USE THE LANE',1.2);if(audio.hasVoice?.('picketControlUseTheLane'))audio.playVoice('picketControlUseTheLane',{once:false,priority:true})}
  this.fortFree=0
};
const baseUpdate=D.update;
D.update=function(dt){
  if(!this.fort())return baseUpdate.call(this,dt);
  if(!this.active||mode!=='play')return;
  if(this.state==='approach'||this.state==='terminalNav')this.fortCollide();else this.fortPrev=null;
  // Weapons safe within the fort's zone, on the way in: each shot or missile there is logged.
  if(this.state==='approach'||this.state==='terminalNav'){
    this.safeCD=Math.max(0,(this.safeCD||0)-dt);
    const fired=(playerGunKick||0)>(this.lastKick||0)+.05||playerMissiles.length>(this.lastMissiles||0);
    if(fired&&this.distanceTo(this.depotNavPoint())<340&&this.safeCD<=0){this.violations=(this.violations||0)+1;this.safeCD=3.5;
      say('PICKET CONTROL · WEAPONS SAFE',1.2);if(audio.hasVoice?.('weaponsSafeNearThePicket'))audio.playVoice('weaponsSafeNearThePicket',{once:false,priority:true})}
  }
  this.lastKick=playerGunKick||0;this.lastMissiles=playerMissiles.length;
  if(this.state==='securityScan'){this.t+=dt;this.stateT+=dt;this.navPulse+=dt;this.scanT+=dt;
    if(this.scanT>=this.scanSecs){this.state='scanCleared';this.stateT=0;SoundFX.objectiveComplete();
      const cargo=this.cargoMode();say(cargo?'CLEARED · EVIDENCE HATCH OPENING':'CLEARED · UPLINK OPEN',.75);
      const v=cargo?'scanClearEvidenceHatchOpen':'scanClearUplinkOpen';if(audio.hasVoice?.(v))audio.playVoice(v,{once:false,priority:true})}
    return}
  if(this.state==='scanCleared'){this.t+=dt;this.stateT+=dt;this.navPulse+=dt;
    if(this.stateT>.9){if(this.cargoMode()){this.state='hatchOpen';this.stateT=0}else this.beginTransfer()}
    return}
  // v3044: in the nav leg only the lane mouth marker hands over, so the drone never cuts in
  // from the side through the gantry.
  if(this.state==='terminalNav'){this.t+=dt;this.stateT+=dt;this.navPulse+=dt;this.moveWithPlayer(dt);if(this.laneCapture())this.beginTerminalApproach();return}
  // The picket control call, once the fort is close, says how it works here.
  const was=this.state;baseUpdate.call(this,dt);
  if(was==='approach'&&this.state==='terminalNav'){say('PICKET CONTROL · ENTER THE INSPECTION LANE · WEAPONS SAFE',1.6);if(audio.hasVoice?.('picketEnterTheInspectionLane'))audio.playVoice('picketEnterTheInspectionLane',{once:false,priority:true})}
};
const baseHud=D.hudRight;
D.hudRight=function(){
  if(this.active&&this.fort()){
    if(this.state==='securityScan')return`${this.violations?'EXTENDED INSPECTION':'SECURITY SCAN'} ${Math.round(clamp(this.scanT/this.scanSecs,0,1)*100)}%`;
    if(this.state==='scanCleared')return'CLEARED';
    if(this.state==='terminalNav')return`INSPECTION LANE ${Math.round(this.distanceTo(this.terminalStagePoint()))}`;
  }
  return baseHud.call(this)
};
const baseMarker=D.markerTarget;
D.markerTarget=function(){
  if(this.fort()&&this.state==='terminalNav')return{point:this.terminalStagePoint(),label:'INSPECTION LANE',size:13,grow:true,growRange:120,maxSize:22};
  return baseMarker.call(this)
};

// ---------- drawing ----------
D.fortLocalProj=function(p){const w=this.localToWorld(p);return w?proj(w):null};
// Searchlights: a cone of light lines from each front bastion, sweeping slowly over the approach.
D.drawSearchlights=function(){
  const t=this.t||0;
  LIGHTS.forEach(([x,y,z],i)=>{
    const a=Math.sin(t*.45+i*2.1)*.7+(i?.35:-.35),e=-.18+Math.sin(t*.31+i)*.12,L=3.4,dir=[Math.sin(a)*Math.cos(e),Math.sin(e),-Math.cos(a)*Math.cos(e)];
    const tip=[x+dir[0]*L,y+dir[1]*L,z+dir[2]*L],o=this.fortLocalProj([x,y,z]);if(!o)return;
    const up=[0,1,0],side=v3norm([dir[1]*up[2]-dir[2]*up[1],dir[2]*up[0]-dir[0]*up[2],dir[0]*up[1]-dir[1]*up[0]]),up2=[side[1]*dir[2]-side[2]*dir[1],side[2]*dir[0]-side[0]*dir[2],side[0]*dir[1]-side[1]*dir[0]],r=.42;
    const ring=Array.from({length:10},(_,k)=>{const q=2*Math.PI*k/10;return this.fortLocalProj([tip[0]+(side[0]*Math.cos(q)+up2[0]*Math.sin(q))*r,tip[1]+(side[1]*Math.cos(q)+up2[1]*Math.sin(q))*r,tip[2]+(side[2]*Math.cos(q)+up2[2]*Math.sin(q))*r])});
    if(ring.some(p=>!p))return;
    for(const k of[0,5])line(o.x,o.y,ring[k].x,ring[k].y,C.w,1,.32);
    for(let k=0;k<10;k++)line(ring[k].x,ring[k].y,ring[(k+1)%10].x,ring[(k+1)%10].y,C.w,1,.26)
  })
};
// The scan: the arches round the scan box light up in turn and a plane of cyan light sweeps
// back and forth through the drone.
D.drawScan=function(){
  if(this.state!=='securityScan')return;const u=clamp(this.scanT/this.scanSecs,0,1),sweep=.5-.5*Math.cos(this.scanT*2.4);
  const z=lerp(ARCHES[1]+.04,ARCHES[0]-.04,sweep),w=LANE_X,y0=LANE_Y0,y1=LANE_Y1;
  const q=[[-w,y0,z],[w,y0,z],[w,y1,z],[-w,y1,z]].map(p=>this.fortLocalProj(p));
  if(q.every(Boolean)){for(let k=0;k<4;k++)line(q[k].x,q[k].y,q[(k+1)%4].x,q[(k+1)%4].y,C.c,1.4,.9);
    for(let k=1;k<6;k++){const yy=lerp(y0,y1,k/6),a=this.fortLocalProj([-w,yy,z]),b=this.fortLocalProj([w,yy,z]);if(a&&b)line(a.x,a.y,b.x,b.y,C.c,1,.35)}}
  for(const[i,az]of[[0,ARCHES[0]],[1,ARCHES[1]]]){const on=Math.sin(this.scanT*7+i*Math.PI)>0;if(!on)continue;const ww=LANE_X+.05,a0=LANE_Y0-.05,a1=LANE_Y1+.05;
    const r=[[-ww,a0,az],[ww,a0,az],[ww,a1,az],[-ww,a1,az]].map(p=>this.fortLocalProj(p));if(r.every(Boolean))for(let k=0;k<4;k++)line(r[k].x,r[k].y,r[(k+1)%4].x,r[(k+1)%4].y,C.c,2,.95)}
};
// Patrol drones circle the fort, each in the scene at its own depth.
D.appendPatrols=function(scene){
  if(!this.depot)return;const t=this.t||0;
  for(let i=0;i<3;i++){
    const a=t*.16+i*2.09,r=3.3+i*.35,y=.25+Math.sin(t*.4+i)*.35,lp=[Math.cos(a)*r,y,Math.sin(a)*r],w=this.localToWorld(lp);if(!w)continue;
    const q=camPoint(w);if(!(q[2]>.3))continue;
    // nose along the orbit, in world terms (the fort's own turn added)
    const yaw=-a+(this.depot.rot?.[1]||0);
    scene.push({z:q[2],draw:()=>drawMesh({type:'fortPatrol',x:w[0],y:w[1],z:w[2],s:this.depot.s*.11,rot:[0,yaw,0]},fortDroneMesh(),C.c,.9)})
  }
};
const baseAppend=D.appendScene;
D.appendScene=function(scene){
  if(!this.fort())return baseAppend.call(this,scene);
  if(!this.active||!this.depot||this.state==='complete'||!this.mesh)return;const d=this.meshDepth();if(d==null)return;
  scene.push({z:d,draw:()=>{drawMesh(this.depot,this.mesh,C.w,.96);this.drawTerminalDisplay();this.drawHatch();this.drawTransfer();this.drawSearchlights();this.drawScan()}});
  this.appendPatrols(scene)
};
})();
