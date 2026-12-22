// The logo: an R on a 6 x 6 sequencer. A playhead runs through it all the time; tap it
// and it plays a four-bar neo soul beat on Ritmo's own drum samples, and the squares
// move with what you hear: the kick pushes the whole mark, the snare lights the letter,
// the hats blink in the empty squares.
const Logo=(()=>{
  const N=6,BPM=84,BEAT=60/BPM,SIX=BEAT/4,COL=BEAT/3; // six columns = two beats, so the playhead lands on every beat
  const R=['xxxxx.','xx..xx','xx..xx','xxxxx.','xx.xx.','xx..xx'].map(r=>[...r].map(c=>c==='x'));

  /* ─── the beat ─── [sixteenth, level] per bar. Hats keep time; everything else leans back */
  const HAT=[[0,.8],[2,.45],[4,.7],[6,.5],[8,.8],[10,.45],[12,.7],[14,.5]];
  const BARS=[
    {kick:[[0,1],[7,.7],[10,.95]],        snare:[[4,1],[12,1]],ghost:[[9,.5],[15,.4]],       hat:[...HAT,[11,.3]]},
    {kick:[[0,1],[3,.55],[7,.75],[11,.9]],snare:[[4,1],[12,1]],ghost:[[6,.35],[9,.5]],       hat:HAT.slice(0,7),open:[[14,.6]]},
    {kick:[[0,1],[7,.7],[10,.95]],        snare:[[4,1],[12,1]],ghost:[[9,.5],[15,.4]],       hat:[...HAT,[3,.3]]},
    {kick:[[0,1],[6,.6],[7,.8],[10,.9]],  snare:[[4,1],[12,1]],ghost:[[9,.5],[13,.35],[14,.45],[15,.6]],hat:HAT.slice(0,7),open:[[14,.45]]}
  ];
  const SWING=.17,LATE={kick:.012,snare:.02,ghost:.014,hat:0,open:0},LEVEL={kick:1.05,snare:1.8,ghost:3.2,hat:1.1,open:.7};
  // Dm9 · G13 · Em9 · A7(#5 #9): keys as MIDI notes, bass as [sixteenth, note, length in sixteenths]
  const KEYS=[[53,57,60,64],[53,57,59,64],[55,59,62,66],[55,61,65,72]];
  const COMP=[[0,1,6],[10,.6,4]];
  const BASS=[[[0,38,5],[7,45,2],[10,38,3],[14,42,2]],[[0,43,5],[7,38,2],[11,43,3],[15,39,1]],[[0,40,5],[7,47,2],[10,40,3],[14,44,2]],[[0,45,5],[7,40,2],[10,45,3],[15,37,1]]];

  /* ─── sound ─── */
  const hz=m=>440*2**((m-69)/12);
  const NAMES=['kick','snare','ghost','hat','open'];
  function desk(ctx){ // everything meets here: a little warmth, then a gentle compressor
    const out=ctx.createDynamicsCompressor(),drums=ctx.createBiquadFilter(),keys=ctx.createBiquadFilter(),sway=ctx.createStereoPanner?ctx.createStereoPanner():ctx.createGain();
    out.threshold.value=-18;out.ratio.value=4;out.attack.value=.012;out.release.value=.18;out.connect(ctx.destination);
    drums.type='lowpass';drums.frequency.value=9500;drums.connect(out);
    keys.type='lowpass';keys.frequency.value=2400;keys.connect(sway);sway.connect(out);
    if(sway.pan){const l=ctx.createOscillator(),g=ctx.createGain();l.frequency.value=BPM/60*2/3;g.gain.value=.35;l.connect(g).connect(sway.pan);l.start()}
    return{ctx,out,drums,keys};
  }
  function drum(d,buf,name,at,v){
    const n=d.ctx.createBufferSource(),g=d.ctx.createGain();
    n.buffer=buf[name];g.gain.value=LEVEL[name]*v;n.connect(g).connect(d.drums);n.start(at);
  }
  // an electric piano: a sine bent by another sine, with a short bright tine on the attack
  function key(d,m,at,v,len){
    const c=d.ctx,f=hz(m),o=c.createOscillator(),a=c.createGain(),end=at+len;
    o.frequency.value=f;
    [[1,1.1,.9],[14,.22*Math.min(1,180/f),.09]].forEach(([ratio,depth,fall])=>{const q=c.createOscillator(),g=c.createGain();q.frequency.value=f*ratio;g.gain.setValueAtTime(f*depth*v,at);g.gain.exponentialRampToValueAtTime(f*.02,at+fall);q.connect(g).connect(o.frequency);q.start(at);q.stop(end+.3)});
    a.gain.setValueAtTime(0,at);a.gain.linearRampToValueAtTime(.04*v,at+.006);a.gain.exponentialRampToValueAtTime(.013*v,end);a.gain.exponentialRampToValueAtTime(.0001,end+.25);
    o.connect(a).connect(d.keys);o.start(at);o.stop(end+.3);
  }
  function bass(d,m,at,len){
    const c=d.ctx,a=c.createGain(),lp=c.createBiquadFilter(),end=at+len;
    lp.type='lowpass';lp.frequency.setValueAtTime(700,at);lp.frequency.exponentialRampToValueAtTime(260,at+.2);
    [['sine',1,1],['triangle',1,.5],['triangle',2,.12]].forEach(([t,k,v])=>{const o=c.createOscillator(),g=c.createGain();o.type=t;o.frequency.value=hz(m)*k;g.gain.value=v;o.connect(g).connect(lp);o.start(at);o.stop(end+.1)});
    a.gain.setValueAtTime(0,at);a.gain.linearRampToValueAtTime(.11,at+.012);a.gain.exponentialRampToValueAtTime(.055,end);a.gain.linearRampToValueAtTime(0,end+.06);
    lp.connect(a).connect(d.out);
  }
  // one sixteenth of the beat, at time t; says which drums it started
  function sixteenth(d,buf,step,t,band){
    const b=BARS[(step>>4)%4],i=(step>>4)%4,s=step&15,hits=[];
    const at=t+(s%2?SWING*SIX:0);
    NAMES.forEach(n=>(b[n]||[]).forEach(([k,v])=>{if(k===s&&buf[n]){const w=at+LATE[n];drum(d,buf,n,w,v);hits.push([n,v,w])}}));
    if(band){
      COMP.forEach(([k,v,l])=>{if(k===s) KEYS[i].forEach((m,j)=>key(d,m,at+.018+j*.007,v*(j===3?.8:1),l*SIX))});
      BASS[i].forEach(([k,m,l])=>{if(k===s) bass(d,m,at+.014,l*SIX*.92)});
    }
    return hits;
  }

  /* ─── the mark ─── */
  const calm=matchMedia('(prefers-reduced-motion: reduce)'),ease='cubic-bezier(.3,.1,.5,1)';
  let el=null,cells=[],empty=[],blink=0;
  const go=(c,frames,duration,delay=0)=>{if(!calm.matches) c.animate(frames,{duration,delay,easing:ease})};
  function column(x){
    for(let y=0;y<N;y++){
      const c=cells[y][x];
      if(R[y][x]) go(c,[{backgroundColor:'var(--hit)',transform:'scale(.7)'},{backgroundColor:'var(--hit)',transform:'scale(1)',offset:.35},{}],560,y*14);
      else go(c,[{backgroundColor:'var(--col)'},{}],420,y*14);
    }
  }
  const MOVE={
    kick:v=>go(el,[{transform:`scale(${1+.07*v})`},{}],260),
    snare:()=>cells.forEach((r,y)=>r.forEach((c,x)=>{if(R[y][x]) go(c,[{backgroundColor:'var(--hit)',transform:'scale(1.14)'},{}],420,Math.hypot(y-2.5,x-2.5)*16)})),
    ghost:v=>{const c=cells[4][3+(blink%2)];go(c,[{transform:`scale(${1-.5*v})`},{}],200)},
    hat:v=>{const c=empty[(blink=blink+5)%empty.length];go(c,[{backgroundColor:'var(--ink)',opacity:.35+v*.5},{}],200)},
    open:()=>empty.forEach((c,i)=>go(c,[{backgroundColor:'var(--col)'},{}],520,i*18))
  };

  /* ─── one clock ─── the audio clock while it plays, the page's own while it's quiet */
  let d=null,buf=null,playing=false,band=true,t0=0,nextCol=0,nextStep=0,col=0,step=0,onchange=()=>{};
  const now=()=>playing?d.ctx.currentTime:performance.now()/1000;
  const later=(f,at)=>setTimeout(f,Math.max(0,(at-now())*1000));
  function restart(gap){t0=now()+gap;col=step=0;nextCol=nextStep=t0}
  function tick(){
    if(document.hidden) return;
    if(nextCol<now()-.4) restart(.05);
    while(nextCol<now()+.12){const x=col%N;later(()=>column(x),nextCol);col++;nextCol=t0+col*COL}
    while(playing&&nextStep<now()+.12){
      sixteenth(d,buf,step,nextStep,band).forEach(([n,v,at])=>later(()=>MOVE[n](v),at));
      step++;nextStep=t0+step*SIX;
    }
  }
  async function toggle(){
    if(playing){playing=false;d.ctx.suspend();restart(.05);onchange(false);return}
    if(!d){
      // a tap asked for sound, so an iPhone's silent switch shouldn't mute it
      try{if(navigator.audioSession) navigator.audioSession.type='playback'}catch(e){}
      d=desk(new (window.AudioContext||window.webkitAudioContext)());
      d.ctx.resume();
      buf={};
      await Promise.all(NAMES.map(n=>fetch(`sound/${n}.wav`).then(r=>r.arrayBuffer()).then(a=>d.ctx.decodeAudioData(a)).then(b=>{buf[n]=b}).catch(()=>{})));
    }
    await d.ctx.resume();
    playing=true;restart(.06);onchange(true);
  }
  function mount(button){
    el=button.querySelector('.mark');
    cells=R.map(r=>r.map(on=>{const i=document.createElement('i');if(on) i.className='on';el.append(i);if(!on) empty.push(i);return i}));
    button.addEventListener('click',toggle);
    onchange=on=>{button.setAttribute('aria-pressed',on);button.classList.toggle('playing',on)};
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing) toggle()});
    restart(.4);setInterval(tick,30);
  }
  return{mount,desk,sixteenth,SIX,NAMES,set band(v){band=v}};
})();
