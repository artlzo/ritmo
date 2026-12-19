// Ritmo — layouts. E · Studio is the default, on phones too (A–D are desktop only,
// >900px); the others stay one click away in ⋯ › Layout for comparing
// (A–D as first built: git tag layouts-abcd).
//   ?layout=current  the original toolbar, before the layouts work
//   ?layout=a  Sidebar: settings on the left, a playbar under the sheet, nothing on top
//   ?layout=b  Inspector: transport in the top bar, settings in a tabbed panel on the right
//   ?layout=c  Toolbar: one top bar — the transport, then the settings menus
//   ?layout=d  Library: grooves as small sheets on the left, the inspector on the right,
//              the playbar over the sheet, the song (a strip of its sections) under the grid
//   ?layout=e  Studio: A + C + D — folding sidebar (Groove, Practice, Library), the
//              playbar on top with Mixer ▾ after the metronome, the song strip under the grid
// Pick one from ⋯ › Layout (or add ?layout=… to the address). Each layout moves the existing controls (their ids and
// listeners travel with them), so nothing is wired twice. Switching reloads the
// page and carries the groove over in sessionStorage.
//
// The pieces they all share:
//   transport  Play, then one tray: − 80 BPM + · metronome (on/off + ▾ for the rate)
//   menus      quiet buttons with a ▾ that sit in a tray like a segmented control;
//              the one that's open is raised, like a selected segment
//   Copy image the one filled button (copying the notation is what Ritmo is for)
//   the grid   its own toolbar on top, one bar with it: fold the grid · (Studio: the
//              song's sections as tabs) · undo · redo · ⋯ (Stickings, Toms, Clear).
//              Practice is permutations only.
//   details    the title (and author) as text with a pencil; both open a small modal
//   settings   the gear: a small modal (Appearance)

const LAYOUTS=[{id:'current',nm:'Original'},{id:'a',nm:'Sidebar'},{id:'b',nm:'Inspector'},{id:'c',nm:'Toolbar'},{id:'d',nm:'Library'},{id:'e',nm:'Studio'}];
let LAYOUT='';

const lq=s=>document.querySelector(s);
function mk(tag,cls,html){const e=document.createElement(tag);if(cls)e.className=cls;if(html!=null)e.innerHTML=html;return e;}
// Icons: Phosphor from aa-controls (icons.css), Regular; Fill only for play and pause. Ritmo's names are
// Phosphor names, except these few Ritmo-only ones (Phosphor has no drum: toms = circles-three-plus).
const ICO_AS={'play-fill':'play','pause-fill':'pause',groove:'music-notes',practice:'monitor-play','zoom-in':'magnifying-glass-plus','zoom-out':'magnifying-glass-minus'};
const ico=(n,cls)=>`<i class="${/-fill$/.test(n)?'ph-fill':'ph'} ph-${ICO_AS[n]||n}${cls?' '+cls:''}" aria-hidden="true"></i>`;
const CARET=ico('caret-down','ly-car');
const ctrlOf=sel=>lq(sel).closest('.tb-ctrl');

function wireLayouts(){
  restoreCarry();
  buildLayoutPicker();
  const q=layoutParam();
  if(q==='current'||!LAYOUTS.some(l=>l.id===q)||(innerWidth<=900&&q!=='e')) return; // only Studio has a phone version
  LAYOUT=q;
  document.body.classList.add('lay','lay-'+q);
  layoutCommon();
  ({a:layoutA,b:layoutB,c:layoutC,d:layoutD,e:layoutE})[q]();
  gridExtras();
  buildSettings();
  const _sync=syncControls; syncControls=function(){_sync();syncLayout()};
  syncLayout();
  syncPractice(); // the panels above were built after init's syncAll: fill them in
  studioTips();
  if(typeof alignNotation==='function') requestAnimationFrame(alignNotation);
}

/* ─── switching ─── */
const DEFAULT_LAYOUT='e';
function layoutParam(){return new URLSearchParams(location.search).get('layout')||DEFAULT_LAYOUT}
function buildLayoutPicker(){
  const more=lq('#pop-more'),q=layoutParam();
  const box=mk('div','ly-pick');
  box.innerHTML='<div class="pop-div"></div><span class="pop-cap">Layout</span><div class="seg aa-group" data-variant="tray" role="group" id="segLayout">'+
    LAYOUTS.map(l=>`<button class="seg-b aa-btn${l.id===q?' on':''}" type="button" aria-pressed="${l.id===q}" data-lay="${l.id}">${l.nm}</button>`).join('')+'</div>';
  more.insertBefore(box,more.querySelector('.pop-div'));
  box.querySelectorAll('[data-lay]').forEach(b=>b.addEventListener('click',()=>{
    try{sessionStorage.setItem('ritmo.carry',JSON.stringify({S,t:lq('#titleIn').value,a:lq('#authorIn').value}))}catch(e){}
    const u=new URL(location.href);
    if(b.dataset.lay!==DEFAULT_LAYOUT) u.searchParams.set('layout',b.dataset.lay); else u.searchParams.delete('layout');
    location.href=u.toString();
  }));
}
function restoreCarry(){
  let d=null;try{d=JSON.parse(sessionStorage.getItem('ritmo.carry')||'null');sessionStorage.removeItem('ritmo.carry')}catch(e){}
  if(!d) return;
  Object.assign(S,d.S);lq('#titleIn').value=d.t||'';lq('#authorIn').value=d.a||'';
  setBpm(S.bpm);syncAll();
}

