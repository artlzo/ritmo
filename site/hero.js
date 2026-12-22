// Ritmo website — the hero. A drum staff runs the full width of the window with the groove
// moving through it, and its five lines become whatever feature is picked: the rows of the
// grid, the mixer's faders, MIDI lanes. The lines are strings: drum hits and the pointer
// make them tremble.
{
const $=id=>document.getElementById(id);
const STEPS=16,TAU=Math.PI*2,BPM=88;
const VOICES=['hh','sn','kk'],NAMES={hh:'Hi-hat',sn:'Snare',kk:'Kick'};
const REST=matchMedia('(prefers-reduced-motion: reduce)').matches;
const TOUCH=matchMedia('(hover: none)').matches;
const FEATURES=[
  ['sheet','Sheet music','Your groove, written out as you build it.'],
  ['grid','Grid',(TOUCH?'Tap':'Click')+' a spot to add or remove a note.'],
  ['mixer','Mixer','Drag a line to make that drum louder or softer.'],
  ['speed','Speed trainer','The tempo goes up every time the groove loops.'],
  ['perm','Permutations','The kick moves to a new spot on every loop.'],
  ['midi','MIDI','Export it as MIDI, or as SVG or video.'],
];

/* ── the groove ── 1 = note, 'g' = ghost note */
const row=s=>[...s].map(c=>c==='x'?1:c==='g'?'g':0);
const G={hh:row('x-x-x-x-x-x-x-x-'),sn:row('----x--g-g--x---'),kk:row('x--x------x-----')};
const vol={hh:80,sn:80,kk:80};
let view='sheet',permK=0,bpm=BPM;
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
let nextK=0,shownBpm=BPM,T=0,lag=0; // T: where the music is, in steps since the start
let sound=false,running=!REST,step=0,nextAt=0,loop=0,queue=[],last={at:0,step:0,dur:.17,abs:0},base=0;
const now=()=>sound?ctx.currentTime:performance.now()/1000;
// starts the bar on screen from its beat 1; the view glides there instead of jumping
function restart(){
  base=Math.floor(T/STEPS);step=0;loop=0;queue=[];nextAt=now()+.12;last={at:nextAt,step:0,dur:15/bpm,abs:base*STEPS};
  lag+=T-base*STEPS;T=base*STEPS;
}
function schedule(){
  if(!running) return;
  while(nextAt<now()+.1){
    if(step===0&&loop){
      if(view==='speed') bpm=bpm>=140?BPM:bpm+4;
      if(view==='perm') nextK=(nextK+1)%4;
    }
    const ev={at:nextAt,step,abs:(base+loop)*STEPS+step,dur:15/bpm,bpm,k:nextK};
    if(sound) VOICES.forEach(v=>{
      const on=v==='kk'&&view==='perm'?step%4===nextK:G[v][step];if(on) hit(v,step,nextAt)});
    queue.push(ev);nextAt+=ev.dur;
    if(++step===STEPS){step=0;loop++}
  }
}
setInterval(schedule,25);
const playBtn=$('play');
async function toggle(){
  if(sound){sound=false;running=false;queue=[]}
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

/* ── where the lines and notes sit in each form ── */
const stage=$('stage'),cv=$('cv'),g=cv.getContext('2d'),col=$('say');
let W=0,H=0,dpr=1,L=0,CW=0,ink,mut,paper;
const AB={hh:'HH',sn:'SN',kk:'KK'},idx=v=>VOICES.indexOf(v),small=()=>W<700;
function colors(){
  const get=v=>{stage.style.color='var('+v+')';const c=getComputedStyle(stage).color;stage.style.color='';return c};
  ink=get('--ink');mut=get('--mut');paper=get('--bg');
}
const scrolls=v=>!REST&&(v==='sheet'||v==='speed'||v==='midi'),staffy=v=>v==='sheet'||v==='speed';
const unit=()=>Math.min(H/13,small()?12:18)*(view==='speed'?.82:1); // one staff space
const mid=()=>view==='speed'?H*.73:H*(staffy(view)?.56:.5);
const rowGap=()=>Math.min(H*.32,118),lane=()=>Math.min(H*.2,70);
const lineY=i=>staffy(view)?mid()+(i-2)*unit():view==='midi'?mid()+(i-2)*lane():mid()+[-1,-1,0,1,1][i]*rowGap();
const voiceY=v=>staffy(view)?mid()+{hh:-2.5,sn:-.5,kk:1.5}[v]*unit():view==='midi'?mid()+{hh:-1.5,sn:.5,kk:1.5}[v]*lane():mid()+(idx(v)-1)*rowGap();
const LINES={hh:[0,1],sn:[2],kk:[3,4]}; // which strings a drum shakes
// the camera: still on one bar, or following the music
const still=()=>{const lab=small()?34:88,cw=(CW-lab)/STEPS;return {cw,x:L+lab+cw/2}};
const moving=()=>({cw:small()?38:58,x:L+(small()?CW*.34:CW*.4)});
let m=scrolls(view)?1:0,bar=0; // m: 0 still, 1 following; bar: the bar held when still
const cam=()=>{const a=still(),b=moving(),t=T+lag;return {cw:a.cw+(b.cw-a.cw)*m,x:a.x+(b.x-a.x)*m,o:bar*STEPS+(t-bar*STEPS)*m}};
const X=(n,c)=>c.x+(n-c.o)*c.cw;

/* ── the notes ── glide to their next form without overshooting */
const notes=[],P=['s','y','w','h','r','tilt','cross','a'];
function form(v,s){
  const gh=isGhost(v,s),u=unit(),n={s,y:voiceY(v),r:3,tilt:0,cross:0,a:1};
  if(staffy(view)) return v==='hh'?{...n,w:u*1.05,h:u*1.05,cross:1}:{...n,w:u*1.42,h:u*.98,r:99,tilt:-.35};
  if(view==='midi') return {...n,w:moving().cw*.9,h:lane()*(gh?.24:.46)};
  if(view==='mixer') return {...n,w:0,h:0,a:0};
  const d=Math.min(still().cw*.74,small()?30:36)*(gh?.45:1);return {...n,w:d,h:Math.max(d,small()?(gh?12:30):0)};
}
function arrange(byOrder){ // byOrder: the form changed, so notes keep their order; else they keep their step
  VOICES.forEach(v=>{
    const want=stepsOf(v),have=notes.filter(n=>n.v===v&&!n.dead).sort((a,b)=>a.at-b.at),used=new Set();
    want.forEach((s,i)=>{
      let n=byOrder?have[i]:have.find(n=>n.at===s);
      if(!n){n={v,...form(v,s),w:0,h:0,hit:0,wait:0,V:{}};notes.push(n)}
      n.at=s;used.add(n);if(byOrder) n.wait=REST?0:s*12+idx(v)*24;
    });
    have.forEach(n=>{if(!used.has(n)) n.dead=true});
  });
}
const damp=(o,V,p,to,dt,w=10)=>{ // critically damped
  if(REST){o[p]=to;return}
  let q=V[p]||0;q+=((to-o[p])*w*w-q*2*w)*dt;o[p]+=q*dt;V[p]=q;
};

/* ── the strings ── */
const ys=[0,0,0,0,0],yV={};let shakes=[];
function shake(i,x,a){if(!REST){shakes.push({i,x,a,t:performance.now()/1000});if(shakes.length>40) shakes.shift()}}
function bend(i,x,t){
  let y=0;
  for(const q of shakes) if(q.i===i){const age=t-q.t,d=Math.sqrt((x-q.x)**2+900)-30,far=50+560*age;
    if(d<far*2.2) y+=q.a*Math.exp(-age*3)*Math.sin(age*34-d/24)*Math.exp(-((d/far)**2))}
  return y;
}
const near=y=>{let b=0;ys.forEach((q,i)=>{if(Math.abs(q-y)<Math.abs(ys[b]-y)) b=i});return b};

/* ── drawing ── */
const amt={};
const ease=(k,to,dt,sp=7)=>amt[k]=REST?to:(amt[k]??to)+(to-(amt[k]??to))*(1-Math.exp(-dt*sp));
const say=(s,x,y,px,c,al='left',w=400)=>{g.font=w+' '+px+'px Inter,-apple-system,system-ui,sans-serif';g.fillStyle=c;g.textAlign=al;g.textBaseline='middle';g.fillText(s,x,y)};
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
let liveBpm=BPM;
function draw(dt){
  const t=performance.now()/1000;
  g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,W,H);
  shakes=shakes.filter(q=>t-q.t<1.6);
  lag*=REST?0:Math.exp(-dt*5);
  const to=scrolls(view)?1:0;
  m=REST?to:m+(to-m)*(1-Math.exp(-dt*6));if(Math.abs(to-m)<.0006) m=to;
  if(m===1) bar=Math.floor((T+lag)/STEPS);
  liveBpm=REST?shownBpm:liveBpm+(shownBpm-liveBpm)*(1-Math.exp(-dt*5));
  const c=cam(),head=T+lag,st=ease('staff',staffy(view)?1:0,dt),gr=ease('grid',view==='grid'||view==='perm'?1:0,dt),mx=ease('mix',view==='mixer'?1:0,dt),md=ease('midi',view==='midi'?1:0,dt),sp=ease('speed',view==='speed'?1:0,dt);
  // the five lines
  for(let i=0;i<5;i++){
    damp(ys,yV,i,lineY(i),dt,9);
    const path=(a,b)=>{g.beginPath();const live=shakes.some(q=>q.i===i);g.moveTo(a,ys[i]+(live?bend(i,a,t):0));if(live) for(let x=a+6;x<b;x+=6) g.lineTo(x,ys[i]+bend(i,x,t));g.lineTo(b,ys[i]+(live?bend(i,b,t):0));g.stroke()};
    const dup=(i===1||i===3)&&Math.abs(ys[i]-ys[i===1?0:4])<.6;if(dup) continue; // two lines that have met are drawn once
    g.lineWidth=1.2;g.strokeStyle=ink;g.globalAlpha=st*.62+(1-st)*(.3-.08*mx);path(0,W);
    if(mx>.01){const v=VOICES[[0,0,1,2,2][i]],F=fader(v),x=F.x+F.w*vol[v]/100;
      g.globalAlpha=mx;g.lineWidth=2.4;path(0,x);g.fillStyle=ink;g.beginPath();g.arc(x,ys[i]+bend(i,x,t),6,0,TAU);g.fill()}
  }
  // bar lines
  const from=Math.floor(c.o-c.x/c.cw)-1,till=Math.ceil(c.o+(W-c.x)/c.cw)+1,u=unit();
  if(st>.01) for(let b=Math.ceil(from/STEPS);b*STEPS<=till;b++){const x=X(b*STEPS-.62,c);g.globalAlpha=st*.62*(b===bar||b===bar+1?1:m);g.fillStyle=ink;g.fillRect(x-.6,ys[0],1.2,ys[4]-ys[0])}
  // the grid's empty spots
  if(gr>.01) VOICES.forEach(v=>{for(let s=0;s<STEPS;s++){const x=X(bar*STEPS+s,c),y=voiceY(v),hv=hover===v+s&&view==='grid',d=((head%STEPS)+STEPS)%STEPS-s,sw=running?Math.exp(-d*d*.5):0,h=(s%4?7:15)+sw*8+(hv?14:0);
    g.globalAlpha=gr*(hv?1:.32+sw*.4);g.fillStyle=ink;g.fillRect(x-(hv?1:.6),y-h/2,hv?2:1.2,h)}
    });
  const lb=Math.max(gr,mx);
  if(lb>.01) VOICES.forEach(v=>{g.globalAlpha=lb;say(small()&&view!=='mixer'?AB[v]:NAMES[v],L,voiceY(v)-18,13,mut);if(mx>.01&&view==='mixer') say(String(vol[v]),L+CW,voiceY(v)-18,13,mut,'right')});
  if(md>.01){g.globalAlpha=md;const x=X(head,c);g.fillStyle=ink;g.fillRect(x-.75,ys[0]-14,1.5,ys[4]-ys[0]+28);
    if(view==='midi') VOICES.forEach(v=>{const y=voiceY(v);g.globalAlpha=md;say({hh:'F♯1',sn:'D1',kk:'C1'}[v],L,y-lane()/2+11,12,mut)})}
  if(sp>.01){g.globalAlpha=sp;tempo(small()?H*.2:H*.2,Math.min(H*.36,small()?110:150))}
  // the notes, repeated bar after bar
  for(let i=notes.length;i--;){
    const n=notes[i];
    if(n.wait>0) n.wait-=dt*1000;
    else{const f=n.dead?{...form(n.v,n.at),w:0,h:0,a:0}:form(n.v,n.at);P.forEach(p=>damp(n,n.V,p,f[p],dt,n.dead?16:10))}
    n.hit*=Math.exp(-dt*2.8);if(n.dead&&n.w<.4){notes.splice(i,1);continue}
    if(n.a<.01||n.w<.3) continue;
    for(let b=Math.floor(from/STEPS);b*STEPS<=till;b++){
      const own=b===bar;if(!own&&m<.01) continue;
      const k=b*STEPS+n.s,x=X(k,c)+(view==='midi'?n.w/2*md:0);if(x<-80||x>W+80) continue;
      const lit=running?lerp(.42+.58*n.hit,.2+.8*clamp((head-k)*1.6+.6),m):1,y=n.y+bend(near(n.y),x,t)*.8;
      g.globalAlpha=clamp(n.a*lit*(own?1:m));mark(n,x,y,u,st);
    }
  }
  if(st>.02) for(let b=Math.floor(from/STEPS);b*STEPS<=till;b++){const own=b===bar;if(own||m>.01) stems(b,c,u,head,st*(own?1:m),t)}
  g.globalAlpha=1;
}
const lerp=(a,b,f)=>a+(b-a)*f;
function mark(n,x,y,u,st){
  const A=g.globalAlpha;g.save();g.translate(x,y);g.fillStyle=g.strokeStyle=ink;
  if(n.cross>.01){g.globalAlpha=A*n.cross;g.lineWidth=Math.max(1.6,u*.17);const d=n.w/2;g.beginPath();g.moveTo(-d,-d);g.lineTo(d,d);g.moveTo(-d,d);g.lineTo(d,-d);g.stroke()}
  if(n.cross<.99){g.rotate(n.tilt);g.beginPath();g.roundRect(-n.w/2,-n.h/2,n.w,n.h,Math.min(n.r,n.w/2,n.h/2));
    if(st<.98){g.globalAlpha=(1-n.cross)*(1-st)*Math.min(1,A*3);g.fillStyle=paper;g.fill();g.fillStyle=ink} // the line passes behind it
    g.globalAlpha=A*(1-n.cross);g.fill();g.rotate(-n.tilt)}
  if(isGhost(n.v,n.at)&&st>.05){g.globalAlpha=A*st;g.lineWidth=u*.13;[-1,1].forEach(s=>{g.beginPath();g.arc(-s*u*.25,0,u*1.35,s>0?-.55:Math.PI-.55,s>0?.55:Math.PI+.55);g.stroke()})}
  g.restore();
}
/* stems, beams, flags and rests, set the way the engine sets them (stems up, beamed by the beat);
   the rest and flag shapes are the engine's own */
const E8=new Path2D('m0 0c-1.5 1.5-2.4 2-3.6 2 2.4-2.8-2.8-4-2.8-1.2 0 2.7 4.3 2.4 5.9 .6'),R4=new Path2D('m-1-8.5l3.6 5.1-2.1 5.2 2.2 4.3c-2.6-2.3-5.1 0-2.4 2.6-4.8-3-1.5-6.9 1.4-4.1l-3.1-4.5 1.9-5.1-1.5-3.5'),
  FLAG=new Path2D('M0 0c.6 5.6 9.6 9 5.6 18.4c1.6-6-1.3-11.6-5.6-12.8');
function rest(x,y,u,len){ // len in 16ths: 4, 3, 2 or 1
  g.save();g.translate(x,y);g.scale(u/6,u/6);g.fillStyle=g.strokeStyle=ink;g.lineWidth=.9;
  if(len===4) g.fill(R4);
  else{g.beginPath();g.moveTo(3.3,-4);g.lineTo(len===1?-.7:-.1,len===1?11.6:5.6);g.stroke();
    g.translate(3.4,-4);g.fill(E8);if(len===1){g.translate(-1.5,6);g.fill(E8)}
    if(len===3){g.beginPath();g.arc(5,3,1.2,0,TAU);g.fill()}}
  g.restore();
}
function stems(b,c,u,head,A,t){
  const low=s=>{let y=null;notes.forEach(n=>{if(!n.dead&&n.at===s) y=Math.max(y??-1e9,n.y)});return y};
  g.fillStyle=g.strokeStyle=ink;
  for(let q=0;q<4;q++){
    const on=[0,1,2,3].filter(i=>VOICES.some(v=>stepsOf(v).includes(q*4+i))),at=i=>b*STEPS+q*4+i,x=i=>X(at(i),c)+u*.62;
    if(x(4)<-60||x(0)>W+60) continue;
    const lit=i=>A*(running?lerp(1,.2+.8*clamp((head-at(i))*1.6+.6),m):1),dur=k=>(on[k+1]??4)-on[k];
    const cy=(ys[0]+ys[4])/2,top=cy-u*5.7*A;
    if(on[0]!==0){g.globalAlpha=lit(0);rest(X(at(0),c),cy,u,on.length?on[0]:4)}
    if(!on.length) continue;
    on.forEach((i,k)=>{
      const y=low(q*4+i);if(y===null) return;const sway=bend(near(y),x(i),t)*.8;
      g.globalAlpha=lit(i);g.fillRect(x(i)-u*.06,Math.min(top,y),u*.12,Math.max(0,y+sway-top));
      if(dur(k)===3){g.beginPath();g.arc(X(at(i),c)+u*1.35,y+sway-u*.05,u*.19,0,TAU);g.fill()}
      if(on.length===1&&dur(k)<4){g.save();g.translate(x(i),top);g.scale(u/6,u/6);g.fill(FLAG);if(dur(k)===1){g.translate(0,5.4);g.fill(FLAG)}g.restore()}
    });
    const beam=(a,z,d)=>{const x0=x(a)-u*.06,x1=x(z)+u*.06,h=u*.5,y=top+d*u*.82; // a gradient, so the ink can cross it
      const f=g.createLinearGradient(x0,0,x1,0),n=running&&m>.01?12:1;
      for(let j=0;j<=n;j++) f.addColorStop(j/n,ink.replace(/rgba?\(([^)]*)\)/,(_,q)=>'rgba('+q.split(',').slice(0,3)+','+lit(a+(z-a)*j/n).toFixed(3)+')'));
      g.globalAlpha=1;g.fillStyle=f;g.fillRect(x0,y,x1-x0,h);g.fillStyle=ink};
    if(on.length>1){beam(on[0],on[on.length-1],0);
      on.forEach((i,k)=>{if(dur(k)!==1) return;const nx=on[k+1],pv=on[k-1];
        if(nx!==undefined) beam(i,nx,1);                              // two 16ths share the second beam
        else if(!(k&&i-pv===1)) beam(i-.32,i,1)})}                    // the last one alone gets a stub
  }
}
function tempo(y,px){ // the number rolls over like a counter
  const cur=Math.floor(liveBpm+.001),f=Math.max(0,liveBpm-cur),A=g.globalAlpha,right=!small(),x=right?L+CW:L-px*.05,al=right?'right':'left';
  g.save();g.beginPath();g.rect(0,y-px*.5,W,px);g.clip();
  g.globalAlpha=A*(1-f);say(String(cur),x,y-f*px*.6,px,ink,al,500);
  if(f>.02){g.globalAlpha=A*f;say(String(cur+1),x,y+(1-f)*px*.6,px,ink,al,500)}
  const w=g.measureText(String(cur)).width+12;g.restore();g.globalAlpha=A;say('BPM',right?x-w:x+w,y+px*.28,14,mut,al);
}

