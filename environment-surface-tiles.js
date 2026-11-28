'use strict';
// v3029 ENDLESS LAND (Dave: the approaches are a tiny strip and then endless flat off to the
// sides). The hills now roll everywhere (environment-surface.js hillAt). This file fills the
// land beyond the built field with scenery in square tiles, made as the drone comes near and
// dropped once it is far away. Each tile has its own seed from its position, so a place always
// looks the same when you fly back to it. It also watches how far the drone has strayed from
// the job: past the edge of the area it says so, the nav marker becomes a single AREA marker
// pointing back (the job's own markers return once you are back inside), and if you keep going
// for a silly distance there is a word about easter eggs.
(()=>{
const P=SurfaceDestinationApproachController.prototype;
const rng=seed=>{let s=seed>>>0||1;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}};
const TILE=96,MAKE=380,DROP=520;           // tiles are made within MAKE and dropped past DROP
const AREA_OUT=260,AREA_IN=230,EGG=3200;    // distances from the route line (v3032: out at 260, was 175, Dave: a bit soon)

// The field the approach builds itself (route clumps, side clumps, the v3004 fill, far masses).
P.fieldBox=function(){
  const h=this.hills,xs=[0,this.targetX,h?h.ax:0];
  return{x0:Math.min(...xs)-152,x1:Math.max(...xs)+152,z0:-96,z1:this.routeLength+132}
};
// True where tile scenery must not go: inside the field, round the destination (a city, the
// OSD compound, a forest, swamp or canyon edge stands there), or on reserved ground.
P.tileBlocked=function(x,z,R=0){
  const b=this._box||(this._box=this.fieldBox());
  if(x>b.x0-R&&x<b.x1+R&&z>b.z0-R&&z<b.z1+R)return true;
  if(z>this.targetWorldZ-40-R&&z<this.targetWorldZ+260+R&&Math.abs(x-this.targetX)<240+R)return true;
  return this.sceneryReserved(x,z,R)
};
P.tileSeed=function(i,j){return(Math.imul(i,73856093)^Math.imul(j,19349663)^Math.imul(this.tileBase|0,83492791)^0x5eed)>>>0};

P.makeTile=function(i,j){
  const key=i+','+j,cx=(i+.5)*TILE,cz=(j+.5)*TILE,keep=this.seed,h=this.hills;
  const tile={key,cx,cz,trees:[],obj:[],stacks:[],rows:[]};
  // A tile wholly inside the blocked ground has nothing to add.
  const corners=[[cx-TILE/2,cz-TILE/2],[cx+TILE/2,cz-TILE/2],[cx-TILE/2,cz+TILE/2],[cx+TILE/2,cz+TILE/2]];
  if(corners.every(([x,z])=>this.tileBlocked(x,z,0)))return tile;
  this.seed=this.tileSeed(i,j);
  const n0=this.trees.length,pick=()=>[cx+(this.rand()-.5)*TILE,cz+(this.rand()-.5)*TILE];
  if(this.scenery==='swamp')this.tileMarsh(tile,cx,cz);
  else if(this._addClump){
    // About as thick as the field's own fill: three or four clumps, now and then a big mass.
    for(let k=0,n=3+Math.floor(this.rand()*3);k<n;k++){
      const[x,z]=pick();if(this.tileBlocked(x,z,12))continue;
      const big=this.rand()<.22;
      this._addClump(x,z,big?6+Math.floor(this.rand()*4):3+Math.floor(this.rand()*4),big?12+this.rand()*10:7+this.rand()*5,big?18+this.rand()*20:8+this.rand()*7,.9+this.rand()*.3,true)
    }
    // No decorative craters (v3037): a crater means a core site.
    // Orange arid worlds keep their stacks.
    if(this.stackField&&this.stackGroup&&this.rand()<.34){
      const[x,z]=pick();if(!this.tileBlocked(x,z,40))tile.stacks=this.stackGroup(x,z,this.rand()<.3,rng(this.seed))
    }
  }
  // Tag what was added, keep nothing inside a stack or on blocked ground, level the ground round
  // craters and stacks, and stand the rest on the slopes.
  const added=this.trees.splice(n0);
  for(const t of added)if(t.feature==='crater'){const r0=1.5*t.s*Math.max(t.mx||1,t.mz||1)+2;tile.obj.push([t.x,t.worldZ,r0,r0+14])}
  for(const s of tile.stacks)tile.obj.push([s.x,s.worldZ,s.foot+2,s.foot+20]);
  if(h&&tile.obj.length)h.obj.push(...tile.obj);
  for(const t of added){
    if(!t.feature&&!t.marsh&&this.tileBlocked(t.x,t.worldZ,0))continue;
    if(tile.stacks.some(s=>Math.hypot(t.x-s.x,t.worldZ-s.worldZ)<=s.foot+1.5))continue;
    t.tile=key;t.baseY??=t.y;t.hy=this.hillAt(t.x,t.worldZ);t.y=t.baseY+Math.max(0,t.hy-.25);
    tile.trees.push(t);this.trees.push(t)
  }
  this.seed=keep;
  return tile
};

// The swamp: plants thick in the wet hollows, a few on the rises, and ripples on the water.
P.tileMarsh=function(tile,cx,cz){
  const reg=globalThis.AgentXAlienSwampScenery,meshOf=id=>reg?.get?.(id)||(typeof alienSwampSceneryMesh==='function'?alienSwampSceneryMesh(id):null);
  const reeds=['swampReedTall','swampReedFan','swampReedWide','swampReedSpike'],acc=['alienBulbPlantConnected','alienUmbrellaPlantConnected','alienEggPodFat','alienEggClusterFat'];
  for(let tries=0,clumps=0;tries<40&&clumps<5;tries++){
    const x=cx+(this.rand()-.5)*TILE,z=cz+(this.rand()-.5)*TILE;
    if(this.tileBlocked(x,z,6)||(!this.isWet(x,z)&&this.rand()<.8))continue;clumps++;
    for(let k=0,n=3+Math.floor(this.rand()*5);k<n;k++){
      const px=x+(this.rand()-.5)*10,pz=z+(this.rand()-.5)*10,accent=this.rand()<.22;
      const id=accent?acc[Math.floor(this.rand()*acc.length)]:reeds[Math.floor(this.rand()*reeds.length)],base=meshOf(id);if(!base)continue;
      const sc=(accent?.8:.85)+this.rand()*.45,o={assetId:id,mesh:base,x:px,y:this.groundY-this.meshBaseY(base)*sc,worldZ:pz,s:sc,rot:[0,this.rand()*Math.PI*2,0],col:resolvePaletteColor(base.singleColorKey)||C.g,hit:false,noHit:true,marsh:true};
      if(!accent){o.my=1.3+this.rand()*.6;o.mx=1.05+this.rand()*.2;o.mz=1}
      this.trees.push(o)
    }
  }
  if(!this.marsh)return;
  const T=Math.max(1,this.targetWorldZ),list=[];
  for(let z=cz-TILE/2;z<cz+TILE/2;z+=6)for(let x=cx-TILE/2;x<cx+TILE/2;x+=6){
    const jx=x+(this.rand()-.5)*5,jz=z+(this.rand()-.5)*5;
    if(this.rand()>.34+.4*clamp(jz/T,0,1)||this.tileBlocked(jx,jz,0)||!this.isWet(jx,jz))continue;
    list.push([jx,jz,.7+this.rand()*1.7,this.rand()*Math.PI*2,this.groundY+this.hillAt(jx,jz)+.03])
  }
  const rows=new Map();for(const r of list){const k=Math.floor(r[1]/4)+':'+Math.floor(r[0]/24);if(!rows.has(k))rows.set(k,[]);rows.get(k).push(r)}
  for(const l of rows.values()){const row={tile:tile.key,wz:l.reduce((n,r)=>n+r[1],0)/l.length,x:l.reduce((n,r)=>n+r[0],0)/l.length,y:l.reduce((n,r)=>n+r[4],0)/l.length,list:l};tile.rows.push(row);this.marsh.rows.push(row)}
};

// v3032 (Dave: floating trees). A crater or stack levels the ground round it. When one arrives
// or goes with its tile, everything already standing within its reach (trees of the field and of
// neighbouring tiles, made before it) is seated again on the new ground, and the remembered
// ground heights there are forgotten so the hills are redrawn to match.
P.refreshAround=function(objs){
  const h=this.hills;if(!h||!objs.length)return;
  for(const o of objs){
    const R=o[3]+2;for(let x=Math.floor((o[0]-R)/2)*2;x<=o[0]+R;x+=2)for(let z=Math.floor((o[1]-R)/2)*2;z<=o[1]+R;z+=2)h.memo.delete(x*65536+z)
  }
  for(const t of this.trees){
    if(t.feature==='crater'||t.baseY===undefined)continue;
    for(const o of objs){const dx=t.x-o[0];if(dx>o[3]||dx<-o[3])continue;if(Math.hypot(dx,t.worldZ-o[1])<o[3]+1){t.hy=this.hillAt(t.x,t.worldZ);t.y=t.baseY+Math.max(0,t.hy-.25);break}}
  }
};
// Make the tiles near the drone and drop the far ones. Checked each time it has moved a little.
P.updateTiles=function(force=false){
  if(!this.hills||(!this._addClump&&this.scenery!=='swamp'))return;
  if(!force&&this._tileAt&&Math.hypot(shipX-this._tileAt[0],travel-this._tileAt[1])<20)return;
  this._tileAt=[shipX,travel];
  if(!this.tiles){this.tiles=new Map();this._box=null;this.tileBase=(this.targetWorldZ*131+this.targetX*7+(this.routeLength|0))|0}
  const near=(i,j)=>{const x0=i*TILE,z0=j*TILE,dx=Math.max(x0-shipX,0,shipX-x0-TILE),dz=Math.max(z0-travel,0,travel-z0-TILE);return Math.hypot(dx,dz)};
  const changed=[],drop=[];for(const[key,t]of this.tiles){const[i,j]=key.split(',').map(Number);if(near(i,j)>DROP)drop.push(t)}
  if(drop.length){
    const keys=new Set(drop.map(t=>t.key)),objs=new Set(drop.flatMap(t=>t.obj)),stacks=new Set(drop.flatMap(t=>t.stacks));
    this.trees=this.trees.filter(t=>!keys.has(t.tile));
    if(objs.size&&this.hills)this.hills.obj=this.hills.obj.filter(o=>!objs.has(o));
    if(stacks.size)this.stacks=this.stacks.filter(s=>!stacks.has(s));
    changed.push(...objs);
    if(this.marsh?.rows)this.marsh.rows=this.marsh.rows.filter(r=>!keys.has(r.tile));
    for(const k of keys)this.tiles.delete(k)
  }
  const i0=Math.floor((shipX-MAKE)/TILE),i1=Math.floor((shipX+MAKE)/TILE),j0=Math.floor((travel-MAKE)/TILE),j1=Math.floor((travel+MAKE)/TILE);
  for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){const key=i+','+j;if(!this.tiles.has(key)&&near(i,j)<MAKE){const t=this.makeTile(i,j);this.tiles.set(key,t);changed.push(...t.obj)}}
  this.refreshAround(changed);
};

