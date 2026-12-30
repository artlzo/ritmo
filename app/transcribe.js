// Ritmo — Transcribe: turn a recording into drum sheet music (Arturo, 2026-12-29: "upload audio… select the different
// sections and create the sheet music from it… at this point this is the groove, at this other point there's a fill").
//
//   The strip     sits over the paper: the whole song small, then the part you're in, big, with its tags on top. A tag says
//                 "from here on it's this": a groove, a fill, or no drums. It runs until the next tag.
//   Tagging       G = a new groove starts here, F = a fill (one bar, then the groove before it comes back). Both work
//                 while it plays. A tag lands on the bar line: counted from the tag before it at the song's tempo, nudged
//                 to the drum hit that is there, so a band that speeds up or slows down stays lined up.
//   The grid      shows the picked tag's part, and so does the paper. The same part can be tagged many times: write it
//                 once. Nothing is transcribed automatically: you write what you hear.
//   Playing       Play and Space play the recording, with your drums on top (Both), or either one alone; 50% and 75%
//                 are slower at the same pitch (stretchBuf); the part can loop.
//   Full sheet    every part in order as one chart: repeats with their count, bars without drums as one long rest.
//
// The groove you had in the editor is put away while this is open and comes back when you close it.
// Songs are kept in IndexedDB ('ritmo' › 'kv'): 'txa:<id>' the file, 'tx:<id>' its tags and parts.

const TX={open:false,song:null,buf:null,env:null,pos:0,playing:false,speed:1,hear:'both',loop:false,sel:null,part:null,
  px:0,left:0,follow:true,keep:null,src:null,out:null,undo:[],slow:{},gen:0,els:{}};
const TX_HOP=256,TX_PK=256;
const txId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const txDur=()=>TX.buf?TX.buf.duration:0;
const txPart=id=>TX.song.parts.find(p=>p.id===id)||null;
const txTag=id=>TX.song.tags.find(x=>x.id===id)||null;

/* ─── keeping songs ─── */
function txDb(){
  return new Promise((ok,bad)=>{const r=indexedDB.open('ritmo',1);
    r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>ok(r.result);r.onerror=()=>bad(r.error)});
}
async function txStore(mode,fn){
  const db=await txDb();
  try{return await new Promise((ok,bad)=>{const tx=db.transaction('kv',mode),r=fn(tx.objectStore('kv'));tx.oncomplete=()=>ok(r&&r.result);tx.onerror=tx.onabort=()=>bad(tx.error)})}
  finally{db.close()}
}
async function txSongs(){
  try{const a=await txStore('readonly',s=>s.getAll(IDBKeyRange.bound('tx:','tx:\uffff')));return a.sort((x,y)=>y.at-x.at)}catch(e){return []}
}
// put the grid's notes into the part they belong to
function txCommit(){
  const p=TX.song&&TX.part&&txPart(TX.part);if(p) p.g=partNow();
  if(TX.song){TX.song.ttl=lq('#titleIn').value;TX.song.au=lq('#authorIn').value}
}
function txSaveSoon(){clearTimeout(TX.saveT);TX.saveT=setTimeout(txSave,250)}
async function txSave(){
  clearTimeout(TX.saveT);if(!TX.song) return;
  txCommit();TX.song.at=Date.now();const s=JSON.parse(JSON.stringify(TX.song));
  try{await txStore('readwrite',o=>o.put(s,'tx:'+s.id))}catch(e){if(!TX.warned){TX.warned=true;toast('This browser can’t keep the song for next time.')}}
}
// saveGrooveSoon() (layouts.js) comes here instead while this is open: the grid holds a part, not the editor's groove
function txGridChanged(){
  if(!TX.song) return;
  const p=TX.part&&txPart(TX.part),ts=p&&p.g.ts;
  txCommit();txSaveSoon();
  if(p&&p.g.ts!==ts) txDraw(); // another time signature: other bar lines
}

/* ─── listening to the recording ─── */
// How loud each moment jumps up, in all of it and in its highs: the drum hits (hops of 256 samples)
function txOnsets(buf){
  const d=buf.getChannelData(0),d2=buf.numberOfChannels>1?buf.getChannelData(1):null,N=Math.floor(d.length/TX_HOP),env=new Float32Array(N);
  let a=0,b=0,pv=0,sum=0,sq=0;
  for(let i=0;i<N;i++){
    let e=0,h=0;
    for(let j=i*TX_HOP,z=j+TX_HOP;j<z;j++){const v=d2?(d[j]+d2[j])/2:d[j];e+=v*v;h+=(v-pv)*(v-pv);pv=v}
    e=Math.log10(1e-6+e/TX_HOP);h=Math.log10(1e-6+h/TX_HOP);
    if(i) env[i]=Math.max(0,e-a)+Math.max(0,h-b);
    a=a?a*.4+e*.6:e;b=b?b*.4+h*.6:h;sum+=env[i];sq+=env[i]*env[i];
  }
  const m=sum/N;env.thr=m+Math.sqrt(Math.max(0,sq/N-m*m));
  return env;
}
// The drum hit nearest to t, within win seconds, or null
function txHit(t,win){
  const E=TX.env,k=TX.buf.sampleRate/TX_HOP,c=t*k,w=win*k;let b=null,v=0;
  for(let i=Math.max(0,Math.ceil(c-w));i<=Math.min(E.length-1,c+w);i++){const s=E[i]*(1-.6*Math.abs(i-c)/w);if(E[i]>E.thr&&s>v){v=s;b=i}}
  return b==null?null:b/k;
}
// n bars on from t (or back, dir -1), leaning towards the hits on the bar lines on the way
function txWalk(t,B,n,dir=1){
  for(let i=0;i<n;i++){const p=t+dir*B,h=txHit(p,.045);t=h==null?p:p+(h-p)*.4}
  return t;
}
/* The tempo. What repeats gives a few candidates (a slow song can be counted twice as fast, and the other way around);
   the one whose bars have kick and snare where drummers put them wins. TX_WGT was fitted on 191 recordings of 8 drummers
   (Google's Groove MIDI Dataset) alone and under other instruments: 89% right on drummers it had not heard, 77% before. */
