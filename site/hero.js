// Ritmo website — the hero. One bar of drums whose notes rearrange themselves for each feature.
// Three animation options share it: Dots (notes jump, the grid ripples), Wheel (the bar is a
// circle with a sweeping hand), Bounce (a ball per drum lands on its notes in time).
{
const $=id=>document.getElementById(id);
const STEPS=16,TAU=Math.PI*2,BPM=88;
const VOICES=['hh','sn','kk'],NAMES={hh:'Hi-hat',sn:'Snare',kk:'Kick'};
const REST=matchMedia('(prefers-reduced-motion: reduce)').matches;
const TOUCH=matchMedia('(hover: none)').matches;
const FEATURES=[
  ['grid','Grid',(TOUCH?'Tap':'Click')+' a spot to add or remove a note.'],
  ['sheet','Sheet music','Your groove, written out as you build it.'],
  ['mixer','Mixer','Drag a circle to make that drum louder or softer.'],
  ['speed','Speed trainer','The tempo goes up every time the groove loops.'],
  ['perm','Permutations','The kick moves to a new spot on every loop.'],
  ['midi','MIDI','Export it as MIDI, or as SVG or video.'],
];

/* ── the groove ── 1 = note, 'g' = ghost note */
const row=s=>[...s].map(c=>c==='x'?1:c==='g'?'g':0);
const G={hh:row('x-x-x-x-x-x-x-x-'),sn:row('----x--g-g--x---'),kk:row('x--x------x-----')};
const vol={hh:80,sn:80,kk:80};
let view='grid',opt='dots',permK=0,bpm=BPM;
const stepsOf=v=>v==='kk'&&view==='perm'?[0,4,8,12].map(b=>b+permK):G[v].flatMap((x,i)=>x?[i]:[]);
const isGhost=(v,s)=>G[v][s]==='g'&&v==='sn';

/* ── sound ── */
const SAMPLES=document.currentScript.dataset.samples;
const FILES={hh:'Hi Hat Normal.ogg',sn:'Snare Normal.ogg',g:'Snare Ghost.ogg',kk:'Kick.ogg'};
let ctx=null,out={},buf={},loading=null;
const gainOf=v=>vol[v]?10**((vol[v]-80)*.02):0; // the app's mixer curve: 80 = the sample's own level
function audio(){
  if(!ctx){
    ctx=new (window.AudioContext||window.webkitAudioContext)();
    const c=ctx.createDynamicsCompressor();c.threshold.value=-18;c.ratio.value=4;c.connect(ctx.destination);
    VOICES.forEach(v=>{out[v]=ctx.createGain();out[v].gain.value=gainOf(v);out[v].connect(c)});
    loading=Promise.all(Object.entries(FILES).map(async([k,f])=>{
      const r=await fetch(SAMPLES+encodeURIComponent(f));buf[k]=await ctx.decodeAudioData(await r.arrayBuffer())}));
  }
  ctx.resume();return loading;
}
function hit(v,s,at){
  const b=buf[isGhost(v,s)?'g':v];if(!b) return;
  const n=ctx.createBufferSource();n.buffer=b;n.connect(out[v]);n.start(at);
}

/* ── the clock ── The groove always moves; Play adds the sound. Steps are scheduled a little
   ahead and queued, so what you see lands with what you hear. */
let nextK=0,shownBpm=BPM;
let sound=false,running=!REST,step=0,nextAt=0,loop=0,queue=[],last={at:0,step:0,dur:.17};
const now=()=>sound?ctx.currentTime:performance.now()/1000;
function restart(){step=0;loop=0;queue=[];nextAt=now()+.12;last={at:nextAt,step:0,dur:15/bpm}}
function schedule(){
  if(!running) return;
  while(nextAt<now()+.1){
    if(step===0&&loop){
      if(view==='speed') bpm=bpm>=140?BPM:bpm+4;
      if(view==='perm') nextK=(nextK+1)%4;
    }
    const ev={at:nextAt,step,dur:15/bpm,bpm,k:nextK};
    if(sound) VOICES.forEach(v=>{
      const on=v==='kk'&&view==='perm'?step%4===nextK:G[v][step];if(on) hit(v,step,nextAt)});
    queue.push(ev);nextAt+=ev.dur;
    if(++step===STEPS){step=0;loop++}
  }
}
setInterval(schedule,25);
const playBtn=$('play');
async function toggle(){
  if(sound){sound=false;running=false;queue=[];last={at:0,step:0,dur:.17}}
  else{
    try{await audio()}catch(e){playBtn.lastElementChild.textContent='No sound';return}
    sound=true;running=true;restart();
  }
  playBtn.setAttribute('aria-pressed',sound);playBtn.lastElementChild.textContent=sound?'Pause':'Play';
}
playBtn.addEventListener('click',toggle);
addEventListener('keydown',e=>{if(e.code==='Space'&&!e.target.closest('button,a,[role=slider]')){e.preventDefault();toggle()}});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){if(sound) toggle();running=false}
  else if(!REST&&!sound){running=true;restart()}
});

