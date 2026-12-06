// Ritmo — Audio: drum samples, the Tone.js sequencer, play/stop, playhead and notation follow.

/* ═══ AUDIO ═══ */
let audioReady=false,isPlaying=false,currentStep=-1;
let players=null,seq,metSyn=null,metOut=null;

// Real GrooveScribe drum samples (per articulation) played through Ritmo's sequencer
const SAMPLE_BASE='samples/';
const SAMPLE_FILES={
  hh_x:'Hi Hat Normal.ogg', hh_X:'Hi Hat Accent.ogg', hh_o:'Hi Hat Open.ogg',
  hh_cr:'Crash.ogg', hh_rd:'Ride.ogg', hh_rb:'Bell.ogg',
  sn_o:'Snare Normal.ogg', sn_O:'Snare Accent.ogg', sn_g:'Snare Ghost.ogg',
  sn_x:'Snare Cross Stick.ogg', sn_z:'Buzz.ogg',
  kk_o:'Kick.ogg', kk_f:'Hi Hat Foot.ogg',
  t1_o:'Rack Tom.ogg', t2_o:'Floor Tom.ogg',
  met_hi:'metronome1Count.ogg', met_lo:'metronomeClick.ogg', met_sub:'metronomeClick.ogg'
};

function initAudio(){
  if(audioReady) return;
  const master=new Tone.Compressor(-18,4).toDestination();
  const urls={};
  Object.keys(SAMPLE_FILES).forEach(k=>{urls[k]=SAMPLE_BASE+encodeURIComponent(SAMPLE_FILES[k])});
  players=new Tone.Players(urls).connect(master);
  metOut=master;
  applyMix();
  audioReady=true;
  Tone.getTransport().bpm.value=S.bpm;
}

/* ═══ MIXER ═══ volume per voice, 0–100 (80 = the samples' own level, 100 = +8 dB),
   plus mute. Saved in localStorage 'ritmo.mix'. The faders are in app/mixer.js. */
const MIX_CH=[{id:'hh',nm:'Hi-hat'},{id:'sn',nm:'Snare'},{id:'kk',nm:'Kick'},{id:'tom',nm:'Toms'},{id:'met',nm:'Metronome'}];
const MIX={hh:80,sn:80,kk:80,tom:80,met:80},MUTE={};
try{const m=JSON.parse(localStorage.getItem('ritmo.mix')||'null');if(m){Object.assign(MIX,m.v);Object.assign(MUTE,m.m)}}catch(e){}
function mixChOf(key){ return /^t[12]_/.test(key)?'tom':key.split('_')[0]; }
function mixDb(ch){ const v=MUTE[ch]?0:MIX[ch]; return v>0?(v-80)*0.4:-Infinity; }
function applyMix(){
  if(players) Object.keys(SAMPLE_FILES).forEach(k=>{players.player(k).volume.value=mixDb(mixChOf(k))+(k==='met_sub'?-9:0)}); // in-between clicks sit under the beats
  if(metSyn&&metSyn.beep){ const d=mixDb('met'); metSyn.beep.volume.value=d-8; metSyn.wood.volume.value=d-2; }
}
function saveMix(){ try{localStorage.setItem('ritmo.mix',JSON.stringify({v:MIX,m:MUTE}))}catch(e){} }

function play(key,time){ if(players&&players.loaded&&players.has(key)) players.player(key).start(time); }

function trig(inst,type,time){
  if(!type) return;
  if(inst==='hihat') play('hh_'+type,time);
  else if(inst==='snare') play('sn_'+type,time);
  else if(inst==='kick'){ if(type==='of'){play('kk_o',time);play('kk_f',time);} else play('kk_'+type,time); } // 'of' = kick + hi-hat foot (permutations)
  else if(inst==='tom1') play('t1_o',time);
  else if(inst==='tom2') play('t2_o',time);
}

/* ═══ METRONOME ═══ S.met = clicks per beat ('4' = beats, '8', '3' = triplets, '16'),
   or 'off'. Sound and beat-1 accent are a preference, not part of the groove:
   localStorage 'ritmo.met'. Its volume is the mixer's Click channel (MIX.met). */
