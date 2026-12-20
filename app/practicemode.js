// Ritmo — Practice mode (after Arturo's Ritmo Transport prototype): the song
// full screen, no chrome. Every pass of every section is laid out in one row,
// in playing order (a Chorus that plays twice shows as Chorus 1 of 2, then
// Chorus 2 of 2). The row slides left as you play, so the measure you're on is
// always at the reading position on the left and the next one is coming in from
// the right. Settings › Direction › Down stacks the music in lines instead,
// and the page moves up a line at a time; Measures sets how many per line. While it plays the rest dims to a third, the count-in is one big
// number in the middle, and the controls fade after 2.5s (the mouse brings them
// back). Space plays and pauses, ← → pick where to start, ↑ ↓ tempo, M the
// click, Esc (or leaving full screen) goes back.
//
// Top bar: the song's title, key hints, Settings (direction, measures, count-in, click,
// stickings, dim, hide controls; saved as 'ritmo.pmo') and Exit. At the bottom a
// small floating transport: play, tempo − / + and Tap.
//
// It has its own player (a Tone.Part over the song) so the editor's sequencer,
// loop range and speed trainer are left alone. The drums go through the same
// samples, mixer and sound preset; the metronome and count-in are the editor's.
// Tempo changes here are for practice only: the song keeps its own.
//
//   openPracticeMode()  /  closePracticeMode()

const PMO={el:null,open:false,bars:[],ord:[],panels:[],at:0,playing:false,part:null,ids:[],rate:1,k:1,
  starts:[],total:0,hl:null,lastFocus:null,fs:false,pop:false,taps:[]};
const PMO_GU=new GrooveUtils();
const PMO_KEY='ritmo.pmo';
const PMO_P={dir:'down',across:0,focus:true,hide:true,stick:true,
  what:'groove',sec:0,side:false,count:0,loop:true,from:0,to:-1,times:0,trainer:false,tStart:60,tTarget:100,tStep:5,tEvery:2}; // across: measures per line, 0 = the default for the screen
