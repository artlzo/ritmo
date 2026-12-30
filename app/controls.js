// Ritmo — Controls: buttons, toolbar popovers, time signature / subdivision / metronome, the grid tab.

/* ═══ CONTROLS ═══ */
function wireControls(){
  document.getElementById('playBtn').addEventListener('click',togglePlay);
  document.getElementById('bpmUp').addEventListener('click',()=>setBpm(S.bpm+1));
  document.getElementById('bpmDn').addEventListener('click',()=>setBpm(S.bpm-1));
  document.getElementById('bpmV').addEventListener('change',function(){setBpm(+this.value)});
  document.getElementById('swingR').addEventListener('input',function(){
    S.swing=+this.value;document.getElementById('swingV').textContent=isTriplet()?'N/A':S.swing+'%';
    applySwing();
  });
  // time signature popover
  document.getElementById('tsNumSel').addEventListener('change',function(){const v=+this.value;changeGrid(()=>{S.tsNum=v})});
  document.getElementById('tsDenSel').addEventListener('change',function(){const v=+this.value;changeGrid(()=>{S.tsDen=v})});
  // subdivision popover (note value × feel -> engine division)
  document.querySelectorAll('#segNote .seg-b').forEach(b=>b.addEventListener('click',()=>{applyDivision(divFor(+b.dataset.val,valFeelFor(S.div)[1]))}));
  document.querySelectorAll('#segFeel .seg-b').forEach(b=>b.addEventListener('click',()=>{applyDivision(divFor(valFeelFor(S.div)[0],b.dataset.feel))}));
  // metronome popover
  document.getElementById('metTog').addEventListener('change',function(){S.met=this.checked?metLastRate:'off';syncControls()});
  document.querySelectorAll('#segMetRate .seg-b').forEach(b=>b.addEventListener('click',()=>{metLastRate=b.dataset.rate;S.met=b.dataset.rate;syncControls()}));
  document.querySelectorAll('#segMetSound .seg-b').forEach(b=>b.addEventListener('click',()=>{MET.sound=b.dataset.snd;saveMet();syncControls();previewMet()}));
  document.getElementById('metAcc').addEventListener('change',function(){MET.accent=this.checked;saveMet()});
  document.getElementById('metVol').addEventListener('input',function(){MIX.met=+this.value;applyMix();saveMix();if(MIX.met>0)setMetOn(true);syncMixer()});
  wirePopovers();
  // Stickings toolbar popover: toggle + presets (incl. reverse)
  document.getElementById('stickTog').addEventListener('change',function(){S.showStick=this.checked;syncAll()});
  document.querySelectorAll('#pop-stick .pop-act').forEach(b=>b.addEventListener('click',()=>applySticking(b.dataset.sk)));
  // Phone toolbar: ⋯ menu rows open the (hidden-button) Stickings / Permutations popovers
  document.querySelectorAll('#pop-tools [data-open]').forEach(b=>b.addEventListener('click',e=>{e.stopPropagation();document.querySelector(`[data-pop="${b.dataset.open}"]`).click()}));
  // ‹ Back: from Stickings / Permutations to the ⋯ menu
  document.querySelectorAll('.pop-back').forEach(b=>b.addEventListener('click',e=>{e.stopPropagation();document.querySelector(`[data-pop="${b.dataset.back}"]`).click()}));
  document.getElementById('tlToms').addEventListener('change',function(){S.showToms=this.checked;syncAll()});
  document.getElementById('tlClear').addEventListener('click',()=>{closePops(null);document.getElementById('clearBtn').click()});
  wireGrooveControls();
  // Permutations popover
  document.getElementById('permTog').addEventListener('change',function(){setPermutations(this.checked)});
  document.querySelectorAll('#segPermVoice .seg-b').forEach(b=>b.addEventListener('click',()=>{S.perm.voice=b.dataset.voice;syncAll()}));
  document.querySelectorAll('#segPermSnare .seg-b').forEach(b=>b.addEventListener('click',()=>{S.perm.snareStyle=b.dataset.style;syncAll()}));
  document.getElementById('permSimplify').addEventListener('change',function(){S.perm.simplify=this.checked;syncAll()});
  // Toms: direct show/hide toggle button
  document.getElementById('tomsBtn').addEventListener('click',()=>{S.showToms=!S.showToms;syncAll()});
  // Score details -> notation
  document.getElementById('titleIn').addEventListener('input',renderNotation);
  document.getElementById('authorIn').addEventListener('input',renderNotation);
  // Add-measure ghost button (right of the last measure)
  document.getElementById('addMeasBtn').addEventListener('click',addMeasure);
  // Grid panel tab: fold the grid away / bring it back
  document.getElementById('dockTab').addEventListener('click',()=>setGridHidden(!gridHidden));
  document.getElementById('clearBtn').addEventListener('click',()=>{pushUndo();S.pattern=makeEmpty();syncAll()});
  document.getElementById('shareBtn').addEventListener('click',copyLink);
  document.getElementById('printBtn').addEventListener('click',()=>window.print());
  document.getElementById('dlBtn').addEventListener('click',downloadSVG);
  document.getElementById('midiBtn').addEventListener('click',openMidiDialog);
  document.getElementById('audioBtn').addEventListener('click',openAudioExport);
  document.getElementById('videoBtn').addEventListener('click',openVideoDialog);
  document.getElementById('copyPngBtn').addEventListener('click',copyPNG);

  document.addEventListener('click',e=>{
    if(!e.target.closest('.ctx'))document.getElementById('ctx').style.display='none';
    if(!e.target.closest('.g-row-lbl'))closeRowMenu();
  });

  document.addEventListener('keydown',e=>{
    if(e.target.tagName==='INPUT'||e.target.tagName==='SELECT'||e.target.isContentEditable) return;
    if(typeof PMO!=='undefined'&&PMO.open) return; // practice mode has its own keys
    if(e.code==='Space'){e.preventDefault();togglePlay()}
    if(e.code==='Enter'&&!enterTaken(e)&&!document.querySelector('.ly-modal-ov:not([hidden]),.ln-page:not([hidden])')){e.preventDefault();goStart()}
    if((e.code==='KeyP'||e.code==='KeyF')&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&typeof openPracticeMode==='function'&&!document.querySelector('.ly-modal-ov:not([hidden])')){e.preventDefault();openPracticeMode()}
    if(e.code==='KeyZ'&&(e.metaKey||e.ctrlKey)){e.preventDefault();undo()}
    if(e.code==='KeyY'&&(e.metaKey||e.ctrlKey)){e.preventDefault();redo()}
  });
}

