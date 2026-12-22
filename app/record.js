// Ritmo — Record: play the groove on drum pads and the notes land on the grid (and the sheet) as you play,
// the way GarageBand and Logic record (Arturo, 2026-12-22).
//
//   Pads      the design system's drum pads (.aa-pads, music.css). Mouse, touch (several fingers) or keys:
//             left hand W E R / S D F, right hand U I O / J K L. They always sound; they only write while recording.
//   Timeline  the strip above the pads: the measures along the top, the notes and the playhead under them.
//             Click a measure to pick it (drag or shift-click for several, click again for all): only the picked
//             ones play and record. Drag over the notes to scrub; Play starts there. + adds a measure and picks it.
//   Record    (Enter) count-in, then the picked measures loop and every hit is moved to the nearest grid step.
//             Each loop adds to the last one. Record again = stop writing, keep playing. Play / Space = stop.
//   On top · Replace   add to what's in those measures (default), or clear them first.
//   Start over (Backspace) throws this take away and counts in again.
//   Undo      one step per loop, so it takes off the last layer, also while playing.
//
// The pads take the grid's place in the dock and its toolbar becomes the record bar (Arturo picked this over a
// panel from the side, 2026-12-22).
// audio.js calls recStep() on every step, recSkips() before a note, recDraw() with the playhead;
// practice.js calls recStopped() whenever playback stops.

// [voice, note, name, key]: the two hands, back row first
const REC_PADS=[
  [['snare','x','Rim','W'],['snare','O','Accent','E'],['tom1','o','Hi tom','R'],
   ['snare','g','Ghost','S'],['snare','o','Snare','D'],['kick','o','Kick','F']],
  [['tom2','o','Lo tom','U'],['hihat','cr','Crash','I'],['hihat','rb','Bell','O'],
   ['hihat','x','Hi-hat','J'],['hihat','o','Open','K'],['hihat','rd','Ride','L']]
];
// sel: the picked measures [first, last], null = all · pos: the step the playhead rests on while stopped
const REC={open:false,on:false,busy:false,countIn:true,replace:false,sel:null,pos:0,scrub:false,hits:0,ring:[],skip:{},begun:false,fresh:true,rev:-1,base:null,metWas:false,vol:{},els:{}};
try{Object.assign(REC,JSON.parse(localStorage.getItem('ritmo.rec')||'{}'))}catch(e){}
function saveRec(){try{localStorage.setItem('ritmo.rec',JSON.stringify({countIn:REC.countIn,replace:REC.replace}))}catch(e){}}

/* ─── the clock ─── which step a hit belongs to. The sequencer reports every step it schedules with its exact
   time (swing and tempo changes included), so a hit just takes the nearest one. */
function recStep(step,time){
  REC.ring.push({step,time});if(REC.ring.length>12) REC.ring.shift();
  if(step===PM.from&&REC.begun) REC.fresh=true; // a new loop: its own undo step
  REC.begun=true;
}
// How far step s is pushed back by swing (the same curve Tone's transport uses)
function recSwing(s,dur){
  const amt=isTriplet()?0:S.swing/100;if(!amt) return 0;
  const T=Tone.getTransport(),sw=T.PPQ/2,tk=s*Tone.Time(PM.sub).toTicks();
  if(tk%T.PPQ===0||tk%(sw*2)===0) return 0;
  return Math.sin(tk%(sw*2)/(sw*2)*Math.PI)*amt*(sw*2/3)*(60/T.bpm.value/T.PPQ);
}
// Now, as the player hears it: minus the time sound takes to reach the speakers (long on Bluetooth)
function recNow(e){
  const raw=Tone.getContext().rawContext,n=raw._nativeAudioContext||raw._nativeContext||raw;
  const lat=Math.min(.35,n.outputLatency||n.baseLatency||0);
  const late=e&&e.timeStamp?Math.max(0,Math.min(.1,(performance.now()-e.timeStamp)/1000)):0; // the page was busy
  return raw.currentTime-lat-late;
}
function recTarget(t){
  const dur=Tone.Time(PM.sub).toSeconds(),R=REC.ring,c=R.slice();
  if(R.length){
    const l=R[R.length-1],n=l.step+1>=PM.to?PM.from:l.step+1;
    c.push({step:n,time:l.time-recSwing(l.step,dur)+dur+recSwing(n,dur),next:true});
  }else if(RUN){ // still counting in: only the first step can be meant
    const T=Tone.getTransport();
    c.push({step:PM.from+recFrom(),time:t+(RUN.ci-T.getTicksAtTime(t))*60/T.bpm.value/T.PPQ,next:true});
  }
  let b=null;c.forEach(x=>{if(!b||Math.abs(x.time-t)<Math.abs(b.time-t)) b=x});
  if(!b||Math.abs(b.time-t)>dur||(R.length<2&&b.time-t>dur/2)) return null; // playing along with the count-in
  return b;
}
// A hit played a little early was already heard: the sequencer leaves that note out once
function recSkips(inst,step){if(REC.skip[inst]!==step) return false;delete REC.skip[inst];return true}

