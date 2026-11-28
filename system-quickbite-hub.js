'use strict';
// v3042 QUICKBITE DISPATCH HUB (Dave: organisations should have their own depots; QuickBite is not
// a vendor but a delivery service). QuickBite deliveries no longer end at the Free Traders depot.
// A sorting depot in orbit: a drum-shaped hub with the QuickBite sign on a mast over it, launch
// tubes on its back with courier drones streaming out behind it, and racks of delivery pods.
// v3052 (Dave: QuickBite is still confusing, I can't see the hatch or terminal or what the
// conveyor is for; standard hatches and terminals that we already know). No carousel, no
// conveyor, no timing game. A flat dispatch facade on the drum's face carries the standard
// exterior terminal and the standard cargo intake hatch, at the same sizes and in the same
// arrangement as the freight depot's, and the handover is the standard one: dock, hatch opens,
// the case goes in on the tractor beam (or the data uploads at the terminal), turn away.
// The same FreeTradersDepotController flies it (stage.facility 'quickbite').
(()=>{
const D=FreeTradersDepotController.prototype;
const R12=Math.cos(Math.PI/12),HUB_R=.85,FACE=-HUB_R*R12;
// the dispatch facade: a flat plate standing proud of the drum face, carrying the terminal and hatch
const WALL=FACE-.06,PLATE_X=.5,PLATE_Y0=-1.0,PLATE_Y1=.5;
// Same layout as the depot's (terminal housing .64 wide standing .17 proud, screen .44 by .27,
// hatch .30 by .20 below it), centred on the facade.
const HUB_GEO=Object.freeze({terminal:[0,.065,WALL-.2],hatch:[0,-.72,WALL-.01],rest:[0,-.73,WALL+.07],nav:[0,0,-3.0],marker:[0,1.25,WALL],
  display:{z:WALL-.189,left:-.22,right:.22,bottom:-.07,top:.20},door:{x0:-.15,x1:.15,y0:-.82,y1:-.62,z:WALL-.007,back:WALL+.12}});
const TUBES=[Math.PI*.2,Math.PI*.5,Math.PI*.8];   // all on the back of the drum

function buildQuickBiteHubMesh(){
  const m=gaBuilder(true),PI=Math.PI,line=(p,c)=>gaLine(m,p,c),cols=[];
  const mark=(col,fn)=>{const a=m.e.length;fn();cols.push([a,m.e.length,col])};
  const box=(x0,y0,z0,x1,y1,z1)=>m.box([(x0+x1)/2,(y0+y1)/2,(z0+z1)/2],[x1-x0,y1-y0,z1-z0]);
  const rect=(x0,y0,x1,y1,z)=>line([[x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z]],true);
  const dodec=(y,r)=>m.ringXZ(0,y,0,r,r,12,PI/12);
  // The hub drum, a skirt below and a low dome on top.
  mark(C.w,()=>{
    m.loft([dodec(-1.0,.42),dodec(-.84,.72),dodec(-.74,HUB_R),dodec(.52,HUB_R),dodec(.66,.72),dodec(.8,.48),dodec(.88,.22)],true,true);
    line(dodec(.16,HUB_R*1.006),true);
  });
  // The dispatch facade: a flat plate on the drum face, framed in QuickBite orange.
  mark(C.w,()=>box(-PLATE_X,PLATE_Y0,WALL,PLATE_X,PLATE_Y1,FACE+.12));
  mark(C.o,()=>{rect(-PLATE_X+.03,PLATE_Y0+.03,PLATE_X-.03,PLATE_Y1-.03,WALL-.004);for(const s of[-1,1])line([[s*(PLATE_X-.1),PLATE_Y0+.1,WALL-.005],[s*(PLATE_X-.1),PLATE_Y1-.1,WALL-.005]])});
  // The standard exterior terminal and cargo intake hatch, as on the freight depot.
  mark(C.w,()=>box(-.32,-.18,WALL-.17,.32,.31,WALL));
  mark(C.c,()=>{rect(-.23,-.08,.23,.21,WALL-.182);rect(-.16,-.83,.16,-.61,WALL-.005);rect(-.17,-.84,.17,-.60,WALL-.003)});
  mark(C.y,()=>{for(let x=-.27;x<.24;x+=.09)line([[x,-.9,WALL-.006],[x+.045,-.86,WALL-.006],[x+.09,-.9,WALL-.006]])});
  // Launch tubes on the back of the drum, angled up and away.
  mark(C.o,()=>{for(const a of TUBES){const c=Math.cos(a),s=Math.sin(a),ring=(k,y,r)=>Array.from({length:8},(_,i)=>{const t=2*PI*i/8,ox=Math.cos(t)*r,oy=Math.sin(t)*r;return[c*k+(-s)*ox,y+oy,s*k+c*ox]});
    m.loft([ring(.55,.45,.15),ring(1.05,.8,.15),ring(1.42,1.05,.18)],false,false)}});
  // Sign mast and the QuickBite sign facing the approach, with speed lines either side.
  mark(C.w,()=>{m.beam([0,.88,0],[0,1.32,0],.12,.12);line([[-.95,1.32,-.1],[.95,1.32,-.1],[.95,2.0,-.1],[-.95,2.0,-.1]],true)});
  mark(C.y,()=>{surfaceLogoEdges(m,'quickbite',.5,0,1.66,-.12);for(const s of[-1,1])for(const dy of[-.12,0,.12])line([[s*.42,1.66+dy,-.12],[s*.86,1.66+dy,-.12]])});
  // Pod racks behind the hub: two gantries stacked with delivery pods.
  mark(C.w,()=>{for(const s of[-1,1]){const x0=s*.3,x1=s*1.25,z=1.35;
    m.beam([x0,-.7,z],[x1,-.7,z],.05,.05);m.beam([x0,.5,z],[x1,.5,z],.05,.05);m.beam([x1,-.7,z],[x1,.5,z],.05,.05);m.beam([s*.3,0,HUB_R*.7],[s*.3,0,z],.08,.08)}});
  mark(C.o,()=>{for(const s of[-1,1])for(const y of[-.55,-.25,.05,.35])for(let i=0;i<3;i++){const x=s*(.45+i*.28);m.box([x,y,1.35],[.2,.16,.24])}});
  const edgeColors=m.e.map((_,i)=>{for(const[a,b,c]of cols)if(i>=a&&i<b)return c;return C.w});
  return{name:'QuickBite Dispatch Hub',v:m.v,e:m.e,faces:m.faces,edgeColors}
}
// A courier drone: a small pod with four rotor rings.
let courierMeshCache=null;
const courierMesh=()=>courierMeshCache||(courierMeshCache=(()=>{
  const m=gaBuilder(true);m.box([0,0,0],[.5,.22,.7]);
  for(const[x,z]of[[-.42,-.42],[.42,-.42],[-.42,.42],[.42,.42]])gaLine(m,m.ringXZ(x,.14,z,.22,.22,8),true);
  return{v:m.v,e:m.e,faces:m.faces}
})());
globalThis.buildQuickBiteHubMesh=buildQuickBiteHubMesh;

D.hub=function(){return this.stage?.facility==='quickbite'};
// v3046: solid. The drum, the facade and its terminal, the sign and the pod racks.
const baseSolids=D.stationSolids;
D.stationSolids=function(){if(!this.hub())return baseSolids.call(this);
  return[{cyl:[0,0],r:HUB_R,y0:-1.0,y1:.9},{box:[0,(PLATE_Y0+PLATE_Y1)/2,(WALL+FACE)/2],h:[PLATE_X,(PLATE_Y1-PLATE_Y0)/2,(FACE-WALL)/2+.02]},{box:[0,.065,WALL-.085],h:[.32,.25,.085]},{box:[0,1.66,-.1],h:[.96,.36,.06]},{box:[-.78,-.1,1.35],h:[.5,.64,.16]},{box:[.78,-.1,1.35],h:[.5,.64,.16]}]};
const baseGeo=D.geo;D.geo=function(){return this.hub()?HUB_GEO:baseGeo.call(this)};
const basePrepare=D.prepare;
D.prepare=function(stage){const r=basePrepare.call(this,stage);if(this.hub())this.mesh=buildQuickBiteHubMesh();return r};
const baseBegin=D.begin;
D.begin=function(stage=this.stage){const r=baseBegin.call(this,stage);if(this.hub())say('QUICKBITE DISPATCH HUB AHEAD',.82);return r};
const baseName=D.facilityName;D.facilityName=function(){return this.hub()?'QUICKBITE DISPATCH HUB':baseName.call(this)};
const baseShort=D.shortName;D.shortName=function(){return this.hub()?'DISPATCH HUB':baseShort.call(this)};
// Only the marker in front of the facade hands over to the autopilot, never the drum's middle.
const baseUpdate=D.update;
D.update=function(dt){
  if(!this.hub())return baseUpdate.call(this,dt);
  if(!this.active||mode!=='play')return;
  if(this.state==='terminalNav'){this.t+=dt;this.stateT+=dt;this.navPulse+=dt;this.moveWithPlayer(dt);this.stationCollide();if(this.laneCapture())this.beginTerminalApproach();return}
  baseUpdate.call(this,dt)
};

// ---------- drawing ----------
// Courier drones stream out of the launch tubes on the back, up and away behind the hub.
D.appendCouriers=function(scene){
  if(!this.depot)return;const t=this.t||0;
  for(let i=0;i<10;i++){
    const tube=TUBES[i%3],c=Math.cos(tube),s=Math.sin(tube),u=((t*.11+i*.37)%1),out=i%3!==2,k=out?u:1-u;
    const dist=1.45+k*5.0,lp=[c*dist,1.05+k*3.0,s*dist+k*.8],w=this.localToWorld(lp);if(!w)continue;
    const q=camPoint(w);if(!(q[2]>.3))continue;
    scene.push({z:q[2],draw:()=>drawMesh({type:'qbCourier',x:w[0],y:w[1],z:w[2],s:this.depot.s*.05,rot:[0,(this.depot.rot?.[1]||0)-tube+Math.PI/2,0]},courierMesh(),C.o,.85*clamp(1.2-k*.6,.3,1))})
  }
};
const baseAppend=D.appendScene;
D.appendScene=function(scene){
  if(!this.hub())return baseAppend.call(this,scene);
  if(!this.active||!this.depot||this.state==='complete'||!this.mesh)return;const d=this.meshDepth();if(d==null)return;
  scene.push({z:d,draw:()=>{drawMesh(this.depot,this.mesh,C.w,.96);this.drawTerminalDisplay();this.drawHatch();this.drawTransfer()}});
  this.appendCouriers(scene)
};
})();
