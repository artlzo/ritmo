// Ritmo — Onboarding: a welcome card, then six short steps on the real controls (write, feel, hear, play it in,
// practice, share) for first-time visitors.
// The page dims except for what the step is about. A step can light several separate spots: controls move around,
// and one box around two of them would cover everything in between. Some spots are live, so you can try them:
// add notes, press Play, hit the pads. The rest of the app waits until the tour is closed.
// Shown once; closing it in any way marks it seen (localStorage 'ritmo.onboarded').
// Settings › Learn › Take the tour shows it again, and so does ?onboarding in the URL.

const OB_WELCOME={title:'Welcome to Ritmo',text:'Write drum grooves fast. Hear them, practice them, and share them as sheet music, MIDI, audio or video.'};
// spots: what's lit, each a list of selectors boxed together (hidden ones are skipped)
// extra: lit too, when the card still has room beside it · live: what you can use during the step
// pads: show the pads in the grid's place · pop: a popover to show open
function obSteps(){
  const phone=matchMedia('(max-width:640px)').matches,touch=matchMedia('(hover:none)').matches;
  return [
    {title:'Write it',
     text:`${touch?'Tap':'Click'} a cell to add a note. ${touch?'Hold':'Right-click'} one for accents, ghost notes and more. Go ahead, try it.`,
     spots:[['#gridWrap']],extra:[['#notArea']],live:['#gridWrap']},
    {title:'Set the feel',
     text:'Change the time signature, or switch to triplets and swing.'+(phone?'':' The two icons add stickings and toms.'),
     spots:[['.ly-groove','.ly-feel','#gridTools .gt-mid .gt-b']]},
    {title:'Hear it',
     text:'Press Play and keep editing while it loops. Tempo, metronome and mixer are beside it.',
     spots:[['#playBtn'],['.ly-bpm','.ly-tap','.ly-split','#mixBtn']],live:['#playBtn','.ly-bpm','.ly-tap']},
    {title:'Play it in',
     text:`Press Record and play the groove on the pads${touch?'':' or your keyboard'}. Your hits turn into notes.`,
     spots:[['.rec-pads'],['.rec-b']],live:['.rec-pads'],pads:true},
    phone?
    {title:'Practice it',
     text:'Practice mode shows the groove full screen, with a loop and a speed trainer. Library keeps the grooves you save.',
     spots:[['#pop-pbmore'],['#pbMoreBtn']],pop:'pbmore'}:
    {title:'Practice it',
     text:'Practice mode shows the groove full screen, with a count-in, a loop and a speed trainer.',
     spots:[['#pop-main'],['#menuBtn']],pop:'main'},
    {title:'Share it',
     text:`Print it, copy the image, or export MIDI, audio and video.${phone?'':' Library, in the menu beside it, keeps the grooves you save.'} There’s more in Settings&nbsp;›&nbsp;Learn.`,
     spots:[['#pop-export'],['#exportBtn','#menuBtn','#settingsBtn']],pop:'export'},
  ];
}
const OB_PAD=6,OB_GAP=12,OB_EDGE=12; // room around a spot · between a spot and the card · to the screen's edges
let obStep=-1,obEl=null,obList=[]; // -1 = the welcome card

const obShown=sels=>sels.flatMap(s=>[...document.querySelectorAll(s)]).map(e=>e.getBoundingClientRect()).filter(r=>r.width&&r.height);
function obBox(sels){
  const rs=obShown(sels);if(!rs.length) return null;
  const p=/^#pop-/.test(sels[0])?0:OB_PAD; // a popover has its own edge
  const l=Math.max(0,Math.min(...rs.map(r=>r.left))-p),t=Math.max(0,Math.min(...rs.map(r=>r.top))-p);
  return {l,t,r:Math.min(innerWidth,Math.max(...rs.map(r=>r.right))+p),b:Math.min(innerHeight,Math.max(...rs.map(r=>r.bottom))+p)};
}

function initOnboarding(){
  const forced=new URLSearchParams(location.search).has('onboarding');
  let seen=false;try{seen=localStorage.getItem('ritmo.onboarded')==='1'}catch(e){}
  if(forced||!seen) setTimeout(openOnboarding,500); // let the app show first
}

