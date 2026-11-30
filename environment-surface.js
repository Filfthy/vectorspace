'use strict';
function sharedSurfaceMountainHeight(a,layer=0){
  const p=layer*.73;
  const broad=6.8*Math.pow(Math.abs(Math.sin(a*4+p+.35)),2.0);
  const peaks=11.5*Math.pow(Math.abs(Math.sin(a*9-p*.7+1.15)),5.0);
  const teeth=6.2*Math.pow(Math.abs(Math.sin(a*19+p*.45+.55)),7.5);
  const crags=3.4*Math.pow(Math.abs(Math.sin(a*33-p*.3+2.1)),10);
  return 4.8+broad+peaks+teeth+crags;
}
// v1010 WORLD SCENERY
// The landing plains follow the world the player saw from orbit: cyan worlds are
// ice (v3066: seracs, pressure ridges, crevasses and frozen lakes, no trees, environment-ice.js), magenta worlds grow cyan crystal
// spires, yellow and orange worlds are arid (rock outcrops among dead pines) and
// green or blue worlds keep the original forest. Explicit rock or swamp scenery and
// training missions are never changed. Shards use the rock path for drawing and
// collisions, so nothing else needs to know about them.
function surfaceShardMesh(sides,r,mid,top,lean){
  const v=[],e=[];
  for(let i=0;i<sides;i++){const a=i*Math.PI*2/sides;v.push([Math.cos(a)*r,0,Math.sin(a)*r])}
  for(let i=0;i<sides;i++){const a=i*Math.PI*2/sides+.18;v.push([Math.cos(a)*r*.72+lean*.4,mid,Math.sin(a)*r*.72])}
  v.push([lean,top,0]);
  const apex=sides*2;
  for(let i=0;i<sides;i++){const j=(i+1)%sides;e.push([i,j],[sides+i,sides+j],[i,sides+i],[sides+i,apex])}
  return {v,e}
}
const surfaceIceShardMesh=surfaceShardMesh(5,.62,1.55,2.55,.34);
const surfaceCrystalMesh=surfaceShardMesh(6,.42,2.35,3.35,.08);
// v3031 CRYSTAL FORMATIONS (Dave: crystal planets should not have trees, other crystal
// formations instead). Every formation is built from pointed hexagonal prisms growing out of
// the ground at an angle, solid (with faces) so they hide what stands behind them:
//   cluster  a druse of four to seven crystals leaning out from one root
//   obelisk  one great column with a couple of small ones at its foot
//   fan      a ridge of crystals in a line, rising to the middle, all leaning one way
//   burst    eight or so crystals radiating low and wide from a buried core
// Each kind comes in a few seeded variants. tip is the height of the highest point (for the
// glint) and reach how far the crystals spread (for collisions).
const surfaceCrystalFormations=(()=>{
  let seed=0x43525953;const r=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  const prism=(m,base,dir,len,rad)=>{
    const L=Math.hypot(...dir),d=dir.map(v=>v/L),up=Math.abs(d[1])<.9?[0,1,0]:[1,0,0];
    const ux=[d[1]*up[2]-d[2]*up[1],d[2]*up[0]-d[0]*up[2],d[0]*up[1]-d[1]*up[0]],ul=Math.hypot(...ux),u=ux.map(v=>v/ul);
    const w=[d[1]*u[2]-d[2]*u[1],d[2]*u[0]-d[0]*u[2],d[0]*u[1]-d[1]*u[0]],b=m.v.length,twist=r()*Math.PI;
    for(const[t,k]of[[-.4,1],[len*.78,1]])for(let i=0;i<6;i++){const a=twist+i*Math.PI/3,c=Math.cos(a)*rad*k,sn=Math.sin(a)*rad*k;m.v.push([0,1,2].map(j=>base[j]+d[j]*t+u[j]*c+w[j]*sn))}
    m.v.push([0,1,2].map(j=>base[j]+d[j]*len));const tip=b+12;
    for(let i=0;i<6;i++){const j=(i+1)%6;m.faces.push([b+i,b+j,b+6+j,b+6+i],[b+6+i,b+6+j,tip]);m.e.push([b+6+i,b+6+j],[b+i,b+6+i],[b+6+i,tip])}
    m.tip=Math.max(m.tip,base[1]+d[1]*len);m.reach=Math.max(m.reach,Math.hypot(base[0]+d[0]*len,base[2]+d[2]*len)+rad)
  };
  const make=fn=>{const m={v:[],e:[],faces:[],tip:0,reach:0};fn(m);return m};
  const lean=(a,t)=>[Math.sin(t)*Math.cos(a),Math.cos(t),Math.sin(t)*Math.sin(a)];
  const kinds={cluster:[],obelisk:[],fan:[],burst:[]};
  for(let n=0;n<4;n++){
    kinds.cluster.push(make(m=>{const k=4+Math.floor(r()*4);prism(m,[0,0,0],[0,1,0],2.6+r()*1.6,.36+r()*.1);
      for(let i=1;i<k;i++){const a=i/k*Math.PI*2+r()*.6;prism(m,[Math.cos(a)*.3,0,Math.sin(a)*.3],lean(a,.25+r()*.45),1.1+r()*2.2,.2+r()*.14)}}));
    kinds.obelisk.push(make(m=>{prism(m,[0,0,0],lean(r()*6.28,r()*.12),7+r()*4,.8+r()*.25);
      for(let i=0,k=2+Math.floor(r()*2);i<k;i++){const a=r()*6.28;prism(m,[Math.cos(a)*1.1,0,Math.sin(a)*1.1],lean(a,.35+r()*.4),1.2+r()*1.6,.22+r()*.12)}}));
    kinds.fan.push(make(m=>{const k=5+Math.floor(r()*3),tilt=.25+r()*.2;for(let i=0;i<k;i++){const u=i/(k-1)-.5,h=(1-Math.abs(u)*1.4)*(3.2+r()*1.4)+.6;
      prism(m,[u*k*.62,0,(r()-.5)*.3],lean(0,tilt+u*.5),h,.24+r()*.1)}}));
    kinds.burst.push(make(m=>{const k=7+Math.floor(r()*4);prism(m,[0,0,0],[0,1,0],1.4+r()*.8,.3);
      for(let i=0;i<k;i++){const a=i/k*Math.PI*2+r()*.4;prism(m,[0,0,0],lean(a,.75+r()*.35),1.6+r()*1.8,.18+r()*.1)}}))
  }
  return kinds
})();
// v1480 VOLCANIC WORLDS. Some orange worlds are still volcanic: ash plains cut by glowing
// fissures, cinder cones trailing smoke, clusters of basalt columns and a few charred
// pines. Solid meshes (with faces) so they hide what stands behind them.
function surfaceRingsMesh(rings,sides){
  const v=[],faces=[];
  for(const[r,y]of rings)for(let i=0;i<sides;i++){const a=i*Math.PI*2/sides;v.push([Math.cos(a)*r,y,Math.sin(a)*r])}
  for(let k=0;k<rings.length-1;k++)for(let i=0;i<sides;i++){const j=(i+1)%sides;faces.push([k*sides+i,k*sides+j,(k+1)*sides+j,(k+1)*sides+i])}
  const seen=new Set(),e=[];for(const f of faces)for(let i=0;i<f.length;i++){const a=f[i],b=f[(i+1)%f.length],key=a<b?a+':'+b:b+':'+a;if(!seen.has(key)){seen.add(key);e.push([a,b])}}
  return {v,e,faces}
}
// A cinder cone: broad base, steepening flank, a rim, and the crater dipping inside it.
const surfaceCinderConeMesh=surfaceRingsMesh([[1.7,0],[1.3,.5],[.86,1.2],[.66,1.5],[.6,1.56],[.42,1.3]],9);
// Basalt columns: five hexagonal prisms of different heights standing together.
const surfaceBasaltMesh=(()=>{
  const m={v:[],e:[],faces:[]};
  for(const[cx,cz,h]of[[0,0,2.5],[.62,.12,1.8],[-.34,.56,1.35],[.18,-.62,2.05],[-.6,-.3,1.0]]){
    const b=m.v.length;for(const y of[0,h])for(let i=0;i<6;i++){const a=i*Math.PI/3;m.v.push([cx+Math.cos(a)*.34,y,cz+Math.sin(a)*.34])}
    m.faces.push([b+6,b+7,b+8,b+9,b+10,b+11]);
    for(let i=0;i<6;i++){const j=(i+1)%6;m.faces.push([b+i,b+j,b+6+j,b+6+i]);m.e.push([b+i,b+j],[b+6+i,b+6+j],[b+i,b+6+i])}
  }
  return m
})();
// v1670: survey markers come in three kinds, each with its own wording.
const SURVEY_TEXT=Object.freeze({
  survey:{intro:(n,d)=>`FLY THE ${n} SURVEY POINTS · THEN THE ${d}`,got:(g,t)=>`SURVEY POINT ${g} OF ${t} LOGGED`,done:'SURVEY COMPLETE · PROCEED TO DESTINATION',nag:n=>`SURVEY INCOMPLETE · ${n} POINT${n>1?'S':''} LEFT`,nav:'SURVEY POINT',hud:'SURVEY'},
  crash:{intro:(n,d)=>`FIND THE ${n} CRASH SITE${n>1?'S':''} · THEN THE ${d}`,got:(g,t)=>`CRASH SITE ${g} OF ${t} · RECORDER RECOVERED`,done:'ALL RECORDERS RECOVERED · PROCEED TO DESTINATION',nag:n=>`RECORDERS MISSING · ${n} CRASH SITE${n>1?'S':''} LEFT`,nav:'CRASH SITE',hud:'RECORDERS'},
  // v1930 CORE SAMPLES (moons): each site is a crater, and the sampler only fires on a low pass.
  core:{intro:(n,d)=>`TAKE ${n} CORE SAMPLES · DIVE LOW ACROSS EACH CRATER · THEN THE ${d}`,got:(g,t)=>`CORE SAMPLE ${g} OF ${t} TAKEN`,done:'ALL CORES TAKEN · PROCEED TO DESTINATION',nag:n=>`CORES MISSING · ${n} CRATER${n>1?'S':''} LEFT`,nav:'CORE SITE',hud:'CORES'},
  relay:{intro:(n,d)=>`RESET THE ${n} RELAY MASTS · THEN THE ${d}`,got:(g,t)=>`RELAY ${g} OF ${t} BACK ONLINE`,done:'ALL RELAYS ONLINE · PROCEED TO DESTINATION',nag:n=>`RELAYS DOWN · ${n} LEFT`,nav:'RELAY MAST',hud:'RELAYS'}
});
// v3006 (Dave: no voice lines for go to the masts or go to city). Spoken lines for the
// side tasks: the task when it is given, each mast or point as it is done, and the
// destination's own 'proceed to' line once the last is done. A line plays only if its
// recording is in voices/ (see voice-requests.js); the text callouts are unchanged.
const SURVEY_VOICE=Object.freeze({
  // v3035 done: said instead of the last 'got' line on a field job, as the drone lifts off.
  survey:{intro:'flyTheSurveyPoints',got:'surveyPointLogged',done:'surveyCompleteReadingsSent'},
  crash:{intro:'findTheCrashSites',got:'recorderRecovered'},
  core:{intro:'coreSamplesDiveLow',got:'coreSampleTaken',done:'allCoresTakenHeadingForTheDepot'},
  relay:{intro:'resetTheRelayMasts',got:'relayBackOnline',done:'allRelaysOnlineLogsSent'}
});
// A relay mast: a tapering four-legged lattice tower with cross bracing and an antenna.
// Lines only, so it hides nothing behind it.
const surfaceRelayMastMesh=(()=>{
  const v=[],e=[],H=7,lv=[0,2.4,4.6,H];
  const w=y=>1.2-(y/H)*.85;
  for(const y of lv)for(const[sx,sz]of[[-1,-1],[1,-1],[1,1],[-1,1]])v.push([sx*w(y),y,sz*w(y)]);
  for(let k=0;k<lv.length;k++){const b=k*4;for(let i=0;i<4;i++)e.push([b+i,b+(i+1)%4]);if(k<lv.length-1)for(let i=0;i<4;i++){e.push([b+i,b+4+i]);e.push([b+i,b+4+(i+1)%4])}}
  const top=v.length;v.push([0,H,0],[0,H+1.8,0],[-.5,H+.9,0],[.5,H+.9,0]);e.push([top,top+1],[top+2,top+3]);
  return {v,e}
})();
// v1520: an impact crater for moon plains, a low raised rim around a shallow bowl.
const surfaceCraterMesh=surfaceRingsMesh([[.8,0],[1.0,.22],[1.12,.3],[1.28,.16],[1.5,0]],16);
// Same mission, same answer: half the orange worlds are volcanic, decided by the job itself.
function surfaceVolcanicJob(m){
  if(!m)return false;if(typeof m.volcanicWorld==='boolean')return m.volcanicWorld;
  const s=String(m.id||m.title||'');let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}
  return ((h>>>0)%100)<50
}
// v1230: one nav-computer line about the world, a few seconds after landing (plains only).
const SURFACE_WORLD_CHATTER=Object.freeze({
  ice:['SURFACE TEMPERATURE · MINUS 80','ICE SHELF STABLE · NO ACTION','FROST ON SENSORS · CLEARING'],
  crystal:['SPIRE RESONANCE DETECTED · HARMLESS','CRYSTAL FIELD · SENSOR GLARE MINOR','MINING TRAFFIC ON LOCAL BAND'],
  arid:['DUST LOW · VISIBILITY GOOD','SURFACE TEMPERATURE · PLUS 52','DRY WIND FROM THE WEST'],
  volcanic:['ASH IN THE AIR · INTAKES FILTERED','GROUND TEMPERATURE HIGH · KEEP MOVING','SEISMIC TREMOR · MINOR','SULPHUR READINGS HIGH · NO ACTION'],
  wet:['STANDING WATER BELOW · KEEP ALTITUDE','HUMIDITY HIGH · NO ACTION','REED BEDS AHEAD · LOW CLEARANCE'],
  temperate:['LOCAL WEATHER CALM','WILDLIFE ON THE PLAINS · IGNORE','ATMOSPHERE NOMINAL'],
  // On a moon, half the time the line is about the moon (the planet hangs to port, see drawSurfaceSkyPlanet).
  moon:['LOW GRAVITY · TRIM ADJUSTED','PARENT PLANET OFF THE PORT BOW','THIN ATMOSPHERE · SOUND WILL CARRY POORLY']
});
const SURFACE_WORLD_MIX=Object.freeze({ice:.42,crystal:.46,arid:.58,wet:.45,volcanic:.62});
// v1050: remember which world types the player has landed on (Guide codex).
function noteSurfaceWorld(kind){
  if(kind==='temperate'||typeof campaign==='undefined'||!campaign?.currentMission||campaign.currentMission.devTemplateTest||campaign.currentMission.training)return;
  const seen=campaign.state.seenProfiles||(campaign.state.seenProfiles={});seen[`world_${kind}`]=true
}
function surfaceWorldKind(){
  const c=typeof landingWorldColour==='function'?landingWorldColour():C.gd;
  if(c===C.c)return 'ice';
  if(c===C.m)return 'crystal';
  if(c===C.o&&surfaceVolcanicJob(typeof campaign!=='undefined'?campaign.currentMission:null))return 'volcanic';
  if(c===C.y||c===C.o)return 'arid';
  if(c===C.u)return 'wet'; // v1130: blue worlds are wetlands, reed beds among the trees
  return 'temperate'
}
let sharedSurfaceHorizonCache=null;
function sharedSurfaceHorizonSamples(){
  if(sharedSurfaceHorizonCache)return sharedSurfaceHorizonCache;
  const steps=300;
  sharedSurfaceHorizonCache=[0,1].map(layer=>{
    const samples=[];
    for(let i=0;i<=steps;i++){
      const a=-Math.PI+i*Math.PI*2/steps;
      samples.push({sa:Math.sin(a),ca:Math.cos(a),h:sharedSurfaceMountainHeight(a,layer)})
    }
    return samples
  });
  return sharedSurfaceHorizonCache
}
// v1210: standing on a moon, the parent planet hangs in the sky. It is drawn first so
// the mountain silhouettes below occlude its lower edge, at a fixed bearing far enough
// away that it never moves with the drone, with the same look it had from orbit.
function drawSurfaceSkyPlanet(floor){
  const m=typeof campaign!=='undefined'?campaign.currentMission:null;
  if(planetLandingBody!=='moon'||!m||m.training||m.devGroundTest||typeof renderer==='undefined')return;
  const D=1100,az=-.62,el=.16,R=D*.10,center=[shipX+Math.sin(az)*D,floor+Math.tan(el)*D,Math.cos(az)*D];
  renderer.drawSphere(center,R,[shipX,shipY,0],q=>proj(q))
}
// v1220: and the reverse. Standing on a planet, its moons hang small in the sky, each at
// its own fixed bearing, coloured and cratered as they were from orbit.
function drawSurfaceSkyMoons(floor){
  const m=typeof campaign!=='undefined'?campaign.currentMission:null;
  if(planetLandingBody!=='planet'||!m||m.training||m.devGroundTest||typeof renderer==='undefined'||!planetMoons?.length)return;
  planetMoons.forEach((moon,i)=>{
    const D=1300,az=.55+i*.85,el=.13+i*.07,R=D*clamp(.022*(Number(moon.radiusFactor)||1)/.25,.018,.05);
    const center=[shipX+Math.sin(az)*D,floor+Math.tan(el)*D,Math.cos(az)*D];
    renderer.drawCelestialSphere(center,R,[shipX,shipY,0],q=>proj(q),{col:moon.col,tilt:planetTilt+(moon.axisOffset||0),spin:(moon.spin0||0)+time*(moon.spinSpeed||.05),lats:[-.78,0,.78],lonCount:5,gridAlpha:.6,limbAlpha:.9,width:.74,craters:moon.craters||[]})
  })
}
function drawSharedSurfaceHorizon(floor=-3.5,far=380,alpha=1,ridgeCol=C.gd,baseCol=C.g){
  drawSurfaceSkyPlanet(floor);drawSurfaceSkyMoons(floor);
  const cached=sharedSurfaceHorizonSamples();
  const drawLayer=(layer)=>{
    const radius=far*(layer?1.10:1),scale=layer?.70:1,samples=cached[layer];
    let peaks=[],bases=[];
    const flush=()=>{
      if(peaks.length<2){peaks=[];bases=[];return}
      const poly=peaks.concat([...bases].reverse());
      fillPoly(poly);
      for(let j=1;j<peaks.length;j++){
        line(peaks[j-1].x,peaks[j-1].y,peaks[j].x,peaks[j].y,ridgeCol,layer?.72:.98,layer?.42*alpha:.82*alpha);
      }
      if(!layer){
        for(let j=1;j<bases.length;j++){
          line(bases[j-1].x,bases[j-1].y,bases[j].x,bases[j].y,baseCol,.82,.34*alpha);
        }
      }
      peaks=[];bases=[];
    };
    for(const s of samples){
      const x=shipX+s.sa*radius,z=s.ca*radius,h=s.h*scale;
      const b=proj([x,floor,z]),pk=proj([x,floor+h,z]);
      if(!(b&&pk)){flush();continue}
      peaks.push(pk);bases.push(b);
    }
    flush();
  };
  drawLayer(1);
  drawLayer(0);
}

