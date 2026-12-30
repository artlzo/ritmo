// Ritmo — the app's layout (2026-12-20, after Arturo: "all of the pieces are there, just not properly
// organized"). One groove, no sections, no sidebar. Everything moves the existing controls from
// index.html (their ids and listeners travel with them), so nothing is wired twice.
//
//   top bar   Ritmo  |  Library · Share · Settings
//   bottom    Play · − 80 BPM + · Tap  …  Metronome · Mixer · Practice mode (phones: ⋯ instead of Tap and Practice mode)
//             Library is a popover of saved and example grooves; Share holds Copy image,
//             Print, SVG, MIDI and video; Settings (the gear) is a small modal.
//   phones    top: Ritmo · Share · Settings (Library and Practice mode move into the bottom bar's ⋯)
//   the grid  its own toolbar on top: fold | undo · redo | 4/4 · 1/16 | Stickings · Toms … Clear
//             (4/4 opens beats and note value; 1/16 opens grid, feel and swing)
//
// The groove on the grid is saved as you edit ('ritmo.groove'), so a reload keeps it.

const LAYOUT='e'; // mixer.js checks it

const lq=s=>document.querySelector(s);
function mk(tag,cls,html){const e=document.createElement(tag);if(cls)e.className=cls;if(html!=null)e.innerHTML=html;return e;}
// Icons: Lucide, drawn by aa-controls' icons.js (also ones added later). Ritmo's names are Lucide names,
// except these few Ritmo-only ones; a -fill name is drawn filled (play, pause only).
const ICO_AS={'play-fill':'play','pause-fill':'pause','circle-fill':'circle',groove:'music',practice:'monitor-play',toms:'drum'};
const ico=(n,cls)=>`<i data-icon="${ICO_AS[n]||n}"${/-fill$/.test(n)?' data-icon-fill':''}${cls?` class="${cls}"`:''} aria-hidden="true"></i>`;
const CARET=ico('chevron-down','ly-car');
const ctrlOf=sel=>lq(sel).closest('.tb-ctrl');

function wireLayouts(){
  document.body.classList.add('lay','lay-e','groove-card');
  restoreGroove();
  buildTopbar();
  gridExtras();
  buildRecord();
  buildSettings();
  const _sync=syncControls; syncControls=function(){_sync();syncLayout()};
  syncLayout();
  syncPractice();
  studioTips();
  if(typeof alignNotation==='function') requestAnimationFrame(alignNotation);
}

/* ─── the groove, kept between visits ─── */
const GROOVE_KEY='ritmo.groove';
const grooveOnly=()=>{const g=grooveNow();delete g.nm;delete g.au;return g};
function restoreGroove(){
  let g=null;try{g=JSON.parse(localStorage.getItem(GROOVE_KEY)||'null')}catch(e){}
  // first visit since sections were removed: keep the section that was open
  if(!g) try{const s=JSON.parse(localStorage.getItem('ritmo.song')||'null');
    if(s&&s.sections&&s.sections.length) g=s.sections[Math.min(s.active||0,s.sections.length-1)].g}catch(e){}
  if(g&&g.ts&&g.p){try{applyGroove(g)}catch(e){}}
  // every edit redraws the notation: save then (tempo and swing don't redraw, so they save too)
  const _rn=renderNotation;renderNotation=function(){_rn();saveGrooveSoon()};
  const _sb=setBpm;setBpm=function(v){_sb(v);saveGrooveSoon()};
  lq('#swingR').addEventListener('input',saveGrooveSoon);
  ['#titleIn','#authorIn'].forEach(q=>lq(q).addEventListener('input',saveGrooveSoon));
  wireSheet();
}
function saveGrooveSoon(){if(TX.open) return txGridChanged();clearTimeout(LY.saveT2);LY.saveT2=setTimeout(()=>{try{localStorage.setItem(GROOVE_KEY,JSON.stringify(grooveNow()));saveSheet()}catch(e){}},150)}

/* ─── the sheet IS the grid (Arturo, 2026-12-21: "the grid represents what is on the sheet") ───
   The paper shows exactly the grid's measures; "+ Add measure" under the music (on hover) is the grid's +.
   On top of that a piece can hold several grooves, seen ONE AT A TIME (Arturo picked "Both"): the picker in
   the paper's top-left corner ("Groove 2 ▾") switches, adds, duplicates and deletes them. Tempo, title and
   author are the piece's. Play, practice mode and Copy image use the groove on the grid. */