// Enter goes back to the start, unless you reached a button with Tab: then it presses that button. A button you clicked keeps
// the focus, and there Enter is still the start.
let tabbing=false;
window.addEventListener('keydown',e=>{if(e.key==='Tab') tabbing=true},true);
window.addEventListener('pointerdown',()=>{tabbing=false},true);
function enterTaken(e){return tabbing&&!!e.target.closest('button,a,[role],[tabindex]')}

function setBpm(v){
  S.bpm=Math.max(40,Math.min(240,v||80));
  const bv=document.getElementById('bpmV'); if(bv)bv.value=S.bpm;
  const bd=document.getElementById('bpmDisp'); if(bd)bd.textContent=S.bpm;
  if(audioReady)Tone.getTransport().bpm.value=S.bpm;
}

/* ═══ TOOLBAR POPOVER CONTROLS ═══ */
let metLastRate='4';
// the metronome's volume slider mirrors the mixer's Click channel
function syncMetVol(){
  const r=document.getElementById('metVol'),v=document.getElementById('metVolV');
  if(r){r.value=MIX.met;paintRange(r)}
  if(v) v.textContent=MIX.met;
}
function divFor(val,feel){ return feel==='triplet' ? ({8:12,16:24,32:48})[val] : val; }
function valFeelFor(div){ return ({8:[8,'straight'],16:[16,'straight'],32:[32,'straight'],12:[8,'triplet'],24:[16,'triplet'],48:[32,'triplet']})[div] || [16,'straight']; }
function applyDivision(div){ if(!div||div===S.div) return; changeGrid(()=>{S.div=div}); }
function subdivLabel(){ const vf=valFeelFor(S.div); return '1/'+vf[0]+(vf[1]==='triplet'?'T':''); }
function isTriplet(){ return valFeelFor(S.div)[1]==='triplet'; }  // swing is a straight-feel shift; disabled for triplets (matches engine)
function applySwing(){ if(audioReady){ Tone.getTransport().swing=isTriplet()?0:(S.swing/100); Tone.getTransport().swingSubdivision='8n'; } }

