// Ritmo — Learn: a full page (the menu's Learn, or Settings › Learn) that shows how it's done: eight animated how-tos
// (howto.js), then every feature, folded by what you want to do. A click closes the page and shows where it is.

const LEARN_MAC=/Mac|iPhone|iPad/.test(navigator.platform||navigator.userAgent);
const LEARN_MOD=LEARN_MAC?'⌘':'Ctrl';
// Everything Ritmo does, by what you want to do (Arturo, 2026-12-30: "so many features that I've lost track of everything").
// Each group: [icon, name, rows]; each row: [what to do, how (only the search reads it), where it is, keys, more words the search finds].
// "Where it is" runs after the page closes: it opens the right place and rings the control (learnShow).
// A new feature needs a row here. t(a, b) picks the words for a mouse or a finger.
const learnTouch=()=>matchMedia('(hover:none)').matches;
const lnHas=(sel,text)=>()=>[...document.querySelectorAll(sel)].find(e=>e.textContent.includes(text));
const lnPop=(id,sel)=>()=>{popOpen(id);learnShow(sel||'#pop-'+id)};
// Stickings and Toms: in the grid's toolbar, or under ⋯ on a phone
const lnRow=(btn,name)=>()=>{lnGrid();if(btn().offsetParent) learnShow(btn());else{popOpen('pbmore');menuRefresh(lq('#pop-pbmore'));learnShow(lnHas('#pop-pbmore .pb-row',name))}};
const lnGrid=()=>{setPads(false);if(gridHidden) setGridHidden(false)};
const lnPads=sel=>()=>{setPads(true);learnShow(sel)};
const lnShare=sel=>()=>{popOpen('export');learnShow(sel)};
const lnSet=name=>()=>{openSettings();learnShow(lnHas('.ly-settings .st-row',name))};
// practice mode, with its panel open on a tab
const lnPmo=(tab,sel)=>()=>{openPracticeMode();if(!sel) return;pmoPop(true);
  PMO.el.querySelector(`.pmo-side [role="tab"][data-tab="${tab}"]`).click();const d=PMO.el.querySelector(sel);if(d&&d.tagName==='DETAILS') d.open=true;learnShow(sel)};
