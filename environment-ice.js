'use strict';
// v3066 ICE WORLDS (Dave: we have alien swamp cyan, which is fine, but we also have ice; should
// ice even have trees; no trees, seracs, ridges, crevasses and frozen lakes). Cyan planets land
// on ice. There are no trees on them now. Instead:
//   seracs         clumps, towers and bands of broken ice blocks, leaning and fractured, solid
//                  (with faces) so they hide what stands behind them. They stand where the trees
//                  stood and are the obstacles to weave through. Blocky, so they never read as
//                  the faceted crystal of a magenta world.
//   pressure ridges long, low, jagged walls of buckled ice, most of them across the way to the
//                  destination. Some clear at cruising height, the taller ones need a pull up.
//   crevasses      cracks in the ice: two white lips with the dark gap between them and its far
//                  wall drawn going down into it. Scenery only.
//   frozen lakes   flat, smooth stretches: the grid gives way to a white shoreline and a few
//                  long cracks across the ice. Nothing stands on them, and the hills level out
//                  round them.
// Cryo-geysers (v1620) still turn up among the seracs. Moons follow the same rules.
// Line work only: the black inside a lake or a crevasse only hides the grid behind it, as the
// black inside a hill or an open hatch does.

// ---------- serac meshes ----------
const surfaceSeracFormations=(()=>{
  let seed=0x53455241;const r=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  // One broken block: a box whose top corners are knocked down unevenly, leaning and turned.
  const block=(m,bx,bz,w,d,h,yaw,tilt,tdir)=>{
    const b=m.v.length,cy=Math.cos(yaw),sy=Math.sin(yaw),ct=Math.cos(tilt),st=Math.sin(tilt),tx=Math.cos(tdir),tz=Math.sin(tdir);
    const put=(x,y,z)=>{
      // lean: tip the block over towards tdir by tilt (about its foot)
      const along=x*tx+z*tz,side=-x*tz+z*tx,a2=along*ct+y*st,y2=-along*st+y*ct,lx=a2*tx-side*tz,lz=a2*tz+side*tx;
      m.v.push([bx+lx*cy-lz*sy,y2-.25,bz+lx*sy+lz*cy])
    };
    for(const[x,z]of[[-w,-d],[w,-d],[w,d],[-w,d]])put(x,0,z);
    for(const[x,z]of[[-w,-d],[w,-d],[w,d],[-w,d]])put(x*(.78+r()*.14),h*(.55+r()*.45),z*(.78+r()*.14));
    m.faces.push([b+3,b+2,b+1,b],[b,b+1,b+5,b+4],[b+1,b+2,b+6,b+5],[b+2,b+3,b+7,b+6],[b+3,b,b+4,b+7],[b+4,b+5,b+6],[b+4,b+6,b+7]);
    for(const[i,j]of[[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]])m.e.push([b+i,b+j]);
    // a fracture line down one face now and then
    if(r()<.5){const k=Math.floor(r()*4),i=b+k,j=b+(k+1)%4,mid=m.v.length,A=m.v[i],B=m.v[j],T=m.v[b+4+k];
      m.v.push([(A[0]+B[0])/2,(A[1]+B[1])/2,(A[2]+B[2])/2],[(A[0]+B[0]+T[0]*2)/4,(A[1]+B[1]+T[1]*2)/4+.2,(A[2]+B[2]+T[2]*2)/4]);m.e.push([mid,mid+1])}
    for(let i=b;i<m.v.length;i++){const v=m.v[i];m.tip=Math.max(m.tip,v[1]);m.reach=Math.max(m.reach,Math.hypot(v[0],v[2]))}
  };
  const make=fn=>{const m={v:[],e:[],faces:[],tip:0,reach:0};fn(m);return m};
  const kinds={clump:[],tower:[],band:[]};
  for(let n=0;n<5;n++){
    kinds.clump.push(make(m=>{const k=3+Math.floor(r()*4);for(let i=0;i<k;i++){const a=r()*6.28,R=i?.5+r()*.6:0;
      block(m,Math.cos(a)*R,Math.sin(a)*R,.32+r()*.42,.3+r()*.36,1.3+r()*2.1-(i?r()*.6:0),r()*6.28,r()*.32,r()*6.28)}}));
    kinds.tower.push(make(m=>{block(m,0,0,.62+r()*.3,.55+r()*.3,4+r()*2.4,r()*6.28,r()*.14,r()*6.28);
      for(let i=0,k=2+Math.floor(r()*3);i<k;i++){const a=r()*6.28,R=1+r()*.5;block(m,Math.cos(a)*R,Math.sin(a)*R,.22+r()*.22,.2+r()*.2,.4+r()*.8,r()*6.28,.2+r()*.5,r()*6.28)}}));
    kinds.band.push(make(m=>{const k=5+Math.floor(r()*4);for(let i=0;i<k;i++){const u=i/(k-1)-.5;
      block(m,u*k*.78,(r()-.5)*.5,.36+r()*.2,.4+r()*.25,(1-Math.abs(u)*1.1)*(2+r()*1.8)+.7,(r()-.5)*.5,r()*.3,r()*6.28)}}))
  }
  return kinds
})();
globalThis.surfaceSeracFormations=surfaceSeracFormations;
// A serac formation for scenery: {mesh,s} with its kind picked and scaled.
function pickSeracFormation(rand,scale){
  const roll=rand(),kind=roll<.55?'clump':roll<.82?'band':'tower',list=surfaceSeracFormations[kind],mesh=list[Math.floor(rand()*list.length)];
  return{mesh,s:scale*(kind==='tower'?.85+rand()*.35:.8+rand()*.45)}
}
globalThis.pickSeracFormation=pickSeracFormation;

