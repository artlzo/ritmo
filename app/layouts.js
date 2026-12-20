// Ritmo — the app's layout (2026-12-20, after Arturo: "all of the pieces are there, just not properly
// organized"). One groove, no sections, no sidebar. Everything moves the existing controls from
// index.html (their ids and listeners travel with them), so nothing is wired twice.
//
//   top bar   Ritmo · title and author  |  Play · − 80 BPM + · Tap · Metronome · Mixer · Practice mode
//             |  Library · Share · Settings
//             Library is a popover of saved and example grooves; Share holds Copy image,
//             Print, SVG, MIDI and video; Settings (the gear) is a small modal.
//   phones    top: Ritmo · title · Share · Settings; bottom: Play · − 80 + · Metronome · Mixer · ⋯
//   the grid  its own toolbar on top: fold | undo · redo | 4/4 · 1/16 | Stickings · Toms … Clear
//             (4/4 opens beats and note value; 1/16 opens grid, feel and swing)
//
// The groove on the grid is saved as you edit ('ritmo.groove'), so a reload keeps it.

const LAYOUT='e'; // mixer.js checks it

const lq=s=>document.querySelector(s);
function mk(tag,cls,html){const e=document.createElement(tag);if(cls)e.className=cls;if(html!=null)e.innerHTML=html;return e;}
// Icons: Lucide, drawn by aa-controls' icons.js (also ones added later). Ritmo's names are Lucide names,
// except these few Ritmo-only ones; a -fill name is drawn filled (play, pause only).
const ICO_AS={'play-fill':'play','pause-fill':'pause',groove:'music',practice:'monitor-play',toms:'drum'};
const ico=(n,cls)=>`<i data-icon="${ICO_AS[n]||n}"${/-fill$/.test(n)?' data-icon-fill':''}${cls?` class="${cls}"`:''} aria-hidden="true"></i>`;
const CARET=ico('chevron-down','ly-car');
const ctrlOf=sel=>lq(sel).closest('.tb-ctrl');

