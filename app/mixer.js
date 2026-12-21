// Ritmo — Mixer: a channel strip per voice (the ones on the grid, and the click):
// level, a vertical fader, mute (for the Click: the metronome's on/off). The
// levels and routing live in app/audio.js (MIX, MUTE, applyMix). Also paints every slider's filled track (paintRange).

const MIX_SHORT={hh:'Hi-hat',sn:'Snare',kk:'Kick',tom:'Toms',tb:'Tamb',cl:'Clap',met:'Click'};
// a strip only for what's on the grid (and the voice permutations move); the click always
const MIX_ROW={hh:'hihat',sn:'snare',kk:'kick',tom:'tom1',tb:'tamb',cl:'clap'};
function mixShown(ch){const i=MIX_ROW[ch];return !i||rowOn(i)||(permActive()&&S.perm.voice===i)}
// The Click channel's on/off IS the metronome's on/off (S.met), the same switch
// as the playbar's metronome button: two separate switches meant the mixer could
// say "on" while the metronome was off, and it took several clicks to hear a change.
const metOn=()=>S.met!=='off';
function setMetOn(on){
  if(on===metOn()) return;
  S.met=on?metLastRate:'off';
  syncControls(); // the playbar button, the sidebar rate, and this mixer (syncMixer)
}
// Turning a channel on at level 0 would still be silent: bring it back to the default level
function unmuteLevel(ch){ if(MIX[ch]===0){MIX[ch]=80;applyMix();saveMix();} }
let mixSyncs=[];
function syncMixer(){ mixSyncs.forEach(f=>f()); }
// Mixer › Sound: Default · Punchy · Room · Warm (setSound in app/audio.js).
// Switch while it plays to compare.
function syncSound(){
  document.querySelectorAll('#segSound .seg-b').forEach(b=>b.classList.toggle('on',b.dataset.snd===SOUND));
}
function wireSound(){
  document.querySelectorAll('#segSound .seg-b').forEach(b=>b.addEventListener('click',()=>{setSound(b.dataset.snd);syncSound()}));
  syncSound();
}
function buildMixer(){
  const box=document.getElementById('mixer');
  if(MUTE.met){MUTE.met=false;saveMix();} // the Click no longer has a mute of its own
  box.innerHTML=MIX_CH.map(c=>`<div class="mix-row" data-ch="${c.id}">
    <span class="mix-v">${MIX[c.id]}</span>
    <input type="range" class="rng mix-rng" min="0" max="100" value="${MIX[c.id]}" aria-label="${c.nm} volume">
    <button class="mix-mute" type="button">${ico('volume-2')}</button>
    <span class="mix-lbl">${MIX_SHORT[c.id]}</span></div>`).join('');
  mixSyncs=[];
  box.querySelectorAll('.mix-row').forEach(row=>{
    const ch=row.dataset.ch,nm=MIX_CH.find(c=>c.id===ch).nm,isMet=ch==='met';
    const rng=row.querySelector('.mix-rng'),val=row.querySelector('.mix-v'),mute=row.querySelector('.mix-mute');
    const isOff=()=>isMet?!metOn():!!MUTE[ch];
    const sync=()=>{
      row.hidden=!mixShown(ch);
      const off=isOff()||MIX[ch]===0;
      rng.value=MIX[ch];
      val.textContent=isOff()?'Off':MIX[ch];row.classList.toggle('muted',off);
      mute.innerHTML=ico(off?'volume-x':'volume-2');
      mute.title=isMet?(metOn()?'Turn the metronome off':'Turn the metronome on'):(MUTE[ch]?'Unmute ':'Mute ')+nm;
      mute.setAttribute('aria-pressed',String(off));
      paintRange(rng);
      if(isMet&&typeof syncMetVol==='function') syncMetVol();
      if(typeof LAYOUT!=='undefined'&&LAYOUT) syncLayout();
    };
    mixSyncs.push(sync);
    // moving a fader up turns its channel on (for the Click, the metronome)
    rng.addEventListener('input',()=>{MIX[ch]=+rng.value;applyMix();saveMix();
      if(MIX[ch]>0){ if(isMet) setMetOn(true); else MUTE[ch]=false; }
      sync()});
    rng.addEventListener('dblclick',()=>{MIX[ch]=80;applyMix();saveMix();isMet?setMetOn(true):(MUTE[ch]=false);sync()}); // back to the default level
    mute.addEventListener('click',()=>{
      const turnOn=isOff()||MIX[ch]===0;
      if(turnOn) unmuteLevel(ch);
      if(isMet) setMetOn(turnOn);
      else {MUTE[ch]=!turnOn;applyMix();saveMix();}
      sync();
    });
    sync();
  });
}

// Sliders show how far along they are: --pct feeds the track's fill
function paintRange(r){ const lo=+r.min||0,hi=+r.max||100; r.style.setProperty('--pct',((r.value-lo)/(hi-lo)*100)+'%'); }
document.addEventListener('input',e=>{ if(e.target.classList&&e.target.classList.contains('rng')) paintRange(e.target); });