/* ─── shared pieces ─── */
// A popover's contents shown in place, as a panel
function asPanel(pop){pop.classList.add('pnl');pop.querySelectorAll('.pop-back').forEach(b=>b.remove());return pop;}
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
let LY={};
function layoutCommon(){
  // Score title + author as text, with a pencil; both open the details modal
  LY.meta=mk('button','ly-meta');LY.meta.type='button';LY.meta.title='Edit title and author';
  LY.meta.innerHTML='<span class="ly-meta-txt"><span class="ly-meta-t"></span><span class="ly-meta-a"></span></span><span class="ly-meta-pen">'+ico('pencil-simple')+'</span>';
  LY.meta.addEventListener('click',openDetails);
  buildDetailsModal();
  ctrlOf('#detailsBtn').classList.add('ly-gone');
  // Transport: Play, then a tray: − 80 BPM + · metronome ▾
  LY.transport=mk('div','ly-transport');const tray=mk('div','ly-cap ly-tempo');
  const bpm=mk('div','ly-bpm'),row=lq('#pop-bpm .pop-row');
  ['#bpmDn','#bpmV','#bpmUp'].forEach(id=>bpm.appendChild(row.querySelector(id)));
  bpm.insertBefore(mk('span','ly-bpm-u','BPM'),bpm.querySelector('#bpmUp'));
  bpm.querySelector('#bpmDn').innerHTML=ico('minus');bpm.querySelector('#bpmUp').innerHTML=ico('plus');
  bpm.querySelector('#bpmDn').title='Slower';bpm.querySelector('#bpmUp').title='Faster';
  row.remove();
  // Metronome: the 4/4 popover's metronome section becomes the ▾'s popover
  const metPop=lq('#pop-met'),metSec=lq('#pop-groove [data-from="met"]');
  while(metSec.firstChild) metPop.appendChild(metSec.firstChild);
  metSec.remove();
  LY.met=mk('div','tb-ctrl ly-split');
  LY.metTog=mk('button','ly-ib ly-icon',ico('metronome'));LY.metTog.type='button';LY.metTog.title='Metronome on / off';
  LY.metTog.addEventListener('click',()=>{S.met=S.met==='off'?metLastRate:'off';syncControls()});
  const car=mk('button','ly-ib ly-car-btn',CARET);car.type='button';car.dataset.pop='met';car.title='Metronome rate';
  wirePop(car);
  LY.met.append(LY.metTog,car,metPop);
  ctrlOf('#metBtn').classList.add('ly-gone');
  tray.append(bpm,mk('span','ly-cap-sep'),LY.met);
  LY.transport.append(lq('#playBtn'),tray);
  const stat=mk('span','pr-stat');stat.id='prStat';stat.hidden=true;stat.setAttribute('aria-live','polite');LY.transport.appendChild(stat); // "Loop 2 of 4" while practising
  // Swing (the tempo popover is gone)
  LY.swing=mk('div','ly-field');LY.swingR=lq('#swingR');LY.swing.append(lq('#swingRow'),LY.swingR);
  ctrlOf('[data-pop="bpm"]').classList.add('ly-gone');
  // Output: Share ▾ (quiet) and Copy image (the one filled button)
  const cp=lq('#copyPngBtn');cp.className='ly-primary';cp.innerHTML=ico(LAYOUT==='e'?'copy':'image')+'<span>Copy image</span>';
  trayBtn(lq('#exportBtn'),'export','Share',{caret:false});lq('#exportBtn').classList.add('ly-outline');
  lq('#shareBtn').classList.add('ly-gone'); // no Copy link
  lq('#moreBtn').className='ly-ib ly-ghost ly-icon';
  // Settings: a gear beside ⋯ (it travels with it); Studio's ⋯ had nothing else left, so it goes
  LY.gear=mk('button','aa-icon-btn',ico('gear-six'));LY.gear.type='button';LY.gear.dataset.variant='ghost';LY.gear.id='settingsBtn';
  LY.gear.title='Settings';LY.gear.setAttribute('aria-label','Settings');LY.gear.setAttribute('aria-haspopup','dialog');
  LY.gear.addEventListener('click',e=>{e.stopPropagation();openSettings()});
  ctrlOf('#moreBtn').insertBefore(LY.gear,lq('#moreBtn'));
  if(LAYOUT==='e') lq('#moreBtn').classList.add('ly-gone');
  ctrlOf('#toolsBtn').classList.add('ly-gone');
}
function syncLayout(){
  LY.metTog.classList.toggle('lit',S.met!=='off');
  if(LY.refHist) LY.refHist();
  const g=lq('#grooveDisp');if(g) g.textContent=S.tsNum+'/'+S.tsDen+' · '+subdivLabel();
  syncMeta();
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
  const box=mk('div','gp');
  const row=(label,...nodes)=>{const r=mk('div','gp-row');r.appendChild(mk('span','gp-l',label));const c=mk('div','gp-c');nodes.forEach(n=>c.appendChild(n));r.appendChild(c);box.appendChild(r);return r};
  const pick=(sel,v)=>{if(sel.value==v) return;sel.value=v;sel.dispatchEvent(new Event('change'))};
  // Beats: − 4 +
  const stp=mk('div','gp-stp'),dn=mk('button','',ico('minus')),up=mk('button','',ico('plus')),val=mk('span','gp-stp-v');
  dn.type=up.type='button';dn.setAttribute('aria-label','Fewer beats');up.setAttribute('aria-label','More beats');
  const opts=[...num.options].map(o=>+o.value);
  const step=d=>{const i=opts.indexOf(+num.value)+d;if(i>=0&&i<opts.length) pick(num,opts[i])};
  dn.addEventListener('click',()=>step(-1));up.addEventListener('click',()=>step(1));
  stp.append(dn,val,up);
  // Note value: 4 8 16
  const nv=mk('div','seg gp-seg aa-group');nv.dataset.variant='tray';nv.dataset.size='sm';
  [...den.options].forEach(o=>{const b=mk('button','seg-b aa-btn',o.value);b.type='button';b.dataset.den=o.value;b.addEventListener('click',()=>pick(den,o.value));nv.appendChild(b)});
  row('Beats',stp);row('Note value',nv);
  const segNote=sd.querySelector('#segNote'),segFeel=sd.querySelector('#segFeel');
  [segNote,segFeel].forEach(g=>{g.classList.add('gp-seg');g.dataset.size='sm'});
  row('Grid',segNote);row('Feel',segFeel);
  // Swing: slider, then its value
  const sv=LY.swing.querySelector('#swingV'),sr=LY.swing.querySelector('#swingR'),swRow=LY.swing.querySelector('#swingRow');
  const swing=row('Swing',sr,sv);swing.id='gpSwing';
  swRow.style.display='none';box.appendChild(swRow); // kept: syncControls() greys it out with triplets
  ts.hidden=true;sd.hidden=true;box.append(ts,sd);
  LY.gpSync=()=>{
    val.textContent=num.value;dn.disabled=num.value==opts[0];up.disabled=num.value==opts[opts.length-1];
    nv.querySelectorAll('.seg-b').forEach(b=>segOn(b,b.dataset.den===den.value));
    swing.classList.toggle('off',swRow.classList.contains('off'));
  };
  LY.gpSync();
  return [box];
}
// Practice = count-in, loop, speed trainer (app/practice.js), then permutations.
// Studio passes false: its count-in and loop are Playback, on Play's ▾ (playSplit()).
// (Stickings are a grid row now: ＋ under the row labels.)
function practicePanels(playback=true){ return [...(playback?[playbackPanel()]:[]),practicePanel(),asPanel(lq('#pop-perm'))]; }
// Playback: the first item in the tray after Play (a loop icon, no chevron, like Mixer). It opens
// Playback (count-in, loop): how Play plays
function playSplit(){
  const wrap=mk('div','tb-ctrl ly-play-ctl'),tray=LY.transport.querySelector('.ly-tempo');
  const car=mk('button','ly-ib ly-icon ly-play-car',ico('repeat'));car.type='button';car.dataset.pop='play';
  car.title='Playback: count-in and loop';car.setAttribute('aria-label','Playback settings');
  const pop=mk('div','pop pop-play');pop.id='pop-play';
  pop.append(mk('span','pop-cap','Playback'),playbackPanel());
  pop.addEventListener('click',e=>e.stopPropagation());
  wirePop(car);
  wrap.append(car,pop);
  tray.insertBefore(mk('span','ly-cap-sep'),tray.firstChild);tray.insertBefore(wrap,tray.firstChild);
}
// The ▾ shows what Play will do: a loop icon while it loops
function syncPlayCar(){
  const c=document.querySelector('.ly-play-car');if(!c) return;
  c.classList.toggle('looping',PR.loop);c.classList.toggle('ci',PR.countIn>0);
  c.removeAttribute('title'); // its tip reads the state when shown (studioTips)
}