const SHEET_KEY='ritmo.sheet';
let SHEET={parts:[],cur:0};
function partNow(){const g=grooveNow();delete g.nm;delete g.au;delete g.bpm;return g}
function sheetParts(){if(SHEET.parts.length) SHEET.parts[SHEET.cur]=partNow();return SHEET.parts}
function wireSheet(){
  try{const sv=JSON.parse(localStorage.getItem(SHEET_KEY)||'null');
    if(sv&&Array.isArray(sv.parts)&&sv.parts.length&&sv.parts.every(g=>g&&g.ts&&g.p)){SHEET.parts=sv.parts;SHEET.cur=Math.min(Math.max(0,sv.cur|0),sv.parts.length-1)}}catch(e){}
  if(!SHEET.parts.length) SHEET.parts=[partNow()];
  SHEET.parts[SHEET.cur]=partNow(); // ritmo.groove holds the newest copy of the groove on the grid
  const sheet=lq('#sheet');
  const add=mk('button','sp-add',ico('plus')+'Add measure');add.type='button';
  add.addEventListener('click',()=>addMeasure());sheet.appendChild(add);
  const pick=mk('button','sp-pick');pick.type='button';pick.setAttribute('aria-label','Grooves');LY.grvPick=pick;
  pick.addEventListener('click',e=>{e.stopPropagation();grooveMenu(pick)});sheet.appendChild(pick);
  refPick();
}
// Settings › Grooves (Arturo, 2026-12-21: "I want that to be a setting"): One = the grid is the whole piece (default);
// Several = the picker on the paper, one groove at a time
const GRV_MODE_KEY='ritmo.grooves';
function grooveMode(){try{return localStorage.getItem(GRV_MODE_KEY)==='several'?'several':'one'}catch(e){return 'one'}}
function setGrooveMode(v){try{v==='several'?localStorage.setItem(GRV_MODE_KEY,'several'):localStorage.removeItem(GRV_MODE_KEY)}catch(e){}refPick()}
function refPick(){
  const p=LY.grvPick;if(!p) return;
  p.hidden=grooveMode()!=='several';
  p.innerHTML=`<span>Groove ${SHEET.cur+1}</span>`+(SHEET.parts.length>1?`<small>of ${SHEET.parts.length}</small>`:'')+ico('chevrons-up-down');
  lq('#sheet').classList.toggle('many',SHEET.parts.length>1);
}
function saveSheet(){try{sheetParts();localStorage.setItem(SHEET_KEY,JSON.stringify(SHEET))}catch(e){}}
function pickPart(i,synced){
  if(!synced) sheetParts();SHEET.cur=i;const g=SHEET.parts[i];
  const [n,d]=g.ts.split('-').map(Number);S.tsNum=n;S.tsDen=d;S.div=g.div;S.measures=g.measures||1;S.swing=g.swing||0;
  INSTS.forEach(x=>{S.pattern[x.id]=(g.p[x.id]||[]).slice()});resizePattern();
  S.showStick=!!g.stick;S.showToms=!!g.toms;
  undoStack=[];redoStack=[]; // undo is per groove
  syncAll();refPick();saveGrooveSoon();
}
function grooveMenu(btn){
  const P=sheetParts(),n=P.length,i=SHEET.cur;
  const items=P.map((g,k)=>[`<span class="gm-ck">${k===i?ico('check'):''}</span>Groove ${k+1}<small>${g.measures||1} bar${(g.measures||1)>1?'s':''} · ${g.ts.replace('-','/')}</small>`,()=>{if(k!==i) pickPart(k)}]);
  items.push('-',[ico('plus')+'New groove',()=>{const g=partNow();INSTS.forEach(x=>{g.p[x.id]=g.p[x.id].slice(0,spm()).map(()=>0)});g.measures=1;P.push(g);pickPart(P.length-1,true)}],
    [ico('copy')+'Duplicate',()=>{P.splice(i+1,0,JSON.parse(JSON.stringify(P[i])));pickPart(i+1,true)}]);
  if(n>1) items.push([ico('trash-2')+'Delete this groove',()=>{P.splice(i,1);pickPart(Math.min(i,P.length-1),true)},'rm-danger']);
  cardMenu(btn,items);
  if(openRowMenu) openRowMenu.classList.add('gm');
}

/* ─── shared pieces ─── */
// Popover trigger for buttons made here (wirePopovers() ran before they existed)
function wirePop(btn){
  btn.addEventListener('click',e=>{
    e.stopPropagation();
    const id=btn.dataset.pop,pop=document.getElementById('pop-'+id),open=!pop.classList.contains('open');
    closePops(open?id:null);pop.classList.toggle('open',open);btn.classList.toggle('on',open);
    if(open) keepInView(pop);
  });
}
// Turn an existing button into a tray button: icon · label · (dot when something in it is on) · ▾
function trayBtn(btn,icon,label,opts={}){
  btn.className='ly-ib ly-dd';
  btn.innerHTML=(icon?ico(icon):'')+(label!=null?`<span class="ly-lbl">${label}</span>`:'')+(opts.dot?'<span class="ly-dot"></span>':'')+(opts.caret===false?'':CARET);
  return btn;
}

