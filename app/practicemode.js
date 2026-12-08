// Ritmo — Practice mode: the song full screen on white paper, its measures side
// by side in one row, the playing measure in the middle of the screen, so you
// read what's coming on the right. Space plays and pauses, ← → move a measure,
// Esc leaves. It plays the whole song in order. A section that plays more than
// once (SONG.sections[i].rep, set in the section's ⋯ menu) is written once,
// between repeat signs |: :| (×3 over the end for 3 or more), and the row
// slides back to the |: for each repeat, like reading a chart.
//
// It has its own player (a Tone.Part over the song) so the editor's sequencer,
// loop range and speed trainer are left alone. The drums go through the same
// samples, mixer and sound preset; the metronome and count-in are the editor's.
// Tempo changes here are for practice only: the song keeps its own.
//
//   openPracticeMode()  /  closePracticeMode()

const PMO={el:null,open:false,bars:[],ord:[],at:0,cur:0,playing:false,part:null,ids:[],rate:1,k:1,
  zoom:null,starts:[],total:0,hl:null,lastFocus:null};
const PMO_GU=new GrooveUtils();
const PMO_ZOOMS=[4,3,2,1.5,1.2]; // measures across the screen
const PMO_ZOOM_KEY='ritmo.pmZoom';
const pmoTouch=()=>window.matchMedia&&matchMedia('(hover: none) and (pointer: coarse)').matches;

/* ─── the song, measure by measure, in playing order ─── */
function pmoSections(){
  if(typeof SONG!=='undefined'&&SONG&&SONG.sections&&SONG.sections.length&&!permActive()){
    if(typeof songCommit==='function') songCommit(); // the grid's latest edits
    return SONG.sections;
  }
  return [{nm:'',g:grooveOnly()}];
}
function secReps(sec){return Math.max(1,Math.min(16,(sec&&sec.rep)|0||1))}
function pmoBars(){
  const secs=pmoSections(),bars=[];
  const named=secs.length>1||secs.some(s=>secReps(s)>1);
  secs.forEach((sec,si)=>{
    const g=sec.g,[n,d]=g.ts.split('-').map(Number),steps=GU.calc_notes_per_measure(g.div,n,d);
    const p=shownPattern(g.p),reps=secReps(sec),ms=g.measures||1;
    for(let m=0;m<ms;m++){
      const v={};INSTS.forEach(x=>{const a=p[x.id]||[];v[x.id]=a.slice(m*steps,(m+1)*steps)});
      bars.push({si,nm:named?sec.nm:'',of:reps,m,ms,repStart:reps>1&&m===0,repEnd:reps>1&&m===ms-1,g,ts:g.ts,tsNum:n,tsDen:d,steps,div:g.div,
        sub:TONE_SUB[g.div]||'16n',spb:steps/n,bpm:g.bpm||S.bpm,swing:g.swing||0,toms:!!g.toms,stick:!!g.stick,v});
    }
  });
  return bars;
}
// The playing order: each section's measures, again for each repeat
function pmoOrder(bars){
  const ord=[];let i=0;
  while(i<bars.length){
    let j=i;while(j<bars.length&&bars[j].si===bars[i].si) j++;
    for(let pass=0;pass<bars[i].of;pass++) for(let k=i;k<j;k++) ord.push({b:k,pass,of:bars[i].of});
    i=j;
  }
  return ord;
}

/* ─── one measure, drawn by the engine ─── Clef only on the first measure, the
   time signature there and where it changes; a plain barline between measures
   so the staff runs on from one to the next, the final one at the very end. */
