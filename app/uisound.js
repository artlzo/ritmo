// Ritmo — Interface sounds: a quiet click when you press things.
// Sounds: Kenney's Interface Sounds (CC0), samples/ui/. One listener on window
// (capture phase, since popovers stop their clicks from bubbling) looks at what
// was pressed, waits a tick for the app to update, then picks a sound:
//   grid note on / off      cell.wav, higher / lower and softer
//   switch on / off         tap.wav, higher / lower
//   popover or menu opens   open.wav (closing is silent)
//   any other button        tap.wav
// Play, sliders, text fields and keyboard presses stay silent.
// Settings › Interface sounds On / Off, saved as 'ritmo.uiSound' ('0' = off).
const UI_SND_KEY='ritmo.uiSound';
const UI_SND_FILES={tap:'tap',cell:'cell',open:'open'};
const UI_SND={ctx:null,buf:{},out:null,last:0,gain:.32};
function uiSoundOn(){try{return localStorage.getItem(UI_SND_KEY)!=='0'}catch(e){return true}}
function setUiSound(on){try{on?localStorage.removeItem(UI_SND_KEY):localStorage.setItem(UI_SND_KEY,'0')}catch(e){}}
// Its own small AudioContext, made on the first press (browsers need a gesture),
// so it never touches the drums' Tone.js graph or the mixer.
function uiSndInit(){
  if(UI_SND.ctx) return;
  const AC=window.AudioContext||window.webkitAudioContext;if(!AC) return;
  const ctx=UI_SND.ctx=new AC();
  UI_SND.out=ctx.createGain();UI_SND.out.gain.value=UI_SND.gain;UI_SND.out.connect(ctx.destination);
  Object.entries(UI_SND_FILES).forEach(([k,f])=>{
    fetch('samples/ui/'+f+'.wav').then(r=>r.arrayBuffer())
      .then(a=>new Promise((ok,no)=>ctx.decodeAudioData(a,ok,no)))
      .then(b=>{UI_SND.buf[k]=b}).catch(()=>{});
  });
}
function uiSnd(name,rate=1,vol=1){
  if(!uiSoundOn()) return;
  uiSndInit();const ctx=UI_SND.ctx,b=UI_SND.buf[name];if(!ctx) return;
  if(ctx.state==='suspended') ctx.resume();
  if(!b) return;
  const now=performance.now();if(now-UI_SND.last<25) return; // one press = one sound
  UI_SND.last=now;
  // a hair of random pitch so repeated presses don't sound machine-gunned
  const s=ctx.createBufferSource();s.buffer=b;s.playbackRate.value=rate*(.97+Math.random()*.06);
  const g=ctx.createGain();g.gain.value=vol*(isPlaying?.6:1); // quieter under the groove
  s.connect(g);g.connect(UI_SND.out);s.start();
}
function uiSndFor(t){
  const el=t.closest('#playBtn,input[type=range],input[type=text],input[type=number],textarea,select,[contenteditable],.cell,[data-pop],.aa-switch,label,button,a,[role=menuitem],[role=option],[role=tab]');
  if(!el||el.matches('#playBtn,input[type=range],input[type=text],input[type=number],textarea,select,[contenteditable]')) return null;
  if(el.disabled||el.getAttribute('aria-disabled')==='true') return null;
  if(el.classList.contains('cell')) return ()=>el.classList.contains('on')?uiSnd('cell',1.06):uiSnd('cell',.84,.7);
  const box=el.querySelector('input[type=checkbox]')||(el.matches('label')&&el.control&&el.control.type==='checkbox'?el.control:null);
  if(box) return ()=>box.checked?uiSnd('tap',1.15):uiSnd('tap',.85,.8);
  if(el.matches('label')) return null;
  if(el.dataset.pop){const p=document.getElementById('pop-'+el.dataset.pop);return ()=>{if(p&&p.classList.contains('open')) uiSnd('open')}}
  if(el.hasAttribute('aria-expanded')) return ()=>el.getAttribute('aria-expanded')==='true'?uiSnd('open'):uiSnd('tap',.9,.8);
  return ()=>uiSnd('tap');
}
window.addEventListener('pointerdown',()=>{if(uiSoundOn()) uiSndInit()},true); // load early, before the first click
window.addEventListener('click',e=>{
  if(!e.isTrusted||e.detail===0) return; // keyboard / scripted clicks stay silent
  const play=uiSndFor(e.target);if(play) setTimeout(play,0); // after the app has updated
},true);