/* ─── the top bar ─── */
let LY={};
function buildTopbar(){
  const main=lq('.main');
  const bar=mk('div','ly-playbar');main.insertBefore(bar,main.firstChild);
  // left: Ritmo · the title and author (a click opens the details modal)
  // left: just Ritmo. The score's title and author are tucked into Settings (Arturo, 2026-12-20)
  const left=mk('div','ly-pb-left');left.append(mk('span','logo','Ritmo'));

  // middle: Play, then one tray: − 80 BPM + · 4/4 · 1/16 · Metronome · Mixer
  LY.transport=mk('div','ly-transport');const tray=mk('div','ly-cap ly-tempo');
  const bpm=mk('div','ly-bpm'),row=lq('#pop-bpm .pop-row');
  ['#bpmDn','#bpmV','#bpmUp'].forEach(id=>bpm.appendChild(row.querySelector(id)));
  bpm.insertBefore(mk('span','ly-bpm-u','BPM'),bpm.querySelector('#bpmUp'));
  bpm.querySelector('#bpmDn').innerHTML=ico('minus');bpm.querySelector('#bpmUp').innerHTML=ico('plus');
  row.remove();
  // Swing joins the groove settings (the tempo popover is gone)
  LY.swing=mk('div','ly-field');LY.swingR=lq('#swingR');LY.swing.append(lq('#swingRow'),LY.swingR);
  // Groove: the "4/4 · 1/16" button opens beats, note value, grid, feel and swing
  const grC=ctrlOf('[data-pop="groove"]'),grB=grC.querySelector('[data-pop]'),disp=lq('#grooveDisp');
  grB.className='gt-b gt-txt ly-groove';grB.removeAttribute('title');grB.textContent='';grB.append(disp);
  disp.className='';
  const pg=lq('#pop-groove');pg.classList.add('pop-play','pop-gp');
  // Metronome: one button; its popover has on/off, rate, sound, beat-1 accent and volume
  const metPop=lq('#pop-met'),metSec=pg.querySelector('[data-from="met"]');
  while(metSec.firstChild) metPop.appendChild(metSec.firstChild);
  metSec.remove();
  const [gpTime,gpFeel]=groovePanel();
  pg.innerHTML='';pg.append(mk('span','pop-cap','Time signature'),gpTime);
  // the grid: 1/16 opens grid, feel and swing
  LY.grooveCtl=grC;
  LY.feelCtl=mk('div','tb-ctrl');
  LY.feelBtn=mk('button','gt-b gt-txt ly-feel');LY.feelBtn.type='button';LY.feelBtn.dataset.pop='feel';
  const pf=mk('div','pop pop-play pop-gp');pf.id='pop-feel';pf.append(mk('span','pop-cap','Grid and feel'),gpFeel);
  pf.addEventListener('click',e=>e.stopPropagation());
  wirePop(LY.feelBtn);LY.feelCtl.append(LY.feelBtn,pf);
  LY.met=mk('div','tb-ctrl ly-split');
  LY.metTog=mk('button','ly-ib ly-icon',ico('metronome'));LY.metTog.type='button';LY.metTog.dataset.pop='met';
  wirePop(LY.metTog);
  metPop.classList.add('pop-play','pop-metro');
  metPop.querySelector('.pop-cap').textContent='Metronome';
  const rate=metPop.querySelector('#segMetRate');rate.style.marginBottom='0';
  rate.parentNode.insertBefore(lyBlock('Rate',rate),metPop.querySelector('#metMore'));
  LY.met.append(LY.metTog,metPop);
  // Mixer
  const mxC=lq('#mixCtrl');mxC.classList.remove('m-hide');
  trayBtn(lq('#mixBtn'),'sliders-horizontal','Mixer',{caret:false});
  [ctrlOf('[data-pop="bpm"]'),ctrlOf('#metBtn'),ctrlOf('#detailsBtn')].forEach(c=>c.classList.add('ly-gone'));
  // Tap: tap the beat to set the tempo (the last few taps, averaged)
  LY.tap=mk('button','ly-ib ly-tap','Tap');LY.tap.type='button';
  let taps=[];
  LY.tap.addEventListener('click',()=>{const t=performance.now();taps=taps.filter(x=>t-x<2500);taps.push(t);
    if(taps.length>1){const d=(taps[taps.length-1]-taps[0])/(taps.length-1);setBpm(Math.max(40,Math.min(240,Math.round(60000/d))));syncControls()}
    if(taps.length>6) taps.shift()});
  tray.append(bpm,LY.tap,mk('span','ly-cap-sep'),LY.met,mxC);
  LY.transport.append(lq('#playBtn'),tray);

  // right: Share · the menu (Practice mode, Transcribe a song, Library, Settings; Arturo 2026-12-30: too many icons)
  const out=mk('div','ly-out');
  // Library: saved and example grooves, in a popover the menu opens (its own button never shows)
  const libC=mk('div','tb-ctrl ly-libc');
  LY.libBtn=mk('button','ly-ib ly-ghost ly-icon',ico('library'));LY.libBtn.type='button';LY.libBtn.id='libBtn';LY.libBtn.dataset.pop='lib';
  LY.libBtn.setAttribute('aria-label','Library');
  const libPop=mk('div','pop pop-tr pop-lib');libPop.id='pop-lib';
  libPop.addEventListener('click',e=>e.stopPropagation());
  LY.saveInList=true;
  const lib=libraryPanel();libPop.appendChild(lib);
  wirePop(LY.libBtn);libC.append(LY.libBtn,libPop);
  // Share & export: Copy image first (it's what Ritmo is for), then print, SVG, MIDI, video
  const ex=lq('#exportBtn');trayBtn(ex,'share',null,{caret:false});ex.classList.add('ly-icon','ly-ghost');ex.setAttribute('aria-label','Share and export');
  const acts=lq('#pop-export .pop-acts'),cp=lq('#copyPngBtn');
  cp.className='pop-act';acts.insertBefore(cp,acts.firstChild);
  lq('#shareBtn').classList.add('ly-gone'); // no Copy link
  [[cp,'copy','Copy image'],[lq('#printBtn'),'printer','Print'],[lq('#dlBtn'),'download','Download SVG'],[lq('#midiBtn'),'file-music','Export MIDI…'],[lq('#audioBtn'),'file-audio','Export audio…'],[lq('#videoBtn'),'video','Record video…']]
    .forEach(([b,ic,lb])=>{b.innerHTML=ico(ic)+`<span>${lb}</span>`;b.classList.add('pop-ico')});
  cp.addEventListener('click',()=>closePops(null));
  acts.insertBefore(mk('div','pop-div'),cp.nextSibling);
  // Settings: the gear, last and quiet
  LY.gear=mk('button','ly-ib ly-ghost ly-icon',ico('settings'));LY.gear.type='button';LY.gear.id='settingsBtn';
  LY.gear.setAttribute('aria-label','Settings');LY.gear.setAttribute('aria-haspopup','dialog');
  LY.gear.addEventListener('click',e=>{e.stopPropagation();openSettings()});
  out.append(libC,ctrlOf('#exportBtn'),deskMenu(),LY.gear); // the gear: phones, and while transcribing
  // the transport sits in a bar at the bottom, under the grid, on every screen (Arturo: mobile is great, make desktop match)
  // phones: the transport is a bar at the bottom (thumb reach; Arturo: "mobile is great").
  // desktop: it sits in the top bar, centered between Ritmo and the icons (Arturo picked option C, 2026-12-20)
  const bottom=mk('div','ly-playbar ly-bottom');main.appendChild(bottom);
  bar.append(left,out);
  const phoneQ=matchMedia('(max-width:640px)');
  const placeTransport=()=>{closePops(null);if(phoneQ.matches)bottom.appendChild(LY.transport);else bar.insertBefore(LY.transport,out)};
  placeTransport();phoneQ.addEventListener('change',placeTransport);
  ctrlOf('#toolsBtn').classList.add('ly-gone');
  // the old ⋯ menu's library: the Library popover replaces it
  const l2=lq('#sec-library'),cap=l2.previousElementSibling,div=cap&&cap.previousElementSibling;
  [l2,cap,div].forEach(n=>n&&n.classList.add('ly-gone'));
  // the editor's Play just loops what's on the grid; practice lives in practice mode
  Object.assign(PR,{countIn:0,loop:true,from:0,to:-1,times:0,trainer:false});
  if(S.perm.on){S.perm.on=false;syncAll()}
  phoneMore();
}
function syncLayout(){
  if(!LY.metTog) return; // the mixer syncs while it is built, before the top bar exists
  LY.metTog.classList.toggle('lit',S.met!=='off');
  if(LY.refHist) LY.refHist();
  const g=lq('#grooveDisp');if(g) g.textContent=S.tsNum+'/'+S.tsDen;
  if(LY.feelBtn) LY.feelBtn.innerHTML=subdivLabel()+(S.swing>0&&!/T/i.test(subdivLabel())?'<span class="ly-sw">&nbsp;swing</span>':''); // phones: no room for the word
  const mx=lq('#mixBtn');if(mx) mx.classList.toggle('lit',MIX_CH.some(c=>MUTE[c.id]||MIX[c.id]!==80));
  const sr=lq('#swingR');if(sr) paintRange(sr);
  if(LY.gpSync) LY.gpSync();
}
function lyBlock(title,...nodes){
  const b=mk('div','ly-blk');
  if(title) b.appendChild(mk('span','ly-blk-h',title));
  nodes.forEach(n=>b.appendChild(n));return b;
}
// The groove settings as compact rows, label left, control right (after Arturo's
// Ritmo Transport prototype): Beats − 4 + · Note value 4 8 16 · Grid · Feel · Swing.
// The time signature's selects stay (hidden) as the source of truth: the stepper and
// the Note value buttons set them and fire 'change', so controls.js does the rest.
function groovePanel(){
  const ts=lq('#pop-groove [data-from="ts"]'),sd=lq('#pop-groove [data-from="subdiv"]');
  const num=ts.querySelector('#tsNumSel'),den=ts.querySelector('#tsDenSel');
  const box=mk('div','gp'),box2=mk('div','gp'); // time signature · grid, feel and swing
  let into=box;
  const row=(label,...nodes)=>{const r=mk('div','gp-row');r.appendChild(mk('span','gp-l',label));const c=mk('div','gp-c');nodes.forEach(n=>c.appendChild(n));r.appendChild(c);into.appendChild(r);return r};
  const pick=(sel,v)=>{if(sel.value==v) return;sel.value=v;sel.dispatchEvent(new Event('change'))};
  // Beats: − 4 +
  const stp=mk('div','gp-stp'),dn=mk('button','',ico('minus')),up=mk('button','',ico('plus')),val=mk('span','gp-stp-v');
  dn.type=up.type='button';dn.setAttribute('aria-label','Fewer beats');up.setAttribute('aria-label','More beats');
  const opts=[...num.options].map(o=>+o.value);
  const step=d=>{const i=opts.indexOf(+num.value)+d;if(i>=0&&i<opts.length) pick(num,opts[i])};
  dn.addEventListener('click',()=>step(-1));up.addEventListener('click',()=>step(1));
  stp.append(dn,val,up);
  // Note value: 4 8 16
  const nv=mk('div','seg gp-seg');
  [...den.options].forEach(o=>{const b=mk('button','seg-b',o.value);b.type='button';b.dataset.den=o.value;b.addEventListener('click',()=>pick(den,o.value));nv.appendChild(b)});
  row('Beats',stp);row('Note value',nv);
  const segNote=sd.querySelector('#segNote'),segFeel=sd.querySelector('#segFeel');
  [segNote,segFeel].forEach(g=>g.classList.add('gp-seg'));
  into=box2;row('Grid',segNote);row('Feel',segFeel);
  // Swing: slider, then its value
  const sv=LY.swing.querySelector('#swingV'),sr=LY.swing.querySelector('#swingR'),swRow=LY.swing.querySelector('#swingRow');
  const swing=row('Swing',sr,sv);swing.id='gpSwing';
  swRow.style.display='none';box2.appendChild(swRow); // kept: syncControls() greys it out with triplets
  ts.hidden=true;sd.hidden=true;box.append(ts,sd);
  LY.gpSync=()=>{
    val.textContent=num.value;dn.disabled=num.value==opts[0];up.disabled=num.value==opts[opts.length-1];
    nv.querySelectorAll('.seg-b').forEach(b=>b.classList.toggle('on',b.dataset.den===den.value));
    swing.classList.toggle('off',swRow.classList.contains('off'));
  };
  LY.gpSync();
  return [box,box2];
}

