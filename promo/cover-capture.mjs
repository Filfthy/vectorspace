// Stills for the itch.io cover: the dune armour fight from the Moonlight video, the drone put close
// to one walker, level, facing it. node promo/cover-capture.mjs (PROMO=moonstory); PNGs to promo/out/cover.
import {openChrome} from './cdp.mjs';
import {mkdirSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,join} from 'node:path';
const HERE=dirname(fileURLToPath(import.meta.url)),out=join(HERE,'out','cover');mkdirSync(out,{recursive:true});
const c=await openChrome(`http://127.0.0.1:8798/?promo=moonstory&nofs`,{port:+process.env.CDP_PORT||9333});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
try{
  await wait(2500);
  for(let i=0;i<6;i++){if(await c.evaluate(`typeof PromoDirector!=='undefined'&&!!PromoDirector.M&&PromoDirector.scenes.length>3`).catch(()=>false))break;await c.send('Page.reload',{ignoreCache:true});await wait(4000)}
  await c.evaluate(`document.getElementById('fullscreenGate').style.display='none';window.gateVisible=()=>false;window.fullscreenActive=()=>true;PromoDirector.takeControl();
    {const s=document.createElement('style');s.textContent='#gearHud{display:none!important}';document.head.appendChild(s)}1`);
  await wait(3000);
  await c.evaluate(`campaign.isOpen()&&campaign.hideHub();PromoDirector.seek(88.4);for(let i=0;i<20;i++)PromoDirector.step(false);1`);
  console.log(await c.evaluate(`JSON.stringify(groundAssault.units.filter(u=>!u.dead).map(u=>[u.id,u.kind||u.type||u.K?.name,Math.round(u.x),Math.round(u.wz)]))`));
  const looks=JSON.parse(process.env.LOOKS||'[["stilt",14,0.25,0.06],["stilt",18,-0.25,0.06],["strider",14,0.25,0.06],["stilt",11,0.3,0.12]]');
  for(const [kind,dist,side,pitch,alt=2.6] of looks){
    const ok=await c.evaluate(`(()=>{const G=groundAssault,live=G.units.filter(u=>!u.dead&&u.state==='alive'&&((u.kind||u.type||'')+'').includes('${kind}'));if(!live.length)return false;
      const u=live[0];const h=Math.atan2(u.x-shipX,u.wz-travel)+(${side});
      for(let i=0;i<4;i++){shipX=u.x-Math.sin(h)*${dist};travel=u.wz-Math.cos(h)*${dist};viewYaw=h;groundAssault.alt=${alt};viewPitch=${pitch};viewRoll=0;inputX=inputY=0;G.lastTravel=travel;update(1/30)}
      shipX=u.x-Math.sin(h)*${dist};travel=u.wz-Math.cos(h)*${dist};viewYaw=h;groundAssault.alt=${alt};viewPitch=${pitch};viewRoll=0;for(const x of G.units)x.hitFx=0;const others=G.units.filter(x=>x!==u&&!x.dead);for(const x of others)x.dead=true;G.pounceWarn=0;const keep={reticle,topHud,cockpit,drawOffscreenFighterChevrons,drawFighterAimHealth,mk:G.drawMarker};const nop=()=>{};if(${process.env.CLEAN?1:0}){reticle=topHud=cockpit=drawOffscreenFighterChevrons=drawFighterAimHealth=nop;G.drawMarker=nop}const ug=G.ug;G.ug=function(x){return ug.call(this,x)+(x===u?(+"${process.env.LIFT||0}"):0)};render();G.ug=ug;reticle=keep.reticle;topHud=keep.topHud;cockpit=keep.cockpit;drawOffscreenFighterChevrons=keep.drawOffscreenFighterChevrons;drawFighterAimHealth=keep.drawFighterAimHealth;G.drawMarker=keep.mk;for(const x of others)x.dead=false;return true})()`);
    if(!ok){console.log('no',kind);continue}
    writeFileSync(join(out,`${kind}-${dist}-${side}-${pitch}-${alt}.png`),Buffer.from((await c.send('Page.captureScreenshot',{format:'png'})).data,'base64'));console.log('shot',kind,dist,side)
  }
}finally{c.close()}