try{Object.assign(PMO_P,JSON.parse(localStorage.getItem(PMO_KEY)||'{}'))}catch(e){}
const pmoAcross=()=>PMO_P.across||(PMO_P.dir==='down'||innerWidth<700?1:2); // down: one measure a line, so no line ends half empty
const pmoSave=()=>{try{localStorage.setItem(PMO_KEY,JSON.stringify(PMO_P))}catch(e){}};
const pmoTouch=()=>window.matchMedia&&matchMedia('(hover: none) and (pointer: coarse)').matches;
const pmoEsc=s=>String(s).replace(/[<&>"]/g,c=>({'<':'&lt;','&':'&amp;','>':'&gt;','"':'&quot;'})[c]);

/* ─── the song, measure by measure ─── */
const pmoHasSong=()=>typeof SONG!=='undefined'&&SONG&&SONG.sections&&SONG.sections.length;
function pmoSections(){
  if(pmoHasSong()){
    if(typeof songCommit==='function') songCommit(); // the grid's latest edits
    // This groove: the one open in the editor, on its own (no section names, no repeats)
    if(PMO_P.what!=='song'||SONG.sections.length<2){const i=Math.min(SONG.active||0,SONG.sections.length-1);return [{...SONG.sections[i],rep:1,nm:''}]}
    return SONG.sections;
  }
  return [{nm:'',g:grooveOnly()}];
}
// Permutations: the sheet from measure 1, a bar per variation, grouped (Singles, Doubles…)
function pmoPermBars(){
  const sheet=permSheet(),N=sheet[0].hh.length,sc=N/spm(),moving=S.perm.voice,bars=[];
  const groups=[...new Set(sheet.map(x=>x.group))];
  sheet.forEach(s=>{
    const v={};
    INSTS.forEach(inst=>{
      if(inst.id===moving){const src=moving==='kick'?s.kk:s.sn,ids=moving==='kick'?PERM_KK_ID:PERM_SN_ID;v[inst.id]=src.map(x=>x?(ids[x]||'o'):0)}
      else{v[inst.id]=[];for(let i=0;i<N;i++) v[inst.id].push(i%sc?0:(S.pattern[inst.id][i/sc]||0))}
    });
    const gi=groups.indexOf(s.group),inG=sheet.filter(x=>x.group===s.group),m=inG.indexOf(s);
    bars.push({si:gi,nm:s.group.nm,of:1,m,ms:inG.length,ts:'4-4',tsNum:4,tsDen:4,steps:N,div:N===48?48:32,
      sub:N===48?'32t':'32n',spb:N/4,bpm:S.bpm,swing:S.swing||0,toms:!!S.showToms,stick:!!S.showStick,v,perm:true});
  });
  return bars;
}
function secReps(sec){return Math.max(1,Math.min(16,(sec&&sec.rep)|0||1))}
function pmoBars(){
  if(PMO_P.what==='perm'&&is44()) return pmoPermBars();
  const secs=pmoSections(),bars=[];
  const named=secs.length>1||secs.some(s=>secReps(s)>1);
  secs.forEach((sec,si)=>{
    const g=sec.g,[n,d]=g.ts.split('-').map(Number),steps=GU.calc_notes_per_measure(g.div,n,d);
    const p=shownPattern(g.p),reps=secReps(sec),ms=g.measures||1;
    if(sec._si!=null) si=sec._si;
    for(let m=0;m<ms;m++){
      const v={};INSTS.forEach(x=>{const a=p[x.id]||[];v[x.id]=a.slice(m*steps,(m+1)*steps)});
      bars.push({si,nm:named?(sec.nm||'Section '+(si+1)):'',of:reps,m,ms,g,ts:g.ts,tsNum:n,tsDen:d,steps,div:g.div,
        sub:TONE_SUB[g.div]||'16n',spb:steps/n,bpm:g.bpm||S.bpm,swing:g.swing||0,toms:!!g.toms,stick:!!g.stick,v});
    }
  });
  return bars;
}
// The playing order: each section's measures, again for each pass
function pmoOrder(bars){
  const ord=[];let i=0;
  while(i<bars.length){
    let j=i;while(j<bars.length&&bars[j].si===bars[i].si) j++;
    for(let pass=0;pass<bars[i].of;pass++) for(let k=i;k<j;k++) ord.push({b:k,pass,of:bars[i].of});
    i=j;
  }
  return ord;
}

/* ─── one measure, drawn by the engine ─── Each pass of a section starts with the
   clef and time signature (like a panel of its own); measures inside a pass run on
   with a plain barline, and the very last one ends the song with the final bar. */
function pmoBarSvg(b,clef,tsig,last,stick){
  const enc=(k,map)=>encVoice(b.v[k].concat(Array(Math.max(0,b.steps-b.v[k].length)).fill(0)),map);
  let u='?TimeSig='+b.tsNum+'/'+b.tsDen+'&Div='+b.div+'&measures=1&tempo='+b.bpm+'&swing=0&H='+enc('hihat',H_MAP)+'&S='+enc('snare',S_MAP)+'&K='+enc('kick',b.perm?{...K_MAP,of:'X'}:K_MAP);
  if(b.toms) u+='&T1='+enc('tom1',T_MAP)+'&T4='+enc('tom2',T_MAP);
  if(stick) u+='&Stickings='+enc('sticking',STK_MAP);
  const base=Math.max(400,b.steps*(b.perm?14:26))+(clef?36:0)+(tsig?28:0); // room for the clef and the time signature
  let abc=PMO_GU.createABCFromGrooveData(PMO_GU.getGrooveDataFromUrlString(u),base);
  abc=abc.replace(/^T:.*\n/m,'').replace(/^%%topspace.*$/m,'%%topspace 0');
  if(!clef) abc=abc.replace(/clef=perc/,'clef=none');
  if(!tsig) abc=abc.replace(/^M:.*$/m,'M:none');
  const L=abc.split('\n'),k0=L.findIndex(l=>/^K:/.test(l));
  for(let j=k0+1;j<L.length;j++){
    if(!L[j].trim()||/^[A-Za-z]:|^%/.test(L[j])) continue;
    L[j]=L[j].replace(/\|\|(\s*)$/,(m,s)=>(last?'|]':'|')+s);
  }
  abc=L.join('\n');
  let svg=PMO_GU.renderABCtoSVG(abc).svg;
  const sc=+(svg.match(/<g transform="scale\(([\d.]+)\)">/)||[0,1])[1];
  const st=svg.match(/<path class="stroke" d="m[\d.]+ ([\d.]+)\nh[\d.]+(?:m-[\d.]+ -6h[\d.]+){4}"/);
  const vb=(svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/)||[0,base*.75,72]).slice(1).map(Number);
  svg=staffLines(svg).replace(/id="abcNoteNum_\d+_(\d+)"/g,'data-n="$1"');
  return {svg,w:vb[0],h:vb[1],staff:st?st[1]*sc:vb[1]*.8};
}

/* ─── the screen ─── */
function pmoSeg(key,opts){
  return `<div class="seg pmo-seg" data-k="${key}">`+opts.map(([v,l])=>`<button type="button" class="seg-b" data-v="${v}">${l}</button>`).join('')+'</div>';
}
function pmoSw(key){return `<label class="tog"><input type="checkbox" data-k="${key}"><span class="tog-s"></span></label>`}
function pmoRow(l,c){return `<div class="pmo-row"><span class="pmo-rl">${l}</span>${c}</div>`}
function buildPracticeMode(){
  const el=mk('div','pmo');el.hidden=true;el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label','Practice mode');el.tabIndex=-1;
  el.dataset.aaTheme='light'; // white paper in every theme: the design system's controls inside go light too
  const k=s=>`<kbd>${s}</kbd>`;
  el.innerHTML=
    `<div class="pmo-top">
      <span class="pmo-t"></span>
      <span class="pmo-hints"><span>${k('Space')} Play / pause</span><span>${k('↑')}${k('↓')} Tempo</span><span>${k('←')}${k('→')} Start point</span></span>
      <button type="button" class="pmo-ib" data-a="settings" aria-haspopup="true" aria-expanded="false">${ico('sliders-horizontal')}</button>
      <button type="button" class="pmo-ib" data-a="close">${ico('x')}</button>
    </div>
    <div class="pmo-stage"><div class="pmo-track"></div></div>
    <div class="pmo-count" aria-live="assertive" hidden></div>
    <aside class="pmo-side" aria-label="Practice settings"></aside>
    <div class="pmo-hud" role="toolbar" aria-label="Transport">
      <button type="button" class="pmo-play" data-a="play">${ico('play-fill')}</button>
      <span class="pmo-sep"></span>
      <div class="pmo-stp">
        <button type="button" class="pmo-ib" data-a="slower">${ico('minus')}</button>
        <span class="pmo-bpm"><b></b>BPM</span>
        <button type="button" class="pmo-ib" data-a="faster">${ico('plus')}</button>
      </div>
      <button type="button" class="pmo-ib pmo-tap" data-a="tap">Tap</button>
      <span class="pmo-stat" hidden></span>
    </div>`;
  document.body.appendChild(el);PMO.el=el;
  const $=s=>el.querySelector(s);
  if(typeof tip==='function'){
    tip($('.pmo-top [data-a="settings"]'),'Practice panel','What to practice, loop, speed trainer, click, mixer');
    tip($('[data-a="close"]'),'Back to editing',null,'Esc');
    $('.pmo-play')._tip=()=>[PMO.playing?'Pause':'Play',null,'Space'];$('.pmo-play').dataset.tip='Play';
    tip($('[data-a="slower"]'),'Slower','Shift for 5','↓');tip($('[data-a="faster"]'),'Faster','Shift for 5','↑');
    tip($('[data-a="tap"]'),'Tap tempo','Tap along to set the practice tempo');
  }
  PMO.track=$('.pmo-track');PMO.stage=$('.pmo-stage');
  PMO.bpmV=$('.pmo-bpm b');PMO.countEl=$('.pmo-count');PMO.popEl=$('.pmo-side');pmoBuildSide(PMO.popEl);
  el.addEventListener('click',e=>{
    const a=e.target.closest('[data-a]');
    if(a){e.stopPropagation();({slower:()=>pmoTempo(-1),faster:()=>pmoTempo(1),tap:pmoTap,settings:()=>pmoPop(!PMO.pop),close:closePracticeMode,play:pmoToggle})[a.dataset.a]();return}
    if(e.target.closest('.pmo-side')||!e.target.isConnected) return; // (a panel button that just redrew itself)
    if(PMO.pop){pmoPop(false);return} // the panel sits over the music: a click on the music closes it
    const m=e.target.closest('.pmo-m');
    if(m&&!PMO.playing&&!pmoTouch()){pmoGo(+m.dataset.i);return} // a click picks where to start
    if(pmoTouch()&&e.target.closest('.pmo-stage')) pmoToggle(); // phones: tap the music to play or pause
  });
  // keys win over the editor's while it's open (capture), and stay here
  document.addEventListener('keydown',e=>{
    if(!PMO.open) return;
    const k=e.key,stop=()=>{e.preventDefault();e.stopPropagation()};
    if(e.metaKey||e.ctrlKey||e.altKey) return;
    if(e.target.matches&&e.target.matches('.pmo-side input,.pmo-side select')&&e.key!=='Escape') return;
    pmoWake();
    if(e.code==='Space'){stop();pmoToggle()}
    else if(k==='Escape'){stop();PMO.pop?pmoPop(false):closePracticeMode()}
    else if(k==='ArrowRight'){stop();pmoGo(PMO.at+1)}
    else if(k==='ArrowLeft'){stop();pmoGo(PMO.at-1)}
    else if(k==='Home'){stop();pmoGo(0)}
    else if(k==='ArrowUp'){stop();pmoTempo(e.shiftKey?5:1)}
    else if(k==='ArrowDown'){stop();pmoTempo(e.shiftKey?-5:-1)}
    else if(k==='m'||k==='M'){stop();setMetOn(!metOn());pmoSyncPop()}
    else if(k==='Tab'&&!PMO.pop){stop()} // nothing to tab to behind it
    else if(e.target.closest&&e.target.closest('.pmo-side')) return; // typing in the panel's fields
    else stop(); // the editor's shortcuts stay off while practicing
  },true);
  ['pointermove','pointerdown'].forEach(t=>el.addEventListener(t,pmoWake));
  window.addEventListener('resize',()=>{if(PMO.open) pmoLayout(false)});
  // Esc in real full screen is taken by the browser, so leaving full screen also leaves practice
  document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&PMO.fs){PMO.fs=false;closePracticeMode()}else if(PMO.open) pmoLayout(false)});
}
function pmoPop(on){
  PMO.pop=on;
  PMO.el.classList.toggle('pmo-side-on',on);
  PMO.el.querySelector('.pmo-top [data-a="settings"]').setAttribute('aria-expanded',on);
  if(on){pmoSyncSide();if(typeof uiSnd==='function') uiSnd('open')}
  pmoWake();
}
const pmoSheet=()=>innerWidth<900;
function openPracticeMode(){
  if(!PMO.el) buildPracticeMode();
  if(PMO.open) return;
  if(isPlaying) togglePlay(); // one player at a time
  closePops(null);
  PMO.rate=1;PMO.at=0;PMO.hl=null;PMO.taps=[];
  pmoLoad();
  const t=(lq('#titleIn').value||'').trim(),a=(lq('#authorIn')&&lq('#authorIn').value||'').trim();
  PMO.el.querySelector('.pmo-t').textContent=(t||'Untitled groove')+(a?' · '+a:'');
  PMO.el.hidden=false;PMO.open=true;document.body.classList.add('pmo-on');
  PMO.lastFocus=document.activeElement;PMO.el.focus({preventScroll:true});
  pmoAdopt(true);pmoPop(false);pmoPaused(true);pmoRender();pmoSyncSide();
  requestAnimationFrame(()=>PMO.el.classList.add('pmo-in'));
  if(typeof uiSnd==='function') uiSnd('open',1.12);
  const de=document.documentElement;
  if(de.requestFullscreen&&!document.fullscreenElement&&!pmoTouch())
    de.requestFullscreen().then(()=>{PMO.fs=true}).catch(()=>{});
}
function closePracticeMode(){
  if(!PMO.open) return;
  pmoStop();
  PMO.open=false;PMO.el.classList.remove('pmo-in','pmo-playing','pmo-idle');PMO.el.hidden=true;document.body.classList.remove('pmo-on');
  clearTimeout(PMO.idleT);pmoPop(false);pmoAdopt(false);
  PMO.track.innerHTML='';PMO.bars=[];PMO.panels=[];
  if(typeof uiSnd==='function') uiSnd('open',.84,.8);
  const wasFs=PMO.fs;PMO.fs=false;if(wasFs&&document.fullscreenElement) document.exitFullscreen().catch(()=>{});
  if(PMO.lastFocus&&PMO.lastFocus.focus) PMO.lastFocus.focus({preventScroll:true});
}