function syncControls(){
  const set=(id,fn)=>{const el=document.getElementById(id);if(el)fn(el);};
  set('bpmDisp',el=>el.textContent=S.bpm);
  set('bpmV',el=>el.value=S.bpm);
  set('tsDisp',el=>el.textContent=S.tsNum+'/'+S.tsDen);
  set('tsNumSel',el=>el.value=S.tsNum);
  set('tsDenSel',el=>el.value=S.tsDen);
  set('subdivDisp',el=>el.textContent=subdivLabel());
  const vf=valFeelFor(S.div);
  document.querySelectorAll('#segNote .seg-b').forEach(b=>{b.classList.toggle('on',+b.dataset.val===vf[0]);
    const fits=divFits(divFor(+b.dataset.val,vf[1]));b.disabled=!fits;b.title=fits?'':(vf[1]==='triplet'?'Triplets of this value':'This value')+" doesn't fit a 1/"+S.tsDen+' beat';});
  document.querySelectorAll('#segFeel .seg-b').forEach(b=>b.classList.toggle('on',b.dataset.feel===vf[1]));
  const on=S.met!=='off';
  set('metTog',el=>el.checked=on);
  set('metBtn',el=>el.classList.toggle('lit',on));
  document.querySelectorAll('#segMetRate .seg-b').forEach(b=>b.classList.toggle('on',on&&b.dataset.rate===S.met));
  document.querySelectorAll('#segMetSound .seg-b').forEach(b=>b.classList.toggle('on',b.dataset.snd===MET.sound));
  set('metAcc',el=>el.checked=MET.accent);
  syncMetVol();
  syncMixer(); // the mixer's Click strip is the metronome's on/off
  const trip=isTriplet();
  set('swingV',el=>el.textContent=trip?'N/A':S.swing+'%');
  set('swingR',el=>{el.value=S.swing;el.disabled=trip;});
  set('swingRow',el=>el.classList.toggle('off',trip));
  set('stickTog',el=>el.checked=S.showStick);
  document.body.classList.toggle('stick-on',S.showStick);
  set('stickBtn',el=>el.classList.toggle('lit',S.showStick));
  set('tomsBtn',el=>el.classList.toggle('lit',S.showToms));
  // permutations
  const perm=permActive(),ok44=is44();
  document.body.classList.toggle('perm-on',perm);
  set('permBtn',el=>el.classList.toggle('lit',perm));
  set('permTog',el=>{el.checked=perm;el.disabled=!ok44;});
  set('permNote',el=>el.textContent=ok44
    ?'Turns measure 1 into a practice sheet: the hi-hat stays, and the kick or snare moves through every variation.'
    :'Permutations work in 4/4 only. Switch the time signature to 4/4 to use them.');
  set('permBody',el=>el.classList.toggle('off',!perm));
  document.querySelectorAll('#segPermVoice .seg-b').forEach(b=>b.classList.toggle('on',b.dataset.voice===S.perm.voice));
  document.querySelectorAll('#segPermSnare .seg-b').forEach(b=>b.classList.toggle('on',b.dataset.style===S.perm.snareStyle));
  set('permSimplify',el=>el.checked=S.perm.simplify);
  // phone toolbar
  set('grooveDisp',el=>el.innerHTML=S.tsNum+'/'+S.tsDen+' · '+subdivLabel()+(on?' '+ico('metronome').replace('<i ','<i style="font-size:13px;vertical-align:-2px" '):''));
  set('tlToms',el=>el.checked=S.showToms);
  set('tlStickOn',el=>el.style.display=S.showStick?'':'none');
  set('tlPermOn',el=>el.style.display=perm?'':'none');
  set('toolsBtn',el=>el.classList.toggle('lit',S.showStick||perm));
  document.querySelectorAll('.rng').forEach(paintRange);
  set('permSimplifyRow',el=>el.style.display=S.perm.voice==='kick'&&!permTriplets()?'':'none');
  set('permSnareRow',el=>el.style.display=S.perm.voice==='snare'?'':'none');
  buildPermGroups();
  applySwing();
  syncPractice(); // Practice: count-in, loop, speed trainer (app/practice.js)
}