// The hits, for the tempo: how much each moment adds in the lows (kick), the middle (snare) and the highs (cymbals)
function txBands(buf){
  const D=Math.max(1,Math.round(buf.sampleRate/22050)),r=buf.sampleRate/D,N=1024,H=256,n=Math.min(Math.floor(buf.length/D),Math.floor(r*240)),F=Math.floor((n-N)/H);
  if(F<100) return null;
  const ch=[];for(let c=0;c<Math.min(2,buf.numberOfChannels);c++) ch.push(buf.getChannelData(c));
  const x=new Float32Array(n);for(let i=0;i<n;i++){let s=0;for(let j=0;j<D;j++) for(const d of ch) s+=d[i*D+j];x[i]=s/D/ch.length}
  // bands a third of an octave wide, from 40 Hz up
  const ed=[];for(let f=40;f<10500;f*=1.26) ed.push(Math.round(f*N/r));const bs=[];for(let i=0;i+1<ed.length;i++) if(ed[i+1]>ed[i]) bs.push([ed[i],ed[i+1],ed[i]*r/N]);
  const win=new Float32Array(N),cs=new Float32Array(N/2),sn=new Float32Array(N/2),rev=new Uint16Array(N);
  for(let i=0;i<N;i++){win[i]=.5-.5*Math.cos(2*Math.PI*i/N);let k=0;for(let b=0;b<10;b++) if(i>>b&1) k|=512>>b;rev[i]=k}
  for(let i=0;i<N/2;i++){cs[i]=Math.cos(2*Math.PI*i/N);sn[i]=Math.sin(2*Math.PI*i/N)}
  const re=new Float32Array(N),im=new Float32Array(N),out=[0,1,2].map(()=>new Float32Array(F)),B=bs.length;let p1=new Float32Array(B),p2=new Float32Array(B);
  for(let f=0;f<F;f+=2){ // two frames in one transform
    const o=f*H,two=f+1<F;for(let i=0;i<N;i++){const k=rev[i];re[k]=x[o+i]*win[i];im[k]=two?x[o+H+i]*win[i]:0}
    for(let s=2;s<=N;s*=2){const h=s/2,q=N/s;for(let a=0;a<N;a+=s) for(let j=0;j<h;j++){const c=cs[j*q],w=sn[j*q],u=a+j,v=u+h,tr=re[v]*c+im[v]*w,ti=im[v]*c-re[v]*w;re[v]=re[u]-tr;im[v]=im[u]-ti;re[u]+=tr;im[u]+=ti}}
    for(let t=0;t<(two?2:1);t++){
      const cur=new Float32Array(B);
      for(let b=0;b<B;b++){let e=0;for(let k=bs[b][0];k<bs[b][1];k++){const m=N-k,a=t?im[k]+im[m]:re[k]+re[m],c=t?re[m]-re[k]:im[k]-im[m];e+=a*a+c*c}cur[b]=Math.log10(1+e*4/(bs[b][1]-bs[b][0]))}
      if(f+t>1) for(let b=0;b<B;b++){const was=Math.max(p2[b],b?p2[b-1]:0,b+1<B?p2[b+1]:0),d=cur[b]-was;if(d>0) out[bs[b][2]<130?0:bs[b][2]<3200?1:2][f+t]+=d}
      p2=p1;p1=cur;
    }
  }
  // against the second around it, so loud and quiet parts count alike
  const fps=r/H,W=Math.round(fps/2);
  out.fps=fps;
  return Object.assign(out.map(v=>{const c=new Float64Array(F+1);for(let i=0;i<F;i++) c[i+1]=c[i]+v[i];const y=new Float32Array(F);let q=0;
    for(let i=0;i<F;i++){const a=Math.max(0,i-W),b=Math.min(F,i+W+1),m=(c[b]-c[a])/(b-a);y[i]=Math.max(0,v[i]-m);q+=y[i]*y[i]}
    q=Math.sqrt(q/F)||1;let s=0;for(let i=0;i<F;i++){y[i]=Math.min(4,y[i]/q);s+=y[i]}s/=F;for(let i=0;i<F;i++) y[i]-=s;return y}),{fps});
}
// How alike the hits are a while later (each band and all of them), up to 4 seconds
function txRepeats(b){
  const n=b[0].length,all=new Float32Array(n);for(let i=0;i<n;i++) all[i]=b[0][i]+b[1][i]+b[2][i];
  let z=0;for(let i=0;i<n;i++) z+=all[i]*all[i];
  const L=Math.min(n>>1,Math.ceil(20*b.fps)),ac=new Float32Array(L+2);
  for(let l=0;l<=L;l++){let s=0;for(let i=0,e=n-l;i<e;i++) s+=all[i]*all[i+l];ac[l]=s/z*n/(n-l)}
  return ac;
}
function txAcAt(ac,l){const i=Math.floor(l);return i+1<ac.length?ac[i]+(ac[i+1]-ac[i])*(l-i):0}
// The beat length nearest to l (within w) that the hits repeat at, sharpened over longer and longer stretches
function txSharpen(ac,l,w){
  for(const [ms,r] of [[[1,2],w],[[4],Math.min(w,.012)],[[8],.005],[[16],.0025]]){
    if(l*ms[ms.length-1]*(1+r)>=ac.length-1) break;
    let b=l,v=-1e9;for(let k=-16;k<=16;k++){const x=l*(1+r*k/16),s=ms.reduce((a,m)=>a+txAcAt(ac,x*m),0);if(s>v){v=s;b=x}}l=b;
  }
  return l;
}
// What a bar of 4 beats of length l sounds like: how well kick and snare fall where drummers put them. Bars in windows of
// about 9 s, each lined up on its own, since songs drift and skip.
function txBarFit(b,l){
  const n=b[0].length,B=l*4,nb=Math.max(2,Math.round(9*b.fps/B)),W=Math.floor(nb*B),st=n>W?Math.max(1,Math.floor((n-W)/14)):1,q=B/16,out=new Array(9).fill(0),p=[0,1,2].map(()=>new Float64Array(16));let c=0;
  for(let s=0;s<Math.max(1,n-W-3);s+=st){
    let best=null;
    for(let sub=0;sub<q;sub+=Math.max(1.5,q/4)){
      p.forEach((a,k)=>{const x=b[k];for(let i=0;i<16;i++){let v=0;for(let j=0;j<nb;j++){const t=Math.min(n-2,Math.max(1,Math.round(s+sub+j*B+i*q)));v+=Math.max(x[t-1],x[t],x[t+1])}a[i]=v/nb}});
      for(let r=0;r<16;r++){
        const L=i=>p[0][(i+r)%16],M=i=>p[1][(i+r)%16],sn=(M(4)+M(12))/2-(M(0)+M(8))/2,k=L(0)-(L(4)+L(12))/2,v=sn+.6*k;
        if(!best||v>best[0]) best=[v,r,p.map(a=>Array.from(a)),sn,k];
      }
    }
    const [v,r,P,sn,k]=best,at=(a,i)=>P[a][(i+r)%16],all=i=>at(0,i)+at(1,i)+at(2,i),av=(f,is)=>is.reduce((a,i)=>a+f(i),0)/is.length,
      on=av(all,[0,4,8,12]),e8=av(all,[2,6,10,14]),e16=av(all,[1,3,5,7,9,11,13,15]);
    [sn,k,Math.min(at(1,4),at(1,12))-at(1,8),at(0,0)-at(0,8),on-e8,e8-e16,e16,at(1,8),av(i=>at(2,i),[2,6,10,14])-av(i=>at(2,i),[1,3,5,7,9,11,13,15])].forEach((x,i)=>{out[i]+=x});c++;
  }
  return out.map(x=>x/c);
}
const TX_RATIOS=[1/4,1/3,3/8,1/2,2/3,3/4,1,4/3,3/2,2,3,4];
// Every tempo the hits could be counted at: [bpm, what speaks for it]
function txTempos(b,ac){
  const near=l=>{let v=0;for(let k=-3;k<=3;k++) v=Math.max(v,txAcAt(ac,l*(1+k*.005)));return v},pulse=l=>(near(l)+near(2*l)+near(4*l))/3;
  let t0=120,v0=-1;for(let t=60;t<200;t+=.5){const v=pulse(60/t*b.fps);if(v>v0){v0=v;t0=t}}
  return TX_RATIOS.map(k=>t0*k).filter(t=>t>=48&&t<=235).map(t=>{const l=txSharpen(ac,60/t*b.fps,.03),o=Math.log2(t/110);return [60/l*b.fps,[o,o*o,pulse(l),...txBarFit(b,l)]]});
}
const TX_WGT=[.795,-3.4,13.3,.878,.448,.447,.757,-.264,.766,.794,2.05,.0445];
function txListen(buf){const b=txBands(buf);return b&&{b,ac:txRepeats(b)}}
function txTempo(h){
  if(!h) return 0;
  let t=0,v0=-1e9;txTempos(h.b,h.ac).forEach(([bpm,x])=>{const v=x.reduce((a,y,i)=>a+y*TX_WGT[i],0);if(v>v0){v0=v;t=bpm}});
  return Math.round(t*100)/100;
}
// You tapped or typed about this tempo: the recording's own, right beside it
function txNear(bpm,w){const h=TX.heard||(TX.heard=txListen(TX.buf));return h?Math.round(60*h.b.fps/txSharpen(h.ac,60/bpm*h.b.fps,w)*100)/100:bpm}
// Slower at the same pitch (WSOLA): overlapping slices laid out further apart, each one moved a hair so it continues
// the wave before it. Mono, to keep a whole song light. Moment t of the song is at t/rate.
async function stretchBuf(buf,rate,alive){
  const r=buf.sampleRate,len=buf.length,x=new Float32Array(len),N=2048,H=N/2,R=480;
  for(let c=0;c<buf.numberOfChannels;c++){const d=buf.getChannelData(c);for(let i=0;i<len;i++) x[i]+=d[i]/buf.numberOfChannels}
  const n=Math.ceil(len/rate),out=Tone.getContext().createBuffer(1,n,r),o=out.getChannelData(0),win=new Float32Array(N);
  for(let i=0;i<N;i++) win[i]=.5-.5*Math.cos(2*Math.PI*i/N);
  let prev=null,tick=performance.now();
  for(let k=-1;k*H<n;k++){
    const base=Math.round(k*H*rate+H*(rate-1));let at=base;
    if(prev!=null){
      const w=prev+H;let bs=-1e9;
      const sim=(c,st)=>{let s=0,e=1e-9;for(let i=0;i<H;i+=st){const a=x[c+i]||0;s+=a*(x[w+i]||0);e+=a*a}return s/Math.sqrt(e)};
      for(let d=-R;d<=R;d+=8){const s=sim(base+d,8);if(s>bs){bs=s;at=base+d}}
      const mid=at;bs=-1e9;for(let d=-6;d<=6;d+=2){const s=sim(mid+d,4);if(s>bs){bs=s;at=mid+d}}
    }
    const p=k*H;
    for(let i=Math.max(0,-p);i<N&&p+i<n;i++){const v=x[at+i];if(v) o[p+i]+=v*win[i]}
    prev=at;
    if(performance.now()-tick>24){await new Promise(f=>setTimeout(f));tick=performance.now();if(!alive()) return null}
  }
  return out;
}