/* ─── a hit ─── */
function recSound(inst,type){
  const key=({hihat:'hh_',snare:'sn_',kick:'kk_',tom1:'t1_',tom2:'t2_'})[inst]+type;
  if(!players||!players.loaded||!players.has(key)) return;
  // its own voice, right now: the sequencer's players run 0.1 s ahead and would cut each other off
  const ch=mixChOf(key);
  if(!REC.vol[ch]) REC.vol[ch]=new Tone.Volume(0).connect(fx.ch[ch]);
  REC.vol[ch].volume.value=mixDb(ch);
  new Tone.ToneBufferSource(players.player(key).buffer).connect(REC.vol[ch]).start(Tone.immediate());
}
function recHit(pad,e){
  const [inst,type]=pad,el=REC.els[pad[3]];
  if(el.disabled) return;
  const t=audioReady?recNow(e):0;
  initAudio();if(Tone.getContext().state!=='running') Tone.start();
  recSound(inst,type);
  el.classList.remove('is-hit');void el.offsetWidth;el.classList.add('is-hit');
  if(!REC.on||!isPlaying||!PM) return;
  const at=recTarget(t);if(!at||at.step>=numSteps()) return;
  if(REC.fresh||REC.rev!==editRev){pushUndo();REC.fresh=false;REC.rev=editRev}
  S.pattern[inst][at.step]=type;REC.hits++;
  if(at.next) REC.skip[inst]=at.step;
  if(/^tom/.test(inst)&&!S.showToms){S.showToms=true;syncAll();return}
  const cell=document.querySelector(`#gridWrap .cell[data-inst="${inst}"][data-step="${at.step}"]`);
  if(cell) updateCell(cell,inst,type);
  refreshPlayModel();recStrip();
  if(!REC.drawT) REC.drawT=setTimeout(()=>{REC.drawT=0;renderNotation();if(LY.refHist)LY.refHist()},0); // a chord redraws once
}

/* ─── takes ─── */
async function recToggle(){
  if(REC.busy) return;
  if(REC.on){REC.on=false;recSync();return} // keep playing what was recorded
  REC.busy=true;
  try{
    if(isPlaying&&!REC.replace){REC.mark=undoStack.length;REC.on=true;REC.hits=0;REC.fresh=true;REC.base=clonePat();recSync();return} // drop in without stopping
    if(isPlaying) await togglePlay();
    REC.pos-=REC.pos%spm(); // a take starts on a downbeat
    if(REC.replace){pushUndo();const [a,b]=recRange();INSTS.forEach(i=>S.pattern[i.id].fill(0,a,b));syncAll()}
    REC.mark=undoStack.length;REC.base=clonePat();
    await recRun(REC.replace);
  }finally{REC.busy=false}
}
async function recRestart(){
  if(REC.busy||!REC.on) return;
  REC.busy=true;
  try{
    REC.on=false;if(isPlaying) await togglePlay();
    INSTS.forEach(i=>{S.pattern[i.id]=REC.base[i.id].slice()});resizePattern();
    undoStack.length=Math.min(undoStack.length,REC.mark); // the dropped take leaves no undo steps
    syncAll();REC.pos-=REC.pos%spm();
    await recRun(REC.replace);
  }finally{REC.busy=false}
}
async function recRun(undoReady){ // undoReady: the state before the take is already on the undo stack
  Object.assign(REC,{on:true,hits:0,ring:[],skip:{},begun:false,fresh:!undoReady,rev:editRev});
  PR.countIn=REC.countIn?1:0;
  try{await togglePlay()}finally{PR.countIn=0}
  recSync();
}
function recStopped(){
  REC.ring=[];REC.skip={};REC.begun=false;
  if(REC.on){
    REC.on=false;
    // nothing was played: put back what was there
    if(!REC.hits&&REC.replace&&undoStack.length) setTimeout(()=>{restoreHist(undoStack.pop())},0);
  }
  setTimeout(()=>{recSync();recDraw(null)},0);
}