function openOnboarding(){
  closeOnboarding(false);
  obStep=-1;obList=obSteps();
  if(gridHidden) setGridHidden(false); // step 1 points at the grid
  obEl=document.createElement('div');
  obEl.className='ob';
  const two=c=>`<rect class="${c}" rx="8"/><rect class="${c}" rx="8"/>`;
  obEl.innerHTML=`<svg class="ob-dim" aria-hidden="true"><mask id="obMask"><rect width="100%" height="100%" fill="#fff"/>${two('ob-hole')}</mask>
    <rect class="ob-veil" width="100%" height="100%" mask="url(#obMask)"/>${two('ob-ring')}</svg>
    <div class="ob-block"></div>
    <div class="ob-card" role="dialog" aria-modal="true" aria-labelledby="obTitle" aria-describedby="obText"></div>`;
  obEl.addEventListener('click',e=>e.stopPropagation()); // a click on the page would close the popover a step shows
  document.body.appendChild(obEl);
  document.body.classList.add('ob-on');
  obRender();
  setTimeout(()=>obEl&&obEl.classList.add('ob-live'),50); // glide between steps, not into the first one
  window.addEventListener('keydown',obKey,true);
  window.addEventListener('resize',obResize);
}

function closeOnboarding(markSeen=true){
  if(!obEl) return;
  obEl.remove();obEl=null;
  document.body.classList.remove('ob-on');
  window.removeEventListener('keydown',obKey,true);
  window.removeEventListener('resize',obResize);
  closePops(null);setPads(false);
  if(markSeen){try{localStorage.setItem('ritmo.onboarded','1')}catch(e){}}
}

function obGo(d){
  const n=obStep+d;
  if(n<-1) return;
  if(n>=obList.length){closeOnboarding();return;}
  obStep=n;obRender();
}
// The tour's keys: ← → Esc, Tab stays in the card, Space plays where Play is lit. The app's own shortcuts wait
// (the pads' keys work in their step: recKey in record.js gets them first).
function obKey(e){
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeOnboarding();return}
  if(e.target.tagName==='INPUT') return; // typing a tempo
  if(e.metaKey||e.ctrlKey||e.altKey) return;
  e.stopPropagation();
  if(e.key==='ArrowRight') obGo(1);
  else if(e.key==='ArrowLeft') obGo(-1);
  else if(e.code==='Space'&&obStep>=0&&(obList[obStep].live||[]).includes('#playBtn')){e.preventDefault();if(!e.repeat) togglePlay()}
  else if(e.key==='Tab'){
    const bs=[...obEl.querySelectorAll('.ob-card button')],i=bs.indexOf(document.activeElement);
    e.preventDefault();bs[(i+(e.shiftKey?-1:1)+bs.length)%bs.length].focus();
  }
}
function obResize(){obList=obSteps();obStage();obPlace()} // a turned phone or a resized window can change the layout

function obRender(){
  const card=obEl.querySelector('.ob-card'),welcome=obStep<0;
  const last=obStep===obList.length-1,s=welcome?OB_WELCOME:obList[obStep];
  card.classList.toggle('ob-welcome',welcome);
  card.innerHTML=`<div class="ob-inner">
    <button class="st-x ob-x" type="button" data-go="done" aria-label="Close the tour">${ico('x')}</button>
    <h2 class="ob-title" id="obTitle">${s.title}</h2>
    <p class="ob-text" id="obText">${s.text}</p>
    <div class="ob-foot">
      ${welcome?'':`<span class="ob-dots" role="img" aria-label="Step ${obStep+1} of ${obList.length}">${obList.map((_,i)=>`<i${i===obStep?' class="on"':''}></i>`).join('')}</span>`}
      <span class="ob-btns">
        ${welcome?'':'<button class="ob-btn" type="button" data-go="-1">Back</button>'}
        <button class="ob-btn ob-primary" type="button" data-go="1">${welcome?'Show me around':last?'Done':'Next'}</button>
      </span>
    </div>
  </div>`;
  card.querySelectorAll('[data-go]').forEach(b=>b.addEventListener('click',()=>{
    if(b.dataset.go==='done') closeOnboarding();else obGo(+b.dataset.go);
  }));
  obStage();obPlace();
  card.querySelector('.ob-primary').focus({preventScroll:true,focusVisible:false});
}