// Draw a straight, evenly sampled line on the flat plains using exactly the same
// first/last near-plane samples as the old per-point loop. Perspective preserves a
// 3-D straight line as a screen-space straight line, so projecting the two surviving
// endpoints produces the same visible grid geometry without projecting every 8-unit
// intermediate sample.
function drawFlatSampledGridLine(a,b,segments,near=.18){
  if(segments<1)return false;
  const qa=camPoint(a),qb=camPoint(b),dz=(qb[2]-qa[2])/segments;
  let first=0,last=segments;
  if(Math.abs(dz)<1e-12){
    if(qa[2]<=near)return false
  }else if(dz>0){
    if(qb[2]<=near)return false;
    if(qa[2]<=near)first=Math.max(0,Math.floor((near-qa[2])/dz)+1)
  }else{
    if(qa[2]<=near)return false;
    if(qb[2]<=near)last=Math.min(segments,Math.ceil((near-qa[2])/dz)-1)
  }
  if(last<=first)return false;
  const inv=1/segments;
  const q0=[
    qa[0]+(qb[0]-qa[0])*(first*inv),
    qa[1]+(qb[1]-qa[1])*(first*inv),
    qa[2]+(qb[2]-qa[2])*(first*inv)
  ];
  const q1=[
    qa[0]+(qb[0]-qa[0])*(last*inv),
    qa[1]+(qb[1]-qa[1])*(last*inv),
    qa[2]+(qb[2]-qa[2])*(last*inv)
  ];
  const p0=projectCam(q0),p1=projectCam(q1);if(!(p0&&p1))return false;
  ctx.moveTo(p0.x,p0.y);ctx.lineTo(p1.x,p1.y);return true
}

// v2380 critter mechs: a rabbit (long hind legs, upright ears) and a mouse (low body, long
// tail), model units with the hip at about 1 (drawn at s about .5 and .35). Faces -z like the
// ground armour. topology() builds edges and faces once per kind; pose() re-emits only the
// vertices, in the same order, for a critter's gait phase.
const CRITTER_KINDS={
  rabbit:{offsets:[0,.5,0,.5],stride:.55,lift:.32,legs:[[-.3,.95,-.38,.22],[-.34,.9,.42,.24],[.3,.95,-.38,.22],[.34,.9,.42,.24]],
    body(m,ph){m.loft([[[-.3,.75,-.55],[.3,.75,-.55],[.3,1.15,-.55],[-.3,1.15,-.55]],[[-.36,.72,.1],[.36,.72,.1],[.36,1.22,.1],[-.36,1.22,.1]],[[-.3,.78,.6],[.3,.78,.6],[.3,1.12,.55],[-.3,1.12,.55]]]);
      m.loft([[[-.18,1.1,-.62],[.18,1.1,-.62],[.18,1.42,-.66],[-.18,1.42,-.66]],[[-.13,1.12,-.98],[.13,1.12,-.98],[.13,1.34,-.96],[-.13,1.34,-.96]]]);
      const w=Math.sin(ph*6.283)*.06;for(const sx of[-1,1])m.beam([sx*.1,1.4,-.72],[sx*(.16+w),2.15,-.55+w],.08,.16,.6);
      m.box([0,1.05,.72],[.22,.22,.18])}},
  mouse:{offsets:[0,.5,.5,0],stride:.45,lift:.22,legs:[[-.26,.55,-.42,.16],[-.28,.55,.38,.16],[.26,.55,-.42,.16],[.28,.55,.38,.16]],
    body(m,ph){m.loft([[[-.22,.45,-.7],[.22,.45,-.7],[.22,.72,-.7],[-.22,.72,-.7]],[[-.34,.42,-.1],[.34,.42,-.1],[.34,.85,-.1],[-.34,.85,-.1]],[[-.28,.45,.5],[.28,.45,.5],[.28,.78,.5],[-.28,.78,.5]]]);
      m.loft([[[-.14,.5,-.72],[.14,.5,-.72],[.14,.66,-.72],[-.14,.66,-.72]],[[-.04,.54,-1.08],[.04,.54,-1.08],[.04,.6,-1.08],[-.04,.6,-1.08]]]);
      for(const sx of[-1,1])m.loft([m.ringXY(sx*.17,.82,-.62,.12,6),m.ringXY(sx*.17,.82,-.58,.12,6)]);
      const w=Math.sin(ph*6.283)*.2;gaLine(m,[[0,.6,.5],[w*.5,.5,.95],[w,.42,1.35],[w*.4,.5,1.75]])}}
};
function critterPose(m,K,ph,amp){
  K.body(m,ph);
  K.legs.forEach(([x,hy,z,t],i)=>{
    const p=(ph+K.offsets[i])%1,st=p<.6,u=st?p/.6:(p-.6)/.4,dz=(st?.5-u:-.5+u)*K.stride*amp,lift=st?0:Math.sin(u*Math.PI)*K.lift*amp;
    const hip=[x,hy,z],foot=[x*1.12,lift,z+dz],ankle=[foot[0],lift+t*.9,foot[2]+(z<0?.04:-.04)];
    const knee=gaIK(hip,ankle,Math.hypot(.12,hy*.5),Math.hypot(.06,hy*.5),[0,0,z<0?-1:1]);
    gaLeg(m,{hip,knee,ankle,foot},.08*(hy+.2),i)
  })
}
const _critterTopo={};
// v2700 (Dave: the swamp rays were odd shapes floating in the air). The swamp glider is now
// a solid wireframe manta: a lofted wing disc, cephalic fins and a whip tail. mantaPose
// emits the same points in the same order for any pose, so the topology is built once and
// pose() rewrites the points: the wings beat in a wave that runs out to the tips, and the
// whole body banks into its turn. Half span 1, nose toward +z.
function mantaPose(m,beat,bank){
  const cb=Math.cos(bank),sb=Math.sin(bank);m.T=p=>[p[0]*cb-p[1]*sb,p[0]*sb+p[1]*cb,p[2]];
  // Span stations: |x|, centre of chord, half chord, half thickness.
  const ST=[[0,.02,.5,.13],[.3,-.04,.43,.09],[.58,-.17,.3,.055],[.82,-.32,.17,.03],[1,-.5,.04,.012]];
  const lift=u=>.62*Math.pow(u,1.35)*Math.sin(beat-u*1.4);
  const ring=(sx,[u,zc,c,t])=>{const x=sx*u,y=lift(u);return Array.from({length:6},(_,i)=>{const a=i*Math.PI/3;return[x,y+Math.sin(a)*t*(a<Math.PI?1:.6),zc+Math.cos(a)*c]})};
  const rings=[];for(let i=ST.length-1;i>0;i--)rings.push(ring(-1,ST[i]));for(let i=0;i<ST.length;i++)rings.push(ring(1,ST[i]));
  m.loft(rings,true,true);
  // Cephalic fins either side of the mouth, curling down and in.
  for(const sx of[-1,1])m.beam([sx*.15,.0,.46],[sx*.13,-.05,.68],.06,.035,.45);
  // The tail, a thin whip that trails a little behind the beat.
  const tail=[];for(let k=0;k<=4;k++){const q=k/4;tail.push([Math.sin(beat-1.6-q*2)*.05*q,-.02+Math.sin(beat-1.2-q*2)*.08*q,-.46-q*1.05])}
  gaLine(m,tail);m.T=null
}
const mantaMesh=(()=>{
  const top=gaBuilder(true);mantaPose(top,0,0);
  const mesh={name:'Swamp Manta',v:top.v.map(p=>p.slice()),e:top.e,faces:top.faces,
    pose(beat,bank){const q=gaBuilder(false);mantaPose(q,beat,bank);for(let i=0;i<mesh.v.length;i++){const a=mesh.v[i],b=q.v[i];a[0]=b[0];a[1]=b[1];a[2]=b[2]}}};
  return mesh
})();
function critterMechMesh(c){
  if(c.mesh)return c.mesh;const kind=c.rabbit?'rabbit':'mouse',K=CRITTER_KINDS[kind];
  let T=_critterTopo[kind];if(!T){const b=gaBuilder(true);critterPose(b,K,0,0);T=_critterTopo[kind]={e:b.e,faces:b.faces,n:b.v.length}}
  const b=gaBuilder(false);critterPose(b,K,0,0);
  const mesh={v:b.v,e:T.e,faces:T.faces,pose(cr){const q=gaBuilder(false);critterPose(q,K,(cr.gait||0)%1,cr.amp||0);for(let i=0;i<mesh.v.length;i++){const a=mesh.v[i],v=q.v[i];a[0]=v[0];a[1]=v[1];a[2]=v[2]}}};
  return c.mesh=mesh
}

