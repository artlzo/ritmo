// Ritmo — Onboarding: a welcome card, then 3 coach marks on the real controls
// (write the groove → hear it → copy it) for first-time visitors.
// It opens gently: the app shows first, then a centered welcome card over a
// dimmed page; "Show me around" shrinks the dim's opening from the middle of
// the screen onto the grid, and the card glides to each step's controls.
// Shown once; closing it in any way marks it seen (localStorage
// 'ritmo.onboarded'). ?onboarding in the URL shows it again.

// Copy edited with the stop-slop and zero-slop writing skills. The point is
// pasting the notation anywhere you write music, so no app is named.
const OB_WELCOME={title:'Welcome to Ritmo',text:'Write a groove fast and paste the notation wherever you write music.'};
const OB_STEPS=[
  {title:'Write the groove',
   text:'Tap a cell to add a note. Hold or right-click one for accents, ghost notes and open hi&#8209;hats.',
   rect:()=>obRectOf(['#gridWrap'])},
  {title:'Hear it',
   text:'Press Play and keep editing while it loops. Set the tempo and time signature beside it.',
   rect:()=>obRectOf(['#playBtn','[data-pop="groove"]'])},
  {title:'Copy it',
   text:'Use the image button to copy the notation, then paste it into any app, on your computer or your iPad.',
   rect:()=>obRectOf(['#copyPngBtn'])},
];
let obStep=-1,obEl=null; // -1 = the welcome card

function obRectOf(sels){
  const rs=sels.map(s=>document.querySelector(s)).filter(Boolean).map(e=>e.getBoundingClientRect()).filter(r=>r.width||r.height); // skip hidden ones (a layout may hide them)
  return {left:Math.min(...rs.map(r=>r.left)),top:Math.min(...rs.map(r=>r.top)),
          right:Math.max(...rs.map(r=>r.right)),bottom:Math.max(...rs.map(r=>r.bottom))};
}

function initOnboarding(){
  const forced=new URLSearchParams(location.search).has('onboarding');
  let seen=false;try{seen=localStorage.getItem('ritmo.onboarded')==='1'}catch(e){}
  if(forced||!seen) setTimeout(openOnboarding,500); // let the app show first
}

function openOnboarding(){
  closeOnboarding(false);
  closePops(null);
  obStep=-1;
  if(gridHidden) setGridHidden(false); // step 1 points at the grid
  obEl=document.createElement('div');
  obEl.className='ob';
  obEl.innerHTML='<div class="ob-spot"></div><div class="ob-card" role="dialog" aria-modal="true" aria-labelledby="obTitle"></div>';
  document.body.appendChild(obEl);
  obRender();
  setTimeout(()=>obEl&&obEl.classList.add('ob-live'),50); // glide between steps, not into the first one
  document.addEventListener('keydown',obKey);
  window.addEventListener('resize',obPlace);
}

function closeOnboarding(markSeen=true){
  if(!obEl) return;
  obEl.remove();obEl=null;
  document.removeEventListener('keydown',obKey);
  window.removeEventListener('resize',obPlace);
  if(markSeen){try{localStorage.setItem('ritmo.onboarded','1')}catch(e){}}
}

function obGo(d){
  const n=obStep+d;
  if(n<-1) return;
  if(n>=OB_STEPS.length){closeOnboarding();return;}
  obStep=n;obRender();
}
function obKey(e){
  if(e.key==='Escape'){e.preventDefault();closeOnboarding();}
  else if(e.key==='ArrowRight') obGo(1);
  else if(e.key==='ArrowLeft') obGo(-1);
}

function obRender(){
  const card=obEl.querySelector('.ob-card'),welcome=obStep<0;
  const last=obStep===OB_STEPS.length-1,s=welcome?OB_WELCOME:OB_STEPS[obStep];
  card.classList.toggle('ob-welcome',welcome);
  card.innerHTML=`<div class="ob-inner">
    <h2 class="ob-title" id="obTitle">${s.title}</h2>
    <p class="ob-text">${s.text}</p>
    <div class="ob-foot">
      <span class="ob-count">${welcome?'':`${obStep+1} of ${OB_STEPS.length}`}</span>
      <span class="ob-btns">
        ${last?'':'<button class="aa-btn" data-variant="ghost" type="button" data-go="done">Skip</button>'}
        <button class="aa-btn ob-primary" data-variant="primary" type="button" data-go="1">${welcome?'Show me around':last?'Got it':'Next'}</button>
      </span>
    </div>
  </div>`;
  card.querySelectorAll('[data-go]').forEach(b=>b.addEventListener('click',()=>{
    if(b.dataset.go==='done') closeOnboarding();else obGo(+b.dataset.go);
  }));
  obPlace();
  card.querySelector('.ob-primary').focus({preventScroll:true});
}

// Welcome: the dim's opening is a point in the middle of the screen and the
// card is centered. Steps: ring the controls and put the card beside them,
// below if it fits, otherwise above (on phones the toolbar is at the bottom).
// Both move with a CSS transition, so each step glides into the next.
function obPlace(){
  if(!obEl) return;
  const spot=obEl.querySelector('.ob-spot'),card=obEl.querySelector('.ob-card');
  const cw=card.offsetWidth,ch=card.offsetHeight,m=12;
  if(obStep<0){
    Object.assign(spot.style,{left:innerWidth/2+'px',top:innerHeight/2+'px',width:'0px',height:'0px'});
    Object.assign(card.style,{left:Math.round((innerWidth-cw)/2)+'px',top:Math.round((innerHeight-ch)/2)+'px'});
    return;
  }
  const r=OB_STEPS[obStep].rect(),pad=6,gap=12;
  Object.assign(spot.style,{left:r.left-pad+'px',top:r.top-pad+'px',width:r.right-r.left+2*pad+'px',height:r.bottom-r.top+2*pad+'px'});
  const below=r.bottom+pad+gap+ch<=innerHeight-m;
  const top=below?r.bottom+pad+gap:Math.max(m,r.top-pad-gap-ch);
  const left=Math.min(Math.max(m,(r.left+r.right)/2-cw/2),innerWidth-cw-m);
  Object.assign(card.style,{left:Math.round(left)+'px',top:Math.round(top)+'px'});
}