function pmoBarSvg(b,i,bars){
  const clef=i===0,tsig=i===0||bars[i-1].ts!==b.ts,last=i===bars.length-1;
  const enc=(k,map)=>encVoice(b.v[k].concat(Array(Math.max(0,b.steps-b.v[k].length)).fill(0)),map);
  let u='?TimeSig='+b.tsNum+'/'+b.tsDen+'&Div='+b.div+'&measures=1&tempo='+b.bpm+'&swing=0&H='+enc('hihat',H_MAP)+'&S='+enc('snare',S_MAP)+'&K='+enc('kick',K_MAP);
  if(b.toms) u+='&T1='+enc('tom1',T_MAP)+'&T4='+enc('tom2',T_MAP);
  if(b.stick) u+='&Stickings='+enc('sticking',STK_MAP);
  const base=Math.max(400,b.steps*26)+(clef?36:0)+(tsig?28:0); // more room for the clef and the time signature
  let abc=PMO_GU.createABCFromGrooveData(PMO_GU.getGrooveDataFromUrlString(u),base);
  abc=abc.replace(/^T:.*\n/m,'').replace(/^%%topspace.*$/m,'%%topspace 0');
  if(!clef) abc=abc.replace(/clef=perc/,'clef=none');
  if(!tsig) abc=abc.replace(/^M:.*$/m,'M:none');
  // repeat signs on every voice's music line: |: at the section's start, :| at its end
  const L=abc.split('\n'),k0=L.findIndex(l=>/^K:/.test(l));
  for(let j=k0+1;j<L.length;j++){
    if(!L[j].trim()||/^[A-Za-z]:|^%/.test(L[j])) continue;
    L[j]=(b.repStart?'|:':'')+L[j].replace(/\|\|(\s*)$/,(m,s)=>(b.repEnd?':|':last?'|]':'|')+s);
  }
  abc=L.join('\n');
  let svg=PMO_GU.renderABCtoSVG(abc).svg;
  const sc=+(svg.match(/<g transform="scale\(([\d.]+)\)">/)||[0,1])[1];
  const st=svg.match(/<path class="stroke" d="m[\d.]+ ([\d.]+)\nh[\d.]+(?:m-[\d.]+ -6h[\d.]+){4}"/);
  const vb=(svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/)||[0,base*.75,72]).slice(1).map(Number);
  svg=staffLines(svg).replace(/id="abcNoteNum_\d+_(\d+)"/g,'data-n="$1"');
  return {svg,w:vb[0],h:vb[1],staff:st?st[1]*sc:vb[1]*.8,clef,tsig};
}

