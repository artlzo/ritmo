// Ritmo — Learn Ritmo: a small modal from Settings, between the settings and About.
// What Ritmo is for, what each part does, and the keyboard shortcuts. Plain and short (Arturo, 2026-12-21).

const LEARN_MAC=/Mac|iPhone|iPad/.test(navigator.platform||navigator.userAgent);
const LEARN_MOD=LEARN_MAC?'⌘':'Ctrl';
// what each part does: [icon, name, one line]
const LEARN_FEATURES=[
  ['grid-3x3','The grid','Click a cell to add a note. Right-click it (long-press on a phone) for accents, ghost notes and more. Click a row’s name to change the whole row, like hi-hat to ride.'],
  ['play','Play','Loops the groove. Keep editing while it plays.'],
  ['share','Share','Print the sheet, download it as SVG, export MIDI for your DAW, or record a video of it playing. Copy image is there too.'],
  ['practice','Practice mode','The groove full screen, with count-in, loop, speed trainer and permutations.'],
  ['library','Library','Save your grooves and start from examples.'],
];
// shortcuts: [keys, what it does]; keys are split on spaces, "/" shows as "or"
const LEARN_KEYS=[
  ['Editor',[
    [['Space'],'Play or stop'],
    [['P','/','F'],'Practice mode'],
    [[LEARN_MOD,'Z'],'Undo'],
    [[LEARN_MOD,'Y'],'Redo'],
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
  // a top bar like the app's own: Ritmo / Learn. No X and no back button (Arturo): "Ritmo" is the way back, and Esc
  const bar=mk('div','ln-bar'),bin=mk('div','ln-bar-in');
  const crumb=mk('div','ln-crumb');const back=mk('button','logo ln-home','Ritmo');back.type='button';back.setAttribute('aria-label','Ritmo, back to the editor');
  crumb.append(back,mk('span','ln-sep','/'),mk('span','ln-here','Learn'));
  bin.append(crumb);bar.appendChild(bin);
  const wrap=mk('div','ln-wrap'),nav=mk('nav','ln-nav'),main=mk('div','ln-main');nav.setAttribute('aria-label','On this page');
  const sec=(id,title)=>{const s=mk('section','ln-sec');s.id='ln-'+id;s.appendChild(mk('h2','ln-h',title));main.appendChild(s);
    const a=mk('a','ln-nl',title);a.href='#ln-'+id;a.dataset.to=id;nav.appendChild(a);return s};
  const h1=mk('h1','ln-h1','Learn Ritmo');h1.id='lnT';main.appendChild(h1);
  // Overview: what it's for
  const ov=sec('overview','Overview');
  ov.appendChild(mk('p','ln-p','Ritmo is for writing drum grooves fast. Build the groove on the grid, hear it, then export it as sheet music, MIDI or video.'));
  const steps=mk('ol','ln-steps');
  [['Write','Click the grid to add notes.'],['Hear','Press Play. It loops while you edit.'],['Export','Share › print it, or save it as SVG, MIDI or video.']]
    .forEach(([n,d])=>{const li=mk('li','ln-step');li.append(mk('span','ln-sn',n),mk('span','ln-sd',d));steps.appendChild(li)});
  ov.appendChild(steps);
  // How it works: what each part does
  const hw=sec('features','How it works');
  LEARN_FEATURES.forEach(([ic,name,line])=>{
    const r=mk('div','ln-f');r.insertAdjacentHTML('beforeend',ico(ic,'ln-i'));
    const t=mk('div','ln-ft');t.append(mk('span','ln-fn',name),mk('span','ln-fd',line));r.appendChild(t);hw.appendChild(r)});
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
  wrap.append(nav,main);pg.append(bar,wrap);document.body.appendChild(pg);
  LEARN={pg,nav};
  // the section list: a click scrolls there; the one you're reading is marked
  nav.addEventListener('click',e=>{const a=e.target.closest('.ln-nl');if(!a) return;e.preventDefault();
    const t=pg.querySelector('#ln-'+a.dataset.to);pg.scrollTo({top:a.dataset.to==='overview'?0:t.offsetTop-64,behavior:'smooth'})});
  const mark=()=>{const secs=[...pg.querySelectorAll('.ln-sec')];let cur=secs[0];
    secs.forEach(s=>{if(s.getBoundingClientRect().top<140) cur=s});
    if(pg.scrollTop+pg.clientHeight>=pg.scrollHeight-2) cur=secs[secs.length-1];
    nav.querySelectorAll('.ln-nl').forEach(a=>a.classList.toggle('on','ln-'+a.dataset.to===cur.id))};
  pg.addEventListener('scroll',mark,{passive:true});LEARN.mark=mark;
  // leaving goes back to the app, not to Settings: it's a page of its own
  const close=()=>{pg.hidden=true;if(LY.settings) LY.settings.hidden=true;if(LY.gear) LY.gear.focus({focusVisible:false})};
  back.addEventListener('click',close);
  pg.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();close()}});
}
function openLearn(){
  if(!LEARN) buildLearn();
  if(LY.settings) LY.settings.hidden=true;
  LEARN.pg.hidden=false;LEARN.pg.scrollTop=0;LEARN.mark();LEARN.pg.focus();
}
