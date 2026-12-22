// Ritmo — Interface sounds: a quiet click when you press things.
// One sound everywhere (Art, 2026-12-21: the sound of hiding the grid): Kenney's
// click_003 (Interface Sounds, CC0, samples/ui/tap.wav), played a little lower
// and softer. One listener on window (capture phase, since popovers stop their
// clicks from bubbling) plays it for any button, grid cell, switch, menu item
// or tab. Play, sliders, text fields and keyboard presses stay silent.
// Settings › Interface sounds On / Off, saved as 'ritmo.uiSound' ('0' = off).
const UI_SND_KEY='ritmo.uiSound';
const UI_SND={ctx:null,buf:null,out:null,last:0,gain:.32,rate:.9,vol:.8};
function uiSoundOn(){try{return localStorage.getItem(UI_SND_KEY)!=='0'}catch(e){return true}}
function setUiSound(on){try{on?localStorage.removeItem(UI_SND_KEY):localStorage.setItem(UI_SND_KEY,'0')}catch(e){}}
// Its own small AudioContext, made on the first press (browsers need a gesture),
// so it never touches the drums' Tone.js graph or the mixer.
function uiSndInit(){
  if(UI_SND.ctx) return;
  const AC=window.AudioContext||window.webkitAudioContext;if(!AC) return;
  const ctx=UI_SND.ctx=new AC();
  UI_SND.out=ctx.createGain();UI_SND.out.gain.value=UI_SND.gain;UI_SND.out.connect(ctx.destination);
  fetch('samples/ui/tap.wav').then(r=>r.arrayBuffer())
    .then(a=>new Promise((ok,no)=>ctx.decodeAudioData(a,ok,no)))
    .then(b=>{UI_SND.buf=b}).catch(()=>{});
}
function uiSnd(){ // older callers still pass a name; there is only one sound
  if(!uiSoundOn()) return;
  uiSndInit();const ctx=UI_SND.ctx,b=UI_SND.buf;if(!ctx) return;
  if(ctx.state==='suspended') ctx.resume();
  if(!b) return;
  const now=performance.now();if(now-UI_SND.last<25) return; // one press = one sound
  UI_SND.last=now;
  // a hair of random pitch so repeated presses don't sound machine-gunned
  const s=ctx.createBufferSource();s.buffer=b;s.playbackRate.value=UI_SND.rate*(.97+Math.random()*.06);
  const g=ctx.createGain();g.gain.value=UI_SND.vol*(isPlaying?.6:1); // quieter under the groove
  s.connect(g);g.connect(UI_SND.out);s.start();
}
function uiSndFor(t){
  const el=t.closest('#playBtn,input[type=range],input[type=text],input[type=number],textarea,select,[contenteditable],.cell,[data-pop],.tog,label,button,a,[role=menuitem],[role=option],[role=tab]');
  if(!el||el.matches('.aa-pad,.rec-b,#playBtn,input[type=range],input[type=text],input[type=number],textarea,select,[contenteditable]')) return null;
  if(el.disabled||el.getAttribute('aria-disabled')==='true') return null;
  if(el.matches('label')&&!(el.control&&el.control.type==='checkbox')&&!el.querySelector('input[type=checkbox]')) return null;
  return uiSnd;
}
window.addEventListener('pointerdown',()=>{if(uiSoundOn()) uiSndInit()},true); // load early, before the first click
window.addEventListener('click',e=>{
  if(!e.isTrusted||e.detail===0) return; // keyboard / scripted clicks stay silent
  const play=uiSndFor(e.target);if(play) setTimeout(play,0); // after the app has updated
},true);
