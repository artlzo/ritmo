// Ritmo — What's new: a card over the app that shows, once, what changed since
// the last visit: one release at a time (a title, a few bullets, one picture),
// Back / Next, then Got it. "All updates" turns the card into the whole list.
// Settings › What's new opens the list again.
// The newest release seen is kept in localStorage 'ritmo.seenNew'. First-time
// visitors get the onboarding instead and nothing here. ?whatsnew shows it again.
// To add a release: put it first in NEWS, with two pictures in app/
// (new-<img>.jpg and new-<img>-dark.jpg, 960×600).

const NEWS=[
  {id:'2026-12-05-sheet',date:'Dec 5, 2026',title:'Groove or Sheet',img:'sheet',bullets:[
    'Show just the section you’re editing, or the whole song in order.',
    'Each section sits under its name. Hide the names in Settings for one long piece.',
    'Copy image takes what’s on the sheet.']},
  {id:'2026-12-05-midi',date:'Dec 5, 2026',title:'Export MIDI',img:'midi',bullets:[
    'Share › Export MIDI… saves this section or the whole song.',
    'Repeat it once, 2×, 4× or 8×, with a click track if you want one.',
    'General MIDI, or your own drum map for any plugin.']},
  {id:'2026-12-05-practice',date:'Dec 5, 2026',title:'Count-in, loop and speed trainer',img:'practice',bullets:[
    'Count in 1 or 2 bars before the groove starts.',
    'Loop any range of bars, forever or 2, 4 or 8 times.',
    'The speed trainer adds tempo every few loops, and goes back when you stop.']},
  {id:'2026-12-05-metronome',date:'Dec 5, 2026',title:'A metronome of its own',img:'metronome',bullets:[
    'Clicks on 4ths, 8ths, triplets or 16ths, whatever the grid.',
    'Three sounds, Click, Beep and Wood, with beat 1 accented.',
    'Its volume is the mixer’s Click channel.']},
];
const WN_KEY='ritmo.seenNew';
let wnEl=null,wnList=[],wnIdx=0,wnBack=null;

function initWhatsNew(){
  const forced=new URLSearchParams(location.search).has('whatsnew');
  let seen=null,onboarded=false;
  try{seen=localStorage.getItem(WN_KEY);onboarded=localStorage.getItem('ritmo.onboarded')==='1'}catch(e){}
  if(forced){setTimeout(()=>openWhatsNew(NEWS),600);return}
  if(!onboarded){wnMarkSeen();return} // a first visit: the onboarding is enough
  const n=NEWS.findIndex(r=>r.id===seen),fresh=n<0?NEWS:NEWS.slice(0,n);
  if(fresh.length) setTimeout(()=>{if(!obEl) openWhatsNew(fresh)},600);
}
function wnMarkSeen(){try{localStorage.setItem(WN_KEY,NEWS[0].id)}catch(e){}}

// list: the releases to page through, newest first. all=true opens the full list.
function openWhatsNew(list,all){
  closeWhatsNew(false);closePops(null);
  wnBack=document.activeElement;wnList=list.length?list:NEWS;wnIdx=0;
  wnEl=mk('div','ly-modal-ov wn-ov');
  wnEl.innerHTML='<div class="wn" role="dialog" aria-modal="true" aria-labelledby="wnT"></div>';
  document.body.appendChild(wnEl);
  wnEl.addEventListener('mousedown',e=>{if(e.target===wnEl) closeWhatsNew()});
  wnEl.addEventListener('keydown',wnKey);
  all?wnRenderAll():wnRender();
}
function closeWhatsNew(markSeen=true){
  if(!wnEl) return;
  wnEl.remove();wnEl=null;
  if(markSeen) wnMarkSeen();
  if(wnBack&&wnBack.focus&&wnBack.offsetParent) wnBack.focus();
}
function wnKey(e){
  e.stopPropagation();
  if(e.key==='Escape'){e.preventDefault();closeWhatsNew()}
  else if(wnEl.querySelector('.wn-one')){
    if(e.key==='ArrowRight'&&wnIdx<wnList.length-1){wnIdx++;wnRender()}
    else if(e.key==='ArrowLeft'&&wnIdx>0){wnIdx--;wnRender()}
  }
}
const wnPic=r=>`<div class="wn-pic"><img class="wn-l" src="app/new-${r.img}.jpg" alt="" width="960" height="600"><img class="wn-d" src="app/new-${r.img}-dark.jpg" alt="" width="960" height="600"></div>`;
const wnBody=r=>`<ul class="wn-ul">${r.bullets.map(b=>`<li>${b}</li>`).join('')}</ul>`;

function wnRender(){
  const r=wnList[wnIdx],last=wnIdx===wnList.length-1,box=wnEl.querySelector('.wn');
  box.className='wn wn-one';
  box.innerHTML=`${wnPic(r)}
    <div class="wn-in">
      <div class="wn-kick"><span>What’s new</span><span class="wn-date">${r.date}</span></div>
      <h2 class="wn-h" id="wnT">${r.title}</h2>${wnBody(r)}
    </div>
    <div class="wn-f">
      ${wnList.length>1?`<span class="wn-dots" aria-label="${wnIdx+1} of ${wnList.length}">${wnList.map((_,j)=>`<i class="${j===wnIdx?'on':''}"></i>`).join('')}</span>`:''}
      <button class="ob-btn wn-all" type="button">All updates</button>
      <span class="ob-btns">
        ${wnIdx?'<button class="ob-btn" type="button" data-go="-1">Back</button>':''}
        <button class="ob-btn ob-primary" type="button" data-go="${last?'done':1}">${last?'Got it':'Next'}</button>
      </span>
    </div>`;
  box.querySelector('.wn-all').addEventListener('click',wnRenderAll);
  box.querySelectorAll('[data-go]').forEach(b=>b.addEventListener('click',()=>{
    if(b.dataset.go==='done') closeWhatsNew();else{wnIdx+=+b.dataset.go;wnRender()}
  }));
  box.querySelector('.ob-primary').focus({preventScroll:true,focusVisible:false});
}
function wnRenderAll(){
  const box=wnEl.querySelector('.wn');
  box.className='wn wn-all-v';
  box.innerHTML=`<div class="wn-top"><h2 class="ly-modal-h" id="wnT">What’s new</h2></div>
    <div class="wn-scroll">${NEWS.map(r=>`<article class="wn-item">
      <div class="wn-kick"><h3 class="wn-h">${r.title}</h3><span class="wn-date">${r.date}</span></div>
      ${wnPic(r)}${wnBody(r)}</article>`).join('')}</div>
    <div class="wn-f"><span class="ob-btns"><button class="ob-btn ob-primary" type="button">Done</button></span></div>`;
  const done=box.querySelector('.ob-primary');
  done.addEventListener('click',()=>closeWhatsNew());done.focus({preventScroll:true,focusVisible:false});
}
