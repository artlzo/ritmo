// Ritmo — Mixer: a channel strip per voice (hi-hat, snare, kick, toms, click):
// level, a vertical fader, mute. The levels and routing live in app/audio.js
// (MIX, MUTE, applyMix). Also paints every slider's filled track (paintRange).

const MIX_SHORT={hh:'Hi-hat',sn:'Snare',kk:'Kick',tom:'Toms',met:'Click'};
function buildMixer(){
  const box=document.getElementById('mixer');
  box.innerHTML=MIX_CH.map(c=>`<div class="mix-row" data-ch="${c.id}">
    <span class="mix-v">${MIX[c.id]}</span>
    <input type="range" class="rng mix-rng" min="0" max="100" value="${MIX[c.id]}" aria-label="${c.nm} volume">
    <button class="mix-mute" type="button"><svg class="ph"><use href="app/icons.svg#speaker-high"/></svg></button>
    <span class="mix-lbl">${MIX_SHORT[c.id]}</span></div>`).join('');
  box.querySelectorAll('.mix-row').forEach(row=>{
    const ch=row.dataset.ch,nm=MIX_CH.find(c=>c.id===ch).nm;
    const rng=row.querySelector('.mix-rng'),val=row.querySelector('.mix-v'),mute=row.querySelector('.mix-mute');
    const sync=()=>{
      const off=!!MUTE[ch]||MIX[ch]===0;
      val.textContent=MUTE[ch]?'Off':MIX[ch];row.classList.toggle('muted',off);
      mute.querySelector('use').setAttribute('href','app/icons.svg#'+(off?'speaker-slash':'speaker-high'));
      mute.title=(MUTE[ch]?'Unmute ':'Mute ')+nm;
      paintRange(rng);
      if(ch==='met'&&typeof syncMetVol==='function') syncMetVol();
      if(typeof LAYOUT!=='undefined'&&LAYOUT) syncLayout();
    };
    rng.addEventListener('input',()=>{MIX[ch]=+rng.value;if(MIX[ch]>0)MUTE[ch]=false;applyMix();saveMix();sync()});
    rng.addEventListener('dblclick',()=>{MIX[ch]=80;MUTE[ch]=false;rng.value=80;applyMix();saveMix();sync()}); // back to the default level
    mute.addEventListener('click',()=>{MUTE[ch]=!MUTE[ch];applyMix();saveMix();sync()});
    sync();
  });
}

// Sliders show how far along they are: --pct feeds the track's fill
function paintRange(r){ const lo=+r.min||0,hi=+r.max||100; r.style.setProperty('--pct',((r.value-lo)/(hi-lo)*100)+'%'); }
document.addEventListener('input',e=>{ if(e.target.classList&&e.target.classList.contains('rng')) paintRange(e.target); });