/* ─── the grid toolbar ─── one bar on top of the grid, in groups:
   fold | undo · redo   ·   Stickings · Toms   ·   Clear
   The fold is the old Hide grid tab (#dockTab, setGridHidden). */
function gridExtras(){
  // The Stickings and Toms rows' label menus get "Remove row"
  const _rm=showRowMenu;
  showRowMenu=function(e,inst,lbl){
    _rm(e,inst,lbl);
    const k=inst==='sticking'?'showStick':(inst==='tom1'||inst==='tom2')?'showToms':null;
    if(!k||!openRowMenu) return;
    openRowMenu.appendChild(mk('div','rm-div'));
    const b=mk('button','ctx-i rm-mut',k==='showToms'?'Remove toms':'Remove row');b.type='button';
    b.addEventListener('click',()=>{S[k]=false;syncAll();closeRowMenu()});
    openRowMenu.appendChild(b);
    keepInView(openRowMenu);
  };
  const gt=mk('div','gt');gt.id='gridTools';gt.setAttribute('role','toolbar');gt.setAttribute('aria-label','Grid');
  const dock=lq('#dock');dock.insertBefore(gt,dock.firstChild);
  const btn=(icon,title,fn,label,cls)=>{
    const b=mk('button','gt-b'+(cls?' '+cls:''),ico(icon)+(label?`<span class="gt-lbl">${label}</span>`:''));
    b.type='button';b.title=title;b.setAttribute('aria-label',label||title);b.addEventListener('click',fn);return b};
  // fold | undo · redo
  const left=mk('div','gt-grp gt-left');
  const fold=lq('#dockTab');fold.className='gt-b gt-fold';fold.innerHTML=ico('chevron-down'); // keeps its id and listener
  fold.setAttribute('aria-label','Show or hide the grid');fold.setAttribute('aria-expanded',String(!gridHidden));
  LY.undo=btn('undo-2','Undo (⌘Z)',()=>undo());
  LY.redo=btn('redo-2','Redo (⌘Y)',()=>redo());
  left.append(fold,mk('span','gt-sep'),LY.undo,LY.redo,mk('span','gt-sep'),LY.grooveCtl,LY.feelCtl);
  LY.grooveCtl.classList.add('gt-ctl');LY.feelCtl.classList.add('gt-ctl');
  // what's shown and heard: on / off
  const tog=mk('div','gt-grp gt-mid');
  const t=(icon,label,title,fn)=>{const b=btn(icon,title,fn,label,'gt-tog');b.setAttribute('aria-pressed','false');tog.appendChild(b);return b};
  LY.gtStick=t('hand','Stickings','Stickings row on / off',()=>{S.showStick=!S.showStick;syncAll()});
  LY.gtToms=t('toms','Toms','Toms rows on / off',()=>{S.showToms=!S.showToms;syncAll()});
  // Clear, on its own at the end
  const end=mk('div','gt-grp gt-end');
  end.appendChild(btn('trash-2','Clear all notes',()=>lq('#clearBtn').click(),'Clear'));
  gt.append(left,tog,end);
  LY.refHist=()=>{
    LY.undo.disabled=!undoStack.length&&!(TX.open&&TX.undo.length);LY.redo.disabled=!redoStack.length;
    LY.gtToms.hidden=oneLine(); // 1-line staff: one instrument, no toms
    [[LY.gtStick,S.showStick],[LY.gtToms,S.showToms]].forEach(([b,on])=>{if(!b) return;b.classList.toggle('lit',on);b.setAttribute('aria-pressed',String(on))});
  };
  LY.refHist();
  // cell clicks push undo without a full sync
  document.addEventListener('pointerup',()=>setTimeout(LY.refHist));
  document.addEventListener('keyup',LY.refHist);
}