/* ─── the screen ─── */
function buildPracticeMode(){
  const el=mk('div','pmo');el.hidden=true;el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label','Practice mode');el.tabIndex=-1;
  el.innerHTML=
    `<div class="pmo-top">
      <div class="pmo-ttl"><span class="pmo-t"></span><span class="pmo-pos" aria-live="polite"></span></div>
      <div class="pmo-ctl">
        <div class="pmo-grp pmo-tempo"><button type="button" class="pmo-ib" data-a="slower" aria-label="Slower">${ico('minus')}</button><span class="pmo-bpm"><b></b> BPM</span><button type="button" class="pmo-ib" data-a="faster" aria-label="Faster">${ico('plus')}</button></div>
        <div class="pmo-grp pmo-zoom"><button type="button" class="pmo-ib" data-a="zout" aria-label="Zoom out">${ico('zoom-out')}</button><button type="button" class="pmo-ib" data-a="zin" aria-label="Zoom in">${ico('zoom-in')}</button></div>
        <button type="button" class="pmo-ib pmo-x" data-a="close" aria-label="Leave practice mode">${ico('x')}</button>
      </div>
    </div>
    <div class="pmo-stage"><div class="pmo-strip"></div><div class="pmo-count" aria-hidden="true"></div></div>
    <div class="pmo-foot">
      <button type="button" class="pmo-play" data-a="play" aria-label="Play">${ico('play-fill')}</button>
      <div class="pmo-keys"></div>
    </div>`;
  document.body.appendChild(el);PMO.el=el;
  const $=s=>el.querySelector(s);
  PMO.strip=$('.pmo-strip');PMO.stage=$('.pmo-stage');PMO.pos=$('.pmo-pos');PMO.bpmV=$('.pmo-bpm b');PMO.countEl=$('.pmo-count');
  el.addEventListener('click',e=>{
    const a=e.target.closest('[data-a]');
    if(a){e.stopPropagation();({slower:()=>pmoTempo(-1),faster:()=>pmoTempo(1),zout:()=>pmoZoom(-1),zin:()=>pmoZoom(1),close:closePracticeMode,play:pmoToggle})[a.dataset.a]();return}
    const bar=e.target.closest('.pmo-bar');
    if(bar){pmoGoBar(+bar.dataset.i);return}
    if(pmoTouch()&&e.target.closest('.pmo-stage')) pmoToggle(); // phones: tap the music to play or pause
  });
  // keys win over the editor's while it's open (capture), and stay here
  document.addEventListener('keydown',e=>{
    if(!PMO.open) return;
    const k=e.key,stop=()=>{e.preventDefault();e.stopPropagation()};
    if(e.metaKey||e.ctrlKey||e.altKey) return;
    if(e.code==='Space'){stop();pmoToggle()}
    else if(k==='Escape'){stop();closePracticeMode()}
    else if(k==='ArrowRight'){stop();pmoGo(PMO.at+1,true)}
    else if(k==='ArrowLeft'){stop();pmoGo(PMO.at-1,true)}
    else if(k==='Home'){stop();pmoGo(0,true)}
    else if(k==='ArrowUp'){stop();pmoTempo(1)}
    else if(k==='ArrowDown'){stop();pmoTempo(-1)}
    else if(k==='+'||k==='='){stop();pmoZoom(1)}
    else if(k==='-'||k==='_'){stop();pmoZoom(-1)}
    else if(k==='Tab'){stop();} // nothing to tab to behind it
  },true);
  // the controls show again when the mouse moves while it plays
  let idleT=null;
  el.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse') return;el.classList.add('pmo-awake');clearTimeout(idleT);idleT=setTimeout(()=>el.classList.remove('pmo-awake'),1600)});
  window.addEventListener('resize',()=>{if(PMO.open) pmoLayout(false)});
  pmoKeys();
}
function pmoKeys(){
  const k=s=>`<kbd>${s}</kbd>`;
  PMO.el.querySelector('.pmo-keys').innerHTML=pmoTouch()
    ?'<span class="pmo-hint">Tap the music to play or pause</span><span class="pmo-hint pmo-turn">Turn your phone sideways for bigger notes</span>'
    :`<span class="pmo-hint">${k('Space')} Play / pause</span><span class="pmo-hint">${k('←')}${k('→')} Measure</span><span class="pmo-hint">${k('Esc')} Exit</span>`;
}