/* ── hands on ── */
let hover='',focusAt=['hh',0];
const hits=$('hits'),btn={},faders={};
VOICES.forEach(v=>{for(let s=0;s<STEPS;s++){
  const b=btn[v+s]=document.createElement('button');b.type='button';b.tabIndex=-1;
  b.setAttribute('aria-label',NAMES[v]+', beat '+((s/4|0)+1)+(s%4?', '+['','e','and','a'][s%4]:''));
  b.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse') hover=v+s});b.addEventListener('pointerleave',()=>hover='');
  b.addEventListener('focus',()=>{btn[focusAt[0]+focusAt[1]].tabIndex=-1;focusAt=[v,s];b.tabIndex=0});
  b.addEventListener('click',()=>{
    G[v][s]=G[v][s]?0:1;b.setAttribute('aria-pressed',!!G[v][s]);arrange(false);
    const n=notes.find(n=>n.v===v&&n.at===s&&!n.dead);if(n) n.hit=1;
    LINES[v].forEach(i=>shake(i,X(bar*STEPS+s,cam()),6));
    if(G[v][s]) audio().then(()=>{if(!sound) hit(v,s,0)}).catch(()=>{});
  });
  b.setAttribute('aria-pressed',!!G[v][s]);hits.append(b);
}});
btn.hh0.tabIndex=0;
hits.addEventListener('keydown',e=>{
  const d={ArrowLeft:[0,-1],ArrowRight:[0,1],ArrowUp:[-1,0],ArrowDown:[1,0]}[e.key];if(!d) return;
  e.preventDefault();const v=VOICES[clamp(idx(focusAt[0])+d[0],0,2)];btn[v+(focusAt[1]+d[1]+STEPS)%STEPS].focus();
});
function fader(v){return {x:L,w:CW,y:voiceY(v)-26,h:52}}
VOICES.forEach(v=>{
  const f=faders[v]=document.createElement('div');f.tabIndex=0;f.setAttribute('role','slider');f.setAttribute('aria-label',NAMES[v]+' volume');f.setAttribute('aria-valuemin',0);f.setAttribute('aria-valuemax',100);f.setAttribute('aria-valuenow',80);
  const set=x=>{vol[v]=Math.round(clamp(x,0,100));f.setAttribute('aria-valuenow',vol[v]);if(ctx) out[v].gain.setTargetAtTime(gainOf(v),ctx.currentTime,.01)};
  let on=false;const at=e=>{const F=fader(v);set((e.clientX-stage.getBoundingClientRect().left-F.x)/F.w*100)};
  f.addEventListener('pointerdown',e=>{f.setPointerCapture(e.pointerId);on=true;at(e)});
  f.addEventListener('pointermove',e=>{if(on) at(e)});
  ['pointerup','pointercancel'].forEach(k=>f.addEventListener(k,()=>on=false));
  f.addEventListener('keydown',e=>{const d={ArrowUp:5,ArrowRight:5,ArrowDown:-5,ArrowLeft:-5}[e.key];if(d){e.preventDefault();set(vol[v]+d)}});
  $('faders').append(f);
});
// run the pointer across the lines to pluck them
let py=null;
stage.addEventListener('pointermove',e=>{const r=stage.getBoundingClientRect(),y=e.clientY-r.top,x=e.clientX-r.left;
  if(py!==null) ys.forEach((l,i)=>{if((py-l)*(y-l)<0) shake(i,x,Math.min(11,3+Math.abs(y-py)*.4))});py=y});
