// Ritmo — Learn: a full page (the menu's Learn, or Settings › Learn) with every feature, grouped by what you want to do.
// Search finds one, a click closes the page and shows where it is. Then the keyboard shortcuts.

const LEARN_MAC=/Mac|iPhone|iPad/.test(navigator.platform||navigator.userAgent);
const LEARN_MOD=LEARN_MAC?'⌘':'Ctrl';
// Everything Ritmo does, by what you want to do (Arturo, 2026-12-30: "so many features that I've lost track of everything").
// Each group: [icon, name, rows]; each row: [name, one line, where it is, keys, more words the search finds].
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
      ['Accents and ghosts',t('Right-click','Hold')+' a cell. Cross stick, buzz, open hi-hat, crash and hi-hat foot are there too.',()=>{lnGrid();const c=lq('#gridWrap .g-row[data-inst="snare"] .cell'),r=c.getBoundingClientRect();showCtx({clientX:r.right+6,clientY:r.top},'snare',0);learnShow('#ctx')},null,'articulation rim bell cymbal'],
      ['Fill a whole row',`${click} its name: all on, downbeats, upbeats, all ghosts…`,()=>{lnGrid();learnShow('#gridWrap .g-row[data-inst="snare"] .g-row-lbl')},null,'preset'],
      ['Hi-hat to ride',`${click} HH to change the whole row to ride, bell or crash.`,()=>{lnGrid();learnShow('#gridWrap .g-row[data-inst="hihat"] .g-row-lbl')},null,'cymbal change all'],
      ['Time signature','2 to 15 beats, over 4, 8 or 16.',()=>{lnGrid();lnPop('groove')()},null,'meter odd 7/8 6/8'],
      ['Triplets and swing','And the grid itself: 1/8, 1/16 or 1/32.',()=>{lnGrid();lnPop('feel')()},null,'feel shuffle subdivision 32nds 16ths'],
      ['Toms','Adds a hi tom and a lo tom row.',lnRow(()=>LY.gtToms,'Toms')],
      ['Stickings',`An R and L row. ${click} its name to alternate them.`,lnRow(()=>LY.gtStick,'Stickings'),null,'hands right left'],
      ['Measures','+ adds a copy of the last one. ✕ removes one.',()=>{lnGrid();learnShow('#addMeasBtn')},null,'add remove bar duplicate'],
      ['Several grooves','Keep more than one on the same sheet.',()=>grooveMode()==='several'?learnShow('.sp-pick'):lnSet('Grooves')(),null,'multiple piece'],
      ['Title and author','Type them at the top of the paper.',()=>learnShow('.sheet-meta'),null,'name'],
      ['Undo and redo','Also while it plays.',()=>{lnGrid();learnShow(LY.undo)},[LEARN_MOD,'Z']],
      ['Clear','Every note, or just the measure you’re looping.',()=>{lnGrid();learnShow('.gt-end .gt-b')},null,'delete erase'],
      ['Hide the grid','More room for the sheet.',()=>learnShow('#dockTab'),null,'fold'],
    ]],
    ['circle-dot','Play it in',[
      ['Drum pads',t('Play them with the mouse or your keyboard.','Play them with your fingers.'),lnPads('.rec-pads'),null,'finger drumming'],
      ['Record','Writes what you play. Each loop adds to the last.',lnPads('.rec-b'),['Enter'],'live input quantize count-in overdub'],
      ['16ths and triplets','Play them and the grid follows.',lnPads('.rec-pads'),null,'quantize'],
      ['Move the playhead','Drag along the timeline over the pads.',lnPads('.rec-strip'),null,'scrub'],
      ['Start over','Drops the take while you record.',lnPads('.rec-b'),['Backspace'],'take'],
    ]],
    ['play','Listen',[
      ['Play and pause','It loops, and you can keep editing.',()=>learnShow('#playBtn'),['Space'],'stop'],
      ['Back to the start','With the pads open, Enter records instead.',()=>learnShow('#playBtn'),['Enter'],'rewind restart'],
      ['Loop a measure',`With two or more, ${t('click','tap')} its name over the grid.`,()=>{lnGrid();learnShow(lq('#gridWrap .rs-m')?'#gridWrap .rs-m':'#addMeasBtn')},null,'bar repeat section'],
      ['Tempo',t('Type it, step it, or tap the beat on Tap.','Type it, or step it up and down.'),()=>learnShow('.ly-bpm'),null,'bpm speed'],
      ['Metronome','Its rate, sound, volume and accent on beat 1.',lnPop('met'),null,'click count accent'],
      ['Mixer','Volume and mute for each drum and the click.',lnPop('mix'),null,'level'],
      ['Drum sound','Default, Punchy, Room or Warm.',lnPop('mix','.mix-sound'),null,'preset eq reverb'],
    ]],
    ['practice','Practice',[
      ['Practice mode','The groove full screen, away from the controls.',lnPmo(),['P'],'fullscreen'],
      ['Loop','Choose the first and last measure, and how many times.',lnPmo('practice','.pmo-ss[data-s="loop"]'),null,'repeat'],
      ['Speed trainer','Speeds up a few BPM every few loops.',lnPmo('practice','.pmo-ss[data-s="trainer"]'),null,'faster bpm'],
      ['Permutations','Moves the kick or snare through every variation, in 4/4.',lnPmo('practice','.pmo-modes'),null,'exercise variations'],
      ['Count-in and click','None, one or two bars before you start.',lnPmo('settings','.pmo-ss[data-s="click"]'),null,'metronome'],
      ['How it scrolls','Down or sideways, 1 to 4 measures per line.',lnPmo('settings','.pmo-ss[data-s="view"]'),null,'view direction dim'],
    ]],
    ['audio-lines','Transcribe a song',[
      ['Open a recording','Audio or video. You write the drums by ear.',lnTx,null,'mp3 import upload'],
      ['Tag grooves and fills','Mark where each one starts.',lnTx,['G','/','F'],'section'],
      ['Slow it down','75% or 50% speed, at the same pitch.',lnTx,null,'speed tempo'],
      ['Compare','Hear the song, your drums, or both.',lnTx,null,'listen'],
      ['Full sheet','Every part in order as one chart, to copy, print or save.',lnTx,null,'song chart score'],
    ]],
    ['share','Share',[
      ['Copy image','Paste the notation anywhere.',lnShare('#copyPngBtn'),null,'png figma clipboard'],
      ['Print','Only the sheet, on paper or as a PDF.',lnShare('#printBtn'),null,'pdf'],
      ['Download SVG','The notation as vectors.',lnShare('#dlBtn'),null,'figma'],
      ['Export MIDI','For your DAW, with your own drum map.',lnShare('#midiBtn'),null,'logic ableton'],
      ['Export audio','A WAV of the groove, with handles to cut it.',lnShare('#audioBtn'),null,'loop sample trim'],
      ['Record video','Vertical, square or wide, on any background.',lnShare('#videoBtn'),null,'mp4 instagram reels tiktok youtube'],
    ]],
    ['library','Library and settings',[
      ['Save a groove','With its tempo and title.',lnPop('lib','#pop-lib .ly-save'),null,'my grooves'],
      ['Example grooves','Rock, funk and world grooves to start from.',lnPop('lib'),null,'library presets'],
      ['Light and dark','The paper stays white in both.',lnSet('Appearance'),null,'appearance mode'],
      ['Theme and accent','Four themes and six accent colors.',lnSet('Theme'),null,'color palette'],
      ['Staff lines','Five, three, or one line for a single drum.',lnSet('Staff lines'),null,'snare notation'],
      ['Interface sounds','The small click when you press things.',lnSet('Interface sounds'),null,'ui mute'],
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

const LN_SHORT={'Transcribe a song':'Transcribe','Library and settings':'Library, settings','Keyboard shortcuts':'Shortcuts'}; // the jump links
let LEARN=null;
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
  const h1=mk('h1','ln-h1','Learn');h1.id='lnT';main.appendChild(h1);
  const top=mk('div','ln-top');main.appendChild(top);
  const lede=mk('p','ln-lede','Everything Ritmo can do. Pick one and Ritmo shows you where it is. ');
  const tour=mk('button','ln-tour','Take the tour');tour.type='button';
  tour.addEventListener('click',()=>{close();openOnboarding()});const nw=mk('span','ln-new','New here? ');nw.append(tour);lede.append(nw);
  const find=mk('label','aa-field ln-find',ico('search')+'<input class="aa-input" type="search" placeholder="Find a feature" aria-label="Find a feature" autocomplete="off" spellcheck="false">');
  const q=find.querySelector('input'),jump=mk('nav','ln-jump');jump.setAttribute('aria-label','Jump to');
  top.append(lede,find,jump);
  const secs=[],kbs=keys=>{const kb=mk('span','ln-kb');keys.forEach(k=>kb.appendChild(k==='/'?mk('span','ln-or','or'):mk('kbd','',k)));return kb};
  // rows: [element, the words the search looks in]
  const sec=(icon,title,touch)=>{
    const s=mk('section','ln-sec'+(touch===false?' ln-mouse':''));s.appendChild(mk('h2','ln-h',ico(icon,'ln-i')+title));main.appendChild(s);
    const b=mk('button','ln-j',LN_SHORT[title]||title);b.type='button';if(touch===false) b.classList.add('ln-mouse');
    b.addEventListener('click',()=>s.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'}));jump.appendChild(b);
    const o={s,rows:[]};secs.push(o);return o};
  learnFeatures().forEach(([icon,title,rows])=>{
    const o=sec(icon,title),list=mk('div','ln-list');o.s.appendChild(list);
    rows.forEach(([name,line,go,keys,more])=>{
      const r=mk('button','ln-f');r.type='button';
      r.append(mk('span','ln-fn',name),mk('span','ln-fd',line));if(keys) r.append(kbs(keys));
      r.insertAdjacentHTML('beforeend',ico('chevron-right','ln-c'));
      // after this click is over, or it would close the popover it opens
      r.addEventListener('click',()=>{close();setTimeout(go,60)});
      list.appendChild(r);o.rows.push([r,[title,name,line,more||''].join(' ')])})});
  // Shortcuts (not on touch screens)
  const ks=sec('keyboard','Keyboard shortcuts',false);
  LEARN_KEYS.forEach(([grp,rows])=>{
    const g=mk('div','ln-kg');g.appendChild(mk('h3','ln-g',grp));ks.s.appendChild(g);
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
      o.s.hidden=!n;if(n&&o.s.offsetParent) any=true});
    jump.hidden=!!ws.length;none.hidden=any;if(!any) none.textContent=`Nothing found for “${q.value.trim()}”.`;
  };
  q.addEventListener('input',filter);
  LEARN={pg,reset(){q.value='';filter()}};
  // leaving goes back to the app, not to Settings: it's a page of its own
  const close=()=>{pg.hidden=true;if(LY.settings) LY.settings.hidden=true;menuFocus({focusVisible:false})};
  back.addEventListener('click',close);
  pg.addEventListener('keydown',e=>{e.stopPropagation();
    if(e.key==='Escape'){e.preventDefault();if(q.value){LEARN.reset();q.focus()}else close()}
    else if(e.key==='/'&&e.target!==q){e.preventDefault();q.focus()}});
}
function openLearn(){
  if(!LEARN) buildLearn();
  closePops(null);
  if(LY.settings) LY.settings.hidden=true;
  LEARN.pg.hidden=false;LEARN.reset();LEARN.pg.scrollTop=0;LEARN.pg.focus();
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