/* ─── the parts of the song ─── */
const txTs=p=>(p?p.g.ts:TX.song.ts||'4-4').split('-').map(Number);
const txBarS=p=>{const [n,d]=txTs(p);return n*4/d*60/TX.song.bpm};
// Every tag with where it ends, how many bars it holds and how long each one is (evenly spread between two tags)
function txSecs(){
  const T=TX.song.tags.slice().sort((a,b)=>a.t-b.t);
  return T.map((tag,i)=>{
    const part=tag.p&&txPart(tag.p),B=txBarS(part),last=i===T.length-1,t1=last?txDur():T[i+1].t;
    const bars=Math.max(1,last?Math.floor((t1-tag.t)/B+.15):Math.round((t1-tag.t)/B));
    return {tag,i,part,t0:tag.t,t1,bars,barS:last?B:(t1-tag.t)/bars,last};
  });
}
const txSecAt=(secs,t)=>{let r=null;secs.forEach(s=>{if(s.t0<=t+1e-4) r=s});return r};
function txSnap(){return JSON.stringify({tags:TX.song.tags,parts:TX.song.parts,sel:TX.sel,bpm:TX.song.bpm})}
function txPush(){txCommit();TX.undo.push(txSnap());if(TX.undo.length>60) TX.undo.shift();undoStack=[];redoStack=[]}
// undo() comes here when the grid itself has nothing to undo. Parts keep the notes they have now; deleted ones come back.
function txUndo(){
  if(!TX.undo.length) return;
  txCommit();const h=JSON.parse(TX.undo.pop()),now=TX.song.parts;
  TX.song.tags=h.tags;TX.song.parts=h.parts.map(p=>{const q=now.find(x=>x.id===p.id);return q?Object.assign(p,{g:q.g}):p});
  txSetBpm(h.bpm,true);TX.part=null;txSelect(h.sel&&txTag(h.sel)?h.sel:null);txChanged();
}
// Parts nobody uses any more go
function txTidy(){TX.song.parts=TX.song.parts.filter(p=>TX.song.tags.some(x=>x.p===p.id))}
function txNewPart(k,like,ts){
  const ps=TX.song.parts.filter(p=>p.k===k);let nm,i=0;
  do{nm=k==='f'?'Fill '+(i+1):'Groove '+(i<26?String.fromCharCode(65+i):i+1);i++}while(ps.some(p=>p.nm===nm));
  let g=like&&JSON.parse(JSON.stringify(like.g));
  if(!g){ts=ts||TX.song.ts||'4-4';const [n,d]=ts.split('-').map(Number),N=GU.calc_notes_per_measure(16,n,d),p={};INSTS.forEach(x=>{p[x.id]=A(N)});
    g={ts,div:16,swing:0,measures:1,stick:false,toms:k==='f',p}}
  const p={id:txId(),k,nm,g};TX.song.parts.push(p);return p;
}
// Where a tag dropped at t belongs: {t} on a bar line, or {on: the tag that is already there}
function txPlace(t){
  const S_=txSecs();
  if(!S_.length) return {t:txHit(t,.15)??t};
  const s=txSecAt(S_,t);
  if(!s){const f=S_[0],B=txBarS(f.part),n=Math.round((f.t0-t)/B);return n?{t:Math.max(0,txWalk(f.t0,B,n,-1))}:{on:f.tag}}
  const n=Math.round((t-s.t0)/s.barS);
  if(!n) return {on:s.tag};
  if(!s.last) return n>=s.bars?{on:S_[s.i+1].tag}:{t:s.t0+n*s.barS};
  const at=txWalk(s.t0,s.barS,n);return at>txDur()-.05?{on:s.tag}:{t:at};
}
function txMark(k){
  if(!TX.song) return;
  const at=txPlace(txNow());
  let tag=at.on;
  if(tag&&!tag.auto){txSelect(tag.id);toast('There’s a tag here already.');return}
  txPush();
  const secs=txSecs(),before=tag?secs[secs.findIndex(s=>s.tag===tag)-1]:txSecAt(secs,at.t);
  // after a fill the groove that comes back is the one before the fill
  let back=before;while(back&&(!back.part||back.part.k==='f')) back=secs[back.i-1];
  if(!tag){tag={id:txId(),t:at.t};TX.song.tags.push(tag)}
  tag.auto=false;tag.p=txNewPart(k,null,before&&before.part&&before.part.g.ts).id;
  if(k==='f'&&back){
    const B=txBarS(txPart(tag.p)),nx=TX.song.tags.filter(x=>x.t>tag.t+.01).sort((a,b)=>a.t-b.t)[0],end=nx?nx.t:txDur();
    if(end-tag.t>B*1.5) TX.song.tags.push({id:txId(),t:nx?tag.t+(end-tag.t)/Math.round((end-tag.t)/B):txWalk(tag.t,B,1),p:back.part.id,auto:true});
  }
  txSelect(tag.id);txChanged();
}
function txDelete(id){
  const S_=txSecs(),i=S_.findIndex(s=>s.tag.id===id);if(i<0) return;
  txPush();const prev=S_[i-1],next=S_[i+1],gone=[id];
  // a fill takes the return after it along: the groove just runs on
  if(prev&&next&&next.tag.auto&&next.tag.p===prev.tag.p) gone.push(next.tag.id);
  TX.song.tags=TX.song.tags.filter(x=>!gone.includes(x.id));TX.part=null;txTidy();
  txSelect(prev?prev.tag.id:next&&!gone.includes(next.tag.id)?next.tag.id:null);txChanged();
}
// One bar longer or shorter: the next tag moves. The last part ends with a "no drums" tag.
function txBars(d){
  const S_=txSecs(),s=S_.find(x=>x.tag.id===TX.sel);if(!s||s.bars+d<1) return;
  const nx=S_[s.i+1];
  if(nx&&d>0&&(nx.t1-nx.t0)<s.barS*1.5) return;
  if(!nx&&d>0) return;
  txPush();
  const B=txBarS(s.part);
  if(nx) nx.tag.t=d<0?s.t0+(s.bars-1)*s.barS:txWalk(nx.t0,B,1);
  else TX.song.tags.push({id:txId(),t:txWalk(s.t0,B,s.bars-1),p:null});
  txChanged();
}
function txUse(pid){ // the picked tag plays another part
  const t=txTag(TX.sel);if(!t||t.p===pid) return;
  txPush();t.p=pid;t.auto=false;TX.part=null;txTidy();txSelect(t.id);txChanged();
}
// The picked tag: its part goes onto the grid and the paper
function txSelect(id){
  txCommit();TX.sel=id;const t=id&&txTag(id),p=t&&t.p&&txPart(t.p);
  document.body.classList.toggle('tx-none',!p);
  if(p&&TX.part!==p.id){
    TX.part=p.id;const g=p.g,[n,d]=g.ts.split('-').map(Number);
    S.tsNum=n;S.tsDen=d;S.div=g.div;S.measures=g.measures||1;S.swing=g.swing||0;S.showStick=!!g.stick;S.showToms=!!g.toms;
    INSTS.forEach(x=>{S.pattern[x.id]=(g.p[x.id]||[]).slice()});resizePattern();
    undoStack=[];redoStack=[];syncAll();
  }else if(!p) TX.part=null;
  txDraw();
}
function txChanged(){txSaveSoon();txDraw();if(TX.playing) txResched()}
function txSetBpm(v,quiet){
  TX.song.bpm=Math.max(40,Math.min(240,v));TX.own=true;setBpm(Math.round(TX.song.bpm));TX.own=false;if(!quiet) txChanged();
}

