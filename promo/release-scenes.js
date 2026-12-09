'use strict';
// The release video: one real contract followed from the board to the pay, then the rest of the
// game in a burst, a shot on each of Mars's closing hammer chords, and the end card.
//   0-3.4      the title on black, Sonia: "Agent X. You have contracts waiting."
//   3.4-17     the hub: a contract picked off the board, the drone bay, LAUNCH MISSION, and the
//              real launch that follows it (transit, the planet, the descent)
//   17-42.6    the same job, stage by stage: the patrol on the plains, the city, the pickup's tractor beam, xenos at
//              the station, the pad's tractor beam
//   42.6-46.4  the real debrief, paid
//   46.4-76.2  the burst, cut on the bars, with four short title lines
//   76.2-92.9  one shot per hammer chord, the drone lost on the last
//   92.9-end   the end card
// Uses the montage's pilots and staging (D.M, from montage-scenes.js). The game's HUD stays on.
// Rendered with promo/render-release.mjs (Chrome headless, so the hub's own page is captured).
(()=>{
const D=globalThis.PromoDirector,M=D?.M;if(!D||!M||!PROMO_SONG.release)return;
const {launch,warm,resetGame,card,player}=M;
D.drawTitles=()=>{};
const c=campaign;
// ---------- The promo save: an operator well into the campaign, with good kit ----------
function dressSave(){
  const st=c.state;st.xp=Math.max(st.xp||0,c.xpForLevel(14)+2600);st.money=86400;
  if(!st.ownedFrames.includes('AX-5A'))st.ownedFrames.push('AX-5A');st.frameLoadouts['AX-5A']=st.frameLoadouts['AX-5A']||c.blankFrameProfile();st.drone='AX-5A';
  // The points the levels bring are spent, as a player this far in would have (an unspent count
  // shows on the Skills tab). Rank by rank across the cards, cheapest first. Nothing that adds shields: the drone keeps its frame's 11.
  for(let more=true;more;){more=false;const can=c.skillCards.map(k=>c.nextSkillRank(k.id)).filter(r=>r&&r.id!=='hardenedField'&&r.cost<=c.skillPointsAvailable()).sort((a,b)=>a.cost-b.cost);
    if(can.length){st.skills.push(can[0].id);more=true}}
  try{c.normalizeLoadout()}catch(_){}
  if(st.dressed)return;st.dressed=true;
  const items=Object.values(c.items),best=slot=>items.filter(i=>i.slot===slot&&!i.free).sort((a,b)=>(b.tier||0)-(a.tier||0));
  const give=(id,n)=>{st.inventory[id]=(st.inventory[id]||0)+n};
  const gun=items.find(i=>i.id==='laser5')||best('weapon')[0];if(gun){give(gun.id,1);try{c.equipItem(gun.id)}catch(_){}}
  const kinds=new Set();let k=0;for(const i of best('consumable')){const fam=i.id.replace(/\d+$/,'');if(kinds.has(fam))continue;kinds.add(fam);give(i.id,3);try{c.equipItem(i.id,k)}catch(_){}if(++k>=3)break}
  kinds.clear();k=0;for(const i of best('internal').filter(i=>!i.shieldBonus)){const fam=i.id.replace(/\d+$/,'');if(kinds.has(fam))continue;kinds.add(fam);give(i.id,1);try{c.equipItem(i.id,k)}catch(_){}if(++k>=3)break}
}
// Every shot starts with the kit full (the pilot spends boosts and missiles, and an empty slot
// shows EMPTY on the HUD).
let kit=null;
function restoreKit(){dressSave();const st=c.state;
  if(!kit){kit=JSON.stringify({inventory:st.inventory,frameLoadouts:st.frameLoadouts});return}
  const k=JSON.parse(kit);st.inventory=k.inventory;st.frameLoadouts=k.frameLoadouts}
// The job followed through the video. The same contract every time (its own fixed seed), so
// the board, the drone bay and the debrief all show the same one.
function relayJob(){const keep=Math.random;D.seed(4242);const m=c.makeTemplateContract(c.missionTemplate('station_delivery'),0,{faction:'trade'});Math.random=keep;return m}

// ---------- A pointer for the hub: line work, a ring on each click ----------
const ptr=document.createElement('div');
ptr.innerHTML='<svg width="34" height="46" viewBox="0 0 34 46" style="position:absolute;left:-3px;top:-3px;overflow:visible"><path d="M3 3 L3 35 L11 27 L17 41 L23 38.5 L17 25 L28 25 Z" fill="#000" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/></svg>'+
  '<svg width="1" height="1" style="position:absolute;left:0;top:0;overflow:visible"><circle class="ring" cx="0" cy="0" r="10" fill="none" stroke="#fff" stroke-width="2" opacity="0"/></svg>';
Object.assign(ptr.style,{position:'fixed',left:'0',top:'0',zIndex:2147483000,pointerEvents:'none',display:'none'});
document.body.appendChild(ptr);
const ring=ptr.querySelector('.ring');
function showPointer(x,y,sinceClick){ptr.style.display='';ptr.style.transform=`translate(${x}px,${y}px)`;
  const u=sinceClick==null?1:clamp(sinceClick/.45,0,1);ring.setAttribute('r',8+u*26);ring.setAttribute('opacity',u<1?.9*(1-u):0)}
function hidePointer(){ptr.style.display='none'}
const centre=el=>{if(!el)return null;const r=el.getBoundingClientRect();return[r.left+r.width*.5,r.top+r.height*.5]};
const ease=u=>u<.5?2*u*u:1-2*(1-u)*(1-u);

// ---------- Title lines over the action ----------
// ?promo=moonstory: the same story on the Moonlight Sonata (third movement), with longer shots (moonstory-song.js).
const MOON=!!PROMO_SONG.moon;
const LINES=MOON?[]:[
  {a:46.9,b:50.4,s:'Five factions. One drone.'},
  {a:51.2,b:54.7,s:'Cities, canyons, forests, swamps and ice'},
  {a:57.4,b:60.9,s:'Story missions and Black Contracts'},
  {a:63.8,b:67.6,s:'Fly it. Fight it. Get paid.'}
];
function bold(s,x,y,size,col,a){for(const[dx,dy]of[[0,0],[1,0],[0,1],[1,1]])D.vtext(s,x+dx,y+dy,size,col,a)}
function band(y,h,a){ctx.save();ctx.globalAlpha=a*.72;ctx.fillStyle='#000';ctx.fillRect(0,y-h/2,W,h);ctx.restore()}
function overlay(t){
  for(const L of LINES){const a=D.window01(t,L.a,L.b,.35);if(a>0){band(viewH*.16,W/30*2.4,a);bold(L.s,W*.5,viewH*.16,Math.round(W/28),C.w,a)}}
}

// "A day at the office" (?promo=day) borrows the kit, the pointer and the lettering, and has scenes of its own.
if(PROMO_SONG.day){D.release={dressSave,restoreKit,bold,band,showPointer,hidePointer,centre,ease};return}

// ---------- Scenes ----------
const scenes=[];
function shot(t,s){scenes.push({...s,t})}   // t last: a borrowed montage shot keeps its own cut time otherwise

// The title, the hub, and the real launch from it.
// Moonlight opens cold on a canyon run with the title over it, then a short look at the board.
const OPEN=MOON?7.6:0;
const HUB=MOON?OPEN:3.4,CLICK_ROW=MOON?8.3:5.5,CLICK_ACCEPT=MOON?9.0:7.4,CLICK_LAUNCH=MOON?10.2:11.0;
if(MOON)shot(0,{seed:7000,setup(){launch('remote_delivery','trade',{setting:'canyon',stage:'forest_corridor',risk:8})},pilot:M.player,warm:3,
  after(dt,t){const a=clamp((t-1.0)/.8,0,1)*clamp((OPEN-.9-t)/.7,0,1);if(a<=0)return;
    bold('Vector Space',W*.5,viewH*.3,Math.round(W/11),C.g,a);bold('Agent X',W*.5,viewH*.3+W/14,Math.round(W/34),C.w,a*.9)}});
// Where each part of the job starts: [Mars, Moonlight].
const JT=Object.fromEntries(Object.entries({plains:[17.0,19.5],street:[19.0,24.87],pickup:[22.2,31.25],xenos:[26.6,37.25],pad:[32.6,44.75],debrief:[42.6,55.25]}).map(([k,v])=>[k,v[MOON?1:0]]));
let hub=null;
const jobRow=()=>[...document.querySelectorAll('#campaignBody .contractRow')][c.missions.indexOf(hub.job)];
shot(OPEN,{seed:7001,
  setup(){resetGame();dressSave();mode='idle';phase='space';paused=true;hub={job:relayJob(),shown:false,clicks:{}};
    // The same board every time: built under this scene's seed, the job second on it.
    D.seed(7101);c.generateContractBoard();D.seed(7001);
    c.missions=c.missions.filter(m=>m.templateId!=='station_delivery').slice(0,6);c.missions.splice(1,0,hub.job)},
  pilot(dt,t){
    if(t>=HUB&&!hub.shown){hub.shown=true;c.showHub('missions');c.setPanel('missions');c.selectedMissionId=c.missions[0].id;c.render()}
    // A click waits for its button to be there (the board redraws its rows now and then).
    const click=(at,key,find)=>{if(t>=at&&!hub.clicks[key]){const el=find();if(el?.isConnected&&el.getBoundingClientRect().height>0){hub.clicks[key]=t;el.click()}}};
    if(hub.shown){
      click(CLICK_ROW,'row',()=>jobRow());
      click(CLICK_ACCEPT,'accept',()=>document.querySelector('#campaignBody .missionLaunch'));
      click(CLICK_LAUNCH,'launch',()=>{const b=document.querySelector('#campaignBody .workshopLaunchPrimary');return b});
    }
    if(hub.clicks.launch&&!c.isOpen()){paused=false;document.body.classList.remove('paused');invulnerable=true;player(dt)}
  },
  after(dt,t){
    if(t<HUB){card();const a=clamp((t-.25)/.6,0,1)*clamp((HUB-.15-t)/.45,0,1);
      bold('Vector Space',W*.5,viewH*.44,Math.round(W/11),C.g,a);bold('Agent X',W*.5,viewH*.44+W/14,Math.round(W/34),C.w,a*.9);bloomCanvas.style.display='none';hidePointer();return}
    if(bloomCanvas.style.display==='none')bloomCanvas.style.display='';
    if(!c.isOpen()){hidePointer();return}
    // The pointer: in from the right, to the contract, to Accept, to LAUNCH MISSION.
    const row=jobRow();
    const stops=[[HUB,[W*.72,viewH*.8]],[CLICK_ROW-.15,centre(row?.querySelector('.contractTitle')||row)],[CLICK_ROW+.6,null],[CLICK_ACCEPT-.15,centre(document.querySelector('#campaignBody .missionLaunch'))],[CLICK_ACCEPT+.9,null],[CLICK_LAUNCH-.2,centre(document.querySelector('#campaignBody .workshopLaunchPrimary'))]];
    hub.path=hub.path||{};for(const[at,p]of stops)if(p&&t<=at+.05)hub.path[at]=p;   // where each target was when last seen
    let pts=stops.map(([at,p])=>[at,p||null]);for(let i=0;i<pts.length;i++)if(!pts[i][1])pts[i][1]=hub.path[pts[i][0]]||pts[i-1]?.[1]||[W*.5,viewH*.5];
    let pos=pts[pts.length-1][1];for(let i=1;i<pts.length;i++)if(t<pts[i][0]){const[a0,p0]=pts[i-1],[a1,p1]=pts[i],u=ease(clamp((t-a0)/(a1-a0),0,1));pos=[p0[0]+(p1[0]-p0[0])*u,p0[1]+(p1[1]-p0[1])*u];break}
    const last=Object.values(hub.clicks).filter(a=>a<=t).sort((a,b)=>b-a)[0];
    showPointer(pos[0],pos[1],last==null?null:t-last)
  }});

// The same job, stage by stage.
const job=(stage,w,extra={})=>({setup(){launch('station_delivery','trade',{stage,risk:7});warm(this,w)},pilot:player,...extra});
let PATROL_D=48;
// The plains: the armour patrol the HUD calls is fought, not flown past. The drone comes in on
// it and the nearest unit goes down, then straight to the city.
shot(JT.plains,{seed:7002,setup(){launch('station_delivery','trade',{stage:'surface_destination_approach',risk:7});M.forcePatrol();warm(this,.6)},pilot:player,
  stage(){const G=plainsArmour,live=G.units.filter(u=>!u.dead&&u.state==='alive');if(!live.length)return;
    const u=live.find(x=>x.kind==='stilt')||live[0],h=Math.atan2(u.x-shipX,u.wz-travel);
    shipX=u.x-Math.sin(h)*PATROL_D;travel=u.wz-Math.cos(h)*PATROL_D;viewYaw=h;viewPitch=0;G.lastTravel=travel;
    for(const x of G.units){x.provoked=true;if(x!==u)x.hp*=3}}});   // the one ahead goes down in the shot, the rest last
shot(JT.street,{seed:7003,...job('urban_ground_pickup',2)});   // the city street
// The pickup: in through the hatch and the case comes up on the tractor beam.
shot(JT.pickup,{seed:7003,...job('urban_ground_pickup',18.8)});
// The xenos at the station: the swarm brought in close and tough enough to last the shot.
// Xenos dart off screen and the fight goes thin, so every 0.7 s one that is out of sight is
// brought back in ahead, far out, as the swarm keeps coming at the station.
let swarmT=0;
function swarmPilot(dt){player(dt);if((swarmT+=dt||1/30)<.7)return;swarmT=0;
  const live=fighters.filter(f=>!f.dead&&!f.dying&&!(f.t<0)&&!f.ghost),seen=live.filter(f=>{const q=camPoint([f.x,f.y,f.z]);return q[2]>5&&q[2]<70&&Math.abs(q[0])<q[2]*.8&&Math.abs(q[1])<q[2]*.5});
  if(seen.length>=4)return;const f=live.find(x=>!seen.includes(x));if(!f)return;
  const spots=[[-9,3,40],[11,-2,36],[2,5,46],[-6,-4,32]],w=cameraPointToWorld(spots[(Math.random()*4)|0]);f.x=w[0];f.y=w[1];f.z=w[2]}
shot(JT.xenos,{seed:7006,...job('station_xeno_arrival',7,{pilot:swarmPilot,stage:()=>{swarmT=0;M.stageFighters(5,0);for(const f of fighters)if(!f.dead)f.hp=Math.max(f.hp,30)}})});
// The pad: the autopilot's last approach, the case lowered on the tractor beam, the climb out and
// the zoom away, cut on it to the debrief. The job runs on here (the warm-up holds a stage still).
shot(JT.pad,{seed:7007,...job('station_pad_approach',12.4,{stage(){delete scenarioFlow.completeCurrentStage}})});

// The debrief, the job paid.
shot(JT.debrief,{seed:7008,setup(){resetGame();dressSave();const m=relayJob();c.missions=c.missions.filter(x=>x.id!==m.id);c.missions.push(m);
    c.currentMission=m;c.pendingMission=null;c.currentStageIndex=Math.max(0,(m.modules?.length||1)-1);
    try{c.completeCurrentMission()}catch(e){D.log.push('debrief failed: '+e.message)}mode='idle';paused=true},
  pilot(){},after(){hidePointer()}});

const F=M.fightJob,S=M;
if(MOON){
  // Moonlight: after the debrief, the closing theme's hammered chords over the factory and the
  // customs rings, the records uploaded at the depot, the forest run, the nest, the drone lost
  // before the coda, then the run from the nest and the hive torn apart on the last chords.
  const MS=M.SHOTS;
  shot(59.56,{setup(){launch('factory_strike','security',{stage:'factory_assault',world:C.o})},pilot:player,stage:()=>S.stageFactory(),warm:9});
  shot(65.56,{setup(){launch('customs_run','jackals',{stage:'route_diversion'})},pilot:player,warm:4});
  shot(71.75,{setup(){launch('wreck_recovery','trade',{stage:'free_traders_depot_terminal'})},pilot:player,warm:9.6});   // in on the autopilot, the records uploaded
  shot(79.25,{setup(){launch('remote_delivery','trade',{setting:'forest',stage:'forest_corridor'})},pilot:player,warm:5});
  shot(85.25,{...MS[26],seed:9026});   // the xeno nest, two bars of it
  shot(88.29,{setup(){launch('dune_armour_clearance','security',{stage:'dune_assault',world:C.y,weapon:'ripper'})},pilot:player,warm:9,
    stage(){S.stageGround();for(const u of groundAssault.units)if(!u.dead){u.hp*=3;if(u.hull)u.hull*=3;for(const k of u.knees||[])k.hp*=3}}});   // tough enough to last the shot
  shot(91.25,{...MS[24],seed:9024});   // ghosts, and the drone lost (PROMO_SONG.deathAt)
  shot(97.25,{...MS[31],seed:9031});   // out of the nest, the swarm turned hostile: a glimpse
  shot(99.53,{setup(){launch('station_defence','trade',{stage:'station_defence_recovery',edit:m=>{m.modules[0].relayVariant='hab'}})},pilot:player,stage:()=>S.stageStation(),warm:5});
  shot(102.31,{...MS[32],seed:9032});  // the hive torn apart
}else{
// The burst, on the bars (2.14 s) from the full entrance at 46.41.
shot(46.41,{setup(){launch('dune_armour_clearance','security',{stage:'dune_assault',world:C.y,weapon:'ripper'})},pilot:player,stage:()=>S.stageGround(),warm:9});
shot(48.55,{setup(){launch('station_defence','trade',{stage:'station_defence_recovery',edit:m=>{m.modules[0].relayVariant='hab'}})},pilot:player,stage:()=>S.stageStation(),warm:5});
shot(50.69,{setup(){launch('remote_delivery','trade',{setting:'forest',stage:'forest_corridor'})},pilot:player,warm:5});
shot(54.96,{setup(){launch('recon_sweep','security',{setting:'canyon',stage:'surface_destination_approach',risk:7,weapon:'jackalsCrown'});S.forcePatrol()},pilot:player,stage:()=>S.stagePatrol(60),warm:3});
shot(57.10,{setup(){launch('taco_run','quickbite',{stage:'taco_asteroid_delivery'})},pilot:player,stage:()=>S.stageFighters(),warm:6});
shot(59.24,{setup(){launch('wreck_recovery','trade',{stage:'free_traders_depot_terminal'})},pilot:player,warm:13.5});   // the records uploaded at the depot terminal
shot(61.38,{setup(){launch('asteroids','trade',{stage:'asteroids'})},pilot:player,stage:()=>S.stageRocks(),warm:4});
shot(63.51,{setup(){launch('factory_strike','security',{stage:'factory_assault',world:C.o})},pilot:player,stage:()=>S.stageFactory(),warm:9});
shot(65.65,{setup(){launch('nest_clearance','helix',{stage:'xeno_nest',weapon:'laser5'});xenoNest.beginCore();xenoNest.beginRegulatorChamber()},pilot:player,warm:2.5});
shot(67.82,{setup(){launch('deep_core','security',{stage:'deep_core_surface',world:C.o,jump:'trench'})},pilot:player,warm:5});
shot(69.81,{setup(){launch('penthouse_delivery','jackals',{stage:'urban_penthouse_delivery'})},pilot:player,warm:5});
shot(71.95,{setup(){launch('station_defence','helix',{stage:'station_defence_recovery',edit:m=>{m.modules[0].relayVariant='farm'}})},pilot:player,warm:6,
  stage:()=>{const w=cameraPointToWorld([22,-4,180]);stationDelivery.station={x:w[0],y:w[1],z:w[2]};S.stageFighters()}});
shot(73.65,{setup(){launch('remote_delivery','trade',{setting:'swamp',stage:'forest_corridor'})},pilot:player,warm:6});
shot(74.93,{setup(){launch('deep_core','jackals',{stage:'deep_core_surface',world:C.o,jump:'reactor',weapon:'ripper'})},pilot:player,warm:.3});
// The hammer chords.
shot(76.21,{setup(){launch('customs_run','jackals',{stage:'route_diversion'})},pilot:player,warm:4});
// The quiet before the last hammers: low over a canyon world's plains to the canyon mouth.
shot(78.99,{setup(){launch('remote_data','trade',{setting:'canyon',stage:'surface_destination_approach'})},pilot:player,warm:8.38});
shot(84.70,{...F('rogue',{weapon:'jackalsCrown'}),warm:4});
shot(85.69,{setup(){launch('station_defence','security',{stage:'station_defence_recovery',edit:m=>{m.modules[0].relayVariant='fuel'}})},pilot:player,stage:()=>S.stageStation(),warm:6});
shot(88.40,{setup(){launch('dune_armour_clearance','jackals',{stage:'dune_assault',world:C.y,weapon:'jackalsCrown'})},pilot:player,stage:()=>S.stageGround(),warm:14});
// The drone lost on the last hammer: the game's destruction static runs into the final chord.
shot(90.57,{...F('pirate',{weapon:'jackalsCrown',hp:30}),warm:4,stage:()=>S.stageFighters(5,0),pilot:dt=>{
  if(mode==='dead')return;player(dt);
  if(D.clock>=91.85){D.allowDeath=true;shield=0;game.damage('HULL BREACH');try{if(deathDebriefTimer){clearTimeout(deathDebriefTimer);deathDebriefTimer=0}}catch(_){}}}});
}

// Sonia's lines as the game calls them, logged like the sounds (the director silences the game),
// so the soundtrack can put them where the game says them.
D.voiceLog=[];
// The data-transfer bleeps are synthesised live (audio.hackChirp), not played from a file, so their
// starts and stops are logged and the soundtrack synthesises them the same way (mix-release-audio.py).
{const H=audio.hackChirp;if(H&&!H.logged){H.logged=true;
  for(const k of ['start','stop','complete']){const f=H[k].bind(H);H[k]=function(...a){const r=f(...a);if(D.logSfx)D.sfxLog.push({t:+D.clock.toFixed(3),name:'chirp_'+k,v:1});return r}}}}
function logVoice(key){const src=audio.voiceFiles?.[key];if(D.logSfx&&src)D.voiceLog.push({t:+D.clock.toFixed(3),key,src})}
scenes.forEach((s,i)=>{
  const sc={name:`r${i+1}`,t0:s.t,seed:s.seed||9100+i,
    stage(){M.fresh();try{s.stage?.()}catch(e){D.log.push(`${sc.name} staging failed: ${e.message}`)}},
    setup(){audio.playVoice=logVoice;D.logSfx=false;hidePointer();restoreKit();try{s.setup.call(sc);if(s.warm!=null)warm(sc,s.warm)}catch(e){D.log.push(`${sc.name} setup failed: ${e.message}`)}D.logSfx=true},
    pilot(dt,t){s.pilot?.(dt,t)},
    after(dt,t){s.after?.(dt,t);if(t>=HUB&&bloomCanvas.style.display==='none')bloomCanvas.style.display='';overlay(t)}};
  D.scenes.push(sc)
});

// The end card on the last chord: empty space, the stars drifting, and where to play.
D.scenes.push({name:'end',t0:PROMO_SONG.end,seed:9999,
  // The nest has no reset of its own: left running, its departure timer from the last shot ends the
  // run a few seconds in and opens the terminal on Settings over the cards. Stand it down here.
  setup(){resetGame();xenoNest.active=false;xenoNest.state='';hidePointer();mode='play';phase='space';viewYaw=viewPitch=viewRoll=0;inputX=inputY=0},
  pilot(dt){viewYaw+=(dt||1/30)*.012;inputX=inputY=0;if(campaign.isOpen())campaign.hideHub()},
  after(dt,t){
    bloomCanvas.style.display='none';   // the glow layer would show the last shot through the card
    gearHudEl?.classList.remove('show');   // the consumable slots are the game's, not the card's
    const u=t-PROMO_SONG.end,V=PROMO_SONG.videoEnd,f=(a,d=.7)=>clamp((u-a)/d,0,1);
    card();const gm=mode;mode='play';renderer.drawStars();mode=gm;   // plain drifting stars, whatever the game below is doing
    // A second card with the credits the licences ask for, which a re-encode by Facebook or YouTube
    // cannot strip (PROMO_SONG.legalAt). The way to play stays on it.
    const L=PROMO_SONG.legalAt;
    if(L&&t>=L){
        const g=(a,d=.6)=>clamp((t-L-a)/d,0,1),x=W*.5,y=k=>viewH*k,sm=Math.round(W/50);
        bold('Credits',x,y(.17),Math.round(W/30),C.g,g(0));
        D.vtext('Music: Moonlight Sonata, third movement, Presto agitato',x,y(.27),sm,C.w,g(.2));
        D.vtext('by Ludwig van Beethoven, arranged by BugVictim',x,y(.32),sm,C.w,g(.2)*.85);
        D.vtext('Orchestral samples: VSCO 2 Community Edition, public domain',x,y(.40),sm,C.w,g(.4)*.85);
        D.vtext('Hall acoustics: Detmold Konzerthaus, measured by',x,y(.47),sm,C.w,g(.6)*.85);
        D.vtext('Detmold University of Music, licensed CC BY 4.0',x,y(.52),sm,C.w,g(.6)*.85);
        D.vtext('zenodo.org/records/4007388',x,y(.57),sm,C.c,g(.6)*.85);
        bold('Play free in your browser',x,y(.68),Math.round(W/40),C.w,g(1.0));
        bold('no ads, no payments, no download, no nonsense',x,y(.735),Math.round(W/52),C.y,g(1.05)*.9);
        bold('is.gd/vecspc',x,y(.81),Math.round(W/30),C.c,g(1.1));
        D.vtext('© 2026 BugVictim',x,y(.92),Math.round(W/70),C.w,g(1.2)*.7);
        const end=clamp((t-(PROMO_SONG.videoEnd-1.1))/1.0,0,1);if(end>0){ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=end;ctx.fillStyle='#000';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.restore()}
        return}
    bold('Vector Space',W*.5,viewH*.25,Math.round(W/11),C.g,f(.05,.5));
    bold('Agent X',W*.5,viewH*.25+W/14,Math.round(W/34),C.w,f(.3)*.9);
    bold('Out now',W*.5,viewH*.52,Math.round(W/22),C.y,f(1.2));
    bold('Play free in your browser',W*.5,viewH*.62,Math.round(W/40),C.w,f(2.0));
    bold('no ads, no payments, no download, no nonsense',W*.5,viewH*.685,Math.round(W/52),C.y,f(2.1)*.9);
    bold('is.gd/vecspc',W*.5,viewH*.78,Math.round(W/30),C.c,f(2.2));   // the short link to bug-victim.itch.io/vector-space
    D.vtext('bug-victim.itch.io/vector-space',W*.5,viewH*.855,Math.round(W/60),C.w,f(2.5)*.7);
    D.vtext('© 2026 BugVictim',W*.5,viewH*.93,Math.round(W/70),C.w,f(2.6)*.7);
    if(L&&t>=L-.6){ctx.save();   // the end card fades out into the credits
      ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=clamp((t-(L-.6))/.6,0,1);ctx.fillStyle='#000';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.restore()}
    const out=clamp((t-(V-1.1))/1.0,0,1);if(out>0){ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=out;ctx.fillStyle='#000';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.restore()}
  }});
D.release={relayJob,dressSave,LINES,get hub(){return hub}};
})();
