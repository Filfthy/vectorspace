// Renders the release video's frames with Chrome headless, so the hub (the game's own page, not
// the canvas) is in the picture too. Each frame: the director steps the game one frame, then the
// whole page is captured.
//   node promo/render-release.mjs [from] [to] [every] [folder]
// PROMO=montage renders the Dies irae montage instead (frames to the folder given).
// Needs the game served on 127.0.0.1:8798 (the "vectorspace" launch config) and Chrome.
// Frames go to promo/out/<folder>/fNNNNN.jpg (frame = round(t*30)); the game sounds heard in the
// range go to promo/out/<folder>/sfx-<from>-<to>.json, Sonia's lines to voice-<from>-<to>.json, the director's log to log-<from>-<to>.txt.
import {openChrome} from './cdp.mjs';
import {mkdirSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,join} from 'node:path';
const HERE=dirname(fileURLToPath(import.meta.url));
const [from=0,to=102.1,every=1]=process.argv.slice(2,5).map(Number),folder=process.argv[5]||'release';
const out=join(HERE,'out',folder);mkdirSync(out,{recursive:true});
const c=await openChrome(`http://127.0.0.1:8798/?promo=${process.env.PROMO||'release'}&nofs`,{port:+process.env.CDP_PORT||9333});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
try{
  await wait(2500);
  // The test server sometimes drops a script while another render is loading it: reload until all are in.
  for(let i=0;i<6;i++){
    const ok=await c.evaluate(`typeof PromoDirector!=='undefined'&&typeof render==='function'&&!!PromoDirector.M&&PromoDirector.scenes.length>3`).catch(()=>false);
    if(ok)break;console.log('scripts missing, reloading');await c.send('Page.reload',{ignoreCache:true});await wait(4000+i*2000)}
  await c.evaluate(`document.getElementById('fullscreenGate').style.display='none';window.gateVisible=()=>false;window.fullscreenActive=()=>true;PromoDirector.takeControl();1`);
  await wait(3000);   // the game's own start-up after the full screen switch settles first
  await c.evaluate(`campaign.isOpen()&&campaign.hideHub();PromoDirector.sfxLog.length=0;(PromoDirector.voiceLog||=[]).length=0;PromoDirector.seek(${from});1`);
  const off=await c.evaluate(`PROMO_SONG.frameOffset||0`);   // the montage numbers its frames from its lead-in
  let n=0;const t0=Date.now();
  for(;;){
    const r=await c.evaluate(`(()=>{const D=PromoDirector;if(D.clock>=${to}-1e-6)return null;const f=D.frame;const draw=(f%${every})===0;D.step(draw);return [f,draw]})()`);
    if(!r)break;const[f,draw]=r;
    if(draw){writeFileSync(join(out,`f${String(f+off).padStart(5,'0')}.jpg`),await c.shot(93));n++;
      if(n%60===0)console.log(`frame ${f} (${(f/30).toFixed(1)} s), ${((Date.now()-t0)/n).toFixed(0)} ms a frame`)}
  }
  writeFileSync(join(out,`sfx-${from}-${to}.json`),await c.evaluate(`JSON.stringify(PromoDirector.sfxLog.filter(e=>e.t>=${from}&&e.t<${to}))`));
  writeFileSync(join(out,`voice-${from}-${to}.json`),await c.evaluate(`JSON.stringify(PromoDirector.voiceLog.filter(e=>e.t>=${from}&&e.t<${to}))`));
  const day=await c.evaluate(`PromoDirector.day?JSON.stringify({voice:PromoDirector.day.VOICE,videoEnd:PROMO_SONG.videoEnd}):''`);
  if(day)writeFileSync(join(out,'day.json'),day);   // "A day at the office": where Sonia's lines go
  writeFileSync(join(out,`log-${from}-${to}.txt`),await c.evaluate(`PromoDirector.log.join('\\n')`));
  console.log('done',n,'frames');
}finally{c.close()}
