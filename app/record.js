// Ritmo — Record: play the groove on drum pads and the notes land on the grid (and the sheet) as you play,
// the way GarageBand and Logic record (Arturo, 2026-12-22).
//
//   Pads      the design system's drum pads (.aa-pads, music.css). Mouse, touch (several fingers) or keys:
//             left hand W E R / S D F, right hand U I O / J K L. They always sound; they only write while recording.
//   Record    sits beside Play (Enter). Count-in, then the measures loop and every hit is moved to the nearest grid
//             step. Each loop adds to the last one. Record again = stop writing, keep playing. Play / Space = stop.
//             From the grid it opens the pads. The click is on while recording; the count-in is a switch in the
//             metronome's popover.
//   Timeline  the strip above the pads: the measures along the top, the notes and the playhead under them.
//             Click a measure to loop it (drag or shift-click for several, click again for all): only what loops
//             plays and records. The grid shows the same labels over its measures, and the loop stays when you switch.
//             Drag over the notes to scrub; Play starts there. + adds a measure and loops it.
//   Start over (Backspace) throws this take away and counts in again. It takes Clear's place while recording.
//   Undo      one step per loop, so it takes off the last layer, also while playing.
//
// Grid and Pads share the toolbar: only what's under it changes (Arturo 2026-12-22: play, tracking, counting,
// selecting and switching to the grid were confusing, "so many buttons"). He picked pads in the grid's place over
// a panel from the side.
// audio.js calls recStep() on every step, recSkips() before a note, recDraw() with the playhead;
// practice.js calls recStopped() whenever playback stops.

// [voice, note, name, key]: the two hands, back row first
const REC_PADS=[
  [['snare','x','Rim','W'],['snare','O','Accent','E'],['tom1','o','Hi tom','R'],
   ['snare','g','Ghost','S'],['snare','o','Snare','D'],['kick','o','Kick','F']],
  [['tom2','o','Lo tom','U'],['hihat','cr','Crash','I'],['hihat','rb','Bell','O'],
   ['hihat','x','Hi-hat','J'],['hihat','o','Open','K'],['hihat','rd','Ride','L']]
];
// sel: the measures that loop [first, last], null = all · pos: the step the playhead rests on while stopped
const REC={open:false,on:false,busy:false,countIn:true,sel:null,pos:0,scrub:false,ring:[],skip:{},begun:false,fresh:true,rev:-1,base:null,metAuto:false,vol:{},els:{}};
try{Object.assign(REC,JSON.parse(localStorage.getItem('ritmo.rec')||'{}'))}catch(e){}
function saveRec(){try{localStorage.setItem('ritmo.rec',JSON.stringify({countIn:REC.countIn}))}catch(e){}}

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
  let late=e&&e.timeStamp?(performance.now()-e.timeStamp)/1000:0; // the page was busy
  if(!(late>0&&late<.1)) late=0;                                  // more than that is the two clocks disagreeing, not a delay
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
  S.pattern[inst][at.step]=type;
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
  if(REC.on){REC.on=false;recMet(false);recSync();return} // keep playing what was recorded
  REC.busy=true;
  try{
    const drop=REC.open&&isPlaying; // already playing with the pads up: write from here on, no count-in
    if(!drop&&isPlaying) await togglePlay();
    setPads(true);
    if(!drop) REC.pos-=REC.pos%spm(); // a take starts on a downbeat
    REC.mark=undoStack.length;REC.base=clonePat();
    if(drop){Object.assign(REC,{on:true,fresh:true});recMet(true);recSync()}
    else await recRun();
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
    await recRun();
  }finally{REC.busy=false}
}
async function recRun(){
  await Promise.race([Tone.loaded(),new Promise(r=>setTimeout(r,2000))]); // the first count-in must be heard
  Object.assign(REC,{on:true,ring:[],skip:{},begun:false,fresh:true,rev:editRev});
  recMet(true);
  PR.countIn=REC.countIn?1:0;
  try{await togglePlay()}finally{PR.countIn=0}
  recSync();
}
// You need the click to play in time: it's on while recording, then goes back to how you had it
function recMet(on){
  if(on){if(!metOn()){REC.metAuto=true;setMetOn(true)}}
  else if(REC.metAuto){REC.metAuto=false;setMetOn(false)}
}
function recStopped(){
  REC.ring=[];REC.skip={};REC.begun=false;
  REC.on=false;recMet(false);
  setTimeout(()=>{recSync();recDraw(null)},0);
}

/* ─── the timeline ─── the measures along the top, a lane per drum under them, and the playhead.
   On desktop it lines up with the staff, like the grid does. */
