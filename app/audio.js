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
  players=new Tone.Players(urls);
  fx=buildFx(master);fx.set(SOUND);
  routePlayers(players,fx,master);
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

/* ═══ SOUND ═══ How the drums are finished, like a mix engineer would: a preset
   (Mixer › Sound) sets four things on the drums (never on the click):
   - EQ: per drum, boost or cut some frequencies (more thump in the kick, crack in
     the snare, less mud under the hi-hat). Three filters per drum: low shelf, one
     bell, high shelf.
   - Compression: the master compressor that was always there (evens out the hits).
   - Saturation: a touch of soft distortion on all the drums, for warmth (tape-like).
   - Reverb: a room around the kit. Each drum sends some of itself to it; the kick
     least, so the low end stays tight.
   Default (id 'original') = exactly the sound Ritmo always had. Each preset has a makeup level so
   they play at about the same loudness (louder always seems "better").
   A preference, not part of the groove: localStorage 'ritmo.sound'. */
const FX_CH=['hh','sn','kk','tom'];
// eq per drum: [low shelf Hz, dB], [bell Hz, dB, Q], [high shelf Hz, dB]
const SOUND_PRESETS={
  original:{nm:'Default',note:'The samples as they are. No EQ, reverb or warmth.',
    eq:{},sat:0,rev:{decay:1,send:{}},gain:0},
  punchy:{nm:'Punchy',note:'Tighter kick, crisper snare, cleaner hi-hat, a small studio room.',
    eq:{kk:[[70,4],[380,-4,1.4],[4000,3]],sn:[[180,2],[900,-2,1.2],[6000,4]],
        hh:[[350,-6],[3000,-2,1],[10000,3]],tom:[[100,3],[500,-3,1.2],[5000,2]]},
    sat:0.12,rev:{decay:0.7,send:{kk:0.02,sn:0.16,hh:0.04,tom:0.12}},gain:-0.6},
  room:{nm:'Room',note:'The kit in a live room: the snare and toms ring out around you.',
    eq:{kk:[[70,2],[400,-2,1],[4000,1]],sn:[[200,1],[900,0,1],[6000,2]],
        hh:[[300,-4],[3000,0,1],[10000,1]],tom:[[100,2],[500,-2,1],[5000,1]]},
    sat:0.06,rev:{decay:1.8,send:{kk:0.06,sn:0.4,hh:0.12,tom:0.35}},gain:-2.5},
  warm:{nm:'Warm',note:'Softer highs and tape-like warmth, like an old record.',
    eq:{kk:[[90,3],[400,-1,1],[3000,-2]],sn:[[220,3],[1000,0,1],[5000,-4]],
        hh:[[400,-4],[3000,-3,1],[8000,-5]],tom:[[120,3],[500,-1,1],[4000,-3]]},
    sat:0.35,rev:{decay:1.1,send:{kk:0.03,sn:0.2,hh:0.05,tom:0.18}},gain:-0.5}
};
let SOUND='original',fx=null;
try{const v=localStorage.getItem('ritmo.sound');if(SOUND_PRESETS[v])SOUND=v}catch(e){}
function setSound(id){
  if(!SOUND_PRESETS[id]) return;
  SOUND=id;try{localStorage.setItem('ritmo.sound',id)}catch(e){}
  if(fx) fx.set(id);
}
// The effects chain, into `out`. Works in any Tone context (also Tone.Offline,
// which is how the before/after clips are rendered).
function buildFx(out){
  const bus=new Tone.Gain(),dry=new Tone.Gain(1),sat=new Tone.Distortion({distortion:0.4,oversample:'2x',wet:1}),satAmt=new Tone.Gain(0);
  const make=new Tone.Gain(1),rev=new Tone.Reverb({decay:1,preDelay:0.012,wet:1}),revIn=new Tone.Gain(8); // the convolver comes out quiet: sends are scaled up here
  bus.connect(dry);bus.connect(sat);sat.connect(satAmt);
  dry.connect(make);satAmt.connect(make);make.connect(out);
  revIn.connect(rev);rev.connect(make);
  const ch={},eqs={},sends={};
  FX_CH.forEach(c=>{
    const inp=new Tone.Gain(),lo=new Tone.Filter({type:'lowshelf',frequency:100,gain:0}),
      mid=new Tone.Filter({type:'peaking',frequency:1000,Q:1,gain:0}),hi=new Tone.Filter({type:'highshelf',frequency:6000,gain:0}),
      send=new Tone.Gain(0);
    inp.chain(lo,mid,hi,bus);hi.connect(send);send.connect(revIn);
    ch[c]=inp;eqs[c]=[lo,mid,hi];sends[c]=send;
  });
  let decay=1;
  function set(id){
    const P=SOUND_PRESETS[id]||SOUND_PRESETS.original;
    FX_CH.forEach(c=>{
      const e=P.eq[c]||[[100,0],[1000,0,1],[6000,0]],[lo,mid,hi]=eqs[c];
      lo.frequency.value=e[0][0];lo.gain.value=e[0][1];
      mid.frequency.value=e[1][0];mid.gain.value=e[1][1];mid.Q.value=e[1][2]||1;
      hi.frequency.value=e[2][0];hi.gain.value=e[2][1];
      sends[c].gain.value=P.rev.send[c]||0;
    });
    // saturation: blend the distorted copy in under the clean one
    satAmt.gain.value=P.sat;dry.gain.value=1-P.sat*0.5;
    make.gain.value=Tone.dbToGain(P.gain);
    if(P.rev.decay!==decay){decay=P.rev.decay;rev.decay=decay;}
  }
  return {ch,set,ready:()=>rev.ready}; // ready(): the reverb is made, for offline renders
}
// Drums go through the effects, the metronome straight to the master
function routePlayers(pl,f,master){
  Object.keys(SAMPLE_FILES).forEach(k=>{
    const p=pl.player(k);p.disconnect();
    p.connect(/^met_/.test(k)?master:f.ch[mixChOf(k)]);
  });
}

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
let seqWait=0;
function recreateSeq(){
  if(!audioReady) return;
  const T=Tone.getTransport();
  // the first step is about to be handed over: wait for it, or the groove would start twice, a hair apart
  clearTimeout(seqWait);
  const early=RUN&&T.ticks<=RUN.ci-T.PPQ/8; // still counting in, with time to swap
  if(isPlaying&&seq&&!seqLast&&T.state==='started'&&!early){seqWait=setTimeout(recreateSeq,30);return}
  const old=seq,oldPM=PM,last=isPlaying?seqLast:null;
  PM=buildPlayModel();
  const steps=Array.from({length:PM.to-PM.from},(_,i)=>PM.from+i); // event index = step - PM.from
  seq=new Tone.Sequence((time,step)=>{
    if(!practiceStep(step,time)) return; // count loops, step the tempo, stop after the last loop
    seqLast={time,step};recStep(step,time); // recording: when each step sounds (record.js)
    INSTS.forEach(inst=>{if(inst.id==='sticking')return;if(!S.showToms&&(inst.id==='tom1'||inst.id==='tom2'))return;if(!recSkips(inst.id,step)) trig(inst.id,PM.v[inst.id][step],time)});
    trigMet(step,time);
    if(Tone.Draw&&Tone.Draw.schedule) Tone.Draw.schedule(()=>{if(isPlaying) onStep(step)},time); // not once it's paused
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
  } else if(early){
    seq.start(RUN.ci+'i',recFrom()); // still counting in: the groove starts right after it
  } else {
    // nothing scheduled yet (just pressed Play): start over cleanly
    T.stop();seqGo(0);
  }
}
// Starts at the spot recFrom() says. The transport starts equally far into its beat, or swing would lean on the wrong notes.
function seqGo(ci){
  const T=Tone.getTransport(),f=recFrom(),ph=ci?0:Math.round(f*Tone.Time(PM.sub).toTicks())%T.PPQ;
  seq.start(ci+ph+'i',f);if(ph) T.start('+0.05',ph+'i');else T.start('+0.05');
}

/* Play / pause (Arturo, 2026-12-30): Space goes on from where it stopped; Enter goes back to the start. */
let paused=null; // {m: measure, f: how far into it}
function pausedStep(){return paused&&paused.m<S.measures?Math.min(spm()-1,Math.round(paused.f*spm()))+paused.m*spm():0}
function clearPlayhead(){document.querySelectorAll('.cell.phead').forEach(c=>c.classList.remove('phead'));try{GU.clearHighlightNoteInABCSVG()}catch(e){}}
// the grid was redrawn while paused: mark the spot again
function showPaused(){
  if(!paused||isPlaying||TX.open||REC.open||!PM) return;
  document.querySelectorAll(`.cell[data-step="${pausedStep()}"]`).forEach(c=>c.classList.add('phead'));
}
function goStart(){
  if(TX.open) return txStart();
  paused=null;REC.pos=(REC.sel?REC.sel[0]:0)*spm();
  if(isPlaying){if(seqLast){seqLast={time:seqLast.time,step:PM.from-1};REC.ring=[];recreateSeq()}return}
  currentStep=-1;clearPlayhead();recDraw(null);document.getElementById('notWrap').scrollTop=0;
}

function soundsAt(j){
  const p=PM.v;
  return !!(p.hihat[j]||p.snare[j]||p.kick[j]||(S.showToms&&(p.tom1[j]||p.tom2[j])));
}
function onStep(step){
  currentStep=step;recDraw(step);
  // grid playhead (permutation steps between grid cells keep the last cell lit)
  const g=PM.grid(step);
  if(g!==null&&!REC.open){ // the pads cover the grid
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
  if(TX.open) return txToggle(); // transcribing: Play is the recording's
  initAudio();await Tone.start();
  if(isPlaying){
    Tone.getTransport().stop();if(seq){seq.dispose();seq=null} // rebuilt on Play: a stopped one can keep notes from a mid-bar start
    // stays where it is, marked on the grid and the paper (a take goes back to where it began)
    if(currentStep>=0&&!REC.on){paused={m:Math.floor(currentStep/spm()),f:currentStep%spm()/spm()};if(REC.open) REC.pos=currentStep}
    practiceStop();isPlaying=false;currentStep=-1;followLine=null;seqLast=null;recDraw(null);
  } else {
    if(!seq) recreateSeq();
    seqLast=null;
    const ci=practiceStart(); // count-in clicks + the trainer's start tempo; the groove starts after them
    seqGo(ci);isPlaying=true;
  }
  renderPlayBtn();
}

function renderPlayBtn(){
  const b=document.getElementById('playBtn'),i=document.getElementById('playIco');
  b.classList.toggle('on',isPlaying);i.dataset.icon=isPlaying?'pause':'play';
}
