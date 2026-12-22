// Ritmo — Record: play the groove on drum pads and the notes land on the grid (and the sheet) as you play,
// the way GarageBand and Logic record (Arturo, 2026-12-22).
//
//   Pads      the design system's drum pads (.aa-pads, music.css). Mouse, touch (several fingers) or keys:
//             left hand W E R / S D F, right hand U I O / J K L. They always sound; they only write while recording.
//   Record    (Enter) count-in, then the grid's measures loop and every hit is moved to the nearest grid step.
//             Each loop adds to the last one. Record again = stop writing, keep playing. Play / Space = stop.
//   Layer     off: a take starts from an empty grid. On: it adds to what's there.
//   Start over (Backspace) throws this take away and counts in again.
//   Undo      one step per loop, so it takes off the last layer, also while playing.
//
// Two layouts to compare: 'dock' (the pads take the grid's place) and 'side' (they slide in from the right and
// the grid stays). ?pads=side or localStorage 'ritmo.padsView'. Phones always get 'dock'.
// audio.js calls recStep() on every step, recSkips() before a note, recDraw() with the playhead;
// practice.js calls recStopped() whenever playback stops.

// [voice, note, name, key]: the two hands, back row first
const REC_PADS=[
  [['snare','x','Rim','W'],['snare','O','Accent','E'],['tom1','o','Hi tom','R'],
   ['snare','g','Ghost','S'],['snare','o','Snare','D'],['kick','o','Kick','F']],
  [['tom2','o','Lo tom','U'],['hihat','cr','Crash','I'],['hihat','rb','Bell','O'],
   ['hihat','x','Hi-hat','J'],['hihat','o','Open','K'],['hihat','rd','Ride','L']]
];
const REC={open:false,view:'dock',on:false,busy:false,countIn:true,layer:false,hits:0,ring:[],skip:{},begun:false,fresh:true,rev:-1,base:null,metWas:false,vol:{},els:{}};
try{Object.assign(REC,JSON.parse(localStorage.getItem('ritmo.rec')||'{}'))}catch(e){}
function saveRec(){try{localStorage.setItem('ritmo.rec',JSON.stringify({countIn:REC.countIn,layer:REC.layer}))}catch(e){}}

/* ─── the clock ─── which step a hit belongs to. The sequencer reports every step it schedules with its exact
   time (swing and tempo changes included), so a hit just takes the nearest one. */
function recStep(step,time){
  REC.ring.push({step,time});if(REC.ring.length>12) REC.ring.shift();
  if(step===PM.from){if(REC.begun) REC.fresh=true;REC.begun=true} // a new loop: its own undo step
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
    c.push({step:PM.from,time:t+(RUN.ci-T.getTicksAtTime(t))*60/T.bpm.value/T.PPQ,next:true});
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
    if(isPlaying&&REC.layer){REC.on=true;REC.hits=0;REC.fresh=true;REC.base=clonePat();recSync();return} // drop in without stopping
    if(isPlaying) await togglePlay();
    if(!REC.layer){pushUndo();S.pattern=makeEmpty();syncAll()}
    REC.base=clonePat();
    await recRun(!REC.layer);
  }finally{REC.busy=false}
}
async function recRestart(){
  if(REC.busy||!REC.on) return;
  REC.busy=true;
  try{
    REC.on=false;if(isPlaying) await togglePlay();
    INSTS.forEach(i=>{S.pattern[i.id]=REC.base[i.id].slice()});resizePattern();syncAll();
    await recRun(true);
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
    if(!REC.hits&&!REC.layer&&undoStack.length) setTimeout(()=>{restoreHist(undoStack.pop())},0);
  }
  setTimeout(()=>{recSync();recDraw(null)},0);
}

/* ─── measures ─── */
function recBars(d){
  if(REC.on) return;
  if(d<0){if(S.measures>1) removeMeasure(S.measures-1)}
  else{pushUndo();INSTS.forEach(i=>{S.pattern[i.id]=S.pattern[i.id].concat(A(spm()))});S.measures++;syncAll()}
}

