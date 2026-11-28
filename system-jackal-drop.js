'use strict';
// v3043 RED JACKAL DEAD DROP (Dave: organisations should have their own depots, distinct to the
// business). Jackal deliveries no longer end at the Free Traders depot. There is no depot at all:
// a quiet locker in a derelict freighter, somewhere nobody looks.
// v3054 (Dave: the derelict is very lacklustre; the lights-out thing is confusing, is it
// necessary). No lights out, no patrol cutter, no searchlight: the drop is approached like any
// other station, with the standard terminal and cargo hatch. What sets it apart is the wreck:
//   a long freighter broken in two, its stern section plated and dead (a gash in its side, a
//   gutted bridge with empty window frames, a bent mast, burnt-out engine bells, one knocked
//   askew), the middle stripped to bare ribs and deck frames with cables hanging out of it, the
//   bow section torn off and drifting a little apart at an angle, and a field of debris (plates,
//   beams, crates) tumbling slowly round it. Now and then the torn edges spark.
//   The locker is a battered cargo container wedged in the broken middle, sticking out of the
//   port side, with the terminal and hatch on its face and one red telltale blinking.
// The same FreeTradersDepotController flies it (stage.facility 'jackals').
(()=>{
const D=FreeTradersDepotController.prototype;
const HULL_R=.55,CF=-.95;   // the container's outer face
// Same layout as the depot's (terminal housing .64 wide standing .17 proud, screen .44 by .27,
// hatch .30 by .20 below it), on the container's face.
const DROP_GEO=Object.freeze({terminal:[0,.065,CF-.2],hatch:[0,-.72,CF-.01],rest:[0,-.73,CF+.07],nav:[0,0,-3.4],marker:[0,1.1,CF],
  display:{z:CF-.189,left:-.22,right:.22,bottom:-.07,top:.20},door:{x0:-.15,x1:.15,y0:-.82,y1:-.62,z:CF-.007,back:CF+.12}});
// The bow section's drift: turned, rolled and set a little apart from the rest.
const BOW_YAW=.2,BOW_ROLL=.3,BOW_OFF=[.25,.22,.18];

function buildJackalHulkMesh(){
  const m=gaBuilder(true),PI=Math.PI,line=(p,c)=>gaLine(m,p,c),cols=[];
  const mark=(col,fn)=>{const a=m.e.length;fn();cols.push([a,m.e.length,col])};
  const box=(x0,y0,z0,x1,y1,z1)=>m.box([(x0+x1)/2,(y0+y1)/2,(z0+z1)/2],[x1-x0,y1-y0,z1-z0]);
  const rect=(x0,y0,x1,y1,z)=>line([[x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z]],true);
  // an octagonal hull ring; jag roughens it into a torn edge (deterministic)
  const ring=(x,r,k=1,jag=0)=>Array.from({length:8},(_,i)=>{const t=2*PI*i/8+PI/8,j=jag?(1+((i*37)%5-2)*jag):1;return[x+(jag?((i*13)%3-1)*.14:0),Math.sin(t)*r*k*j,Math.cos(t)*r*j]});
  // --- stern section: plated, dead
  mark(C.w,()=>{
    m.loft([ring(-3.45,HULL_R*.7,.62),ring(-3.2,HULL_R,.95),ring(-1.05,HULL_R,.95,.1)],true,false);
    // plating seams
    for(const x of[-2.85,-2.3,-1.7])line(ring(x,HULL_R*1.01,.95).map(p=>p),true);
    for(const i of[1,3,5,7]){const t=2*PI*i/8+PI/8;line([[-3.2,Math.sin(t)*HULL_R*.96,Math.cos(t)*HULL_R*1.01],[-1.15,Math.sin(t)*HULL_R*.96,Math.cos(t)*HULL_R*1.01]])}
    // gutted bridge: a block, its window band an empty frame, the mast bent over
    box(-2.95,.5,-.32,-2.2,.82,.32);rect(-2.9,.62,-2.25,.75,-.325);for(const x of[-2.75,-2.6,-2.45])line([[x,.62,-.326],[x,.75,-.326]]);
    line([[-2.6,.82,0],[-2.45,1.25,.05],[-2.12,1.4,.22],[-1.95,1.32,.3]]);line([[-2.48,1.12,.04],[-2.3,1.06,.16]]);
  });
  // a gash torn in the port side of the stern (an outline, dark inside)
  mark(C.r,()=>line([[-2.55,-.1,-.565],[-2.35,.12,-.565],[-2.1,-.02,-.565],[-1.92,.15,-.565],[-1.82,-.2,-.565],[-2.05,-.34,-.565],[-2.3,-.24,-.565],[-2.5,-.38,-.565]],true));
  // burnt-out engine bells at the stern, one knocked askew
  const ringX=(x,cy,cz,r,n)=>Array.from({length:n},(_,i)=>{const t=2*PI*i/n;return[x,cy+Math.sin(t)*r,cz+Math.cos(t)*r]});
  mark(C.w,()=>{for(const[cy,cz,sk]of[[.15,-.22,0],[.15,.22,0],[-.25,0,.12]]){const a=ringX(-3.45,cy,cz,.12,8),b=ringX(-3.75,cy+sk,cz+sk*.6,.2,8);m.loft([a,b],false,false)}});
  // --- the broken middle: bare ribs, deck frames, two longerons, cables hanging out
  mark(C.o,()=>{
    for(let x=-1.0;x<=.85;x+=.26)line(ring(x,HULL_R*.98,.95),true);
    for(const i of[1,5]){const t=2*PI*i/8+PI/8;line([[-1.05,Math.sin(t)*HULL_R*.93,Math.cos(t)*HULL_R*.98],[.85,Math.sin(t)*HULL_R*.93,Math.cos(t)*HULL_R*.98]])}
    for(const y of[-.22,.2])line([[-1.0,y,-.45],[.85,y,-.45],[.85,y,.45],[-1.0,y,.45]],true);   // deck frames
  });
  mark(C.w,()=>{
    // cables sagging out of the open ribs
    const cable=(x0,z0,x1,z1,sag)=>{const pts=[];for(let k=0;k<=8;k++){const t=k/8;pts.push([lerp(x0,x1,t),.48-Math.sin(t*PI)*sag,lerp(z0,z1,t)])}line(pts)};
    cable(-.8,.3,-.2,.62,.55);cable(.1,.35,.7,.58,.75);cable(-.4,-.2,.3,-.6,.4);
    line([[.55,-.5,.3],[.62,-.95,.42],[.58,-1.2,.5]]);   // one torn loose, trailing down
  });
  // the container wedged in the broken middle, sticking out of the port side: the drop locker
  mark(C.w,()=>box(-.6,-.92,CF,.6,.42,-.12));
  mark(C.w,()=>{for(const x of[-.45,-.3,.3,.45])line([[x,-.9,CF-.003],[x,.4,CF-.003]])});   // corrugation either side
  // the standard terminal and cargo hatch on its face, and a red telltale
  mark(C.w,()=>box(-.32,-.18,CF-.17,.32,.31,CF));
  mark(C.c,()=>{rect(-.23,-.08,.23,.21,CF-.182);rect(-.16,-.83,.16,-.61,CF-.005);rect(-.17,-.84,.17,-.60,CF-.003)});
  // --- the bow section, torn off and drifting a little apart, turned and rolled
  const bowFrom=m.v.length,bowEdges=m.e.length;
  mark(C.w,()=>{
    m.loft([ring(1.2,HULL_R,.95,.13),ring(1.45,HULL_R,.95),ring(3.0,HULL_R,.95),ring(3.55,HULL_R*.55,.8),ring(3.85,HULL_R*.12,.6)],false,true);
    for(const x of[1.9,2.5])line(ring(x,HULL_R*1.01,.95),true);
  });
  mark(C.o,()=>{line(ring(1.25,HULL_R*.96,.95),true);line(ring(1.32,HULL_R*.9,.95),true)});
  // set the bow pieces apart: rotate about its torn end, then offset
  {const cy=Math.cos(BOW_YAW),sy=Math.sin(BOW_YAW),cr=Math.cos(BOW_ROLL),sr=Math.sin(BOW_ROLL),px=1.2;
    for(let i=bowFrom;i<m.v.length;i++){let[x,y,z]=m.v[i];x-=px;
      const y1=y*cr-z*sr,z1=y*sr+z*cr;   // roll about the hull axis
      const x2=x*cy-z1*sy,z2=x*sy+z1*cy; // yaw
      m.v[i]=[x2+px+BOW_OFF[0],y1+BOW_OFF[1],z2+BOW_OFF[2]]}}
  const edgeColors=m.e.map((_,i)=>{for(const[a,b,c]of cols)if(i>=a&&i<b)return c;return C.w});
  return{name:'Derelict freighter (Jackal dead drop)',v:m.v,e:m.e,faces:m.faces,edgeColors}
}
// Debris: plates, bent beams and crates, each tumbling on its own slow orbit round the wreck.
let debrisCache=null;
const debrisMeshes=()=>debrisCache||(debrisCache=(()=>{
  const plate=(()=>{const m=gaBuilder(true);m.loft([[[-.5,0,-.3],[.4,0,-.4],[.55,0,.25],[-.2,0,.45]],[[-.5,.06,-.3],[.4,.06,-.4],[.55,.06,.25],[-.2,.06,.45]]],true,true);return{v:m.v,e:m.e,faces:m.faces}})();
  const beam=(()=>{const m=gaBuilder(true);m.beam([-.6,0,0],[0,0,0],.08,.08);m.beam([0,0,0],[.45,.25,0],.08,.08);return{v:m.v,e:m.e,faces:m.faces}})();
  const crate=(()=>{const m=gaBuilder(true);m.box([0,0,0],[.45,.3,.3]);return{v:m.v,e:m.e,faces:m.faces}})();
  return[plate,beam,crate]
})());
const DEBRIS=Array.from({length:16},(_,i)=>{const r=(k)=>((Math.sin(i*12.9898+k*78.233)*43758.5453)%1+1)%1;
  return{kind:i%3,a:r(1)*6.28,rad:1.4+r(2)*2.6,y:(r(3)-.5)*2.2,w:(r(4)-.5)*.08,spin:[(r(5)-.5)*.9,(r(6)-.5)*.9,(r(7)-.5)*.9],s:.08+r(8)*.1,x0:(r(9)-.5)*5}});
globalThis.buildJackalHulkMesh=buildJackalHulkMesh;

D.deadDrop=function(){return this.stage?.facility==='jackals'};
// v3046: solid. Stern, middle (the drone cannot squeeze between the ribs), the container, the
// bridge and the drifting bow section.
const baseSolids=D.stationSolids;
D.stationSolids=function(){if(!this.deadDrop())return baseSolids.call(this);
  return[{tube:true,x0:-3.5,x1:.9,y:0,z:0,r:HULL_R*1.04},{box:[0,-.25,(CF-.12)/2],h:[.62,.69,(-.12-CF)/2+.02]},{box:[0,.065,CF-.085],h:[.32,.25,.085]},
    {box:[-2.58,.66,0],h:[.4,.18,.33]},{tube:true,x0:1.4,x1:4.05,y:BOW_OFF[1],z:BOW_OFF[2]+.3,r:HULL_R*1.05}]};
const baseGeo=D.geo;D.geo=function(){return this.deadDrop()?DROP_GEO:baseGeo.call(this)};
const basePrepare=D.prepare;
D.prepare=function(stage){const r=basePrepare.call(this,stage);if(this.deadDrop()){this.mesh=buildJackalHulkMesh();this.sparkT=1+Math.random()*2;this.sparks=[]}return r};
const baseBegin=D.begin;
D.begin=function(stage=this.stage){const r=baseBegin.call(this,stage);
  if(this.deadDrop()&&this.depot){this.depot.rot=[.12,this.depot.rot[1],.22];say('DEAD DROP · DERELICT FREIGHTER AHEAD',.85)}
  return r};
const baseName=D.facilityName;D.facilityName=function(){return this.deadDrop()?'DERELICT FREIGHTER':baseName.call(this)};
const baseShort=D.shortName;D.shortName=function(){return this.deadDrop()?'DERELICT':baseShort.call(this)};
const baseDock=D.dockLabel;D.dockLabel=function(){return this.deadDrop()?(this.cargoMode()?'DEAD DROP LOCKER':'LOCKER TERMINAL'):baseDock.call(this)};
const baseUpdate=D.update;
D.update=function(dt){
  if(!this.deadDrop())return baseUpdate.call(this,dt);
  if(!this.active||mode!=='play')return;
  // sparks off the torn edges now and then
  this.sparkT=(this.sparkT||0)-dt;if(this.sparkT<=0){this.sparkT=1.2+Math.random()*2.8;const at=Math.random()<.5?[-1.05,(Math.random()-.5)*.8,(Math.random()-.5)*.8]:[.9,(Math.random()-.5)*.8,(Math.random()-.5)*.8];
    this.sparks=Array.from({length:7},()=>({p:at,d:[(Math.random()-.2)*.5,(Math.random()-.3)*.5,(Math.random()-.5)*.5],t:0}))}
  for(const s of this.sparks||[])s.t+=dt;
  // only the marker in front of the locker hands over to the autopilot, never the wreck's middle
  if(this.state==='terminalNav'){this.t+=dt;this.stateT+=dt;this.navPulse+=dt;this.moveWithPlayer(dt);this.stationCollide();if(this.laneCapture())this.beginTerminalApproach();return}
  baseUpdate.call(this,dt)
};
const baseMarker=D.markerTarget;
D.markerTarget=function(){
  if(this.deadDrop()&&this.state==='terminalNav')return{point:this.terminalStagePoint(),label:'DEAD DROP',size:13,grow:true,growRange:120,maxSize:22};
  return baseMarker.call(this)
};

// ---------- drawing ----------
D.appendDebris=function(scene){
  if(!this.depot)return;const t=this.t||0,meshes=debrisMeshes();
  for(const b of DEBRIS){
    // on the far (starboard) side and the ends only, never across the locker's approach
    const a=b.a+b.w*t,lp=[b.x0*.5+Math.cos(a)*b.rad*.6,b.y+Math.sin(t*.2+b.a)*.1,.7+Math.abs(Math.sin(a))*b.rad],w=this.localToWorld(lp);if(!w)continue;
    const q=camPoint(w);if(!(q[2]>.3))continue;
    scene.push({z:q[2],draw:()=>drawMesh({type:'jackalDebris',x:w[0],y:w[1],z:w[2],s:this.depot.s*b.s,rot:[b.spin[0]*t,b.spin[1]*t,b.spin[2]*t]},meshes[b.kind],C.w,.8)})
  }
};
D.drawSparks=function(){
  const sp=this.sparks;if(!sp?.length)return;
  for(const s of sp){if(s.t>.6)continue;const k=s.t/.6,a=this.localToWorld([s.p[0]+s.d[0]*k,s.p[1]+s.d[1]*k,s.p[2]+s.d[2]*k]),b=this.localToWorld([s.p[0]+s.d[0]*(k+.08),s.p[1]+s.d[1]*(k+.08),s.p[2]+s.d[2]*(k+.08)]);
    const pa=a&&proj(a),pb=b&&proj(b);if(pa&&pb)line(pa.x,pa.y,pb.x,pb.y,k<.3?C.w:C.y,1.4,1-k)}
};
// the red telltale on the locker, blinking
D.drawTelltale=function(){
  if(Math.sin((this.t||0)*3)<0)return;const p=this.localToWorld([.42,.3,CF-.01]);const q=p&&proj(p);if(!q)return;
  const r=Math.max(2,Math.min(6,q.k*.03));line(q.x-r,q.y,q.x+r,q.y,C.r,1.6,.95);line(q.x,q.y-r,q.x,q.y+r,C.r,1.6,.95)
};
const baseAppend=D.appendScene;
D.appendScene=function(scene){
  if(!this.deadDrop())return baseAppend.call(this,scene);
  if(!this.active||!this.depot||this.state==='complete'||!this.mesh)return;const d=this.meshDepth();if(d==null)return;
  scene.push({z:d,draw:()=>{drawMesh(this.depot,this.mesh,C.w,.9);this.drawTerminalDisplay();this.drawHatch();this.drawTransfer();this.drawSparks();if(this.frontWallFacing())this.drawTelltale()}});
  this.appendDebris(scene)
};
})();