/* ── where everything goes ── */
const stage=$('stage'),cv=$('cv'),g=cv.getContext('2d');
let W=0,H=0,C={};
const SIZE={hh:.34,sn:.56,kk:.74}; // note size, as part of a cell
function cells(top,h){ // the grid's geometry: one row of 16, or 2 × 8 on a phone
  const fold=W<560&&view!=='speed',cols=fold?8:16,lines=fold?2:1,lab=view==='speed'?0:fold?28:72,beat=fold?8:12;
  const w=Math.min(W,1000),x0=(W-w)/2+lab,gapY=fold?18:0;
  const cw=(w-lab-(cols/4-1)*beat)/cols,ch=Math.min(cw*1.3,(h-gapY*(lines-1))/3/lines);
  const y0=top+(h-(ch*3*lines+gapY*(lines-1)))/2;
  return {fold,cw,ch,x0,y0,at(v,s){const c=s%cols,l=fold?s/cols|0:0;
    return {x:x0+c*cw+(c/4|0)*beat+cw/2,y:y0+l*(ch*3+gapY)+VOICES.indexOf(v)*ch+ch/2}}};
}
function ring(){
  const R=Math.min(W/2,H/2)-2,big=view==='speed',r={hh:R*.9,sn:R*(big?.74:.66),kk:R*(big?.57:.42)};
  return {R,u:R*(big?.165:.21),r,at(v,s){const a=s/STEPS*TAU-Math.PI/2;return {x:W/2+Math.cos(a)*r[v],y:H/2+Math.sin(a)*r[v]}}};
}
const PITCH={hh:42,sn:38,kk:36};
function roll(){
  const w=Math.min(W,1000),key=W<560?34:56,x0=(W-w)/2+key,lh=Math.min(H/7.4,44),y0=(H-lh*7)/2;
  return {x0,key,lh,y0,sw:(w-key)/STEPS,y:p=>y0+(42-p)*lh+lh/2,w};
}
const isRing=()=>opt==='wheel'&&(view==='grid'||view==='perm'||view==='speed');
const numberBox=()=>isRing()?{x:W/2,y:H/2,s:Math.min(W,H)*.2}:{x:W/2,y:H*.33,s:Math.min(H*.52,W*.36)};
let staff=null; // {x:[per step],y:{voice}} measured from the engraved music
// the target for one note: center, width, height, alpha
function place(v,s){
  const gh=isGhost(v,s)?.5:1;
  if(view==='sheet'&&staff) return {x:staff.x[s]??W/2,y:staff.y[v],w:staff.u*1.3*gh,h:staff.u*gh,a:1};
  if(view==='mixer'){const d=mixD(v);return {x:mixX(v),y:H*.46,w:d,h:d,a:1}}
  if(view==='midi'){const R=roll();return {x:R.x0+(s+.5)*R.sw,y:R.y(PITCH[v]),w:R.sw*.86,h:R.lh*.66,a:gh<1?.45:1,r:4}}
  if(isRing()){const R=ring(),p=R.at(v,s),d=R.u*SIZE[v]*(v==='kk'?.95:1.1)*gh;return {x:p.x,y:p.y,w:d,h:d,a:1}}
  const c=C.grid,p=c.at(v,s),d=Math.min(c.cw,c.ch)*SIZE[v]*gh;return {x:p.x,y:p.y,w:d,h:d,a:1};
}
const mixX=v=>W/2+(VOICES.indexOf(v)-1)*Math.min(W/3,300);
const mixMax=()=>Math.min(W/3-8,H*.78,260);
const mixD=v=>mixMax()*(.16+.84*vol[v]/100);