// My grooves live in localStorage; the examples are LIB (library.js)
const SAVED_KEY='ritmo.saved';
function savedGrooves(){try{return JSON.parse(localStorage.getItem(SAVED_KEY)||'[]')}catch(e){return []}}
function storeGrooves(a){try{localStorage.setItem(SAVED_KEY,JSON.stringify(a))}catch(e){}}
function grooveNow(){
  return {nm:lq('#titleIn').value.trim(),au:lq('#authorIn').value.trim(),ts:S.tsNum+'-'+S.tsDen,div:S.div,bpm:S.bpm,swing:S.swing,
    measures:S.measures,stick:S.showStick,toms:S.showToms,p:JSON.parse(JSON.stringify(S.pattern))};
}
function loadSaved(g){
  pushUndo();
  const [n,d]=g.ts.split('-').map(Number);S.tsNum=n;S.tsDen=d;S.div=g.div;S.measures=g.measures||1;S.swing=g.swing||0;
  setBpm(g.bpm);paused=null;
  INSTS.forEach(i=>{S.pattern[i.id]=(g.p[i.id]||[]).slice()});resizePattern();
  S.showStick=!!g.stick;S.showToms=!!g.toms;
  lq('#titleIn').value=g.nm||'';lq('#authorIn').value=g.au||'';
  syncAll();
}

// A small sheet: the groove's first measure, rendered by the engine
const THUMB_GU=new GrooveUtils();
const thumbCache={};
function thumbSvg(g){
  const p=shownPattern(g.p),len=(p.hihat||p.snare||p.kick||[]).length,ns=Math.round(len/(g.measures||1));
  const v=(k,map)=>encVoice((p[k]||[]).slice(0,ns).concat(Array(Math.max(0,ns-(p[k]||[]).length)).fill(0)),map);
  let u='?TimeSig='+g.ts.replace('-','/')+'&Div='+g.div+'&measures=1&tempo='+g.bpm+'&swing=0&H='+v('hihat',H_MAP)+'&S='+v('snare',S_MAP)+'&K='+v('kick',K_MAP);
  if(g.toms) u+='&T1='+v('tom1',T_MAP)+'&T4='+v('tom2',T_MAP);
  if(g.stick) u+='&Stickings='+v('sticking',STK_MAP);
  u+='#'+staffPref();
  if(thumbCache[u]) return thumbCache[u];
  let svg='';
  try{
    svg=staffLines(THUMB_GU.renderABCtoSVG(THUMB_GU.createABCFromGrooveData(THUMB_GU.getGrooveDataFromUrlString(u.split('#')[0]),460)).svg);
    // scale to the card: give each <svg> a viewBox from its own size
    svg=svg.replace(/<svg([^>]*?)width="([\d.]+)(?:px)?"([^>]*?)height="([\d.]+)(?:px)?"/g,(m,a,w,b,h)=>/viewBox/.test(m)?m:`<svg${a}width="${w}"${b}height="${h}" viewBox="0 0 ${w} ${h}"`);
  }catch(e){svg='';}
  return thumbCache[u]=svg;
}
const subName=d=>({4:'Quarters',8:'8ths',16:'16ths',32:'32nds',12:'8th triplets',24:'16th triplets',48:'32nd triplets'})[d]||d;