const REC_LANES=['hihat','tom1','snare','tom2','kick'];
function recRange(){const s=spm(),[f,t]=REC.sel||[0,S.measures-1];return [f*s,(t+1)*s]} // the picked steps [from, to)
// Where in the loop Play starts, in steps (audio.js)
function recFrom(){return REC.open&&PM&&REC.pos>=PM.from&&REC.pos<PM.to?REC.pos-PM.from:0}
// Loop measures f–t (none = all): what plays, and what gets recorded
function recPick(f,t){
  if(REC.on) return;
  REC.sel=f==null||(f===0&&t===S.measures-1)?null:[f,t];
  REC.pos=(f||0)*spm();
  recLoop();recSync();recStrip();recDraw(isPlaying?currentStep:null);
}
function recLoop(){
  const [f,t]=REC.sel||[0,-1];
  if(PR.from===f&&PR.to===t) return;
  PR.from=f;PR.to=t;recreateSeq();markLoopRange();
}
// After any change to the groove: the looped measures may be gone
function recFit(){
  if(REC.M!==S.measures){REC.M=S.measures;REC.sel=null}
  if(REC.pos>=numSteps()||REC.spm!==spm()) REC.pos=(REC.sel?REC.sel[0]:0)*spm();
  REC.spm=spm();recLoop();
}
function recStepMeasure(d){ // ← →: the measure before or after
  const m=Math.max(0,Math.min(S.measures-1,(REC.sel?REC.sel[d<0?0:1]:Math.floor(REC.pos/spm()))+(REC.sel?d:0)));
  if(!REC.on) recPick(m,m);
}
function recAdd(){ // an empty measure, looped and ready to record
  if(REC.on) return;
  pushUndo();INSTS.forEach(i=>{S.pattern[i.id]=S.pattern[i.id].concat(A(spm()))});S.measures++;syncAll();
  recPick(S.measures-1,S.measures-1);
}
// Clear: only what loops
function recClear(){pushUndo();const [a,b]=recRange();INSTS.forEach(i=>S.pattern[i.id].fill(0,a,b));syncAll()}
const recName=()=>{const [f,t]=REC.sel||[0,S.measures-1];return S.measures<2?'':f===t?'measure '+(f+1):'measures '+(f+1)+'–'+(t+1)};
// A measure's label: click = loop just this one, again = all. Over the timeline and over the grid.
function recPill(m,long){
  const [f,t]=REC.sel||[0,S.measures-1],on=!!REC.sel&&m>=f&&m<=t,many=S.measures>1;
  return `<button type="button" class="rs-m${on?' on':REC.sel?' out':''}" data-m="${m}"${many?` aria-pressed="${on}" data-tip="${on?'Looping':'Loop measure '+(m+1)}" data-tip-hint="${on?'Click to play them all':'Plays and records only this one'}"`:' tabindex="-1"'}><span>${long?'Measure ':''}${m+1}</span>${many?ico('repeat'):''}</button>`;
}
function recToggleM(m,shift){
  const c=REC.sel;
  if(shift&&c) recPick(Math.min(c[0],m),Math.max(c[1],m));
  else if(c&&c[0]===m&&c[1]===m) recPick();else if(S.measures>1) recPick(m,m);
}
function recGridPills(){ // the same labels over the grid's measures
  document.querySelectorAll('#gridWrap .g-lbl-m').forEach((g,m)=>{
    const o=g.querySelector('.rs-m');if(o) o.remove();
    if(S.measures<2) return;
    g.insertAdjacentHTML('beforeend',recPill(m,true));
    g.lastElementChild.addEventListener('click',e=>recToggleM(m,e.shiftKey));
  });
}
function recStrip(){
  const s=REC.strip;if(!s) return;
  if(!REC.open){recGridPills();return}
  const n=numSteps(),M=S.measures,b=S.tsNum*M,p=shownPattern(S.pattern),[f,t]=REC.sel||[0,M-1];
  const w=s.querySelector('.rs-in').clientWidth,long=w/M>88;let h='';
  s.classList.toggle('tight',w/n<8); // many measures: dots, no beat lines
  for(let m=0;m<M;m++) h+=recPill(m,long);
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
  let a=null,moved=false;
  ruler.addEventListener('pointerdown',e=>{
    if(e.button||REC.on||S.measures<2) return;
    a=at(e,S.measures);moved=false;
    if(e.shiftKey){recToggleM(a,true);a=null;return}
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
    if(!moved) recToggleM(a);
    a=null;
  });
  ruler.addEventListener('pointercancel',()=>{a=null});
  ruler.addEventListener('click',e=>{
    const m=e.target.closest('.rs-m');if(m&&!e.detail) recToggleM(+m.dataset.m); // from the keyboard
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
  // Record sits beside Play, wherever the transport is (top bar, or the bottom bar on phones)
  REC.bRec=btn('ly-ib rec-b','<span class="rec-dot"></span>','Record',recToggle);
  lq('#playBtn').after(REC.bRec);
  // while recording, Start over takes Clear's place
  const end=lq('.gt-end');REC.bClear=end.querySelector('button');
  REC.bClear.addEventListener('click',e=>{if(REC.sel){e.stopImmediatePropagation();recClear()}},true);
  REC.bAgain=btn('gt-b gt-txt rec-again',ico('rotate-ccw')+'<span>Start over</span>','Start over',recRestart);end.append(REC.bAgain);
  // count-in: with the metronome, it's the same click
  const ci=mk('label','pop-lbl met-acc rec-ci','<span>Count-in before recording</span><span class="tog"><input type="checkbox"><span class="tog-s"></span></span>');
  REC.ci=ci.querySelector('input');REC.ci.addEventListener('change',()=>{REC.countIn=REC.ci.checked;saveRec()});
  lq('#pop-met').append(ci);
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
  // iOS: a held or doubled tap must stay a drum hit, also in the gaps between pads (pointer events still fire)
  pads.addEventListener('touchstart',e=>{if(e.cancelable) e.preventDefault()},{passive:false});
  pads.addEventListener('touchend',()=>{if(audioReady&&Tone.getContext().state!=='running') Tone.start()}); // iOS only starts sound when a finger lifts
  REC.strip=mk('div','rec-strip','<div class="rs-ruler" role="group" aria-label="Measures"></div><div class="rs-in"><div class="rs-notes"></div><i class="rs-head"></i><b class="rs-count" hidden></b></div>');
  REC.bMore=btn('gt-b rs-add',ico('plus'),'Add a measure',recAdd);
  REC.strip.append(REC.bMore);wireStrip();
  const wrap=mk('div','rec-wrap');wrap.append(REC.strip,pads);lq('#dock').appendChild(wrap);
  tip(REC.bGrid,'Grid','Click the notes in');tip(REC.bPads,'Pads','Play the groove and record it');
  REC.bRec._tip=()=>REC.on?['Stop recording','Keeps playing what you recorded',REC.open?'⏎':'']:['Record',(S.measures>1?'Into '+recName()+', on top of what’s there':'On top of what’s there'),REC.open?'⏎':''];REC.bRec.dataset.tip='';
  REC.bClear._tip=()=>[REC.sel?'Clear '+recName():'Clear all notes'];REC.bClear.dataset.tip='';
  tip(REC.bAgain,'Start over','Drops this take and counts in again','⌫');
  tip(REC.bMore,'Add a measure','Empty, looped and ready to record');
  const _s=syncLayout;syncLayout=function(){_s();recFit();recSync();recStrip();recDraw(isPlaying?currentStep:null)};
  const _c=showCount;showCount=function(c){REC.count=c;_c(REC.on?null:c);recSync()};
  window.addEventListener('keydown',recKey,true);
  recSync();
}
function setPads(on){
  if(on===REC.open) return;
  if(!on&&REC.on) recToggle(); // stop writing; the groove keeps playing
  REC.open=on;
  if(on&&gridHidden) setGridHidden(false);
  if(on){initAudio();Tone.start()} // the first hit must sound
  document.body.classList.toggle('pads-on',on);
  if(!isPlaying) REC.pos=(REC.sel?REC.sel[0]:0)*spm();
  recFit();
  recSync();recStrip();recDraw(isPlaying?currentStep:null);
  if(!on) alignAddMeasure();
}
function recSync(){
  if(!REC.bRec) return;
  const counting=REC.on&&REC.count,b=REC.bRec;
  b.classList.toggle('on',REC.on);b.setAttribute('aria-pressed',String(REC.on));
  b.classList.toggle('counting',!!counting);b.firstElementChild.textContent=counting?REC.count:'';
  const big=REC.strip.querySelector('.rs-count');big.hidden=!counting;big.textContent=REC.count||'';
  if(counting){const [f,t]=REC.sel||[0,S.measures-1];big.style.left=(f+t+1)/2/S.measures*100+'%'}
  document.body.classList.toggle('rec-counting',!!counting);
  b.setAttribute('aria-label',REC.on?'Stop recording':'Record');
  document.body.classList.toggle('rec-on',REC.on);
  REC.bAgain.hidden=!REC.on;REC.bClear.hidden=REC.on;REC.ci.checked=REC.countIn;REC.bMore.disabled=REC.on;
  [[REC.bGrid,!REC.open],[REC.bPads,REC.open]].forEach(([x,on])=>{x.classList.toggle('cur',on);x.setAttribute('aria-pressed',String(on))});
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