// How far the drone is from the route line, and the warnings that go with it.
P.updateArea=function(){
  const h=this.hills;if(!h||this.finishing){this.outOfArea=false;return}
  const u=clamp(((shipX-h.ax)*h.dx+(travel-h.az)*h.dz)/h.len2,0,1),lx=h.ax+h.dx*u,lz=h.az+h.dz*u,d=Math.hypot(shipX-lx,travel-lz);
  this.areaPoint=[lx,lz];this.areaDist=d;
  const was=!!this.outOfArea;
  if(!was&&d>AREA_OUT){this.outOfArea=true;say('LEAVING THE AREA',2.2);this.playVoiceIf('leavingTheArea',true)}
  else if(was&&d<AREA_IN){this.outOfArea=false;say('BACK IN THE AREA',1.4);this.playVoiceIf('backInTheArea',true)}
  if(this.outOfArea&&!this.areaEgg&&d>EGG){this.areaEgg=true;say('THERE REALLY ARE NO EASTER EGGS THIS WAY',4.5);this.playVoiceIf('noEasterEggsThisWay',true)}
};

const baseUpdate=P.update;
P.update=function(dt){
  baseUpdate.call(this,dt);
  if(this.active&&phase==='destinationApproach'){this.updateTiles();this.updateArea()}
};