function libraryPanel(){
  const wrap=mk('div','ly-lib');
  const head=mk('div','ly-lib-head','<span>Library</span>');head.hidden=!!LY.saveInList;
  LY.save=mk('button','ly-ib ly-save',ico('bookmark')+'<span>Save</span>');LY.save.type='button';
  LY.save.title='Save this groove to My grooves';
  LY.save.addEventListener('click',saveCurrent);
  head.appendChild(LY.save);
  LY.libList=mk('div','ly-lib-list');
  wrap.append(head,LY.libList);
  renderLibList();
  return wrap;
}
function saveCurrent(){
  const all=savedGrooves(),g=grooveNow();
  const at=LY.active&&LY.active.startsWith('my:')?all.findIndex(x=>'my:'+x.id===LY.active):-1;
  if(at>=0){g.id=all[at].id;g.nm=g.nm||all[at].nm;all[at]=g;}
  else{g.id=Date.now().toString(36);g.nm=g.nm||'Groove '+(all.length+1);all.unshift(g);LY.active='my:'+g.id;}
  storeGrooves(all);renderLibList();
  LY.save.querySelector('span').textContent='Saved';clearTimeout(LY.saveT);
  LY.saveT=setTimeout(()=>{LY.save.querySelector('span').textContent='Save'},1400);
}
function libCard(key,g,num,opts={}){
  const c=mk('div','ly-card'+(LY.active===key?' on':''));c.tabIndex=0;c.setAttribute('role','button');
  const sheet=mk('div','ly-card-sheet',thumbSvg(g));
  const cap=mk('div','ly-card-cap');
  cap.append(mk('span','ly-card-nm',g.nm),mk('span','ly-card-meta',`${g.ts.replace('-','/')} · ${subName(g.div)} · ${g.bpm} BPM`+((g.measures||1)>1?` · ${g.measures} bars`:'')));
  c.append(mk('span','ly-card-n',num),sheet,cap);
  const load=()=>{LY.active=key;opts.load();renderLibList()};
  c.addEventListener('click',e=>{if(!e.target.closest('.ly-card-more'))load()});
  c.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();load()}});
  if(opts.menu){
    const m=mk('button','ly-card-more',ico('ellipsis'));m.type='button';m.title='More';
    m.addEventListener('click',e=>{e.stopPropagation();cardMenu(m,opts.menu)});
    c.appendChild(m);
  }
  return c;
}
function cardMenu(btn,items){
  closeRowMenu();
  const m=mk('div','row-menu open');
  items.forEach(it=>{
    if(it==='-'){m.appendChild(mk('div','rm-div'));return}          // a divider
    const [lb,fn,cls]=it;
    if(!fn){m.appendChild(mk('div','rm-cap',lb));return}               // a caption
    const b=mk('button','ctx-i'+(cls?' '+cls:''),lb);b.type='button';b.addEventListener('click',()=>{closeRowMenu();fn()});m.appendChild(b)});
  document.body.appendChild(m);
  const r=btn.getBoundingClientRect(),h=m.offsetHeight,w=m.offsetWidth;
  m.style.left=Math.min(r.left,innerWidth-w-8)+'px';
  // under the button, or above it when there's no room below (the song strip is at the bottom)
  m.style.top=(r.bottom+4+h>innerHeight-8?r.top-4-h:r.bottom+4)+'px';
  keepInView(m);openRowMenu=m;
}
function renderLibList(){
  const L=LY.libList;if(!L) return;L.innerHTML='';
  const grp=(nm,n)=>{const h=mk('div','ly-lib-grp',`<span>${nm}</span>`+(n!=null?`<span class="ly-lib-ct">${n}</span>`:''));L.appendChild(h)};
  const mine=savedGrooves();
  grp('My grooves',mine.length||null);
  if(LY.saveInList) L.lastChild.appendChild(LY.save); // E: Save on the My grooves line
  if(!mine.length) L.appendChild(mk('div','ly-lib-empty','Save the groove you’re working on and it shows up here.'));
  mine.forEach((g,i)=>L.appendChild(libCard('my:'+g.id,g,i+1,{load:()=>loadSaved(g),menu:[
    ['Save changes here',()=>{LY.active='my:'+g.id;saveCurrent()}],
    ['Delete',()=>{storeGrooves(savedGrooves().filter(x=>x.id!==g.id));if(LY.active==='my:'+g.id)LY.active=null;renderLibList()},'rm-danger']]})));
  Object.entries(LIB).forEach(([gn,items])=>{
    grp(gn,null);
    Object.entries(items).forEach(([nm,d],i)=>L.appendChild(libCard('lib:'+gn+'/'+nm,Object.assign({nm},d),i+1,{load:()=>loadLib(d)})));
  });
}