/* ─── the strip ─── what's recorded, seen from far: a lane per drum, the playhead running over it.
   On desktop it lines up with the staff, like the grid does. */
const REC_LANES=['hihat','tom1','snare','tom2','kick'];
function recStrip(){
  const s=REC.strip;if(!s||!REC.open||REC.view==='side') return;
  const n=numSteps(),b=S.tsNum*S.measures,p=shownPattern(S.pattern);let h='';
  for(let i=0;i<b;i++) h+=`<i class="rs-b${i%S.tsNum?'':' rs-m'}" style="left:${i/b*100}%"><span>${S.measures>2?(i%S.tsNum?'':i/S.tsNum+1):i%S.tsNum+1}</span></i>`;
  REC_LANES.forEach((k,y)=>p[k].forEach((v,i)=>{if(v&&(S.showToms||!/^tom/.test(k))) h+=`<i class="rs-n" data-k="${k}" data-v="${v}" style="left:${i/n*100}%;width:${100/n}%;--y:${y}"></i>`}));
  s.querySelector('.rs-in').innerHTML=h;
}
function recDraw(step){
  const s=REC.strip;if(!s) return;
  const h=s.querySelector('.rs-head');
  if(step==null||!isPlaying){h.hidden=true;return}
  const n=numSteps(),d=Tone.Time(PM.sub).toSeconds();
  // jump to this step, then glide to the next one
  h.hidden=false;h.style.transition='none';h.style.left=step/n*100+'%';void h.offsetWidth;
  h.style.transition=`left ${d}s linear`;h.style.left=(step+1)/n*100+'%';
}

