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
const REC={open:false,on:false,busy:false,countIn:true,sel:null,pos:0,scrub:false,clk:[],off:[],raw:[],from:null,ring:[],skip:{},begun:false,fresh:true,rev:-1,base:null,metAuto:false,vol:{},els:{}};
try{Object.assign(REC,JSON.parse(localStorage.getItem('ritmo.rec')||'{}'))}catch(e){}
function saveRec(){try{localStorage.setItem('ritmo.rec',JSON.stringify({countIn:REC.countIn}))}catch(e){}}

/* ─── the clock ─── which step a hit belongs to. The sequencer reports every step it schedules with its exact
   time (swing and tempo changes included); a hit takes the nearest one.
   A phone is slow: while it draws, touches wait in line and the audio clock reads stale. So a hit is timed by its
   own touch timestamp, moved onto the audio clock with the freshest offset between the two clocks of the last 3 s
   (a stale reading is always too low, so the highest one is right). */
function recStep(step,time){
  REC.ring.push({beat:step/PM.spb,time});if(REC.ring.length>12) REC.ring.shift(); // in beats: survives a grid change
  if(step===PM.from&&REC.begun) REC.fresh=true; // a new loop: its own undo step
  REC.begun=true;recTick();
}
function recRaw(){const c=Tone.getContext().rawContext;return c._nativeAudioContext||c._nativeContext||c}
function recTick(){
  const p=performance.now()/1000,C=REC.clk;
  C.push({p,o:recRaw().currentTime-p});while(C[0].p<p-3) C.shift();
}
// How far step s is pushed back by swing (the same curve Tone's transport uses)
function recSwing(s,dur){
  const amt=isTriplet()?0:S.swing/100;if(!amt) return 0;
  const T=Tone.getTransport(),sw=T.PPQ/2,tk=s*Tone.Time(PM.sub).toTicks();
  if(tk%T.PPQ===0||tk%(sw*2)===0) return 0;
  return Math.sin(tk%(sw*2)/(sw*2)*Math.PI)*amt*(sw*2/3)*(60/T.bpm.value/T.PPQ);
}
// When a hit (or now) was, as the player hears it: minus the time sound takes to reach the speakers (long on Bluetooth)
function recNow(e){
  recTick();
  const n=recRaw(),lat=Math.min(.35,n.outputLatency||n.baseLatency||0),now=performance.now(),ts=e&&e.timeStamp;
  return (ts&&ts<=now&&now-ts<2000?ts:now)/1000+Math.max(...REC.clk.map(x=>x.o))-lat;
}
// Everybody (and every phone) is a bit early or late all the time: the middle of the last hits' offsets, taken off the next ones
function recBias(dur){
  const o=REC.off.slice().sort((a,b)=>a-b);if(o.length<4) return 0;
  const m=o[o.length>>1],lim=Math.min(.09,dur*.4);return Math.max(-lim,Math.min(lim,m));
}
function recTarget(t){
  const dur=Tone.Time(PM.sub).toSeconds(),R=REC.ring,c=[];let last=null,first=null;
  R.forEach(x=>{const st=Math.round(x.beat*PM.spb);if(Math.abs(st-x.beat*PM.spb)<1e-6) c.push(last={step:st,time:x.time})});
  if(!last&&RUN){ // still counting in: the groove's first steps
    const T=Tone.getTransport(),now=recRaw().currentTime;
    last=first={step:PM.from+recFrom(),time:now+(RUN.ci-T.getTicksAtTime(now))*60/T.bpm.value/T.PPQ,next:true};c.push(first);
  }else if(R.length<2) first=last;
  if(!last) return null;
  // the steps after it, worked out: the sequencer may be behind when the phone is busy
  for(let k=1,time=last.time-recSwing(last.step,dur),st=last.step;k<=8;k++){st=st+1>=PM.to?PM.from:st+1;c.push({step:st,time:time+k*dur+recSwing(st,dur),next:true})}
  let b=null;c.forEach(x=>{if(!b||Math.abs(x.time-t)<Math.abs(b.time-t)) b=x});
  if(Math.abs(b.time-t)>dur||(first&&first.time-t>Math.max(.12,dur/2))) return null; // playing along with the count-in
  return b;
}
// A hit played a little early was already heard: the sequencer leaves that note out once
function recSkips(inst,step){const k=inst+step;if(!REC.skip[k]) return false;delete REC.skip[k];return true}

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
  const dur=Tone.Time(PM.sub).toSeconds(),bias=recBias(dur),at=recTarget(t-bias);if(!at||at.step>=numSteps()) return;
  const off=t-at.time,q=S.div===8?dur/2:dur; // on an 1/8 grid a 16th isn't a late 8th
  REC.off.push(off-Math.round(off/q)*q);if(REC.off.length>12) REC.off.shift();
  if(REC.rev!==editRev){REC.raw=[];REC.from=snap()} // edited or undone meanwhile
  if(REC.fresh||REC.rev!==editRev){pushUndo();REC.fresh=false;REC.rev=editRev}
  if(!REC.from) REC.from=snap();
  REC.raw.push({pos:(at.step+off/dur)/PM.spb,inst,type});
  S.pattern[inst][at.step]=type;
  if(at.next) REC.skip[inst+at.step]=1;
  const toms=/^tom/.test(inst)&&!S.showToms;if(toms) S.showToms=true;
  if(recFeel(at.next&&inst)) return;
  if(toms){syncAll();return}
  const cell=document.querySelector(`#gridWrap .cell[data-inst="${inst}"][data-step="${at.step}"]`);
  if(cell) updateCell(cell,inst,type);
  refreshPlayModel();recNote(inst,at.step,type);recSoon();
}
// The sheet redraws right away when it can, and less often when the phone is slow: touches come first
function recSoon(){
  if(REC.drawT) return;
  const wait=Math.max(0,Math.min(500,(REC.cost||0)*6)-(performance.now()-(REC.drew||0)));
  REC.drawT=setTimeout(()=>{REC.drawT=0;const a=performance.now();renderNotation();if(LY.refHist)LY.refHist();REC.drew=performance.now();REC.cost=REC.drew-a},wait);
}