const footprintCache=new WeakMap();   // mesh -> its widest reach along the ground (footprintR)
class SurfaceDestinationApproachController {
  constructor(){this.reset()}
  reset(){
    this.active=false;this.stage=null;this.terrain='plains';this.destination='city';this.scenery='forest';
    this.groundY=-3.50;this.routeLength=430;this.targetWorldZ=430;this.targetX=0;
    this.speed=22.0;this.navPulse=0;this.seed=0x504c4149;this.trees=[];this.survey=[];this.surveyIntro=null;this.beacon=null;this.chatter=null;this.skyline=[];this.forestBands=[];this.forestFront=[];this.treeHitCD=0;
    this.visibleTrees=[];this.visibleForestFront=[];
    this.baseCache=new WeakMap();this.finishing=false;this.finishT=0;this.entryRadius=36;
    this.lastHandoff=null;this.keptAt=null;this.landKept=false;this.tiles=null;this._tileAt=null;this.outOfArea=false;this.areaEgg=false;this.liftT=0;this.lifted=false;this.manualComplete=false;this.hills=null;this.marsh=null;this.stacks=[];this.stackField=false;this.rockFree=9;this.skimmers=[];this.gliders=[];this._critRocks=null
  }
  rand(){this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296}
  // Shared surface-object mechanism. Environments and missions submit discrete
  // world objects here; the compositor owns their far-to-near ordering.
  appendWorldObject(scene,{x=0,y=0,worldZ=0,draw,minDepth=.18,maxDepth=Infinity,sortBias=0}={}){
    if(!Array.isArray(scene)||typeof draw!=='function')return false;
    const d=camPoint([x,y,worldZ-travel])[2];
    if(!(d>minDepth&&d<=maxDepth))return false;
    scene.push({z:d+sortBias,draw});return true
  }
  drawObjectScene(scene){
    if(!Array.isArray(scene)||!scene.length)return;
    scene.sort((a,b)=>b.z-a.z);for(const it of scene)it.draw()
  }
  sceneryReserved(x,wz,padding=0){
    const zones=this.stage?.reservedSceneryZones;if(!Array.isArray(zones))return false;
    for(const zone of zones){
      if(!zone)continue;const type=zone.type||'box';
      if(type==='box'){
        const cx=Number(zone.centerX)||0,cz=Number(zone.centerZ)||0,hw=Math.max(0,Number(zone.halfWidth)||0)+padding,hd=Math.max(0,Number(zone.halfDepth)||0)+padding;
        if(Math.abs(x-cx)<=hw&&Math.abs(wz-cz)<=hd)return true
      }else if(type==='circle'){
        const cx=Number(zone.centerX)||0,cz=Number(zone.centerZ)||0,r=Math.max(0,Number(zone.radius)||0)+padding;
        if((x-cx)*(x-cx)+(wz-cz)*(wz-cz)<=r*r)return true
      }else if(type==='corridor'){
        const x0=Number(zone.x0)||0,z0=Number(zone.z0)||0,x1=Number(zone.x1)||0,z1=Number(zone.z1)||0;
        const vx=x1-x0,vz=z1-z0,l2=vx*vx+vz*vz,t=l2>1e-9?clamp(((x-x0)*vx+(wz-z0)*vz)/l2,0,1):0;
        const px=x0+vx*t,pz=z0+vz*t,r=Math.max(0,Number(zone.halfWidth)||0)+padding;
        if((x-px)*(x-px)+(wz-pz)*(wz-pz)<=r*r)return true
      }
    }
    return false
  }
  prepare(stage){
    this.reset();this.active=true;this.stage=globalThis.AgentXEnvironments?.resolve?.(stage||{})||(stage||{});
    const resolved=this.stage;
    this.terrain=resolved?.terrain||'plains';this.destination=resolved?.destination||'city';this.scenery=resolved?.scenery||(this.destination==='swamp'?'swamp':'forest');
    this.routeLength=Math.max(240,Number(resolved?.routeLength)||430);
    this.targetWorldZ=Number.isFinite(Number(resolved?.targetWorldZ))?Number(resolved.targetWorldZ):this.routeLength;
    this.targetX=Number.isFinite(Number(resolved?.targetX))?Number(resolved.targetX):0;
    this.entryRadius=clamp(Number(resolved?.entryRadius)||36,24,60);
    this.setupStacks?.();this.buildScenery();this.stacksDress?.();this.buildFissures();this.buildTraffic();this.buildFlocks();this.buildSurvey(resolved?.crashSites||resolved?.relayMasts||resolved?.coreSites||resolved?.surveyPoints,resolved?.crashSites?'crash':(resolved?.relayMasts?'relay':(resolved?.coreSites?'core':'survey')));this.buildBeacon();
    if(this.destination==='forest')this.buildForestBoundary();
    else if(this.destination==='canyon')this.buildCanyonBoundary();   // v3013: bluffs with the canyon mouth
    else if(this.destination==='swamp')this.buildSwampBoundary();
    else if(this.destination==='bunker'||this.destination==='osd'||this.destination==='field'){this.skyline.length=0;this.forestBands.length=0;this.forestFront.length=0}   // v3030: 'field', open plains, the job ends with a lift-off
    else this.buildSkyline()
  }
  // v2190 ROLLING PLAINS (as in the promo video). The ground rises and falls along the line
  // from the landing to the destination (crests and dips every hundred or so) and swells into
  // hills either side within about 40 of that line, flat beyond (matching the flat horizon
  // band). It stays level at the landing, at the destination, along the city road and around
  // every objective (survey markers, relay masts, crash sites, core sites, the beacon), so
  // nothing that is judged or drawn against the ground there changes. Not on swamps or the
  // OSD compound. v2200: moons and volcanic worlds roll too, level around every crater, and
  // volcanic fissures follow the slopes.
  setupHills(ax,az){
    this.hills=null;
    if(this.terrain!=='plains')return;
    // v2330: the swamp approach rolls too, lower and over a much wider band, so the land
    // either side has contour and the low ground can lie wet (buildMarsh, below).
    // v2350: the OSD world rolls too (wide band, taller), level around the whole compound.
    // v3004 (Dave: just a tiny strip where it has contour): the plains roll over the same wide
    // band as the swamp (was 34 either side of the line, then flat), so the field the drone
    // roams has contour, not only the strip along the route.
    const swamp=this.scenery==='swamp',osd=this.destination==='osd',band=swamp?[84,30]:(osd?[70,30]:[80,30]),pad=band[0]+band[1]+4;
    const bx=this.targetX,bz=this.targetWorldZ,dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz)||1;
    // Each entry: level within r0, full hills from r1.
    const obj=[];for(const p of this.survey||[])obj.push([p.x+(p.off||0),p.worldZ,14,40]);if(this.beacon)obj.push([this.beacon.x,this.beacon.worldZ,14,40]);
    for(const t of this.stacks||[])obj.push([t.x,t.worldZ,t.foot+2,t.foot+20]);   // v3009: stacks stand on level ground
    for(const t of this.trees)if(t.feature==='crater'){const r0=1.5*t.s*Math.max(t.mx||1,t.mz||1)+2;obj.push([t.x,t.worldZ,r0,r0+14])}
    // v3029 (Dave: always a tiny strip and then endless flat off to the sides). The land rolls
    // everywhere now, not just in a band along the route: no edge, so the hills carry on
    // however far the drone roams. The scenery comes in tiles (environment-surface-tiles.js).
    this.hills={ax,az,bx,bz,dx,dz,len,len2:len*len,obj,road:this.road||null,endFlat:osd?this.osdFlatRadius():(this.destination==='bunker'?55:40),band,amp:swamp?1.6:(osd?1.5:1),
      endless:true,minX:-1e9,maxX:1e9,minZ:-1e9,maxZ:1e9,memo:new Map()};
    // Scenery stands on the slopes (once, however often this runs).
    for(const t of this.trees){t.baseY??=t.y;t.hy=this.hillAt(t.x,t.worldZ);t.y=t.baseY+Math.max(0,t.hy-.25)}
    for(const t of this.forestFront||[]){t.baseY??=t.y;t.y=t.baseY+Math.max(0,this.hillAt(t.x,t.worldZ)-.25)}
    if(swamp)this.buildMarsh()
  }
  // v2330 MARSH (Dave: the flight to the swamp was boring). Ground lower than the waterline
  // lies wet: still water drawn as shimmering ripple dashes, with reeds and swamp plants
  // growing thick in it. The rises stay dry with only a few plants. The waterline climbs as
  // the swamp nears, so the land gets wetter until the last stretch is nearly all marsh.
  // Every marsh plant is scenery the drone flies through (noHit).
  wetLevel(wz){return .6+2.8*Math.pow(clamp(wz/Math.max(1,this.targetWorldZ),0,1),1.4)}
  // The OSD compound and its approach corridor sit on level ground: flat out to the far
  // corner of its reserved footprint from the target, plus a margin.
  osdFlatRadius(){let r=60;for(const z of this.stage?.reservedSceneryZones||[])if(z?.type==='box')r=Math.max(r,Math.hypot(Math.abs((z.centerX||0)-this.targetX)+(z.halfWidth||0),Math.abs((z.centerZ||0)-this.targetWorldZ)+(z.halfDepth||0))+12);return r}
  isWet(x,wz){return this.hillAt(x,wz)<this.wetLevel(wz)}
  buildMarsh(){
    if(this.marsh||!this.hills)return;
    const reg=globalThis.AgentXAlienSwampScenery,meshOf=id=>reg?.get?.(id)||(typeof alienSwampSceneryMesh==='function'?alienSwampSceneryMesh(id):null);
    const reeds=['swampReedTall','swampReedFan','swampReedWide','swampReedSpike'],acc=['alienBulbPlantConnected','alienUmbrellaPlantConnected','alienEggPodFat','alienEggClusterFat'];
    const T=this.targetWorldZ,X=this.targetX;this.marsh={ripples:[]};
    // The rises keep only a scattering of the old clumps.
    // All swamp-approach plants are fly-through, so the reeds that hurt cannot be confused
    // with the ones that do not.
    this.trees=this.trees.filter(t=>t.feature||this.isWet(t.x,t.worldZ)||this.rand()<.4);for(const t of this.trees)t.noHit=true;
    for(let tries=0,clumps=0;tries<1400&&clumps<90;tries++){
      const wz=12+this.rand()*(T-40),x=X+(this.rand()-.5)*230;
      if(this.rand()>.3+.7*clamp(wz/T,0,1)||!this.isWet(x,wz)||this.sceneryReserved(x,wz,4)||Math.hypot(x-X,wz-T)<34)continue;
      clumps++;
      for(let i=0,n=3+Math.floor(this.rand()*5);i<n;i++){
        const px=x+(this.rand()-.5)*10,pz=wz+(this.rand()-.5)*10;if(!this.isWet(px,pz))continue;
        const accent=this.rand()<.22,id=accent?acc[Math.floor(this.rand()*acc.length)]:reeds[Math.floor(this.rand()*reeds.length)],base=meshOf(id);if(!base)continue;
        const sc=(accent?.8:.85)+this.rand()*.45,hy=this.hillAt(px,pz),baseY=this.groundY-this.meshBaseY(base)*sc;
        const o={assetId:id,mesh:base,x:px,baseY,hy,y:baseY+Math.max(0,hy-.25),worldZ:pz,s:sc,rot:[0,this.rand()*Math.PI*2,0],col:resolvePaletteColor(base.singleColorKey)||C.g,hit:false,noHit:true,marsh:true};
        if(!accent){o.my=1.3+this.rand()*.6;o.mx=1.05+this.rand()*.2;o.mz=1}
        this.trees.push(o)
      }
    }
    // Ripples: short dashes across the water, thicker on the ground as the swamp nears.
    for(let wz=-24;wz<T+40;wz+=5)for(let x=X-150;x<=X+150;x+=5){
      const jx=x+(this.rand()-.5)*4.5,jz=wz+(this.rand()-.5)*4.5;
      if(this.rand()>.34+.4*clamp(jz/T,0,1)||!this.isWet(jx,jz))continue;
      this.marsh.ripples.push([jx,jz,.7+this.rand()*1.7,this.rand()*Math.PI*2,this.groundY+this.hillAt(jx,jz)+.03])
    }
    // Rows of four, so each row sorts in with the hill strips (which are black-filled and
    // would otherwise paint over water lying on low but raised ground).
    const rows=new Map();for(const r of this.marsh.ripples){const k=Math.floor(r[1]/4)+':'+Math.floor(r[0]/24);if(!rows.has(k))rows.set(k,[]);rows.get(k).push(r)}
    this.marsh.rows=[...rows.values()].map(list=>({wz:list.reduce((n,r)=>n+r[1],0)/list.length,x:list.reduce((n,r)=>n+r[0],0)/list.length,y:list.reduce((n,r)=>n+r[4],0)/list.length,list}))
  }
  appendMarsh(scene){
    const m=this.marsh;if(!m?.rows)return;const t=this.navPulse||0,col=landingWorldColour();
    for(const row of m.rows){
      const dz=row.wz-travel;if(Math.abs(dz)>212||Math.abs(row.x-shipX)>212)continue;
      const d=camPoint([row.x,row.y,dz])[2];if(d<=.5)continue;
      scene.push({z:d-.4,draw:()=>{
        ctx.save();ctx.lineWidth=VECTOR_LINE_WIDTH;ctx.strokeStyle=col;ctx.globalAlpha=clamp(.9-dz/300,.25,.78);ctx.beginPath();
        for(const r of row.list){
          const L=r[2]*(.55+.45*Math.sin(t*1.4+r[3])),ox=Math.sin(t*.5+r[3])*.35,z=r[1]-travel;
          const a=camPoint([r[0]-L+ox,r[4],z]),b=camPoint([r[0]+L+ox,r[4],z]);if(a[2]<.6||b[2]<.6)continue;
          const pa=projectCam(a),pb=projectCam(b);if(!pa||!pb)continue;ctx.moveTo(pa.x,pa.y);ctx.lineTo(pb.x,pb.y)
        }
        ctx.stroke();ctx.restore()}})
    }
  }
  hillAt(x,wz){
    const h=this.hills;if(!h||x<h.minX||x>h.maxX||wz<h.minZ||wz>h.maxZ)return 0;
    const u=clamp(((x-h.ax)*h.dx+(wz-h.az)*h.dz)/h.len2,0,1),lx=h.ax+h.dx*u,lz=h.az+h.dz*u,dl=Math.hypot(x-lx,wz-lz);
    const far=h.endless?1:1-ease(clamp((dl-h.band[0])/h.band[1],0,1));if(far<=0)return 0;
    const along=u*h.len,de=Math.hypot(x-h.bx,wz-h.bz);
    // Level round the landing (a disc now the land carries on behind it too) and the destination.
    let g=ease(clamp((h.endless?Math.hypot(x-h.ax,wz-h.az):along)/50,0,1))*ease(clamp((de-h.endFlat)/50,0,1));if(g<=0)return 0;
    // v3073: once a city exit keeps this land, it lies flat under the city (see stopForJump)
    if(h.cutZ!=null){g*=ease(clamp((h.cutZ-wz)/24,0,1));if(g<=0)return 0}
    for(const o of h.obj){const dx=x-o[0];if(dx>o[3]||dx<-o[3])continue;const d=Math.hypot(dx,wz-o[1]);if(d<o[3]){g*=ease(clamp((d-o[2])/(o[3]-o[2]),0,1));if(g<=0)return 0}}
    const r=h.road;if(r&&wz>r.z0-30&&wz<r.z1+30){const ax=Math.abs(x-r.x);if(ax<30){g*=ease(clamp((ax-6)/24,0,1));if(g<=0)return 0}}
    const n=.5*Math.sin(x*.034+wz*.011+.4)+.32*Math.sin(wz*.029-x*.019+1.3)+.2*Math.sin(x*.071+wz*.053+.7)+.18*Math.sin(x*.013-wz*.021+2.1);
    const route=2.6*(.5+.5*Math.sin(along*.052+x*.012-1.2))*(.75+.25*Math.sin(along*.13+.4));
    const side=ease(clamp((dl-5)/16,0,1));
    return(route*(1-side)+(route*.5+3.6*clamp(.45+.55*n,0,1.3))*side)*far*g*h.amp
  }
  // A ground point with the hill under it, or null if it is behind the camera or so far
  // outside the view that it would project to a huge screen position.
  // Grid points repeat every frame and the ground does not change, so their heights are kept.
  hillGrid(x,wz){const h=this.hills;if(!h)return 0;if(h.memo.size>300000)h.memo.clear();const k=x*65536+wz;let v=h.memo.get(k);if(v===undefined){v=this.hillAt(x,wz);h.memo.set(k,v)}return v}
  hillPoint(x,wz){const q=camPoint([x,this.groundY+this.hillGrid(x,wz),wz-travel]);return q[2]>.5&&Math.abs(q[0])<q[2]*8?projectCam(q):null}
  hillLinePath(pts){let pen=false;for(const[x,wz]of pts){const p=this.hillPoint(x,wz);if(!p){pen=false;continue}if(pen)ctx.lineTo(p.x,p.y);else{ctx.moveTo(p.x,p.y);pen=true}}}
  // The whole grid, following the ground. Lines nowhere near the hills keep the cheap flat path.
  drawHillGround(){
    const h=this.hills;surfaceMask(this.groundY,560);
    const spacing=8,far=250,x0=Math.floor((shipX-far)/spacing)*spacing,x1=shipX+far,wz0=Math.floor((travel-far)/spacing)*spacing,wz1=travel+far;
    const nx=Math.floor((x1-x0)/spacing),nz=Math.floor((wz1-wz0)/spacing),xLast=x0+nx*spacing,wzLast=wz0+nz*spacing;
    const world=landingWorldColour();
    ctx.save();ctx.strokeStyle=world;ctx.lineWidth=VECTOR_LINE_WIDTH;ctx.globalAlpha=.55;ctx.beginPath();
    const g4=v=>Math.floor(v/4)*4,hz0=Math.max(wz0,g4(h.minZ)),hz1=Math.min(wzLast,g4(h.maxZ)+4),hx0=Math.max(x0,g4(h.minX)),hx1=Math.min(xLast,g4(h.maxX)+4);
    const flatZ=(x,a,b)=>{if(b>a)drawFlatSampledGridLine([x,this.groundY,a-travel],[x,this.groundY,b-travel],Math.max(1,Math.round((b-a)/spacing)))};
    const flatX=(wz,a,b)=>{if(b>a)drawFlatSampledGridLine([a,this.groundY,wz-travel],[b,this.groundY,wz-travel],Math.max(1,Math.round((b-a)/spacing)))};
    for(let ix=0;ix<=nx;ix++){const x=x0+ix*spacing;
      if(x<h.minX||x>h.maxX||hz1<=hz0){flatZ(x,wz0,wzLast);continue}
      flatZ(x,wz0,hz0);const pts=[];for(let wz=hz0;wz<=hz1+.001;wz+=4)pts.push([x,wz]);this.hillLinePath(pts);flatZ(x,hz1,wzLast)}
    for(let iz=0;iz<=nz;iz++){const wz=wz0+iz*spacing;
      if(wz<h.minZ||wz>h.maxZ||hx1<=hx0){flatX(wz,x0,xLast);continue}
      flatX(wz,x0,hx0);const pts=[];for(let x=hx0;x<=hx1+.001;x+=4)pts.push([x,wz]);this.hillLinePath(pts);flatX(wz,hx1,xLast)}
    ctx.stroke();ctx.restore();
    drawSharedSurfaceHorizon(this.groundY,405,1,world,world)
  }
  // The hills are solid: each strip of raised ground is a black-filled band with its grid
  // stroked on top, sorted with the trees by depth, so a hill hides whatever is behind it.
  appendHillStrips(scene,{minDepth=-Infinity,maxDepth=Infinity}={}){
    // v2210: pieces at most three cells wide, each sorted by its own depth, and a piece with
    // a point off to the side or behind the camera still draws the rest of itself (before,
    // the whole run was dropped, so near hills often hid nothing and trees showed through).
    const h=this.hills;if(!h)return[];const strip=4,grid=8,far=250,col=landingWorldColour(),CH=3,pieces=[];
    // v3029: with the land endless, the pieces come from a window round the drone (it can face
    // any way), and only those inside the view are built, so it costs about what the band did.
    // v3032 (Dave: glitchy crater, trees too): the rows of pieces always run across the view.
    // Facing mostly along x they are built in rows of constant x instead of constant z, so a
    // piece is never long along the line of sight. (a runs along a row, b steps between rows.)
    const fx=Math.sin(viewYaw),fz=Math.cos(viewYaw),sideways=Math.abs(fx)>Math.abs(fz);
    const P=sideways?(a,b)=>[b,a]:(a,b)=>[a,b],ac=sideways?travel:shipX,bc=sideways?shipX:travel;
    const hg=(a,b)=>this.hillGrid(...P(a,b)),hp=(a,b)=>this.hillPoint(...P(a,b));
    const as=[];for(let a=Math.floor((ac-far)/grid)*grid;a<=ac+far+grid;a+=grid)as.push(a);
    for(let b=Math.floor((bc-far)/strip)*strip;b<bc+far;b+=strip){
      const seen=k=>{const[x,z]=P((as[k]+as[k+1])/2,b+strip/2),rx=x-shipX,rz=z-travel,ahead=rx*fx+rz*fz,side=Math.abs(rx*fz-rz*fx);return ahead>-8&&side<ahead*1.3+16&&rx*rx+rz*rz<far*far};
      const raised=k=>Math.max(hg(as[k],b),hg(as[k+1],b),hg(as[k],b+strip),hg(as[k+1],b+strip))>.05;
      for(let i=0;i<as.length-1;){
        if(!seen(i)||!raised(i)){i++;continue}
        let j=i;while(j<as.length-1&&seen(j)&&raised(j)&&j-i<CH)j++;
        // Sorted by its farthest corner, not its middle: anything standing on a piece must be
        // drawn after it, or the piece paints over the foot of a tree or a crater on its far side.
        const run=as.slice(i,j+1),a0=run[0],a1=run[run.length-1],dc=(a,bb)=>{const[x,z]=P(a,bb);return camPoint([x,this.groundY+this.hillGrid(x,z),z-travel])[2]};
        const dMid=dc((a0+a1)/2,b+strip/2),d=Math.max(dMid,dc(a0,b),dc(a1,b),dc(a0,b+strip),dc(a1,b+strip));
        if(dMid>.5&&d>minDepth&&d<=maxDepth){const w0=b,w1=b+strip,[xa,za]=P(a0,w0),[xb,zb]=P(a1,w1);
          scene.push(pieces[pieces.length]={z:d,hill:{x0:Math.min(xa,xb),x1:Math.max(xa,xb),z0:Math.min(za,zb),z1:Math.max(za,zb)},draw:()=>{
            const back=run.map(a=>hp(a,w1)),front=run.map(a=>hp(a,w0));
            ctx.save();ctx.lineWidth=VECTOR_LINE_WIDTH;
            for(let s0=0;s0<run.length;){
              if(!back[s0]||!front[s0]){s0++;continue}
              let s1=s0;while(s1+1<run.length&&back[s1+1]&&front[s1+1])s1++;
              if(s1>s0){
                ctx.globalAlpha=1;ctx.fillStyle='#000';ctx.beginPath();ctx.moveTo(back[s0].x,back[s0].y);for(let k=s0;k<=s1;k++)ctx.lineTo(back[k].x,back[k].y);for(let k=s1;k>=s0;k--)ctx.lineTo(front[k].x,front[k].y);ctx.closePath();ctx.fill();
                ctx.strokeStyle=col;ctx.globalAlpha=.55;ctx.beginPath();
                for(let k=s0;k<=s1;k++){ctx.moveTo(front[k].x,front[k].y);ctx.lineTo(back[k].x,back[k].y)}
                if(Math.abs(w0/grid-Math.round(w0/grid))<1e-6){ctx.moveTo(front[s0].x,front[s0].y);for(let k=s0;k<=s1;k++)ctx.lineTo(front[k].x,front[k].y)}
                if(Math.abs(w1/grid-Math.round(w1/grid))<1e-6){ctx.moveTo(back[s0].x,back[s0].y);for(let k=s0;k<=s1;k++)ctx.lineTo(back[k].x,back[k].y)}
                ctx.stroke()}
              s0=s1+1}
            ctx.restore()}})}
        i=j
      }
    }
    return pieces   // v3079: appendScenery moves the pieces under rocks and trees ahead of them
  }
  meshBaseY(mesh){
    if(this.baseCache.has(mesh))return this.baseCache.get(mesh);
    let y=0;if(mesh?.v?.length)y=Math.min(...mesh.v.map(v=>v[1]));this.baseCache.set(mesh,y);return y
  }
  buildScenery(){
    this.trees.length=0;this.seed=0x504c4149;
    const rockMode=this.scenery==='rocks';
    const swamp=this.scenery==='swamp';
    const registry=swamp?globalThis.AgentXAlienSwampScenery:globalThis.AgentXForestScenery;
    const world=(!rockMode&&!swamp&&this.stage?.worldScenery!==false)?surfaceWorldKind():'temperate';
    this.worldKind=world;noteSurfaceWorld(world);
    const ids=swamp
      ?['swampReedTall','swampReedFan','swampReedWide','swampReedSpike','alienBulbPlantConnected','alienUmbrellaPlantConnected','alienEggPodFat','alienEggClusterFat']
      :(world==='volcanic'?['pineDeadSparse']:world==='ice'?['pineTall','pineYoung','pineDeadSparse','pineDeadSparse']:(world==='arid'?(landingWorldColour()===C.y?['cactusSaguaro','cactusSaguaro','cactusSaguaroOne','cactusBarrel','cactusOrgan','cactusPear','pineDeadSparse','pineDeadSparse']:['pineDeadSparse','pineDeadSparse','pineYoung']):['pineTall','pineBroad','pineYoung','pineDeadSparse']));
    const addTree=(id,x,wz,scale)=>{
      const fallback=swamp?(typeof alienSwampSceneryMesh==='function'?alienSwampSceneryMesh(id):null):(typeof forestSceneryMesh==='function'?forestSceneryMesh(id):null);
      const baseMesh=registry?.get?.(id)||fallback;if(!baseMesh)return;
      // The swamp approach uses the existing non-hostile alien foliage assets in the
      // same clump generator as the forest plains. No spitter-flower combat actors are
      // created here; this is scenery only.
      const mesh=swamp?baseMesh:forestShortTrunkMesh(baseMesh,id),y=this.groundY-this.meshBaseY(baseMesh)*scale;
      const obj={assetId:id,mesh,x,y,worldZ:wz,s:scale,rot:[0,this.rand()*Math.PI*2,0],col:resolvePaletteColor(baseMesh.singleColorKey)||C.g,hit:false};
      if(swamp&&String(id).startsWith('swampReed')){obj.my=1.55+this.rand()*.65;obj.mx=1.08+this.rand()*.22;obj.mz=1.0+this.rand()*.16}
      this.trees.push(obj)
    };
    const addRock=(x,wz,scale)=>{
      const mesh=asteroidMesh;if(!mesh)return;
      // Landmarks reserve physical space in the environment. Do not generate
      // rocks/trees there and then rely on a render-time hide/mask trick.
      if(this.sceneryReserved(x,wz,Math.max(1.5,scale*1.9)))return;
      const mx=1.05+this.rand()*1.25,my=.45+this.rand()*.62,mz=.95+this.rand()*1.1;
      const bury=.12+this.rand()*.18;
      const y=this.groundY-(this.meshBaseY(mesh)+bury)*scale*my;
      // v2350: rocks on the OSD world are yellow so they stand apart from its orange ground.
      const col=(world==='arid'||this.destination==='osd')&&landingWorldColour()===C.o?C.y:C.o;
      const obj={kind:'rock',mesh,x,y,worldZ:wz,s:scale,rot:[(this.rand()-.5)*.28,this.rand()*Math.PI*2,(this.rand()-.5)*.24],col,mx,my,mz,hit:false};
      this.trees.push(obj)
    };
    const addShard=(x,wz,scale)=>{
      if(this.sceneryReserved(x,wz,Math.max(1.5,scale*1.6)))return;
      // v1620: on ice worlds now and then a cryo-geyser instead: a low frosted vent that
      // throws up a tall white plume every few seconds. Never an obstacle.
      if(world==='ice'&&this.rand()<.12){const s=.9+this.rand()*.5;
        this.trees.push({kind:'rock',feature:'geyser',noHit:true,geyser:true,ph:this.rand()*20,period:5+this.rand()*4,mesh:surfaceCraterMesh,x,y:this.groundY+.02,worldZ:wz,s,rot:[0,this.rand()*Math.PI*2,0],col:C.w,mx:1,my:.8,mz:1,hit:false});return}
      // v3066: otherwise a serac, broken blocks of ice (environment-ice.js)
      if(world==='ice'&&typeof pickSeracFormation==='function'){const{mesh,s}=pickSeracFormation(()=>this.rand(),scale);if(this.sceneryReserved(x,wz,Math.max(1.5,mesh.reach*s)))return;
        this.trees.push({kind:'rock',feature:'serac',mesh,x,y:this.groundY-.05*s,worldZ:wz,s,rot:[0,this.rand()*Math.PI*2,0],col:C.w,mx:1,my:1,mz:1,hit:false,hitR:mesh.reach*s*.7,hitTop:mesh.tip*s,cullR:mesh.reach*s});return}
      if(world==='crystal'){
        // v3031: a formation instead of a lone spire. Mostly clusters and fans, now and then a
        // burst, and here and there an obelisk standing over the field.
        const roll=this.rand(),kind=roll<.38?'cluster':roll<.66?'fan':roll<.9?'burst':'obelisk',list=surfaceCrystalFormations[kind],mesh=list[Math.floor(this.rand()*list.length)];
        const s=scale*(kind==='obelisk'?.9+this.rand()*.5:.8+this.rand()*.55);if(this.sceneryReserved(x,wz,Math.max(1.5,mesh.reach*s)))return;
        const tint=this.rand();
        this.trees.push({kind:'rock',feature:'crystal',mesh,x,y:this.groundY-.05*s,worldZ:wz,s,rot:[0,this.rand()*Math.PI*2,0],col:tint<.72?C.c:(tint<.9?C.m:C.w),mx:1,my:1,mz:1,hit:false,hitR:mesh.reach*s*.7,hitTop:mesh.tip*s,glintY:mesh.tip});return
      }
      const crystal=world==='crystal',mesh=crystal?surfaceCrystalMesh:surfaceIceShardMesh;
      const mx=.78+this.rand()*.42,my=.72+this.rand()*.74,y=this.groundY-.10*scale*my;
      this.trees.push({kind:'rock',feature:world,mesh,x,y,worldZ:wz,s:scale,rot:[(this.rand()-.5)*.24,this.rand()*Math.PI*2,(this.rand()-.5)*.24],col:crystal?C.c:C.w,mx,my,mz:mx,hit:false})
    };
    const addReed=(x,wz,scale)=>{
      const reg=globalThis.AgentXAlienSwampScenery,reeds=['swampReedTall','swampReedFan','swampReedWide','swampReedSpike'],id=reeds[Math.floor(this.rand()*reeds.length)];
      const base=reg?.get?.(id)||(typeof alienSwampSceneryMesh==='function'?alienSwampSceneryMesh(id):null);if(!base)return;
      this.trees.push({assetId:id,mesh:base,x,y:this.groundY-this.meshBaseY(base)*scale,worldZ:wz,s:scale,rot:[0,this.rand()*Math.PI*2,0],col:resolvePaletteColor(base.singleColorKey)||C.g,hit:false,my:1.55+this.rand()*.65,mx:1.08+this.rand()*.22,mz:1.0+this.rand()*.16})
    };
    // Volcanic: mostly basalt columns and small cones, now and then a big cone that smokes.
    const addVolcanic=(x,wz,scale)=>{
      const cone=this.rand()<.62,big=cone&&this.rand()<.16,vent=cone&&!big&&this.rand()<.3,s=scale*(big?2.6+this.rand()*1.6:(cone?.9+this.rand()*.6:.5+this.rand()*.3));
      if(this.sceneryReserved(x,wz,Math.max(1.5,s*(cone?1.7:.9))))return;
      const mx=.85+this.rand()*.35,my=cone?.7+this.rand()*.5:.6+this.rand()*.4;
      this.trees.push({kind:'rock',feature:cone?'cone':'basalt',smoke:big,vent,ph:this.rand()*6,mesh:cone?surfaceCinderConeMesh:surfaceBasaltMesh,x,y:this.groundY-.06*s,worldZ:wz,s,rot:[0,this.rand()*Math.PI*2,0],col:vent?C.r:(cone?C.y:C.o),mx,my,mz:mx,hit:false})
    };
    const addFeature=(x,wz,scale)=>{if(world==='arid')addRock(x,wz,scale*1.05);else if(world==='wet')addReed(x,wz,scale);else if(world==='volcanic')addVolcanic(x,wz,scale);else addShard(x,wz,scale)};
    // v1520: a moon's plains are pocked with impact craters, their rims kept below flying
    // height so they are scenery, never obstacles. (Called after the clumps, below.)
    // v3037 (Dave: craters even when they are not involved in the mission). Moons no longer get
    // decorative craters: a crater looks just like a core site, so the only craters are the core
    // sites themselves (buildSurvey). Kept as a no-op for the callers.
    this.addMoonCraters=()=>{};
    const addClump=(centreX,centreWZ,count,xSpread,zSpread,baseScale=1,allowSingles=false)=>{
      for(let i=0;i<count;i++){
        const x=centreX+(this.rand()-.5)*xSpread,wz=centreWZ+(this.rand()-.5)*zSpread;
        if(rockMode)addRock(x,wz,baseScale*(.86+this.rand()*.46));
        else if(world==='crystal'||world==='ice'||(world!=='temperate'&&this.rand()<SURFACE_WORLD_MIX[world]))addFeature(x,wz,baseScale*(.86+this.rand()*.40));   // v3031: no trees on crystal worlds, v3066 nor on ice
        else {
          const id=ids[Math.floor(this.rand()*ids.length)];
          addTree(id,x,wz,baseScale*(.88+this.rand()*.34))
        }
      }
      if(allowSingles&&this.rand()<.18){
        const sx=centreX+(this.rand()<.5?-1:1)*(xSpread*.85+2+this.rand()*5),sz=centreWZ+(this.rand()-.5)*(zSpread*1.6),ss=baseScale*(.84+this.rand()*.26);
        if(rockMode)addRock(sx,sz,ss);else if(world==='crystal'||world==='ice'||(world!=='temperate'&&this.rand()<SURFACE_WORLD_MIX[world]))addFeature(sx,sz,ss);else addTree(ids[Math.floor(this.rand()*ids.length)],sx,sz,ss)
      }
    };
    this._addClump=addClump;   // v3029: the endless land's tiles use it too
    const requestedClumps=Number(rockMode?(this.stage?.rockClumps??this.stage?.treeClumps):this.stage?.treeClumps);
    const clumps=clamp(Math.round(Number.isFinite(requestedClumps)?requestedClumps:9),0,18);
    if(clumps<=0)return;
    // Preserve the original route-side clumps. These are the nearer decorative groups
    // that keep the surface from reading as a billiard table.
    for(let c=0;c<clumps;c++){
      const u=38+(this.routeLength-92)*(c+.28+this.rand()*.44)/Math.max(1,clumps);
      const side=this.rand()<.5?-1:1,centreX=side*(12+this.rand()*30),count=rockMode?(2+Math.floor(this.rand()*3)):(3+Math.floor(this.rand()*4));
      addClump(centreX,u,count,rockMode?(12+this.rand()*8):8.0,rockMode?(10+this.rand()*8):9.0,rockMode?(1.12+this.rand()*.52):1.0,false)
    }
    // Fill the *sides* of the plains with grouped scenery rather than lone objects.
    // For the OSD delivery run this becomes desert-like rock clusters instead of trees.
    const sideClumps=Math.max(10,Math.min(18,clumps+6));
    for(const side of[-1,1])for(let c=0;c<sideClumps;c++){
      const centreWZ=-86+(this.routeLength+210)*(c+.12+this.rand()*.76)/sideClumps;
      const lane=(c%3),nearFar=lane===0?34:lane===1?56:82;
      const centreX=side*(nearFar+this.rand()*(lane===2?18:14));
      const count=rockMode?(2+Math.floor(this.rand()*3)+(lane===2?1:0)):(4+Math.floor(this.rand()*5)+(lane===2?1:0));
      const xSpread=rockMode?(10+this.rand()*12+(lane===2?5:0)):(6.5+this.rand()*6.0+(lane===2?4.0:0));
      const zSpread=rockMode?(12+this.rand()*16+(lane===2?10:0)):(10+this.rand()*14+(lane===2?8:0));
      const baseScale=rockMode?(1.02+this.rand()*.48):(.92+this.rand()*.28);
      addClump(centreX,centreWZ,count,xSpread,zSpread,baseScale,true)
    }
    // A few extra distant side masses keep the horizon from feeling empty without
    // creating another planted strip straight ahead.
    const farMasses=4+Math.floor(clumps*.35);
    for(const side of[-1,1])for(let i=0;i<farMasses;i++){
      const centreX=side*(78+this.rand()*48),centreWZ=this.routeLength-12+i*18+this.rand()*42;
      addClump(centreX,centreWZ,rockMode?(4+Math.floor(this.rand()*3)):(6+Math.floor(this.rand()*4)),rockMode?(18+this.rand()*16):(12+this.rand()*10),rockMode?(22+this.rand()*24):(18+this.rand()*20),rockMode?(1.08+this.rand()*.44):(.96+this.rand()*.24),false)
    }
    // v3004 (Dave: just a tiny strip where it has contour or any trees). The clumps above
    // line the route, so the field either side, where relay masts, survey points and crash
    // sites send the drone, was bare. Fill it: about two clumps in three cells of 36 by 44,
    // jittered, out to 140 either side of the destination line. The straight run to the
    // destination and its own reserved ground stay clear.
    if(!swamp)for(let wz=-40;wz<this.routeLength+60;wz+=44)for(let gx=-140;gx<=140;gx+=36){
      if(this.rand()<.34)continue;
      const cx=this.targetX+gx+(this.rand()-.5)*26,cz=wz+(this.rand()-.5)*34;
      if(Math.abs(cx-this.targetX)<16||Math.hypot(cx-this.targetX,cz-this.targetWorldZ)<70||this.sceneryReserved(cx,cz,14))continue;
      addClump(cx,cz,rockMode?(2+Math.floor(this.rand()*3)):(3+Math.floor(this.rand()*4)),rockMode?(10+this.rand()*8):(7+this.rand()*5),rockMode?(10+this.rand()*10):(8+this.rand()*7),rockMode?(1.02+this.rand()*.46):(.9+this.rand()*.3),true)
    }
    this.addMoonCraters()
  }
  // v1140 SURVEY RUN: optional survey markers on the plains (stage.surveyPoints, 2-4).
  // Pass close to each one before the destination accepts you. Until then the yellow
  // nav diamond points at the nearest open marker and the destination stays closed.
  // Scenery is cleared round each marker so it can always be flown through low.
  // v1510 CRASH RECOVERY: the same markers can be crash sites instead (stage.crashSites):
  // a wreck half buried in the plain with smoke rising off it, scanned by flying over.
  // v1670 RELAY REPAIR: or downed relay masts, blinking red until X flies past to reset them.
  buildSurvey(n,mode='survey'){
    if(mode===true)mode='crash';const crash=mode==='crash';
    this.survey=[];this.surveyNagT=0;this.surveyMode=SURVEY_TEXT[mode]?mode:'survey';this.surveyCrash=crash;
    const count=clamp(Math.round(Number(n)||0),0,4);if(!count)return;
    for(let i=0;i<count;i++){
      // v3040 (Dave: survey points should be further apart). They used to sit 20 to 46 off the route
      // and close together. Now 45 to 115 off it, either side, spread along the whole run and at
      // least 110 apart, so the job is a sweep of the land rather than a short wiggle.
      let p=null;
      for(let tries=0;tries<24&&!p;tries++){
        const u=.14+(.72*(i+.5)/count)+(this.rand()-.5)*.1,side=(i+(tries>12?1:0))%2?1:-1,q={x:this.targetX+side*(45+this.rand()*70),worldZ:this.routeLength*u,done:false};
        if(this.survey.every(o=>Math.hypot(o.x-q.x,o.worldZ-q.worldZ)>=110)||tries===23)p=q
      }
      const side=Math.sign(p.x-this.targetX)||1;
      if(crash){const mesh=(typeof pickEnemyFighterMesh==='function'?pickEnemyFighterMesh():null)||routeDiversion?.CIV_MESH;if(mesh){p.kind='crash';p.mesh=mesh;p.s=3.2+this.rand()*.8;p.rot=[-.3-this.rand()*.15,this.rand()*Math.PI*2,-.45+this.rand()*.2];p.noLabel=true}}
      if(mode==='relay'){p.kind='relay';p.yaw=this.rand()*Math.PI*2;p.off=side*3.2}
      if(mode==='core')p.kind='core';
      this.survey.push(p)
    }
    // v1930: each core site sits in a crater of its own (rim about 9 units out, never an
    // obstacle), so the dive has an obvious target.
    if(mode==='core')for(const p of this.survey)this.trees.push({kind:'rock',feature:'crater',noHit:true,coreSite:true,mesh:surfaceCraterMesh,x:p.x,y:this.groundY+.02,worldZ:p.worldZ,s:6,rot:[0,this.rand()*Math.PI*2,0],col:landingWorldColour(),mx:1,my:.8,mz:1,hit:false});
    this.trees=this.trees.filter(t=>t.coreSite||!this.survey.some(p=>Math.hypot(t.x-p.x,t.worldZ-p.worldZ)<9+(t.feature==='cone'?1.5*t.s*(t.mx||1):0)))
  }
  // v1180 LAND DIVERSION: about one board plains approach in four carries an off-route
  // distress beacon from a stranded ground crew. Optional, like the space diversions:
  // fly over it to relay their position (+1 standing with the client, counts towards
  // Good Samaritan). No pay and no loot. Never on story, agent, training or DEV runs,
  // and never alongside a survey.
  buildBeacon(){
    this.beacon=null;this.beaconSeen=false;this.beaconSay=null;
    const m=typeof campaign!=='undefined'?campaign.currentMission:null,force=this.forceBeacon;this.forceBeacon=false;
    if(!m||this.survey?.length||this.stage?.type!=='surface_destination_approach')return;
    if(!force&&(m.training||m.devTest||m.devTemplateTest||m.devGroundTest||m.kind==='story'||m.factionChain||m.factionEpilogue||!m.templateId||Math.random()>=.25))return;
    const side=Math.random()<.5?-1:1;
    this.beacon={x:this.targetX+side*(32+Math.random()*30),worldZ:this.routeLength*(.32+Math.random()*.3),done:false};
    // v1430: almost half are a crash site instead: a scorched wreck half buried in the
    // plain, smoke rising off it, worth flying over for salvage rights or a survivor.
    if(Math.random()<.45){const b=this.beacon,mesh=(typeof pickEnemyFighterMesh==='function'?pickEnemyFighterMesh():null)||routeDiversion?.CIV_MESH;
      if(mesh){b.kind='crash';b.mesh=mesh;b.s=3.4;b.rot=[-.32,Math.random()*Math.PI*2,-.45]}}
    this.trees=this.trees.filter(t=>Math.hypot(t.x-this.beacon.x,t.worldZ-this.beacon.worldZ)>=9)
  }
  updateBeacon(){
    // A result line that could not show (speech on screen) is retried until it can.
    if(this.beaconSay&&typeof callout==='function'&&callout(this.beaconSay,2))this.beaconSay=null;
    const b=this.beacon;if(!b||b.done)return;
    const d=Math.hypot(b.x-shipX,b.worldZ-travel);
    const crash=b.kind==='crash';
    if(!this.beaconSeen&&d<(crash?190:150)&&typeof callout==='function'&&callout(crash?'CRASH SITE · OFF ROUTE':'DISTRESS BEACON · OFF ROUTE',1.8))this.beaconSeen=true;
    if(crash&&d<10){
      b.done=true;const m=campaign?.currentMission,r=Math.random();
      const o=r<.5?{outcome:'salvage',say:'CRASH SITE SCANNED · SALVAGE RIGHTS LOGGED',text:'Crash site salvage logged',pay:m?Math.round(m.pay*.06/50)*50:0,rep:0}
        :r<.8?{outcome:'survivor',say:'SURVIVOR FOUND · RESCUE CALLED IN',text:'Crash survivor found',pay:0,rep:campaign.factions?.[m?.faction]?2:0}
        :{outcome:'stripped',say:'WRECK ALREADY PICKED CLEAN',text:'Crash site already stripped',pay:0,rep:0};
      if(m)(m.diversions||(m.diversions=[])).push({kind:'crashSite',outcome:o.outcome,text:o.text,pay:o.pay,xp:0,rep:o.rep,repFaction:o.rep?m.faction:null});
      if(!(typeof callout==='function'&&callout(o.say,2)))this.beaconSay=o.say;if(o.outcome!=='stripped')SoundFX.objectiveComplete?.();return
    }
    if(!crash&&d<8.5){
      // Recorded like a space diversion: the standing and the stats land on success (review fix).
      b.done=true;const m=campaign?.currentMission;
      if(m)(m.diversions||(m.diversions=[])).push({kind:'landBeacon',outcome:'relayed',text:'Stranded crew located',pay:0,xp:0,rep:campaign.factions?.[m.faction]?1:0,repFaction:m.faction});
      if(!(typeof callout==='function'&&callout('STRANDED CREW LOCATED · POSITION RELAYED',2)))this.beaconSay='STRANDED CREW LOCATED · POSITION RELAYED';SoundFX.objectiveComplete?.()
    }
  }
  drawBeacon(){
    const b=this.beacon;if(!b)return;
    if(b.kind==='crash')return this.drawCrashSmoke(b);
    if(b.done)return;
    const g=camPoint([b.x,this.groundY,b.worldZ-travel]),t=camPoint([b.x,this.groundY+3.4,b.worldZ-travel]);
    if(!(g[2]>.3&&t[2]>.3&&g[2]<280))return;
    const a=projectCam(g),p=projectCam(t);if(!a||!p)return;
    const al=clamp(1.15-g[2]/280,.3,.9),r=6+Math.sin(this.navPulse*5)*1.2;
    line(a.x,a.y,p.x,p.y,C.m,1,al*.8);
    line(p.x,p.y-r,p.x+r,p.y,C.m,1.1,al);line(p.x+r,p.y,p.x,p.y+r,C.m,1.1,al);line(p.x,p.y+r,p.x-r,p.y,C.m,1.1,al);line(p.x-r,p.y,p.x,p.y-r,C.m,1.1,al);
    if(g[2]<200){ctx.textAlign='center';ctx.font='400 8px Consolas,monospace';ctx.strokeStyle=C.m;ctx.globalAlpha=al;ctx.strokeText('DISTRESS',p.x,p.y-r-6);ctx.globalAlpha=1;ctx.textAlign='left'}
  }
  // A wreck rests nose down with its lowest point just on the plain (the ground is drawn
  // as lines, so anything below it would show through rather than look buried).
  crashRestY(b){
    if(b.restY===undefined){let lo=Infinity;for(const v of b.mesh?.v||[]){const q=rotate([v[0]*b.s,v[1]*b.s,v[2]*b.s],b.rot);lo=Math.min(lo,q[1])}b.restY=this.groundY-(Number.isFinite(lo)?lo:0)-.03}
    return b.restY
  }
  // Smoke off the wreck: soft rings rising and spreading on the wind, and a marker until
  // the site has been looked at.
  drawCrashSmoke(b){
    const g=camPoint([b.x,this.groundY,b.worldZ-travel]);if(!(g[2]>.3&&g[2]<320))return;
    const t=this.navPulse,al=clamp(1.15-g[2]/320,.25,.85);
    ctx.save();ctx.lineWidth=VECTOR_LINE_WIDTH;ctx.strokeStyle=C.w;
    for(let k=0;k<7;k++){const u=(t*.22+k/7)%1,q=camPoint([b.x+u*u*6,this.groundY+1.2+u*15,b.worldZ-travel+u*2]);if(q[2]<=.3)continue;const p=projectCam(q);if(!p)continue;
      const r=Math.max(1.5,p.k*(.5+u*2.2));ctx.globalAlpha=al*(1-u)*.6;ctx.beginPath();ctx.ellipse(p.x,p.y,r,r*.45,0,0,Math.PI*2);ctx.stroke()}
    if(!b.done&&!b.noLabel&&g[2]<230){const p=projectCam(camPoint([b.x,this.groundY+5,b.worldZ-travel]));
      if(p){ctx.globalAlpha=al;ctx.textAlign='center';ctx.font='400 8px Consolas,monospace';ctx.strokeStyle=C.o;ctx.strokeText('CRASH SITE',p.x,p.y);ctx.textAlign='left'}}
    ctx.restore()
  }
  surveyLeft(){return (this.survey||[]).filter(p=>!p.done)}
  playVoiceIf(key,priority){if(key&&audio?.hasVoice?.(key))audio.playVoice(key,{once:false,priority})}
  proceedVoiceKey(){return{city:'proceedToCity',forest:'proceedToForest',swamp:'proceedToSwamp',osd:'proceedToOsdCompound'}[this.destination]||'proceedToCity'}
  surveyNext(){return this.surveyLeft().sort((a,b)=>Math.hypot(a.x-shipX,a.worldZ-travel)-Math.hypot(b.x-shipX,b.worldZ-travel))[0]||null}
  updateSurvey(dt){
    if(!this.survey?.length)return;
    const intro=this.surveyIntro;if(intro){intro.wait-=dt;if(intro.wait<=0||(typeof callout==='function'&&callout(intro.text,2.6))){
      this.playVoiceIf(SURVEY_VOICE[this.surveyMode||'survey']?.intro,true);
      this.surveyIntro=null}}
    this.surveyNagT=Math.max(0,this.surveyNagT-dt);
    for(const p of this.survey){
      if(p.done)continue;const pd=Math.hypot(p.x-shipX,p.worldZ-travel);
      // v1930: a core only counts on a low pass across the bowl (hold down). Too high and
      // the sampler cannot reach: say so, once per pass, and the site stays open.
      if(p.kind==='core'){p.highT=Math.max(0,(p.highT||0)-dt);if(pd>=5.5)continue;if(shipY>-2.15){if(p.highT<=0&&typeof callout==='function'&&callout('TOO HIGH · COME ROUND AND DIVE INTO THE CRATER',1.6))p.highT=4;continue}}
      else if(pd>=8.5)continue;
      {
      p.done=true;const total=this.survey.length,got=total-this.surveyLeft().length;
      const T=SURVEY_TEXT[this.surveyMode||'survey'];
      // v3040: a field job that ends here sends its readings by uplink; one with more to do
      // (Core Samples, a physical case) heads for the depot.
      const onward=typeof campaign!=='undefined'&&campaign.hasMoreStages?.(),sent=this.surveyMode==='relay'?'LOGS SENT':'READINGS SENT';
      if(typeof callout==='function')callout(got<total?T.got(got,total):(this.destination==='field'?T.done.replace(/PROCEED TO DESTINATION$/,onward?'HEADING FOR THE DEPOT':sent):T.done),1.8);
      SoundFX.objectiveComplete?.();
      // Every one gets its line, the last too; then the destination's line queues after it.
      // v3035 (Dave: no voice after all the samples): on a field job the last one says where the
      // drone goes next instead (if that line is recorded, else the usual one).
      const V=SURVEY_VOICE[this.surveyMode||'survey'];
      if(got>=total&&this.destination==='field'&&V?.done&&audio?.hasVoice?.(V.done))this.playVoiceIf(V.done,true);
      else this.playVoiceIf(V?.got,false);
      if(got>=total&&this.destination!=='field')this.playVoiceIf(this.proceedVoiceKey(),false)
    }}
  }
  buildSkyline(){
    this.skyline.length=0;
    const all=globalThis.AgentXCityBuildings?.list||[];
    const usable=all.filter(m=>m?.id!=='penthousehatchtower');
    const pick=()=>usable.length?usable[Math.floor(this.rand()*usable.length)]:null;
    // Broad skyline at the destination boundary. At very long range these are drawn
    // as simple tower boxes; as they approach, the real city meshes take over.
    for(let i=0;i<19;i++){
      const band=(i-9)/9;
      const mesh=pick();
      const h=11+this.rand()*17+(1-Math.abs(band))*7;
      const scale=mesh?h/Math.max(.001,mesh.cityHeight||6):1;
      const w=mesh?(mesh.cityWidth||3)*scale:(4+this.rand()*3);
      const d=mesh?(mesh.cityDepth||2)*scale:(4+this.rand()*4);
      const x=this.targetX+band*48+(this.rand()-.5)*4.5;
      const wz=this.targetWorldZ+22+this.rand()*72;
      const roll=this.rand();
      this.skyline.push({x,worldZ:wz,h,w,d,mesh,scale,col:roll>.90?C.w:(roll>.78?C.y:C.g)})
    }
  }
  buildForestBoundary(){
    this.skyline.length=0;this.forestBands.length=0;this.forestFront.length=0;
    this.seed=0x46525354;
    // The destination forest is made from real pine geometry, not a mountain-like
    // canopy silhouette. Several staggered rows build a readable woodland mass at
    // distance while leaving a genuine opening around Forest Nav for the route in.
    // v1310: the edge is as dense as the forest run behind it, five staggered rows
    // deep, and the opening is only the width of the run's lane (half 3.2 where it
    // starts), so the wood reads as one dark wall with a path cut into it rather
    // than loose rows either side of a wide gap. Further rows line just the lane, so
    // looking in through the opening the path carries on into the trees.
    const registry=globalThis.AgentXForestScenery,ids=['pineTall','pineBroad','pineYoung'];
    for(let row=0;row<11;row++)for(const side of [-1,1])for(let i=0;i<(row<5?20:5);i++){
      const id=ids[Math.floor(this.rand()*ids.length)],base=registry?.get?.(id)||(typeof forestSceneryMesh==='function'?forestSceneryMesh(id):null);
      if(!base)continue;
      const scale=1.18+this.rand()*1.42+(i%5===0?.48:0),gap=4.8+(row%3)*.35;
      const x=this.targetX+side*(gap+i*2.8+this.rand()*1.2+(row%2)*1.4);
      const wz=this.targetWorldZ+6+row*5+this.rand()*2.5;
      const mesh=forestShortTrunkMesh(base,id),y=this.groundY-this.meshBaseY(base)*scale;
      this.forestFront.push({assetId:id,mesh,x,y,worldZ:wz,s:scale,rot:[0,this.rand()*Math.PI*2,0]})
    }
    // v1320: past the lined stretch the lane closes in trees, as if it bends away
    // among them, so the opening never shows a straight gap to the horizon.
    for(let row=0;row<3;row++)for(let i=-2;i<=2;i++){
      const id=ids[Math.floor(this.rand()*ids.length)],base=registry?.get?.(id)||(typeof forestSceneryMesh==='function'?forestSceneryMesh(id):null);
      if(!base)continue;
      const scale=1.3+this.rand()*1.3,x=this.targetX+i*2.6+(row%2)*1.3+this.rand()*.8,wz=this.targetWorldZ+44+row*4.5+this.rand()*2;
      const mesh=forestShortTrunkMesh(base,id),y=this.groundY-this.meshBaseY(base)*scale;
      this.forestFront.push({assetId:id,mesh,x,y,worldZ:wz,s:scale,rot:[0,this.rand()*Math.PI*2,0]})
    }
  }
  buildSwampBoundary(){
    this.skyline.length=0;this.forestBands.length=0;this.forestFront.length=0;
    this.seed=0x5357414d;
    const registry=globalThis.AgentXAlienSwampScenery;
    const reeds=['swampReedTall','swampReedFan','swampReedWide','swampReedSpike'];
    const accents=['alienBulbPlantConnected','alienUmbrellaPlantConnected','alienEggPodFat','alienEggClusterFat'];
    // v3027 (Dave: we see a gap even though this is where we enter dense swamp). The edge
    // was three loose rows either side of a 15 wide opening with nothing behind it, so the
    // way in read as an empty gap. Now it is built like the forest edge: five dense rows
    // either side of an opening only as wide as the swamp lane (half about 4.5), further
    // rows lining the lane, and a closing clump where the lane bends away, so the swamp
    // reads as one wall with a path cut into it.
    const add=(id,x,wz,big=1,nearOnly=false)=>{
      const accent=accents.includes(id),base=registry?.get?.(id)||(typeof alienSwampSceneryMesh==='function'?alienSwampSceneryMesh(id):null);if(!base)return;
      const scale=((accent?.98:1.18)+this.rand()*(accent?.42:.80))*big;
      const y=this.groundY-this.meshBaseY(base)*scale,obj={assetId:id,mesh:base,x,y,worldZ:wz,s:scale,rot:[0,this.rand()*Math.PI*2,0],col:resolvePaletteColor(base.singleColorKey)||C.g};
      if(String(id).startsWith('swampReed')){obj.my=1.65+this.rand()*.58;obj.mx=1.12+this.rand()*.20;obj.mz=1.0+this.rand()*.16}
      if(nearOnly)obj.nearOnly=true;
      this.forestFront.push(obj)
    };
    const pick=(i,row)=>(i+row)%5===2?accents[(i+row)%accents.length]:reeds[(i*3+row)%reeds.length];
    for(let row=0;row<11;row++)for(const side of[-1,1])for(let i=0;i<(row<5?18:4);i++)
      add(pick(i,row),this.targetX+side*(5.0+(row%3)*.3+i*2.9+this.rand()*1.2+(row%2)*1.4),this.targetWorldZ+4+row*5+this.rand()*2.5,1,row>=2);
    // v3029: from far off the two front rows already read as a solid wall, so the rows behind
    // them (nearOnly) are drawn only within 150, where the lane into the swamp shows.
    for(let row=0;row<3;row++)for(let i=-2;i<=2;i++)
      add(pick(i+2,row),this.targetX+i*2.7+(row%2)*1.3+this.rand()*.8,this.targetWorldZ+60+row*4.5+this.rand()*2,1.1);
  }
  treeWithinTurnMargin(q,scale=1){
    // Reject trees well outside the current view before hidden-line removal. The
    // extra 22% screen-width guard band keeps scenery active ahead of a turn, while
    // avoiding the much larger off-screen workload of the previous 36% margin.
    if(!q||q[2]<=.3)return false;
    const f=Math.min(W,viewH)*1.09,k=f/q[2],px=W*.5+q[0]*k;
    const treePad=Math.min(W*.16,Math.max(16,3.2*scale*k));
    const turnPad=W*.22+treePad;
    return px>=-turnPad&&px<=W+turnPad
  }
  drawForestBoundary(){
    const front=this.visibleForestFront;front.length=0;
    for(const t of this.forestFront){
      const z=t.worldZ-travel,q=camPoint([t.x,t.y,z]),d=q[2];
      if(d>.3&&d<390&&this.treeWithinTurnMargin(q,t.s)){t._plainsDepth=d;t._plainsViewZ=z;front.push(t)}
    }
    front.sort((a,b)=>b._plainsDepth-a._plainsDepth);
    for(const t of front)drawLayeredForestTree({type:'forestApproachTree',assetId:t.assetId,x:t.x,y:t.y,z:t._plainsViewZ,s:t.s,rot:t.rot},t.mesh,t.assetId,.90)
  }
  begin(stage=this.stage){
    if(!this.active)this.prepare(stage);
    this.active=true;this.finishing=false;this.finishT=0;this.navPulse=0;this.lastHandoff=null;this.manualComplete=false;
    mode='play';phase='destinationApproach';modeT=phaseT=0;travel=0;
    fighters.length=0;asteroids.length=0;groundTargets.length=0;bolts.length=0;hazards.length=0;shots.length=0;playerMissiles.length=0;
    inputX=inputY=aimX=aimY=0;spaceYawVel=spacePitchVel=0;surfaceVX=surfaceVY=0;
    // Do not land neatly opposite the destination. Start laterally displaced and
    // looking farther away from it so the player actually has to acquire the marker.
    const side=this.rand()<.5?-1:1;
    shipX=side*(17+this.rand()*13);shipY=-1.42;
    viewYaw=side*(.28+this.rand()*.28);viewPitch=.015;viewRoll=0;
    audio.music.setMode('calm');this.setupHills(shipX,0);
    // The survey instruction waits (up to six seconds) for any spoken line to clear.
    {const lines=(planetLandingBody==='moon'&&Math.random()<.5)?SURFACE_WORLD_CHATTER.moon:SURFACE_WORLD_CHATTER[this.worldKind||'temperate'],m=typeof campaign!=='undefined'?campaign.currentMission:null;
      this.chatter=(lines&&m&&!m.training&&!m.devGroundTest&&this.scenery!=='rocks'&&this.scenery!=='swamp'&&!this.survey?.length&&Math.random()<.7)?{text:lines[Math.floor(Math.random()*lines.length)],wait:7,delay:4.5}:null}
    if(this.survey?.length)this.surveyIntro={text:SURVEY_TEXT[this.surveyMode||'survey'].intro(this.survey.length,this.destination==='forest'?'FOREST':(this.destination==='canyon'?'CANYON':'CITY')).replace(this.destination==='field'?/ · THEN THE \w+$/:/^$/,''),wait:6};
    else if(this.destination==='swamp'){say('PROCEED TO SWAMP',.85);if(audio.hasVoice?.('proceedToSwamp'))audio.playVoice('proceedToSwamp',{once:false,priority:true})}
    else if(this.destination==='osd'){say('PROCEED TO OSD FACILITY',.85);this.playVoiceIf('proceedToOsdCompound',true)}
    else if(this.destination==='canyon'){say('PROCEED TO CANYON',.85);this.playVoiceIf('mesaAheadFlyTheCanyon',true)}
    else audio.playVoice(this.destination==='forest'?'proceedToForest':'proceedToCity',{once:false,priority:true});
    this.chooseWeather()
  }
  stopForJump(){
    this.active=false;this.finishing=false;this.skyline.length=0;this.forestBands.length=0;this.forestFront.length=0;
    // v3015 (Dave: leaving a city showed flat, boring land). A city approach keeps its land
    // (hills, trees, rocks, stacks, fissures, masts) so the city exit flies back over it.
    this.landKept=this.destination==='city'&&!!this.keptAt;
    if(this.landKept){this.traffic=[];this.beacon=null;
      // v3073 (Dave: leaving the city after a pickup, it's like there is a double floor and I'm
      // stuck between them). The land rolls everywhere (v3029), so the kept land's hills ran on
      // under the city's own streets and showed through them as a second floor. Everything from
      // the handover point on is the city's ground: the hills level out before it and nothing
      // of the land stands there.
      const cut=this.keptAt.z;
      if(this.hills){this.hills.cutZ=cut;this.hills.memo?.clear?.();for(const t of this.trees){if(t.hy!=null){t.hy=this.hillAt(t.x,t.worldZ);t.y=(t.baseY??t.y)+Math.max(0,t.hy-.25)}}}
      this.trees=this.trees.filter(t=>t.worldZ<cut-2);this.fissures=(this.fissures||[]).filter(f=>f.pts.every(p=>p[1]<cut-2));for(const f of this.fissures)f.hy=null;
      if(this.stacks)this.stacks=this.stacks.filter(s=>s.worldZ<cut-6);
      if(this.survey)this.survey=this.survey.filter(s=>s.worldZ<cut-2);
      if(this.lakes)this.lakes=this.lakes.filter(l=>l.z+l.rz<cut)
    }else this.trees.length=0
  }
  // The kept land, drawn from the city's frame: city travel 0 is where the approach handed
  // over, and city x is approach x less the handover offset. Entries go into the caller's
  // painter list with their real camera depth, so buildings and land sort together.
  withKeptFrame(offX,fn){
    const t0=travel,x0=shipX;travel=this.keptAt.z+t0;shipX=x0+offX;
    try{return fn()}finally{travel=t0;shipX=x0}
  }
  appendKeptLand(scene,offX){
    if(!this.landKept||this.active)return;const tmp=[];
    this.withKeptFrame(offX,()=>this.appendScenery(tmp));
    for(const it of tmp){const draw=it.draw;scene.push({depth:it.z,draw:()=>this.withKeptFrame(offX,draw)})}
  }
  // Trees and rocks on the kept land are solid on the way out too. Returns true on a hit.
  keptLandHit(offX){
    if(!this.landKept||this.active)return false;
    const x=shipX+offX,z=this.keptAt.z+travel;
    for(const t of this.trees){if(t.hit||t.noHit)continue;const dz=t.worldZ-z;if(Math.abs(dz)>1.4)continue;
      const r=t.kind==='rock'?.55*t.s*Math.max(t.mx||1,t.mz||1)+.3:.34+.34*t.s,top=t.y+(t.kind==='rock'?1.1*t.s*(t.my||1):4.4*t.s);
      if(Math.abs(t.x-x)<r&&shipY<top){t.hit=true;return true}}
    return false
  }
  consumeHandoff(){const h=this.lastHandoff;this.lastHandoff=null;return h}
  distance(){return Math.hypot(this.targetX-shipX,this.targetWorldZ-travel)}
  bearing(){return Math.atan2(this.targetX-shipX,this.targetWorldZ-travel)}
  updateSteering(dt,magX,magY){
    if(!this.active||phase!=='destinationApproach')return;
    // v2190: steer as if the land were flat, then put the hill under the drone back.
    shipY-=this.hillAt(shipX,travel);
    if(this.finishing){
      // Final city-limit convergence is gentle autopilot, not a teleport. It makes
      // the modular hand-off into the +Z city street continuous after an arbitrary
      // plains arrival heading.
      const err=wrapAngle(this.bearing()-viewYaw);
      viewYaw=wrapAngle(viewYaw+clamp(err,-.72*dt,.72*dt));
      shipX=lerp(shipX,this.targetX,clamp(dt*.62,0,1));
      inputX=moveToward(inputX,0,dt*3.5);inputY=moveToward(inputY,0,dt*3.5)
    }else{
      viewYaw=wrapAngle(viewYaw+magX*dt*1.24)
    }
    viewPitch=lerp(viewPitch,(this.finishing?0:magY*.30),clamp(dt*4.0,0,1));
    viewRoll=lerp(viewRoll,this.finishing?0:-magX*.42,clamp(dt*4.4,0,1));
    const runSpeed=this.speed*(this.finishing?.90:1),vx=Math.sin(viewYaw)*runSpeed,vz=Math.cos(viewYaw)*runSpeed;
    surfaceVX=vx;shipX+=vx*dt;travel+=vz*dt;surfaceDistance+=runSpeed*dt;
    const finishY=(this.destination==='forest'||this.destination==='swamp'||this.destination==='canyon')?-1.88:-1.22;
    const targetY=this.finishing?finishY:(-1.48-magY*1.12),targetVY=clamp((targetY-shipY)*2.35,-2.8,2.8);
    surfaceVY=moveToward(surfaceVY,targetVY,dt*4.6);shipY+=surfaceVY*dt;shipY+=this.hillAt(shipX,travel)
  }
  update(dt){
    if(!this.active||phase!=='destinationApproach')return;
    this.navPulse+=dt;this.treeHitCD=Math.max(0,this.treeHitCD-dt);
    if(this.stackField){this.stacksCollide(dt);if(mode==='dead')return}
    if(this.treeHitCD<=0){
      for(const t of this.trees){
        if(t.hit||t.noHit)continue;const dz=t.worldZ-travel,dx=t.x-shipX;
        // v3066: a pressure ridge is long: hit where the drone is over its footprint and below
        // its crest there (environment-ice.js).
        if(t.feature==='ridge'){const R=t.ridge,al=-dx*t.ax[0]-dz*t.ax[1],ac=dx*t.ax[1]-dz*t.ax[0];if(Math.abs(al)>R.L/2||Math.abs(ac)>R.T+.4)continue;
          const k=clamp((al+R.L/2)/R.step,0,R.crest.length-1.001),i=Math.floor(k),h=lerp(R.crest[i],R.crest[i+1],k-i);if(shipY>=this.groundY+(t.hy||0)+h)continue;
          t.hit=true;this.treeHitCD=.82;damage('ICE RIDGE');if(mode==='dead')return;break}
        // v1520: cones and basalt collide over their real footprint (a cone only where its
        // flank is higher than the drone), other scenery keeps the old narrow trunk test.
        if(t.feature==='cone'||t.feature==='basalt'){const mx=t.mx||1,R=(t.feature==='cone'?1.5:.8)*t.s*mx,d=Math.hypot(dx,dz);if(d>=R)continue;
          const h=t.feature==='cone'?1.5*t.s*(t.my||1)*(1-d/R):2.2*t.s*(t.my||1);if(shipY>=this.groundY+(t.hy||0)+h)continue;
          t.hit=true;this.treeHitCD=.82;damage('ROCK');if(mode==='dead')return;break}
        const radius=t.hitR??(.34+.34*t.s),top=this.groundY+(t.hy||0)+(t.hitTop??4.8*t.s);
        if((t.hitR?Math.hypot(dx,dz)<radius:Math.abs(dz)<1.15&&Math.abs(dx)<radius)&&shipY<top){t.hit=true;this.treeHitCD=.82;damage(t.kind==='rock'?'ROCK':'TREE');if(mode==='dead')return;break}
      }
    }
    this.updateSurvey(dt);this.updateBeacon();this.updateTraffic(dt);
    if(this.weather&&this.weatherIntro>0){this.weatherIntro-=dt;if(this.weatherIntro<=0&&!(typeof callout==='function'&&callout(this.weather.say,2.2)))this.weatherIntro=.5}
    const ch=this.chatter;if(ch){if(ch.delay>0)ch.delay-=dt;else{ch.wait-=dt;if(ch.wait<=0)this.chatter=null;else if(!(speechSubtitleT>0)&&typeof callout==='function'&&callout(ch.text,1.8))this.chatter=null}}
    // v3030 (Dave: core samples sends me to the city, I do not know why). On a field job there
    // is no destination: once every marker is done the drone climbs away from the plains and
    // the job goes on to the depot with what it gathered.
    if(this.destination==='field'){
      if(this.survey?.length&&!this.surveyLeft().length){
        this.liftT=(this.liftT||0)+dt;
        if(this.liftT>2.2&&!this.lifted&&!audio.voicePlaying&&!audio.voiceQueue?.length){this.lifted=true;beginSurfaceExit({scene:'plains',continueMission:!!campaign.hasMoreStages?.()})}
      }
      return
    }
    const d=this.distance();
    if(!this.finishing&&d<78&&this.surveyLeft?.().length){
      if(this.surveyNagT<=0&&typeof callout==='function'&&callout(SURVEY_TEXT[this.surveyMode||'survey'].nag(this.surveyLeft().length),1.6))this.surveyNagT=5;
      return
    }
    if(!this.finishing&&d<78){this.finishing=true;this.finishT=0;say(this.destination==='canyon'?'CANYON MOUTH':this.destination==='forest'?'FOREST EDGE':(this.destination==='swamp'?'SWAMP EDGE':(this.destination==='osd'?'OSD FACILITY AHEAD':'CITY LIMITS')),.60)}
    if(this.finishing){
      this.finishT+=dt;
      const headingError=Math.abs(wrapAngle(this.bearing()-viewYaw));
      if(d<=this.entryRadius&&(headingError<.20||this.finishT>2.8)){
        this.lastHandoff={x:shipX,y:shipY,yaw:viewYaw,pitch:viewPitch,roll:viewRoll,distance:d,destination:this.destination};
        this.keptAt={x:shipX,z:travel};
        if(this.stage?.manualCompletion)this.manualComplete=true;
        else scenarioFlow.completeCurrentStage()
      }
    }
  }
  drawGround(){
    if(this.hills)return this.drawHillGround();
    surfaceMask(this.groundY,560);
    const spacing=8,far=250,x0=Math.floor((shipX-far)/spacing)*spacing,x1=shipX+far;
    const wz0=Math.floor((travel-far)/spacing)*spacing,wz1=travel+far;
    const nx=Math.floor((x1-x0)/spacing),nz=Math.floor((wz1-wz0)/spacing);
    const xLast=x0+nx*spacing,wzLast=wz0+nz*spacing;
    const world=landingWorldColour(),gridCol=this.destination==='osd'?C.o:world,baseCol=this.destination==='osd'?C.o:world;
    ctx.save();ctx.strokeStyle=gridCol;ctx.lineWidth=VECTOR_LINE_WIDTH;ctx.globalAlpha=.55;ctx.beginPath();let any=false;
    for(let ix=0;ix<=nx;ix++){
      const x=x0+ix*spacing;
      if(drawFlatSampledGridLine([x,this.groundY,wz0-travel],[x,this.groundY,wzLast-travel],nz))any=true
    }
    for(let iz=0;iz<=nz;iz++){
      const wz=wz0+iz*spacing;
      if(drawFlatSampledGridLine([x0,this.groundY,wz-travel],[xLast,this.groundY,wz-travel],nx))any=true
    }
    if(any)ctx.stroke();ctx.restore();
    drawSharedSurfaceHorizon(this.groundY,405,1,gridCol,baseCol)
  }
  appendScenery(scene,{minDepth=-Infinity,maxDepth=Infinity}={}){
    if(!Array.isArray(scene))return scene;
    const strips=this.appendHillStrips(scene,{minDepth,maxDepth})||[];
    if(this.stackField)this.appendStacks(scene,{minDepth,maxDepth});
    // v2200: on rolling ground each fissure lies on the slope and is sorted in with the hills
    // (just ahead of the strip it lies on), so a hill in front hides it.
    if(this.hills)for(const f of this.fissures||[]){const mid=f.pts[f.pts.length>>1],d=camPoint([mid[0],this.groundY+this.hillAt(mid[0],mid[1]),mid[1]-travel])[2];
      if(d>.4&&d<300&&d>minDepth&&d<=maxDepth)scene.push({z:d-3,draw:()=>this.drawFissures([f])})}
    // v1550: ground traffic on the city road.
    for(const v of this.traffic||[]){const z=v.worldZ-travel,q=camPoint([v.x,v.y,z]);
      if(q[2]>.3&&q[2]<220&&q[2]>minDepth&&q[2]<=maxDepth)scene.push({z:q[2],draw:()=>jackalDelivery.drawCivilianCarFast(v,z)})}
    // v1670: relay masts beside their markers, a light at the top: blinking red while down,
    // steady green once reset.
    for(const b of this.survey||[])if(b.kind==='relay'){const x=b.x+b.off,z=b.worldZ-travel,q=camPoint([x,this.groundY+3.5,z]);
      if(q[2]>.3&&q[2]<320&&q[2]>minDepth&&q[2]<=maxDepth)scene.push({z:q[2],draw:()=>{
        drawMesh({type:'relayMast',x,y:this.groundY,z,s:1,rot:[0,b.yaw,0]},surfaceRelayMastMesh,C.w,clamp(1.1-q[2]/320,.35,.9));
        const on=b.done||Math.sin((this.navPulse||0)*7+b.yaw)>0,lq=camPoint([x,this.groundY+8.8,z]);if(!on||lq[2]<=.3)return;const p=projectCam(lq);if(!p)return;
        const r=Math.max(2.5,Math.min(8,p.k*.35));ctx.save();ctx.strokeStyle=b.done?C.g:C.r;ctx.lineWidth=VECTOR_LINE_WIDTH*1.5;ctx.globalAlpha=.95;ctx.beginPath();ctx.moveTo(p.x-r,p.y);ctx.lineTo(p.x+r,p.y);ctx.moveTo(p.x,p.y-r);ctx.lineTo(p.x,p.y+r);ctx.stroke();ctx.restore()}})}
    // v1510: crash-site survey markers carry a wreck of their own, smoking until scanned.
    for(const b of this.survey||[])if(b.kind==='crash'){const z=b.worldZ-travel,q=camPoint([b.x,this.crashRestY(b),z]);
      if(q[2]>.3&&q[2]<300&&q[2]>minDepth&&q[2]<=maxDepth)scene.push({z:q[2],draw:()=>{drawMesh({type:'crashWreck',x:b.x,y:this.crashRestY(b),z,s:b.s,rot:b.rot},b.mesh,C.w,clamp(1.1-q[2]/300,.35,.9));if(!b.done)this.drawCrashSmoke(b)}})}
    // v1430: the crash site's wreck, nose down and half buried in the plain.
    {const b=this.beacon;if(b?.kind==='crash'){const z=b.worldZ-travel,q=camPoint([b.x,this.crashRestY(b),z]);
      if(q[2]>.3&&q[2]<260&&q[2]>minDepth&&q[2]<=maxDepth)scene.push({z:q[2],draw:()=>drawMesh({type:'crashWreck',x:b.x,y:this.crashRestY(b),z,s:b.s,rot:b.rot},b.mesh,C.w,clamp(1.1-q[2]/260,.35,.9))})}}
    for(const t of this.trees){
      const z=t.worldZ-travel,q=camPoint([t.x,t.y,z]),d=q[2];
      if(!(d>.3&&d<205&&d>minDepth&&d<=maxDepth&&this.treeWithinTurnMargin(q,t.cullR||t.s*Math.max(t.mx||1,t.mz||1))))continue;
      // Store the camera depth on the painter entry, not as render order hidden
      // inside drawTrees(). This lets a destination object (the tutorial bunker)
      // and its foreground scenery participate in one far-to-near surface list.
      // v3079 (Dave: the big rock gets cut off and flicks in and out). A hill piece under the
      // front half of a wide rock sorted as nearer than the rock (the rock sorts by its centre),
      // so its black fill painted over the rock's foot, and as the drone moved the order flipped
      // back and forth. Every hill piece the rock stands on is now drawn before it; hills truly
      // in front still hide it, and rocks and trees still sort among themselves by their centres.
      // A tree stands on its trunk, not its crown, so it counts a third of its spread.
      const foot=this.footprintR(t)*(t.kind==='rock'?1:.35);
      if(foot>0)for(const e of strips){const h=e.hill;if(t.x+foot<h.x0||t.x-foot>h.x1||t.worldZ+foot<h.z0||t.worldZ-foot>h.z1)continue;
        const cx=clamp(t.x,h.x0,h.x1),cz=clamp(t.worldZ,h.z0,h.z1);if(Math.hypot(cx-t.x,cz-t.worldZ)<foot&&e.z<d+.01)e.z=d+.01}
      scene.push({z:d,draw:()=>{
        if(t.kind==='rock'){
          drawMesh({type:'plainsRock',x:t.x,y:t.y,z,s:t.s,mx:t.mx||1,my:t.my||1,mz:t.mz||1,rot:t.rot||[0,0,0]},t.mesh,t.col||C.o,clamp(1.02-d/220,.28,.84));
          if(t.smoke)this.drawConeSmoke(t,z);else if(t.vent)this.drawVentFountain(t,z);else if(t.geyser)this.drawGeyser(t,z);else if(t.feature==='crystal')this.drawGlint(t,z,d);
          return
        }
        drawLayeredForestTree({type:'plainsTree',assetId:t.assetId,x:t.x,y:t.y,z,s:t.s,rot:t.rot},t.mesh,t.assetId,.88)
      }})
    }
    return scene
  }
  // How far a piece of scenery reaches out from its centre along the ground (its mesh's widest
  // point times its scale), kept per mesh.
  footprintR(t){
    const m=t.mesh;if(!m?.v)return 0;
    let r=footprintCache.get(m);if(r==null){r=0;for(const v of m.v)r=Math.max(r,Math.hypot(v[0],v[2]));footprintCache.set(m,r)}
    return r*t.s*Math.max(t.mx||1,t.mz||1)
  }
  appendTrees(scene,options={}){return this.appendScenery(scene,options)} // compatibility
  drawTrees(options={}){
    const scene=[];this.appendScenery(scene,options);this.drawObjectScene(scene)
  }
  appendSkyline(scene){
    if(this.destination==='osd')return scene;
    if(this.destination==='forest'||this.destination==='swamp'||this.destination==='canyon'){
      for(const t of this.forestFront){
        if(t.rock){const q=camPoint([t.x,t.y+6,t.worldZ-travel]),d=q[2];if(!(d>.3&&d<420&&this.treeWithinTurnMargin(q,t.R*3)))continue;
          scene.push({z:d,draw:()=>drawMesh({type:'canyonBluff',x:t.x,y:t.y,z:t.worldZ-travel,s:1,rot:[0,0,0],fadeZ:d*.35},t.mesh,C.o,clamp(1.06-d/560,.32,.92))});continue}
        const z=t.worldZ-travel,q=camPoint([t.x,t.y,z]),d=q[2];
        if(!(d>.3&&d<(t.nearOnly?150:390)&&this.treeWithinTurnMargin(q,t.s)))continue;   // v3029: back rows only up close
        scene.push({z:d,draw:()=>drawLayeredForestTree({type:'forestApproachTree',assetId:t.assetId,x:t.x,y:t.y,z:t.worldZ-travel,s:t.s,rot:t.rot},t.mesh,t.assetId,.90)})
      }
      return scene
    }
    for(const b of this.skyline){
      const z=b.worldZ-travel,d=camPoint([b.x,this.groundY+b.h*.5,z])[2];if(d<=.3||d>560)continue;
      scene.push({z:d,draw:()=>{
        if(d>135)drawMesh({type:'citySkylineOccluder',x:b.x,y:this.groundY+b.h*.5,z,s:.5,mx:b.w,my:b.h,mz:b.d,rot:[0,0,0]},courierFixtureBoxMesh,'#000',1);
        if(d>305||!b.mesh)drawMesh({type:'farCityTower',x:b.x,y:this.groundY+b.h*.5,z,s:.5,mx:b.w,my:b.h,mz:b.d,rot:[0,0,0]},courierFixtureBoxMesh,b.col,clamp(1.05-d/720,.38,.72));
        else jackalDelivery.drawBuilding(b,d)
      }})
    }
    return scene
  }
  drawSkyline(){const scene=[];this.appendSkyline(scene);this.drawObjectScene(scene)}
  appendEnvironmentObjects(scene){this.appendSkyline(scene);this.appendScenery(scene);return scene}
  drawNavigation(){
    this.drawBeacon?.();
    const next=this.surveyNext?.();
    // Each open marker stands on a faint pole so its range reads against the ground.
    for(const p of this.surveyLeft?.()||[]){
      const g=camPoint([p.x,this.groundY,p.worldZ-travel]),t=camPoint([p.x,this.groundY+3.2,p.worldZ-travel]);
      if(g[2]>.3&&t[2]>.3&&g[2]<260){const a=projectCam(g),b=projectCam(t);if(a&&b)line(a.x,a.y,b.x,b.y,C.c,1,clamp(1.1-g[2]/260,.25,.7))}
    }
    if(next){
      for(const p of this.surveyLeft()){
        if(p===next)continue;const sq=camPoint([p.x,this.groundY+3.2,p.worldZ-travel]),sp=sq[2]>.2?projectCam(sq):null;
        if(sp&&sp.x>=0&&sp.x<=W&&sp.y>=0&&sp.y<=viewH){const r=5;line(sp.x,sp.y-r,sp.x+r,sp.y,C.c,1,.7);line(sp.x+r,sp.y,sp.x,sp.y+r,C.c,1,.7);line(sp.x,sp.y+r,sp.x-r,sp.y,C.c,1,.7);line(sp.x-r,sp.y,sp.x,sp.y-r,C.c,1,.7)}
      }
    }
    if(!next&&this.destination==='field')return;
    const tx=next?next.x:this.targetX,twz=next?next.worldZ:this.targetWorldZ;
    const q=camPoint([tx,this.groundY+(next?3.2:6.8),twz-travel]);
    const p=q[2]>.2?projectCam(q):null,on=!!(p&&p.x>=0&&p.x<=W&&p.y>=0&&p.y<=viewH);
    if(on){
      const pulse=1.5+Math.sin(this.navPulse*4.2)*1.5,r=9+pulse;
      line(p.x,p.y-r,p.x+r,p.y,C.y,1.15,.92);line(p.x+r,p.y,p.x,p.y+r,C.y,1.15,.92);
      line(p.x,p.y+r,p.x-r,p.y,C.y,1.15,.92);line(p.x-r,p.y,p.x,p.y-r,C.y,1.15,.92);
      line(p.x-3,p.y,p.x+3,p.y,C.c,1,.9);line(p.x,p.y-3,p.x,p.y+3,C.c,1,.9);
      const navLabel=next?SURVEY_TEXT[this.surveyMode||'survey'].nav:this.destination==='bunker'?'BUNKER NAV':(this.destination==='canyon'?'CANYON NAV':this.destination==='forest'?'FOREST NAV':(this.destination==='swamp'?'SWAMP NAV':(this.destination==='osd'?'OSD NAV':'CITY NAV')));
      ctx.textAlign='center';ctx.font='400 8px Consolas,monospace';ctx.strokeStyle=C.y;ctx.strokeText(navLabel,p.x,p.y-r-7);ctx.textAlign='left'
    }else{
      const edge=hudEdgeCue(q,0),x=edge.x,y=edge.y,dx=edge.dx,dy=edge.dy,tx=-dy,ty=dx,depth=8,width=12,bx=x-dx*depth;
      line(bx+tx*width*.5,y-dy*depth+ty*width*.5,x,y,C.y,1.3,.88);line(x,y,bx-tx*width*.5,y-dy*depth-ty*width*.5,C.y,1.3,.88)
    }
  }
  // v1640: wildlife on green and blue worlds: two or three flocks wheeling over the plains,
  // each a loose cloud of small flapping V shapes. Scenery only.
  buildFlocks(){
    this.flocks=[];this.skimmers=[];this.gliders=[];this.critters=[];
    const m=typeof campaign!=='undefined'?campaign.currentMission:null;if(!m||m.training)return;
    if(this.scenery==='swamp'){this.buildSwampFlyers();return}
    if(this.destination==='osd')this.buildCritters();
    if(!(this.worldKind==='temperate'||this.worldKind==='wet')||this.scenery==='rocks')return;
    for(let n=0,N=2+Math.floor(this.rand()*2);n<N;n++){
      const cx=this.targetX+(this.rand()-.5)*220,cz=40+this.rand()*(this.routeLength+60),r=14+this.rand()*20,y=this.groundY+7+this.rand()*8,dir=this.rand()<.5?-1:1;
      this.flocks.push({cx,cz,r,y,dir,a:this.rand()*6.28,w:(.18+this.rand()*.12)*dir,birds:Array.from({length:6+Math.floor(this.rand()*6)},()=>({dx:(this.rand()-.5)*7,dy:(this.rand()-.5)*2.5,dz:(this.rand()-.5)*7,ph:this.rand()*6}))})
    }
  }
  // v2330 swamp wildlife, scenery only. Skimmers: small flocks darting low over the water,
  // which scatter up and outward when the drone passes over them. Gliders: one or two big
  // slow manta shapes riding high and far off, for a sense of scale.
  buildSwampFlyers(){
    const T=this.targetWorldZ,X=this.targetX;
    // v2340 (Dave: did not see any): more flocks, strung along the route itself, bigger and white.
    for(let n=0,N=9+Math.floor(this.rand()*3);n<N;n++){
      const z0=30+(T-60)*(n+this.rand()*.8)/N,x0=X*clamp(z0/T,0,1)+(this.rand()-.5)*44,ang=(this.rand()-.5)*2.6,len=26+this.rand()*30;
      this.skimmers.push({x0,z0,dx:Math.sin(ang),dz:Math.cos(ang),len,speed:5+this.rand()*4,ph:this.rand()*10,h:1.1+this.rand()*1.1,spook:0,
        birds:Array.from({length:8+Math.floor(this.rand()*7)},()=>({dx:(this.rand()-.5)*6,dy:(this.rand()-.5)*.8,dz:(this.rand()-.5)*6,ph:this.rand()*6}))})
    }
    for(let n=0,N=2+(this.rand()<.5?1:0);n<N;n++){
      const side=n%2?-1:1;
      this.gliders.push({cx:X*.6+side*(45+this.rand()*40),cz:T*(.3+.25*n+.15*this.rand()),r:30+this.rand()*25,y:this.groundY+18+this.rand()*10,w:(.1+this.rand()*.05)*(this.rand()<.5?-1:1),a:this.rand()*6.28,ph:this.rand()*6,span:7+this.rand()*3})
    }
  }
  // v2730 (Dave: could see birds through the land). Given the object scene, each flock and
  // manta is sorted in with the hill strips so a rise in front hides it. Without one (the
  // self-test) they draw at once as before.
  drawSwampFlyers(scene){
    if(!this.skimmers?.length&&!this.gliders?.length)return;const t=this.navPulse||0,dt=Math.min(.05,this._flyT==null?0:Math.max(0,t-this._flyT));this._flyT=t;
    const out=(z,fn)=>{const run=()=>{ctx.save();ctx.lineWidth=VECTOR_LINE_WIDTH;fn();ctx.restore()};if(scene)scene.push({z,draw:run});else run()};
    for(const f of this.skimmers){
      const u=((t+f.ph)*f.speed)%(2*f.len),s=u<f.len?u:2*f.len-u,dir=u<f.len?1:-1;
      const cx=f.x0+f.dx*s,cz=f.z0+f.dz*s;
      if(Math.hypot(cx-shipX,cz-travel)<18)f.spook=Math.min(1,f.spook+dt*3);else f.spook=Math.max(0,f.spook-dt*.25);
      const sp=ease(f.spook),gy=this.groundY+(this.hills?this.hillAt(cx,cz):0)+f.h+sp*5,c=camPoint([cx,gy,cz-travel]);if(c[2]<3||c[2]>280)continue;
      out(c[2]-1,()=>{
      ctx.strokeStyle=C.w;ctx.globalAlpha=clamp(1.2-c[2]/280,.4,.95);ctx.beginPath();
      for(const b of f.birds){
        const spread=1+sp*3.2,q=camPoint([cx+b.dx*spread+Math.sin(t*2.1+b.ph)*.5,gy+b.dy+sp*b.ph*.5+Math.sin(t*3+b.ph)*.2,cz+b.dz*spread+dir*Math.cos(t*1.7+b.ph)*.4-travel]);
        if(q[2]<2)continue;const p=projectCam(q);if(!p)continue;
        const k=clamp(p.k*.45,2.6,11),flap=Math.sin(t*(16+sp*8)+b.ph)*.6;ctx.moveTo(p.x-k,p.y-k*flap);ctx.lineTo(p.x,p.y+k*.15);ctx.lineTo(p.x+k,p.y-k*flap)
      }
      ctx.stroke()})
    }
    for(const g of this.gliders){
      const a=g.a+t*g.w,cx=g.cx+Math.sin(a)*g.r,cz=g.cz+Math.cos(a)*g.r,hd=a+(g.w>0?Math.PI/2:-Math.PI/2),fx=Math.sin(hd),fz=Math.cos(hd),rx=fz,rz=-fx;
      const c=camPoint([cx,g.y,cz-travel]);if(c[2]<14||c[2]>460)continue;
      // v2700: a solid manta, wings beating slowly and banked into the circle it rides.
      // v2710 (Dave: the movement was barely perceptible): a full, quicker wing beat that
      // lifts the body on each downstroke, a faster circuit and a steeper bank.
      const beat=t*2.4+g.ph,bob=-Math.sin(beat-.9)*g.span*.13;
      out(c[2],()=>{mantaMesh.pose(beat,(g.w>0?1:-1)*.5);
        drawMesh({x:cx,y:g.y+bob,z:cz-travel,s:g.span,rot:[0,hd,0]},mantaMesh,C.m,clamp(1.25-c[2]/460,.35,.9))})
    }
  }
  // v2370 (Dave: occasional critters like rabbits or mice). A few small animals on the
  // OSD world's plains, scenery only: they nibble, hop about, and bolt away from the drone
  // when it passes low over them. Small white quad mechs, so they are only seen up close.
  buildCritters(){
    // v2380 (Dave: skitter really fast between rocks): they start tucked in beside a rock.
    // v2400 (Dave: had to hunt hard for them, and they mostly stood still): twice as many,
    // only at rocks near the route, bigger, and far less time resting between dashes.
    const T=this.targetWorldZ,X=this.targetX,rocks=this.trees.filter(t=>t.kind==='rock'&&!t.feature&&t.worldZ>20&&t.worldZ<T-60&&Math.abs(t.x-X*clamp(t.worldZ/T,0,1))<42);if(!rocks.length)return;
    for(let n=0,N=22+Math.floor(this.rand()*6);n<N;n++){
      const r=rocks[Math.floor(this.rand()*rocks.length)],a=this.rand()*6.28,d=this.critterRockRadius(r);
      const rabbit=this.rand()<.6;
      this.critters.push({x:r.x+Math.sin(a)*d,wz:r.worldZ+Math.cos(a)*d,rabbit,s:rabbit?.7+this.rand()*.2:.45+this.rand()*.1,h:this.rand()*6.28,wait:this.rand()*1.5,target:null,rock:r})
    }
  }
  critterRockRadius(r){return 1.1*r.s*Math.max(r.mx||1,r.mz||1)+.6}
  // A rock to run to: within reach, not the one it is at, and away from the drone if fleeing.
  critterNextRock(c,flee){
    const rocks=this._critRocks||(this._critRocks=this.trees.filter(t=>t.kind==='rock'&&!t.feature));let best=null,bs=-1e9;
    for(const r of rocks){if(r===c.rock)continue;const d=Math.hypot(r.x-c.x,r.worldZ-c.wz);if(d<4||d>(flee?34:26))continue;
      const sc=Math.random()*10+(flee?Math.hypot(r.x-shipX,r.worldZ-travel)*.6:0);if(sc>bs){bs=sc;best=r}}
    if(!best)return false;const a=Math.atan2(c.x-best.x,c.wz-best.worldZ)+(Math.random()-.5)*1.2,d=this.critterRockRadius(best);
    c.rock=best;c.target=[best.x+Math.sin(a)*d,best.worldZ+Math.cos(a)*d];return true
  }
  appendCritters(scene){
    if(!this.critters?.length)return;const t=this.navPulse||0,dt=Math.min(.05,this._critT==null?0:Math.max(0,t-this._critT));this._critT=t;
    for(const c of this.critters){
      // Hide beside a rock, then skitter flat out to another one. The drone passing low
      // sends them running for cover further away.
      const near=Math.hypot(c.x-shipX,c.wz-travel)<18&&shipY-this.groundY<6;
      let speed=0;
      if(c.target){
        const dx=c.target[0]-c.x,dz=c.target[1]-c.wz,d=Math.hypot(dx,dz);c.h=Math.atan2(dx,dz);
        speed=c.rabbit?13:15;const step=Math.min(d,speed*dt);c.x+=dx/d*step||0;c.wz+=dz/d*step||0;
        if(d<.4){c.target=null;c.wait=near?.2:.4+Math.random()*1.4}
      }else{c.wait-=dt;if((near&&c.wait<1)||c.wait<=0){if(!this.critterNextRock(c,near))c.wait=.5+Math.random()*1}}
      const gy=this.groundY+(this.hills?this.hillAt(c.x,c.wz):0),hop=0;
      const q=camPoint([c.x,gy,c.wz-travel]);if(q[2]<1||q[2]>110)continue;
      // v2380 (Dave: not 2D rabbits, mini quad mechs): each critter is a small four-legged
      // mech built with the ground armour's own builder, leg rig and knee solver, posed each
      // frame. Rabbits bound (front pair, then hind pair), mice trot.
      c.amp=moveToward(c.amp||0,speed?1:0,dt*6);c.gait=(c.gait||0)+dt*(speed?(c.rabbit?6:8):0);
      const M=critterMechMesh(c);M.pose(c);
      scene.push({z:q[2],draw:()=>drawMesh({type:'critterMech',x:c.x,y:gy+hop*.4,z:c.wz-travel,s:c.s,rot:[0,c.h+Math.PI,0]},M,C.w,.9)})
    }
  }
  drawFlocks(scene){
    this.drawSwampFlyers(scene);
    if(!this.flocks?.length)return;const t=this.navPulse||0;
    const out=(z,fn)=>{const run=()=>{ctx.save();ctx.lineWidth=VECTOR_LINE_WIDTH;ctx.strokeStyle=C.w;fn();ctx.restore()};if(scene)scene.push({z,draw:run});else run()};
    for(const f of this.flocks){
      const a=f.a+t*f.w,cx=f.cx+Math.sin(a)*f.r,cz=f.cz+Math.cos(a)*f.r,c=camPoint([cx,f.y,cz-travel]);if(c[2]<6||c[2]>340)continue;
      out(c[2],()=>{ctx.globalAlpha=clamp(1.1-c[2]/340,.25,.75);ctx.beginPath();
      for(const b of f.birds){const q=camPoint([cx+b.dx+Math.sin(t*.7+b.ph)*.8,f.y+b.dy+Math.sin(t*1.3+b.ph)*.4,cz+b.dz-travel]);if(q[2]<4)continue;const p=projectCam(q);if(!p)continue;
        const s=clamp(p.k*.35,1.5,7),flap=Math.sin(t*9+b.ph)*.7;ctx.moveTo(p.x-s,p.y-s*flap);ctx.lineTo(p.x,p.y);ctx.lineTo(p.x+s,p.y-s*flap)}
      ctx.stroke()})
    }
  }
  // v1550: a road runs in to the city across the plains, with a little ground traffic on
  // it in both directions (the city's own hover cars, vans and haulers, drawn the same
  // way). Scenery only: they run below flying height and nothing collides with them.
  buildTraffic(){
    this.traffic=[];this.road=null;
    if(this.destination!=='city'||this.scenery==='rocks'||this.scenery==='swamp'||typeof jackalDelivery==='undefined')return;
    const cars=globalThis.AgentXCivilianTraffic?.list||[];if(!cars.length)return;
    this.road={x:this.targetX,z0:-90,z1:this.targetWorldZ-8};
    this.trafficRoadClear();
    const palette=[[C.w,3],[C.c,2.5],[C.r,1.5],[C.u,2],[C.m,1.5],[C.o,1.5],[C.y,.8]];
    const pickCol=()=>{let r=this.rand()*palette.reduce((n,p)=>n+p[1],0);for(const[c,w]of palette){r-=w;if(r<=0)return c}return C.w};
    for(let i=0;i<8;i++){
      const tot=cars.reduce((n,m)=>n+(m.trafficWeight||1),0);let r=this.rand()*tot,mesh=cars[cars.length-1];for(const m of cars){r-=(m.trafficWeight||1);if(r<=0){mesh=m;break}}
      const authoredW=Math.max(.001,mesh.trafficWidth||1),authoredD=Math.max(.001,mesh.trafficDepth||2);
      let meshScale=(mesh.trafficTargetDepth?mesh.trafficTargetDepth*(.94+this.rand()*.12):1.85+this.rand()*.55)/authoredD;if(authoredW*meshScale>1.16)meshScale=1.16/authoredW;
      const out=i%2===0;   // even ones head for the city, odd ones come away from it
      this.traffic.push({mesh,meshScale,w:authoredW*meshScale,h:.5,d:authoredD*meshScale,sameDirection:out,x:this.road.x+(out?1.25:-1.25),y:this.groundY+.32,
        worldZ:this.road.z0+this.rand()*(this.road.z1-this.road.z0),speed:12+this.rand()*7,col:mesh.fixedColour?C[mesh.fixedColour]:pickCol()})
    }
  }
  // Nothing grows on the road.
  trafficRoadClear(){const r=this.road;if(!r)return;this.trees=this.trees.filter(t=>t.feature==='crater'||!(Math.abs(t.x-r.x)<4+(t.s||1)*1.2&&t.worldZ>r.z0-5&&t.worldZ<r.z1+5))}
  updateTraffic(dt){
    const r=this.road;if(!r||!this.traffic?.length)return;
    for(const v of this.traffic){v.worldZ+=(v.sameDirection?1:-1)*v.speed*dt;if(v.worldZ>r.z1)v.worldZ=r.z0;if(v.worldZ<r.z0)v.worldZ=r.z1}
  }
  drawRoad(){
    const r=this.road;if(!r)return;
    ctx.save();ctx.lineWidth=VECTOR_LINE_WIDTH;ctx.strokeStyle=C.w;ctx.globalAlpha=.32;ctx.beginPath();
    const segs=Math.max(4,Math.round((r.z1-r.z0)/10));
    for(const dx of[-2.7,2.7])drawFlatSampledGridLine([r.x+dx,this.groundY+.02,r.z0-travel],[r.x+dx,this.groundY+.02,r.z1-travel],segs);
    ctx.stroke();ctx.restore()
  }
  // v1480: glowing fissures across a volcanic plain, built once per landing. Each is a
  // crooked crack with a red core and dimmer orange lips that pulse slowly.
  buildFissures(){
    this.fissures=[];if(this.worldKind!=='volcanic')return;
    // Seen from two units up a flat crack is a hairline, so most of them lie across the
    // line from the landing to the target, they are wide, and embers spit up out of them.
    for(let n=0;n<60;n++){
      const u=this.rand();let wz=-10+u*(this.targetWorldZ+60),x=this.targetX*clamp(u,0,1)+(this.rand()-.5)*(n<40?150:320),a=Math.PI/2+(this.rand()-.5)*1.6;x-=Math.sin(a)*18;wz-=Math.cos(a)*18;const pts=[[x,wz]];
      for(let k=0,K=6+Math.floor(this.rand()*7);k<K;k++){a+=(this.rand()-.5)*.9;const L=3+this.rand()*5;x+=Math.sin(a)*L;wz+=Math.cos(a)*L;pts.push([x,wz])}
      this.fissures.push({pts,w:.7+this.rand()*.8,ph:this.rand()*6})
    }
  }
  drawFissures(list=this.fissures){
    if(!list?.length)return;
    const y=this.groundY+.04,t=this.navPulse||0,embers={};
    ctx.save();ctx.lineWidth=VECTOR_LINE_WIDTH;ctx.lineJoin='round';
    for(const f of list){
      // v2200: each crack point carries the ground height under it (worked out once).
      if(this.hills&&!f.hy)f.hy=f.pts.map(p=>this.hillAt(p[0],p[1]));const fh=i=>f.hy?f.hy[i]:0;
      const mid=f.pts[f.pts.length>>1],mq=camPoint([mid[0],y+fh(f.pts.length>>1),mid[1]-travel]),dq=mq[2];if(dq<-40||dq>300)continue;
      if(Math.abs(mq[0])>Math.max(0,dq)*1.6+60)continue;   // well off to the side: not on screen
      const glow=.62+.3*Math.sin(t*1.6+f.ph),al=clamp(1.15-Math.max(0,dq)/300,.2,1);
      for(const[side,col,k]of[[0,C.r,1],[1,C.o,.45],[-1,C.o,.45]]){
        ctx.beginPath();let pen=false;
        for(let i=0;i<f.pts.length;i++){
          const p=f.pts[i],n=f.pts[Math.min(i+1,f.pts.length-1)],o=f.pts[Math.max(i-1,0)],dx=n[0]-o[0],dz=n[1]-o[1],l=Math.hypot(dx,dz)||1;
          const w=side*f.w*(i===0||i===f.pts.length-1?.2:1),q=camPoint([p[0]-dz/l*w,y+fh(i),p[1]-travel+dx/l*w]);
          if(q[2]<=.4){pen=false;continue}const s=projectCam(q);if(!s){pen=false;continue}
          if(pen)ctx.lineTo(s.x,s.y);else{ctx.moveTo(s.x,s.y);pen=true}
        }
        ctx.globalAlpha=al*glow*k;ctx.strokeStyle=col;ctx.stroke()
      }
      // Embers: short bright streaks thrown up from points along the crack.
      if(dq<260)for(let i=1;i<f.pts.length-1;i++){
        const u=((t*.8+f.ph+i*.37)%1),p=f.pts[i],h=u*u*3.8+fh(i),q0=camPoint([p[0]+u*(i&1?.6:-.6),y+h,p[1]-travel]),q1=camPoint([p[0]+u*(i&1?.6:-.6),y+h+.8*(1-u*.5),p[1]-travel]);
        if(q0[2]<=4||q1[2]<=4)continue;const a=projectCam(q0),b=projectCam(q1);if(!a||!b||Math.hypot(a.x-b.x,a.y-b.y)>40)continue;   // close up a streak would smear across the view
        const key=((i&2)?C.r:C.o)+'|'+Math.min(4,Math.round(al*(1-u)*.9*4));(embers[key]||(embers[key]=[])).push(a.x,a.y,b.x,b.y)
      }
    }
    // Embers in one stroke per colour rather than one each.
    for(const key in embers){const e=embers[key],[col,lv]=key.split('|');if(!e.length||lv==='0')continue;ctx.globalAlpha=Number(lv)/4;ctx.strokeStyle=col;ctx.beginPath();for(let i=0;i<e.length;i+=4){ctx.moveTo(e[i],e[i+1]);ctx.lineTo(e[i+2],e[i+3])}ctx.stroke()}
    ctx.restore()
  }
  // An active vent: embers thrown up out of the crater in arcs that fall back around it.
  // v1630: a crystal spire catches the light now and then: a brief four-point star at its tip.
  drawGlint(t,z,d){
    // cyc is always 0..3 (positive modulo, so left-side spires glint too). The star shows
    // for the first .35 of each cycle only. v1820: that early return had been swallowed by
    // a trailing comment in v1710, leaving every spire's star on all the time.
    if(d>200)return;const cyc=((((this.navPulse||0)*.35+(t.x*.137+t.worldZ*.071))%3)+3)%3;
    if(cyc>.35)return;
    const k=Math.sin(cyc/.35*Math.PI),tip=camPoint([t.x,t.y+(t.glintY??3.2)*t.s*(t.my||1),z]);if(tip[2]<=1)return;const p=projectCam(tip);if(!p)return;
    const r=(4+6*k)*clamp(1.4-d/200,.5,1.2);
    ctx.save();ctx.globalAlpha=k*.9;ctx.strokeStyle=C.w;ctx.lineWidth=VECTOR_LINE_WIDTH;ctx.beginPath();
    ctx.moveTo(p.x-r,p.y);ctx.lineTo(p.x+r,p.y);ctx.moveTo(p.x,p.y-r*1.4);ctx.lineTo(p.x,p.y+r*1.4);ctx.moveTo(p.x-r*.35,p.y-r*.35);ctx.lineTo(p.x+r*.35,p.y+r*.35);ctx.moveTo(p.x+r*.35,p.y-r*.35);ctx.lineTo(p.x-r*.35,p.y+r*.35);
    ctx.stroke();ctx.restore()
  }
  // A cryo-geyser's eruption: a column of white streaks shooting up and spreading at the
  // top, then a thin wisp until the next one. One stroke for the whole plume.
  drawGeyser(t,z){
    const g=camPoint([t.x,t.y,z]);if(!(g[2]>2&&g[2]<320))return;
    const ph=((this.navPulse||0)+t.ph)%t.period,erupt=ph<2.2,k=erupt?ph/2.2:0,al=clamp(1.15-g[2]/320,.25,.9),s=t.s;
    ctx.save();ctx.lineWidth=VECTOR_LINE_WIDTH;ctx.strokeStyle=C.w;ctx.beginPath();
    const n=erupt?16:4,H=erupt?(3+9*Math.min(1,k*2.2))*s:1.2*s;
    for(let i=0;i<n;i++){const u=((i*.618+(this.navPulse||0)*(erupt?1.7:.4))%1),h=u*H,spread=(erupt?u*u*2.8:.2)*s,a=i*2.4;
      const q0=camPoint([t.x+Math.cos(a)*spread,t.y+h,z+Math.sin(a)*spread]),q1=camPoint([t.x+Math.cos(a)*spread*1.05,t.y+h+.7*s,z+Math.sin(a)*spread*1.05]);
      if(q0[2]<=2||q1[2]<=2)continue;const A=projectCam(q0),B=projectCam(q1);if(!A||!B||Math.hypot(A.x-B.x,A.y-B.y)>60)continue;ctx.moveTo(A.x,A.y);ctx.lineTo(B.x,B.y)}
    ctx.globalAlpha=al*(erupt?.85*(1-Math.max(0,k-.75)*3):.35);ctx.stroke();ctx.restore()
  }
  drawVentFountain(t,z){
    const top=t.y+1.5*t.s*(t.my||1),g=camPoint([t.x,top,z]);if(!(g[2]>.3&&g[2]<300))return;
    const tm=(this.navPulse||0)*.9+t.ph,al=clamp(1.15-g[2]/300,.25,.95),s=t.s;
    ctx.save();ctx.lineWidth=VECTOR_LINE_WIDTH;
    for(let k=0;k<9;k++){const u=(tm*.55+k/9)%1,a=k*2.4+t.ph,r=u*s*1.4,h=(u*(1-u)*4)*s*2.6,du=.06;
      const p0=camPoint([t.x+Math.cos(a)*r,top+h,z+Math.sin(a)*r]),u1=Math.min(1,u+du),r1=u1*s*1.4,h1=(u1*(1-u1)*4)*s*2.6,p1=camPoint([t.x+Math.cos(a)*r1,top+h1,z+Math.sin(a)*r1]);
      if(p0[2]<=3||p1[2]<=3)continue;const A=projectCam(p0),B=projectCam(p1);if(!A||!B||Math.hypot(A.x-B.x,A.y-B.y)>60)continue;
      ctx.globalAlpha=al*(1-u*.7);ctx.strokeStyle=k%3?C.o:C.r;ctx.beginPath();ctx.moveTo(A.x,A.y);ctx.lineTo(B.x,B.y);ctx.stroke()}
    ctx.restore()
  }
  // Smoke off a big cinder cone: soft rings rising out of the crater and leaning downwind.
  drawConeSmoke(t,z){
    const top=t.y+1.1*t.s*(t.my||1),g=camPoint([t.x,top,z]);if(!(g[2]>.3&&g[2]<360))return;
    const tm=this.navPulse||0,al=clamp(1.1-g[2]/360,.2,.7);
    ctx.save();ctx.lineWidth=VECTOR_LINE_WIDTH;ctx.strokeStyle=C.x;
    for(let k=0;k<5;k++){const u=(tm*.1+k/5+t.s*.07)%1,q=camPoint([t.x+u*u*t.s*4.5,top+u*t.s*4,z+u*t.s*.6]);if(q[2]<=.3)continue;const p=projectCam(q);if(!p)continue;
      const r=Math.max(2,p.k*t.s*(.22+u*.75));ctx.globalAlpha=al*(1-u);ctx.beginPath();ctx.ellipse(p.x,p.y,r,r*.42,0,0,Math.PI*2);ctx.stroke()}
    ctx.restore()
  }
  draw(){
    this.drawGround();this.drawRoad();if(!this.hills)this.drawFissures();const scene=[];this.appendEnvironmentObjects(scene);this.appendMarsh(scene);this.appendCritters(scene);this.drawFlocks(scene);
    if(this.destination==='osd'&&bunkerRaid?.active)bunkerRaid.appendOsdSurfaceObjects(scene);
    this.drawObjectScene(scene);this.drawWeather();this.drawNavigation()
  }
  // v1380: weather on the plains. Ice worlds can blow a blizzard and arid worlds a dust
  // storm: wind-driven snow or sand streaking past (v3068: the horizon haze is gone).
  // Board jobs only, and never at the OSD compound.
  chooseWeather(){
    this.weather=null;this.weatherIntro=0;
    const m=typeof campaign!=='undefined'?campaign.currentMission:null;
    if(!m||m.training||m.devGroundTest||this.destination==='osd')return;
    if(!this.forceWeather&&(m.kind==='story'||m.factionChain||m.factionEpilogue||!m.templateId))return;   // v1460: board jobs only, as the note says
    const r=Math.random(),side=Math.random()<.5?-1:1;
    if(this.worldKind==='ice'&&r<.45)this.weather={kind:'blizzard',col:C.w,wind:side*(7+Math.random()*5),haze:.9,say:'BLIZZARD ON THE PLAINS'};
    else if(this.worldKind==='arid'&&r<.4)this.weather={kind:'dust',col:C.y,wind:side*(14+Math.random()*8),haze:.86,say:'DUST STORM ON THE PLAINS'};
    else if(this.worldKind==='volcanic'&&r<.42)this.weather={kind:'ash',col:C.x,wind:side*(3+Math.random()*3),haze:.8,say:'ASH FALL ON THE PLAINS'};
    if(!this.weather)return;
    if(campaign.state&&campaign.statsLive?.())(campaign.state.mailFlags||(campaign.state.mailFlags={})).metStorm=true;   // opens the Codex entry
    this.weather.flakes=Array.from({length:340},()=>({x:Math.random()*60,y:Math.random()*8,z:Math.random()*45,ph:Math.random()*10}));
    this.chatter=null;   // the world's quiet nav chatter would contradict the storm
    this.weatherIntro=1.4
  }
  drawWeather(){
    const w=this.weather;if(!w)return;
    // v3068 (Dave: this storm is breaking the vector cabinet looks and fixed palette). No more
    // dark haze over the horizon: a black gradient laid over the scene turned the white seracs
    // grey and the grid a dull teal. The storm is the blown snow, sand or ash alone.
    // Particles live in a box around the drone in its own heading, scrolled by the distance
    // flown and blown sideways by the wind.
    const t=time,depth=45,cy=Math.cos(viewYaw),sy=Math.sin(viewYaw),dust=w.kind==='dust',ash=w.kind==='ash',dir=Math.sign(w.wind);
    // Ash falls slowly as soft flakes; one in eight is an ember rising instead.
    if(ash){ctx.save();ctx.lineWidth=VECTOR_LINE_WIDTH;let i=0;
      for(const f of w.flakes){const ember=(i++%8)===0;
        const lx=(((f.x+w.wind*t)%60)+60)%60-30,lz=(((f.z-surfaceDistance)%depth)+depth)%depth+.6;
        const y=ember?this.groundY+((f.y+t*1.1+f.ph)%8+8)%8:this.groundY+((f.y-t*.7+f.ph)%8+8)%8;
        const q=camPoint([shipX+lx*cy+lz*sy+(ember?0:Math.sin(t*.9+f.ph)*.4),y,lz*cy-lx*sy]);if(q[2]<.6)continue;const p=projectCam(q);if(!p)continue;
        const s=Math.max(1,Math.min(5,p.k*.06));ctx.globalAlpha=clamp(1.05-q[2]/40,.08,ember?.9:.7);ctx.strokeStyle=ember?(f.ph>5?C.r:C.o):C.w;
        ctx.beginPath();if(ember){ctx.moveTo(p.x,p.y);ctx.lineTo(p.x,p.y-s*1.6)}else{ctx.moveTo(p.x-s,p.y);ctx.lineTo(p.x+s,p.y+s*.3)}ctx.stroke()}
      ctx.restore();return}
    ctx.save();ctx.strokeStyle=w.col;ctx.lineWidth=VECTOR_LINE_WIDTH;
    for(const f of w.flakes){
      const lx=(((f.x+w.wind*t)%60)+60)%60-30,lz=(((f.z-surfaceDistance)%depth)+depth)%depth+.6;
      const y=dust?this.groundY+.25+f.y*.5+Math.sin(t*1.7+f.ph)*.35:this.groundY+((f.y-t*2.4+f.ph)%8+8)%8;
      const q=camPoint([shipX+lx*cy+lz*sy,y,lz*cy-lx*sy]);if(q[2]<.6)continue;const p=projectCam(q);if(!p)continue;
      const len=Math.max(2,Math.min(26,p.k*(dust?.5:.24)))*dir;
      ctx.globalAlpha=clamp(1.05-q[2]/40,.08,.8);
      ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x-len,p.y+(dust?0:Math.abs(len)*.35));ctx.stroke()
    }
    ctx.restore()
  }
  hudRight(){
    const label=this.destination==='bunker'?'BUNKER':(this.destination==='canyon'?'CANYON':this.destination==='forest'?'FOREST':(this.destination==='swamp'?'SWAMP':(this.destination==='osd'?'OSD':'CITY')));
    const left=this.surveyLeft?.().length||0;
    if(this.active&&left)return `${SURVEY_TEXT[this.surveyMode||'survey'].hud} ${this.survey.length-left}/${this.survey.length}`;
    if(this.destination==='field')return this.active&&this.survey?.length?`${SURVEY_TEXT[this.surveyMode||'survey'].hud} ${this.survey.length}/${this.survey.length}`:'';   // v3030: no destination on a field job
    return this.active?`${label} ${Math.max(0,Math.round(this.distance()))}`:''
  }
}