function openPracticeMode(){
  if(!PMO.el) buildPracticeMode();
  if(isPlaying) togglePlay(); // one player at a time
  closePops(null);
  PMO.bars=pmoBars();
  PMO.rate=1;PMO.cur=0;PMO.at=0;PMO.hl=null;
  try{const z=+localStorage.getItem(PMO_ZOOM_KEY);PMO.zoom=PMO_ZOOMS.includes(z)?z:null}catch(e){PMO.zoom=null}
  if(PMO.zoom==null) PMO.zoom=innerWidth<700?1.2:2;
  const t=(lq('#titleIn').value||'').trim();
  PMO.el.querySelector('.pmo-t').textContent=t||'Untitled groove';
  // the measures
  PMO.strip.innerHTML='';
  const cache={};
  PMO.bars.forEach((b,i)=>{
    const key=b.si+'/'+b.m+'/'+(i===0)+'/'+(i===0||PMO.bars[i-1].ts!==b.ts)+'/'+(i===PMO.bars.length-1);
    let r=cache[key];
    if(!r){try{r=cache[key]=pmoBarSvg(b,i,PMO.bars)}catch(e){r={svg:'',w:300,h:72,staff:55}}}
    b.r=r;
    const el=mk('div','pmo-bar');el.dataset.i=i;el.setAttribute('aria-label','Measure '+(i+1));
    el.innerHTML=r.svg;
    const svg=el.querySelector('svg');
    if(svg){svg.removeAttribute('width');svg.removeAttribute('height');svg.setAttribute('preserveAspectRatio','xMinYMin meet');}
    // the section's name over its first measure (and each repeat of it), the measure number over every one
    if(b.nm&&b.m===0){b.lbl=mk('span','pmo-lbl',b.nm.replace(/[<&]/g,'')+(b.of>1?'<i></i>':''));el.appendChild(b.lbl)}
    if(b.repEnd&&b.of>2) el.appendChild(mk('span','pmo-times','×'+b.of)); // a plain :| means twice
    el.appendChild(mk('span','pmo-num',String(i+1)));
    PMO.strip.appendChild(el);b.el=el;
  });
  // song-time of each measure as it's played (repeats included), in ticks
  PMO.ord=pmoOrder(PMO.bars);PMO.at=0;
  PMO.bars.forEach(b=>{b.stepT=Tone.Time(b.sub).toTicks()});
  PMO.starts=[];let t0=0;
  PMO.ord.forEach(o=>{const b=PMO.bars[o.b];PMO.starts.push(t0);t0+=b.steps*b.stepT});
  PMO.total=t0;
  PMO.el.hidden=false;PMO.open=true;document.body.classList.add('pmo-on');
  PMO.lastFocus=document.activeElement;PMO.el.focus({preventScroll:true});
  pmoPaused(true);
  pmoLayout(false);
  requestAnimationFrame(()=>PMO.el.classList.add('pmo-in'));
}
function closePracticeMode(){
  if(!PMO.open) return;
  pmoStop();
  PMO.open=false;PMO.el.classList.remove('pmo-in','pmo-playing');PMO.el.hidden=true;document.body.classList.remove('pmo-on');
  PMO.strip.innerHTML='';PMO.bars=[];
  if(PMO.lastFocus&&PMO.lastFocus.focus) PMO.lastFocus.focus({preventScroll:true});
}