/* ─── finer than the grid ─── the grid follows what you play: 16ths on an 1/8 grid, or triplets on a straight one, change
   the grid and every hit of the take is placed again from where it was really played. Only when nothing already
   there would be lost. Undo brings the old grid back. */
function recFeel(nextInst){
  if(!REC.begun||S.tsDen!==4||S.swing>0||![8,12,16].includes(S.div)) return false;
  const H=REC.raw.slice(-12),beat=60/Tone.getTransport().bpm.value,off=(x,n)=>x-Math.round(x*n)/n;
  // how well the hits fit n steps a beat, leaving out how early or late they all are
  const fit=n=>{
    let b=null;
    for(let i=0;i<=16;i++){
      const lean=(i%2?1:-1)*Math.ceil(i/2)*.01/beat,err=H.reduce((v,x)=>v+Math.abs(off(x.pos-lean,n)),0)/H.length;
      if(!b||err<b.err-1e-9) b={n,lean,err};
    }
    return b;
  };
  const f4=fit(4),f3=fit(3),between=H.filter(x=>Math.abs(off(x.pos,1))>.12).length>=4;
  let to=0,lean=f4.lean;
  if(S.div!==12&&between&&f3.err<.05&&f3.err<f4.err*.5){to=12;lean=f3.lean}
  else if(S.div===12&&between&&f4.err<.05&&f4.err<f3.err*.5) to=16;
  else if(S.div===8){lean=recBias(beat/2)/beat;if(H.some(x=>Math.abs(off(x.pos-lean,2))>.15)) to=16}
  if(!to) return false;
  const src=REC.from,oB=GU.calc_notes_per_measure(src.div,src.tsNum,src.tsDen)/src.tsNum,nB=to===12?3:4;
  if(to===12||oB===3) for(const i of INSTS) if(src.p[i.id].some((v,k)=>v&&(k*nB/oB)%1)) return false; // notes that wouldn't fit
  S.div=to;S.pattern=remapFrom(src);
  const [a,b]=recRange(),n=b-a;let k=0;
  REC.raw.forEach(x=>{k=((Math.round((x.pos-lean)*nB)-a)%n+n)%n+a;S.pattern[x.inst][k]=x.type});
  REC.off=H.map(x=>off(x.pos,nB)*beat);
  REC.skip={};if(nextInst) REC.skip[nextInst+k]=1;
  gridSrc=null;syncAll();applySwing();
  toast('Grid changed to '+(to===12?'triplets':'16ths'));
  return true;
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
    REC.mark=undoStack.length;REC.base=snap();
    if(drop){Object.assign(REC,{on:true,fresh:true,raw:[],from:null,rev:editRev});recMet(true);recSync()}
    else await recRun();
  }finally{REC.busy=false}
}
async function recRestart(){
  if(REC.busy||!REC.on) return;
  REC.busy=true;
  try{
    const pos=REC.pos;REC.on=false;if(isPlaying) await togglePlay();
    REC.pos=pos;const b=REC.base;S.div=b.div;S.tsNum=b.tsNum;S.tsDen=b.tsDen;S.measures=b.measures;S.pattern=JSON.parse(JSON.stringify(b.p));
    undoStack.length=Math.min(undoStack.length,REC.mark); // the dropped take leaves no undo steps
    syncAll();REC.pos-=REC.pos%spm();
    await recRun();
  }finally{REC.busy=false}
}
async function recRun(){
  await Promise.race([Tone.loaded(),new Promise(r=>setTimeout(r,2000))]); // the first count-in must be heard
  Object.assign(REC,{on:true,ring:[],skip:{},clk:[],raw:[],from:null,begun:false,fresh:true,rev:editRev});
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
function recFrom(){const p=REC.open?REC.pos:pausedStep();return PM&&p>=PM.from&&p<PM.to?p-PM.from:0}
// Loop measures f–t (none = all): what plays, and what gets recorded
function recPick(f,t){
  if(REC.on) return;
  REC.sel=f==null||(f===0&&t===S.measures-1)?null:[f,t];
  REC.pos=(f||0)*spm();paused=null;if(!isPlaying) clearPlayhead();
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
  if(REC.spm&&REC.spm!==spm()) REC.pos=Math.round(REC.pos/REC.spm*spm()); // same spot on the new grid
  if(REC.pos>=numSteps()) REC.pos=(REC.sel?REC.sel[0]:0)*spm();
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
  REC_LANES.forEach((k,y)=>p[k].forEach((v,i)=>{if(v&&(S.showToms||!/^tom/.test(k))) h+=`<i class="rs-n${i>=f*spm()&&i<(t+1)*spm()?'':' off'}" data-k="${k}" data-s="${i}" data-v="${v}" style="left:${i/n*100}%;width:${100/n}%;--y:${y}"></i>`}));
  s.querySelector('.rs-notes').innerHTML=h;
}
// One new note, without redrawing the rest
function recNote(inst,step,v){
  const box=REC.strip.querySelector('.rs-notes'),n=numSteps(),y=REC_LANES.indexOf(inst);
  let e=[...box.querySelectorAll(`.rs-n[data-k="${inst}"]`)].find(x=>+x.dataset.s===step);
  if(!e){e=mk('i','rs-n');e.dataset.k=inst;e.dataset.s=step;e.style.cssText=`left:${step/n*100}%;width:${100/n}%;--y:${y}`;box.appendChild(e)}
  e.dataset.v=v;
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
  if(obEl&&!p) return; // during the tour the pads play, but Enter and the arrows are the tour's
  if(p) fn=()=>recHit(p,e);
  else if(e.code==='Enter') fn=recToggle;
  else if(e.code==='Backspace') fn=recRestart;
  else if((e.code==='ArrowLeft'||e.code==='ArrowRight')&&e.target.type!=='range') fn=()=>recStepMeasure(e.code==='ArrowLeft'?-1:1);
  if(!fn) return;
  e.preventDefault();e.stopImmediatePropagation();
  if(!e.repeat) fn();
}
