// Ritmo website — the hero. One bar of drums that changes form for each feature, in one ink.
// Three options share it: Score (the engraved music, inked in as it plays, with each feature
// under it), Lines (every note a fine stroke), Tab (drum tab, the way drummers type it).
{
const $=id=>document.getElementById(id);
const STEPS=16,TAU=Math.PI*2,BPM=88;
const VOICES=['hh','sn','kk'],NAMES={hh:'Hi-hat',sn:'Snare',kk:'Kick'};
const REST=matchMedia('(prefers-reduced-motion: reduce)').matches;
const TOUCH=matchMedia('(hover: none)').matches;
const FEATURES=[
  ['grid','Grid',(TOUCH?'Tap':'Click')+' the grid to add or remove a note.'],
  ['sheet','Sheet music','Your groove, written out as you build it.'],
  ['mixer','Mixer','Drag a drum to make it louder or softer.'],
  ['speed','Speed trainer','The tempo goes up every time the groove loops.'],
  ['perm','Permutations','The kick moves to a new spot on every loop.'],
  ['midi','MIDI','Export it as MIDI, or as SVG or video.'],
];

/* ── the groove ── 1 = note, 'g' = ghost note */
const row=s=>[...s].map(c=>c==='x'?1:c==='g'?'g':0);
const G={hh:row('x-x-x-x-x-x-x-x-'),sn:row('----x--g-g--x---'),kk:row('x--x------x-----')};
const vol={hh:80,sn:80,kk:80};
let view='grid',opt='score',permK=0,bpm=BPM;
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

/* ── geometry ── */
const stage=$('stage'),cv=$('cv'),g=cv.getContext('2d');
let W=0,H=0,dpr=1,ink,mut,hair,soft;
const AB={hh:'HH',sn:'SN',kk:'KK'},PITCH={hh:42,sn:38,kk:36},idx=v=>VOICES.indexOf(v);
const small=()=>W<560;
function colors(){
  const get=v=>{stage.style.color='var('+v+')';const c=getComputedStyle(stage).color;stage.style.color='';return c};
  ink=get('--ink');mut=get('--mut');hair=get('--hair');soft=get('--soft');
}
// Lines and the tempo: 16 even columns, a little air between beats
function even(scale=1){
  const w=Math.min(W,880)*scale,lab=small()?30:70,gap=small()?6:14,x0=(W-Math.min(W,880))/2+lab,cw=(w-lab-3*gap)/STEPS;
  return {x0,cw,x:s=>x0+(s+.5)*cw+(s/4|0)*gap,end:x0+STEPS*cw+3*gap};
}
// Score: even columns too, from under the first engraved note to the staff's end
function under(){
  const gap=small()?4:10,cw=(music.end-music.x[0]-3*gap)/(STEPS-.5),x0=music.x[0]-cw/2;
  return {x0,cw,x:s=>x0+(s+.5)*cw+(s/4|0)*gap,end:music.end};
}
const cols=()=>opt==='score'?under():even(view==='speed'?BPM/liveBpm:1);
function band(){ // the area under the headline that the rows live in
  if(opt==='score'){const top=H*(small()?.5:.56),h=Math.min(H-top,small()?150:168);return {top,h}}
  if(view==='speed'){const top=H*.52;return {top,h:Math.min(H-top,170)}}
  const h=Math.min(H,view==='midi'?250:290);return {top:(H-h)/2,h};
}
const rowY=v=>{const b=band();return b.top+(idx(v)+.5)*b.h/3};
const laneY=p=>{const b=band();return b.top+(42-p+.5)*b.h/7};

/* ── the music ── the app's own engraving, twice: a faint print and the ink over it */
const score=$('score');
let music={x:[],end:0},take=null;
function engrave(fade){
  const w=Math.min(W,small()?W:900),rw=Math.round(Math.max(330,w/(small()?1:1.7)));
  const kk=stepsOf('kk'),arr=(f)=>Array.from({length:STEPS},(_,s)=>f(s));
  const url='?TimeSig=4/4&Div=16&measures=1&tempo=88&swing=0&H='+encVoice(arr(s=>G.hh[s]?'x':0),H_MAP)+'&S='+encVoice(arr(s=>G.sn[s]==='g'?'g':G.sn[s]?'o':0),S_MAP)+'&K='+encVoice(arr(s=>kk.includes(s)?'o':0),K_MAP);
  const el=document.createElement('div');el.className='take';el.style.width=w+'px';el.style.left=(W-w)/2+'px';
  const svg=musicGlyphs(GU.renderABCtoSVG(GU.createABCFromGrooveData(GU.getGrooveDataFromUrlString(url),rw)).svg);
  el.innerHTML=svg+svg;
  const old=take;if(old){if(fade&&!REST){old.classList.add('old');setTimeout(()=>old.remove(),450)}else old.remove()}
  score.append(el);take=el;
  const [print,top]=el.querySelectorAll('svg'),o=el.getBoundingClientRect();
  const staff=[...print.querySelectorAll('path.stroke')].find(q=>/h[\d.]+m-[\d.]+ -6h/.test(q.getAttribute('d').replace(/\n/g,''))).getBoundingClientRect();
  const u=staff.height/4,bot=staff.bottom-o.top,x=[];let i=0;
  for(let s=0;s<STEPS;s++) if(VOICES.some(v=>stepsOf(v).includes(s))){const r=print.querySelector('[id$="_'+i+++'"].abcr');if(r){const b=r.getBoundingClientRect();x[s]=b.left+b.width/2-o.left+(W-w)/2}}
  const end=(W-w)/2+w-(small()?6:14);
  // steps without a note sit evenly between their neighbours
  const on=x.map((q,s)=>q===undefined?-1:s).filter(s=>s>=0);
  if(!on.length){for(let s=0;s<STEPS;s++) x[s]=(W-w)/2+w*(.12+.88*s/STEPS)}
  else for(let s=0;s<STEPS;s++) if(x[s]===undefined){
    const a=on.filter(q=>q<s).pop(),b=on.find(q=>q>s);
    const ax=a===undefined?(W-w)/2+w*.12:x[a],as=a===undefined?-1:a,bx=b===undefined?end:x[b],bs=b===undefined?STEPS:b;
    x[s]=ax+(bx-ax)*(s-as)/(bs-as);
  }
  music={x,end,u,left:(W-w)/2,w,print,top};
  el.style.top=-(bot-2*u)+'px'; // the staff's middle line is the layer's zero
  // which drum each head belongs to, for the mixer
  [print,top].forEach(sv=>sv.querySelectorAll('use:not([*|href="#pclef"]),text').forEach(q=>{
    const b=q.getBoundingClientRect(),y=(staff.bottom-(b.top+b.height/2))/u;q.dataset.v=y>3.6?'hh':y>1.6?'sn':'kk'}));
  shade();
}
const shade=()=>take&&take.querySelectorAll('[data-v]').forEach(q=>q.style.opacity=view==='mixer'?.08+.92*vol[q.dataset.v]/100:'');
function setMusic(){
  const on=opt==='score'||view==='sheet';score.classList.toggle('on',on);
  score.style.transform='translateY('+(view==='sheet'?H*.5:H*(small()?.24:.25))+'px)';
}
function inkMusic(pos){ // the playhead uncovers the ink; the last pass fades while the new one starts
  if(!take) return;
  if(!running){music.top.style.clipPath='';music.print.style.opacity=0;return}
  const s=Math.min(15,pos|0),a=music.x[s],b=s<15?music.x[s+1]:music.end,x=a+(b-a)*(pos-s)+music.u*.9;
  music.top.style.clipPath='inset(-100% '+(music.w-(x-music.left))+'px -100% -20%)';
  music.print.style.opacity=.2+.8*Math.max(0,1-pos/3)**2;
}

/* ── the notes ── drawn as rectangles that glide to their next form, never overshooting */
const notes=[],P=['x','y','w','h','a'];
let liveBpm=BPM;
function place(v,s){
  const gh=isGhost(v,s)?.45:1,c=cols(),x=c.x(s);
  if(opt==='tab') return {x,y:H/2,w:0,h:0,a:0};
  if(view==='midi'){const h=band().h/7;return {x:x+c.cw*.42-(opt==='score'?c.cw*.42:0),y:laneY(PITCH[v]),w:c.cw*.86,h:opt==='lines'?3:h*.5,a:gh<1?.5:1}}
  if(opt==='score'){
    if(view==='grid'||view==='perm'){const h=band().h/3;return {x,y:rowY(v),w:(c.cw-4)*(gh<1?.4:1),h:(h-4)*(gh<1?.4:1),a:1}}
    return {x,y:rowY(v),w:0,h:0,a:0};
  }
  if(view==='sheet') return {x:music.x[s],y:H*.5-music.u*1.6,w:1.5,h:music.u*5.6,a:0};
  const h=band().h/3*{hh:.4,sn:.62,kk:.86}[v]*gh*(view==='mixer'?.04+1.1*vol[v]/100:1);
  return {x,y:rowY(v),w:2,h,a:1};
}
function arrange(byOrder){ // byOrder: the form changed, so notes keep their order; else they keep their step
  VOICES.forEach(v=>{
    const want=stepsOf(v),have=notes.filter(n=>n.v===v&&!n.dead).sort((a,b)=>a.s-b.s),used=new Set();
    want.forEach((s,i)=>{
      let n=byOrder?have[i]:have.find(n=>n.s===s);
      if(!n){const t=place(v,s);n={v,x:t.x,y:t.y,w:t.w,h:0,a:0,hit:0,wait:0,V:{}};notes.push(n)}
      n.s=s;used.add(n);if(byOrder) n.wait=REST?0:s*10;
    });
    have.forEach(n=>{if(!used.has(n)) n.dead=true});
  });
}
function glide(n,t,dt){
  if(n.wait>0){n.wait-=dt*1000;return}
  for(const p of P){
    if(REST){n[p]=t[p];continue}
    const w=11; // critically damped
    let vel=n.V[p]||0;const f=(t[p]-n[p])*w*w-vel*2*w;vel+=f*dt;n[p]+=vel*dt;n.V[p]=vel;
  }
}

/* ── drawing ── */
const amt={};
const ease=(k,to,dt,sp=8)=>amt[k]=REST?to:(amt[k]??0)+(to-(amt[k]??0))*Math.min(1,dt*sp);
const rect=(x,y,w,h,r=0)=>{g.beginPath();g.roundRect(x-w/2,y-h/2,Math.max(0,w),Math.max(0,h),r);g.fill()};
const say=(s,x,y,px,c,al='center',w=400)=>{g.font=w+' '+px+'px Inter,-apple-system,system-ui,sans-serif';g.fillStyle=c;g.textAlign=al;g.textBaseline='middle';g.fillText(s,x,y)};
const posX=(c,pos)=>{const s=Math.min(15,pos|0),a=c.x(s),b=s<15?c.x(s+1):a+c.cw;return a+(b-a)*Math.min(1,pos-s)};
function draw(t,dt){
  g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,W,H);
  const pos=running?Math.max(0,Math.min(16,last.step+Math.min(1,(t-last.at)/last.dur))):0;
  liveBpm=REST?shownBpm:liveBpm+(shownBpm-liveBpm)*Math.min(1,dt*5);
  if(opt==='score'||view==='sheet') inkMusic(pos);
  if(opt==='tab') return drawTab(t,dt,pos);
  const c=cols(),b=band(),S=opt==='score',rows=view==='grid'||view==='perm'||(!S&&(view==='mixer'||view==='speed'));
  // rows and their labels
  const lr=ease('rows',rows?1:0,dt);
  if(lr>.01) for(const v of VOICES){
    g.globalAlpha=lr;const y=rowY(v);
    if(rows){
      const lx=S?Math.max(0,music.left):c.x0-(small()?30:70);
      say(small()||S?AB[v]:NAMES[v],lx,y,13,mut,'left');
      for(let s=0;s<STEPS;s++){
        const hv=hover===v+s&&view==='grid';
        if(S){g.fillStyle=soft;rect(c.x(s),y,c.cw-4,b.h/3-4,3);if(hv){g.globalAlpha=lr*.12;g.fillStyle=ink;rect(c.x(s),y,c.cw-4,b.h/3-4,3);g.globalAlpha=lr}}
        else{ // Lines: a resting tick, rising softly as the beat passes
          const d=s-pos,sw=running?Math.exp(-d*d*.35):0;
          g.fillStyle=hv?ink:hair;rect(c.x(s),y,hv?2:1,6+sw*16+(hv?12:0));
        }
      }
    }
  }
  const m=ease('midi',view==='midi'?1:0,dt);
  if(m>.01){g.globalAlpha=m;const x0=S?c.x0:c.x0;
    for(let i=0;i<=7;i++){g.fillStyle=hair;g.fillRect(x0,b.top+i*b.h/7,c.end-x0,1)}
    if(view==='midi') VOICES.forEach(v=>say({hh:'F♯1',sn:'D1',kk:'C1'}[v],x0-10,laneY(PITCH[v]),12,mut,'right'));
    if(running&&view==='midi'){g.fillStyle=ink;g.fillRect(posX(c,pos),b.top,1,b.h)}}
  // Score's faders
  const mx=ease('mix',S&&view==='mixer'?1:0,dt);
  if(mx>.01&&S){g.globalAlpha=mx;VOICES.forEach(v=>{const F=fader(v),y=F.y+F.h/2,x=F.x+F.w*vol[v]/100;
    say(NAMES[v],F.x-(small()?58:80),y,14,ink,'left');say(String(vol[v]),F.x+F.w+(small()?30:44),y,14,mut,'right');
    g.fillStyle=hair;g.fillRect(F.x,y-.5,F.w,1);g.fillStyle=ink;g.fillRect(F.x,y-1,x-F.x,2);rect(x,y,2,18)})}
  if(!S&&view==='mixer'){g.globalAlpha=lr;VOICES.forEach(v=>say(String(vol[v]),Math.min(W-2,c.end+(small()?2:34)),rowY(v)-(small()?b.h/6-8:0),13,mut,'right'))}
  const sp=ease('speed',view==='speed'?1:0,dt);
  if(sp>.01){g.globalAlpha=sp;tempo(S?b.top+b.h*.5:H*.25,S?Math.min(120,b.h*.8):Math.min(150,H*.4))}
  // the notes
  for(let i=notes.length;i--;){
    const n=notes[i];glide(n,n.dead?{x:n.x,y:n.y,w:n.w,h:0,a:0}:place(n.v,n.s),dt);
    n.hit*=Math.exp(-dt*(S?3.2:2.6));
    if(n.dead&&n.h<.5){notes.splice(i,1);continue}
    if(n.a<.01) continue;
    const q=running?n.hit:1;
    g.fillStyle=ink;g.globalAlpha=Math.max(0,Math.min(1,n.a))*(running?(S?.36:.5)+(S?.64:.5)*q:1);
    const thick=!S&&view!=='midi'&&running?q*3:0;
    rect(n.x,n.y,n.w+thick,n.h,S||view==='midi'?Math.min(3,n.h/3):0);
  }
  g.globalAlpha=1;
}
function tempo(y,px){ // the number rolls over like a counter
  const cur=Math.floor(liveBpm+.001),f=Math.max(0,liveBpm-cur),A=g.globalAlpha;
  g.save();g.beginPath();g.rect(0,y-px*.55,W,px*1.1);g.clip();
  g.globalAlpha=A*(1-f);say(String(cur),W/2,y-f*px*.6,px,ink,'center',400);
  if(f>.02){g.globalAlpha=A*f;say(String(cur+1),W/2,y+(1-f)*px*.6,px,ink,'center',400)}
  g.restore();
  g.font='400 '+px+'px Inter,-apple-system,system-ui,sans-serif';const w=g.measureText(String(cur)).width;
  g.globalAlpha=A;say('BPM',W/2+w/2+10,y+px*.27,small()?13:15,mut,'left');
}