/* ── the notes ── springs toward their place, each starting a hair after the one before */
const notes=[]; // {v,s,x,y,w,h,a,r,vx…,wait,hit,dead}
const P=['x','y','w','h','a','r'];
function arrange(byOrder){ // byOrder: the view changed, so notes keep their order; else they keep their step
  VOICES.forEach(v=>{
    const want=stepsOf(v),have=notes.filter(n=>n.v===v&&!n.dead).sort((a,b)=>a.s-b.s);
    const used=new Set();
    want.forEach((s,i)=>{
      let n=byOrder?have[i]:have.find(n=>n.s===s);
      if(!n){const t=place(v,s);n={v,s,x:t.x,y:t.y,w:0,h:0,a:1,r:400,hit:0,wait:0,V:{}};notes.push(n)}
      used.add(n);n.s=s;if(byOrder) n.wait=REST?0:s*9+VOICES.indexOf(v)*30;
    });
    have.forEach(n=>{if(!used.has(n)) n.dead=true});
  });
}
function spring(n,t,dt){
  if(n.wait>0){n.wait-=dt*1000;return}
  for(const p of P){
    const to=p==='r'?(t.r??400):t[p];
    if(REST||p==='r'){n[p]=p==='r'?n.r+(to-n.r)*Math.min(1,dt*12):to;continue}
    const k=p==='a'?300:150,c=p==='a'?34:p==='x'||p==='y'?17:15;
    let vel=n.V[p]||0;
    for(let i=0;i<2;i++){vel+=((to-n[p])*k-vel*c)*dt/2;n[p]+=vel*dt/2}
    n.V[p]=vel;
  }
}

/* ── drawing ── */
let ink,acc,slotC,mut,inkLive;
function colors(){
  const probe=(v)=>{stage.style.color='var('+v+')';const c=getComputedStyle(stage).color;stage.style.color='';return c};
  ink=probe('--ink');acc=probe('--acc');slotC=probe('--slot');mut=probe('--mut');
}
function box(x,y,w,h,r){g.beginPath();g.roundRect(x-w/2,y-h/2,w,h,Math.min(r,w/2,h/2));g.fill()}
const waves=[]; // Dots: each hit pushes a ripple through the grid
let slotsA={},numKick=0,trail=0;
const ease=(k,to,sp,dt)=>slotsA[k]=REST?to:(slotsA[k]??0)+(to-(slotsA[k]??0))*Math.min(1,dt*sp);
const text=(s,x,y,px,c,w=500,al='center')=>{g.font=w+' '+px+'px Inter,-apple-system,system-ui,sans-serif';g.fillStyle=c;g.textAlign=al;g.textBaseline='middle';g.fillText(s,x,y)};