/* ─── playing ─── the recording and the written drums on one clock */
const txLoopSec=()=>TX.loop&&TX.sel?txSecs().find(s=>s.tag.id===TX.sel):null;
function txNow(){
  if(!TX.playing) return TX.pos;
  const R=TX.run,c=recRaw(),lat=Math.min(.35,c.outputLatency||c.baseLatency||0);
  return txWrap(Math.max(R.from,R.from+(Tone.immediate()-lat-R.t0)*TX.speed));
}
function txWrap(u){const L=TX.run.loop;return L&&u>=L[1]?L[0]+(u-L[0])%(L[1]-L[0]):u}
async function txPlay(at){
  if(!TX.buf) return;
  const gen=++TX.gen;txHalt();
  initAudio();await Tone.start();await Tone.loaded();
  let buf=TX.buf;
  if(TX.speed!==1){
    const k=TX.speed,song=TX.buf;
    if(!TX.slow[k]){TX.els.strip.classList.add('busy');TX.slow={};TX.slow[k]=stretchBuf(song,k,()=>TX.buf===song&&TX.speed===k)}
    buf=await TX.slow[k];TX.els.strip.classList.remove('busy');if(!buf){delete TX.slow[k];return}
  }
  if(gen!==TX.gen||!TX.open) return;
  const s=txLoopSec();let from=at!=null?at:TX.pos;
  const loop=s?[s.t0,Math.min(txDur(),s.t0+s.bars*s.barS)]:null;
  if(loop&&(from<loop[0]-.001||from>=loop[1]-.02)) from=loop[0];
  if(from>=txDur()-.05) from=0;
  if(!TX.out) TX.out=new Tone.Volume(0).toDestination();
  txLevels();
  const src=TX.src=new Tone.ToneBufferSource({url:buf,loop:!!loop,loopStart:loop?loop[0]/TX.speed:0,loopEnd:loop?loop[1]/TX.speed:0,fadeOut:.005}).connect(TX.out);
  const t0=Tone.now()+.05;
  TX.run={from,t0,loop,done:from};TX.playing=true;TX.follow=true;
  src.onended=()=>{src.dispose();if(TX.src===src){TX.src=null;txHalt();TX.pos=0;txDraw()}};
  src.start(t0,from/TX.speed);
  TX.timer=setInterval(txFeed,30);txFeed();txPlayBtn();
  const tick=()=>{if(!TX.playing) return;txFrame();TX.raf=requestAnimationFrame(tick)};tick();
}
function txHalt(){ // stays where it is, so you can go on from there
  if(TX.playing) TX.pos=Math.min(txDur(),txNow());
  TX.playing=false;clearInterval(TX.timer);cancelAnimationFrame(TX.raf);
  if(TX.src){const s=TX.src;TX.src=null;try{s.stop()}catch(e){}}
  document.querySelectorAll('.cell.phead').forEach(c=>c.classList.remove('phead'));
  txPlayBtn();
}
function txToggle(){if(TX.playing||!TX.song){TX.gen++;txHalt();if(TX.song) txDraw()}else txPlay()}
function txStart(){const s=txLoopSec();TX.left=0;txSeek(s?s.t0:0)} // the song's start, or the loop's
function txSeek(t){t=Math.max(0,Math.min(txDur(),t));TX.follow=true;if(TX.playing) txPlay(t);else{TX.pos=t;txShow(t);txDraw()}}
function txResched(){ // tags moved while it plays: the loop may have moved too
  const s=txLoopSec(),R=TX.run,l=s?[s.t0,Math.min(txDur(),s.t0+s.bars*s.barS)]:null;
  if(String(l)!==String(R.loop)) txPlay();
}
function txLevels(){if(TX.out) TX.out.volume.rampTo(TX.hear==='drums'?-Infinity:-3,.02)}
function txPlayBtn(){const i=document.getElementById('playIco');if(i&&TX.open){i.dataset.icon=TX.playing?'pause':'play';document.getElementById('playBtn').classList.toggle('on',TX.playing)}}
// Hands the drums and the click of the next moments to the players, a little ahead
function txFeed(){
  const R=TX.run;if(!TX.playing) return;
  const to=R.from+(Tone.now()+.12-R.t0)*TX.speed,secs=txSecs();let g=0;
  while(R.done<to-1e-9&&g++<20){
    const a=txWrap(R.done);let b=a+(to-R.done);
    if(R.loop) b=Math.min(b,R.loop[1]);
    secs.forEach(s=>txFeedSec(s,a,b,t=>R.t0+(R.done+t-a-R.from)/TX.speed));
    R.done+=Math.max(1e-6,b-a);
  }
}
function txEach(t0,st,n,a,b,fn){for(let j=Math.max(0,Math.ceil((a-t0)/st-1e-6));j<n&&t0+j*st<b-1e-6;j++) fn(j,t0+j*st)}
function txFeedSec(s,a,b,when){
  const end=Math.min(s.t1,s.t0+s.bars*s.barS);if(end<=a||s.t0>=b) return;
  b=Math.min(b,end);
  const [n]=txTs(s.part),click=MET_PER_BEAT[S.met];
  if(click) txEach(s.t0,s.barS/n/click,s.bars*n*click,a,b,(j,t)=>metClick(j%click?'sub':j%(n*click)||!MET.accent?'beat':'acc',when(t)));
  if(!s.part||TX.hear==='song') return;
  const here=s.part.id===TX.part,G=here?partNow():s.part.g,[tn,td]=G.ts.split('-').map(Number),N=GU.calc_notes_per_measure(G.div,tn,td),st=s.barS/N,len=N*(G.measures||1);
  const p=shownPattern(G.p),sw=[12,24,48].includes(G.div)?0:(G.swing||0)/100,quarter=s.barS/(tn*4/td);
  txEach(s.t0,st,s.bars*N,a,b,(j,t)=>{
    const q=(j%N)*st/quarter%1,k=j%len;if(sw&&q>1e-6&&q<1-1e-6) t+=Math.sin(q*Math.PI)*sw*quarter/3;
    INSTS.forEach(x=>{if(x.id==='sticking'||(!G.toms&&/^tom/.test(x.id))) return;trig(x.id,p[x.id][k],when(t))});
  });
}
// the playhead on the waveform, and on the grid and the paper while they show the part that sounds
function txFrame(){
  const t=txNow();TX.pos=t;
  const w=TX.els.cv.clientWidth/TX.px;
  if(TX.follow&&(t<TX.left||t>TX.left+w*.82)){TX.left=Math.max(0,Math.min(Math.max(0,txDur()-w),t-w*.12));txDraw();return}
  txHead();
  const s=txSecAt(txSecs(),t);
  if(s&&s.part&&s.part.id===TX.part&&PM&&t<s.t0+s.bars*s.barS){
    const step=Math.floor((t-s.t0)/(s.barS/spm()))%numSteps();if(step!==TX.step){TX.step=step;onStep(step)}
  }else if(TX.step!=null){TX.step=null;document.querySelectorAll('.cell.phead').forEach(c=>c.classList.remove('phead'))}
}