/* ── Tab ── one screen of text; characters settle into the next one, left to right */
const TC=24;let tab=[],tabKey='';
function tabText(){
  const bars=f=>'|'+[0,4,8,12].map(b=>[0,1,2,3].map(i=>f(b+i)).join('')).join('|')+'|';
  const lane=v=>{const on=stepsOf(v);return AB[v]+' '+bars(s=>on.includes(s)?(v==='hh'?'x':isGhost(v,s)?'g':'o'):'-')};
  const meter=(k,n,of,val)=>k+' |'+'='.repeat(Math.round(n/of*15)).padEnd(15,'-')+'| '+String(val).padStart(3);
  if(view==='sheet') return [];
  if(view==='mixer') return VOICES.map(v=>meter(AB[v],vol[v],100,vol[v]));
  if(view==='midi') return ['F#1','F1 ','E1 ','D#1','D1 ','C#1','C1 '].map((l,i)=>{const v=VOICES.find(v=>PITCH[v]===42-i),on=v?stepsOf(v):[];return l+bars(s=>on.includes(s)?'#':' ')});
  const T=VOICES.map(lane),count='    1e&a 2e&a 3e&a 4e&a ';
  if(view==='speed') return [...T,'',meter('  ',shownBpm-BPM+4,56,shownBpm)];
  if(view==='perm') return [...T,'','    kick '+(permK+1)+' of 4'.padEnd(11)];
  return [...T,count];
}
function tabGeom(n=tab.length||4){const fs=Math.min(W/TC/.602,H/8.4,44),cw=fs*.602,lh=Math.min(fs*1.55,H/Math.max(n,4));return {fs,cw,lh,x0:(W-cw*TC)/2,y0:(H-lh*n)/2}}
const colOf=s=>4+s+(s/4|0);
const NOISE='-|=xo.:+';
function setTab(quiet){
  const next=tabText(),T=performance.now()/1000,n=Math.max(next.length,view==='sheet'?tab.length:0);
  const was=tab;tab=Array.from({length:n},(_,r)=>Array.from({length:TC},(_,c)=>{
    const ch=(next[r]||'')[c]||' ',o=was[r]&&was[r][c];
    return o&&o.ch===ch?o:{ch,from:o?o.ch:' ',t:quiet||REST?0:T+c*.014+Math.random()*.05,hit:0}}));
}
function drawTab(t,dt,pos){
  if(!tab.length) return;
  const G0=tabGeom(),T=performance.now()/1000;g.font='400 '+G0.fs+'px ui-monospace,"SF Mono",Menlo,Consolas,monospace';g.textAlign='center';g.textBaseline='middle';
  const body=view==='midi'?7:3,play=view!=='mixer';
  tab.forEach((row,r)=>row.forEach((c,i)=>{
    c.hit*=Math.exp(-dt*2.6);
    const age=T-c.t;let ch=c.ch;
    if(age<0) ch=c.from;else if(age<.2&&c.t) ch=ch===' '&&c.from===' '?' ':NOISE[(age*30+i*7+r*3|0)%NOISE.length];
    if(ch===' ') return;
    const note=r<body&&i>3&&'xog#='.includes(c.ch),x=G0.x0+(i+.5)*G0.cw,y=G0.y0+(r+.5)*G0.lh;
    let a=r<body&&play?(note?(running?.45+.55*c.hit:1):.26):(note||c.ch==='='||(view==='mixer'&&i>19)||(view==='speed'&&r>3&&!'-|'.includes(c.ch)))?1:.45;
    if(i<3) a=.6;
    if(hover&&view==='grid'&&r===idx(hover.slice(0,2))&&i===colOf(+hover.slice(2))) a=1;
    if(age<.2&&c.t) a=.35;
    g.globalAlpha=a;g.fillStyle=ink;g.fillText(ch,x,y);
  }));
  if(running&&play&&view!=='sheet'){ // a caret under the beat that's playing
    const s=Math.min(15,pos|0),x=G0.x0+colOf(s)*G0.cw;g.globalAlpha=1;g.fillStyle=ink;
    g.fillRect(x+G0.cw*.12,G0.y0+body*G0.lh-1,G0.cw*.76,2)}
  g.globalAlpha=1;
}
function hitTab(s){
  const c=colOf(s);
  if(view==='midi') VOICES.forEach(v=>{const r=42-PITCH[v];if(tab[r]&&tab[r][c].ch==='#') tab[r][c].hit=1});
  else if(view!=='mixer') for(let r=0;r<3;r++) if(tab[r]&&'xog'.includes(tab[r][c].ch)) tab[r][c].hit=tab[r][c].ch==='g'?.5:1;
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
    G[v][s]=G[v][s]?0:1;b.setAttribute('aria-pressed',!!G[v][s]);engrave(true);arrange(false);setTab();layout();
    const n=notes.find(n=>n.v===v&&n.s===s&&!n.dead);if(n) n.hit=1;
    if(G[v][s]) audio().then(()=>{if(!sound) hit(v,s,0)}).catch(()=>{});
  });
  b.setAttribute('aria-pressed',!!G[v][s]);hits.append(b);
}});
btn.hh0.tabIndex=0;
hits.addEventListener('keydown',e=>{
  const d={ArrowLeft:[0,-1],ArrowRight:[0,1],ArrowUp:[-1,0],ArrowDown:[1,0]}[e.key];if(!d) return;
  e.preventDefault();const v=VOICES[Math.max(0,Math.min(2,idx(focusAt[0])+d[0]))];btn[v+(focusAt[1]+d[1]+STEPS)%STEPS].focus();
});
function fader(v){ // where each drum's level is dragged; Lines goes up and down, the others sideways
  if(opt==='tab'){const q=tabGeom(3);return {x:q.x0+4*q.cw,w:15*q.cw,y:q.y0+idx(v)*q.lh,h:q.lh}}
  const b=band();
  if(opt==='lines'){const c=even();return {x:c.x0,w:c.end-c.x0,y:b.top+idx(v)*b.h/3,h:b.h/3,up:1}}
  const w=Math.min(W-(small()?92:130),460);return {x:(W-w)/2+(small()?14:18),w,y:b.top+idx(v)*b.h/3,h:b.h/3};
}
const faders={};
VOICES.forEach(v=>{
  const f=faders[v]=document.createElement('div');f.tabIndex=0;f.setAttribute('role','slider');f.setAttribute('aria-label',NAMES[v]+' volume');f.setAttribute('aria-valuemin',0);f.setAttribute('aria-valuemax',100);
  const set=x=>{vol[v]=Math.round(Math.max(0,Math.min(100,x)));f.setAttribute('aria-valuenow',vol[v]);if(ctx) out[v].gain.setTargetAtTime(gainOf(v),ctx.currentTime,.01);shade();if(opt==='tab'&&view==='mixer') setTab(true)};
  f.setAttribute('aria-valuenow',80);
  let from=null;
  const at=e=>{const F=fader(v);set(F.up?from[1]+(from[0]-e.clientY)*.9:(e.clientX-stage.getBoundingClientRect().left-F.x)/F.w*100)};
  f.addEventListener('pointerdown',e=>{f.setPointerCapture(e.pointerId);from=[e.clientY,vol[v]];if(!fader(v).up) at(e)});
  f.addEventListener('pointermove',e=>{if(from) at(e)});
  ['pointerup','pointercancel'].forEach(k=>f.addEventListener(k,()=>from=null));
  f.addEventListener('keydown',e=>{const d={ArrowUp:5,ArrowRight:5,ArrowDown:-5,ArrowLeft:-5}[e.key];if(d){e.preventDefault();set(vol[v]+d)}});
  $('faders').append(f);
});
const box=(el,x,y,w,h)=>Object.assign(el.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
function layout(){
  const r=stage.getBoundingClientRect(),nd=Math.min(3,devicePixelRatio||1);
  if(r.width!==W||r.height!==H||nd!==dpr){W=r.width;H=r.height;dpr=nd;cv.width=W*dpr;cv.height=H*dpr;engrave()}
  hits.hidden=view!=='grid';$('faders').hidden=view!=='mixer';
  VOICES.forEach(v=>{
    for(let s=0;s<STEPS;s++){
      if(opt==='tab'){const q=tabGeom(4);box(btn[v+s],q.x0+colOf(s)*q.cw,q.y0+idx(v)*q.lh,q.cw,q.lh)}
      else if(view==='grid'){const c=cols(),h=band().h/3;box(btn[v+s],c.x(s)-c.cw/2,rowY(v)-h/2,c.cw,h)}
    }
    const F=fader(v);box(faders[v],F.x,F.y,F.w,F.h);faders[v].dataset.axis=F.up?'y':'x';
  });
  setMusic();movePill();
}

/* ── chips and options ── */
const chips=$('chips'),chip={};
FEATURES.forEach(([id,name])=>{const b=chip[id]=document.createElement('button');b.type='button';b.textContent=name;b.addEventListener('click',()=>show(id));chips.append(b)});
function movePill(){const b=chip[view],p=$('pill');p.style.width=b.offsetWidth+'px';p.style.transform='translate('+b.offsetLeft+'px,'+b.offsetTop+'px)'}
function show(id){
  const reKick=view==='perm'||id==='perm';
  view=id;hover='';
  Object.entries(chip).forEach(([k,b])=>b.setAttribute('aria-pressed',k===id));
  const line=$('line');line.textContent=FEATURES.find(f=>f[0]===id)[2];line.classList.remove('in');void line.offsetWidth;line.classList.add('in');
  permK=nextK=0;bpm=shownBpm=BPM;
  if(W&&reKick) engrave(true);
  layout();shade();arrange(true);setTab();if(running) restart();
}
function pick(o){
  opt=o;document.querySelectorAll('[data-opt]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.opt===o));
  layout();shade();setTab();
}
document.querySelectorAll('[data-opt]').forEach(b=>b.addEventListener('click',()=>{location.hash=b.dataset.opt}));
const fromHash=()=>{const h=location.hash.slice(1);pick(['score','lines','tab'].includes(h)?h:'score')};
addEventListener('hashchange',fromHash);

/* ── go ── */
function onStep(ev){
  last=ev;
  if(ev.step===0){
    if(view==='speed'&&ev.bpm!==shownBpm){shownBpm=ev.bpm;if(opt==='tab') setTab()}
    if(view==='perm'&&ev.k!==permK){permK=ev.k;engrave(true);arrange(true);notes.forEach(n=>n.wait=0);if(opt==='tab') setTab()}
  }
  notes.forEach(n=>{if(!n.dead&&n.s===ev.step) n.hit=isGhost(n.v,ev.step)?.6:1});
  hitTab(ev.step);
}
let was=0;
function frame(ms){
  const dt=Math.min(.033,(ms-was)/1000||.016);was=ms;
  const t=now();while(queue.length&&queue[0].at<=t) onStep(queue.shift());
  draw(t,dt);requestAnimationFrame(frame);
}
colors();layout();show('grid');fromHash();if(running) restart();
new ResizeObserver(layout).observe(stage);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',colors);
new MutationObserver(colors).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
document.fonts&&document.fonts.ready.then(movePill);
requestAnimationFrame(frame);
}