function draw(t,dt){
  g.setTransform(C.dpr,0,0,C.dpr,0,0);g.clearRect(0,0,W,H);
  const pos=running?Math.max(0,last.step+Math.min(1,(t-last.at)/last.dur)):0;
  const fg=view==='sheet'?'#1a1a1a':ink;
  const showGrid=ease('grid',(view==='grid'||view==='perm'||view==='speed')&&!isRing()?1:0,9,dt);
  const showRing=ease('ring',isRing()?1:0,9,dt);
  if(showGrid>.01) drawSlots(C.grid,showGrid,t);
  if(showRing>.01) drawRing(showRing,pos);
  const m=ease('midi',view==='midi'?1:0,9,dt);if(m>.01) drawRoll(m,pos);
  const mx=ease('mixer',view==='mixer'?1:0,9,dt);
  if(mx>.01){g.globalAlpha=mx;VOICES.forEach(v=>{
    g.fillStyle=slotC;const d=mixMax()*(.6+.4*mx);if(!stepsOf(v).length) box(mixX(v),H*.46,mixD(v),mixD(v),999);
    text(NAMES[v],mixX(v),Math.min(H-10,H*.46+mixMax()/2+18),14,mut)});g.globalAlpha=1}
  // the speed trainer's number: hops on every loop
  numKick*=Math.exp(-dt*7);
  const sp=ease('speed',view==='speed'?1:0,10,dt);
  if(sp>.01){const b=numberBox(),q=opt==='bounce'?numKick*.16:-numKick*.14;
    g.save();g.globalAlpha=sp;g.translate(b.x,b.y+b.s*.36);g.scale(1+q*.6,1-q);g.translate(0,-b.s*.36);
    text(String(shownBpm),0,0,b.s,numKick>.35?acc:ink,600);g.restore()}
  // notes
  for(let i=notes.length;i--;){
    const n=notes[i],to=n.dead?{x:n.x,y:n.y,w:0,h:0,a:0}:place(n.v,n.s);
    if(view==='sheet'&&$('sheet').classList.contains('on')) to.a=0;
    spring(n,to,dt);n.hit*=Math.exp(-dt*(view==='mixer'?9:7));
    if(n.dead&&n.w<1){notes.splice(i,1);continue}
    if(n.a<.01||n.w<.3) continue;
    let k=n.hit,sx=1,dy=0;
    if(view==='mixer'){sx=1+k*.09}
    else if(view==='midi') sx=1+k*.12;
    else if(opt==='dots'){sx=1+k*.4;dy=-k*n.h*.55}
    else if(opt==='wheel') sx=1+k*.7;
    else sx=1-k*.12;
    let y=n.y+dy;
    if(opt==='bounce'&&view==='mixer') y+=mixMax()*.06-arc(n.v,pos).h*mixMax()*.16;
    g.globalAlpha=Math.max(0,Math.min(1,n.a));g.fillStyle=fg;box(n.x,y,Math.max(0,n.w*sx),Math.max(0,n.h*sx),n.r);
    if(k>.02){g.globalAlpha*=Math.min(1,k*3);g.fillStyle=acc;box(n.x,y,Math.max(0,n.w*sx),Math.max(0,n.h*sx),n.r)}
    g.globalAlpha=1;
  }
  const b=ease('ball',opt==='bounce'&&view!=='mixer'?1:0,7,dt);
  if(b>.02&&opt==='bounce'&&view!=='mixer') drawBalls(b,pos);
}
function drawSlots(c,al,t){
  g.globalAlpha=al;
  const w=c.cw-4,h=c.ch-4;
  while(waves.length&&t-waves[0].t>1.1) waves.shift();
  for(const v of VOICES) for(let s=0;s<STEPS;s++){
    let {x,y}=c.at(v,s),k=1;
    for(const q of waves){ // a soft ring travelling out from the hit
      const dx=x-q.x,dy=y-q.y,d=Math.hypot(dx,dy)||1,age=t-q.t,e=Math.exp(-(((d-age*c.cw*13)/(c.cw*1.1))**2))*Math.exp(-age*3.4)*q.f;
      x+=dx/d*e*c.cw*.2;y+=dy/d*e*c.cw*.2;k-=e*.16;
    }
    g.fillStyle=slotC;box(x,y,w*k,h*k,6);
    if(hover===v+s&&view==='grid'){g.save();g.globalAlpha=al*.14;g.fillStyle=ink;box(x,y,w*k,h*k,6);g.restore()}
  }
  if(view!=='speed') for(let l=0;l<(c.fold?2:1);l++) VOICES.forEach(v=>{const p=c.at(v,l*8);
    text(c.fold?{hh:'HH',sn:'SN',kk:'KK'}[v]:NAMES[v],c.x0-(c.fold?28:72),p.y,c.fold?12:14,mut,500,'left')});
  g.globalAlpha=1;
}
function drawRing(al,pos){
  const R=ring(),a=pos/STEPS*TAU-Math.PI/2;
  g.globalAlpha=al;
  // the hand's fading trail, then the hand
  if(running&&g.createConicGradient){
    const hole=view==='speed'?R.r.kk-R.u*.55:R.r.kk-R.u*.7,gr=g.createConicGradient(a,W/2,H/2);
    gr.addColorStop(0,'transparent');gr.addColorStop(.72,'transparent');gr.addColorStop(1,acc);
    g.save();g.globalAlpha=al*.2;g.fillStyle=gr;g.beginPath();g.arc(W/2,H/2,R.R,0,TAU);g.arc(W/2,H/2,Math.max(0,hole),0,TAU,true);g.fill();g.restore();
  }
  for(const v of VOICES) for(let s=0;s<STEPS;s++){
    const p=R.at(v,s);let d=Math.abs(((s-pos)%STEPS+STEPS*1.5)%STEPS-STEPS/2);
    const near=running?Math.exp(-d*d*1.4):0,beat=s%4===0,h=hover===v+s&&view==='grid';
    g.fillStyle=slotC;box(p.x,p.y,R.u*(v==='kk'?.72:.92)*(1+near*.12),R.u*(v==='kk'?.72:.92)*(1+near*.12),999);
    if(h){g.save();g.globalAlpha=al*.14;g.fillStyle=ink;box(p.x,p.y,R.u*.92,R.u*.92,999);g.restore()}
    if(beat&&v==='kk'&&view!=='speed'){const aa=s/STEPS*TAU-Math.PI/2,rr=R.r.kk-R.u*.75;
      if(rr>24) text(String(s/4+1),W/2+Math.cos(aa)*rr,H/2+Math.sin(aa)*rr,13,mut)}
  }
  if(running){ // the hand, over the spots
    const hole=view==='speed'?R.r.kk-R.u*.55:R.r.kk-R.u*.7;
    g.strokeStyle=acc;g.lineWidth=2;g.lineCap='round';g.beginPath();
    g.moveTo(W/2+Math.cos(a)*Math.max(0,hole),H/2+Math.sin(a)*Math.max(0,hole));g.lineTo(W/2+Math.cos(a)*R.R,H/2+Math.sin(a)*R.R);g.stroke();
  }
  g.globalAlpha=1;
}
function drawRoll(al,pos){
  const R=roll(),L=R.x0-R.key;g.globalAlpha=al;
  for(let p=36;p<=42;p++){const black=[37,39,42].includes(p),y=R.y(p);
    g.fillStyle=slotC;g.globalAlpha=al*(black?1:.5);g.fillRect(R.x0,y-R.lh/2+.5,R.w-R.key,R.lh-1);
    g.globalAlpha=al;g.fillStyle=black?ink:slotC;g.beginPath();g.roundRect(L,y-R.lh/2+.5,R.key-4,R.lh-1,3);g.fill();
    if(p===36) text('C1',L+R.key-10,y,12,mut,500,'right')}
  g.fillStyle=mut;for(let b=1;b<4;b++){g.globalAlpha=al*.25;g.fillRect(R.x0+b*4*R.sw-.5,R.y0,1,R.lh*7)}
  if(running){g.globalAlpha=al;g.fillStyle=acc;g.fillRect(R.x0+Math.min(16,pos)*R.sw-1,R.y0-4,2,R.lh*7+8)}
  g.globalAlpha=1;
}