/* ─── settings: one small modal ─── appearance, staff lines, interface sounds; About in its footer */
function buildSettings(){
  const ov=mk('div','ly-modal-ov ly-set-ov');ov.hidden=true;
  const m=mk('div','ly-modal ly-settings');m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');m.setAttribute('aria-labelledby','lySetT');m.tabIndex=-1;
  // Like the iPhone's Settings (Arturo, 2026-12-21): one short list; a value you pick from is a dropdown,
  // on/off is a switch, and the bigger pickers (theme and accent) open their own screen with a back button.
  const home=mk('div','st-screen st-home'),sub=mk('div','st-screen st-sub');sub.hidden=true;
  const xBtn=()=>{const b=mk('button','st-x',ico('x'));b.type='button';b.setAttribute('aria-label','Close');b.addEventListener('click',()=>close());return b};
  const head=mk('div','st-head');const ttl=mk('div','ly-modal-h','Settings');ttl.id='lySetT';head.append(ttl,xBtn());home.appendChild(head);
  const list=mk('div','st-list');home.appendChild(list);
  const row=(lbl,ctl,icon)=>{const r=mk('div','st-row');if(icon) r.insertAdjacentHTML('beforeend',ico(icon,'st-i'));r.append(mk('span','st-l',lbl));if(ctl) r.appendChild(ctl);list.appendChild(r);return r};
  // a pick-one: the value and an up-down chevron (iPhone's menu row); the real select sits on top, invisible
  const select=(lbl,opts,cur,on)=>{const w=mk('label','st-pick');const v=mk('span','st-v');const sel=document.createElement('select');sel.setAttribute('aria-label',lbl);
    opts.forEach(([k,t])=>{const o=document.createElement('option');o.value=k;o.textContent=t;sel.appendChild(o)});
    const ref=()=>{sel.value=cur();v.textContent=sel.options[sel.selectedIndex].textContent};
    sel.addEventListener('change',()=>{on(sel.value);ref()});w.append(v);w.insertAdjacentHTML('beforeend',ico('chevrons-up-down','st-c'));w.appendChild(sel);ref();w._sync=ref;return w};
  // Appearance: drives the real System / Light / Dark buttons (wireTheme's listeners), kept out of sight
  const theme=lq('#segTheme'),cap=theme.previousElementSibling;
  if(cap&&cap.classList.contains('pop-cap')) cap.remove();
  const div=theme.nextElementSibling;if(div&&div.classList.contains('pop-div')) div.remove();
  theme.hidden=true;m.appendChild(theme);
  const curTheme=()=>{try{return localStorage.getItem('ritmo.theme')||'system'}catch(e){return 'system'}};
  const appSel=select('Appearance',[['system','System'],['light','Light'],['dark','Dark']],curTheme,v=>{const b=theme.querySelector(`.seg-b[data-theme="${v}"]`);if(b) b.click()});
  row('Appearance',appSel,'sun-moon');
  // Theme and accent: a row that opens its own screen
  const thVal=mk('span','st-v');
  const thRow=mk('button','st-row st-go');thRow.type='button';thRow.insertAdjacentHTML('beforeend',ico('palette','st-i'));thRow.append(mk('span','st-l','Theme'),thVal);thRow.insertAdjacentHTML('beforeend',ico('chevron-right','st-c'));list.appendChild(thRow);
  const lblOf=(arr,v)=>(arr.find(x=>x[0]===v)||arr[0])[1];
  const refTh=()=>{thVal.textContent=lblOf(PALETTES,themePref('palette','neutral'))+', '+lblOf(ACCENTS,themePref('accent','mono'))};
  // Staff lines: 5 / 3 / 1 (notation.js: staffLines)
  row('Grooves',select('Grooves',[['one','One grid'],['several','Several']],grooveMode,setGrooveMode),'layers');
  row('Staff lines',select('Staff lines',[['5','5 lines'],['3','3 lines'],['1','1 line']],staffPref,v=>{try{localStorage.setItem(STAFF_KEY,v)}catch(e){}syncAll();if(typeof renderLibList==='function') renderLibList()}),'align-justify');
  // Interface sounds: a switch (app/uisound.js)
  const sw=mk('label','aa-switch','<input type="checkbox" role="switch" aria-label="Interface sounds"><span class="aa-switch-track"></span>');
  const swIn=sw.querySelector('input');swIn.checked=uiSoundOn();swIn.addEventListener('change',()=>setUiSound(swIn.checked));
  row('Interface sounds',sw,'volume-2');
  // Learn Ritmo: what it's for, what each part does, the shortcuts (app/learn.js)
  const learn=mk('button','st-row st-go st-learn');learn.type='button';learn.insertAdjacentHTML('beforeend',ico('book-open','st-i'));learn.append(mk('span','st-l','Learn'));learn.insertAdjacentHTML('beforeend',ico('chevron-right','st-c'));
  learn.addEventListener('click',()=>openLearn());list.appendChild(learn);
  // About: who made it, and the Groove Scribe credit (app/about.js)
  const about=mk('button','st-row st-go st-about');about.type='button';about.insertAdjacentHTML('beforeend',ico('info','st-i'));about.append(mk('span','st-l','About'));about.insertAdjacentHTML('beforeend',ico('chevron-right','st-c'));
  about.addEventListener('click',()=>openAbout());list.appendChild(about);
  // the Theme screen: back to Settings, the four themes, the accents
  const back=mk('button','st-back',ico('chevron-left')+'Settings');back.type='button';
  const sh=mk('div','st-head');sh.append(back,mk('div','ly-modal-h st-sub-t','Theme'),xBtn());sub.appendChild(sh);
  const cards=mk('div','th-cards');
  PALETTES.forEach(([v,lbl])=>{const b=mk('button','th-card','<span class="th-prev"><i></i></span>'+lbl);b.type='button';b.dataset.pref='palette';b.dataset.v=v;b.dataset.aaPalette=v;
    b.addEventListener('click',()=>{setThemePref('palette',v,'neutral');refTh()});cards.appendChild(b)});
  const accs=mk('div','th-accs');
  ACCENTS.forEach(([v,lbl])=>{const b=mk('button','th-acc');b.type='button';b.title=lbl;b.setAttribute('aria-label',lbl+' accent');b.dataset.pref='accent';b.dataset.v=v;if(v!=='mono') b.dataset.aaAccent=v;
    b.addEventListener('click',()=>{setThemePref('accent',v,'mono');refTh()});accs.appendChild(b)});
  const fld=(lbl,node)=>{const l=mk('div','ly-fld');l.append(mk('span','ly-fld-l',lbl),node);return l};
  const sb=mk('div','st-sub-b');sb.append(cards,fld('Accent',accs));sub.appendChild(sb);
  const go=to=>{home.hidden=to!=='home';sub.hidden=to==='home';(to==='home'?thRow:back).focus({focusVisible:false})};
  thRow.addEventListener('click',()=>go('theme'));back.addEventListener('click',()=>go('home'));
  m.append(home,sub);ov.appendChild(m);document.body.appendChild(ov);LY.settings=ov;
  LY.setSync=()=>{appSel._sync();swIn.checked=uiSoundOn();refTh();home.hidden=false;sub.hidden=true};
  // mark the saved theme and accent (now that the buttons are on the page)
  setThemePref('palette',themePref('palette','neutral'),'neutral');setThemePref('accent',themePref('accent','mono'),'mono');refTh();
  function close(){ov.hidden=true;menuFocus()}
  ov.addEventListener('mousedown',e=>{if(e.target===ov)close()});
  ov.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();if(!sub.hidden) go('home');else close()}});
  sheetMeta();
}
function openSettings(){
  closePops(null);
  LY.setSync();LY.settings.hidden=false;
  LY.settings.querySelector('.ly-settings').focus({focusVisible:false}); // the dialog, not its first dropdown: an iPhone opens a select that gets focus
}
// Title and author live on the paper (Arturo, 2026-12-21: "when I'm hovering over the page, add the title
// and author", not in Settings). On screen they are text fields at the top of the sheet; the engine
// draws them only into what leaves the app (copy image, SVG), see NOTE_META in notation.js.
function sheetMeta(){
  const t=lq('#titleIn'),a=lq('#authorIn'),sheet=lq('#sheet');
  t.placeholder='Add title';a.placeholder='Add author';
  t.setAttribute('aria-label','Title');a.setAttribute('aria-label','Author');
  t.className='sm-in sm-t';a.className='sm-in sm-a';t.autocomplete=a.autocomplete='off';
  const hd=mk('div','sheet-meta');hd.append(t,a);sheet.insertBefore(hd,sheet.firstChild);
  const ref=()=>sheet.classList.toggle('has-meta',!!(t.value.trim()||a.value.trim()));
  [t,a].forEach(i=>{i.addEventListener('input',ref);i.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();i.blur()}})});
  ref();LY.metaRef=ref;
}

// A saved groove onto the grid (also the title and author, when it has them)
function applyGroove(g){
  const [n,d]=g.ts.split('-').map(Number);S.tsNum=n;S.tsDen=d;S.div=g.div;S.measures=g.measures||1;S.swing=g.swing||0;
  setBpm(g.bpm);paused=null;
  INSTS.forEach(i=>{S.pattern[i.id]=(g.p[i.id]||[]).slice()});resizePattern();
  S.showStick=!!g.stick;S.showToms=!!g.toms;
  if(g.nm!=null) lq('#titleIn').value=g.nm;if(g.au!=null) lq('#authorIn').value=g.au;
  if(LY.metaRef) LY.metaRef();
  syncAll();
}