const lnTx=()=>openTranscribe();
function learnFeatures(){
  const t=(a,b)=>learnTouch()?b:a,click=t('Click','Tap');
  return [
    ['grid-3x3','Write',[
      ['Add a note',`${click} a cell. ${click} it again to take the note off.`,()=>{lnGrid();learnShow('#gridWrap .g-row[data-inst="snare"] .g-cells')}],
      ['Add accents and ghost notes',t('Right-click','Hold')+' a cell. Cross stick, buzz, open hi-hat, crash and hi-hat foot are there too.',()=>{lnGrid();const c=lq('#gridWrap .g-row[data-inst="snare"] .cell'),r=c.getBoundingClientRect();showCtx({clientX:r.right+6,clientY:r.top},'snare',0);learnShow('#ctx')},null,'accents and ghosts articulation rim bell cymbal'],
      ['Fill a whole row at once',`${click} its name: all on, downbeats, upbeats, all ghosts…`,()=>{lnGrid();learnShow('#gridWrap .g-row[data-inst="snare"] .g-row-lbl')},null,'preset'],
      ['Change the hi-hat to ride',`${click} HH to change the whole row to ride, bell or crash.`,()=>{lnGrid();learnShow('#gridWrap .g-row[data-inst="hihat"] .g-row-lbl')},null,'cymbal change all'],
      ['Change the time signature','2 to 15 beats, over 4, 8 or 16.',()=>{lnGrid();lnPop('groove')()},null,'meter odd 7/8 6/8'],
      ['Use triplets or swing','And the grid itself: 1/8, 1/16 or 1/32.',()=>{lnGrid();lnPop('feel')()},null,'triplets and swing feel shuffle subdivision 32nds 16ths'],
      ['Add toms','Adds a hi tom and a lo tom row.',lnRow(()=>LY.gtToms,'Toms')],
      ['Add stickings',`An R and L row. ${click} its name to alternate them.`,lnRow(()=>LY.gtStick,'Stickings'),null,'hands right left'],
      ['Add or remove measures','+ adds a copy of the last one. ✕ removes one.',()=>{lnGrid();learnShow('#addMeasBtn')},null,'add remove bar duplicate'],
      ['Keep several grooves on one sheet','Keep more than one on the same sheet.',()=>grooveMode()==='several'?learnShow('.sp-pick'):lnSet('Grooves')(),null,'multiple piece'],
      ['Add a title and author','Type them at the top of the paper.',()=>learnShow('.sheet-meta'),null,'name'],
      ['Undo and redo','Also while it plays.',()=>{lnGrid();learnShow(LY.undo)},[LEARN_MOD,'Z']],
      ['Clear the notes','Every note, or just the measure you’re looping.',()=>{lnGrid();learnShow('.gt-end .gt-b')},null,'delete erase'],
      ['Hide the grid','More room for the sheet.',()=>learnShow('#dockTab'),null,'fold'],
    ]],
    ['circle-dot','Play it in',[
      ['Play the drum pads',t('Play them with the mouse or your keyboard.','Play them with your fingers.'),lnPads('.rec-pads'),null,'finger drumming'],
      ['Record what you play','Writes what you play. Each loop adds to the last.',lnPads('.rec-b'),['Enter'],'live input quantize count-in overdub'],
      ['Record 16ths or triplets','Play them and the grid follows.',lnPads('.rec-pads'),null,'16ths and triplets quantize'],
      ['Move the playhead','Drag along the timeline over the pads.',lnPads('.rec-strip'),null,'scrub'],
      ['Start a take over','Drops the take while you record.',lnPads('.rec-b'),['Backspace'],'take'],
    ]],
    ['play','Listen',[
      ['Play and pause','It loops, and you can keep editing.',()=>learnShow('#playBtn'),['Space'],'stop'],
      ['Go back to the start','With the pads open, Enter records instead.',()=>learnShow('#playBtn'),['Enter'],'rewind restart'],
      ['Loop a measure',`With two or more, ${t('click','tap')} its name over the grid.`,()=>{lnGrid();if(lq('#gridWrap .rs-m')) learnShow('#gridWrap .rs-m');else{learnShow('#addMeasBtn');toast('Add a second measure first')}},null,'bar repeat section'],
      ['Change the tempo',t('Type it, step it, or tap the beat on Tap.','Type it, or step it up and down.'),()=>learnShow('.ly-bpm'),null,'bpm speed'],
      ['Turn on the metronome','Its rate, sound, volume and accent on beat 1.',lnPop('met'),null,'click count accent'],
      ['Mix the drums','Volume and mute for each drum and the click.',lnPop('mix'),null,'mixer level'],
      ['Change the drum sound','Default, Punchy, Room or Warm.',lnPop('mix','.mix-sound'),null,'preset eq reverb'],
    ]],
    ['practice','Practice',[
      ['Open practice mode','The groove full screen, away from the controls.',lnPmo(),['P'],'fullscreen'],
      ['Loop part of the groove','Choose the first and last measure, and how many times.',lnPmo('practice','.pmo-ss[data-s="loop"]'),null,'repeat'],
      ['Speed up little by little','Speeds up a few BPM every few loops.',lnPmo('practice','.pmo-ss[data-s="trainer"]'),null,'speed trainer faster bpm'],
      ['Practice permutations','Moves the kick or snare through every variation, in 4/4.',lnPmo('practice','.pmo-modes'),null,'exercise variations'],
      ['Set the count-in and click','None, one or two bars before you start.',lnPmo('settings','.pmo-ss[data-s="click"]'),null,'metronome'],
      ['Change how the music scrolls','Down or sideways, 1 to 4 measures per line.',lnPmo('settings','.pmo-ss[data-s="view"]'),null,'how it scrolls view direction dim'],
    ]],
    ['audio-lines','Transcribe a song',[
      ['Open a recording','Audio or video. You write the drums by ear.',lnTx,null,'mp3 import upload'],
      ['Tag grooves and fills','Mark where each one starts.',lnTx,['G','/','F'],'section'],
      ['Slow it down','75% or 50% speed, at the same pitch.',lnTx,null,'speed tempo'],
      ['Hear your drums over the song','Hear the song, your drums, or both.',lnTx,null,'compare listen'],
      ['Get the full sheet','Every part in order as one chart, to copy, print or save.',lnTx,null,'song chart score'],
    ]],
    ['share','Share',[
      ['Copy the notation','Paste the notation anywhere.',lnShare('#copyPngBtn'),null,'copy image png figma clipboard'],
      ['Print the sheet','Only the sheet, on paper or as a PDF.',lnShare('#printBtn'),null,'pdf'],
      ['Download SVG','The notation as vectors.',lnShare('#dlBtn'),null,'figma'],
      ['Export MIDI','For your DAW, with your own drum map.',lnShare('#midiBtn'),null,'logic ableton'],
      ['Export audio','A WAV of the groove, with handles to cut it.',lnShare('#audioBtn'),null,'loop sample trim'],
      ['Record a video','Vertical, square or wide, on any background.',lnShare('#videoBtn'),null,'mp4 instagram reels tiktok youtube'],
    ]],
    ['library','Library and settings',[
      ['Save a groove','With its tempo and title.',lnPop('lib','#pop-lib .ly-save'),null,'my grooves'],
      ['Start from an example','Rock, funk and world grooves to start from.',lnPop('lib'),null,'example grooves library presets'],
      ['Switch light and dark','The paper stays white in both.',lnSet('Appearance'),null,'appearance mode'],
      ['Change the colors','Four themes and six accent colors.',lnSet('Theme'),null,'theme and accent color palette'],
      ['Change the staff lines','Five, three, or one line for a single drum.',lnSet('Staff lines'),null,'snare notation'],
      ['Turn click sounds on or off','The small click when you press things.',lnSet('Interface sounds'),null,'interface sounds ui mute'],
    ]],
  ];
}
// shortcuts: [keys, what it does]; keys are split on spaces, "/" shows as "or"
const LEARN_KEYS=[
  ['Editor',[
    [['Space'],'Play or pause'],
    [['Enter'],'Back to the start'],
    [['P','/','F'],'Practice mode'],
    [[LEARN_MOD,'Z'],'Undo'],
    [[LEARN_MOD,'Y'],'Redo'],
  ]],
  ['Pads',[
    [['S','D','F','/','J','K','L'],'Ghost, snare, kick, hi-hat, open, ride'],
    [['W','E','R','/','U','I','O'],'Rim, accent, toms, crash, bell'],
    [['Enter'],'Record, or stop recording'],
    [['Backspace'],'Start the take over'],
    [['←','→'],'Loop the measure before or after'],
  ]],
  ['Transcribe a song',[
    [['G'],'Tag a groove at the playhead'],
    [['F'],'Tag a fill'],
    [['L'],'Loop the picked part'],
    [['Enter'],'Back to the start of the song, or of the loop'],
    [['←','→'],'Back or forward one bar'],
    [['Backspace'],'Delete the picked tag'],
  ]],
  ['Practice mode',[
    [['Space'],'Play or pause'],
    [['↑','↓'],'Tempo, 1 BPM (with Shift, 5)'],
    [['←','→'],'Where to start'],
    [['M'],'Click on or off'],
    [['Esc'],'Leave practice mode'],
  ]],
];