// Turning permutations on works from measure 1 only (like the legacy app):
// extra measures are dropped — undo brings them back.
function setPermutations(on){
  if(on&&!is44()) return;
  if(on&&S.measures>1){
    pushUndo();
    INSTS.forEach(inst=>{S.pattern[inst.id]=S.pattern[inst.id].slice(0,spm())});
    S.measures=1;
  }
  S.perm.on=on;syncAll();
}
// Section rows: a chip per group, plus chips for where in the beat it starts
function buildPermGroups(){
  const box=document.getElementById('permGroups');box.innerHTML='';
  const trip=permTriplets();
  PERM_GROUPS.forEach(g=>{
    if(trip&&g.tsubs===null) return; // down/upbeats & quads don't exist in triplets
    const subs=trip?g.tsubs:g.subs,on=S.perm.groups[g.id];
    const row=document.createElement('div');row.className='perm-grp';
    const chip=document.createElement('button');chip.type='button';chip.className='perm-chip'+(on?' on':'');chip.textContent=g.nm;
    chip.addEventListener('click',()=>{S.perm.groups[g.id]=!S.perm.groups[g.id];syncAll()});
    row.appendChild(chip);
    if(subs.length){
      const sw=document.createElement('div');sw.className='perm-subs'+(on?'':' off');
      subs.forEach((lb,i)=>{
        const b=document.createElement('button');b.type='button';b.className='perm-chip'+(S.perm.subs[g.id][i]?' on':'');b.textContent=lb;
        b.title=g.nm+' starting on the "'+lb+'"';
        b.addEventListener('click',()=>{S.perm.subs[g.id][i]=S.perm.subs[g.id][i]?0:1;syncAll()});
        sw.appendChild(b);
      });
      row.appendChild(sw);
    }
    box.appendChild(row);
  });
}

// The "4/4 · 1/16" popover reuses the real Time signature, Subdivision and
// Metronome controls: their contents move into it (listeners/IDs travel along).
function wireGrooveControls(){
  ['ts','subdiv','met'].forEach(id=>{
    const pop=document.getElementById('pop-'+id),dest=document.querySelector(`#pop-groove [data-from="${id}"]`);
    while(pop.firstChild) dest.appendChild(pop.firstChild);
  });
}

// The "Hide grid" tab. It only folds the panel away: the grid stays laid out (just clipped to 0 height), so gridGeom() still
// measures it and the notation doesn't re-render or move.
let gridHidden=false;
function setGridHidden(h){
  gridHidden=h;
  document.body.classList.toggle('grid-hidden',h);
  const lbl=document.getElementById('dockTabLbl'),tab=document.getElementById('dockTab');
  if(lbl) lbl.textContent=h?'Show grid':'Hide grid';
  if(tab){tab.title=h?'Show the grid to edit':'Hide the grid to see the whole sheet';tab.setAttribute('aria-expanded',String(!h));}
  if(!h) alignAddMeasure(); // it may have been rebuilt while hidden, when there was nothing to measure
}