/* ─── the grid toolbar ─── one bar on top of the grid, in groups:
   fold | undo · redo   ·   Stickings · Toms · Metronome · Sections   ·   Clear
   The fold is the old Hide grid tab (#dockTab, setGridHidden). Sections shows or
   hides the whole row of section cards (localStorage 'ritmo.songOff'). */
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
  const fold=lq('#dockTab');fold.className='gt-b gt-fold';fold.innerHTML=ico('caret-down'); // keeps its id and listener
  fold.setAttribute('aria-label','Show or hide the grid');fold.setAttribute('aria-expanded',String(!gridHidden));
  LY.undo=btn('arrow-counter-clockwise','Undo (⌘Z)',()=>undo());
  LY.redo=btn('arrow-clockwise','Redo (⌘Y)',()=>redo());
  left.append(fold,mk('span','gt-sep'),LY.undo,LY.redo);
  // what's shown and heard: on / off
  const tog=mk('div','gt-grp gt-mid');
  const t=(icon,label,title,fn)=>{const b=btn(icon,title,fn,label,'gt-tog');b.setAttribute('aria-pressed','false');tog.appendChild(b);return b};
  LY.gtStick=t('hand-tap','Stickings','Stickings row on / off',()=>{S.showStick=!S.showStick;syncAll()});
  LY.gtToms=t('circles-three-plus','Toms','Toms rows on / off',()=>{S.showToms=!S.showToms;syncAll()});
  if(LY.song) LY.gtSec=t('cards','Sections','Show or hide the song sections',()=>{setSongOff(!songOff());LY.refHist()});
  // Clear, on its own at the end
  const end=mk('div','gt-grp gt-end');
  end.appendChild(btn('trash','Clear all notes',()=>lq('#clearBtn').click(),'Clear'));
  gt.append(left,tog,end);
  LY.refHist=()=>{
    LY.undo.disabled=!undoStack.length;LY.redo.disabled=!redoStack.length;
    LY.gtToms.hidden=oneLine(); // 1-line staff: one instrument, no toms
    [[LY.gtStick,S.showStick],[LY.gtToms,S.showToms],[LY.gtSec,!songOff()]].forEach(([b,on])=>{if(!b) return;b.classList.toggle('lit',on);b.setAttribute('aria-pressed',String(on))});
  };
  LY.refHist();
  // cell clicks push undo without a full sync
  document.addEventListener('pointerup',()=>setTimeout(LY.refHist));
  document.addEventListener('keyup',LY.refHist);
}
const SONG_OFF_KEY='ritmo.songOff';
function songOff(){return document.body.classList.contains('song-off')}
function setSongOff(off){document.body.classList.toggle('song-off',off);try{localStorage.setItem(SONG_OFF_KEY,off?'1':'')}catch(e){}
}

// Panels shared by A, B and D
function sideShell(){
  const side=mk('aside','ly-side');
  lq('.app').insertBefore(side,lq('.app').firstChild); // in the page first, so lq() finds what moves in
  const head=mk('div','ly-side-head','<span class="logo">Ritmo</span>');
  head.appendChild(ctrlOf('#moreBtn'));
  const meta=mk('div','ly-side-meta');meta.appendChild(LY.meta);
  side.append(head,meta);
  return side;
}
// A sidebar section that folds: a header with a ▾, then its panels
function sideSec(name,open,nodes){
  const d=mk('details','ly-sec');d.open=open;
  d.appendChild(mk('summary','',`<span class="ly-sec-t">${name}</span>`+CARET));
  const body=mk('div','ly-sec-body');nodes.forEach(n=>body.appendChild(n));d.appendChild(body);return d;
}
function playbar(parent){
  const bar=mk('div','ly-playbar');parent.insertBefore(bar,parent.firstChild);// on top of the sheet
  const out=mk('div','ly-out');out.append(ctrlOf('#exportBtn'),lq('#copyPngBtn'));
  // Practice mode (app/practicemode.js): the song full screen, measures side by side
  LY.pmo=mk('button','ly-ib ly-ghost ly-icon ly-pmo',ico('practice'));LY.pmo.type='button';LY.pmo.id='practiceBtn';
  LY.pmo.setAttribute('aria-label','Practice mode');LY.pmo.addEventListener('click',e=>{e.stopPropagation();openPracticeMode()});
  out.insertBefore(LY.pmo,out.firstChild);
  bar.append(mk('div'),LY.transport,out);
}
function inspector(parent){
  const insp=mk('aside','ly-insp');parent.appendChild(insp);
  const head=mk('div','ly-insp-head'),tabs=mk('div','seg ly-tabs aa-group'),body=mk('div','ly-insp-body');tabs.dataset.variant='tray';
  head.appendChild(tabs);insp.append(head,body);
  [['Groove',groovePanel()],['Practice',practicePanels()],['Mix',[lq('#mixer')]]].forEach(([nm,nodes],i)=>{
    const b=mk('button','seg-b aa-btn'+(i?'':' on'),nm);b.type='button';b.setAttribute('aria-pressed',String(!i));tabs.appendChild(b);
    const p=mk('div','ly-pane'+(i?'':' on'));nodes.forEach(n=>p.appendChild(n));body.appendChild(p);
    b.addEventListener('click',()=>{
      tabs.querySelectorAll('.seg-b').forEach((x,j)=>segOn(x,j===i));
      body.querySelectorAll('.ly-pane').forEach((x,j)=>x.classList.toggle('on',j===i));
    });
  });
}
function workColumn(){
  const main=lq('.main'),work=mk('div','ly-work');
  main.insertBefore(work,main.firstChild);work.append(lq('#notWrap'),lq('#dock'));
  return work;
}

/* ─── A · Sidebar + playbar ─── */
function layoutA(){
  const side=sideShell(),scroll=mk('div','ly-side-scroll');
  side.appendChild(scroll);
  scroll.append(sideSec('Groove',true,groovePanel()),sideSec('Practice',true,practicePanels()),sideSec('Mixer',true,[lq('#mixer')]));
  playbar(lq('.main')); // over the sheet: the transport in the middle, output on the right
}