let LEARN=null;
// The how-tos on top: [picture (howto.js), title, what to do, the feature it opens]
function learnHowtos(){
  const t=(a,b)=>learnTouch()?b:a;
  return [
    ['write','Write a groove',t('Click','Tap')+' a cell to add a note.','Add a note'],
    ['accent','Add accents and ghosts',t('Right-click','Hold')+' a cell and pick one.','Add accents and ghost notes'],
    ['triplets','Switch to triplets',t('Click','Tap')+' 1/16, then Triplets.','Use triplets or swing'],
    ['record','Play it in',t('Press Record and play the pads or your keys.','Press Record and tap the pads.'),'Record what you play'],
    ['loop','Loop one measure',t('Click','Tap')+' its name.','Loop a measure'],
    ['practice','Build up speed','In practice mode, turn on Speed trainer.','Speed up little by little'],
    ['transcribe','Transcribe a song',t('Press G at each groove and F at each fill.','Tap + Groove at each groove, + Fill at each fill.'),'Open a recording'],
    ['share','Share it',t('Click','Tap')+' Share, then Copy image.','Copy the notation'],
  ];
}
// a full page over the app, like a docs site: a centered column (Arturo, 2026-12-21)
function buildLearn(){
  const pg=mk('div','ln-page');pg.hidden=true;pg.setAttribute('role','dialog');pg.setAttribute('aria-modal','true');pg.setAttribute('aria-labelledby','lnT');pg.tabIndex=-1;
  // a top bar like the app's own (Arturo: the floating X looked off); the way back sits where a docs site's
  // side navigation would be (Arturo: no side navigation, a back button instead)
  const bar=mk('div','ln-bar'),bin=mk('div','ln-bar-in');
  const crumb=mk('div','ln-crumb');crumb.append(mk('span','logo','Ritmo'));
  bin.append(crumb);bar.appendChild(bin);
  const wrap=mk('div','ln-wrap'),side=mk('div','ln-side'),main=mk('div','ln-main');
  const back=mk('button','ln-done',ico('arrow-left')+'Back');back.type='button';side.appendChild(back);
  const hd=mk('div','ln-hd'),h1=mk('h1','ln-h1','Learn');h1.id='lnT';
  const tour=mk('button','aa-btn ln-tour','Take the tour');tour.type='button';tour.dataset.variant='secondary';
  tour.addEventListener('click',()=>{close();openOnboarding()});hd.append(h1,tour);main.appendChild(hd);
  const find=mk('label','aa-field ln-find',ico('search')+'<input class="aa-input" type="search" placeholder="Find a feature" aria-label="Find a feature" autocomplete="off" spellcheck="false">');
  const q=find.querySelector('input');main.appendChild(find);
  // after this click is over, or it would close the popover it opens
  const goes={},leave=go=>{close();setTimeout(go,60)};
  const feats=learnFeatures();feats.forEach(([,,rows])=>rows.forEach(([name,,go])=>{goes[name]=go}));
  // the how-tos: a picture that acts it out, and one line that says what to do (Arturo: less text, instructional)
  const hows=mk('div','ln-hows');main.appendChild(hows);
  const cards=learnHowtos().map(([kind,title,line,feat])=>{
    const c=mk('button','ln-how');c.type='button';const st=mk('span','ht');st.setAttribute('aria-hidden','true');
    c.append(st,mk('span','ln-hn',title),mk('span','ln-hl',line));c.addEventListener('click',()=>leave(goes[feat]));hows.appendChild(c);
    return {el:c,how:htMake(kind,st)}});
  const turns=htTurns(cards);
  // everything else, folded: a group opens to its features, a feature shows where it is
  const all=mk('div','ln-all');main.appendChild(all);
  const secs=[],kbs=keys=>{const kb=mk('span','ln-kb');keys.forEach(k=>kb.appendChild(k==='/'?mk('span','ln-or','or'):mk('kbd','',k)));return kb};
  const sec=(icon,title,mouse)=>{
    const s=mk('details','aa-collapse ln-sec'+(mouse?' ln-mouse':'')),h=mk('summary','ln-h',ico(icon,'ln-i')+title);s.appendChild(h);all.appendChild(s);
    const o={s,rows:[]};secs.push(o);return o};
  feats.forEach(([icon,title,rows])=>{
    const o=sec(icon,title),list=mk('div','ln-list');o.s.appendChild(list);
    rows.forEach(([name,line,go,keys,more])=>{
      const r=mk('button','ln-f');r.type='button';r.append(mk('span','ln-fn',name));if(keys) r.append(kbs(keys));
      r.insertAdjacentHTML('beforeend',ico('chevron-right','ln-c'));
      r.addEventListener('click',()=>leave(go));
      list.appendChild(r);o.rows.push([r,[title,name,line,more||''].join(' ')])})});
  // Shortcuts (not on touch screens)
  const ks=sec('keyboard','Keyboard shortcuts',true),kb=mk('div','ln-kbody');ks.s.appendChild(kb);
  LEARN_KEYS.forEach(([grp,rows])=>{
    const g=mk('div','ln-kg');g.appendChild(mk('h3','ln-g',grp));kb.appendChild(g);
    const tb=mk('div','ln-kt');g.appendChild(tb);
    rows.forEach(([keys,what])=>{
      const r=mk('div','ln-k');r.append(mk('span','ln-kd',what),kbs(keys));tb.appendChild(r);
      ks.rows.push([r,['shortcut key',grp,what].join(' ')])})});
  const none=mk('p','ln-none');none.hidden=true;none.setAttribute('role','status');main.appendChild(none);
  wrap.append(side,main);pg.append(bar,wrap);document.body.appendChild(pg);
  // every word typed has to start a word of the row
  const norm=s=>s.toLowerCase().replace(/[’']/g,'');
  const filter=()=>{
    const ws=norm(q.value).split(/\s+/).filter(Boolean);let any=false;
    secs.forEach(o=>{let n=0;
      o.rows.forEach(([el,txt])=>{const words=' '+norm(txt).replace(/[^\p{L}\p{N}%/+]+/gu,' '),on=ws.every(w=>words.includes(' '+w));el.hidden=!on;if(on) n++});
      o.s.querySelectorAll('.ln-kg').forEach(g=>{g.hidden=!g.querySelector('.ln-k:not([hidden])')});
      o.s.hidden=!n;o.s.open=!!ws.length;if(n&&o.s.offsetParent) any=true});
    hows.hidden=!!ws.length;turns.go(!ws.length&&!pg.hidden);none.hidden=any;if(!any) none.textContent=`Nothing found for “${q.value.trim()}”.`;
  };
  q.addEventListener('input',filter);
  LEARN={pg,reset(){q.value='';filter()}};
  // leaving goes back to the app, not to Settings: it's a page of its own
  const close=()=>{pg.hidden=true;turns.go(false);if(LY.settings) LY.settings.hidden=true;menuFocus({focusVisible:false})};
  back.addEventListener('click',close);
  pg.addEventListener('keydown',e=>{e.stopPropagation();
    if(e.key==='Escape'){e.preventDefault();if(q.value){LEARN.reset();q.focus()}else close()}
    else if(e.key==='/'&&e.target!==q){e.preventDefault();q.focus()}});
}
function openLearn(){
  if(!LEARN) buildLearn();
  closePops(null);
  if(LY.settings) LY.settings.hidden=true;
  LEARN.pg.hidden=false;LEARN.reset(); // starts the how-tos
  LEARN.pg.scrollTop=0;LEARN.pg.focus();
}
// Ring a control for a moment, so you see where it is. It follows the control (panels slide in) and goes away on the next press.
let lnRing=null;
function learnShow(what){
  if(lnRing) lnRing();
  const get=()=>typeof what==='string'?document.querySelector(what):typeof what==='function'?what():what;
  const el=get();if(!el) return;
  el.scrollIntoView({block:'nearest',inline:'nearest'});
  const ring=mk('div','ln-ring');ring.setAttribute('aria-hidden','true');
  // in full screen only what's inside the full-screen element shows; practice mode uses the whole page, so body works
  document.body.appendChild(ring);
  let raf=0;const t0=performance.now();
  const end=()=>{cancelAnimationFrame(raf);ring.remove();lnRing=null;removeEventListener('pointerdown',end,true);removeEventListener('keydown',end,true)};
  const draw=()=>{const e=get(),r=e&&e.getBoundingClientRect();
    if(!r||!r.width||performance.now()-t0>3200) return end();
    const p=4,l=Math.max(2,r.left-p),y=Math.max(2,r.top-p);
    ring.style.cssText=`left:${l}px;top:${y}px;width:${Math.min(innerWidth-2,r.right+p)-l}px;height:${Math.min(innerHeight-2,r.bottom+p)-y}px`;raf=requestAnimationFrame(draw)};
  lnRing=end;draw();
  addEventListener('pointerdown',end,true);addEventListener('keydown',end,true);
}