function wireLayouts(){
  document.body.classList.add('lay','lay-e','groove-card');
  restoreGroove();
  buildTopbar();
  gridExtras();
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
}
function saveGrooveSoon(){clearTimeout(LY.saveT2);LY.saveT2=setTimeout(()=>{try{localStorage.setItem(GROOVE_KEY,JSON.stringify(grooveNow()))}catch(e){}},150)}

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
  LY.meta=mk('button','ly-meta');LY.meta.type='button';
  LY.meta.innerHTML='<span class="ly-meta-txt"><span class="ly-meta-t"></span><span class="ly-meta-a"></span></span>';
  LY.meta.addEventListener('click',openDetails);
  buildDetailsModal();
  const left=mk('div','ly-pb-left');left.append(mk('span','logo','Ritmo'),LY.meta);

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

  // right: Practice mode · Library · Share · Settings
  const out=mk('div','ly-out');
  LY.pmo=mk('button','ly-ib ly-ghost ly-icon ly-pmo',ico('practice'));LY.pmo.type='button';LY.pmo.id='practiceBtn';
  LY.pmo.setAttribute('aria-label','Practice mode');LY.pmo.addEventListener('click',e=>{e.stopPropagation();openPracticeMode()});
  // Library: saved and example grooves, in a popover
  const libC=mk('div','tb-ctrl');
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
  [[cp,'copy','Copy image'],[lq('#printBtn'),'printer','Print'],[lq('#dlBtn'),'download','Download SVG'],[lq('#midiBtn'),'file-music','Export MIDI…'],[lq('#videoBtn'),'video','Record video…']]
    .forEach(([b,ic,lb])=>{b.innerHTML=ico(ic)+`<span>${lb}</span>`;b.classList.add('pop-ico')});
  cp.addEventListener('click',()=>closePops(null));
  acts.insertBefore(mk('div','pop-div'),cp.nextSibling);
  // Settings: the gear, last and quiet
  LY.gear=mk('button','ly-ib ly-ghost ly-icon',ico('settings'));LY.gear.type='button';LY.gear.id='settingsBtn';
  LY.gear.setAttribute('aria-label','Settings');LY.gear.setAttribute('aria-haspopup','dialog');
  LY.gear.addEventListener('click',e=>{e.stopPropagation();openSettings()});
  tray.append(LY.pmo); // practice mode sits with the transport: it's how you play along
  out.append(libC,ctrlOf('#exportBtn'),LY.gear);
  bar.append(left,LY.transport,out);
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
  if(LY.feelBtn) LY.feelBtn.textContent=subdivLabel()+(S.swing>0&&!/T/i.test(subdivLabel())?' swing':'');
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
    LY.undo.disabled=!undoStack.length;LY.redo.disabled=!redoStack.length;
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
  const stf=mk('div','seg st-seg');stf.id='segStaff';
  const glyph=n=>'<svg class="st-ico" viewBox="0 0 16 12" aria-hidden="true">'+({5:[2,4,6,8,10],3:[2,6,10],1:[6]})[n].map(y=>`<path d="M1 ${y}h14"/>`).join('')+'</svg>';
  [['5','5 lines'],['3','3 lines'],['1','1 line']].forEach(([v,lbl])=>{const b=mk('button','seg-b',glyph(v)+lbl);b.type='button';b.dataset.v=v;
    b.addEventListener('click',()=>{try{localStorage.setItem(STAFF_KEY,v)}catch(e){}refStaff();syncAll();if(typeof renderLibList==='function') renderLibList()});stf.appendChild(b)});
  const refStaff=()=>stf.querySelectorAll('.seg-b').forEach(b=>{const on=b.dataset.v===staffPref();b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))});
  refStaff();
  m.appendChild(fld('Staff lines',stf));
  // Interface sounds: a quiet click on presses (app/uisound.js)
  const snd=mk('div','seg');snd.id='segUiSnd';
  [['1','On'],['0','Off']].forEach(([v,lbl])=>{const b=mk('button','seg-b',lbl);b.type='button';b.dataset.v=v;
    b.addEventListener('click',()=>{setUiSound(v==='1');refSnd()});snd.appendChild(b)});
  const refSnd=()=>snd.querySelectorAll('.seg-b').forEach(b=>{const on=(b.dataset.v==='1')===uiSoundOn();b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))});
  refSnd();
  m.appendChild(fld('Interface sounds',snd));
  const done=mk('button','ly-primary ly-modal-done','Done');done.type='button';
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
  closePops(null);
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
  const done=mk('button','ly-primary ly-modal-done','Done');done.type='button';
  const foot=mk('div','ly-modal-f');foot.appendChild(done);
  m.append(f('Title',t),f('Author',a),foot);ov.appendChild(m);document.body.appendChild(ov);
  LY.modal=ov;
  const close=()=>{ov.hidden=true;syncMeta();if(LY.meta.offsetParent) LY.meta.focus()};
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
// A saved groove onto the grid (also the title and author, when it has them)
function applyGroove(g){
  const [n,d]=g.ts.split('-').map(Number);S.tsNum=n;S.tsDen=d;S.div=g.div;S.measures=g.measures||1;S.swing=g.swing||0;
  setBpm(g.bpm);
  INSTS.forEach(i=>{S.pattern[i.id]=(g.p[i.id]||[]).slice()});resizePattern();
  S.showStick=!!g.stick;S.showToms=!!g.toms;
  if(g.nm!=null) lq('#titleIn').value=g.nm;if(g.au!=null) lq('#authorIn').value=g.au;
  syncAll();
}

/* ─── tooltips ─── every control in the bars says what it is: a name, a line on what
   it does, and its key. Names match the menus they open; state shows in the hint. */