/* ── Bounce ── a ball leaves one note and lands on the next, right on time */
function hops(list,pos){
  if(!list.length) return null;
  let a=list[list.length-1]-STEPS,b=list[0];
  for(let i=0;i<list.length;i++){if(list[i]<=pos){a=list[i];b=list[i+1]??list[0]+STEPS}}
  const f=(pos-a)/(b-a);return {a:(a+STEPS)%STEPS,b:b%STEPS,f,h:4*f*(1-f)*Math.min(1,.35+(b-a)/8)};
}
const arc=(v,pos)=>hops(stepsOf(v),pos)||{h:0,f:0};
function ball(x,y,d,f){ // squashes as it lands, stretches as it flies
  const land=Math.max(0,1-Math.min(f,1-f)*7),q=running?land*.3:0,st=running&&!land?.08:0;
  g.fillStyle=acc;g.beginPath();g.ellipse(x,y-d/2*(1-q),d/2*(1+q*.8-st),d/2*(1-q+st),0,0,TAU);g.fill();
}
const lerp=(a,b,f)=>a+(b-a)*f;
function drawBalls(al,pos){
  g.globalAlpha=al;
  if(view==='speed'){ // one ball, keeping time on the number
    const b=numberBox(),h=hops([0,4,8,12],pos),d=Math.max(14,b.s*.17);
    ball(b.x,b.y-b.s*.37-h.h*Math.max(0,b.y-b.s*.37-d-2)/.85,d,h.f);
  }else if(view==='sheet'){
    if(staff){const all=[...new Set(VOICES.flatMap(stepsOf))].sort((a,b)=>a-b),h=hops(all,pos);
      if(h) ball(lerp(staff.x[h.a],staff.x[h.b],h.f),staff.top-h.h*Math.min(90,staff.top*.9),staff.u*1.9,h.f)}
  }else VOICES.forEach(v=>{
    const h=hops(stepsOf(v),pos);if(!h) return;
    const A=place(v,h.a),B=place(v,h.b),u=view==='midi'?roll().lh:Math.min(C.grid.cw,C.grid.ch),d=u*{hh:.3,sn:.42,kk:.54}[v];
    ball(lerp(A.x,B.x,h.f),lerp(A.y-A.h/2,B.y-B.h/2,h.f)-h.h*u*1.9,d,h.f);
  });
  g.globalAlpha=1;
}

