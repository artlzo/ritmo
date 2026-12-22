// The logo: an R on a 6 x 6 sequencer. A playhead crosses it once when the page opens,
// then it rests. Tap it and it plays Arturo's groove on Ritmo's own drum samples: the
// playhead steps with the hats, the kick pushes the mark, the snare opens the letter.
const Logo=(()=>{
  const N=6,BPM=82,SIX=60/BPM/4,SWING=10;
  const R=['xxxxx.','xx..xx','xx..xx','xxxxx.','xx.xx.','xx..xx'].map(r=>[...r].map(c=>c==='x'));

  /* ─── the groove ─── one bar of sixteenths; each number is how hard the note is played, 1 to 9 */
  const GROOVE={
    hat:  '7354 7354 7354 7354',
    snare:'.... 9... .... 9...',
    kick: '96.. .678 .69. ....'
  };
  const LEVEL={hat:1.05,snare:1.7,kick:1.05};
  // the same swing as 10% in the app: the & moves late by 3.3% of a beat, the e and the a by 2.4%
  const late=s=>Math.sin((s%4)/4*Math.PI)*SWING/100*4/3*SIX;
  const NAMES=Object.keys(GROOVE),BAR={};
  NAMES.forEach(n=>BAR[n]=[...GROOVE[n].replace(/ /g,'')].map(c=>c==='.'?0:c/9));

  function desk(ctx){ // the drums, a small room behind the snare, and a gentle compressor
    const out=ctx.createDynamicsCompressor(),drums=ctx.createBiquadFilter(),room=ctx.createConvolver(),send=ctx.createGain();
    out.threshold.value=-18;out.ratio.value=4;out.attack.value=.012;out.release.value=.16;out.connect(ctx.destination);
    drums.type='lowpass';drums.frequency.value=10500;drums.connect(out);
    const len=Math.round(ctx.sampleRate*.9),ir=ctx.createBuffer(2,len,ctx.sampleRate);
    for(let c=0;c<2;c++){const a=ir.getChannelData(c);let s=0;for(let i=0;i<len;i++){s+=((Math.random()*2-1)-s)*.35;a[i]=s*(1-i/len)**4}}
    room.buffer=ir;send.gain.value=.22;send.connect(room).connect(out);
    return{ctx,drums,send};
  }
  // one sixteenth at time t; says which drums it started
  function sixteenth(d,buf,step,t){
    const s=step%16,when=t+late(s);
    return NAMES.filter(n=>BAR[n][s]&&buf[n]).map(n=>{
      const src=d.ctx.createBufferSource(),g=d.ctx.createGain(),v=BAR[n][s];
      src.buffer=buf[n];g.gain.value=LEVEL[n]*v;src.connect(g).connect(d.drums);if(n==='snare') g.connect(d.send);
      src.start(when);
      return[n,v,when];
    });
  }

  /* ─── the mark ─── */
  const calm=matchMedia('(prefers-reduced-motion: reduce)'),ease='cubic-bezier(.3,.1,.5,1)';
  let el=null,cells=[];
  const go=(c,frames,duration,delay=0)=>{if(!calm.matches) c.animate(frames,{duration,delay,easing:ease})};
  function column(x){
    for(let y=0;y<N;y++){
      const c=cells[y][x];
      if(R[y][x]) go(c,[{backgroundColor:'var(--hit)',transform:'scale(.7)'},{}],680,y*18);
      else go(c,[{backgroundColor:'var(--col)'},{}],560,y*18);
    }
  }
  const MOVE={
    hat:(v,step)=>column(step%N),
    kick:v=>go(el,[{transform:`scale(${1+.06*v})`},{}],220),
    snare:()=>cells.forEach((r,y)=>r.forEach((c,x)=>{if(R[y][x]) go(c,[{transform:'scale(1.16)'},{}],480,Math.hypot(y-2.5,x-2.5)*16)}))
  };

  /* ─── playing ─── */
  let d=null,buf=null,playing=false,busy=false,timer=0,next=0,step=0,button=null;
  function tick(){
    const now=d.ctx.currentTime;
    while(next<now+.12){
      const s=step;
      sixteenth(d,buf,s,next).forEach(([n,v,at])=>setTimeout(()=>{if(playing) MOVE[n](v,s)},Math.max(0,(at-now)*1000)));
      step++;next+=SIX;
    }
  }
  function stop(){playing=false;clearInterval(timer);d.ctx.suspend();button.setAttribute('aria-pressed','false')}
  async function toggle(){
    if(busy) return;
    if(playing) return stop();
    busy=true;
    if(!d){
      // a tap asked for sound, so an iPhone's silent switch shouldn't mute it
      try{if(navigator.audioSession) navigator.audioSession.type='playback'}catch(e){}
      d=desk(new (window.AudioContext||window.webkitAudioContext)());
      d.ctx.resume();buf={};
      await Promise.all(NAMES.map(n=>fetch(`sound/${n}.wav`).then(r=>r.arrayBuffer()).then(a=>d.ctx.decodeAudioData(a)).then(b=>{buf[n]=b}).catch(()=>{})));
    }
    await d.ctx.resume();
    busy=false;playing=true;step=0;next=d.ctx.currentTime+.06;
    button.setAttribute('aria-pressed','true');
    timer=setInterval(tick,30);tick();
  }
  function mount(b){
    button=b;el=b.querySelector('.mark');
    cells=R.map(r=>r.map(on=>{const i=document.createElement('i');if(on) i.className='on';el.append(i);return i}));
    b.addEventListener('click',toggle);
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing) stop()});
    for(let x=0;x<N;x++) setTimeout(()=>{if(!playing) column(x)},500+x*SIX*1000);
  }
  return{mount,desk,sixteenth,SIX,NAMES,GROOVE};
})();