/* ─── B · Inspector ─── */
function layoutB(){
  const tb=lq('#toolbar'),top=lq('#topbar');
  top.insertBefore(LY.meta,tb);
  tb.insertBefore(LY.transport,tb.firstChild);
  ctrlOf('[data-pop="groove"]').classList.add('ly-gone'); // the Groove tab has it
  lq('.tb-actions').insertBefore(lq('#copyPngBtn'),ctrlOf('#moreBtn'));
  workColumn();
  inspector(lq('.main'));
}

/* ─── C · Toolbar ─── the transport tray, then a tray of settings menus */
function layoutC(){
  const tb=lq('#toolbar'),top=lq('#topbar');
  // logo + title in one left cell, so the toolbar stays centered whatever the title's length
  const left=mk('div','ly-top-left');top.insertBefore(left,tb);left.append(top.querySelector('.logo'),LY.meta);
  // 4/4 · 1/16 ▾ : time signature, subdivision, swing
  const grC=ctrlOf('[data-pop="groove"]'),grB=grC.querySelector('[data-pop]'),disp=lq('#grooveDisp');
  grB.className='ly-ib ly-dd';grB.textContent='';grB.append(disp);grB.insertAdjacentHTML('beforeend',CARET);
  disp.className='ly-lbl';
  const pg=lq('#pop-groove');
  const swing=mk('div','grv-sec');swing.appendChild(LY.swing);pg.appendChild(swing);
  // Practice ▾ = the permutations popover
  const permC=ctrlOf('#permBtn');permC.classList.remove('m-ghost');
  trayBtn(lq('#permBtn'),'graduation-cap','Practice',{dot:true});lq('#permBtn').title='Permutations';
  lq('#pop-perm .pop-back')?.remove();
  // Mixer ▾
  const mxC=lq('#mixCtrl');mxC.classList.remove('m-hide');
  trayBtn(lq('#mixBtn'),'sliders-horizontal','Mixer',{caret:false});
  const settings=mk('div','ly-cap');settings.append(grC,permC,mxC);
  tb.append(LY.transport,settings);
  lq('.tb-actions').insertBefore(lq('#copyPngBtn'),ctrlOf('#moreBtn'));
}

/* ─── D · Library ─── saved and example grooves as small sheets on the left
   (like the Glaze sidebar), the inspector on the right, the playbar over the sheet */
function layoutD(){
  const side=sideShell();side.classList.add('ly-libside');
  side.appendChild(libraryPanel());
  const work=workColumn();
  songStrip(work);
  playbar(work);
  inspector(lq('.main'));
  // the ⋯ menu's library is now the sidebar
  const lib=lq('#sec-library'),cap=lib.previousElementSibling,div=cap&&cap.previousElementSibling;
  [lib,cap,div].forEach(n=>n&&n.classList.add('ly-gone'));
}

/* ─── E · Studio ─── A, C and D together: the sidebar folds into Groove, Practice
   and Library; the playbar on top has the Mixer ▾ right after the metronome (as C
   does); the song strip from D sits under the grid */
function layoutE(){
  const side=sideShell(),scroll=mk('div','ly-side-scroll');side.appendChild(scroll);
  LY.saveInList=true;
  const lib=libraryPanel(),libSec=sideSec('Library',false,[lib]); // folded on load (Arturo, 2026-12-17)
  lib.querySelector('.ly-lib-head').remove();
  // Metronome: one button in the playbar, like Playback: it opens the metronome's popover —
  // on/off, rate, sound, beat-1 accent, volume (Arturo, 2026-12-06: Playback and Metronome work the same way)
  LY.met.querySelector('.ly-car-btn').remove();
  const mb=LY.metTog.cloneNode(true);LY.metTog.replaceWith(mb);LY.metTog=mb; // drops the old click-to-toggle
  mb.dataset.pop='met';wirePop(mb);
  const metPop=LY.met.querySelector('#pop-met');metPop.classList.add('pop-play','pop-metro');
  metPop.querySelector('.pop-cap').textContent='Metronome';
  const rate=metPop.querySelector('#segMetRate');rate.style.marginBottom='0';
  rate.parentNode.insertBefore(lyBlock('Rate',rate),metPop.querySelector('#metMore'));
  metPop.addEventListener('click',e=>e.stopPropagation());
  scroll.append(sideSec('Groove',true,groovePanel()),sideSec('Practice',false,practicePanels(false)),libSec);
  const main=lq('.main');
  playSplit();
  playbar(main);
  // the playbar's left end: show the sidebar (when it's folded away)
  const left=lq('.ly-playbar').firstElementChild;left.className='ly-pb-left';
  const open=mk('button','aa-icon-btn ly-side-open',ico('sidebar-simple'));open.type='button';open.dataset.variant='ghost';open.title='Show the sidebar';
  const hide=mk('button','aa-icon-btn ly-side-hide',ico('sidebar-simple'));hide.type='button';hide.dataset.variant='ghost';hide.title='Hide the sidebar';
  lq('.ly-side-head').insertBefore(hide,lq('.ly-side-head').lastChild);
  const setSide=off=>{document.body.classList.toggle('side-off',off);try{localStorage.setItem('ritmo.sideOff',off?'1':'')}catch(e){}
    if(typeof alignNotation==='function') requestAnimationFrame(alignNotation)};
  // on a phone the sidebar is a drawer over the page instead
  const phone=()=>matchMedia('(max-width:900px)').matches;
  const drawer=on=>{document.body.classList.toggle('side-m',on);if(on) closePops(null)};
  const scrim=mk('div','ly-scrim');document.body.appendChild(scrim);scrim.addEventListener('click',()=>drawer(false));
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('side-m')) drawer(false)});
  open.addEventListener('click',()=>phone()?drawer(true):setSide(false));
  hide.addEventListener('click',()=>phone()?drawer(false):setSide(true));
  open.setAttribute('aria-label','Show the sidebar');hide.setAttribute('aria-label','Hide the sidebar');
  let off=false;try{off=localStorage.getItem('ritmo.sideOff')==='1'}catch(e){}
  if(off) document.body.classList.add('side-off');
  left.append(open);
  viewSwitch(left); // Groove · Sheet
  const mxC=lq('#mixCtrl');mxC.classList.remove('m-hide');
  trayBtn(lq('#mixBtn'),'sliders-horizontal','Mixer',{caret:false});
  lq('.ly-playbar .ly-tempo').append(mk('span','ly-cap-sep'),mxC);
  phoneMore(); // phones: everything but Play and tempo goes under ⋯
  // the song's sections: a row of cards under the grid, each one edited on itself
  songStrip(main);
  try{if(localStorage.getItem(SONG_OFF_KEY)==='1') document.body.classList.add('song-off')}catch(e){}
  renderNotation(); // in the view picked (Groove's card or the whole Sheet), now that the sections are set up
  // the ⋯ menu's library is now the sidebar
  const l2=lq('#sec-library'),cap=l2.previousElementSibling,div=cap&&cap.previousElementSibling;
  [l2,cap,div].forEach(n=>n&&n.classList.add('ly-gone'));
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
  setBpm(g.bpm);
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
  const head=mk('div','ly-lib-head','<span>Library</span>');
  LY.save=mk('button','ly-ib ly-save',ico('bookmark-simple')+'<span>Save</span>');LY.save.type='button';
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
    const m=mk('button','ly-card-more',ico('dots-three'));m.type='button';m.title='More';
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

