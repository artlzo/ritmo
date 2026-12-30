// Ritmo — Learn Ritmo: a small modal from Settings, between the settings and About.
// What Ritmo is for, what each part does, and the keyboard shortcuts. Plain and short (Arturo, 2026-12-21).

const LEARN_MAC=/Mac|iPhone|iPad/.test(navigator.platform||navigator.userAgent);
const LEARN_MOD=LEARN_MAC?'⌘':'Ctrl';
// what each part does: [icon, name, one line]
const LEARN_FEATURES=[
  ['grid-3x3','The grid','Click a cell to add a note. Right-click it (long-press on a phone) for accents, ghost notes and more. Click a row’s name to change the whole row, like hi-hat to ride.'],
  ['circle-dot','Pads','Press Record, beside Play, and play the groove on the pads or your keyboard. Hits land on the nearest grid step, the grid changes to 16ths or triplets when you play them, and each loop adds to the last. Click a measure’s name to loop and record only that one.'],
  ['play','Play','Loops the groove. Keep editing while it plays.'],
  ['share','Share','Print the sheet, download it as SVG, export MIDI or audio for your DAW, or record a video of it playing. Copy image is there too.'],
  ['practice','Practice mode','The groove full screen, with count-in, loop, speed trainer and permutations.'],
  ['audio-lines','Transcribe a song','Open a recording and tag where each groove and fill starts. Write what you hear part by part, slowed down if you like, and get the full sheet.'],
  ['library','Library','Save your grooves and start from examples.'],
];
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
// a full page over the app, like a docs site: a centered column, a list of sections on the left (Arturo, 2026-12-21)
function buildLearn(){
  const pg=mk('div','ln-page');pg.hidden=true;pg.setAttribute('role','dialog');pg.setAttribute('aria-modal','true');pg.setAttribute('aria-labelledby','lnT');pg.tabIndex=-1;
  // a top bar like the app's own (Arturo: the floating X looked off); the way back sits where a docs site's
  // side navigation would be (Arturo: no side navigation, a back button instead)
  const bar=mk('div','ln-bar'),bin=mk('div','ln-bar-in');
  const crumb=mk('div','ln-crumb');crumb.append(mk('span','logo','Ritmo'));
  bin.append(crumb);bar.appendChild(bin);
  const wrap=mk('div','ln-wrap'),side=mk('div','ln-side'),main=mk('div','ln-main');
  const back=mk('button','ln-done',ico('arrow-left')+'Back');back.type='button';side.appendChild(back);
  const sec=(id,title)=>{const s=mk('section','ln-sec');s.id='ln-'+id;s.appendChild(mk('h2','ln-h',title));main.appendChild(s);
    return s};
  const h1=mk('h1','ln-h1','Learn');h1.id='lnT';main.appendChild(h1);
  // what it's for: a lede under the title, then the three steps (hierarchy after the design system's Rules page)
  const ov=mk('section','ln-sec ln-ov');ov.id='ln-overview';main.appendChild(ov);
  ov.appendChild(mk('p','ln-lede','Ritmo is for writing drum grooves fast. Build the groove on the grid, hear it, then export it as sheet music, MIDI or video.'));
  const steps=mk('ol','ln-steps');
  [['Write','Click the grid to add notes.'],['Hear','Press Play. It loops while you edit.'],['Export','Share › print it, or save it as SVG, MIDI or video.']]
    .forEach(([n,d])=>{const li=mk('li','ln-step');li.append(mk('span','ln-sn',n),mk('span','ln-sd',d));steps.appendChild(li)});
  ov.appendChild(steps);
  const tour=mk('button','aa-btn ln-tour','Take the tour');tour.type='button';tour.dataset.variant='secondary';
  tour.addEventListener('click',()=>{close();openOnboarding()});ov.appendChild(tour);
  // How it works: what each part does
  const hw=sec('features','How it works');
  LEARN_FEATURES.forEach(([ic,name,line])=>{
    // the icon sits in a box as tall as the name's line, so they center on each other at any size
    const r=mk('div','ln-f'),hd=mk('div','ln-fh');hd.insertAdjacentHTML('beforeend',ico(ic,'ln-i'));hd.appendChild(mk('h3','ln-fn',name));
    r.append(hd,mk('p','ln-fd',line));hw.appendChild(r)});
  // Shortcuts
  const ks=sec('shortcuts','Keyboard shortcuts');
  LEARN_KEYS.forEach(([grp,rows])=>{
    ks.appendChild(mk('h3','ln-g',grp));
    const tb=mk('div','ln-kt');
    rows.forEach(([keys,what])=>{
      const r=mk('div','ln-k');r.appendChild(mk('span','ln-kd',what));
      const kb=mk('span','ln-kb');keys.forEach(k=>kb.appendChild(k==='/'?mk('span','ln-or','or'):mk('kbd','',k)));
      r.appendChild(kb);tb.appendChild(r)});
    ks.appendChild(tb)});
  wrap.append(side,main);pg.append(bar,wrap);document.body.appendChild(pg);
  LEARN={pg};
  // leaving goes back to the app, not to Settings: it's a page of its own
  const close=()=>{pg.hidden=true;if(LY.settings) LY.settings.hidden=true;menuFocus({focusVisible:false})};
  back.addEventListener('click',close);
  pg.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();close()}});
}
function openLearn(){
  if(!LEARN) buildLearn();
  if(LY.settings) LY.settings.hidden=true;
  LEARN.pg.hidden=false;LEARN.pg.scrollTop=0;LEARN.pg.focus();
}