// Outside the area the job's markers go and one AREA marker points back to the nearest point of
// the route. They come back once the drone is inside again.
const baseNav=P.drawNavigation;
P.drawNavigation=function(){
  if(!this.outOfArea||!this.areaPoint)return baseNav.call(this);
  this.drawBeacon?.();
  const[ax,az]=this.areaPoint,q=camPoint([ax,this.groundY+3.2,az-travel]);
  const p=q[2]>.2?projectCam(q):null,on=!!(p&&p.x>=0&&p.x<=W&&p.y>=0&&p.y<=viewH);
  if(on){
    const pulse=1.5+Math.sin(this.navPulse*4.2)*1.5,r=9+pulse;
    line(p.x,p.y-r,p.x+r,p.y,C.y,1.15,.92);line(p.x+r,p.y,p.x,p.y+r,C.y,1.15,.92);
    line(p.x,p.y+r,p.x-r,p.y,C.y,1.15,.92);line(p.x-r,p.y,p.x,p.y-r,C.y,1.15,.92);
    line(p.x-3,p.y,p.x+3,p.y,C.c,1,.9);line(p.x,p.y-3,p.x,p.y+3,C.c,1,.9);
    ctx.textAlign='center';ctx.font='400 8px Consolas,monospace';ctx.strokeStyle=C.y;ctx.strokeText('AREA',p.x,p.y-r-7);ctx.textAlign='left'
  }else{
    const edge=hudEdgeCue(q,0),x=edge.x,y=edge.y,dx=edge.dx,dy=edge.dy,tx=-dy,ty=dx,depth=8,width=12,bx=x-dx*depth;
    line(bx+tx*width*.5,y-dy*depth+ty*width*.5,x,y,C.y,1.3,.88);line(x,y,bx-tx*width*.5,y-dy*depth-ty*width*.5,C.y,1.3,.88)
  }
};
})();