/* ─── D · the song strip ─── the song's sections (Verse, Chorus…) in the order
   you play them, as small sheets in a row above the playbar. The grid edits the
   section that's selected: every edit is saved into it. Click another to edit that.
   Saved in localStorage 'ritmo.song'. */
const SONG_KEY='ritmo.song',SEC_NAMES=['Verse','Chorus','Bridge','Outro'];
let SONG=null;
const grooveOnly=()=>{const g=grooveNow();delete g.nm;delete g.au;return g};
function storeSong(){try{localStorage.setItem(SONG_KEY,JSON.stringify(SONG))}catch(e){}}
function songStrip(parent){
  try{SONG=JSON.parse(localStorage.getItem(SONG_KEY)||'null')}catch(e){SONG=null}
  if(!SONG||!SONG.sections||!SONG.sections.length) SONG={active:0,sections:[{id:'s1',nm:'Verse',g:grooveOnly()}]};
  SONG.active=Math.min(SONG.active||0,SONG.sections.length-1);
  const strip=mk('div','ly-song');parent.appendChild(strip);
  LY.song=strip;
  openSection(SONG.active,true);
  // every edit lands in the selected section
  // Groove view: the sheet shows the picked section. Sheet view: every section, in order
  const _rn=renderNotation;renderNotation=function(){
    const sh=sheetView();sh?renderSheet():_rn();
    // Groove: a small card that hugs the music, not a whole page (permutations are a page of their own)
    document.body.classList.toggle('groove-card',!sh&&!permActive());
    songCommitSoon()};
  // (the title and author fields were wired to the original renderNotation: redraw the whole sheet too)
  ['#titleIn','#authorIn'].forEach(q=>lq(q).addEventListener('input',()=>{if(sheetView()) renderSheet()}));
  // tempo and swing don't redraw the notation: save those too
  const _sb=setBpm;setBpm=function(v){_sb(v);songCommitSoon()};
  LY.swingR.addEventListener('input',songCommitSoon); // (not lq: in D it isn't on the page yet)
}
/* ─── Groove / Sheet ─── what the sheet of paper shows: just the section you're
   editing (Groove), or the whole song, every section in order under its name
   (Sheet). Copy image takes what's shown. localStorage 'ritmo.view'. */