/* ─── the strip ─── */
function txBtn(cls,ic,label,fn){const b=mk('button',cls,(ic?ico(ic):'')+(label?`<span>${label}</span>`:''));b.type='button';b.addEventListener('click',fn);return b}
function buildTranscribe(){
  const E=TX.els,strip=E.strip=mk('section','tx');strip.setAttribute('aria-label','Transcribe a song');
  // name and its menu · what you hear · speed · full sheet · close
  const top=mk('div','tx-row tx-top');
  E.name=txBtn('tx-name',null,'',e=>{e.stopPropagation();txSongMenu()});
  E.hear=mk('div','seg tx-seg');E.hear.setAttribute('role','group');E.hear.setAttribute('aria-label','What you hear');
  [['song','Song'],['both','Both'],['drums','My drums']].forEach(([v,l])=>{const b=mk('button','seg-b',l);b.type='button';b.dataset.v=v;b.addEventListener('click',()=>{TX.hear=v;txLevels();txSync()});E.hear.appendChild(b)});
  E.speed=mk('div','seg tx-seg');E.speed.setAttribute('role','group');E.speed.setAttribute('aria-label','Speed');
  [.5,.75,1].forEach(v=>{const b=mk('button','seg-b',v*100+'%');b.type='button';b.dataset.v=v;b.addEventListener('click',()=>{if(TX.speed===v) return;const was=TX.playing;if(was){txHalt()}TX.speed=v;txSync();if(was) txPlay()});E.speed.appendChild(b)});
  E.full=txBtn('gt-b tx-full','file-music','Full sheet',()=>openTxSheet());
  E.close=txBtn('gt-b','x','',()=>closeTranscribe());
  const ctl=mk('div','tx-ctl');E.loop=txBtn('gt-b gt-tog','repeat','',()=>{TX.loop=!TX.loop;txSync();if(TX.playing) txResched()});
  ctl.append(E.hear,E.speed,E.loop);
  top.append(E.name,ctl,E.full,E.close);
  // the whole song, small
  E.ov=mk('div','tx-ov');E.ovc=mk('canvas');E.view=mk('i','tx-view');E.ovh=mk('i','tx-ovh');E.ov.append(E.ovc,E.view,E.ovh);
  // the part you're in, with its tags
  E.big=mk('div','tx-big');E.lane=mk('div','tx-lane');E.cv=mk('canvas','tx-cv');E.head=mk('i','tx-head');E.big.append(E.lane,E.cv,E.head);
  // tag · the picked tag
  const act=mk('div','tx-row tx-act');
  E.g=txBtn('gt-b tx-add','plus','Groove',()=>txMark('g'));E.f=txBtn('gt-b tx-add','plus','Fill',()=>txMark('f'));
  E.edit=mk('div','tx-edit');
  E.nm=mk('input','tx-nm');E.nm.type='text';E.nm.maxLength=24;E.nm.setAttribute('aria-label','Name of this part');E.nm.autocomplete='off';
  E.nm.addEventListener('change',()=>{const p=TX.part&&txPart(TX.part),v=E.nm.value.trim();if(p&&v&&v!==p.nm){txPush();p.nm=v;txChanged()}txSync()});
  E.nm.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();E.nm.blur()}});
  const stp=mk('div','gp-stp');E.less=mk('button','',ico('minus'));E.more=mk('button','',ico('plus'));E.bars=mk('span','gp-stp-v tx-bars');
  E.less.type=E.more.type='button';E.less.setAttribute('aria-label','One bar shorter');E.more.setAttribute('aria-label','One bar longer');
  E.less.addEventListener('click',()=>txBars(-1));E.more.addEventListener('click',()=>txBars(1));stp.append(E.less,E.bars,E.more);
  E.menu=txBtn('gt-b','ellipsis','',e=>{e.stopPropagation();txTagMenu(E.menu)});
  E.edit.append(E.nm,stp,E.menu);
  const zoom=mk('div','tx-zoom');E.zo=txBtn('gt-b','zoom-out','',()=>txZoom(.5));E.zi=txBtn('gt-b','zoom-in','',()=>txZoom(2));zoom.append(E.zo,E.zi);
  act.append(E.g,E.f,mk('span','gt-sep'),E.edit,zoom);
  strip.append(top,E.ov,E.big,act);
  // back to the start: left of Play (Arturo), Record is hidden here
  E.start=txBtn('ly-ib tx-start','skip-back','',txStart);tip(E.start,'Back to the start','The song’s, or the loop’s','Enter');lq('#playBtn').before(E.start);
  // no song yet
  E.empty=mk('div','tx-empty');E.pick=mk('input');E.pick.type='file';E.pick.accept='audio/*,video/*';E.pick.hidden=true;
  E.pick.addEventListener('change',()=>{const f=E.pick.files[0];E.pick.value='';if(f) txFile(f)});
  E.drop=txBtn('tx-drop','file-audio','Drop a song here, or choose a file',()=>E.pick.click());
  E.drop.appendChild(mk('small','','Audio or video. It stays on this device.'));
  E.songs=mk('div','tx-songs');// its own way out: the strip with the X isn't up yet
  const eh=mk('div','tx-ehead'),ex=txBtn('gt-b','x','',()=>closeTranscribe());tip(ex,'Close','Back to your groove');eh.append(mk('span','','Transcribe a song'),ex);
  E.empty.append(eh,E.drop,E.pick,E.songs);
  E.hint=mk('div','tx-hint');
  const main=lq('.main'),desk=lq('#notWrap');main.insertBefore(strip,desk);main.insertBefore(E.empty,desk);main.insertBefore(E.hint,desk);
  tip(E.name,'Song','Its tempo, other songs');tip(E.close,'Close','Back to your groove');tip(E.full,'Full sheet','Every part in order, ready to print or copy');
  tip(E.g,'New groove','Starts at the playhead, on the bar line','G');tip(E.f,'New fill','One bar, then the groove comes back','F');
  E.loop._tip=()=>['Loop this part',TX.loop?'On':'Off','L'];E.loop.dataset.tip='';E.loop.setAttribute('aria-label','Loop this part');tip(E.menu,'More','Same as another part, no drums, delete');
  tip(E.zo,'Zoom out');tip(E.zi,'Zoom in');
  // a click goes there, a drag moves the view
  let d=null;
  E.cv.addEventListener('pointerdown',e=>{if(e.button) return;d={x:e.clientX,left:TX.left,mv:false};E.cv.setPointerCapture(e.pointerId)});
  E.cv.addEventListener('pointermove',e=>{if(!d) return;const dx=e.clientX-d.x;if(Math.abs(dx)>4) d.mv=true;if(d.mv){TX.follow=false;TX.left=d.left-dx/TX.px;txDraw()}});
  E.cv.addEventListener('pointerup',e=>{if(d&&!d.mv) txSeek(TX.left+(e.clientX-E.cv.getBoundingClientRect().left)/TX.px);d=null});
  E.cv.addEventListener('pointercancel',()=>{d=null});
  E.big.addEventListener('wheel',e=>{if(!TX.buf) return;
    if(e.ctrlKey||e.metaKey){e.preventDefault();txZoom(Math.exp(-e.deltaY*.01),TX.left+(e.clientX-E.cv.getBoundingClientRect().left)/TX.px)}
    else if(Math.abs(e.deltaX)>Math.abs(e.deltaY)){e.preventDefault();TX.follow=false;TX.left+=e.deltaX/TX.px;txDraw()}},{passive:false});
  const ovT=e=>{const r=E.ov.getBoundingClientRect();return (e.clientX-r.left)/r.width*txDur()};let od=false;
  E.ov.addEventListener('pointerdown',e=>{if(e.button) return;od=true;E.ov.setPointerCapture(e.pointerId);txShow(ovT(e),true);txDraw()});
  E.ov.addEventListener('pointermove',e=>{if(od){txShow(ovT(e),true);txDraw()}});
  E.ov.addEventListener('pointerup',e=>{if(od){od=false;txSeek(ovT(e))}});
  E.ov.addEventListener('pointercancel',()=>{od=false});
  // a file dropped anywhere
  ['dragover','drop'].forEach(k=>document.addEventListener(k,e=>{if(!TX.open||!e.dataTransfer||![...e.dataTransfer.types].includes('Files')) return;
    e.preventDefault();if(k==='drop'&&e.dataTransfer.files[0]) txFile(e.dataTransfer.files[0])}));
  new ResizeObserver(()=>{if(TX.open&&TX.buf) txDraw()}).observe(E.big);
  // keys win over the editor's while it's open
  document.addEventListener('keydown',e=>{
    if(!TX.open||PMO.open||/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)||e.target.isContentEditable||e.metaKey||e.ctrlKey||e.altKey) return;
    if(document.querySelector('.ly-modal-ov:not([hidden]),.ln-page:not([hidden])')) return;
    const go=f=>{e.preventDefault();e.stopPropagation();f()};
    if(TX.full){if(e.key==='Escape') go(closeTxSheet);else if(/^(Key[GFLPR]|Space|Enter|Arrow.*)$/.test(e.code)&&!e.target.closest('button')) go(()=>{});return}
    if(e.code==='KeyP') return go(()=>{}); // no practice mode in here
    if(!TX.song){if(e.key==='Escape') go(closeTranscribe);return}
    if(e.code==='Space') go(txToggle);
    else if(e.code==='KeyG') go(()=>{if(!e.repeat) txMark('g')});
    else if(e.code==='KeyF') go(()=>{if(!e.repeat) txMark('f')});
    else if(e.code==='Enter'&&!e.target.closest('button:focus-visible')) go(txStart);
    else if(e.code==='KeyL') go(()=>E.loop.click());
    else if((e.key==='Backspace'||e.key==='Delete')&&TX.sel) go(()=>txDelete(TX.sel));
    else if(e.key==='ArrowLeft'||e.key==='ArrowRight') go(()=>{const s=txSecAt(txSecs(),TX.pos),B=s?s.barS:txBarS(null),o=s?s.t0:0,n=(TX.pos-o)/B;
      txSeek(o+(e.key==='ArrowRight'?Math.floor(n+1.01):Math.ceil(n-1.01))*B)});
  },true);
}
function txZoom(k,at){
  const w=TX.els.cv.clientWidth,min=w/txDur();at=at==null?(TX.pos>=TX.left&&TX.pos<=TX.left+w/TX.px?TX.pos:TX.left+w/TX.px/2):at;
  const x=(at-TX.left)*TX.px;TX.px=Math.max(min,Math.min(400,TX.px*k));TX.left=at-x/TX.px;txDraw();
}
// bring t into view (mid: in the middle)
function txShow(t,mid){const w=TX.els.cv.clientWidth/TX.px;if(mid) TX.left=t-w/2;else if(t<TX.left||t>TX.left+w*.95) TX.left=t-w*.12}
function txHead(){
  const E=TX.els,x=(TX.pos-TX.left)*TX.px;E.head.hidden=x<0||x>E.cv.clientWidth;E.head.style.transform=`translateX(${x}px)`;
  E.ovh.style.left=TX.pos/txDur()*100+'%';
}
function txCanvas(cv){
  const w=cv.clientWidth,h=cv.clientHeight,k=devicePixelRatio||1;
  if(cv.width!==Math.round(w*k)||cv.height!==Math.round(h*k)){cv.width=Math.round(w*k);cv.height=Math.round(h*k)}
  const c=cv.getContext('2d');c.setTransform(k,0,0,k,0,0);c.clearRect(0,0,w,h);return [c,w,h];
}
function txWave(c,w,mid,amp,left,px){ // a line per pixel, the loudest sample in it
  const P=TX.peaks,per=TX.buf.sampleRate/TX_PK/px,o=left*TX.buf.sampleRate/TX_PK;
  for(let x=0;x<w;x++){const p=o+x*per;if(p<0||p>=P.length) continue;let m=0;for(let j=p|0,e=Math.max(j+1,Math.min(P.length,Math.ceil(p+per)));j<e;j++) if(P[j]>m) m=P[j];
    const y=Math.max(.5,m/TX.peak*amp);c.fillRect(x,mid-y,1,2*y)}
}
function txColor(n){TX.els.head.style.color=`var(${n})`;const v=getComputedStyle(TX.els.head).color;TX.els.head.style.color='';return v}
function txDraw(){
  const E=TX.els;txSync();
  if(!TX.song||!TX.buf||!E.cv.clientWidth) return;
  const D=txDur(),[c,w,h]=txCanvas(E.cv);
  TX.px=Math.max(w/D,TX.px||Math.max(w/D,24));TX.left=Math.max(0,Math.min(Math.max(0,D-w/TX.px),TX.left));
  const X=t=>(t-TX.left)*TX.px,secs=txSecs(),ink=txColor('--mut'),line=txColor('--brd-h');
  // bar lines under the wave, thinned out when they would touch
  c.fillStyle=line;c.font='500 10px '+getComputedStyle(E.strip).fontFamily;c.textBaseline='bottom';
  let no=1;
  secs.forEach(s=>{const gap=s.barS*TX.px,every=[1,2,4,8,16,32,64].find(n=>n*gap>=22)||128;
    for(let b=0;b<s.bars;b++){const x=Math.round(X(s.t0+b*s.barS));if(!(b%every)&&x>-20&&x<w){c.fillStyle=line;c.fillRect(x,0,1,h);if(b||gap>16){c.fillStyle=ink;c.fillText(no+b,x+3,h)}}}no+=s.bars});
  c.fillStyle=txColor('--fnt');txWave(c,w,h/2-3,h/2-9,TX.left,TX.px);
  const sel=secs.find(s=>s.tag.id===TX.sel);
  if(sel){const a=Math.max(0,X(sel.t0)),b=Math.min(w,X(sel.t1));if(b>a){c.save();c.beginPath();c.rect(a,0,b-a,h);c.clip();c.fillStyle=txColor('--pri');txWave(c,w,h/2-3,h/2-9,TX.left,TX.px);c.restore()}}
  // the tags
  E.lane.innerHTML='';
  secs.forEach(s=>{
    const a=X(s.t0),b=X(s.t1);if(b<0||a>w) return;
    const n=mk('button','tx-tag '+(!s.part?'rest':s.part.k==='f'?'fill':'groove')+(s.tag.id===TX.sel?' on':''));n.type='button';
    n.style.left=a+'px';n.style.width=Math.max(4,b-a-2)+'px';
    const nm=mk('span');nm.textContent=s.part?s.part.nm:'No drums';if(a<0) nm.style.marginLeft=Math.min(-a,Math.max(0,b-90-a))+'px';
    n.append(nm);if(b-a>86) n.append(mk('small','',s.bars+(s.bars>1?' bars':' bar')));
    n.setAttribute('aria-label',nm.textContent+', '+s.bars+(s.bars>1?' bars':' bar'));
    n.addEventListener('pointerdown',e=>txDrag(e,s,n));
    n.addEventListener('click',e=>{if(e.detail===0){txSelect(s.tag.id);txSeek(s.t0)}}); // keyboard; the pointer goes through txDrag
    E.lane.appendChild(n);
  });
  // the whole song
  const [o,ow,oh]=txCanvas(E.ovc),cf=txColor('--fnt'),cp=txColor('--pri');
  o.fillStyle=cf;txWave(o,ow,oh/2,oh/2-2,0,ow/D);
  secs.forEach(s=>{if(s.part&&s.part.k==='f'||s.tag.id===TX.sel){o.save();o.beginPath();o.rect(s.t0/D*ow,0,Math.max(1.5,(s.t1-s.t0)/D*ow),oh);o.clip();o.fillStyle=cp;if(s.tag.id===TX.sel) txWave(o,ow,oh/2,oh/2-2,0,ow/D);else o.fillRect(0,oh-2,ow,2);o.restore()}});
  E.view.style.left=TX.left/D*100+'%';E.view.style.width=Math.min(100,w/TX.px/D*100)+'%';
  E.zo.disabled=TX.px<=w/D+1e-6;E.zi.disabled=TX.px>=400;
  txHead();
}
// A tag: press picks it and goes there; dragging its left end moves where it starts, onto bar lines and drum hits
// (Alt: anywhere). Dragging the rest moves the view.
function txDrag(e,s,n){
  if(e.button) return;e.preventDefault();e.stopPropagation();
  const x0=e.clientX,edge=x0-n.getBoundingClientRect().left<12,secs=txSecs(),pv=secs[s.i-1],lo=pv?pv.t0+.1:0,nx=secs[s.i+1],
    ret=nx&&nx.tag.auto&&s.part&&s.part.k==='f'?nx:null,hi=ret?ret.t1-(ret.t0-s.t0)-.1:s.t1-.1, // a fill takes the return after it along
    left=TX.left,lane=TX.els.lane;
  let moved=false;const id=s.tag.id;
  const mv=ev=>{
    const dx=ev.clientX-x0;if(!moved&&Math.abs(dx)<4) return;
    if(!moved&&edge) txPush();moved=true;
    if(!edge){TX.follow=false;TX.left=left-dx/TX.px;txDraw();return}
    let t=Math.max(lo,Math.min(hi,s.t0+dx/TX.px));
    if(!ev.altKey){const hit=txHit(t,Math.min(.12,7/TX.px));let bar=null;
      if(pv){const B=txBarS(pv.part),k=Math.max(1,Math.round((t-pv.t0)/B)),p=pv.t0+k*B;if(Math.abs(p-t)*TX.px<9) bar=txHit(p,.045)??p}
      t=bar!=null?bar:hit!=null?hit:t}
    const g=txTag(id);g.t=Math.max(lo,Math.min(hi,t));g.auto=false;if(ret) txTag(ret.tag.id).t=g.t+ret.t0-s.t0;txDraw();
  };
  const up=()=>{window.removeEventListener('pointermove',mv);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',up);lane.classList.remove('drag');
    if(!moved){TX.sel===id||txSelect(id);txSeek(s.t0)}else if(edge){txSelect(id);txChanged()}};
  if(edge) lane.classList.add('drag');
  window.addEventListener('pointermove',mv);window.addEventListener('pointerup',up);window.addEventListener('pointercancel',up);
}
function txSync(){
  const E=TX.els,g=TX.song;document.body.classList.toggle('tx-empty-on',TX.open&&!g);
  E.start.disabled=!TX.buf;
  if(!g) return;
  E.name.innerHTML='<span></span>'+ico('chevrons-up-down');E.name.firstChild.textContent=g.nm;
  E.hear.querySelectorAll('.seg-b').forEach(b=>{const on=b.dataset.v===TX.hear;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});
  E.speed.querySelectorAll('.seg-b').forEach(b=>{const on=+b.dataset.v===TX.speed;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});
  const S_=txSecs(),s=S_.find(x=>x.tag.id===TX.sel);
  E.edit.classList.toggle('off',!s);E.full.disabled=!S_.some(x=>x.part);
  if(document.activeElement!==E.nm) E.nm.value=s?(s.part?s.part.nm:'No drums'):'';
  E.nm.disabled=!s||!s.part;E.bars.textContent=s?s.bars+(s.bars>1?' bars':' bar'):'–';
  const nx=s&&S_[s.i+1];E.less.disabled=!s||s.bars<2;E.more.disabled=!nx||nx.t1-nx.t0<s.barS*1.5;
  E.loop.disabled=E.menu.disabled=!s;E.loop.classList.toggle('lit',TX.loop);E.loop.setAttribute('aria-pressed',TX.loop);
  const touch=matchMedia('(hover:none)').matches;
  E.hint.innerHTML=!S_.length?`<b>Play the song. When the drums come in, press ${touch?'+ Groove':'<kbd>G</kbd>'}.</b><span>Press it again wherever the groove changes, and ${touch?'+ Fill':'<kbd>F</kbd>'} at a fill. Then write what you hear, part by part.</span><span>Ritmo hears ${S.bpm} BPM. If it’s off, ${matchMedia('(max-width:640px)').matches?'tap the song’s name to change it':'play it and press Tap on the beat'}.</span>`
    :s?'<b>No drums here.</b>':'<b>Pick a part above to write it.</b>';
  if(LY.refHist) LY.refHist();
}
function txTagMenu(btn){
  const t=txTag(TX.sel);if(!t) return;
  const esc=pmoEsc,items=[],others=TX.song.parts.filter(p=>p.id!==t.p);
  if(others.length){items.push(['Same as']);others.forEach(p=>items.push([esc(p.nm),()=>txUse(p.id)]));items.push('-')}
  const p=t.p&&txPart(t.p);
  if(p&&TX.song.tags.filter(x=>x.p===p.id).length>1) items.push([ico('copy')+'Make this one different',()=>{txCommit();txPush();const q=txNewPart(p.k,p);t.p=q.id;t.auto=false;TX.part=null;txSelect(t.id);txChanged()}]);
  if(p) items.push([ico('volume-x')+'No drums here',()=>txUse(null)]);
  else items.push([ico('plus')+'New groove here',()=>{txPush();t.p=txNewPart('g').id;txSelect(t.id);txChanged()}]);
  items.push([ico('trash-2')+'Delete tag',()=>txDelete(t.id),'rm-danger']);
  cardMenu(btn,items);if(openRowMenu) openRowMenu.classList.add('gm');
}
async function txSongMenu(){
  const b=TX.song.bpm,all=(await txSongs()).filter(s=>s.id!==TX.song.id).slice(0,8);
  const items=[[`Tempo: ${+b.toFixed(1)} BPM`],['Half as fast',()=>{txPush();txSetBpm(b/2)}],['Twice as fast',()=>{txPush();txSetBpm(b*2)}],'-'];
  if(b/2<40) items.splice(1,1);if(b*2>240) items.splice(items.findIndex(x=>x[0]==='Twice as fast'),1);
  items.splice(-1,0,['Find it again',()=>{const t=txTempo(TX.heard||(TX.heard=txListen(TX.buf)));if(t){txPush();txSetBpm(t);toast(S.bpm+' BPM')}}]);
  if(all.length){items.push(['Your songs']);all.forEach(s=>items.push([pmoEsc(s.nm),()=>txLoad(s)]));items.push('-')}
  items.push([ico('file-audio')+'Open another song…',()=>TX.els.pick.click()],
    [ico('trash-2')+'Delete this song…',()=>setTimeout(()=>cardMenu(TX.els.name,[['Its tags and grooves go too'],[ico('trash-2')+'Delete',()=>txForget(TX.song.id),'rm-danger'],['Keep it',()=>{}]])),'rm-danger']);
  cardMenu(TX.els.name,items);if(openRowMenu) openRowMenu.classList.add('gm');
}