const MET={sound:'click',accent:true};
try{Object.assign(MET,JSON.parse(localStorage.getItem('ritmo.met')||'{}'))}catch(e){}
function saveMet(){ try{localStorage.setItem('ritmo.met',JSON.stringify(MET))}catch(e){} }
const MET_PER_BEAT={'4':1,'8':2,'3':3,'16':4};
const MET_PITCH={beep:{acc:1760,beat:880,sub:880},wood:{acc:1046,beat:784,sub:784}};
// lvl: 'acc' (beat 1 of the bar), 'beat', 'sub' (between beats)
// The synth sounds (Beep, Wood) are only built when first used, and a failure
// there falls back to the Click samples: the drums must never go quiet because of them.
function ensureMetSyn(){
  if(metSyn!==null||!metOut) return;
  try{
    metSyn={
      beep:new Tone.Synth({oscillator:{type:'sine'},envelope:{attack:0.001,decay:0.07,sustain:0,release:0.02}}).connect(metOut),
      wood:new Tone.MembraneSynth({pitchDecay:0.006,octaves:1.5,envelope:{attack:0.001,decay:0.045,sustain:0,release:0.02}}).connect(metOut)
    };
    applyMix();
  }catch(e){ metSyn=false; }
}
function metClick(lvl,time){
  if(MET.sound!=='click') ensureMetSyn();
  if(MET.sound==='click'||!metSyn) return play(lvl==='acc'?'met_hi':lvl==='beat'?'met_lo':'met_sub',time);
  try{ metSyn[MET.sound].triggerAttackRelease(MET_PITCH[MET.sound][lvl],0.03,time,lvl==='sub'?0.4:1); }
  catch(e){ play(lvl==='acc'?'met_hi':lvl==='beat'?'met_lo':'met_sub',time); }
}
// Called on every sequencer step. The clicks don't have to land on grid steps
// (16ths over an 8th grid, triplets over 16ths): each step plays the clicks
// that fall inside it, offset from the step's start.
function trigMet(step,time){
  const n=MET_PER_BEAT[S.met];if(!n) return;
  const b=PM.spb,inBeat=step%b,stepSec=Tone.Time(PM.sub).toSeconds();
  const first=step%(b*S.tsNum)<1; // this step holds beat 1 of the bar
  for(let k=0;k<n;k++){
    const p=k*b/n;
    if(p<inBeat-1e-6||p>=inBeat+1-1e-6) continue;
    metClick(k?'sub':(first&&MET.accent?'acc':'beat'),time+(p-inBeat)*stepSec);
  }
}
// A single click to hear a sound you just picked (when stopped)
async function previewMet(){
  if(isPlaying) return;
  initAudio();await Tone.start();
  if(MET.sound==='click'&&!(players&&players.loaded)) return;
  metClick(MET.accent?'acc':'beat',Tone.now()+0.02);
}

// What the sequencer plays. Normally the grid itself (S.pattern, live — cell
// clicks mutate those arrays in place). With permutations on, the whole sheet
// at the engine's full resolution (32nds / 32nd triplets), one bar per section.
// grid(i) maps a play step back to a grid cell for the playhead (null = none).
let PM=null;
function buildPlayModel(){
  if(!permActive()){
    const v={},p=shownPattern(S.pattern);INSTS.forEach(i=>v[i.id]=p[i.id]);
    const [f,t]=loopBars(); // the bars that loop (Practice › Loop)
    return {len:numSteps(),from:f*spm(),to:(t+1)*spm(),spb:spb(),sub:TONE_SUB[S.div]||'16n',v,grid:i=>i};
  }
  const sheet=permSheet(),N=sheet[0].hh.length,sc=N/spm(),moving=S.perm.voice;
  const v={};INSTS.forEach(i=>v[i.id]=[]);
  sheet.forEach(s=>INSTS.forEach(inst=>{
    if(inst.id===moving){
      const src=moving==='kick'?s.kk:s.sn,ids=moving==='kick'?PERM_KK_ID:PERM_SN_ID;
      src.forEach(x=>v[inst.id].push(x?(ids[x]||'o'):0));
    } else {
      // the user's measure 1, spread onto the full-size grid
      for(let i=0;i<N;i++) v[inst.id].push(i%sc?0:(S.pattern[inst.id][i/sc]||0));
    }
  }));
  return {len:N*sheet.length,from:0,to:N*sheet.length,spb:N/4,sub:N===48?'32t':'32n',v,grid:i=>{const l=i%N;return l%sc?null:l/sc}};
}
function refreshPlayModel(){ if(PM) PM=buildPlayModel(); } // same length -> the running sequence picks it up

