// Ritmo — Learn: a full page (the menu's Learn, or Settings › Learn) that shows how it's done: eight animated how-tos
// (howto.js), then every feature, folded by what you want to do. A click on a how-to plays it right there;
// each feature says where it is. Nothing jumps into the app but Take the tour.

const LEARN_MAC=/Mac|iPhone|iPad/.test(navigator.platform||navigator.userAgent);
const LEARN_MOD=LEARN_MAC?'⌘':'Ctrl';
// Everything Ritmo does, by what you want to do (Arturo, 2026-12-30: "so many features that I've lost track of everything").
// Each group: [icon, name, rows]; each row: [what to do, where or how, keys, more words the search finds].
// "Where" is a few words, {name} draws an icon. Nothing here leaves the page (Arturo: "I don't think going back into the app makes sense").
// A new feature needs a row here. t(a, b) picks the words for a mouse or a finger.
const learnTouch=()=>matchMedia('(hover:none)').matches;
const learnPhone=()=>matchMedia('(max-width:760px)').matches;
function learnFeatures(){
  const t=(a,b)=>learnTouch()?b:a,click=t('Click','Tap');
  const menu=learnPhone()?'{ellipsis} › ':'{menu} › ',pmo=menu+'Practice mode › {sliders-horizontal} › ',set=learnPhone()?'{settings} › ':menu+'Settings › ',more=learnPhone()?menu:'';
  return [
    ['grid-3x3','Write',[
      ['Add a note',click+' a cell'],
      ['Add accents and ghost notes',t('Right-click','Hold')+' a cell',null,'accents and ghosts articulation rim cross stick buzz open bell crash cymbal'],
      ['Fill a whole row at once',click+' SN, HH or KK',null,'preset downbeats upbeats'],
      ['Change the hi-hat to ride',click+' HH',null,'cymbal bell crash change all'],
      ['Change the time signature',click+' 4/4',null,'meter odd 7/8 6/8 beats'],
      ['Use triplets or swing',click+' 1/16',null,'triplets and swing feel shuffle subdivision 32nds 16ths'],
      ['Add toms',more+'{toms} Toms'],
      ['Add stickings',more+'{hand} Stickings',null,'hands right left'],
      ['Add or remove measures','{plus} after the last one',null,'add remove bar duplicate'],
      ['Keep several grooves on one sheet',set+'Grooves',null,'multiple piece'],
      ['Add a title and author','Type at the top of the paper',null,'name'],
      ['Undo and redo','{undo-2} {redo-2}',[LEARN_MOD,'Z']],
      ['Clear the notes','{trash-2} Clear',null,'delete erase'],
      ['Hide the grid','{chevron-down} over the grid',null,'fold'],
    ]],
    ['circle-dot','Play it in',[
      ['Play the drum pads',click+' Pads',null,'finger drumming'],
      ['Record what you play','Record, then play the pads',['Enter'],'live input quantize count-in overdub'],
      ['Record 16ths or triplets','Just play them',null,'16ths and triplets quantize'],
      ['Move the playhead','Drag the timeline over the pads',null,'scrub'],
      ['Start a take over','Start over, while recording',['Backspace'],'take'],
    ]],
    ['play','Listen',[
      ['Play and pause','{play}',['Space'],'stop'],
      ['Go back to the start',t('Press Enter','Needs a keyboard: Enter'),null,'rewind restart'],
      ['Loop a measure',click+' its name',null,'bar repeat section'],
      ['Change the tempo','{minus} BPM {plus}',null,'bpm speed tap'],
      ['Turn on the metronome','{metronome}',null,'click count accent'],
      ['Mix the drums','{sliders-horizontal}'+(learnPhone()?'':' Mixer'),null,'mixer level volume mute'],
      ['Change the drum sound','{sliders-horizontal} › Sound',null,'mixer preset eq reverb punchy room warm'],
    ]],
    ['practice','Practice',[
      ['Open practice mode',menu+'Practice mode',['P'],'fullscreen'],
      ['Loop part of the groove',pmo+'Loop',null,'repeat'],
      ['Speed up little by little',pmo+'Speed trainer',null,'faster bpm'],
      ['Practice permutations',pmo+'Permutations',null,'exercise variations'],
      ['Set the count-in and click',pmo+'Settings',null,'metronome'],
      ['Change how the music scrolls',pmo+'Settings',null,'view direction sideways dim'],
    ]],
    ['audio-lines','Transcribe a song',[
      ['Open a recording',menu+'Transcribe a song',null,'mp3 import upload audio video'],
      ['Tag grooves and fills','{plus} Groove, {plus} Fill',['G','/','F'],'section mark'],
      ['Slow it down','50%, 75%',null,'speed tempo pitch'],
      ['Hear your drums over the song','Song, Both, My drums',null,'compare listen'],
      ['Get the full sheet','{file-music} Full sheet',null,'song chart score'],
    ]],
    ['share','Share',[
      ['Copy the notation','{share} › Copy image',null,'png figma clipboard paste'],
      ['Print the sheet','{share} › Print',null,'pdf paper'],
      ['Download SVG','{share} › Download SVG',null,'figma vector'],
      ['Export MIDI','{share} › Export MIDI',null,'logic ableton daw'],
      ['Export audio','{share} › Export audio',null,'wav loop sample trim'],
      ['Record a video','{share} › Record video',null,'mp4 instagram reels tiktok youtube'],
    ]],
    ['library','Library and settings',[
      ['Save a groove',menu+'Library › Save',null,'my grooves'],
      ['Start from an example',menu+'Library',null,'example grooves presets rock funk world'],
      ['Switch light and dark',set+'Appearance',null,'mode'],
      ['Change the colors',set+'Theme',null,'accent color palette'],
      ['Change the staff lines',set+'Staff lines',null,'snare notation one three five'],
      ['Turn click sounds on or off',set+'Interface sounds',null,'ui mute'],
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
// The how-tos on top: [picture (howto.js), title, what to do]
function learnHowtos(){
  const t=(a,b)=>learnTouch()?b:a;
  return [
    ['write','Write a groove',t('Click','Tap')+' a cell to add a note.'],
    ['accent','Add accents and ghosts',t('Right-click','Hold')+' a cell and pick one.'],
    ['triplets','Switch to triplets',t('Click','Tap')+' 1/16, then Triplets.'],
    ['record','Play it in',t('Press Record and play the pads or your keys.','Press Record and tap the pads.')],
    ['loop','Loop one measure',t('Click','Tap')+' its name.'],
    ['practice','Build up speed','In practice mode, turn on Speed trainer.'],
    ['transcribe','Transcribe a song',t('Press G at each groove and F at each fill.','Tap + Groove at each groove, + Fill at each fill.')],
    ['share','Share it',t('Click','Tap')+' Share, then Copy image.'],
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
  // the how-tos: a picture that acts it out, and one line that says what to do (Arturo: less text, instructional)
  const hows=mk('div','ln-hows');main.appendChild(hows);
  const cards=learnHowtos().map(([kind,title,line])=>{
    const c=mk('button','ln-how');c.type='button';const st=mk('span','ht');st.setAttribute('aria-hidden','true');
    c.append(st,mk('span','ln-hn',title),mk('span','ln-hl',line));hows.appendChild(c);
    return {el:c,how:htMake(kind,st)}});
  const turns=htTurns(cards);
  // everything else, folded: a group opens to its features and where each one is
  const all=mk('div','ln-all');main.appendChild(all);
  const secs=[],kbs=keys=>{const kb=mk('span','ln-kb');keys.forEach(k=>kb.appendChild(k==='/'?mk('span','ln-or','or'):mk('kbd','',k)));return kb};
  const sec=(icon,title,mouse)=>{
    const s=mk('details','aa-collapse ln-sec'+(mouse?' ln-mouse':'')),h=mk('summary','ln-h',ico(icon,'ln-i')+title);s.appendChild(h);all.appendChild(s);
    const o={s,rows:[]};secs.push(o);return o};
  learnFeatures().forEach(([icon,title,rows])=>{
    const o=sec(icon,title),list=mk('div','ln-list');o.s.appendChild(list);
    rows.forEach(([name,where,keys,more])=>{
      const r=mk('div','ln-f'),w=mk('span','ln-w',where.replace(/\{([\w-]+)\}/g,(_,i)=>ico(i)));
      r.append(mk('span','ln-fn',name),w);if(keys) w.append(kbs(keys));
      list.appendChild(r);o.rows.push([r,[title,name,where.replace(/[{}]/g,' '),more||''].join(' ')])})});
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