/* ─── opening songs ─── */
async function txDecode(blob){return Tone.getContext().decodeAudioData(await blob.arrayBuffer())}
async function txFile(f){
  const E=TX.els,gen=++TX.gen;txHalt();E.drop.classList.add('busy');
  let buf;try{buf=await txDecode(f)}catch(e){toast('This browser can’t open the sound in that file.');E.drop.classList.remove('busy');return}
  if(gen!==TX.gen||!TX.open){E.drop.classList.remove('busy');return}
  const heard=txListen(buf);E.drop.classList.remove('busy');
  if(buf.duration<1){toast('That file is too short.');return}
  await txLeave();
  const nm=f.name.replace(/\.[^.]+$/,''),env=txOnsets(buf);
  const song={id:txId(),nm,ttl:nm,au:'',ts:'4-4',bpm:txTempo(heard)||120,tags:[],parts:[],at:Date.now()};
  txUseSong(song,buf,env);TX.heard=heard;
  try{await txStore('readwrite',o=>o.put(f,'txa:'+song.id));txSave()}catch(e){toast('No room to keep this song for next time.')}
}
async function txLoad(s){
  const gen=++TX.gen;txHalt();
  try{const f=await txStore('readonly',o=>o.get('txa:'+s.id));if(!f) throw 0;const buf=await txDecode(f);if(gen!==TX.gen||!TX.open) return;
    await txLeave();txUseSong(s,buf,txOnsets(buf))}
  catch(e){toast('That song’s file is gone. Open it again.')}
}
async function txLeave(){if(TX.song) await txSave();TX.song=null;TX.part=null}
function txUseSong(song,buf,env){
  Object.assign(TX,{song,buf,env,heard:null,pos:0,left:0,px:0,sel:null,part:null,undo:[],slow:{},loop:false});
  const P=TX.peaks=new Float32Array(Math.ceil(buf.length/TX_PK));
  for(let c=0;c<buf.numberOfChannels;c++){const d=buf.getChannelData(c);for(let i=0;i<d.length;i++){const v=Math.abs(d[i]),j=i/TX_PK|0;if(v>P[j]) P[j]=v}}
  TX.peak=P.reduce((a,v)=>Math.max(a,v),.01);
  lq('#titleIn').value=song.ttl||'';lq('#authorIn').value=song.au||'';if(LY.metaRef) LY.metaRef();
  txSetBpm(song.bpm,true);txSync();
  const f=txSecs()[0];txSelect(f?f.tag.id:null);if(f){TX.pos=f.t0;txShow(f.t0)}txDraw();
}
async function txForget(id){
  txHalt();TX.song=null;TX.part=null;TX.buf=null;clearTimeout(TX.saveT);
  try{await txStore('readwrite',o=>{o.delete('tx:'+id);return o.delete('txa:'+id)})}catch(e){}
  txSync();txSongList();
}
async function txSongList(){
  const L=TX.els.songs,all=await txSongs();L.innerHTML='';if(!all.length) return;
  L.appendChild(mk('span','ly-fld-l','Your songs'));
  all.forEach(s=>{const b=txBtn('lib-item',null,'',()=>txLoad(s));b.innerHTML='<span></span><small></small>';b.firstChild.textContent=s.nm;const n=s.parts.length;b.lastChild.textContent=n?n+(n>1?' parts':' part'):'';L.appendChild(b)});
}