// Rebuilds the sequence after a change (measures, time signature, subdivision,
// toms…). While playing it carries on from where it was instead of jumping back
// to the start: the new sequence takes over on the beat right after the last
// step the old one already scheduled, at the same spot in the bar.
let seqLast=null; // {time, step} of the last step the running sequence scheduled
function recreateSeq(){
  if(!audioReady) return;
  const T=Tone.getTransport(),old=seq,oldPM=PM,last=isPlaying?seqLast:null;
  PM=buildPlayModel();
  const steps=Array.from({length:PM.to-PM.from},(_,i)=>PM.from+i); // event index = step - PM.from
  seq=new Tone.Sequence((time,step)=>{
    if(!practiceStep(step,time)) return; // count loops, step the tempo, stop after the last loop
    seqLast={time,step};
    INSTS.forEach(inst=>{if(inst.id==='sticking')return;if(!S.showToms&&(inst.id==='tom1'||inst.id==='tom2'))return;trig(inst.id,PM.v[inst.id][step],time)});
    trigMet(step,time);
    if(Tone.Draw&&Tone.Draw.schedule) Tone.Draw.schedule(()=>onStep(step),time);
    else requestAnimationFrame(()=>onStep(step));
  },steps,PM.sub);
  seq.loop=true;
  if(old) old.dispose(); // its next step hasn't been scheduled yet, so nothing plays twice
  if(!isPlaying) return;
  if(last&&oldPM){
    const oT=Tone.Time(oldPM.sub).toTicks(),nT=Tone.Time(PM.sub).toTicks();
    const pos=(last.step+1)*oT;                  // where in the loop the old one was headed
    let idx=Math.ceil(pos/nT-1e-6),at;              // the first new step at or after that spot
    at=T.getTicksAtTime(last.time)+oT+(idx*nT-pos);
    if(idx<PM.from||idx>=PM.to){idx=PM.from;at=T.getTicksAtTime(last.time)+oT;} // outside the loop (end, bar removed, range moved) → its top, on the next step
    seq.start(Math.round(at)+'i',idx-PM.from);
  } else if(RUN&&T.ticks<=RUN.ci){
    seq.start(RUN.ci+'i'); // still counting in: the groove starts right after it
  } else {
    // nothing scheduled yet (just pressed Play): start over cleanly
    T.stop();seq.start(0);T.start('+0.05');
  }
}

function soundsAt(j){
  const p=PM.v;
  return !!(p.hihat[j]||p.snare[j]||p.kick[j]||(S.showToms&&(p.tom1[j]||p.tom2[j])));
}
function onStep(step){
  currentStep=step;
  // grid playhead (permutation steps between grid cells keep the last cell lit)
  const g=PM.grid(step);
  if(g!==null){
    document.querySelectorAll('.cell.phead').forEach(c=>c.classList.remove('phead'));
    document.querySelectorAll(`.cell[data-step="${g}"]`).forEach(c=>c.classList.add('phead'));
  }
  // highlight the playing note in the engine notation (abc index = # of sounding steps so far).
  // on rest steps we leave the previous highlight, so the note "rings" until the next one.
  if(soundsAt(step)){
    let idx=-1; for(let j=0;j<=step;j++){ if(soundsAt(j)) idx++; }
    try{ GU.highlightNoteInABCSVGByIndex(idx); }catch(e){}
    followNotation();
  }
}
// While playing, keep the staff line with the playing note in view inside the
// notation area (it scrolls on its own; the grid never moves). Only acts when
// the line changes and isn't fully visible. Stopped = manual scrolling only.
let followLine=null;
function followNotation(){
  if(!isPlaying) return;
  const h=document.querySelector('#notArea .highlighted'),line=h&&h.closest('svg');
  if(!line||line===followLine) return;
  followLine=line;
  const w=document.getElementById('notWrap'),lr=line.getBoundingClientRect(),wr=w.getBoundingClientRect();
  const top=lr.top-wr.top+w.scrollTop;
  const first=line===document.querySelector('#notArea svg'); // back to the top on loop, title/heading included
  if(top<w.scrollTop||top+lr.height>w.scrollTop+w.clientHeight) w.scrollTo({top:first?0:Math.max(0,top-12),behavior:'smooth'});
}

// Playback stays in whatever mode you're in — you can keep editing while it
// loops. The notation follows along (followNotation) and resets to the top.
async function togglePlay(){
  initAudio();await Tone.start();
  if(isPlaying){
    Tone.getTransport().stop();seq.stop();practiceStop();isPlaying=false;currentStep=-1;followLine=null;seqLast=null;
    document.querySelectorAll('.cell.phead').forEach(c=>c.classList.remove('phead'));
    renderNotation();
    document.getElementById('notWrap').scrollTop=0;
  } else {
    document.getElementById('notWrap').scrollTop=0;
    if(!seq) recreateSeq();
    seqLast=null;
    const ci=practiceStart(); // count-in clicks + the trainer's start tempo; the groove starts after them
    seq.start(ci+'i');Tone.getTransport().start('+0.05');isPlaying=true;
  }
  renderPlayBtn();
}

function renderPlayBtn(){
  const b=document.getElementById('playBtn'),i=document.getElementById('playIco');
  if(isPlaying){b.classList.add('on');i.firstChild.setAttribute('href','app/icons.svg#pause-fill')}
  else{b.classList.remove('on');i.firstChild.setAttribute('href','app/icons.svg#play-fill')}
}