// Keep a popover or menu inside the screen, 8px from every edge. CSS places a
// popover next to its button, which can push it past a phone's edge (the ⋯ menu
// in the sidebar drawer did: Light and Dark were off screen). Uses the CSS
// translate property, so it adds to whatever transform the popover already has.
function keepInView(el){
  if(!el) return;
  el.style.translate='';
  const r=el.getBoundingClientRect();
  if(!r.width) return;
  const m=8,W=document.documentElement.clientWidth,H=window.innerHeight;
  let dx=0,dy=0;
  if(r.right>W-m) dx=W-m-r.right;
  if(r.left+dx<m) dx=m-r.left;
  if(r.bottom>H-m) dy=H-m-r.bottom;
  if(r.top+dy<m) dy=m-r.top;
  if(dx||dy) el.style.translate=Math.round(dx)+'px '+Math.round(dy)+'px';
}

function closePops(except){
  document.querySelectorAll('.pop').forEach(p=>{const id=p.id.replace('pop-','');if(id!==except)p.classList.remove('open');});
  document.querySelectorAll('[data-pop]').forEach(b=>{if(b.dataset.pop!==except)b.classList.remove('on');});
}
function wirePopovers(){
  document.querySelectorAll('[data-pop]').forEach(btn=>{
    btn.addEventListener('click',e=>{
      e.stopPropagation();
      const id=btn.dataset.pop,pop=document.getElementById('pop-'+id);
      const willOpen=!pop.classList.contains('open');
      closePops(willOpen?id:null);
      pop.classList.toggle('open',willOpen);
      btn.classList.toggle('on',willOpen);
      if(willOpen) keepInView(pop);
    });
  });
  document.querySelectorAll('.pop').forEach(p=>p.addEventListener('click',e=>e.stopPropagation()));
  document.addEventListener('click',()=>closePops(null));
}

// Appearance: System / Light / Dark (the ⋯ menu). Dark covers the UI chrome
// only; the sheet stays white. The saved choice is 'ritmo.theme'; the inline
// script in index.html applies it before first paint.
const THEME_MQ=matchMedia('(prefers-color-scheme: dark)');
function themeChoice(){let t=null;try{t=localStorage.getItem('ritmo.theme')}catch(e){}return t==='light'||t==='dark'?t:'system';}
function applyTheme(){
  const c=themeChoice();
  document.documentElement.dataset.theme=c==='system'?(THEME_MQ.matches?'dark':'light'):c;syncAATheme();
  document.querySelectorAll('#segTheme .seg-b').forEach(b=>b.classList.toggle('on',b.dataset.theme===c));
}
// Theme (palette) and accent, on top of System / Light / Dark: see "Themes" at
// the end of styles.css. Saved as 'ritmo.palette' / 'ritmo.accent'; the default
// (Neutral, Mono) is no attribute at all, so it's exactly the look from before.
const PALETTES=[['neutral','Neutral'],['warm','Warm'],['slate','Slate'],['contrast','Contrast']];
const ACCENTS=[['mono','Mono'],['blue','Blue'],['green','Green'],['orange','Orange'],['violet','Violet'],['pink','Pink']];
function themePref(key,def){let v=null;try{v=localStorage.getItem('ritmo.'+key)}catch(e){}return v||def}
function setThemePref(key,v,def){
  try{v===def?localStorage.removeItem('ritmo.'+key):localStorage.setItem('ritmo.'+key,v)}catch(e){}
  const d=document.documentElement.dataset;if(v===def) delete d[key];else d[key]=v;syncAATheme();
  document.querySelectorAll('[data-pref="'+key+'"]').forEach(b=>{const on=b.dataset.v===v;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))});
}
function wireTheme(){
  document.querySelectorAll('#segTheme .seg-b').forEach(b=>b.addEventListener('click',()=>{
    try{b.dataset.theme==='system'?localStorage.removeItem('ritmo.theme'):localStorage.setItem('ritmo.theme',b.dataset.theme)}catch(e){}
    applyTheme();
  }));
  THEME_MQ.addEventListener('change',applyTheme); // follow the system while on System
  applyTheme();
}