// ---------- pressure ridge mesh ----------
// Built per ridge: length L along x, its crest jagged, a triangular section that leans a little.
// It comes in pieces of a few stations each, every piece its own scenery object, so each is
// sorted by its own depth (one long object sorted by its middle drew over seracs in front of its
// ends). crest[] holds each piece's crest heights at its stations (every step along x from its
// own -Lp/2) for the collisions; off is the piece's centre along the ridge.
function buildPressureRidge(rand,L,H){
  const n=Math.max(4,Math.round(L/1.3)),step=L/n,T=.9+rand()*.5,lean=(rand()-.5)*.5,st=[];
  for(let i=0;i<=n;i++){const u=i/n,end=Math.sin(u*Math.PI),h=Math.max(.15,H*end*(.55+rand()*.45));st.push({x:-L/2+i*step,h,cz:lean*h+(rand()-.5)*.35,w:T*(.6+end*.4)})}
  const pieces=[],per=4;
  for(let a=0;a<n;a+=per){
    const c=Math.min(n,a+per),off=(st[a].x+st[c].x)/2,m={v:[],e:[],faces:[]},crest=[];
    for(let i=a;i<=c;i++){
      const s=st[i],x=s.x-off,b=m.v.length;crest.push(s.h);m.v.push([x,-.3,-s.w],[x,-.3,s.w],[x,s.h,s.cz]);
      if(i>a){const q=b-3;m.faces.push([q,b,b+2,q+2],[b+1,q+1,q+2,b+2]);m.e.push([q,b],[q+1,b+1],[q+2,b+2])}
      if(i%2===0||i===n)m.e.push([b,b+2],[b+1,b+2])
    }
    m.faces.push([2,1,0],[m.v.length-3,m.v.length-2,m.v.length-1]);
    pieces.push({mesh:m,crest,step,L:st[c].x-st[a].x,off,T})
  }
  return{pieces,L,T}
}