// ---------- VOX simulator: final navigation / bunker / reactor run ----------
// This is one continuous tutorial stage built from the normal deep-core machinery:
// normal planet approach, open-surface flight, the established bunker autopilot,
// tunnel barriers, reactor, exit door and surface-to-space extraction.
const tutorialFinalRun={
  active:false,stage:null,step:'idle',reminderKey:null,reminderT:0,reminderArmed:false,completionVoicePlayed:false,
  isActive(){return !!(this.active&&campaign.currentMission?.training&&campaign.currentStage?.()?.tutorialFinalRun)},
  isSurfaceActive(){return !!(this.isActive()&&phase==='surface'&&mode==='play')},
  reset(){this.active=false;this.stage=null;this.step='idle';this.reminderKey=null;this.reminderT=0;this.reminderArmed=false;this.completionVoicePlayed=false},
  begin(stage){
    this.reset();this.active=true;this.stage=stage||{};this.step='descent';
    campaign.clearActiveLoadout();campaign.updateGearHud();
    shield=campaign.maxShield();shieldRegenDelay=0;shieldRegenTick=0;shieldRestoreFlashIndex=-1;shieldRestoreFlashT=0;hud();
    fighters.length=0;bolts.length=0;groundTargets.length=0;hazards.length=0;shots.length=0;playerMissiles.length=0;
    resetPlanetBearing();resetSpaceMotion();
    beginApproach()
  },
  setObjective(key,{repeat=true}={}){
    // Some tutorial instructions benefit from a reminder if the player has not yet
    // demonstrated the action. Purely descriptive corridor guidance does not: once
    // the player is already flying the tunnel, repeating "avoid obstacles" adds
    // nothing and sounds mechanical.
    this.reminderKey=repeat?key:null;this.reminderT=repeat?10:0;this.reminderArmed=false;
    audio.playVoice(key,{once:false,priority:false})
  },
  clearObjective(key){
    this.reminderKey=null;this.reminderT=0;this.reminderArmed=false;
    completeTutorialObjective(key)
  },
  updateReminder(dt){
    if(!this.reminderKey)return;
    if(!this.reminderArmed){
      if(audio.voicePlaying||audio.voiceQueue?.length||audio.voiceDelayTimer||audio.objectiveCuePendingOrBusy?.())return;
      this.reminderArmed=true;this.reminderT=10;return
    }
    this.reminderT-=dt;if(this.reminderT>0)return;
    if(audio.voicePlaying||audio.voiceQueue?.length||audio.voiceDelayTimer||audio.objectiveCuePendingOrBusy?.())return;
    audio.playVoice(this.reminderKey,{once:false,priority:false});this.reminderT=10;this.reminderArmed=false
  },
  beginSurface(){
    if(!this.isActive())return false;
    this.step='navigation';spaceOrientationReady=false;spaceYawVel=spacePitchVel=0;
    mode='play';phase='surface';phaseT=0;modeT=0;travel=0;
    surfaceNeutralYaw=viewYaw;surfaceNeutralPitch=viewPitch;
    inputX=inputY=aimX=aimY=0;surfaceVX=0;surfaceVY=0;surfaceDistance=0;
    surfaceSpawn=999;shots.length=0;playerMissiles.length=0;fighters.length=0;groundTargets.length=0;bolts.length=0;hazards.length=0;
    // Put the target well ahead but noticeably off the initial heading so the nav
    // marker has a real job to do. Unlike the combat surface, no distance collapse occurs.
    const side=Math.random()<.5?-1:1;
    entryBunkerWorldZ=318;entryBunkerX=side*(62+Math.random()*18);
    tunnelOriginX=entryBunkerX;tunnelStartWorld=entryBunkerWorldZ+.65;surfaceBunkerActive=true;
    bunkerDoorHp=BUNKER_DOOR_BASE_HP;bunkerDoorOpen=false;doorFlash=0;doorBreachAt=-1;doorBreachPending=0;doorPylonsDestroyed=BUNKER_PYLON_GOAL;
    reactorBoundaryWorld=escapeBoundaryWorld=exitDoorWorld=Infinity;reactorAnnounced=false;
    // Reuse the established plains/tree/nav renderer, but point it at the bunker.
    surfaceDestination.prepare({terrain:'plains',destination:'bunker',routeLength:318,treeClumps:11,entryRadius:36});
    surfaceDestination.targetX=entryBunkerX;surfaceDestination.targetWorldZ=entryBunkerWorldZ;surfaceDestination.destination='bunker';surfaceDestination.navPulse=0;
    surfaceDestination.setupHills(shipX,0);   // v2190: rolling plains in the simulator too
    this.setObjective('tutorialFollowNav');hud();return true
  },
  updateSurface(dt){
    if(!this.isSurfaceActive())return false;
    surfaceDestination.navPulse+=dt;
    const dist=surfaceBunkerDistance(),bz=entryBunkerZ(),q=camPoint([entryBunkerX,-2.2,bz]),bp=q[2]>.18?projectCam(q):null;
    const lined=bp&&bp.x>W*.18&&bp.x<W*.82&&bp.y>viewH*.12&&bp.y<viewH*.88;
    if(dist<148&&q[2]>22&&lined){
      this.clearObjective('tutorialFollowNav');this.step='entry';beginTrenchEntry();return true
    }
    return false
  },
  onTunnelBegin(){
    if(!this.isActive())return;
    // The plains helper has finished its job; retire its HUD ownership once the
    // drone is physically inside the bunker so tunnel HUD data is not polluted.
    surfaceDestination.active=false;
    this.step='corridor';this.setObjective('tutorialAvoidCorridor',{repeat:false})
  },
  onReactorReached(){
    if(!this.isActive())return;
    this.clearObjective('tutorialAvoidCorridor');this.step='reactor';this.setObjective('tutorialDestroyReactor')
  },
  onReactorDestroyed(){
    if(!this.isActive()||this.step!=='reactor')return;
    this.clearObjective('tutorialDestroyReactor');this.step='escape'
  },
  update(dt){if(this.isActive())this.updateReminder(dt)},
  drawSurfaceScene(showNav=true,{deferObjects=false}={}){
    if(!this.isActive())return false;
    surfaceDestination.drawGround();
    if(!deferObjects)surfaceDestination.drawTrees();
    if(showNav&&this.step==='navigation')surfaceDestination.drawNavigation();return true
  },
  beginCompletionZoom(){
    if(!this.isActive()||this.completionVoicePlayed)return;
    this.completionVoicePlayed=true;this.step='complete';audio.playVoice('tutorialTrainingComplete',{once:false,priority:true})
  },
  completionSpeechBusy(){return !!(this.isActive()&&(audio.voicePlaying||audio.voiceQueue?.length||audio.voiceDelayTimer||audio.objectiveCuePendingOrBusy?.()))},
  protectShieldFloor(){return !!this.isActive()}
};

// v192 — Forest corridor test stage.
// This is deliberately built as an open-air cousin of the tunnel: forward travel
// follows a fixed bending/undulating route, but the ground is the ordinary vector
// grid and the lateral boundaries are dense tree banks rather than solid walls.