/* ─── layout: the measures in one row, the current one in the middle ─── */
function pmoLayout(animate){
  if(!PMO.bars.length) return;
  const W=PMO.stage.clientWidth,H=PMO.stage.clientHeight;
  // a plain measure (no clef) sets the scale: zoom = how many fit across the screen
  const ref=(PMO.bars.find((b,i)=>i>0)||PMO.bars[0]).r;
  let k=W/PMO.zoom/ref.w;
  const tall=Math.max(...PMO.bars.map(b=>b.r.h));
  k=Math.min(k,(H-72)/tall); // never taller than the screen (phones on their side)
  PMO.k=k;
  const stf=Math.max(...PMO.bars.map(b=>b.r.staff));
  let x=0,top=Infinity,bot=0;
  PMO.bars.forEach(b=>{
    const w=b.r.w*k,y=(stf-b.r.staff)*k;
    Object.assign(b.el.style,{left:x+'px',top:y+'px',width:w+'px'});b.el.style.setProperty('--y',y+'px');
    b.x=x;b.w=w;x+=w;top=Math.min(top,y);bot=Math.max(bot,y+b.r.h*k);
  });
  PMO.strip.style.height=bot+'px';
  PMO.strip.style.top=Math.max(48,(H-bot)/2)+'px';
  PMO.el.style.setProperty('--pmo-k',k);
  PMO.el.querySelector('[data-a="zout"]').disabled=PMO.zoom===PMO_ZOOMS[0];
  PMO.el.querySelector('[data-a="zin"]').disabled=PMO.zoom===PMO_ZOOMS[PMO_ZOOMS.length-1];
  pmoCenter(animate);
}
function pmoCenter(animate){
  const o=PMO.ord[PMO.at];if(!o) return;
  PMO.cur=o.b;const b=PMO.bars[o.b];
  PMO.strip.classList.toggle('pmo-slide',!!animate);
  PMO.strip.style.transform=`translateX(${Math.round(PMO.stage.clientWidth/2-(b.x+b.w/2))}px)`;
  PMO.bars.forEach((x,i)=>{x.el.classList.toggle('pmo-cur',i===PMO.cur);x.el.classList.toggle('pmo-past',i<PMO.cur)});
  const parts=[];
  if(b.nm) parts.push(b.nm+(b.of>1?' · time '+(o.pass+1)+' of '+o.of:''));
  // the repeating section's label counts the times: "2 of 3"
  PMO.bars.forEach(x=>{const i=x.lbl&&x.lbl.querySelector('i');if(i) i.textContent=x.si===b.si?(o.pass+1)+' of '+o.of:''});
  parts.push('Measure '+(PMO.cur+1)+' of '+PMO.bars.length);
  PMO.pos.textContent=parts.join(' · ');
  PMO.bpmV.textContent=Math.round(b.bpm*PMO.rate);
}
// i = a place in the playing order (the arrows walk through repeats too)
function pmoGo(i,user){
  i=Math.max(0,Math.min(PMO.ord.length-1,i));
  if(user&&PMO.playing){pmoStop(true);PMO.at=i;pmoCenter(true);pmoPlay(true);return} // jump there and keep playing
  if(i===PMO.at&&user) return;
  PMO.at=i;pmoHighlight(null);pmoCenter(true);
}
// A click on a measure: that measure in the time you're on if it's in the same section, else its first time
function pmoGoBar(bi){
  const o=PMO.ord[PMO.at],same=o&&PMO.bars[o.b].si===PMO.bars[bi].si;
  const i=PMO.ord.findIndex(x=>x.b===bi&&(!same||x.pass===o.pass));
  pmoGo(i<0?PMO.ord.findIndex(x=>x.b===bi):i,true);
}
function pmoZoom(d){
  const z=PMO_ZOOMS,i=Math.max(0,Math.min(z.length-1,z.indexOf(PMO.zoom)+d));
  PMO.zoom=z[i];try{localStorage.setItem(PMO_ZOOM_KEY,String(PMO.zoom))}catch(e){}
  pmoLayout(false);
}
// Practice tempo: a step of 1 BPM on the measure you're in; sections keep their tempos relative to each other
function pmoTempo(d){
  const b=PMO.bars[PMO.cur];if(!b) return;
  const v=Math.max(40,Math.min(240,Math.round(b.bpm*PMO.rate)+d));
  PMO.rate=v/b.bpm;PMO.bpmV.textContent=v;
  PMO.el.classList.toggle('pmo-slow',Math.abs(PMO.rate-1)>1e-6);
  if(PMO.playing) Tone.getTransport().bpm.value=v;
}