/* ─── the timeline ─── the measures along the top, a lane per drum under them, and the playhead.
   On desktop it lines up with the staff, like the grid does. */
const REC_LANES=['hihat','tom1','snare','tom2','kick'];
function recRange(){const s=spm(),[f,t]=REC.sel||[0,S.measures-1];return [f*s,(t+1)*s]} // the picked steps [from, to)
// Where in the loop Play starts, in steps (audio.js)
function recFrom(){return REC.open&&PM&&REC.pos>=PM.from&&REC.pos<PM.to?REC.pos-PM.from:0}
// Pick measures f–t (none = all). They're what plays and what gets recorded.
function recPick(f,t){
  if(REC.on) return;
  REC.sel=f==null||(f===0&&t===S.measures-1)?null:[f,t];
  REC.pos=(f||0)*spm();
  recLoop();recSync();recStrip();recDraw(isPlaying?currentStep:null);
}
// The loop follows the picked measures while the pads are open
function recLoop(){
  const [f,t]=REC.open&&REC.sel||[0,-1];
  if(PR.from===f&&PR.to===t) return;
  PR.from=f;PR.to=t;recreateSeq();
}
// After any change to the groove: the picked measures may be gone
function recFit(){
  if(REC.sel&&REC.sel[1]>=S.measures) REC.sel=null;
  if(REC.pos>=numSteps()||REC.spm!==spm()) REC.pos=(REC.sel?REC.sel[0]:0)*spm();
  REC.spm=spm();recLoop();
}
function recStepMeasure(d){ // ← →: the measure before or after
  const m=Math.max(0,Math.min(S.measures-1,(REC.sel?REC.sel[d<0?0:1]:Math.floor(REC.pos/spm()))+(REC.sel?d:0)));
  if(!REC.on) recPick(m,m);
}
function recAdd(){ // an empty measure, picked and ready to record
  if(REC.on) return;
  pushUndo();INSTS.forEach(i=>{S.pattern[i.id]=S.pattern[i.id].concat(A(spm()))});S.measures++;syncAll();
  recPick(S.measures-1,S.measures-1);
}
function recDelete(m){if(REC.on) return;REC.sel=null;REC.pos=0;removeMeasure(m)}
function recStrip(){
  const s=REC.strip;if(!s||!REC.open) return;
  const n=numSteps(),M=S.measures,b=S.tsNum*M,p=shownPattern(S.pattern),[f,t]=REC.sel||[0,M-1];
  const w=s.querySelector('.rs-in').clientWidth,long=w/M>88;let h='';
  s.classList.toggle('tight',w/n<8); // many measures: dots, no beat lines
  for(let m=0;m<M;m++){
    const on=m>=f&&m<=t,one=REC.sel&&f===t&&on;
    h+=`<div class="rs-m${on?' on':''}" data-m="${m}"><button type="button" class="rs-mb" aria-label="Measure ${m+1}" aria-pressed="${on}">${long?'Measure ':''}${m+1}</button>${one?`<button type="button" class="rs-x" aria-label="Delete measure ${m+1}">${ico('x')}</button>`:''}</div>`;
  }
  const ruler=s.querySelector('.rs-ruler');if(REC.ruler!==h) ruler.innerHTML=REC.ruler=h;
  h='';
  for(let m=0;m<M;m++) if(m>=f&&m<=t) h+=`<i class="rs-on" style="left:${m/M*100}%;width:${100/M}%"></i>`;
  for(let i=1;i<b;i++) h+=`<i class="rs-b${i%S.tsNum?'':' rs-bar'}" style="left:${i/b*100}%"></i>`;
  REC_LANES.forEach((k,y)=>p[k].forEach((v,i)=>{if(v&&(S.showToms||!/^tom/.test(k))) h+=`<i class="rs-n${i>=f*spm()&&i<(t+1)*spm()?'':' off'}" data-k="${k}" data-v="${v}" style="left:${i/n*100}%;width:${100/n}%;--y:${y}"></i>`}));
  s.querySelector('.rs-notes').innerHTML=h;
}
function recDraw(step){
  const s=REC.strip;if(!s||REC.scrub) return;
  const h=s.querySelector('.rs-head'),n=numSteps();
  h.style.transition='none';
  if(step==null||step<0||!isPlaying){h.style.left=REC.pos/n*100+'%';return}
  // jump to this step, then glide to the next one
  h.style.left=step/n*100+'%';void h.offsetWidth;
  h.style.transition=`left ${Tone.Time(PM.sub).toSeconds()}s linear`;h.style.left=(step+1)/n*100+'%';
}
// Drag over the notes: the playhead follows and you hear what it passes. While playing, the loop jumps there on release.
function recScrubTo(step,hear){
  const m=Math.floor(step/spm());
  if(REC.sel&&(m<REC.sel[0]||m>REC.sel[1])){REC.sel=[m,m];recLoop();recSync();recStrip()} // you record the measure you're in
  REC.pos=step;REC.strip.querySelector('.rs-head').style.cssText=`left:${step/numSteps()*100}%;transition:none`;
  if(hear&&!isPlaying){const p=shownPattern(S.pattern);REC_LANES.forEach(k=>{const v=p[k][step];if(v&&(S.showToms||!/^tom/.test(k))) recSound(k,v)})}
}
function recJump(){ // move a running loop to the playhead
  if(!isPlaying||!seqLast) return;
  seqLast={time:seqLast.time,step:REC.pos-1};REC.ring=[];recreateSeq();
}
function wireStrip(){
  const s=REC.strip,ruler=s.querySelector('.rs-ruler'),lanes=s.querySelector('.rs-in');
  const at=(e,n)=>{const r=lanes.getBoundingClientRect();return Math.max(0,Math.min(n-1,Math.floor((e.clientX-r.left)/r.width*n)))};
  let a=null,was=null,moved=false;
  ruler.addEventListener('pointerdown',e=>{
    if(e.button||REC.on||e.target.closest('.rs-x')) return;
    a=at(e,S.measures);was=REC.sel;moved=false;
    if(e.shiftKey){const [f,t]=was||[a,a];recPick(Math.min(f,a),Math.max(t,a));a=null;return}
    ruler.setPointerCapture(e.pointerId);
  });
  ruler.addEventListener('pointermove',e=>{
    if(a==null) return;
    const m=at(e,S.measures);if(m===a&&!moved) return;
    moved=true;const f=Math.min(a,m),t=Math.max(a,m),c=REC.sel||[0,S.measures-1];
    if(c[0]!==f||c[1]!==t) recPick(f,t);
  });
  ruler.addEventListener('pointerup',()=>{
    if(a==null) return;
    if(!moved){if(was&&was[0]===a&&was[1]===a) recPick();else recPick(a,a)}
    a=null;
  });
  ruler.addEventListener('pointercancel',()=>{a=null});
  ruler.addEventListener('click',e=>{
    const m=e.target.closest('.rs-m');if(!m) return;
    if(e.target.closest('.rs-x')) recDelete(+m.dataset.m);
    else if(!e.detail){const i=+m.dataset.m,c=REC.sel;c&&c[0]===i&&c[1]===i?recPick():recPick(i,i)} // from the keyboard
  });
  lanes.addEventListener('pointerdown',e=>{
    if(e.button||REC.on) return;
    initAudio();if(Tone.getContext().state!=='running') Tone.start();
    REC.scrub=true;lanes.setPointerCapture(e.pointerId);recScrubTo(at(e,numSteps()),true);
  });
  lanes.addEventListener('pointermove',e=>{if(!REC.scrub) return;const p=at(e,numSteps());if(p!==REC.pos) recScrubTo(p,true)});
  const end=()=>{if(!REC.scrub) return;REC.scrub=false;recJump()};
  lanes.addEventListener('pointerup',end);lanes.addEventListener('pointercancel',end);
}