const VIEW_KEY='ritmo.view';
function sheetView(){return LY.view==='sheet'&&!!SONG&&!permActive()} // Sections on/off only shows or hides the cards, never the sheet
function viewSwitch(parent){
  try{LY.view=localStorage.getItem(VIEW_KEY)==='sheet'?'sheet':'groove'}catch(e){LY.view='groove'}
  const seg=mk('div','seg ly-view');seg.setAttribute('role','group');seg.setAttribute('aria-label','Show on the sheet');
  [['groove','Groove','Just the section you’re editing'],['sheet','Sheet','Every section, in order']].forEach(([v,lbl,tip])=>{
    const b=mk('button','seg-b',LAYOUT==='e'?ico(v==='sheet'?'file-text':'groove'):lbl);b.type='button';b.dataset.v=v;b.title=tip;
    b.addEventListener('click',()=>setView(v));seg.appendChild(b)});
  parent.appendChild(seg);LY.viewSeg=seg;refView();
  // phones: the playbar has no room for it; it's Sheet view in the ⋯ menu (phoneMore)
}
function setView(v){LY.view=v;try{localStorage.setItem(VIEW_KEY,v)}catch(e){}refView();renderNotation()}
function refView(){
  if(!LY.viewSeg) return;
  LY.viewSeg.querySelectorAll('.seg-b').forEach(b=>{const on=b.dataset.v===LY.view;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))});
  if(LY.viewBtn){const on=LY.view==='sheet';LY.viewBtn.classList.toggle('lit',on);LY.viewBtn.setAttribute('aria-pressed',String(on))}
}
// One section's ABC, from its saved groove: S is swapped to it just for the engine call
function sectionABC(g,width){
  const keys=['tsNum','tsDen','div','measures','swing','bpm','pattern','showStick','showToms'],keep={};
  keys.forEach(k=>keep[k]=S[k]);
  try{
    const [n,d]=g.ts.split('-').map(Number);
    Object.assign(S,{tsNum:n,tsDen:d,div:g.div,measures:g.measures||1,swing:g.swing||0,bpm:g.bpm,showStick:!!g.stick,showToms:!!g.toms,pattern:{}});
    INSTS.forEach(x=>{S.pattern[x.id]=(g.p[x.id]||[]).slice()});
    return sheetABC(width);
  }finally{Object.assign(S,keep)}
}
// The groove in S as ABC for the sheet: the whole width of the paper, two measures a line if they fit
function sheetABC(width){
  const mpl=spm()>=32?1:(40+2*480<=width?2:1);
  return joinMeasureLines(grooveABC(GU.getGrooveDataFromUrlString(stateToGrooveUrl()),width),mpl);
}
function renderSheet(){
  const area=document.getElementById('notArea');
  try{
    const w=Math.round(notationAvail());
    area.innerHTML='';
    SONG.sections.forEach((sec,i)=>{
      const on=i===SONG.active;
      let abc=on?sheetABC(w):sectionABC(sec.g,w);
      // the title and author once, on top; then each section under its name
      if(i>0) abc=abc.replace(/^T:.*$/m,'T:').replace(/^C:.*\n(%%musicspace.*\n)?/m,'');
      else abc=titleSpace(abc);
      // section names (Settings): each section under its name, or one long piece of music
      if(secNames()){
        if(i) abc=abc.replace(/^K:/m,'%%topspace 16px\nK:');
        abc=abc.replace(/^K:.*$/m,k=>k+'\n%%text '+sec.nm.replace(/[\n\r]/g,' '));
      }else if(i){
        abc=abc.replace(/^K:/m,'%%topspace 0\nK:');
        // one long piece: the time signature only where it changes
        if(SONG.sections[i-1].g.ts===(on?S.tsNum+'-'+S.tsDen:sec.g.ts)) abc=abc.replace(/^M:.*$/m,'M:none');
      }
      let svg=staffLines(GU.renderABCtoSVG(abc).svg);
      // the playing note is only lit in the section on the grid (it's the one that plays)
      if(!on) svg=svg.replace(/id="abcNoteNum_/g,'data-n="');
      const box=mk('div','sheet-sec'+(on?' on':''),svg);box.title=on?'':'Edit '+sec.nm;
      box.addEventListener('click',()=>{if(SONG.active!==i) openSection(i)});
      area.appendChild(box);
    });
    alignNotation();
  }catch(e){area.innerHTML='<div style="color:#b00;padding:8px;font-size:12px">notation error: '+(e&&e.message||e)+'</div>';}
}
const SEC_NAMES_KEY='ritmo.secNames';
function secNames(){try{return localStorage.getItem(SEC_NAMES_KEY)!=='0'}catch(e){return true}}
function songCommitSoon(){clearTimeout(LY.songT);LY.songT=setTimeout(songCommit,120)}
function songCommit(){
  if(!SONG||LY.songLoading) return;
  const sec=SONG.sections[SONG.active],g=grooveOnly();
  if(JSON.stringify(g)===JSON.stringify(sec.g)) return;
  sec.g=g;storeSong();
  const card=LY.song.querySelectorAll('.ly-sc')[SONG.active];
  if(card) card.querySelector('.ly-sc-sheet').innerHTML=thumbSvg(g);
}
function openSection(i,first){
  if(!first) songCommit(); // on page load the grid holds the default groove, not this section's: don't save it over the section
  SONG.active=i;storeSong();
  const g=SONG.sections[i].g;
  LY.songLoading=true;
  if(!first||JSON.stringify(g)!==JSON.stringify(grooveOnly())){
    const [n,d]=g.ts.split('-').map(Number);S.tsNum=n;S.tsDen=d;S.div=g.div;S.measures=g.measures||1;S.swing=g.swing||0;
    setBpm(g.bpm);
    INSTS.forEach(x=>{S.pattern[x.id]=(g.p[x.id]||[]).slice()});resizePattern();
    S.showStick=!!g.stick;S.showToms=!!g.toms;
    undoStack=[];redoStack=[]; // undo stays inside one section
    syncAll();
  }
  LY.songLoading=false;
  renderSong();
}
function renderSong(){
  const L=LY.song;L.innerHTML='';
  const row=mk('div','ly-song-row');
  if(LAYOUT!=='e') L.appendChild(mk('div','ly-song-head',`<span class="ly-song-t">Song</span><span class="ly-song-n">${SONG.sections.length} section${SONG.sections.length>1?'s':''}</span>`));
  L.appendChild(row);
  const n=SONG.sections.length;
  SONG.sections.forEach((sec,i)=>{
    const on=i===SONG.active;
    const c=mk('div','ly-sc'+(on?' on':''));c.tabIndex=0;c.setAttribute('role','button');
    const top=mk('div','ly-sc-top');
    const nm=mk('span','ly-sc-nm',sec.nm);
    top.append(mk('span','ly-sc-i',String(i+1)),nm);
    if(secReps(sec)>1) top.appendChild(mk('span','ly-sc-rep','×'+secReps(sec)));
    const more=mk('button','ly-card-more ly-sc-more',ico('dots-three'));more.type='button';more.setAttribute('aria-label',sec.nm+' options');tip(more,'Section options','Rename, duplicate, move, delete');
    c.append(top,mk('div','ly-sc-sheet',thumbSvg(sec.g)),more);
    // a click picks the card; on the picked card, a click on its name renames it
    c.addEventListener('click',e=>{if(e.target.closest('.ly-sc-more')||nm.isContentEditable) return;
      if(i!==SONG.active) openSection(i); else if(e.target===nm) renameSection(nm,i)});
    c.addEventListener('keydown',e=>{if(nm.isContentEditable) return;if(e.key==='Enter'){e.preventDefault();openSection(i)}});
    if(!on) nm.addEventListener('dblclick',()=>renameSection(nm,i));
    more.addEventListener('click',e=>{e.stopPropagation();cardMenu(more,[
      ['Rename',()=>renameSection(nm,i)],
      ['Duplicate',()=>addSection(i,true)],
      ['Clear notes',()=>{if(i!==SONG.active) openSection(i);lq('#clearBtn').click()}],
      ...(i>0?[['Move left',()=>moveSection(i,-1)]]:[]),
      ...(i<n-1?[['Move right',()=>moveSection(i,1)]]:[]),
      // how many times it plays in a row (Practice mode plays the song in this order)
      '-',['Plays'],
      ...[[1,'Once'],[2,'2 times'],[3,'3 times'],[4,'4 times']].map(([r,lb])=>[`<span>${lb}</span>`+ico('check','rm-ck'),()=>setSecRep(i,r),'rm-chk'+(secReps(sec)===r?' on':'')]),
      ...(n>1?['-',['Delete',()=>deleteSection(i),'rm-danger']]:[])])});
    row.appendChild(c);
  });
  const add=mk('button','ly-sc-add',ico('plus')+'<span>Section</span>');add.type='button';tip(add,'Add section','Starts as a copy of the selected one');
  add.addEventListener('click',()=>addSection(SONG.active,false));
  row.appendChild(add);
  const cur=row.querySelector('.ly-sc.on');if(cur) cur.scrollIntoView({block:'nearest',inline:'nearest'});
  if(sheetView()) renderSheet(); // names, order and the picked section show on the sheet
}
function nextSecName(){const used=SONG.sections.map(s=>s.nm);return SEC_NAMES.find(n=>!used.includes(n))||'Section '+(SONG.sections.length+1)}
function addSection(from,dup){
  songCommit();
  const src=SONG.sections[from];
  const sec={id:'s'+Date.now().toString(36),nm:dup?src.nm+' 2':nextSecName(),g:JSON.parse(JSON.stringify(src.g))};
  SONG.sections.splice(from+1,0,sec);storeSong();openSection(from+1);
}
function setSecRep(i,r){const sec=SONG.sections[i];if(r>1) sec.rep=r; else delete sec.rep;storeSong();renderSong()}
function moveSection(i,d){
  const a=SONG.sections,[x]=a.splice(i,1);a.splice(i+d,0,x);
  if(SONG.active===i) SONG.active=i+d; else if(SONG.active===i+d) SONG.active=i;
  storeSong();renderSong();
}
function deleteSection(i){
  SONG.sections.splice(i,1);
  if(SONG.active===i){storeSong();openSection(Math.max(0,i-1));return}
  if(SONG.active>i) SONG.active--;
  storeSong();renderSong();
}
function renameSection(el,i){
  el.contentEditable='true';el.focus();
  const r=document.createRange();r.selectNodeContents(el);const s=getSelection();s.removeAllRanges();s.addRange(r);
  const done=keep=>{el.contentEditable='false';const v=el.textContent.trim();
    if(keep&&v) SONG.sections[i].nm=v;storeSong();renderSong()};
  el.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter'){e.preventDefault();el.blur()}if(e.key==='Escape'){el.textContent=SONG.sections[i].nm;el.blur()}});
  el.addEventListener('blur',()=>done(true),{once:true});
}

/* ─── settings: one small modal ─── Appearance (it used to be the ⋯ popover, which
   opened off a phone's screen). The earlier layouts stay in A–C's ⋯ and at ?layout=… */
function buildSettings(){
  const ov=mk('div','ly-modal-ov ly-set-ov');ov.hidden=true;
  const m=mk('div','ly-modal ly-settings');m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');m.setAttribute('aria-labelledby','lySetT');
  m.appendChild(mk('div','ly-modal-h','Settings'));m.firstChild.id='lySetT';
  const fld=(lbl,node)=>{const l=mk('div','ly-fld');l.append(mk('span','ly-fld-l',lbl),node);return l};
  // Appearance: the real System / Light / Dark control (wireTheme's listeners travel with it)
  const theme=lq('#segTheme'),cap=theme.previousElementSibling;
  if(cap&&cap.classList.contains('pop-cap')) cap.remove();
  const div=theme.nextElementSibling;if(div&&div.classList.contains('pop-div')) div.remove();
  m.appendChild(fld('Appearance',theme));
  // Theme: four small previews; Accent: round swatches (controls.js: PALETTES, ACCENTS)
  const cards=mk('div','th-cards');
  PALETTES.forEach(([v,lbl])=>{const b=mk('button','th-card','<span class="th-prev"><i></i></span>'+lbl);b.type='button';b.dataset.pref='palette';b.dataset.v=v;b.dataset.aaPalette=v; // the preview reads that palette's aa tokens
    b.addEventListener('click',()=>setThemePref('palette',v,'neutral'));cards.appendChild(b)});
  m.appendChild(fld('Theme',cards));
  const accs=mk('div','th-accs');
  ACCENTS.forEach(([v,lbl])=>{const b=mk('button','th-acc');b.type='button';b.title=lbl;b.setAttribute('aria-label',lbl+' accent');b.dataset.pref='accent';b.dataset.v=v;if(v!=='mono') b.dataset.aaAccent=v; // swatch = that aa accent
    b.addEventListener('click',()=>setThemePref('accent',v,'mono'));accs.appendChild(b)});
  m.appendChild(fld('Accent',accs));
  // Staff lines: 5 / 3 / 1 (notation.js: staffLines); the groove, the sheet, the cards, copy and print
  const stf=mk('div','seg st-seg aa-group');stf.id='segStaff';stf.dataset.variant='tray';
  const glyph=n=>'<svg class="st-ico" viewBox="0 0 16 12" aria-hidden="true">'+({5:[2,4,6,8,10],3:[2,6,10],1:[6]})[n].map(y=>`<path d="M1 ${y}h14"/>`).join('')+'</svg>';
  [['5','5 lines'],['3','3 lines'],['1','1 line']].forEach(([v,lbl])=>{const b=mk('button','seg-b aa-btn',glyph(v)+lbl);b.type='button';b.dataset.v=v;
    b.addEventListener('click',()=>{try{localStorage.setItem(STAFF_KEY,v)}catch(e){}refStaff();syncAll();if(LY.song) renderSong();if(typeof renderLibList==='function') renderLibList()});stf.appendChild(b)});
  const refStaff=()=>stf.querySelectorAll('.seg-b').forEach(b=>{const on=b.dataset.v===staffPref();segOn(b,on)});
  refStaff();
  m.appendChild(fld('Staff lines',stf));
  // Sheet view: section names over each section, or the song as one long piece
  const names=mk('div','seg aa-group');names.id='segSecNames';names.dataset.variant='tray';
  [['1','Shown'],['0','Hidden']].forEach(([v,lbl])=>{const b=mk('button','seg-b aa-btn',lbl);b.type='button';b.dataset.v=v;
    b.addEventListener('click',()=>{try{localStorage.setItem(SEC_NAMES_KEY,v)}catch(e){}refNames();if(sheetView()) renderSheet()});names.appendChild(b)});
  const refNames=()=>names.querySelectorAll('.seg-b').forEach(b=>{const on=(b.dataset.v==='1')===secNames();segOn(b,on)});
  refNames();
  const nf=fld('Section names on the sheet',names);nf.classList.add('ly-set-names');m.appendChild(nf);
  // Interface sounds: a quiet click on presses (app/uisound.js)
  const snd=mk('div','seg aa-group');snd.id='segUiSnd';snd.dataset.variant='tray';
  [['1','On'],['0','Off']].forEach(([v,lbl])=>{const b=mk('button','seg-b aa-btn',lbl);b.type='button';b.dataset.v=v;
    b.addEventListener('click',()=>{setUiSound(v==='1');refSnd()});snd.appendChild(b)});
  const refSnd=()=>snd.querySelectorAll('.seg-b').forEach(b=>{const on=(b.dataset.v==='1')===uiSoundOn();segOn(b,on)});
  refSnd();
  m.appendChild(fld('Interface sounds',snd));
  const done=mk('button','aa-btn ly-modal-done','Done');done.type='button';done.dataset.variant='primary';
  // About: who made it, and the Groove Scribe credit (app/about.js)
  const about=mk('button','ab-open',ico('info')+'About Ritmo');about.type='button';
  about.addEventListener('click',()=>openAbout());
  const foot=mk('div','ly-modal-f ly-set-f');foot.append(about,done);m.appendChild(foot);
  ov.appendChild(m);document.body.appendChild(ov);LY.settings=ov;
  // mark the saved theme and accent (now that the buttons are on the page)
  setThemePref('palette',themePref('palette','neutral'),'neutral');setThemePref('accent',themePref('accent','mono'),'mono');
  const close=()=>{ov.hidden=true;if(LY.gear&&LY.gear.offsetParent) LY.gear.focus()};
  done.addEventListener('click',close);
  ov.addEventListener('mousedown',e=>{if(e.target===ov)close()});
  ov.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();close()}});
}
function openSettings(){
  closePops(null);document.body.classList.remove('side-m'); // on a phone the drawer closes first
  LY.settings.hidden=false;
  (LY.settings.querySelector('.seg-b.on')||LY.settings.querySelector('button')).focus();
}