function wireTranscribe(){
  // the tempo field, − + and Tap set the song's tempo while this is open
  const _sb=setBpm;setBpm=function(v){_sb(v);if(TX.open&&TX.song&&!TX.own&&S.bpm!==Math.round(TX.song.bpm)){const n=txNear(S.bpm,.5/S.bpm);TX.song.bpm=Math.round(n)===S.bpm?n:S.bpm;txChanged()}};
  // Tap along: from the fourth tap on it settles on the recording's exact tempo (in capture: before the editor's own Tap)
  let taps=[];LY.tap.addEventListener('click',e=>{
    if(!TX.open) return;e.stopImmediatePropagation();if(!TX.song) return;
    const t=e.timeStamp;if(t-taps[taps.length-1]>2500) taps=[];taps.push(t);if(taps.length>16) taps.shift();
    if(taps.length<4) return;if(taps.length===4) txPush();
    txSetBpm(txNear(60000*(taps.length-1)/(taps[taps.length-1]-taps[0])/(TX.playing?TX.speed:1),.05));syncControls();
  },true);
}
function openTranscribe(){
  if(TX.open) return;
  if(!TX.els.strip) buildTranscribe();
  closePops(null);if(REC.open) setPads(false);if(isPlaying) togglePlay();
  clearTimeout(LY.saveT2);TX.keep=grooveNow();
  try{localStorage.setItem(GROOVE_KEY,JSON.stringify(TX.keep));saveSheet()}catch(e){}
  if(gridHidden) setGridHidden(false);
  TX.open=true;document.body.classList.add('tx-on','tx-none');
  txSync();txSongList();
}
async function closeTranscribe(){
  if(!TX.open) return;
  TX.gen++;closeRowMenu();txHalt();clearTimeout(TX.saveT);
  const done=txSave(); // takes its copy of the grid before the groove comes back
  TX.open=false;TX.song=null;TX.part=null;TX.buf=null;TX.slow={};TX.env=TX.peaks=null;
  document.body.classList.remove('tx-on','tx-none','tx-empty-on');
  applyGroove(TX.keep);undoStack=[];redoStack=[];TX.keep=null;if(LY.refHist) LY.refHist();
  renderPlayBtn();await done;
}

