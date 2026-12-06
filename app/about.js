// Ritmo — About: a small modal from Settings. The RITMO wordmark is drawn as drum tab,
// so it's a real groove: Play it and a playhead runs across the letters while it plays.

/* each letter, 5 rows (ride, hi-hat, snare, tom, kick); '#' = a hit */
const ABOUT_LETTERS=[
  ['###.','#..#','###.','#.#.','#..#'],               // R
  ['###','.#.','.#.','.#.','###'],                    // I
  ['#####','..#..','..#..','..#..','..#..'],          // T
  ['#...#','##.##','#.#.#','#...#','#...#'],          // M
  ['.###.','#...#','#...#','#...#','.###.'],          // O
];
const ABOUT_ROWS=[['RD','x','hh_rd'],['HH','x','hh_x'],['SN','o','sn_o'],['T1','o','t1_o'],['BD','o','kk_o']];
// one grid: '-' before, between and after the letters
const ABOUT_GRID=ABOUT_ROWS.map((r,i)=>'--'+ABOUT_LETTERS.map(l=>l[i]).join('--')+'--');

let ABOUT=null;
function buildAbout(){
  const ov=mk('div','ly-modal-ov ab-ov');ov.hidden=true;
  const m=mk('div','ly-modal ab');m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');m.setAttribute('aria-label','About Ritmo');
  // the wordmark: one span per step, so the playhead can light a column
  const tab=mk('div','ab-tab');tab.setAttribute('role','img');tab.setAttribute('aria-label','RITMO, written as drum tab');
  const cols=ABOUT_GRID[0].length;
  ABOUT_ROWS.forEach(([lbl,ch],i)=>{
    const line=mk('div','ab-line');line.setAttribute('aria-hidden','true');
    line.appendChild(mk('span','ab-lbl',lbl+'|'));
    for(let c=0;c<cols;c++){const hit=ABOUT_GRID[i][c]==='#';const s=mk('span',hit?'ab-c ab-hit':'ab-c',hit?ch:'-');s.dataset.c=c;line.appendChild(s)}
    line.appendChild(mk('span','ab-lbl','|'));
    tab.appendChild(line);
  });
  const play=mk('button','ab-play',ico('play-fill')+'<span>Play it</span>');play.type='button';
  const head=mk('div','ab-head');head.append(tab,play);
  const body=mk('div','ab-body');
  body.innerHTML=
    '<p class="ab-p"><b>Ritmo</b> is a quick way to write a drum groove, hear it, and paste the notation anywhere you write music.</p>'+
    '<p class="ab-p">Made by Arturo Liranzo. <a href="https://liranzo.art" target="_blank" rel="noopener">liranzo.art</a></p>'+
    '<div class="ab-credit"><span class="ab-credit-h">Built on Groove Scribe</span>'+
    '<span>The notation, MIDI and drum sounds come from <a href="https://github.com/montulli/GrooveScribe" target="_blank" rel="noopener">Groove Scribe</a> by Lou Montulli and Mike Johnston, shared under the GPL v2. Thank you.</span></div>';
  const done=mk('button','ly-primary ly-modal-done','Done');done.type='button';
  const foot=mk('div','ly-modal-f');foot.appendChild(done);
  m.append(head,body,foot);ov.appendChild(m);document.body.appendChild(ov);
  ABOUT={ov,tab,play,timer:null};
  const close=()=>{stopAbout();ov.hidden=true;if(LY.settings){LY.settings.hidden=false;const b=LY.settings.querySelector('.ab-open');if(b) b.focus()}};
  done.addEventListener('click',close);
  ov.addEventListener('mousedown',e=>{if(e.target===ov)close()});
  ov.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();close()}});
  play.addEventListener('click',()=>ABOUT.timer?stopAbout():playAbout());
}
function openAbout(){
  if(!ABOUT) buildAbout();
  if(LY.settings) LY.settings.hidden=true;
  ABOUT.ov.hidden=false;ABOUT.play.focus();
}
// play the wordmark once, as 16ths at 100 BPM (lots of hits on every letter's first column: that's the joke)
async function playAbout(){
  if(isPlaying&&typeof togglePlay==='function') togglePlay(); // one thing at a time
  const cols=ABOUT_GRID[0].length,step=60/100/4;
  try{ // the playhead runs even if sound can't start
    await Tone.start();initAudio();await Tone.loaded();
    const t0=Tone.now()+0.08;
    for(let c=0;c<cols;c++) ABOUT_ROWS.forEach(([,,key],i)=>{if(ABOUT_GRID[i][c]==='#') play(key,t0+c*step)});
  }catch(e){}
  ABOUT.play.classList.add('on');ABOUT.play.innerHTML=ico('stop-fill')+'<span>Stop</span>';
  let c=0;const tick=()=>{
    ABOUT.tab.querySelectorAll('.ab-c.ph').forEach(s=>s.classList.remove('ph'));
    if(c>=cols){stopAbout();return}
    ABOUT.tab.querySelectorAll('.ab-c[data-c="'+c+'"]').forEach(s=>s.classList.add('ph'));
    c++;ABOUT.timer=setTimeout(tick,step*1000);
  };
  ABOUT.timer=setTimeout(tick,80);
}
function stopAbout(){
  if(!ABOUT) return;
  clearTimeout(ABOUT.timer);ABOUT.timer=null;
  if(players) ABOUT_ROWS.forEach(([,,k])=>{try{players.player(k).stop()}catch(e){}});
  ABOUT.tab.querySelectorAll('.ab-c.ph').forEach(s=>s.classList.remove('ph'));
  ABOUT.play.classList.remove('on');ABOUT.play.innerHTML=ico('play-fill')+'<span>Play it</span>';
}