/* ─── score details: a small modal ─── */
function buildDetailsModal(){
  const t=lq('#titleIn'),a=lq('#authorIn');
  t.placeholder='Untitled groove';a.placeholder='Author';
  const ov=mk('div','ly-modal-ov');ov.hidden=true;
  const m=mk('div','ly-modal');m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');m.setAttribute('aria-labelledby','lyDetT');
  m.innerHTML='<div class="ly-modal-h" id="lyDetT">Score details</div><p class="ly-modal-p">Shown on the sheet and on the image you copy.</p>';
  const f=(lbl,inp)=>{const l=mk('label','ly-fld');l.appendChild(mk('span','ly-fld-l',lbl));l.appendChild(inp);return l};
  const done=mk('button','aa-btn ly-modal-done','Done');done.type='button';done.dataset.variant='primary';
  const foot=mk('div','ly-modal-f');foot.appendChild(done);
  m.append(f('Title',t),f('Author',a),foot);ov.appendChild(m);document.body.appendChild(ov);
  LY.modal=ov;
  const close=()=>{ov.hidden=true;syncMeta();LY.meta.focus()};
  done.addEventListener('click',close);
  ov.addEventListener('mousedown',e=>{if(e.target===ov)close()});
  ov.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'||(e.key==='Enter'&&e.target.tagName==='INPUT')){e.preventDefault();close()}}); // preventDefault: or the Enter also clicks the title button that gets focus, reopening this
  [t,a].forEach(i=>i.addEventListener('input',syncMeta));
}
function openDetails(){closePops(null);LY.modal.hidden=false;const t=lq('#titleIn');t.focus();t.select()}
function syncMeta(){
  if(!LY.meta) return;
  const t=lq('#titleIn').value.trim(),a=lq('#authorIn').value.trim();
  const tt=LY.meta.querySelector('.ly-meta-t'),aa=LY.meta.querySelector('.ly-meta-a');
  tt.textContent=t||'Untitled groove';tt.classList.toggle('ly-ph',!t);
  aa.textContent=a||'Add an author';aa.classList.toggle('ly-ph',!a);
}