/* ═══ TOOLTIPS ═══ One look for every hint: the name, an optional line on what it
   does, and its key. tip(el,label,hint,key) sets them (el._tip=()=>[label,hint,key]
   for ones that change, like Play / Pause); any other title= is shown the same way,
   without the browser's slow native box. Mouse and pen only: never on touch. */
const IS_MAC=/Mac|iPhone|iPad/.test(navigator.platform||navigator.userAgent||'');
function keyLbl(k){return IS_MAC?k:k.replace('⌘','Ctrl+').replace('⇧','Shift+')}
function tip(el,label,hint,key){
  if(!el) return el;
  el.dataset.tip=label;
  if(hint) el.dataset.tipHint=hint; else delete el.dataset.tipHint;
  if(key) el.dataset.kbd=key; else delete el.dataset.kbd;
  el.removeAttribute('title');
  if(!el.getAttribute('aria-label')&&!el.textContent.trim()) el.setAttribute('aria-label',label);
  return el;
}
let tipBox=null,tipT=null,tipOn=null,tipShut=0;
function hideTip(){clearTimeout(tipT);if(tipOn){tipShut=Date.now();tipOn=null}if(tipBox) tipBox.classList.remove('show')}
function showTip(el){
  if(el.title){el.dataset.tip=el.title;delete el.dataset.tipHint;el.removeAttribute('title')} // code that sets title= later still wins
  const [l,h,k]=el._tip?el._tip():[el.dataset.tip,el.dataset.tipHint,el.dataset.kbd];
  if(!l||!el.isConnected) return;
  const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'})[c]);
  tipBox.innerHTML=`<span class="tip-l">${esc(l)}${k?`<kbd>${esc(keyLbl(k))}</kbd>`:''}</span>${h?`<span class="tip-h">${esc(h)}</span>`:''}`;
  const r=el.getBoundingClientRect();tipBox.style.left='0';tipBox.style.top='0';tipBox.classList.add('show');
  const tw=tipBox.offsetWidth,th=tipBox.offsetHeight,g=8;
  let y=r.bottom+g; if(y+th>innerHeight-g) y=r.top-g-th;
  const x=Math.max(g,Math.min(innerWidth-tw-g,r.left+r.width/2-tw/2));
  tipBox.style.left=x+'px';tipBox.style.top=y+'px';tipOn=el;
}
function wireTips(){
  tipBox=document.createElement('div');tipBox.className='tip';tipBox.setAttribute('role','tooltip');document.body.appendChild(tipBox);
  document.addEventListener('pointerover',e=>{
    if(e.pointerType==='touch') return;
    const el=e.target.closest&&e.target.closest('[data-tip],[title]');
    if(el===tipOn) return;
    hideTip();
    if(!el||el.classList.contains('on')&&el.dataset.pop) return; // its menu is open: the menu says it all
    // moving along a bar: the next tip shows at once
    const wait=Date.now()-tipShut<500?0:450;
    tipT=setTimeout(()=>showTip(el),wait);
  });
  document.addEventListener('pointerout',e=>{const el=e.target.closest&&e.target.closest('[data-tip],[title]');if(el&&!el.contains(e.relatedTarget)) hideTip()});
  ['pointerdown','keydown','wheel'].forEach(t=>document.addEventListener(t,()=>{clearTimeout(tipT);if(tipOn){tipOn=null;tipShut=0}tipBox.classList.remove('show')},true));
  document.addEventListener('scroll',hideTip,true);
  // keyboard: show on focus-visible, so tabbing through a bar explains it too
  document.addEventListener('focusin',e=>{const el=e.target.closest&&e.target.closest('[data-tip],[title]');if(el&&el.matches(':focus-visible')){hideTip();tipT=setTimeout(()=>showTip(el),300)}});
  document.addEventListener('focusout',hideTip);
}