/* ─── the UI ─── */
function buildRecord(){
  let v=null;try{v=new URLSearchParams(location.search).get('pads')||localStorage.getItem('ritmo.padsView')}catch(e){}
  if(v==='side'&&matchMedia('(min-width:901px)').matches) REC.view='side';
  const gt=lq('#gridTools'),dock=lq('#dock');
  const btn=(cls,html,label,fn)=>{const b=mk('button',cls,html);b.type='button';b.setAttribute('aria-label',label);b.addEventListener('click',fn);return b};
  // Grid · Pads, right after the fold
  const sw=mk('div','rec-sw');sw.setAttribute('role','group');sw.setAttribute('aria-label','Write with');
  REC.bGrid=btn('gt-b gt-txt','Grid','Grid',()=>setPads(false));
  REC.bPads=btn('gt-b gt-txt','Pads','Pads',()=>setPads(true));
  sw.append(REC.bGrid,REC.bPads);
  lq('.gt-left').insertBefore(sw,LY.undo);const swSep=mk('span','gt-sep');lq('.gt-left').insertBefore(swSep,LY.undo);
  // the record controls
  const bar=REC.bar=mk('div','rec-bar');
  REC.bRec=btn('rec-b',ico('circle-fill')+'<span></span>','Record',recToggle);
  REC.bAgain=btn('gt-b',ico('rotate-ccw'),'Start over',recRestart);
  REC.bCount=btn('gt-b gt-tog rec-1234','1234','Count-in',()=>{REC.countIn=!REC.countIn;saveRec();recSync()});
  REC.bLayer=btn('gt-b gt-tog',ico('layers'),'Layer',()=>{REC.layer=!REC.layer;saveRec();recSync()});
  const stp=REC.stp=mk('div','rec-bars');
  REC.bLess=btn('gt-b',ico('minus'),'Fewer measures',()=>recBars(-1));REC.bMore=btn('gt-b',ico('plus'),'More measures',()=>recBars(1));
  REC.nBars=mk('span','rec-n');stp.append(REC.bLess,REC.nBars,REC.bMore);
  bar.append(REC.bRec,REC.bAgain,REC.bCount,REC.bLayer);
  // the pads
  const pads=REC.pads=mk('div','rec-pads');
  REC_PADS.forEach((hand,i)=>{
    const g=mk('div','aa-pads');g.setAttribute('role','group');g.setAttribute('aria-label',i?'Right hand':'Left hand');
    hand.forEach(p=>{
      const b=mk('button','aa-pad',`<span>${p[2]}</span><kbd>${p[3]}</kbd>`);b.type='button';REC.els[p[3]]=b;
      b.addEventListener('pointerdown',e=>{if(e.button) return;recHit(p,e)}); // on the way down: pads are played, not clicked
      b.addEventListener('contextmenu',e=>e.preventDefault());
      g.appendChild(b)});
    pads.appendChild(g)});
  REC.strip=mk('div','rec-strip','<div class="rs-in"></div><i class="rs-head" hidden></i>');REC.strip.setAttribute('aria-hidden','true');
  const side=REC.side=mk('aside','rec-side');side.setAttribute('aria-label','Drum pads');
  const hd=mk('div','rec-side-h');hd.append(mk('span','','Pads'),btn('st-x',ico('x'),'Close',()=>setPads(false)));
  side.append(hd);lq('.app').appendChild(side);
  REC.wrap=mk('div','rec-wrap');REC.wrap.append(REC.strip);dock.appendChild(REC.wrap);
  swSep.after(mk('span','gt-sep rec-sep'));lq('.gt-mid').after(stp);
  REC.place=()=>{ // where the controls and pads go in each layout
    const s=REC.view==='side';sw.classList.toggle('one',s);stp.hidden=s;
    if(s) side.append(bar,pads);else{swSep.after(bar);REC.wrap.append(pads)}
  };
  REC.place();
  // phones: the grid's toolbar is full, so the way in is a button in the bottom bar, in reach of a thumb
  REC.bPhone=btn('ly-ib ly-icon rec-phone',ico('circle-dot'),'Pads',()=>setPads(!REC.open));
  LY.tap.after(REC.bPhone);
  tip(REC.bGrid,'Grid','Click the notes in');tip(REC.bPads,'Pads','Play the groove and record it');
  REC.bRec._tip=()=>REC.on?['Stop recording','Keeps playing what you recorded','⏎']:['Record',REC.layer?'Adds to what’s there':'Starts a new take','⏎'];REC.bRec.dataset.tip='';
  tip(REC.bAgain,'Start over','Drops this take and counts in again','⌫');
  tip(REC.bCount,'Count-in','One bar of clicks before recording');
  tip(REC.bLayer,'Layer','On: record on top of the groove. Off: start clean');
  tip(REC.bLess,'Fewer measures');tip(REC.bMore,'More measures');
  const _s=syncLayout;syncLayout=function(){_s();recSync();recStrip()};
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
  document.body.classList.toggle('pads-side',on&&REC.view==='side');
  recSync();recStrip();
  if(!on) alignAddMeasure();
  if(REC.view==='side'){buildGrid();renderNotation()} // the desk changed width
}
function setPadsView(v){const was=REC.open;setPads(false);REC.view=v;REC.place();recSync();if(was) setPads(true)}
function recSync(){
  if(!REC.bar) return;
  const counting=REC.on&&REC.count,b=REC.bRec;
  b.classList.toggle('on',REC.on);b.setAttribute('aria-pressed',String(REC.on));
  b.lastElementChild.textContent=counting?REC.count:REC.on?'Recording':'Record';
  document.body.classList.toggle('rec-on',REC.on);
  REC.bAgain.disabled=!REC.on;
  [[REC.bCount,REC.countIn],[REC.bLayer,REC.layer]].forEach(([x,on])=>{x.classList.toggle('lit',on);x.setAttribute('aria-pressed',String(on))});
  REC.nBars.textContent=S.measures+(S.measures>1?' bars':' bar');
  REC.bLess.disabled=REC.on||S.measures<2;REC.bMore.disabled=REC.on;
  const side=REC.view==='side';REC.bPhone.classList.toggle('lit',REC.open);
  [[REC.bGrid,side||!REC.open],[REC.bPads,REC.open]].forEach(([x,on])=>{x.classList.toggle('cur',on);x.setAttribute('aria-pressed',String(on))});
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
  if(!fn) return;
  e.preventDefault();e.stopImmediatePropagation();
  if(!e.repeat) fn();
}