// Set the app up for the step: the grid or the pads, and the popover it talks about
function obStage(){
  const s=obList[obStep]||{};
  document.getElementById('ctx').style.display='none';closeRowMenu();
  setPads(!!s.pads);
  closePops(s.pop||null);
  if(s.pop){
    const pop=document.getElementById('pop-'+s.pop);
    pop.classList.add('open');pop.getAnimations().forEach(a=>a.finish()); // measured at its full size
    keepInView(pop);
  }
}

// Where the card goes: beside a spot (below, above, left or right) or else in a corner, inside the screen and over no spot
function obSpotFor(cw,ch,boxes){
  const W=innerWidth,H=innerHeight,m=OB_EDGE,g=OB_GAP,clamp=(v,hi)=>Math.max(m,Math.min(v,hi-m));
  const tries=boxes.flatMap(b=>{
    const cx=clamp((b.l+b.r-cw)/2,W-cw),cy=clamp(b.t,H-ch);
    return [[cx,b.b+g],[cx,b.t-g-ch],[b.l-g-cw,cy],[b.r+g,cy]];
  }).concat([[W-cw-m,m],[m,m],[W-cw-m,H-ch-m],[m,H-ch-m]]);
  return tries.find(([x,y])=>x>=m&&y>=m&&x+cw<=W-m&&y+ch<=H-m&&
    boxes.every(o=>x>=o.r+g||x+cw<=o.l-g||y>=o.b+g||y+ch<=o.t-g))||null;
}
// Light the step's spots and put the card beside them. Both move with CSS transitions, so a step glides into the
// next. On the welcome card nothing is lit: the first spot opens from the middle of the screen.
function obPlace(){
  if(!obEl) return;
  const card=obEl.querySelector('.ob-card'),cw=card.offsetWidth,ch=card.offsetHeight,s=obList[obStep];
  let boxes=[],at=[(innerWidth-cw)/2,(innerHeight-ch)/2];
  if(s){
    boxes=s.spots.map(obBox).filter(Boolean);
    const more=boxes.concat((s.extra||[]).map(obBox).filter(Boolean));
    let p=more.length>boxes.length?obSpotFor(cw,ch,more):null;
    if(p) boxes=more;else p=obSpotFor(cw,ch,boxes);
    at=p||[innerWidth-cw-OB_EDGE,innerHeight-ch-OB_EDGE]; // no room (a phone on its side): the corner
  }
  card.style.left=Math.round(at[0])+'px';card.style.top=Math.round(at[1])+'px';
  const set=(els,b)=>els.forEach(el=>{el.style.x=b.l+'px';el.style.y=b.t+'px';el.style.width=b.r-b.l+'px';el.style.height=b.b-b.t+'px'});
  const dot=b=>{const x=(b.l+b.r)/2,y=(b.t+b.b)/2;return {l:x,r:x,t:y,b:y}};
  const holes=obEl.querySelectorAll('.ob-hole'),rings=obEl.querySelectorAll('.ob-ring');
  holes.forEach((h,i)=>{
    const els=[h,rings[i]],b=boxes[i];
    if(b&&i&&!h._b){els.forEach(el=>el.style.transition='none');set(els,dot(b));h.getBoundingClientRect();els.forEach(el=>el.style.transition='')} // the second spot opens in place
    set(els,b||dot(h._b||{l:0,r:innerWidth,t:0,b:innerHeight}));
    rings[i].style.opacity=b?1:0;h._b=b;
  });
  // the page takes no clicks, except through the live spots
  const live=s&&s.live?s.live.flatMap(q=>obShown([q])):[];
  obEl.querySelector('.ob-block').style.clipPath=`path(evenodd,"M0 0H${innerWidth}V${innerHeight}H0Z${live.map(r=>`M${r.left} ${r.top}H${r.right}V${r.bottom}H${r.left}Z`).join('')}")`;
}