/* ─── the UI ─── */
function buildRecord(){
  const btn=(cls,html,label,fn)=>{const b=mk('button',cls,html);b.type='button';b.setAttribute('aria-label',label);b.addEventListener('click',fn);return b};
  // Grid · Pads, right after the fold
  const sw=mk('div','rec-sw');sw.setAttribute('role','group');sw.setAttribute('aria-label','Write with');
  REC.bGrid=btn('gt-b gt-txt','Grid','Grid',()=>setPads(false));
  REC.bPads=btn('gt-b gt-txt','Pads','Pads',()=>setPads(true));
  sw.append(REC.bGrid,REC.bPads);
  lq('.gt-left').insertBefore(sw,LY.undo);const swSep=mk('span','gt-sep');lq('.gt-left').insertBefore(swSep,LY.undo);
  // the record controls
  const bar=REC.bar=mk('div','rec-bar');
  REC.bRec=btn('rec-b','<span class="rec-dot"></span><span>Record</span>','Record',recToggle);
  REC.bAgain=btn('gt-b',ico('rotate-ccw'),'Start over',recRestart);
  REC.bCount=btn('gt-b gt-tog rec-1234','1234','Count-in',()=>{REC.countIn=!REC.countIn;saveRec();recSync()});
  const how=mk('div','rec-sw rec-how');how.setAttribute('role','group');how.setAttribute('aria-label','Recording over notes');
  const setHow=v=>{REC.replace=v;saveRec();recSync()};
  REC.bTop=btn('gt-b gt-txt','On top','On top',()=>setHow(false));
  REC.bRepl=btn('gt-b gt-txt','Replace','Replace',()=>setHow(true));
  how.append(REC.bTop,REC.bRepl);
  bar.append(REC.bRec,REC.bAgain,REC.bCount,mk('span','gt-sep'),how);
  // the pads
  const pads=mk('div','rec-pads');
  REC_PADS.forEach((hand,i)=>{
    const g=mk('div','aa-pads');g.setAttribute('role','group');g.setAttribute('aria-label',i?'Right hand':'Left hand');
    hand.forEach(p=>{
      const b=mk('button','aa-pad',`<span>${p[2]}</span><kbd>${p[3]}</kbd>`);b.type='button';REC.els[p[3]]=b;
      b.addEventListener('pointerdown',e=>{if(e.button) return;recHit(p,e)}); // on the way down: pads are played, not clicked
      b.addEventListener('contextmenu',e=>e.preventDefault());
      g.appendChild(b)});
    pads.appendChild(g)});
  REC.strip=mk('div','rec-strip','<div class="rs-ruler" role="group" aria-label="Measures to record"></div><div class="rs-in"><div class="rs-notes"></div><i class="rs-head"></i></div>');
  REC.bMore=btn('gt-b rs-add',ico('plus'),'Add a measure',recAdd);
  REC.bAll=btn('gt-b gt-txt rs-all','All','All measures',()=>recPick());
  REC.strip.append(REC.bMore,REC.bAll);wireStrip();
  const wrap=mk('div','rec-wrap');wrap.append(REC.strip,pads);lq('#dock').appendChild(wrap);
  swSep.after(bar,mk('span','gt-sep rec-sep'));
  // phones: the grid's toolbar is full, so the way in is a button in the bottom bar, in reach of a thumb
  REC.bPhone=btn('ly-ib ly-icon rec-phone',ico('circle-dot'),'Pads',()=>setPads(!REC.open));
  LY.tap.after(REC.bPhone);
  tip(REC.bGrid,'Grid','Click the notes in');tip(REC.bPads,'Pads','Play the groove and record it');
  REC.bRec._tip=()=>REC.on?['Stop recording','Keeps playing what you recorded','⏎']:['Record',(REC.sel?(REC.sel[0]===REC.sel[1]?'Measure '+(REC.sel[0]+1):'Measures '+(REC.sel[0]+1)+'–'+(REC.sel[1]+1)):'All measures')+(REC.replace?', replaces the notes':', on top of the notes'),'⏎'];REC.bRec.dataset.tip='';
  tip(REC.bAgain,'Start over','Drops this take and counts in again','⌫');
  tip(REC.bCount,'Count-in','One bar of clicks before recording');
  tip(REC.bTop,'On top','Keeps the notes that are there and adds yours');
  tip(REC.bRepl,'Replace','Clears the picked measures first');
  tip(REC.bMore,'Add a measure','Empty, and ready to record');tip(REC.bAll,'All measures','Play and record all of them');
  const _s=syncLayout;syncLayout=function(){_s();recFit();recSync();recStrip();recDraw(isPlaying?currentStep:null)};
  const _c=showCount;showCount=function(c){_c(c);REC.count=c;recSync()};
  window.addEventListener('keydown',recKey,true);
  recSync();
}
function setPads(on){
  if(on===REC.open) return;
  if(!on&&isPlaying&&REC.on) togglePlay();
  REC.open=on;
  if(on&&gridHidden) setGridHidden(false);
  // you need the click to play in time; it goes back off with the pads
  if(on){REC.metWas=metOn();if(!REC.metWas) setMetOn(true);initAudio()}
  else if(!REC.metWas) setMetOn(false);
  document.body.classList.toggle('pads-on',on);
  REC.sel=null;REC.pos=0;recFit();
  recSync();recStrip();recDraw(isPlaying?currentStep:null);
  if(!on) alignAddMeasure();
}
function recSync(){
  if(!REC.bar) return;
  const counting=REC.on&&REC.count,b=REC.bRec;
  b.classList.toggle('on',REC.on);b.setAttribute('aria-pressed',String(REC.on));
  b.classList.toggle('counting',!!counting);b.firstElementChild.textContent=counting?REC.count:'';
  b.setAttribute('aria-label',REC.on?'Stop recording':'Record');
  document.body.classList.toggle('rec-on',REC.on);
  REC.bAgain.disabled=!REC.on;
  REC.bCount.classList.toggle('lit',REC.countIn);REC.bCount.setAttribute('aria-pressed',String(REC.countIn));
  REC.bMore.disabled=REC.on;REC.bAll.hidden=!REC.sel;REC.bAll.disabled=REC.on;
  REC.bPhone.classList.toggle('lit',REC.open);
  [[REC.bGrid,!REC.open],[REC.bPads,REC.open],[REC.bTop,!REC.replace],[REC.bRepl,REC.replace]].forEach(([x,on])=>{x.classList.toggle('cur',on);x.setAttribute('aria-pressed',String(on))});
  // a 1-line staff has one instrument
  REC_PADS.flat().forEach(p=>{REC.els[p[3]].disabled=oneLine()&&ONE_LINE_OFF.includes(p[0])});
}
const REC_KEY={};REC_PADS.flat().forEach(p=>{REC_KEY['Key'+p[3]]=p});
function recKey(e){
  if(!REC.open||e.metaKey||e.ctrlKey||e.altKey) return;
  if(/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)&&e.target.type!=='range') return;
  if((typeof PMO!=='undefined'&&PMO.open)||document.querySelector('.ly-modal-ov:not([hidden]),.ln-page:not([hidden])')) return;
  const p=REC_KEY[e.code];let fn=null;
  if(p) fn=()=>recHit(p,e);
  else if(e.code==='Enter') fn=recToggle;
  else if(e.code==='Backspace') fn=recRestart;
  else if((e.code==='ArrowLeft'||e.code==='ArrowRight')&&e.target.type!=='range') fn=()=>recStepMeasure(e.code==='ArrowLeft'?-1:1);
  if(!fn) return;
  e.preventDefault();e.stopImmediatePropagation();
  if(!e.repeat) fn();
}