/* ── the sheet music ── Ritmo's own notation, measured so the dots know where to fly */
let sheetT=0;
function engrave(){
  const el=$('sheet'),w=Math.min(W,860),rw=Math.round(Math.max(330,w/1.75));
  const p={hh:G.hh.map(x=>x?'x':0),sn:G.sn.map(x=>x==='g'?'g':x?'o':0),kk:G.kk.map(x=>x?'o':0)};
  const url='?TimeSig=4/4&Div=16&measures=1&tempo=88&swing=0&H='+encVoice(p.hh,H_MAP)+'&S='+encVoice(p.sn,S_MAP)+'&K='+encVoice(p.kk,K_MAP);
  const paper=document.createElement('div');paper.style.width=w+'px';
  paper.innerHTML=musicGlyphs(GU.renderABCtoSVG(GU.createABCFromGrooveData(GU.getGrooveDataFromUrlString(url),rw)).svg);
  const dark=getComputedStyle(document.body).backgroundColor!=='rgb(255, 255, 255)';
  if(dark){paper.style.padding=w<560?'4px 10px 14px':'8px 32px 28px';}
  el.replaceChildren(paper);
  const o=stage.getBoundingClientRect(),svg=paper.querySelector('svg'),line=[...svg.querySelectorAll('path.stroke')].find(q=>/h[\d.]+m-[\d.]+ -6h/.test(q.getAttribute('d').replace(/\n/g,'')));
  const L=line.getBoundingClientRect(),u=L.height/4,x=[];let i=0;
  const on=s=>VOICES.some(v=>G[v][s]);
  for(let s=0;s<STEPS;s++) if(on(s)){const r=svg.querySelector('[id$="_'+i+++'"].abcr');if(r){const b=r.getBoundingClientRect();x[s]=b.left+b.width/2-o.left}}
  const bot=L.bottom-o.top;
  staff={u,x,y:{hh:bot-4.5*u,sn:bot-2.5*u,kk:bot-.5*u},top:bot-8.4*u};
}
function openSheet(){
  clearTimeout(sheetT);$('sheet').classList.remove('on');
  if(view!=='sheet') return;
  engrave();sheetT=setTimeout(()=>$('sheet').classList.add('on'),REST?0:760);
}