/* ─── the music: one group per pass of a section (a line of its own going down,
   split into lines of N measures; side by side going sideways) ─── */
function pmoRender(){
  if(!PMO.open) return;
  const el=PMO.el,down=PMO_P.dir==='down',N=pmoAcross();
  el.dataset.dir=down?'down':'row';
  el.classList.toggle('pmo-nofocus',!PMO_P.focus);
  const bars=PMO.bars,ord=PMO.ord,cache={};
  PMO.track.innerHTML='';PMO.panels=[];
  let grp=null,row=null,n=0;
  ord.forEach((o,i)=>{
    const b=bars[o.b],head=b.m===0,last=i===ord.length-1,stick=b.stick&&PMO_P.stick;
    const brk=head||!grp||(down&&n>=N); // a new pass, or (going down) a full line
    if(brk){
      grp=mk('div','pmo-sec');grp.dataset.si=b.si;n=0;
      if(head&&b.nm) grp.appendChild(mk('div','pmo-h',`<span class="pmo-num">${b.si+1}</span><span class="pmo-lbl">${pmoEsc(b.nm)}</span>${o.of>1?`<i>${o.pass+1} of ${o.of}</i>`:''}`));
      else if(down&&b.nm) grp.appendChild(mk('div','pmo-h pmo-h-cont')); // keeps the lines evenly spaced
      row=mk('div','pmo-row-m');grp.appendChild(row);PMO.track.appendChild(grp);
    }
    const clef=brk,tsig=head||i===0;
    const key=o.b+'/'+clef+'/'+tsig+'/'+last+'/'+stick;
    let r=cache[key];
    if(!r){try{r=cache[key]=pmoBarSvg(b,clef,tsig,last,stick)}catch(e){r={svg:'',w:300,h:72,staff:55}}}
    const m=mk('div','pmo-m');m.dataset.i=i;m.setAttribute('aria-label','Measure '+(i+1));
    m.innerHTML=r.svg;
    const svg=m.querySelector('svg');
    if(svg){svg.removeAttribute('width');svg.removeAttribute('height');svg.setAttribute('preserveAspectRatio','xMinYMin meet');}
    row.appendChild(m);n++;
    PMO.panels.push({o,b,r,el:m,grp});
  });
  PMO.hl=null;
  pmoMarkRange();
  pmoLayout(false);
}
function pmoLayout(animate){
  if(!PMO.panels.length) return;
  const W=PMO.stage.clientWidth,H=PMO.stage.clientHeight,down=PMO_P.dir==='down',N=pmoAcross();
  const plain=(PMO.panels.find(p=>p.b.m>0)||PMO.panels.find((p,i)=>i>0)||PMO.panels[0]).r;
  const tall=Math.max(...PMO.panels.map(p=>p.r.h));
  const pad=Math.max(innerWidth<900?16:24,W*.04);
  // Measures: N plain measures fill the line (a clef and time signature take a little more)
  const room=down?Math.min(N===1?960:1600,W-2*pad):W-2*pad-(N>1?0:W*.04);
  let k=(room/N)/(plain.w+(down?(36+28)/N:0));
  if(!down) k=Math.min(k,(H*.66)/tall); // never taller than two thirds of the screen
  PMO.k=k;
  const stf=Math.max(...PMO.panels.map(p=>p.r.staff));
  // going down, every line fills the same width (a line with a time signature is scaled a hair smaller)
  const lineK=new Map();
  if(down) PMO.panels.forEach(p=>lineK.set(p.grp,(lineK.get(p.grp)||0)+p.r.w));
  PMO.panels.forEach(p=>{
    const kk=down?Math.min(k*1.6,room*Math.min(1,[...p.grp.querySelectorAll('.pmo-m')].length/N)/lineK.get(p.grp)):k;
    p.el.style.width=(p.r.w*kk)+'px';
    p.el.style.marginTop=((stf-p.r.staff)*kk)+'px'; // staff lines line up across measures
  });
  PMO.track.style.width=down?room+'px':'';
  pmoFocus(!animate);
}
// The measure you're on goes to the reading position (centered when one at a time)
function pmoFocus(jump){
  const p=PMO.panels[PMO.at];if(!p) return;
  const down=PMO_P.dir==='down';
  PMO.panels.forEach((x,i)=>x.el.classList.toggle('live',i===PMO.at));
  // sideways, the live section's name rides along with the measure you're on, so it never slides off
  PMO.track.querySelectorAll('.pmo-sec').forEach(g=>{const on=g===p.grp,h=g.querySelector('.pmo-h');g.classList.toggle('live',on);
    if(h) h.style.transform=on&&!down?`translateX(${p.el.offsetLeft-g.offsetLeft}px)`:''});
  const W=PMO.stage.clientWidth,H=PMO.stage.clientHeight,tr=PMO.track;
  let v;
  if(down){ // the line you're on near the top, the next lines under it
    const top=p.grp.offsetTop,read=16; // the line you're on starts the page: no half-cut line above it
    v=`translate(${Math.round((W-tr.offsetWidth)/2)}px,${Math.round(read-top)}px)`;
    // a line that would be cut by the bottom edge stays hidden until the page moves up to it
    const dy=read-top;
    PMO.track.querySelectorAll('.pmo-sec').forEach(g=>g.classList.toggle('pmo-cut',g.offsetTop+dy+g.offsetHeight>H));
  }else{
    const read=Math.max(innerWidth<900?16:24,W*.04);
    v=`translateX(${Math.round(read-p.el.offsetLeft)}px)`; // the track is the measures' offset parent
    PMO.track.querySelectorAll('.pmo-cut').forEach(g=>g.classList.remove('pmo-cut'));
  }
  if(jump){tr.style.transition='none';tr.style.transform=v;void tr.offsetWidth;tr.style.transition=''}
  else tr.style.transform=v;
  pmoPos();
}
function pmoPos(beat){
  const p=PMO.panels[PMO.at];if(!p) return;
  PMO.bpmV.textContent=Math.round(p.b.bpm*PMO.rate);
  PMO.el.classList.toggle('pmo-slow',Math.abs(PMO.rate-1)>1e-6);
}
// "Loop 2 of 4" in the transport, while a loop has a count or the trainer runs
function pmoStat(){
  const el=PMO.el&&PMO.el.querySelector('.pmo-stat');if(!el) return;
  const show=PMO.run&&PMO_P.loop&&(PMO_P.times||pmoTrainer());
  el.hidden=!show;if(show) el.textContent='Loop '+(PMO.run.pass+1)+(PMO_P.times?' of '+PMO_P.times:'');
  pmoPos();
}
// i = a place in the playing order. Before you press play: pick where to start
function pmoGo(i){
  if(PMO.playing) return;
  const [f,t]=pmoRange();i=Math.max(f,Math.min(t,i)); // inside the loop
  if(i===PMO.at) return;
  PMO.at=i;pmoHighlight(null);pmoFocus(false);
}
// Practice tempo: a step on the measure you're in; sections keep their tempos relative to each other
function pmoSetBpm(v){
  const p=PMO.panels[PMO.at];if(!p) return;
  v=Math.max(40,Math.min(240,Math.round(v)));
  PMO.rate=v/p.b.bpm;PMO.bpmV.textContent=v;
  PMO.el.classList.toggle('pmo-slow',Math.abs(PMO.rate-1)>1e-6);
  if(PMO.playing) Tone.getTransport().bpm.value=v;
}
function pmoTempo(d){const p=PMO.panels[PMO.at];if(p) pmoSetBpm(Math.round(p.b.bpm*PMO.rate)+d)}
function pmoTap(){
  const now=performance.now(),t=PMO.taps=PMO.taps.filter(x=>now-x<2500);t.push(now);
  if(t.length<2) return;
  const gaps=t.slice(1).map((x,i)=>x-t[i]),avg=gaps.reduce((a,b)=>a+b,0)/gaps.length;
  pmoSetBpm(60000/avg);
}
// The controls fade while it plays (Settings › Hide controls); the mouse or a key brings them back
function pmoWake(){
  if(!PMO.open) return;
  PMO.el.classList.remove('pmo-idle');clearTimeout(PMO.idleT);
  PMO.idleT=setTimeout(()=>{if(PMO.open&&PMO.playing&&PMO_P.hide&&!PMO.pop) PMO.el.classList.add('pmo-idle')},2500);
}

