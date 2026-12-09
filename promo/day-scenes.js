'use strict';
// "A day at the office" (?promo=day). Sonia reads six contracts off the board in her calm voice,
// over Morning Mood, and each cuts to the job as it really goes. For each contract:
//   the board, the pointer clicks the contract, Sonia reads its first lines (voice A),
//   then the job itself, with the rest of the letter over the action (voice B).
// The contracts are the game's own, made under fixed seeds so the board shows the same words
// Sonia reads. Times follow the lengths of her lines (DUR, written by promo/day-voice.py).
// Uses the montage's pilots and staging (D.M) and the release video's kit, pointer and lettering
// (D.release).
(()=>{
const D=globalThis.PromoDirector,M=D?.M,R=D?.release;if(!D||!M||!R||!PROMO_SONG.day)return;
const {launch,warm,resetGame,card,player}=M,c=campaign,S=M;
D.drawTitles=()=>{};

// The six letters. a and b: Sonia's two halves of the letter (promo/day-voice/<key>-a.mp3, -b.mp3).
const LETTERS=[
  {key:'taco',id:'taco_run',faction:'quickbite',seed:8101,
    go(){launch('taco_run','quickbite',{stage:'taco_beacon_pickup'})},warm:3,
    // "Heads up, there are usually pirates": the delivery, and the pirates.
    then:{go(){launch('taco_run','quickbite',{stage:'taco_asteroid_delivery'})},stage:()=>staged(),pilot:closePilot,warm:6}},
  {key:'parcel',id:'penthouse_delivery',faction:'jackals',seed:8102,
    go(){launch('penthouse_delivery','jackals',{stage:'urban_penthouse_delivery'})},warm:5},
  {key:'rocks',id:'asteroids',faction:'trade',seed:8103,
    go(){launch('asteroids','trade',{stage:'asteroids'})},stage:()=>S.stageRocks(),warm:4},
  {key:'customs',id:'customs_run',faction:'jackals',seed:8104,
    go(){launch('customs_run','jackals',{stage:'route_diversion'})},warm:4},
  {key:'factory',id:'factory_strike',faction:'security',seed:8105,
    // "Still building drones": its drone screen first, then the factory itself.
    go(){launch('factory_strike','security',{stage:'fighters'})},stage:()=>staged(),pilot:closePilot,warm:3.5,
    then:{go(){launch('factory_strike','security',{stage:'factory_assault',world:C.o})},stage:()=>S.stageFactory(),warm:9}},
  {key:'core',id:'deep_core',faction:'security',seed:8106,
    go(){launch('deep_core','security',{stage:'deep_core_surface',world:C.o,jump:'trench',weapon:'ripper'})},warm:5,
    then:{at:2.4,go(){launch('deep_core','security',{stage:'deep_core_surface',world:C.o,jump:'reactor',weapon:'ripper'})},warm:.3}}
];
// Lengths of Sonia's lines in seconds (promo/day-voice.py writes this line).
const DUR={"title": 2.91, "taco-a": 8.72, "taco-b": 5.16, "parcel-a": 4.09, "parcel-b": 2.23, "rocks-a": 3.98, "rocks-b": 4.75, "customs-a": 4.2, "customs-b": 4.74, "factory-a": 8.11, "factory-b": 5.75, "core-a": 2.61, "core-b": 4.69, "end": 2.27};

// ---------- The timeline, from the lines ----------
const TITLE=4.6,LEAD=.9,CLICK=.55;
const VOICE=[{key:'title',at:.5}];
let t=TITLE;
for(const L of LETTERS){
  L.hub=t;L.va=t+LEAD;VOICE.push({key:L.key+'-a',at:L.va});
  // A long first half goes on over the start of the job rather than holding the board.
  L.cut=L.va+Math.min(DUR[L.key+'-a']+.3,5.2);L.vb=Math.max(L.cut+1.1,L.va+DUR[L.key+'-a']+.5);VOICE.push({key:L.key+'-b',at:L.vb});
  t=Math.max(L.vb+DUR[L.key+'-b']+1.6,L.cut+6.5)
}
const END=t;VOICE.push({key:'end',at:END+1.1});
Object.assign(PROMO_SONG,{end:END,videoEnd:END+5.5,length:END+5.5});

// A dogfight keeps its fighters in the picture: they are brought in close at the cut, tough
// enough to last the shot, and every 0.7 s one that has gone out of sight comes back in ahead.
function staged(){closeT=0;S.stageFighters(4,0);for(const f of fighters)if(!f.dead)f.hp=Math.max(f.hp,30)}
let closeT=0;
function closePilot(dt){player(dt);if((closeT+=dt||1/30)<.7)return;closeT=0;
  const live=fighters.filter(f=>!f.dead&&!f.dying&&!(f.t<0)&&!f.ghost),seen=live.filter(f=>{const q=camPoint([f.x,f.y,f.z]);return q[2]>5&&q[2]<70&&Math.abs(q[0])<q[2]*.8&&Math.abs(q[1])<q[2]*.5});
  if(seen.length>=3)return;const f=live.find(x=>!seen.includes(x));if(!f)return;
  const spots=[[-9,3,40],[11,-2,36],[2,5,46],[-6,-4,32]],w=cameraPointToWorld(spots[(Math.random()*4)|0]);f.x=w[0];f.y=w[1];f.z=w[2]}
function contract(L){const keep=Math.random;D.seed(L.seed);const m=c.makeTemplateContract(c.missionTemplate(L.id),0,{faction:L.faction});Math.random=keep;return m}

// ---------- Scenes ----------
D.voiceLog=[];
function logVoice(key){const src=audio.voiceFiles?.[key];if(D.logSfx&&src)D.voiceLog.push({t:+D.clock.toFixed(3),key,src})}
function scene(name,t0,s){D.scenes.push({name,t0,seed:s.seed||9000+D.scenes.length,
  stage(){M.fresh();try{s.stage?.()}catch(e){D.log.push(`${name} staging failed: ${e.message}`)}},
  setup(){audio.playVoice=logVoice;D.logSfx=false;R.hidePointer();R.restoreKit();try{s.setup.call(this);if(s.warm!=null)warm(this,s.warm)}catch(e){D.log.push(`${name} setup failed: ${e.message}`)}D.logSfx=true},
  pilot(dt,tt){s.pilot?.(dt,tt)},after(dt,tt){bloomCanvas.style.display=s.card?'none':'';s.after?.(dt,tt)}})}

// The title on black.
scene('title',0,{card:true,setup(){resetGame();mode='idle';paused=true},
  after(dt,tt){card();const a=clamp((tt-.2)/.6,0,1)*clamp((TITLE-.15-tt)/.5,0,1);
    R.bold('Vector Space',W*.5,viewH*.42,Math.round(W/13),C.g,a);R.bold('A day at the office',W*.5,viewH*.42+W/13,Math.round(W/30),C.w,a*.95)}});

LETTERS.forEach((L,i)=>{
  // The board: the contract second on it, the pointer comes in and clicks it.
  let st=null;
  const row=()=>[...document.querySelectorAll('#campaignBody .contractRow')][c.missions.indexOf(st.m)];
  scene(L.key+'-board',L.hub,{seed:8200+i,
    setup(){resetGame();mode='idle';paused=true;st={m:contract(L),clicked:null,from:null};
      D.seed(7101+i);c.generateContractBoard();c.missions=c.missions.filter(m=>m.templateId!==L.id).slice(0,6);c.missions.splice(1,0,st.m);
      c.showHub('missions');c.setPanel('missions');c.selectedMissionId=c.missions[0].id;c.render()},
    pilot(dt,tt){if(st.clicked==null&&tt>=L.hub+CLICK){const el=row();if(el?.isConnected&&el.getBoundingClientRect().height>0){st.clicked=tt;el.click()}}},
    after(dt,tt){const el=row(),p=R.centre(el?.querySelector('.contractTitle')||el);if(p&&st.clicked==null)st.to=p;if(!st.to)return R.hidePointer();
      const acc=R.centre(document.querySelector('#campaignBody .missionLaunch'));if(acc)st.acc=acc;
      st.from=st.from||[W*.62,viewH*.86];const lerp=(a,b,u)=>[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u];
      let pos=lerp(st.from,st.to,R.ease(clamp((tt-L.hub)/(CLICK-.05),0,1))),since=st.clicked==null?null:tt-st.clicked;
      const press=L.cut-.3;if(st.acc&&tt>press-1.6){pos=lerp(st.to,st.acc,R.ease(clamp((tt-(press-1.6))/1.3,0,1)));since=tt>=press?tt-press:null}
      R.showPointer(pos[0],pos[1],since)}});
  // The job as it goes.
  scene(L.key+'-job',L.cut,{seed:8300+i,setup(){L.go()},pilot:L.pilot||player,stage:L.stage,warm:L.warm});
  const T=L.then;if(T)scene(L.key+'-job2',T.at!=null?L.vb+T.at:L.vb-.15,{seed:8400+i,setup(){T.go()},pilot:T.pilot||player,stage:T.stage,warm:T.warm});
});

// The end card: the stars, the name, where to play.
scene('end',END,{seed:9999,card:true,
  setup(){resetGame();mode='play';phase='space';viewYaw=viewPitch=viewRoll=0;inputX=inputY=0},
  pilot(dt){viewYaw+=(dt||1/30)*.012;inputX=inputY=0},
  after(dt,tt){
    const gear=document.getElementById('gearHud');if(gear)gear.style.visibility='hidden';   // no kit slots on the card
    const u=tt-END,V=PROMO_SONG.videoEnd,f=(a,d=.7)=>clamp((u-a)/d,0,1);
    card();renderer.drawStars();
    R.bold('Vector Space',W*.5,viewH*.33,Math.round(W/11),C.g,f(.05,.5));
    R.bold('Agent X',W*.5,viewH*.33+W/14,Math.round(W/34),C.w,f(.3)*.9);
    R.bold('Out now',W*.5,viewH*.58,Math.round(W/22),C.y,f(1.2));
    R.bold('Play free in your browser',W*.5,viewH*.69,Math.round(W/40),C.w,f(2.0));
    R.bold('bug-victim.itch.io',W*.5,viewH*.76,Math.round(W/40),C.c,f(2.2));
    D.vtext('© 2026 BugVictim',W*.5,viewH*.92,Math.round(W/70),C.w,f(2.6)*.7);
    const out=clamp((tt-(V-1.1))/1.0,0,1);if(out>0){ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=out;ctx.fillStyle='#000';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.restore()}
  }});
D.day={LETTERS,VOICE,DUR,END,contract,letters:()=>LETTERS.map(L=>({key:L.key,title:contract(L).title,text:contract(L).description}))};
})();