/* ── hands on ── */
let hover='';
const hits=$('hits'),btn={};let focusAt=['hh',0];
VOICES.forEach(v=>{for(let s=0;s<STEPS;s++){
  const b=btn[v+s]=document.createElement('button');b.type='button';b.tabIndex=-1;
  b.setAttribute('aria-label',NAMES[v]+', beat '+((s/4|0)+1)+(s%4?', '+['','e','and','a'][s%4]:''));
  b.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse') hover=v+s});b.addEventListener('pointerleave',()=>hover='');
  b.addEventListener('focus',()=>{btn[focusAt[0]+focusAt[1]].tabIndex=-1;focusAt=[v,s];b.tabIndex=0});
  b.addEventListener('click',()=>{
    G[v][s]=G[v][s]?0:1;b.setAttribute('aria-pressed',!!G[v][s]);arrange(false);
    const n=notes.find(n=>n.v===v&&n.s===s&&!n.dead);if(n){n.hit=1;ripple(n,v)}
    if(G[v][s]) audio().then(()=>{if(!sound) hit(v,s,0)}).catch(()=>{});
  });
  b.setAttribute('aria-pressed',!!G[v][s]);hits.append(b);
}});
btn.hh0.tabIndex=0;
hits.addEventListener('keydown',e=>{
  const d={ArrowLeft:[0,-1],ArrowRight:[0,1],ArrowUp:[-1,0],ArrowDown:[1,0]}[e.key];if(!d) return;
  e.preventDefault();const v=VOICES[Math.max(0,Math.min(2,VOICES.indexOf(focusAt[0])+d[0]))];btn[v+(focusAt[1]+d[1]+STEPS)%STEPS].focus();
});
const faders={};
VOICES.forEach(v=>{
  const f=faders[v]=document.createElement('div');f.tabIndex=0;f.setAttribute('role','slider');f.setAttribute('aria-label',NAMES[v]+' volume');f.setAttribute('aria-valuemin',0);f.setAttribute('aria-valuemax',100);
  const set=x=>{vol[v]=Math.round(Math.max(0,Math.min(100,x)));f.setAttribute('aria-valuenow',vol[v]);if(ctx) out[v].gain.setTargetAtTime(gainOf(v),ctx.currentTime,.01)};set(80);
  let from=null;
  f.addEventListener('pointerdown',e=>{f.setPointerCapture(e.pointerId);from=[e.clientY,vol[v]]});
  f.addEventListener('pointermove',e=>{if(from) set(from[1]+(from[0]-e.clientY)/mixMax()*110)});
  ['pointerup','pointercancel'].forEach(k=>f.addEventListener(k,()=>from=null));
  f.addEventListener('keydown',e=>{const d={ArrowUp:5,ArrowRight:5,ArrowDown:-5,ArrowLeft:-5}[e.key];if(d){e.preventDefault();set(vol[v]+d)}});
  $('faders').append(f);
});
function ripple(p,v){if(opt==='dots'&&!REST) waves.push({x:p.x,y:p.y,t:now(),f:{hh:.35,sn:.8,kk:1.2}[v]})}