/* ─── playing ─── */
function pmoToggle(){PMO.playing?pmoStop():pmoPlay()}
async function pmoPlay(){
  if(PMO.playing) return;
  initAudio();await Tone.start();
  const T=Tone.getTransport();
  if(isPlaying) togglePlay();
  T.stop();T.position=0;
  const bars=PMO.bars,ord=PMO.ord,from=PMO.at,b0=bars[ord[from].b];
  T.swing=isTripletDiv(b0.div)?0:b0.swing/100;T.swingSubdivision='8n';
  const [f,t]=pmoRange();if(from<f||from>t) PMO.at=f;
  const at=PMO.at,bf=bars[ord[f].b];
  // speed trainer: from its start tempo, a step every N loops (practice only: the song keeps its tempo)
  PMO.run={pass:0,begun:false};
  if(pmoTrainer()) PMO.rate=PMO_P.tStart/bf.bpm;
  T.bpm.value=bars[ord[at].b].bpm*PMO.rate;
  // count-in, in the first measure's meter
  const beat=T.PPQ*4/b0.tsDen,n=PMO_P.count*b0.tsNum;
  PMO.ids=[];
  for(let i=0;i<n;i++){
    const c=i%b0.tsNum+1;
    PMO.ids.push(T.schedule(t=>{metClick(c===1?'acc':'beat',t);Tone.Draw.schedule(()=>pmoCount(c),t)},Math.round(i*beat)+'i'));
  }
  const ci=Math.round(n*beat);
  if(n) PMO.ids.push(T.schedule(t=>Tone.Draw.schedule(()=>pmoCount(null),t),ci+'i'));
  // the measures that play, from the one you're on
  const ev=[];
  for(let i=f;i<=t;i++){const b=bars[ord[i].b];for(let s=0;s<b.steps;s++) ev.push({time:(PMO.starts[i]+s*b.stepT)+'i',o:i,s})}
  const loop=PMO_P.loop;
  PMO.part=new Tone.Part((time,e)=>{
    const b=bars[ord[e.o].b];
    if(e.o===f&&e.s===0){
      if(PMO.run.begun){
        PMO.run.pass++;
        if(PMO_P.times&&PMO.run.pass>=PMO_P.times){Tone.Draw.schedule(()=>{if(PMO.playing){pmoStop();PMO.at=f;pmoFocus(true)}},time);PMO.part.mute=true;return}
        if(pmoTrainer()&&PMO.run.pass%Math.max(1,PMO_P.tEvery)===0){
          const cur=bf.bpm*PMO.rate,dir=Math.sign(PMO_P.tTarget-cur);
          if(dir){let v=cur+dir*PMO_P.tStep;if((v-PMO_P.tTarget)*dir>0) v=PMO_P.tTarget;PMO.rate=v/bf.bpm}
        }
      }
      Tone.Draw.schedule(pmoStat,time);
    }
    PMO.run.begun=true;
    if(e.s===0){
      T.bpm.setValueAtTime(b.bpm*PMO.rate,time);
      if(e.o===0||bars[ord[e.o-1].b].si!==b.si) T.swing=isTripletDiv(b.div)?0:b.swing/100;
    }
    INSTS.forEach(x=>{if(x.id==='sticking')return;if(!b.toms&&(x.id==='tom1'||x.id==='tom2'))return;trig(x.id,b.v[x.id][e.s],time)});
    pmoMet(b,e.s,time);
    Tone.Draw.schedule(()=>pmoStep(e.o,e.s),time);
    if(!loop&&e.o===t&&e.s===b.steps-1)
      Tone.Draw.schedule(()=>{if(PMO.playing){pmoStop();PMO.at=f;pmoFocus(true)}},time+Tone.Time(b.sub).toSeconds());
  },ev);
  PMO.part.loop=loop;PMO.part.loopStart=PMO.starts[f]+'i';PMO.part.loopEnd=(PMO.starts[t+1]||PMO.total)+'i';
  PMO.part.start(ci+'i',PMO.starts[at]+'i');
  T.start('+0.05');
  PMO.playing=true;pmoPaused(false);pmoPos();pmoWake();
}
function pmoStop(){
  const T=Tone.getTransport();
  if(PMO.part){PMO.part.stop();PMO.part.dispose();PMO.part=null}
  if(PMO.playing||PMO.ids.length){T.stop();PMO.ids.forEach(id=>T.clear(id));PMO.ids=[]}
  if(audioReady){T.bpm.value=S.bpm;applySwing()}
  if(PMO.run&&pmoTrainer()) PMO.rate=1; // the trainer's tempo was for that run
  PMO.playing=false;PMO.run=null;pmoCount(null);pmoHighlight(null);pmoPaused(true);pmoStat();
  if(PMO.open){pmoPos();pmoWake()}
}
function isTripletDiv(d){return d===12||d===24||d===48}
function pmoPaused(on){
  PMO.el.classList.toggle('pmo-playing',!on);
  const p=PMO.el.querySelector('.pmo-play');
  p.innerHTML=ico(on?'play-fill':'pause-fill');p.setAttribute('aria-label',on?'Play':'Pause');
}
// Big count-in numbers over the stage, one pop per beat
function pmoCount(c){
  const el=PMO.countEl;
  if(!c){el.hidden=true;el.dataset.n='';PMO.el.classList.remove('pmo-counting');return}
  if(el.dataset.n===String(c)) return;
  el.dataset.n=c;el.hidden=false;el.textContent=c;PMO.el.classList.add('pmo-counting');
  el.classList.remove('beat');void el.offsetWidth;el.classList.add('beat');
}
function pmoStep(oi,s){
  if(!PMO.playing) return;
  // looping back to the top jumps instead of sliding back
  if(oi!==PMO.at){const back=oi<PMO.at;PMO.at=oi;pmoFocus(back)}
  const p=PMO.panels[oi],b=p.b,v=b.v;
  if(s%b.spb===0) pmoPos(s/b.spb+1);
  const snd=j=>!!(v.hihat[j]||v.snare[j]||v.kick[j]||(b.toms&&(v.tom1[j]||v.tom2[j])));
  if(!snd(s)) return; // a rest: the last note stays lit, like the editor
  let n=-1;for(let j=0;j<=s;j++) if(snd(j)) n++;
  pmoHighlight(p.el.querySelector(`[data-n="${n}"]`));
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

/* ─── what you practice, and how ─── (exploration, 2026-12-20: every practice
   setting lives here now, not in the editor. The editor just loops what's on the grid.)
   A panel on the left (a sheet over the music on phones): Practice (the song, one
   section, or permutations), Permutations, Loop, Speed trainer, Click, Mixer, View.
   The permutations' options and the mixer are the editor's own controls, moved in
   while practice mode is open and back when it closes. */
function pmoLoad(){
  PMO.bars=pmoBars();PMO.ord=pmoOrder(PMO.bars);
  PMO.bars.forEach(b=>{b.stepT=Tone.Time(b.sub).toTicks()});
  PMO.starts=[];let t0=0;
  PMO.ord.forEach(o=>{const b=PMO.bars[o.b];PMO.starts.push(t0);t0+=b.steps*b.stepT});
  PMO.total=t0;
  const [f,t]=pmoRange();PMO.at=Math.max(f,Math.min(t,PMO.at));
}
// The measures that play, as places in the playing order ([first, last])
function pmoRange(){
  const last=Math.max(0,(PMO.ord.length||1)-1);
  if(!PMO_P.loop) return [0,last];
  const t=PMO_P.to<0?last:Math.min(PMO_P.to,last);
  return [Math.min(PMO_P.from,t),t];
}
const pmoTrainer=()=>PMO_P.loop&&PMO_P.trainer;
// A section that folds: the design system's collapse (an on/off switch can sit in its header)
function pmoSideSec(key,name,open,html,sw){
  return `<details class="aa-collapse pmo-ss" data-s="${key}"${open?' open':''}><summary>${name}${sw?`<span class="aa-collapse-actions">${pmoSw(sw)}</span>`:''}</summary><div class="aa-collapse-body pmo-sb"><div class="gp">${html}</div></div></details>`;
}
function pmoGr(l,c,cls){return `<div class="gp-row${cls?' '+cls:''}"><span class="gp-l">${l}</span><div class="gp-c">${c}</div></div>`}
function pmoNum(k,min,max,lbl,u){return `<label class="pr-f"><span class="pr-lbl">${lbl}</span><input type="number" class="pr-in" data-k="${k}" min="${min}" max="${max}" inputmode="numeric" aria-label="${lbl}"><span class="pr-u">${u}</span></label>`}
function pmoBuildSide(side){
  // Two tabs (the design system's): Practice = the mode and its options; Settings = what applies to every mode
  side.innerHTML=
    `<div class="pmo-side-h"><div class="aa-tabs" role="tablist" aria-label="Practice panel"><button type="button" role="tab" aria-selected="true" data-tab="practice">Practice</button><button type="button" role="tab" aria-selected="false" tabindex="-1" data-tab="settings">Settings</button></div><button type="button" class="pmo-ib pmo-side-x pmo-side-hide" data-a="settings" aria-label="Hide the panel">${ico('panel-right-close')}</button><button type="button" class="pmo-ib pmo-side-x pmo-side-close" data-a="settings" aria-label="Close">${ico('x')}</button></div>
    <div class="pmo-side-scroll">
    <div class="pmo-tab" data-tab="practice" role="tabpanel">
    <div class="pmo-modes">`+pmoSeg('what',[['groove','Groove'],['song','Song'],['perm','Permutations']]).replace('class="seg pmo-seg"','class="seg pmo-seg pmo-what"')+
      `<p class="pmo-note pmo-what-note"></p></div>
    <div class="aa-sections">`+
    `<div class="pmo-ss pmo-perm" data-s="perm"><div class="pmo-perm-slot"></div></div>`+
    pmoSideSec('loop','Loop',true,
      pmoGr('From','<select class="sel pmo-sel" data-k="from" aria-label="First measure"></select>','pmo-r-loop')+
      pmoGr('To','<select class="sel pmo-sel" data-k="to" aria-label="Last measure"></select>','pmo-r-loop')+
      pmoGr('Repeat',pmoSeg('times',[[0,'∞'],[2,'2×'],[4,'4×'],[8,'8×']]),'pmo-r-loop')+
      '<p class="pmo-note pmo-loop-note"></p>','loop')+
    pmoSideSec('trainer','Speed trainer',true,
      `<div class="pr-grid pmo-train">${pmoNum('tStart',40,240,'Start','BPM')}${pmoNum('tTarget',40,240,'Target','BPM')}${pmoNum('tStep',1,40,'Step','BPM')}${pmoNum('tEvery',1,32,'Every','loops')}</div>`+
      '<p class="pmo-note pmo-train-note"></p>','trainer')+
    `</div></div>
    <div class="pmo-tab" data-tab="settings" role="tabpanel" hidden><div class="aa-sections">`+
    pmoSideSec('click','Count-in and click',true,
      pmoGr('Count-in',pmoSeg('count',[[0,'Off'],[1,'1 bar'],[2,'2 bars']]))+
      pmoGr('Click',pmoSw('click'))+
      pmoGr('Rate',pmoSeg('rate',[['4','4th'],['8','8th'],['3','Trip'],['16','16th']]),'pmo-r-rate'))+
    `<details class="aa-collapse pmo-ss" data-s="mix" open><summary>Mixer</summary><div class="aa-collapse-body pmo-sb pmo-mix-slot"></div></details>`+
    pmoSideSec('view','View',true,
      pmoGr('Direction',pmoSeg('dir',[['down','Down'],['row','Sideways']]))+
      pmoGr('Measures',pmoSeg('across',[[1,'1'],[2,'2'],[3,'3'],[4,'4']]))+
      pmoGr('Stickings',pmoSw('stick'))+
      pmoGr('Dim other parts',pmoSw('focus'))+
      pmoGr('Hide controls',pmoSw('hide')))+
    `</div></div></div>`;
  side.querySelectorAll('[role="tab"]').forEach(t=>t.addEventListener('click',()=>{
    side.querySelectorAll('[role="tab"]').forEach(x=>{const on=x===t;x.setAttribute('aria-selected',on);x.tabIndex=on?0:-1});
    side.querySelectorAll('.pmo-tab').forEach(x=>x.hidden=x.dataset.tab!==t.dataset.tab);
    side.querySelector('.pmo-side-scroll').scrollTop=0;
  }));
  const reload=()=>{const was=PMO.playing;if(was) pmoStop();pmoLoad();pmoRender();pmoSyncSide();if(was) pmoPlay()};
  side.addEventListener('click',e=>{
    // a switch in a section's header flips itself, not the section
    const hs=e.target.closest('summary .tog');
    if(hs){e.preventDefault();const i=hs.querySelector('input');i.checked=!i.checked;i.dispatchEvent(new Event('change',{bubbles:true}));return}
    const b=e.target.closest('.pmo-seg .seg-b');
    if(b){
      const key=b.parentElement.dataset.k,v=b.dataset.v;
      if(key==='rate'){metLastRate=v;S.met=v;syncControls()}
      else if(key==='what'||key==='sec'){PMO_P[key]=key==='sec'?+v:v;PMO_P.from=0;PMO_P.to=-1;PMO.at=0;pmoSave();reload();return}
      else if(key==='times'||key==='count'||key==='across'){PMO_P[key]=+v;pmoSave()}
      else{PMO_P[key]=v;pmoSave()}
      pmoSyncSide();if(key==='dir'||key==='across') pmoRender();
      return;
    }
    if(e.target.closest('.pmo-perm-slot')) setTimeout(reload,0); // the editor's own handlers run first
  });
  side.addEventListener('change',e=>{
    const t=e.target,key=t.dataset.k;
    if(e.target.closest('.pmo-perm-slot')){setTimeout(reload,0);return}
    if(!key) return;
    if(key==='sec'){PMO_P.sec=+t.value;PMO_P.from=0;PMO_P.to=-1;PMO.at=0;pmoSave();reload();return}
    if(key==='click'){setMetOn(t.checked)}
    else if(key==='from'||key==='to'){
      const v=+t.value,last=PMO.ord.length-1;
      if(key==='from'){PMO_P.from=v;if(pmoRange()[1]<v) PMO_P.to=v===last?-1:v}
      else{PMO_P.to=v===last?-1:v;if(PMO_P.from>v) PMO_P.from=v}
      pmoSave();PMO.at=Math.max(pmoRange()[0],Math.min(pmoRange()[1],PMO.at));pmoMarkRange();pmoFocus(false);
    }
    else if(/^t[A-Z]/.test(key)){const lim={tStart:[40,240],tTarget:[40,240],tStep:[1,40],tEvery:[1,32]}[key];PMO_P[key]=Math.max(lim[0],Math.min(lim[1],Math.round(+t.value)||lim[0]));pmoSave()}
    else{PMO_P[key]=t.checked;if(key==='trainer'&&t.checked) PMO_P.loop=true;pmoSave();
      if(key==='stick'||key==='focus') pmoRender();
      if(key==='loop'){pmoMarkRange()}}
    pmoSyncSide();
  });
}
function pmoSyncSide(){
  const p=PMO.popEl;if(!p) return;
  const song=pmoHasSong()&&SONG.sections.length>1,ok44=is44();
  if(PMO_P.what==='section'||PMO_P.what==='song'&&!song) PMO_P.what='groove';
  const val={what:PMO_P.what,sec:PMO_P.sec,dir:PMO_P.dir,across:pmoAcross(),count:PMO_P.count,times:PMO_P.times,rate:S.met==='off'?metLastRate:S.met};
  p.querySelectorAll('.pmo-seg').forEach(s=>s.querySelectorAll('.seg-b').forEach(b=>b.classList.toggle('on',String(val[s.dataset.k])===b.dataset.v)));
  const segWhat=p.querySelector('[data-k="what"]');
  segWhat.querySelector('[data-v="song"]').hidden=!song; // a lone groove has no song to play
  segWhat.querySelector('[data-v="perm"]').disabled=!ok44;
  p.querySelector('[data-s="perm"]').hidden=PMO_P.what!=='perm';
  const n=PMO.ord.length,secN=new Set(PMO.bars.map(b=>b.si)).size;
  p.querySelector('.pmo-what-note').textContent=
    PMO_P.what==='perm'?'Measure 1 of the groove becomes a practice sheet: the hi-hat stays, and the kick or snare moves through every variation. Your groove isn\u2019t changed.'
    :PMO_P.what==='song'?'Every section in order, each repeat written out.'
    :'The groove you\u2019re editing, on its own: a beat to lock in, or a fill.'+(ok44?'':' Permutations need 4/4.');
  p.querySelectorAll('input[data-k]').forEach(i=>{const k=i.dataset.k;
    if(i.type==='checkbox') i.checked=k==='click'?metOn():!!PMO_P[k];
    else if(document.activeElement!==i) i.value=PMO_P[k]});
  p.querySelector('.pmo-r-rate').classList.toggle('off',!metOn());
  // loop range: the measures in playing order, named after their section
  const [f,t]=pmoRange();
  const lbl=i=>{const o=PMO.ord[i],b=PMO.bars[o.b];return (i+1)+(b.nm?' · '+b.nm+(o.of>1?' '+(o.pass+1):''):'')};
  p.querySelectorAll('.pmo-sel').forEach(sel=>{
    if(sel.options.length!==n||sel.dataset.sig!==PMO_P.what+PMO_P.sec) {sel.innerHTML=PMO.ord.map((o,i)=>`<option value="${i}">${pmoEsc(lbl(i))}</option>`).join('');sel.dataset.sig=PMO_P.what+PMO_P.sec}
    sel.value=sel.dataset.k==='from'?f:t;});
  p.querySelectorAll('.pmo-r-loop').forEach(r=>{r.classList.toggle('off',!PMO_P.loop);if(r.querySelector('select')) r.hidden=n<2});
  const reps=PMO_P.times?PMO_P.times+' times':'until you stop',part=f>0||t<n-1;
  p.querySelector('.pmo-loop-note').textContent=!PMO_P.loop?'Plays through once, then stops.'
    :(part?'Loops '+(f===t?'measure '+(f+1):'measures '+(f+1)+'\u2013'+(t+1)):'Loops all of it')+', '+reps+'.';
  p.querySelector('.pmo-train').classList.toggle('off',!PMO_P.trainer);
  const up=PMO_P.tTarget>=PMO_P.tStart;
  p.querySelector('.pmo-train-note').textContent=PMO_P.tStart===PMO_P.tTarget?'Start and target are the same.'
    :'Starts at '+PMO_P.tStart+' BPM and '+(up?'adds ':'takes off ')+PMO_P.tStep+' every '+(PMO_P.tEvery>1?PMO_P.tEvery+' loops':'loop')+' until '+PMO_P.tTarget+'.'+(PMO_P.trainer||PMO_P.loop?'':' Turns Loop on.');
}
// Measures outside the loop fade
function pmoMarkRange(){
  const [f,t]=pmoRange();
  PMO.panels.forEach((p,i)=>p.el.classList.toggle('out',i<f||i>t));
}
// The editor's permutation options and mixer move in while practice mode is open
const PMO_ADOPT=[['#permBody','.pmo-perm-slot'],['#mixer','.pmo-mix-slot'],['.mix-sound','.pmo-mix-slot']];
function pmoAdopt(on){
  if(!PMO.adopted) PMO.adopted=[];
  if(on){
    PMO_ADOPT.forEach(([src,slot])=>{const n=document.querySelector(src);if(!n||PMO.popEl.contains(n)) return;
      PMO.adopted.push([n,n.parentNode,n.nextSibling]);PMO.popEl.querySelector(slot).appendChild(n)});
  }else{
    PMO.adopted.reverse().forEach(([n,par,next])=>par.insertBefore(n,next));PMO.adopted=[];
  }
}