/* ─── playing ─── */
function pmoToggle(){PMO.playing?pmoStop():pmoPlay()}
async function pmoPlay(jump){
  if(PMO.playing) return;
  initAudio();await Tone.start();
  const T=Tone.getTransport();
  if(isPlaying) togglePlay();
  T.stop();T.position=0;
  const bars=PMO.bars,ord=PMO.ord,from=PMO.at,b0=bars[ord[from].b];
  T.bpm.value=b0.bpm*PMO.rate;
  T.swing=isTripletDiv(b0.div)?0:b0.swing/100;T.swingSubdivision='8n';
  // count-in: the editor's Playback setting, in the first measure's meter
  const beat=T.PPQ*4/b0.tsDen,n=jump?0:PR.countIn*b0.tsNum;
  PMO.ids=[];
  for(let i=0;i<n;i++){
    const c=i%b0.tsNum+1;
    PMO.ids.push(T.schedule(t=>{metClick(c===1?'acc':'beat',t);Tone.Draw.schedule(()=>pmoCount(c),t)},Math.round(i*beat)+'i'));
  }
  const ci=Math.round(n*beat);
  if(n) PMO.ids.push(T.schedule(t=>Tone.Draw.schedule(()=>pmoCount(null),t),ci+'i'));
  // the song, from the measure you're on
  const ev=[];
  ord.forEach((o,i)=>{const b=bars[o.b];for(let s=0;s<b.steps;s++) ev.push({time:(PMO.starts[i]+s*b.stepT)+'i',o:i,s})});
  const loop=PR.loop!==false;
  PMO.part=new Tone.Part((time,e)=>{
    const b=bars[ord[e.o].b];
    if(e.s===0){
      T.bpm.setValueAtTime(b.bpm*PMO.rate,time);
      if(e.o===0||bars[ord[e.o-1].b].si!==b.si) T.swing=isTripletDiv(b.div)?0:b.swing/100;
    }
    INSTS.forEach(x=>{if(x.id==='sticking')return;if(!b.toms&&(x.id==='tom1'||x.id==='tom2'))return;trig(x.id,b.v[x.id][e.s],time)});
    pmoMet(b,e.s,time);
    Tone.Draw.schedule(()=>pmoStep(e.o,e.s),time);
    if(!loop&&e.o===ord.length-1&&e.s===b.steps-1)
      Tone.Draw.schedule(()=>{if(PMO.playing){pmoStop();PMO.at=0;pmoCenter(true)}},time+Tone.Time(b.sub).toSeconds());
  },ev);
  PMO.part.loop=loop;PMO.part.loopStart=0;PMO.part.loopEnd=PMO.total+'i';
  PMO.part.start(ci+'i',PMO.starts[from]+'i');
  T.start('+0.05');
  PMO.playing=true;pmoPaused(false);
}
function pmoStop(keep){
  const T=Tone.getTransport();
  if(PMO.part){PMO.part.stop();PMO.part.dispose();PMO.part=null}
  if(PMO.playing||PMO.ids.length){T.stop();PMO.ids.forEach(id=>T.clear(id));PMO.ids=[]}
  if(audioReady){T.bpm.value=S.bpm;applySwing()}
  PMO.playing=false;pmoCount(null);
  if(!keep){pmoHighlight(null);pmoPaused(true)}
}
function isTripletDiv(d){return d===12||d===24||d===48}
function pmoPaused(on){
  PMO.el.classList.toggle('pmo-playing',!on);
  const p=PMO.el.querySelector('.pmo-play');
  p.innerHTML=ico(on?'play-fill':'pause-fill');p.setAttribute('aria-label',on?'Play':'Pause');
}
function pmoCount(c){PMO.countEl.textContent=c||'';PMO.countEl.classList.toggle('on',!!c)}
function pmoStep(oi,s){
  if(!PMO.playing) return;
  if(oi!==PMO.at){PMO.at=oi;pmoCenter(true)}
  const b=PMO.bars[PMO.ord[oi].b],v=b.v,snd=j=>!!(v.hihat[j]||v.snare[j]||v.kick[j]||(b.toms&&(v.tom1[j]||v.tom2[j])));
  if(!snd(s)) return; // a rest: the last note stays lit, like the editor
  let n=-1;for(let j=0;j<=s;j++) if(snd(j)) n++;
  pmoHighlight(b.el.querySelector(`[data-n="${n}"]`));
}
function pmoHighlight(r){
  if(PMO.hl) PMO.hl.classList.remove('highlighted');
  PMO.hl=r;if(r) r.classList.add('highlighted');
}
// The metronome, measure by measure (sections can differ in meter and subdivision)
function pmoMet(b,step,time){
  const n=MET_PER_BEAT[S.met];if(!n) return;
  const sb=b.spb,inBeat=step%sb,stepSec=Tone.Time(b.sub).toSeconds();
  const first=step<1;
  for(let k=0;k<n;k++){
    const p=k*sb/n;
    if(p<inBeat-1e-6||p>=inBeat+1-1e-6) continue;
    metClick(k?'sub':(first&&MET.accent?'acc':'beat'),time+(p-inBeat)*stepSec);
  }
}
