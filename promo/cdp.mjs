// A tiny Chrome DevTools Protocol client for the promo captures: starts Chrome headless at the
// video's size, opens a page and hands back send() and evaluate(). Needs only Node 22 (its
// built-in WebSocket) and an installed Chrome. No packages.
import {spawn} from 'node:child_process';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const CHROME=process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe';

export async function openChrome(url,{w=1920,h=1080,port=9333}={}){
  const profile=mkdtempSync(join(tmpdir(),'vs-promo-'));
  const proc=spawn(CHROME,['--headless=new',`--remote-debugging-port=${port}`,`--user-data-dir=${profile}`,`--window-size=${w},${h}`,
    '--hide-scrollbars','--mute-audio','--autoplay-policy=no-user-gesture-required','--enable-unsafe-swiftshader','--use-angle=swiftshader',
    '--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','about:blank'],{stdio:'ignore'});
  let list;
  for(let i=0;i<100;i++){try{list=await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();if(list.find(t=>t.type==='page'))break}catch(_){}await new Promise(r=>setTimeout(r,200))}
  const tab=list.find(t=>t.type==='page');
  const ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
  let id=0;const wait=new Map(),listeners=[];
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&wait.has(m.id)){const{res,rej}=wait.get(m.id);wait.delete(m.id);m.error?rej(new Error(m.error.message)):res(m.result)}else for(const l of listeners)l(m)};
  const send=(method,params={})=>new Promise((res,rej)=>{const i=++id;wait.set(i,{res,rej});ws.send(JSON.stringify({id:i,method,params}))});
  const evaluate=async expr=>{const r=await send('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value};
  await send('Page.enable');await send('Runtime.enable');
  listeners.push(m=>{if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')console.error('page:',m.params.args.map(a=>a.value??a.description).join(' '));if(m.method==='Runtime.exceptionThrown')console.error('page exception:',m.params.exceptionDetails.exception?.description)});
  await send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false});
  const loaded=new Promise(r=>listeners.push(m=>{if(m.method==='Page.loadEventFired')r()}));
  await send('Page.navigate',{url});await loaded;
  const shot=async(q=93)=>Buffer.from((await send('Page.captureScreenshot',{format:'jpeg',quality:q,optimizeForSpeed:true})).data,'base64');
  const close=()=>{try{ws.close()}catch(_){}proc.kill()};
  return {send,evaluate,shot,close}
}