function layout(){
  const r=stage.getBoundingClientRect();W=r.width;H=r.height;C.dpr=Math.min(3,devicePixelRatio||1);
  cv.width=W*C.dpr;cv.height=H*C.dpr;
  C.grid=view==='speed'?cells(H*.66,H*.34):cells(0,H);
  hits.hidden=view!=='grid';$('faders').hidden=view!=='mixer';
  const R=ring();
  VOICES.forEach(v=>{
    for(let s=0;s<STEPS;s++){
      const p=isRing()?R.at(v,s):C.grid.at(v,s),w=isRing()?R.u*(v==='kk'?.72:.92):C.grid.cw,h=isRing()?w:C.grid.ch;
      Object.assign(btn[v+s].style,{left:p.x-w/2+'px',top:p.y-h/2+'px',width:w+'px',height:h+'px',borderRadius:isRing()?'50%':''});
    }
    const d=mixMax();Object.assign(faders[v].style,{left:mixX(v)-d/2+'px',top:H*.46-d/2+'px',width:d+'px',height:d+'px'});
  });
  movePill();
}

/* ── chips and options ── */
const chips=$('chips'),chip={};
FEATURES.forEach(([id,name])=>{const b=chip[id]=document.createElement('button');b.type='button';b.textContent=name;b.addEventListener('click',()=>show(id));chips.append(b)});
function movePill(){const b=chip[view],p=$('pill');p.style.width=b.offsetWidth+'px';p.style.transform='translate('+b.offsetLeft+'px,'+b.offsetTop+'px)'}
function show(id){
  view=id;document.body.dataset.view=id;hover='';waves.length=0;
  Object.entries(chip).forEach(([k,b])=>b.setAttribute('aria-pressed',k===id));
  const line=$('line');line.textContent=FEATURES.find(f=>f[0]===id)[2];line.classList.remove('in');void line.offsetWidth;line.classList.add('in');
  permK=nextK=0;bpm=shownBpm=BPM;
  colors();layout();openSheet();arrange(true);if(running&&W) restart();
}
function pick(o){
  opt=o;document.querySelectorAll('[data-opt]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.opt===o));
  waves.length=0;layout();notes.forEach(n=>n.wait=REST?0:n.s*12);
}
document.querySelectorAll('[data-opt]').forEach(b=>b.addEventListener('click',()=>{location.hash=b.dataset.opt}));
const fromHash=()=>{const h=location.hash.slice(1);pick(['dots','wheel','bounce'].includes(h)?h:'dots')};
addEventListener('hashchange',fromHash);

/* ── go ── */
function onStep(ev){
  last=ev;
  if(ev.step===0){
    if(view==='speed'&&ev.bpm!==shownBpm){shownBpm=ev.bpm;numKick=1}
    if(view==='perm'&&ev.k!==permK){permK=ev.k;arrange(true);notes.forEach(n=>n.wait=0)}
  }
  if(view==='speed'&&opt==='bounce'&&ev.step%4===0) numKick=1;
  if(view==='sheet'){const on=s=>VOICES.some(v=>G[v][s]);if(on(ev.step)){let i=-1;for(let s=0;s<=ev.step;s++) if(on(s)) i++;GU.highlightNoteInABCSVGByIndex(i)}}
  notes.forEach(n=>{if(!n.dead&&(view==='mixer'?stepsOf(n.v).includes(ev.step):n.s===ev.step)){
    n.hit=isGhost(n.v,ev.step)?.5:1;if(n.s===ev.step&&view!=='mixer') ripple(n,n.v)}});
}
let was=0;
function frame(ms){
  const dt=Math.min(.033,(ms-was)/1000||.016);was=ms;
  const t=now();while(queue.length&&queue[0].at<=t) onStep(queue.shift());
  draw(t,dt);requestAnimationFrame(frame);
}
layout();show('grid');fromHash();
new ResizeObserver(()=>{layout();if(view==='sheet') openSheet()}).observe(stage);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{colors();if(view==='sheet') openSheet()});
new MutationObserver(()=>{colors();if(view==='sheet') openSheet()}).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
document.fonts&&document.fonts.ready.then(movePill);
requestAnimationFrame(frame);
}