/* ─── tooltips ─── every control in the bars says what it is: a name, a line on what
   it does, and its key. Names match the menus they open; state shows in the hint. */
function studioTips(){
  const q=s=>document.querySelector(s);
  const dyn=(el,fn)=>{if(!el) return;el._tip=fn;if(!el.getAttribute('aria-label')) el.setAttribute('aria-label',fn()[0]);el.dataset.tip='';el.removeAttribute('title')}; // the words are read when it shows
  dyn(q('#playBtn'),()=>[isPlaying?'Pause':'Play',isPlaying?'Stops and goes back to the start':(PR.countIn?'After a '+PR.countIn+'-bar count-in':''),'Space']);
  dyn(q('.ly-play-car'),()=>['Playback',(PR.countIn?'Count-in '+PR.countIn+(PR.countIn>1?' bars':' bar')+' · ':'')+(PR.loop?'Loops':'Plays once')]);
  tip(q('#bpmDn'),'Slower','−1 BPM');tip(q('#bpmUp'),'Faster','+1 BPM');
  tip(q('#bpmV'),'Tempo','Type a BPM, 40 to 240');
  dyn(LY.metTog,()=>['Metronome',(S.met==='off'?'Off':'On')+' · rate, sound and volume']);
  tip(q('#mixBtn'),'Mixer','Volume for each drum and the click');
  tip(q('#exportBtn'),'Share','Print, or export SVG, MIDI or video');
  tip(LY.pmo,'Practice mode','The song full screen, pass by pass','P');
  tip(q('#copyPngBtn'),'Copy image','Copies the notation, ready to paste');
  tip(LY.gear,'Settings','Theme, accent and staff lines');
  tip(LY.meta,'Title and author');
  tip(LY.save,'Save','Adds this groove to My grooves');
  document.querySelectorAll('.ly-side-open').forEach(b=>tip(b,'Show sidebar'));
  document.querySelectorAll('.ly-side-hide').forEach(b=>tip(b,'Hide sidebar'));
  document.querySelectorAll('.ly-view .seg-b').forEach(b=>b.dataset.v==='groove'?tip(b,'Groove','The section you’re editing'):tip(b,'Sheet','The whole song, in order'));
  dyn(q('#dockTab'),()=>gridHidden?['Show grid','Back to editing']:['Hide grid','More room for the notation']);
  tip(LY.undo,'Undo','','⌘Z');tip(LY.redo,'Redo','','⌘Y');
  tip(LY.gtStick,'Stickings','Show or hide the R and L row');
  tip(LY.gtToms,'Toms','Show or hide the tom rows');
  dyn(LY.gtSec,()=>songOff()?['Show sections','The song’s parts, under the grid']:['Hide sections','More room for the grid']);
  const clr=q('#gridTools .gt-end .gt-b');tip(clr,'Clear','Removes every note in this section');
  tip(q('#addMeasBtn'),'Add measure');
}

/* ─── phones: a calm playbar ─── ☰ · ▶ − 80 + · ⋯  (Arturo, 2026-12-06: seven icons was too much).
   The ⋯ lists what the bar holds on desktop; each row opens that same popover as a card. */
function phoneMore(){
  const wrap=mk('div','tb-ctrl ly-pbmore');
  const btn=mk('button','ly-ib ly-icon',ico('dots-three'));btn.type='button';btn.id='pbMoreBtn';btn.dataset.pop='pbmore';
  const pop=mk('div','pop pop-menu pop-pbmore');pop.id='pop-pbmore';
  const list=mk('div','pop-acts');pop.appendChild(list);
  const openPop=id=>{closePops(id);const p=document.getElementById('pop-'+id);p.classList.add('open');keepInView(p)};
  const rows=[
    ['practice','Practice mode',null,()=>{closePops(null);openPracticeMode()}],
    ['repeat','Playback',()=>PR.loop?'Loops':'Plays once',()=>openPop('play')],
    ['metronome','Metronome',()=>S.met==='off'?'Off':'On',()=>openPop('met')],
    ['sliders-horizontal','Mixer',null,()=>openPop('mix')],
    ['export','Share',null,()=>openPop('export')],
    ['copy','Copy image',null,()=>{closePops(null);lq('#copyPngBtn').click()}],
    ['file-text','Sheet view',()=>LY.view==='sheet'?'On':'Off',()=>{setView(LY.view==='sheet'?'groove':'sheet');refresh()}],
  ];
  const refresh=()=>list.querySelectorAll('.pb-st').forEach((el,i)=>{const f=rows.filter(r=>r[2])[i][2];el.textContent=f()});
  rows.forEach(([ic,lb,st,fn])=>{
    const b=mk('button','pop-act pb-row',ico(ic)+`<span class="pb-lb">${lb}</span>`+(st?'<span class="pb-st"></span>':'')+(lb==='Copy image'||lb==='Sheet view'||lb==='Practice mode'?'':ico('caret-right','pb-car')));
    if(lb==='Sheet view') b.classList.add('pb-view'); // hidden with the sections off or permutations on
    b.type='button';b.addEventListener('click',e=>{e.stopPropagation();fn()});list.appendChild(b)});
  btn.addEventListener('click',refresh);
  wirePop(btn);
  wrap.append(btn,pop);
  lq('.ly-playbar .ly-out').appendChild(wrap);
}