/* ═══ FULL SHEET ═══ every part in playing order. Each bar is drawn by the engine (pmoBarSvg) and set side by side. */
const TXS_W=880; // a line, in the engine's pixels (on a phone's screen: half, one bar a line)
// what a part looks like written down: its bars once with a repeat count, then what's left over
function txChart(){
  const out=[];let no=1;
  txSecs().forEach(s=>{
    const lab=s.part?s.part.nm:'No drums';
    if(!s.part){out.push({rest:s.bars,lab:'',no,brk:false});no+=s.bars;return}
    const g=s.part.id===TX.part?partNow():s.part.g,[n,d]=g.ts.split('-').map(Number),N=GU.calc_notes_per_measure(g.div,n,d),M=g.measures||1,p=shownPattern(g.p);
    const bar=(m,o)=>{const v={};INSTS.forEach(x=>{v[x.id]=(p[x.id]||[]).slice(m*N,(m+1)*N)});
      out.push(Object.assign({b:{v,steps:N,tsNum:n,tsDen:d,div:g.div,bpm:S.bpm,toms:!!g.toms,stick:!!g.stick},no:no+m,ts:g.ts},o))};
    const rep=Math.floor(s.bars/M),left=s.bars%M,times=rep>1?rep:0;
    if(rep) for(let m=0;m<M;m++) bar(m,{lab:m?'':lab,brk:!m&&s.part.k!=='f',r0:times&&!m,r1:times&&m===M-1,times:m===M-1?times:0});
    no+=rep*M;
    for(let m=0;m<left;m++) bar(m,{lab:rep||m?'':lab,brk:!rep&&!m&&s.part.k!=='f'});
    no+=left;
  });
  return out;
}
function txChartLines(W=TXS_W){
  const items=txChart(),want=x=>x.rest?200:Math.max(300,x.b.steps*21) /* the engine draws no bar narrower than 300 */,HEAD=40,TS=26,lines=[];let ln=null,ts=null;
  items.forEach(x=>{
    x.tsig=!x.rest&&x.ts!==ts;if(!x.rest) ts=x.ts;
    const w=want(x)+(x.tsig?TS:0);
    if(!ln||x.brk||ln.w+w>W+1){ln={w:HEAD,x:[]};lines.push(ln)}
    ln.x.push(x);ln.w+=w;
  });
  return lines.map((l,li)=>{
    // a full line reaches the right edge; a short one keeps its bars at a normal width
    const k=Math.min(1.3,(W-HEAD)/(l.w-HEAD));let x=0;
    const cells=l.x.map((c,i)=>{
      const clef=!i,last=li===lines.length-1&&i===l.x.length-1,w=Math.floor((want(c))*k)+(clef?HEAD:0)+(c.tsig?TS:0),at=x;x+=w;
      if(c.rest) return {c,at,w};
      return {c,at,w,r:pmoBarSvg(c.b,clef,c.tsig,last,c.b.stick,{base:w/.75,r0:c.r0,r1:c.r1})};
    });
    const LAB=30,rs=cells.filter(c=>c.r),base=LAB+Math.max(58,...rs.map(c=>c.r.staff)),H=base+Math.max(26,...rs.map(c=>c.r.h-c.r.staff)),sc=rs.length?rs[0].r.sc:.75;
    let s='';
    cells.forEach(({c,at,w,r})=>{
      if(r) s+=r.svg.replace(/<svg([^>]*)>/,(m,a)=>`<svg${a.replace(/\s(width|height|x|y)="[^"]*"/g,'')} x="${at}" y="${(base-r.staff).toFixed(2)}" width="${r.w}" height="${r.h}" overflow="visible">`);
      else s+=txRestSvg(c.rest,at,base,w,sc);
      const top=9;
      if(c.lab){const lw=Math.round(txTextW(c.lab)+14);s+=`<rect x="${at+.5}" y="${top-8.5}" width="${lw}" height="19" rx="4" fill="none" stroke="#111"/><text x="${at+.5+lw/2}" y="${top+5}" text-anchor="middle" font-family="Inter,Helvetica,Arial,sans-serif" font-size="12" font-weight="600" fill="#111">${pmoEsc(c.lab)}</text>`}
      if(c.times) s+=`<text x="${at+w-10}" y="${top+5}" text-anchor="end" font-family="Inter,Helvetica,Arial,sans-serif" font-size="13" font-weight="600" fill="#111">×${c.times}</text>`;
    });
    const n0=l.x[0].no;if(li) s+=`<text x="0" y="${base+16}" font-family="Georgia,serif" font-style="italic" font-size="11" fill="#666">${n0}</text>`;
    return {svg:`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W+4} ${Math.ceil(H)}" width="${W+4}" height="${Math.ceil(H)}" color="black">${s}</svg>`,h:Math.ceil(H)};
  });
}
function txTextW(t){const c=txTextW.c||(txTextW.c=document.createElement('canvas').getContext('2d'));c.font='600 12px Inter,Helvetica,Arial,sans-serif';return c.measureText(t).width}
// n bars without drums: one long rest with the number over it
function txRestSvg(n,x,base,w,sc){
  const u=6*sc,ink='#000',y=base-2*u;let s='';
  for(let i=0;i<5;i++) s+=`<path d="M${x} ${(base-i*u).toFixed(2)}h${w}" stroke="${ink}" stroke-width="${(.7*sc).toFixed(2)}"/>`;
  s+=`<path d="M${x+w} ${base}v${(-4*u).toFixed(2)}M${x+44} ${y-u}v${2*u}M${x+w-16} ${y-u}v${2*u}" stroke="${ink}" stroke-width="1" fill="none"/><rect x="${x+44}" y="${y-u*.45}" width="${w-60}" height="${u*.9}" fill="${ink}"/>`;
  const gs=String(n).split('').map(c=>BRAVURA[c]);let gx=-gs.reduce((a,g)=>a+g.w,0)/2;
  s+=`<g transform="translate(${x+44+(w-60)/2},${base-4*u-14*sc}) scale(${sc})" fill="${ink}">`+gs.map(g=>{const t=`<path transform="translate(${gx.toFixed(2)},0)" d="${g.d}"/>`;gx+=g.w;return t}).join('')+'</g>';
  return s;
}
// the whole chart as one picture: title, author, tempo, the lines
function txChartSvg(){
  const L=txChartLines(),t=lq('#titleIn').value.trim(),a=lq('#authorIn').value.trim(),W=TXS_W+4,PAD=24;let y=PAD,s='';
  const text=(v,yy,size,extra)=>`<text x="${W/2}" y="${yy}" text-anchor="middle" font-family="Georgia,serif" font-size="${size}" fill="#111" ${extra||''}>${pmoEsc(v)}</text>`;
  if(t){s+=text(t,y+22,24);y+=36}if(a){s+=text(a,y+12,14,'font-style="italic"');y+=26}
  s+=`<text x="0" y="${y+14}" font-family="Inter,Helvetica,Arial,sans-serif" font-size="13" font-weight="500" fill="#111">${txTempoText()}</text>`;y+=34;
  L.forEach(l=>{s+=l.svg.replace('<svg ',`<svg x="0" y="${y}" `);y+=l.h+14});
  const H=y+PAD;return {data:`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W+2*PAD}" height="${H}" viewBox="${-PAD} 0 ${W+2*PAD} ${H}">${s}</svg>`,W:W+2*PAD,H};
}
const txTempoText=()=>Math.round(TX.song.bpm)+' BPM';
function openTxSheet(){
  txCommit();txHalt();closePops(null);
  if(!TX.full){
    const el=TX.els.fullEl=mk('div','tx-sheet');el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label','Full sheet');el.tabIndex=-1;
    const bar=mk('div','ln-bar'),inn=mk('div','ln-bar-in'),acts=mk('div','tx-acts');
    acts.append(txBtn('gt-b','copy','Copy image',()=>svgToClipboard(txChartSvg())),txBtn('gt-b','printer','Print',txPrint),
      txBtn('gt-b','download','SVG',()=>saveFile(new File([txChartSvg().data],(lq('#titleIn').value.trim()||TX.song.nm).replace(/[\\/:*?"<>|]+/g,'')+'.svg',{type:'image/svg+xml'}))));
    inn.append(txBtn('ln-done','arrow-left','Back',closeTxSheet),acts);bar.appendChild(inn);
    const pg=mk('div','tx-paper'),t=lq('#titleIn').value.trim(),a=lq('#authorIn').value.trim();
    if(t){const h=mk('h1');h.textContent=t;pg.appendChild(h)}if(a){const h=mk('p','tx-by');h.textContent=a;pg.appendChild(h)}
    pg.appendChild(mk('p','tx-tempo',txTempoText()));
    try{txChartLines(innerWidth<641?440:TXS_W).forEach(l=>pg.appendChild(mk('div','tx-line',l.svg)))}catch(e){pg.appendChild(mk('p','','The sheet could not be drawn.'));console.error(e)}
    el.append(bar,pg);document.body.appendChild(el);TX.full=true;TX.els.app=lq('.app');TX.els.app.inert=true;el.focus({preventScroll:true});
  }
}
function closeTxSheet(){if(!TX.full) return;TX.full=false;TX.els.app.inert=false;TX.els.fullEl.remove();TX.els.full.focus({preventScroll:true})}
function txPrint(){
  document.body.classList.add('tx-print');window.addEventListener('afterprint',()=>document.body.classList.remove('tx-print'),{once:true});window.print();
}
