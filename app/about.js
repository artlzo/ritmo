// Ritmo — About: a small modal from Settings. RITMO in block letters that decode out of
// noise when it opens (a click plays it again), then hop and shine on a loop.

/* the wordmark, in block letters (one string per letter, 6 rows each) */
const ABOUT_ART=[
  ['██████╗ ','██╔══██╗','██████╔╝','██╔══██╗','██║  ██║','╚═╝  ╚═╝'],                 // R
  ['██╗','██║','██║','██║','██║','╚═╝'],                                               // I
  ['████████╗','╚══██╔══╝','   ██║   ','   ██║   ','   ██║   ','   ╚═╝   '],             // T
  ['███╗   ███╗','████╗ ████║','██╔████╔██║','██║╚██╔╝██║','██║ ╚═╝ ██║','╚═╝     ╚═╝'], // M
  [' ██████╗ ','██╔═══██╗','██║   ██║','██║   ██║','╚██████╔╝',' ╚═════╝ '],             // O
];
const ABOUT_NOISE='░▒▓█▚▞╬╳#%&@*+=';

let ABOUT=null;
function buildAbout(){
  const ov=mk('div','ly-modal-ov ab-ov');ov.hidden=true;
  const m=mk('div','ly-modal ab');m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');m.setAttribute('aria-label','About Ritmo');m.tabIndex=-1;
  // one block per letter, so they can hop one after another
  const art=mk('div','ab-art');art.setAttribute('role','img');art.setAttribute('aria-label','Ritmo');
  ABOUT_ART.forEach((rows,i)=>{const l=mk('span','ab-l');l.style.setProperty('--i',i);l.setAttribute('aria-hidden','true');l.textContent=rows.join('\n');art.appendChild(l)});
  const head=mk('div','ab-head');head.appendChild(art);
  // back to Settings, where About opens from (Arturo, 2026-12-21)
  const back=mk('button','st-back ab-back',ico('chevron-left')+'Settings');back.type='button';head.appendChild(back);
  const body=mk('div','ab-body');
  body.innerHTML=
    '<p class="ab-p">Made by Arturo Liranzo · <a href="https://liranzo.art" target="_blank" rel="noopener">liranzo.art</a></p>'+
    '<div class="ab-credit"><span class="ab-credit-h">Acknowledgements</span>'+
    '<p class="ab-p">Thank you, Lou Montulli and Mike Johnston. Without your work on <a href="https://github.com/montulli/GrooveScribe" target="_blank" rel="noopener">Groove Scribe</a>, Ritmo wouldn’t exist. I’m forever grateful.</p>'+
    '<p class="ab-libs">Also built with <a href="https://moinejf.free.fr" target="_blank" rel="noopener">abc2svg</a> by Jean-François Moine, <a href="https://github.com/dingram/jsmidgen" target="_blank" rel="noopener">jsmidgen</a> by David Ingram, <a href="https://tonejs.github.io" target="_blank" rel="noopener">Tone.js</a> by Yotam Mann, the <a href="https://github.com/steinbergmedia/bravura" target="_blank" rel="noopener">Bravura</a> music font by Daniel Spreadbury, icons from <a href="https://lucide.dev" target="_blank" rel="noopener">Lucide</a>, and interface sounds by <a href="https://kenney.nl/assets/interface-sounds" target="_blank" rel="noopener">Kenney</a>.</p></div>';
  const done=mk('button','st-x ab-x',ico('x'));done.type='button';done.setAttribute('aria-label','Close');head.appendChild(done);
  m.append(head,body);ov.appendChild(m);document.body.appendChild(ov);
  ABOUT={ov,art,timer:null};
  const close=()=>{clearInterval(ABOUT.timer);ov.hidden=true;if(LY.settings){LY.settings.hidden=false;const b=LY.settings.querySelector('.st-about');if(b) b.focus()}};
  done.addEventListener('click',()=>{close();if(LY.settings) LY.settings.hidden=true});back.addEventListener('click',close);
  ov.addEventListener('mousedown',e=>{if(e.target===ov)close()});
  ov.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();close()}});
  art.addEventListener('click',decodeAbout);
}
function openAbout(){
  if(!ABOUT) buildAbout();
  if(LY.settings) LY.settings.hidden=true;
  ABOUT.ov.hidden=false;ABOUT.ov.querySelector('.ab').focus();
  decodeAbout();
}
// the letters decode out of noise, left to right, then hop and shine on a loop (CSS)
function decodeAbout(){
  const ls=[...ABOUT.art.children],final=ABOUT_ART.map(r=>r.join('\n'));
  clearInterval(ABOUT.timer);ABOUT.art.classList.remove('live');
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){ls.forEach((l,i)=>l.textContent=final[i]);ABOUT.art.classList.add('live');return}
  const W=40,t0=performance.now(),dur=900;
  ABOUT.timer=setInterval(()=>{
    const k=(performance.now()-t0)/dur; // 0..1: how far the reveal has got across the word
    let x=0;
    ls.forEach((l,i)=>{const w=ABOUT_ART[i][0].length;
      l.textContent=final[i].replace(/[^\s\n]/g,(ch,off)=>{const col=x+off%(w+1);return col/W<k*1.25-0.25?ch:ABOUT_NOISE[Math.random()*ABOUT_NOISE.length|0]});
      x+=w});
    if(k>=1){clearInterval(ABOUT.timer);ls.forEach((l,i)=>l.textContent=final[i]);ABOUT.art.classList.add('live')}
  },40);
}
