// Ritmo — Startup: wire everything up, and rebuild on width changes. Loaded last.

// Grid line-splitting and notation width both depend on the screen width:
// rebuild when it changes (rotation, window resize). iOS also fires resize when
// Safari's bars show/hide on scroll — that only changes height, so ignore it.
let lastW=window.innerWidth,rzT=null;
window.addEventListener('resize',()=>{
  if(window.innerWidth===lastW) return;
  lastW=window.innerWidth;clearTimeout(rzT);
  rzT=setTimeout(()=>{buildGrid();renderNotation();},150);
});

function init(){
  initPattern();buildLibrary();buildMixer();wireSound();wireControls();wireTheme();syncAll();try{initAudio()}catch(e){}
  wireLayouts(); // layout explorations (dawgie branch, app/layouts.js)
  wireTips();     // one tooltip look everywhere (controls.js)
  // keep the staff lined up with the grid if either shifts (fonts loading, scrollbars, panes)
  if(window.ResizeObserver){const ro=new ResizeObserver(()=>alignNotation());ro.observe(document.getElementById('gridOuter'));ro.observe(document.querySelector('.main'));}
  restoreTrack(); // the audio you play along with, if there is one (track.js)
  initOnboarding(); // first visit only (see app/onboarding.js)
}
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init);
else init();