function studioTips(){
  const q=s=>document.querySelector(s);
  const dyn=(el,fn)=>{if(!el) return;el._tip=fn;if(!el.getAttribute('aria-label')) el.setAttribute('aria-label',fn()[0]);el.dataset.tip='';el.removeAttribute('title')}; // the words are read when it shows
  dyn(q('#playBtn'),()=>[isPlaying?'Pause':'Play',isPlaying?'Stops and goes back to the start':'Loops the groove','Space']);
  tip(q('#bpmDn'),'Slower','−1 BPM');tip(q('#bpmUp'),'Faster','+1 BPM');
  tip(q('#bpmV'),'Tempo','Type a BPM, 40 to 240');
  tip(LY.tap,'Tap tempo','Tap the beat a few times');
  tip(q('.ly-groove'),'Time signature','Beats and note value');
  tip(LY.feelBtn,'Grid and feel','Subdivision, triplets and swing');
  dyn(LY.metTog,()=>['Metronome',(S.met==='off'?'Off':'On')+' · rate, sound and volume']);
  tip(q('#mixBtn'),'Mixer','Volume for each drum and the click');
  tip(LY.pmo,'Practice mode','The groove full screen, with loop and speed trainer','P');
  tip(LY.libBtn,'Library','Your saved grooves and examples');
  tip(q('#exportBtn'),'Share and export','Copy image, print, SVG, MIDI or video');
  tip(LY.gear,'Settings','Theme, accent, staff lines and sounds');
  tip(LY.meta,'Title and author','Shown on the sheet and the copied image');
  tip(LY.save,'Save','Adds this groove to My grooves');
  dyn(q('#dockTab'),()=>gridHidden?['Show grid','Back to editing']:['Hide grid','More room for the notation']);
  tip(LY.undo,'Undo','','⌘Z');tip(LY.redo,'Redo','','⌘Y');
  tip(LY.gtStick,'Stickings','Show or hide the R and L row');
  tip(LY.gtToms,'Toms','Show or hide the tom rows');
  const clr=q('#gridTools .gt-end .gt-b');tip(clr,'Clear','Removes every note');
  tip(q('#addMeasBtn'),'Add measure');
}

/* ─── phones ─── the top bar keeps Ritmo, the title, Share and Settings; Play, tempo,
   metronome, mixer and ⋯ sit in a bar at the bottom, in reach of a thumb (Arturo, 2026-12-20).
   The ⋯ lists the rest; each row opens that same popover as a card. */
function phoneMore(){
  const wrap=mk('div','tb-ctrl ly-pbmore');
  const btn=mk('button','ly-ib ly-icon',ico('ellipsis'));btn.type='button';btn.id='pbMoreBtn';btn.dataset.pop='pbmore';btn.setAttribute('aria-label','More');
  const pop=mk('div','pop pop-menu pop-pbmore');pop.id='pop-pbmore';
  const list=mk('div','pop-acts');pop.appendChild(list);
  const openPop=id=>{closePops(id);const p=document.getElementById('pop-'+id);p.classList.add('open');keepInView(p)};
  const rows=[
    ['practice','Practice mode',null,()=>{closePops(null);openPracticeMode()},true],
    ['library','Library',null,()=>openPop('lib')],
    '-',
    ['pencil','Title and author',null,()=>{closePops(null);openDetails()},true],
  ];
  const refresh=()=>list.querySelectorAll('.pb-st').forEach(el=>{el.textContent=el._st()});
  rows.forEach(r=>{
    if(r==='-'){list.appendChild(mk('div','pop-div'));return}
    const [ic,lb,st,fn,noCar]=r;
    const b=mk('button','pop-act pb-row',ico(ic)+`<span class="pb-lb">${lb}</span>`+(st?'<span class="pb-st"></span>':'')+(noCar?'':ico('chevron-right','pb-car')));
    if(st) b.querySelector('.pb-st')._st=st;
    b.type='button';b.addEventListener('click',e=>{e.stopPropagation();fn()});list.appendChild(b)});
  btn.addEventListener('click',refresh);
  wirePop(btn);
  wrap.append(btn,pop);
  LY.transport.appendChild(wrap);
}