/* ─── tooltips ─── every control in the bars says what it is: a name, a line on what
   it does, and its key. Names match the menus they open; state shows in the hint. */
function studioTips(){
  const q=s=>document.querySelector(s);
  const dyn=(el,fn)=>{if(!el) return;el._tip=fn;if(!el.getAttribute('aria-label')) el.setAttribute('aria-label',fn()[0]);el.dataset.tip='';el.removeAttribute('title')}; // the words are read when it shows
  dyn(q('#playBtn'),()=>[isPlaying||TX.playing?'Pause':'Play',isPlaying||TX.playing?'Play picks up from here':'Enter goes back to the start','Space']);
  tip(q('#bpmDn'),'Slower','−1 BPM');tip(q('#bpmUp'),'Faster','+1 BPM');
  tip(q('#bpmV'),'Tempo','Type a BPM, 40 to 240');
  tip(LY.tap,'Tap tempo','Tap the beat a few times');
  tip(q('.ly-groove'),'Time signature','Beats and note value');
  tip(LY.feelBtn,'Grid and feel','Subdivision, triplets and swing');
  dyn(LY.metTog,()=>['Metronome',(S.met==='off'?'Off':'On')+' · rate, sound and volume']);
  tip(q('#mixBtn'),'Mixer','Volume for each drum and the click');
  tip(LY.menu,'Menu','Practice mode, transcribe a song, library, learn and settings');
  tip(q('#exportBtn'),'Share and export','Copy image, print, SVG, MIDI, audio or video');
  tip(LY.gear,'Settings','Theme, accent, staff lines and sounds');
  tip(LY.save,'Save','Adds this groove to My grooves');
  dyn(q('#dockTab'),()=>gridHidden?['Show grid','Back to editing']:['Hide grid','More room for the notation']);
  tip(LY.undo,'Undo','','⌘Z');tip(LY.redo,'Redo','','⌘Y');
  tip(LY.gtStick,'Stickings','Show or hide the R and L row');
  tip(LY.gtToms,'Toms','Show or hide the tom rows');
  const clr=q('#gridTools .gt-end .gt-b');tip(clr,'Clear','Removes every note');
  tip(q('#addMeasBtn'),'Add measure');
}

/* ─── phones ─── the top bar keeps Ritmo, Share and Settings; Play, tempo,
   metronome, mixer and ⋯ sit in a bar at the bottom, in reach of a thumb (Arturo, 2026-12-20).
   The ⋯ lists the rest; each row opens that same popover as a card. */
const popOpen=id=>{closePops(id);const p=document.getElementById('pop-'+id);p.classList.add('open');keepInView(p)};
// rows for a menu: [icon, label, value or key on the right, what it does, no chevron]; '-' = a divider
function menuRows(list,rows){
  rows.forEach(r=>{
    if(r==='-'){list.appendChild(mk('div','pop-div'));return}
    const [ic,lb,st,fn,noCar]=r;
    const b=mk('button','pop-act pb-row',ico(ic)+`<span class="pb-lb">${lb}</span>`+(st?'<span class="pb-st"></span>':'')+(noCar?'':ico('chevron-right','pb-car')));
    if(st) b.querySelector('.pb-st')._st=st;
    b.type='button';b.addEventListener('click',e=>{e.stopPropagation();fn()});list.appendChild(b)});
}
const menuRefresh=list=>list.querySelectorAll('.pb-st').forEach(el=>{el.textContent=el._st()});
// desktop: everything that isn't for writing the groove, by name
function deskMenu(){
  const wrap=mk('div','tb-ctrl ly-menu'),pop=mk('div','pop pop-tr pop-menu pop-main'),list=mk('div','pop-acts');pop.id='pop-main';pop.appendChild(list);
  const b=LY.menu=mk('button','ly-ib ly-ghost ly-icon',ico('menu'));b.type='button';b.id='menuBtn';b.dataset.pop='main';b.setAttribute('aria-label','Menu');
  menuRows(list,[
    ['practice','Practice mode',()=>'P',()=>{closePops(null);openPracticeMode()},true],
    ['audio-lines','Transcribe a song',null,()=>{closePops(null);openTranscribe()},true],
    ['library','Library',null,()=>popOpen('lib')],
    '-',
    ['book-open','Learn',null,()=>openLearn(),true],
    ['settings','Settings',null,()=>{closePops(null);openSettings()},true],
  ]);
  menuRefresh(list);wirePop(b);wrap.append(b,pop);return wrap;
}
// back to where Settings was opened from
function menuFocus(o){const b=[LY.menu,LY.gear].find(x=>x&&x.offsetParent);if(b) b.focus(o)}
function phoneMore(){
  const wrap=mk('div','tb-ctrl ly-pbmore');
  const btn=mk('button','ly-ib ly-icon',ico('ellipsis'));btn.type='button';btn.id='pbMoreBtn';btn.dataset.pop='pbmore';btn.setAttribute('aria-label','More');
  const pop=mk('div','pop pop-menu pop-pbmore');pop.id='pop-pbmore';
  const list=mk('div','pop-acts');pop.appendChild(list);
  const rows=[
    ['practice','Practice mode',null,()=>{closePops(null);openPracticeMode()},true],
    ['library','Library',null,()=>popOpen('lib')],
    ['audio-lines','Transcribe a song',null,()=>{closePops(null);openTranscribe()},true],
    '-', // the grid's rows: on a phone its toolbar has no room for them next to Grid · Pads
    ['hand','Stickings',()=>S.showStick?'On':'Off',()=>{S.showStick=!S.showStick;syncAll();refresh()},true],
    ['toms','Toms',()=>S.showToms?'On':'Off',()=>{S.showToms=!S.showToms;syncAll();refresh()},true],
    '-',
    ['book-open','Learn',null,()=>openLearn(),true],
  ];
  const refresh=()=>menuRefresh(list);
  menuRows(list,rows);
  btn.addEventListener('click',refresh);
  wirePop(btn);
  wrap.append(btn,pop);
  LY.transport.appendChild(wrap);
}