// ---------- the approach controller ----------
(()=>{
const S=SurfaceDestinationApproachController.prototype;
S.iceWorld=function(){return this.worldKind==='ice'};
// Inside a frozen lake (with a margin)?
S.inLake=function(x,z,pad=0){for(const l of this.lakes||[]){const dx=(x-l.x)/(l.rx+pad),dz=(z-l.z)/(l.rz+pad);if(dx*dx+dz*dz<1)return true}return false};

// Built once the scenery is in place: lakes first (clearing what stands on them), then ridges,
// then crevasses (in the fissure list, so they follow the slopes as the volcanic ones do).
const baseFissures=S.buildFissures;
S.buildFissures=function(){
  this.lakes=[];
  if(!this.iceWorld())return baseFissures.call(this);
  this.fissures=[];
  const T=this.targetWorldZ,X=this.targetX,clearOf=(x,z,R)=>Math.hypot(x,z)>40+R&&Math.hypot(x-X,z-T)>70+R&&!this.sceneryReserved(x,z,R);
  // Frozen lakes: a few, off the straight line to the destination, wide and irregular.
  for(let n=0,tries=0;n<5&&tries<60;tries++){
    const u=this.rand(),z=40+u*(T+40),side=this.rand()<.5?-1:1,x=X*clamp(z/T,0,1)+side*(26+this.rand()*90),rx=12+this.rand()*16,rz=10+this.rand()*14;
    if(!clearOf(x,z,Math.max(rx,rz))||this.lakes.some(l=>Math.hypot(l.x-x,l.z-z)<l.rx+rx+16))continue;
    // shoreline: a wobbly ellipse; cracks: a few long lines across the ice, some branching
    const k=22,ph=this.rand()*6,shore=[];for(let i=0;i<k;i++){const a=i/k*Math.PI*2,w=1+.12*Math.sin(a*3+ph)+.07*Math.sin(a*5+ph*2)+(this.rand()-.5)*.06;shore.push([x+Math.cos(a)*rx*w,z+Math.sin(a)*rz*w])}
    const cracks=[];for(let c=0,C=3+Math.floor(this.rand()*3);c<C;c++){
      let a=this.rand()*Math.PI,cx=x+(this.rand()-.5)*rx*.6,cz=z+(this.rand()-.5)*rz*.6;const pts=[[cx,cz]];
      for(let s=0;s<7;s++){a+=(this.rand()-.5)*.5;cx+=Math.cos(a)*rx*.16;cz+=Math.sin(a)*rz*.16;const dx=(cx-x)/rx,dz=(cz-z)/rz;if(dx*dx+dz*dz>.8)break;pts.push([cx,cz])}
      if(pts.length>2)cracks.push(pts)}
    // glints: two or three little sets of short parallel strokes, the sheen on smooth ice
    const glints=[];for(let g=0,G=2+Math.floor(this.rand()*2);g<G;g++){const gx=x+(this.rand()-.5)*rx*.9,gz=z+(this.rand()-.5)*rz*.9,ga=.6+this.rand()*.5;
      for(let s=0;s<3;s++){const o=(s-1)*1.4,len=2.5+this.rand()*2-(s===1?0:1);glints.push([[gx+Math.sin(ga)*o-Math.cos(ga)*len/2,gz+Math.cos(ga)*o+Math.sin(ga)*len/2],[gx+Math.sin(ga)*o+Math.cos(ga)*len/2,gz+Math.cos(ga)*o-Math.sin(ga)*len/2]])}}
    this.lakes.push({x,z,rx,rz,shore,cracks,glints});n++
  }
  // nothing stands on the ice of a lake
  this.trees=this.trees.filter(t=>!this.inLake(t.x,t.worldZ,2));
  // Pressure ridges: most across the way to the destination, a few out in the field.
  for(let n=0,tries=0;n<12&&tries<120;tries++){
    const across=n<8,u=.12+this.rand()*.76,z=across?60+u*(T-130):-20+this.rand()*(T+80),x=across?X*clamp(z/T,0,1)+(this.rand()-.5)*50:X*clamp(z/T,0,1)+(this.rand()<.5?-1:1)*(40+this.rand()*90);
    const L=14+this.rand()*14,H=1.4+this.rand()*1.2,yaw=(across?Math.atan2(X,T)+Math.PI/2:this.rand()*Math.PI)+(this.rand()-.5)*.7;
    if(!clearOf(x,z,L/2)||this.inLake(x,z,L/2+4)||this.trees.some(t=>t.feature==='ridge'&&Math.hypot(t.ridgeX-x,t.ridgeZ-z)<L))continue;
    const R=buildPressureRidge(()=>this.rand(),L,H),rot=[0,yaw,0],ax=rotate([1,0,0],rot);
    // clear the seracs well back from its line
    this.trees=this.trees.filter(t=>{const px=t.x-x,pz=t.worldZ-z,al=px*ax[0]+pz*ax[2],ac=-px*ax[2]+pz*ax[0],r=(t.cullR||1);return!(Math.abs(al)<L/2+4+r&&Math.abs(ac)<R.T+4+r)});
    for(const P of R.pieces)this.trees.push({kind:'rock',feature:'ridge',mesh:P.mesh,ridge:P,ax:[ax[0],ax[2]],x:x+ax[0]*P.off,y:this.groundY,worldZ:z+ax[2]*P.off,s:1,rot,col:C.w,mx:1,my:1,mz:1,hit:false,cullR:P.L/2+1,ridgeId:n,ridgeX:x,ridgeZ:z});n++
  }
  // Crevasses: crooked cracks, like the volcanic fissures, kept off the lakes.
  for(let n=0;n<44;n++){
    const u=this.rand();let wz=-10+u*(T+60),x=X*clamp(u,0,1)+(this.rand()-.5)*(n<30?150:320),a=Math.PI/2+(this.rand()-.5)*1.6;x-=Math.sin(a)*14;wz-=Math.cos(a)*14;
    if(this.inLake(x,wz,8)||Math.hypot(x,wz)<30||Math.hypot(x-X,wz-T)<110)continue;const pts=[[x,wz]];
    for(let k=0,K=5+Math.floor(this.rand()*6);k<K;k++){a+=(this.rand()-.5)*.8;const L=2.5+this.rand()*4;x+=Math.sin(a)*L;wz+=Math.cos(a)*L;if(this.inLake(x,wz,3))break;pts.push([x,wz])}
    if(pts.length>2)this.fissures.push({pts,w:.35+this.rand()*.75,ph:this.rand()*6,ice:true})
  }
};
// The hills level out round each lake.
const baseHills=S.setupHills;
S.setupHills=function(ax,az){
  const r=baseHills.call(this,ax,az),h=this.hills;
  if(h&&this.lakes?.length){
    for(const l of this.lakes){const R=Math.max(l.rx,l.rz)*1.3;h.obj.push([l.x,l.z,R+5,R+26])}   // level well past the wobbly shore
    h.memo?.clear?.();
    for(const t of this.trees){t.hy=this.hillAt(t.x,t.worldZ);t.y=(t.baseY??t.y)+Math.max(0,t.hy-.25)}
  }
  return r
};
// Lakes lie on the ground, under everything else.
const baseGround=S.drawGround;
S.drawGround=function(){const r=baseGround.call(this);if(this.lakes?.length)this.drawLakes();return r};
S.drawLakes=function(){
  const y=this.groundY+.03,P=p=>{const q=camPoint([p[0],y,p[1]-travel]);return q[2]>.4?projectCam(q):null};
  ctx.save();ctx.lineWidth=VECTOR_LINE_WIDTH;ctx.lineJoin='round';
  for(const l of this.lakes){
    const dq=camPoint([l.x,y,l.z-travel])[2];if(dq<-40||dq>300)continue;
    const pts=l.shore.map(P);if(pts.filter(Boolean).length<3)continue;
    const al=clamp(1.1-Math.max(0,dq)/300,.25,.9);
    // the smooth ice hides the grid under it
    ctx.beginPath();let pen=false;for(const s of pts){if(!s)continue;if(pen)ctx.lineTo(s.x,s.y);else{ctx.moveTo(s.x,s.y);pen=true}}ctx.closePath();ctx.fillStyle='#000';ctx.globalAlpha=1;ctx.fill();
    // the shoreline, white, with a fainter cyan rim just outside it
    ctx.globalAlpha=al;ctx.strokeStyle=C.w;ctx.stroke();
    ctx.beginPath();pen=false;for(const p of l.shore){const s=P([l.x+(p[0]-l.x)*1.06,l.z+(p[1]-l.z)*1.06]);if(!s){pen=false;continue}if(pen)ctx.lineTo(s.x,s.y);else{ctx.moveTo(s.x,s.y);pen=true}}
    ctx.globalAlpha=al*.45;ctx.strokeStyle=C.c;ctx.stroke();
    // long cracks across the ice
    ctx.globalAlpha=al*.85;ctx.strokeStyle=C.c;
    for(const c of l.cracks){ctx.beginPath();pen=false;for(const p of c){const s=P(p);if(!s){pen=false;continue}if(pen)ctx.lineTo(s.x,s.y);else{ctx.moveTo(s.x,s.y);pen=true}}ctx.stroke()}
    ctx.globalAlpha=al*.6;ctx.strokeStyle=C.w;ctx.beginPath();for(const[a,c]of l.glints){const s=P(a),e=P(c);if(s&&e){ctx.moveTo(s.x,s.y);ctx.lineTo(e.x,e.y)}}ctx.stroke()
  }
  ctx.restore()
};
// Crevasses: the gap hides the grid; two white lips; the far wall going down in cyan.
const baseDrawFissures=S.drawFissures;
S.drawFissures=function(list=this.fissures){
  if(!this.iceWorld())return baseDrawFissures.call(this,list);
  if(!list?.length)return;const y=this.groundY+.04;
  ctx.save();ctx.lineWidth=VECTOR_LINE_WIDTH;ctx.lineJoin='round';
  for(const f of list){
    if(this.hills&&!f.hy)f.hy=f.pts.map(p=>this.hillAt(p[0],p[1]));const fh=i=>f.hy?f.hy[i]:0;
    const mid=f.pts[f.pts.length>>1],mq=camPoint([mid[0],y+fh(f.pts.length>>1),mid[1]-travel]),dq=mq[2];if(dq<-40||dq>260)continue;
    if(Math.abs(mq[0])>Math.max(0,dq)*1.6+60)continue;
    const al=clamp(1.1-Math.max(0,dq)/260,.2,.9),lip=(side,down=0)=>f.pts.map((p,i)=>{
      const n=f.pts[Math.min(i+1,f.pts.length-1)],o=f.pts[Math.max(i-1,0)],dx=n[0]-o[0],dz=n[1]-o[1],l=Math.hypot(dx,dz)||1,w=side*f.w*(i===0||i===f.pts.length-1?.15:1);
      const q=camPoint([p[0]-dz/l*w,y+fh(i)-down,p[1]-travel+dx/l*w]);return q[2]>.4?projectCam(q):null});
    const L=lip(-1),R=lip(1),D=lip(-.45,1.4);
    // draw each run of points that are all in front of the camera (up close, part of the crack
    // is behind the drone)
    for(let s0=0;s0<L.length;){
      if(!L[s0]||!R[s0]){s0++;continue}let s1=s0;while(s1+1<L.length&&L[s1+1]&&R[s1+1])s1++;
      if(s1>s0){
        ctx.beginPath();ctx.moveTo(L[s0].x,L[s0].y);for(let i=s0;i<=s1;i++)ctx.lineTo(L[i].x,L[i].y);for(let i=s1;i>=s0;i--)ctx.lineTo(R[i].x,R[i].y);ctx.closePath();ctx.globalAlpha=1;ctx.fillStyle='#000';ctx.fill();
        ctx.globalAlpha=al;ctx.strokeStyle=C.w;for(const E of[L,R]){ctx.beginPath();ctx.moveTo(E[s0].x,E[s0].y);for(let i=s0;i<=s1;i++)ctx.lineTo(E[i].x,E[i].y);ctx.stroke()}
        // the far wall: a line below the lip and a few strokes down it
        if(dq<160){ctx.globalAlpha=al*.55;ctx.strokeStyle=C.c;ctx.beginPath();let pen=false;
          for(let i=s0;i<=s1;i++){const d=D[i];if(!d){pen=false;continue}if(pen)ctx.lineTo(d.x,d.y);else{ctx.moveTo(d.x,d.y);pen=true}}
          for(let i=s0+1;i<s1;i+=2)if(D[i]){ctx.moveTo(R[i].x,R[i].y);ctx.lineTo(D[i].x,D[i].y)}ctx.stroke()}
      }
      s0=s1+1
    }
  }
  ctx.restore()
};
})();
