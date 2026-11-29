'use strict';
// v3061 JACKAL FENCE (Dave: the Customs Run achieved nothing, what is it for; tractor it off to a
// fence). The Customs Run ends with the unscanned case handed to a Red Jackal fence, the buyer who
// pays for goods with no Customs record.
// v3064 (Dave: I flew straight into the Jackal ship; it wasn't a standard ship design like pirates
// have; a fence would not have a Jackals advert on the outside; I should have got within a certain
// range, deposited it into space, and then the Jackal beams it on board). She is a standard fighter
// hull, the same designs the pirates fly, with no markings, holding station broadside on. There is
// no docking and no autopilot run at her. Fly within range with her on screen and the drone brakes
// and turns so she sits up to one side. Its tractor beam puts the case out into space ahead and
// lets go, the case floats free a moment, then her beam reaches out and pulls it aboard. She
// leaves, and the drone turns for home.
// The same FreeTradersDepotController carries the stage (stage.facility 'fence').
(()=>{
const D=FreeTradersDepotController.prototype;
const RANGE=60;                 // how close the drone must be to release the case
const DROP=[0,-.3,12];          // where the case is put out into space (camera space)
const BRAKE=1.4;                // seconds to brake and turn her into view
const MOVE_STATES=['fenceBrake','cargoTransfer','fenceLeave','terminalTurn','terminalClear'];
const smooth=t=>t*t*(3-2*t);

D.fence=function(){return this.stage?.facility==='fence'};
const baseBegin=D.begin;
D.begin=function(stage=this.stage){
  const r=baseBegin.call(this,stage);
  if(this.fence()&&this.depot){
    // A standard fighter hull, the same designs the pirates fly, at the size fighters are drawn.
    this.mesh=pickEnemyFighterMesh();this.depot.s=1.05;this.state='fenceSeek';this.leaveT=0;this.floatSpin=0;
    this.fenceRadius=Math.max(1.5,...this.mesh.v.map(v=>Math.hypot(v[0],v[1],v[2])))*this.depot.s;
    this.faceBroadside(1);
    say('JACKAL FENCE AHEAD',.82);if(audio?.hasVoice?.('fenceAhead'))audio.playVoice('fenceAhead',{once:false,priority:false})
  }
  return r
};
const baseName=D.facilityName;D.facilityName=function(){return this.fence()?'JACKAL FENCE':baseName.call(this)};
const baseShort=D.shortName;D.shortName=function(){return this.fence()?'FENCE':baseShort.call(this)};
// Her heading: across the line from the drone, so she shows her side. Eased round, k = how far.
D.faceBroadside=function(k){
  const d=this.depot;if(!d)return;const to=v3norm([shipX-d.x,shipY-d.y,-d.z]),up=Math.abs(to[1])>.95?[1,0,0]:[0,1,0];
  const dir=v3norm(v3cross(to,up)),yaw=Math.atan2(-dir[0],-dir[2]),pitch=Math.atan2(dir[1],Math.hypot(dir[0],dir[2]));
  this.fenceDir=dir;
  let dy=yaw-d.rot[1];while(dy>Math.PI)dy-=2*Math.PI;while(dy<-Math.PI)dy+=2*Math.PI;
  d.rot=[lerp(d.rot[0],pitch,k),d.rot[1]+dy*k,lerp(d.rot[2],0,k)]
};
D.fencePos=function(){const d=this.depot;return d?[d.x,d.y,d.z]:null};
D.stationSolids=(base=>function(){return this.fence()?[{sphere:[0,0,0],r:(this.fenceRadius||2)/(this.depot?.s||1)}]:base.call(this)})(D.stationSolids);
// On screen, well inside the edges: the drone only lets go when she can be seen.
D.fenceInView=function(){
  const p=this.fencePos(),q=p&&camPoint(p);if(!q||q[2]<5)return false;const s=proj(p);
  return !!s&&s.x>W*.1&&s.x<W*.9&&s.y>viewH*.1&&s.y<viewH*.85
};
D.fenceDistance=function(){return this.distanceTo(this.fencePos())};
const baseAuto=D.autopilotActive;
D.autopilotActive=function(){return this.fence()?!!(this.active&&MOVE_STATES.includes(this.state)):baseAuto.call(this)};

// ---------- update ----------
const baseUpdate=D.update;
D.update=function(dt){
  if(!this.fence())return baseUpdate.call(this,dt);
  if(!this.active||mode!=='play'||!this.depot)return;
  this.t+=dt;this.stateT+=dt;
  if(this.state==='fenceSeek'){
    this.moveWithPlayer(dt);this.stationCollide();this.faceBroadside(1-Math.exp(-dt*.8));
    if(this.fenceDistance()<RANGE&&this.fenceInView())this.beginFenceBrake();
    return
  }
  if(this.state==='fenceBrake'){
    // coast to a stop and turn so she sits up and to one side of the view
    ensureSpaceOrientation();const k=1-smooth(clamp(this.stateT/BRAKE,0,1)),sp=OPEN_SPACE_CRUISE*k*dt;this.shiftDepot([spaceForward[0]*sp,spaceForward[1]*sp,spaceForward[2]*sp]);
    this.alignTo(this.fenceLook,dt,1.1);
    if(this.stateT>=BRAKE){this.state='cargoTransfer';this.stateT=0;this.cargoT=0;this.floatSpin=0;
      this.dropPoint=cameraPointToWorld(DROP);this.cargoBasis=[cameraVectorToWorld([1,0,0]),cameraVectorToWorld([0,1,0]),cameraVectorToWorld([0,0,1])];
      this.spinAxis=v3norm(cameraVectorToWorld([.35,1,.2]));say('RELEASING THE CASE',.72)}
    return
  }
  if(this.state==='cargoTransfer'){
    this.cargoT+=dt;const p=this.fenceP();if(p>.32)this.floatSpin+=dt*.9;
    if(p>=1){this.state='fenceLeave';this.stateT=0;this.leaveT=0;SoundFX.objectiveComplete();
      const cv=this.stage?.completeVoice;audio.playVoice(cv&&audio.hasVoice?.(cv)?cv:'deliveryComplete',{once:false,priority:true});say('CASE ON BOARD',.8)}
    return
  }
  if(this.state==='fenceLeave'){this.fenceDepart(dt);if(this.stateT>=1.8)this.beginTurn();return}
  const leaving=this.state==='terminalTurn'||this.state==='terminalClear';
  baseUpdate.call(this,dt);
  if(leaving)this.fenceDepart(dt)
};
D.beginFenceBrake=function(){
  ensureSpaceOrientation();const p=this.fencePos(),d=this.fenceDistance();
  // look below and to the left of her, so she ends up above and right of the drop point
  this.fenceLook=[p[0]-spaceRight[0]*d*.2-spaceUp[0]*d*.14,p[1]-spaceRight[1]*d*.2-spaceUp[1]*d*.14,p[2]-spaceRight[2]*d*.2-spaceUp[2]*d*.14];
  this.state='fenceBrake';this.stateT=0;this.turnRate=0;inputX=inputY=aimX=aimY=0;spaceYawVel=spacePitchVel=0;laserBurstRemaining=0;endLaserTrigger();
  say('IN RANGE · HOLDING',.7);if(audio?.hasVoice?.('fenceRelease'))audio.playVoice('fenceRelease',{once:false,priority:false})
};
// She flies off along her heading, faster and faster.
D.fenceDepart=function(dt){
  const d=this.depot,dir=this.fenceDir;if(!d||!dir)return;this.leaveT+=dt;const sp=(3+45*this.leaveT*this.leaveT)*dt;
  d.x+=dir[0]*sp;d.y+=dir[1]*sp;d.z+=dir[2]*sp
};
// Transfer progress, linear, 0 to 1.
D.fenceP=function(){return clamp(this.cargoT/Math.max(2,Number(this.stage?.transferSeconds)||4.8),0,1)};
D.cargoProgress=(base=>function(){return this.fence()?this.fenceP():base.call(this)})(D.cargoProgress);

// ---------- HUD ----------
const baseMarker=D.markerTarget;
D.markerTarget=function(){
  if(!this.fence())return baseMarker.call(this);
  return this.state==='fenceSeek'?{point:this.fencePos(),label:'FENCE',size:13,grow:true,growRange:120,maxSize:20}:null
};
const baseHudRight=D.hudRight;
D.hudRight=function(){
  if(!this.fence()||!this.active)return baseHudRight.call(this);
  if(this.state==='fenceSeek'){const d=Math.round(this.fenceDistance());return d<RANGE?'FACE THE FENCE':`FENCE ${d} · RANGE ${RANGE}`}
  if(this.state==='fenceBrake')return'HOLDING FOR THE FENCE';
  if(this.state==='cargoTransfer'){const p=this.fenceP();return p<.4?'RELEASING THE CASE':p<.6?'CASE IN OPEN SPACE':'FENCE TAKING THE CASE'}
  if(this.state==='fenceLeave')return'CASE ON BOARD';
  if(this.state==='terminalClear')return'FENCE LEAVING';
  return baseHudRight.call(this)
};

// ---------- drawing ----------
// The case: out on the drone's beam to the drop point, let go to float free and turn slowly, then
// pulled aboard her on her own beam.
D.drawFenceCase=function(){
  if(this.state!=='cargoTransfer'||!this.dropPoint)return;
  const p=this.fenceP(),her=this.fencePos(),origin=cameraPointToWorld([0,-.34,1.05]),drop=this.dropPoint;
  const L=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)];
  // drifting a little towards her once it is let go
  const free=L(drop,her,.03*clamp((p-.32)/.28,0,1));
  const w=p<.32?L(origin,drop,smooth(p/.32)):p<.6?free:L(free,her,Math.pow((p-.6)/.4,1.6));
  if(p>.985)return;const cp=proj(w);if(!cp)return;
  if(p<.4)drawTractorBeam(cp,this.cargoT,{alpha:p<.32?1:clamp((.4-p)/.08,0,1)});
  if(p>.52){const hs=proj(her);if(hs)drawTractorBeam(cp,this.cargoT,{from:hs,inbound:true,alpha:clamp((p-.52)/.08,0,1)})}
  let b=this.cargoBasis;if(this.floatSpin&&this.spinAxis)b=b.map(v=>rotateAroundAxis(v,this.spinAxis,this.floatSpin));
  const sx=.51,sy=.11,sz=.35,mesh={v:courierFixtureBoxMesh.v.map(v=>{const lx=v[0]*sx,ly=v[1]*sy,lz=v[2]*sz;return[b[0][0]*lx+b[1][0]*ly+b[2][0]*lz,b[0][1]*lx+b[1][1]*ly+b[2][1]*lz,b[0][2]*lx+b[1][2]*ly+b[2][2]*lz]}),e:courierFixtureBoxMesh.e,faces:courierFixtureBoxMesh.faces};
  drawMesh({type:'depotCargo',x:w[0],y:w[1],z:w[2],s:1,mx:1,my:1,mz:1,rot:[0,0,0]},mesh,C.c,.98)
};
const baseAppend=D.appendScene;
D.appendScene=function(scene){
  if(!this.fence())return baseAppend.call(this,scene);
  if(!this.active||!this.depot||this.state==='complete'||!this.mesh)return;
  const q=camPoint(this.fencePos());if(q[2]>.3)scene.push({z:q[2],draw:()=>drawMesh(this.depot,this.mesh,C.w,.95)});
  if(this.state==='cargoTransfer')scene.push({z:.5,draw:()=>this.drawFenceCase()})
};
})();