stage.addEventListener('pointerleave',()=>py=null);
stage.addEventListener('pointerdown',e=>{const r=stage.getBoundingClientRect(),y=e.clientY-r.top;py=y;if(staffy(view)||view==='midi'){const i=near(y);if(Math.abs(ys[i]-y)<30) shake(i,e.clientX-r.left,9)}});

const box=(el,x,y,w,h)=>Object.assign(el.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
function layout(){
  const r=stage.getBoundingClientRect(),k=col.getBoundingClientRect(),nd=Math.min(3,devicePixelRatio||1),fresh=r.width!==W||r.height!==H;
  if(fresh||nd!==dpr){W=r.width;H=r.height;dpr=nd;cv.width=W*dpr;cv.height=H*dpr}
  L=k.left-r.left;CW=k.width;
  if(fresh) for(let i=0;i<5;i++){ys[i]=lineY(i);yV[i]=0}
  hits.hidden=view!=='grid';$('faders').hidden=view!=='mixer';
  if(view==='grid'){const c=still(),h=Math.min(rowGap(),76);VOICES.forEach(v=>{for(let s=0;s<STEPS;s++) box(btn[v+s],c.x+(s-.5)*c.cw,voiceY(v)-h/2,c.cw,h)})}
  VOICES.forEach(v=>{const F=fader(v);box(faders[v],F.x-12,F.y,F.w+24,F.h)});
  movePill();
}

/* ── chips ── */
const chips=$('chips'),chip={};
FEATURES.forEach(([id,name])=>{const b=chip[id]=document.createElement('button');b.type='button';b.textContent=name;b.addEventListener('click',()=>show(id));chips.append(b)});
function movePill(){const b=chip[view],p=$('pill');p.style.width=b.offsetWidth+'px';p.style.transform='translate('+b.offsetLeft+'px,'+b.offsetTop+'px)'}
function show(id){
  if(!scrolls(view)&&scrolls(id)&&m<.02){bar=Math.floor((T+lag)/STEPS);m=0} // pick the music up where it is
  view=id;hover='';
  Object.entries(chip).forEach(([k,b])=>b.setAttribute('aria-pressed',k===id));
  const line=$('line');line.textContent=FEATURES.find(f=>f[0]===id)[2];line.classList.remove('in');void line.offsetWidth;line.classList.add('in');
  permK=nextK=0;bpm=shownBpm=BPM;layout();arrange(true);
}

/* ── go ── */
function onStep(ev){
  last=ev;
  if(ev.step===0){
    if(view==='speed') shownBpm=ev.bpm;
    if(view==='perm'&&ev.k!==permK){permK=ev.k;arrange(true);notes.forEach(n=>n.wait=0)}
  }
  const c=cam(),n0=scrolls(view)?ev.abs:bar*STEPS+ev.step;
  VOICES.forEach(v=>{if(!stepsOf(v).includes(ev.step)) return;
    const a={hh:2.2,sn:4,kk:6}[v]*(isGhost(v,ev.step)?.5:1)*(vol[v]/80)*(staffy(view)?.55:view==='mixer'?2.6:1);
    LINES[v].forEach(i=>shake(i,view==='mixer'?L+CW*(ev.step+.5)/STEPS:X(n0,c),a))});
  notes.forEach(n=>{if(!n.dead&&n.at===ev.step) n.hit=isGhost(n.v,ev.step)?.6:1});
}
let was=0;
function frame(ms){
  const dt=Math.min(.033,(ms-was)/1000||.016);was=ms;
  const t=now();while(queue.length&&queue[0].at<=t) onStep(queue.shift());
  if(running) T=last.abs+clamp((t-last.at)/last.dur);
  draw(dt);requestAnimationFrame(frame);
}
colors();layout();show('sheet');if(running) restart();
new ResizeObserver(layout).observe(stage);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',colors);
new MutationObserver(colors).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
document.fonts&&document.fonts.ready.then(movePill);
requestAnimationFrame(frame);
}
