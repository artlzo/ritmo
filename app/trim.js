// Ritmo — Audio in and out, both on the same simple cutter: a waveform with a start and an end handle.
//   Share › Export audio…   the groove as a WAV. The handles land on beats.
//   Library › Import, audio a loop or a song. Cut it, then play along with it (app/track.js) or save the clip.
//                           Its tempo is worked out from the sound; the lines on the waveform are the bars.

/* ─── the cutter ─── */
const TR_PAD=12; // room for the handles at both ends
// o: {ends: fn(a,b,which) -> [a,b] lands a drag, step: arrow keys in seconds, lines: fn() -> [{t,bar}], loop: fn(), on: fn()}
function makeTrimmer(o){
  const el=mk('div','tr');
  const scr=mk('div','tr-scroll'),inn=mk('div','tr-in'),cv=mk('canvas','tr-cv');
  const outA=mk('div','tr-out'),outB=mk('div','tr-out'),ph=mk('div','tr-ph');ph.hidden=true;
  const hnd=(k,lb)=>{const h=mk('div','tr-h tr-h-'+k,'<i></i>');h.tabIndex=0;h.setAttribute('role','slider');h.setAttribute('aria-label',lb);return h};
  const hA=hnd('a','Start'),hB=hnd('b','End');
  inn.append(cv,outA,outB,ph,hA,hB);scr.appendChild(inn);
  const bar=mk('div','tr-bar'),play=mk('button','ly-ib ly-icon tr-play',ico('play-fill')),time=mk('span','tr-time');
  const zo=mk('button','ly-ib ly-icon',ico('zoom-out')),zi=mk('button','ly-ib ly-icon',ico('zoom-in'));
  [play,zo,zi].forEach(b=>b.type='button');play.setAttribute('aria-label','Play the selection');zo.setAttribute('aria-label','Zoom out');zi.setAttribute('aria-label','Zoom in');
  bar.append(play,time,zo,zi);el.append(scr,bar);
  const T={el,buf:null,a:0,b:0};
  let zoom=1,last='a',src=null,t0=0,from=0,raf=0,peaks=null;
  const PK=256;
  const W=()=>inn.clientWidth-2*TR_PAD,xOf=t=>TR_PAD+t/T.buf.duration*W(),tOf=x=>Math.max(0,Math.min(T.buf.duration,(x-TR_PAD)/W()*T.buf.duration));
  const maxZoom=()=>Math.max(1,Math.min(256,T.buf.duration*200/scr.clientWidth)); // up to 200 px a second

  T.set=(buf,a,b)=>{
    T.stop();T.buf=buf;zoom=1;inn.style.width='';scr.scrollLeft=0;
    // loudest sample per block, so drawing a whole song stays quick
    const n=Math.ceil(buf.length/PK);peaks=new Float32Array(n);
    for(let c=0;c<buf.numberOfChannels;c++){const d=buf.getChannelData(c);for(let i=0;i<d.length;i++){const v=Math.abs(d[i]),j=i/PK|0;if(v>peaks[j])peaks[j]=v}}
    T.a=a;T.b=b;T.draw();
  };
  T.sel=(a,b)=>{T.a=a;T.b=b;T.draw();retune()};
  T.draw=()=>{
    if(!T.buf||!scr.clientWidth) return;
    const w=scr.clientWidth,h=scr.clientHeight,k=devicePixelRatio||1,left=scr.scrollLeft;
    if(cv.width!==Math.round(w*k)||cv.height!==Math.round(h*k)){cv.width=Math.round(w*k);cv.height=Math.round(h*k);cv.style.width=w+'px';cv.style.height=h+'px'}
    const c=cv.getContext('2d'),cs=getComputedStyle(el),col=n=>{ph.style.color=`var(${n})`;return getComputedStyle(ph).color};
    c.setTransform(k,0,0,k,0,0);c.clearRect(0,0,w,h);
    // bars and beats, thinned out when they'd be closer than a finger
    const lines=o.lines?o.lines():[],bars=lines.filter(l=>l.bar),gap=(a)=>a.length>1?xOf(a[1].t)-xOf(a[0].t):1e9;
    const showBeats=gap(lines)>=14,every=Math.max(1,Math.ceil(26/gap(bars)));
    c.font='500 11px '+cs.fontFamily;c.textBaseline='top';
    const cBar=col('--brd-h'),cBeat=col('--brd'),cTxt=col('--mut');
    let bi=0;
    lines.forEach(l=>{
      const no=l.bar?bi++:0;if(l.bar?no%every:!showBeats) return;
      const x=Math.round(xOf(l.t)-left)+.5;if(x<-30||x>w+2) return;
      c.strokeStyle=l.bar?cBar:cBeat;c.beginPath();c.moveTo(x,l.bar?0:TR_TOP);c.lineTo(x,h);c.stroke();
      if(l.bar&&l.n){c.fillStyle=cTxt;c.fillText(l.n,x+4,3)}
    });
    const mid=TR_TOP+(h-TR_TOP)/2,amp=(h-TR_TOP)/2-6,per=T.buf.duration/W()*T.buf.sampleRate/PK; // blocks per pixel
    c.fillStyle=col('--pri');
    for(let x=0;x<w;x+=1){
      const p=(x+left-TR_PAD)*per;if(p<0||p>=peaks.length) continue;
      let m=0;for(let j=p|0,e=Math.max(j+1,Math.min(peaks.length,Math.ceil(p+per)));j<e;j++) if(peaks[j]>m)m=peaks[j];
      const y=Math.max(.5,Math.min(1,m)*amp);c.fillRect(x,mid-y,1,2*y);
    }
    const xa=xOf(T.a),xb=xOf(T.b);
    hA.style.left=xa+'px';hB.style.left=xb+'px';
    outA.style.left='0';outA.style.width=xa+'px';outB.style.left=xb+'px';outB.style.right='0';
    [[hA,T.a],[hB,T.b]].forEach(([e,t])=>{e.setAttribute('aria-valuemin',0);e.setAttribute('aria-valuemax',T.buf.duration.toFixed(2));e.setAttribute('aria-valuenow',t.toFixed(2));e.setAttribute('aria-valuetext',trTime(t))});
    time.textContent=trTime(T.a)+' – '+trTime(T.b);
    zo.disabled=zoom<=1;zi.disabled=zoom>=maxZoom();
  };
  const setZoom=z=>{
    z=Math.max(1,Math.min(maxZoom(),z));if(z===zoom) return;
    // around the handle you used last, so you can place it exactly
    zoom=z;inn.style.width=zoom===1?'':zoom*100+'%';
    scr.scrollLeft=xOf(T[last])-scr.clientWidth/2;T.draw();
  };
  zi.addEventListener('click',()=>setZoom(zoom*2));zo.addEventListener('click',()=>setZoom(zoom/2));
  scr.addEventListener('scroll',T.draw);
  const move=(k,t)=>{
    last=k;const [a,b]=o.ends(k==='a'?t:T.a,k==='b'?t:T.b,k);
    if(a===T.a&&b===T.b) return;
    T.sel(a,b);if(o.on) o.on();
  };
  [[hA,'a'],[hB,'b']].forEach(([h,k])=>{
    h.addEventListener('pointerdown',e=>{
      if(e.button) return;e.preventDefault();e.stopPropagation();h.focus({focusVisible:false});h.setPointerCapture(e.pointerId);
      const off=e.clientX-inn.getBoundingClientRect().left-xOf(T[k]);
      const mv=ev=>move(k,tOf(ev.clientX-inn.getBoundingClientRect().left-off));
      const up=()=>{h.removeEventListener('pointermove',mv);h.removeEventListener('pointerup',up);h.removeEventListener('pointercancel',up)};
      h.addEventListener('pointermove',mv);h.addEventListener('pointerup',up);h.addEventListener('pointercancel',up);
    });
    h.addEventListener('keydown',e=>{const d={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1}[e.key];if(!d) return;
      e.preventDefault();move(k,Math.max(0,Math.min(T.buf.duration,T[k]+d*o.step(k)*(e.shiftKey?10:1))))});
  });
  // a click on the waveform plays from there
  inn.addEventListener('click',e=>{if(e.target.closest('.tr-h')) return;const t=tOf(e.clientX-inn.getBoundingClientRect().left);if(t>=T.a&&t<T.b) T.play(t)});

  /* playing the selection */
  const looping=()=>!!(o.loop&&o.loop());
  T.play=async at=>{
    T.stop();if(isPlaying) togglePlay();
    await Tone.start();if(!el.offsetParent) return; // closed meanwhile
    from=at==null?T.a:at;
    src=new Tone.ToneBufferSource({url:T.buf,loop:looping(),loopStart:T.a,loopEnd:T.b,fadeOut:.005}).toDestination();
    const me=src;src.onended=()=>{me.dispose();if(src===me){src=null;T.stop()}};
    t0=Tone.now();looping()?src.start(t0,from):src.start(t0,from,T.b-from);
    play.innerHTML=ico('pause-fill');play.setAttribute('aria-label','Stop');ph.hidden=false;
    const tick=()=>{if(!src) return;
      let t=from+Math.max(0,Tone.immediate()-t0);if(looping()&&t>T.b) t=T.a+(t-T.a)%(T.b-T.a);
      ph.style.left=xOf(Math.min(t,T.b))+'px';raf=requestAnimationFrame(tick)};
    tick();
  };
  T.stop=()=>{cancelAnimationFrame(raf);if(src){const s=src;src=null;s.stop()}ph.hidden=true;play.innerHTML=ico('play-fill');play.setAttribute('aria-label','Play the selection')};
  T.playing=()=>!!src;
  // the selection moved while it plays: start it over, once the drag settles
  let rt=0;const retune=()=>{if(!src) return;clearTimeout(rt);rt=setTimeout(()=>{if(src) T.play()},120)};
  play.addEventListener('click',()=>src?T.stop():T.play());
  new ResizeObserver(()=>T.draw()).observe(scr);
  return T;
}
const TR_TOP=18; // the strip with the bar numbers
function trTime(t){t=Math.max(0,t);const m=Math.floor(t/60+1e-9),s=t-m*60;return m+':'+(s<9.995?'0':'')+s.toFixed(2)}

/* ─── saving ─── */
// 16-bit WAV: opens everywhere, and a loop keeps its exact length (MP3 and AAC add silence at the ends)
function wavBlob(buf){
  const ch=buf.numberOfChannels,n=buf.length,r=buf.sampleRate,v=new DataView(new ArrayBuffer(44+n*ch*2));
  const str=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};
  str(0,'RIFF');v.setUint32(4,36+n*ch*2,true);str(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,ch,true);
  v.setUint32(24,r,true);v.setUint32(28,r*ch*2,true);v.setUint16(32,ch*2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,n*ch*2,true);
  const d=[];let peak=0;
  for(let c=0;c<ch;c++){d[c]=buf.getChannelData(c);for(let i=0;i<n;i++)peak=Math.max(peak,Math.abs(d[c][i]))}
  const g=peak>1?1/peak:1; // turned down only if it would clip
  let o=44;for(let i=0;i<n;i++)for(let c=0;c<ch;c++,o+=2)v.setInt16(o,Math.round(d[c][i]*g*32767),true);
  return new Blob([v.buffer],{type:'audio/wav'});
}
function saveWav(buf,name){return saveFile(new File([wavBlob(buf)],name.replace(/[\\/:*?"<>|]+/g,'').slice(0,60)+'.wav',{type:'audio/wav'}))}

/* ─── the dialog both share ─── */
function trimDialog(title,o){
  const ov=mk('div','ly-modal-ov tr-ov');ov.hidden=true;
  const m=mk('div','ly-modal tr-dlg');m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');m.setAttribute('aria-label',title);m.tabIndex=-1;
  const hd=mk('div','tr-head'),x=mk('button','st-x',ico('x'));x.type='button';x.setAttribute('aria-label','Close');
  const ttl=mk('div','ly-modal-h',title);hd.append(ttl,x);
  const T=makeTrimmer(o),rows=mk('div','gp tr-rows'),foot=mk('div','ly-modal-f tr-f'),len=mk('span','vid-len');
  foot.appendChild(len);m.append(hd,T.el,rows,foot);ov.appendChild(m);document.body.appendChild(ov);
  const D={ov,m,T,rows,foot,len,ttl};
  D.row=(lb,...n)=>{const r=mk('div','gp-row');r.appendChild(mk('span','gp-l',lb));const c=mk('div','gp-c');c.append(...n);r.appendChild(c);rows.appendChild(r);return r};
  D.btn=(cls,lb,fn)=>{const b=mk('button',cls,lb);b.type='button';b.addEventListener('click',fn);foot.appendChild(b);return b};
  D.open=()=>{closePops(null);if(isPlaying) togglePlay();ov.hidden=false;m.focus({focusVisible:false})};
  D.close=()=>{T.stop();ov.hidden=true};
  x.addEventListener('click',D.close);
  ov.addEventListener('mousedown',e=>{if(e.target===ov)D.close()});
  ov.addEventListener('keydown',e=>{e.stopPropagation();
    if(e.key==='Escape'){e.preventDefault();D.close()}
    if(e.code==='Space'&&!/^(BUTTON|INPUT|SELECT)$/.test(e.target.tagName)){e.preventDefault();T.playing()?T.stop():T.play()}});
  return D;
}
function trimSwitch(label,on){
  const sw=mk('label','aa-switch','<input type="checkbox" role="switch"><span class="aa-switch-track"></span>'),i=sw.firstChild;
  i.setAttribute('aria-label',label);i.addEventListener('change',()=>on(i.checked));sw._in=i;return sw;
}

/* ═══ EXPORT AUDIO ═══ */
// The groove through the very same players, mixer, Sound preset, swing and click as Play, rendered offline.
// Returns {buf, beat: seconds, end: where the last bar ends}
async function renderGroove({reps,click,track}){
  initAudio();await Tone.loaded();
  const pm=vidModel(),bpm=S.bpm,dur=reps*pm.len*pm.stepSec,TAIL=4;
  const bufs={};Object.keys(SAMPLE_FILES).forEach(k=>{bufs[k]=players.player(k).buffer});
  const out=await Tone.Offline(async()=>{
    Tone.getTransport().bpm.value=bpm;
    const master=new Tone.Compressor(-18,4).toDestination(),pl=new Tone.Players(bufs),f=buildFx(master);
    f.set(SOUND);routePlayers(pl,f,master);
    // Play's own functions work on these globals: lend them the offline ones while everything is scheduled (no await in between)
    const was=[players,metOut,metSyn,PM,S.met];
    players=pl;metOut=master;metSyn=null;PM=pm;S.met=click?metLastRate:'off';
    try{
      applyMix();
      for(let i=0;i<reps*pm.len;i++){
        const j=i%pm.len,t=i*pm.stepSec+trSwing(j,pm);
        INSTS.forEach(x=>{if(x.id==='sticking'||(!S.showToms&&(x.id==='tom1'||x.id==='tom2')))return;trig(x.id,pm.v[x.id][j],t)});
        trigMet(j,t);
      }
    }finally{[players,metOut,metSyn,PM,S.met]=was}
    if(track&&TRK) trkSource(new Tone.Volume(mixDb('trk')).toDestination(),0,0,bpm).stop(dur);
    await f.ready();
  },dur+TAIL,2,44100);
  const buf=out.get();
  // the ring of the last hits, without the silence after it
  let n=buf.length;const L=buf.getChannelData(0),R=buf.getChannelData(1),min=Math.ceil(dur*buf.sampleRate);
  while(n>min&&Math.abs(L[n-1])<.0006&&Math.abs(R[n-1])<.0006) n--;
  return {buf:cutBuffer(buf,0,n/buf.sampleRate),beat:pm.spb*pm.stepSec,end:dur};
}
// Seconds a step is pushed back by swing: the curve Tone's transport uses (swingSubdivision 8n)
function trSwing(j,pm){
  const amt=isTriplet()?0:S.swing/100,q=j*VID_SUB_Q[pm.sub]%1;
  return amt&&q>1e-9?Math.sin(q*Math.PI)*amt*(60/S.bpm)/3:0;
}
const AEX={reps:2,ring:true,click:false,track:true};
try{Object.assign(AEX,JSON.parse(localStorage.getItem('ritmo.audio')||'{}'))}catch(e){}
let AEX_D=null,aexGen=0;
function buildAudioExport(){
  let R=null; // the last render
  const near=t=>Math.round(t/R.beat)*R.beat;
  const D=AEX_D=trimDialog('Export audio',{
    // the end can also go past the last bar, to where the sound has died out
    ends:(a,b,k)=>{const N=Math.round(R.end/R.beat),full=R.buf.duration;
      if(k==='a') return [Math.max(0,Math.min(near(a),(Math.min(N,Math.ceil(b/R.beat-1e-6))-1)*R.beat)),b];
      const past=b>R.end+(full-R.end)/2,lo=Math.round(a/R.beat)+1;
      return [a,past?full:Math.max(lo,Math.min(N,Math.round(b/R.beat)))*R.beat]},
    step:()=>R.beat,
    lines:()=>{const n=Math.round(R.end/R.beat),out=[];for(let i=0;i<=n;i++) out.push({t:i*R.beat,bar:i%S.tsNum===0,n:i<n?i/S.tsNum+1:''});return out},
    loop:()=>D.T.b<=R.end+1e-6,
    on:()=>{AEX.ring=D.T.b>R.end+1e-6;sync()}
  });
  const save=()=>{try{localStorage.setItem('ritmo.audio',JSON.stringify(AEX))}catch(e){}};
  const seg=(key,opts,fn)=>{const s=mk('div','seg gp-seg');s.dataset.key=key;
    opts.forEach(([v,lb])=>{const b=mk('button','seg-b',lb);b.type='button';b.dataset.v=v;b.addEventListener('click',()=>{AEX[key]=v;save();fn()});b._v=v;s.appendChild(b)});return s};
  D.row('Repeat',seg('reps',[[1,'Once'],[2,'2×'],[4,'4×'],[8,'8×']],()=>D.render()));
  D.row('Ending',seg('ring',[[true,'Ring out'],[false,'Cut on the bar']],()=>{D.T.sel(Math.min(D.T.a,R.end-R.beat),AEX.ring?R.buf.duration:R.end);sync()}));
  const clk=trimSwitch('Click',v=>{AEX.click=v;save();D.render()}),trk=trimSwitch('Track',v=>{AEX.track=v;save();D.render()});
  D.row('Click',clk);const trkRow=D.row('Track',trk);
  const go=D.btn('ly-primary','Export WAV',async()=>{
    go.disabled=true;
    try{await saveWav(cutBuffer(R.buf,D.T.a,D.T.b-D.T.a),(document.getElementById('titleIn').value||'').trim()||'groove')}
    finally{go.disabled=false}});
  function sync(){
    D.rows.querySelectorAll('.seg').forEach(s=>s.querySelectorAll('.seg-b').forEach(b=>{const on=b._v===AEX[s.dataset.key];b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))}));
    clk._in.checked=AEX.click;trk._in.checked=AEX.track;trkRow.hidden=!TRK;
    if(R) D.len.textContent=(D.T.b-D.T.a).toFixed(1)+' s · '+S.bpm+' BPM';
  }
  D.render=async()=>{
    const gen=++aexGen;D.T.stop();sync();go.disabled=true;D.T.el.classList.add('busy');
    try{
      const r=await renderGroove(AEX);if(gen!==aexGen) return;
      R=r;D.T.set(r.buf,0,AEX.ring?r.buf.duration:r.end);sync();go.disabled=false;
    }catch(e){if(gen===aexGen) D.len.textContent='The sound could not be made. Close this and try again.';console.error('Audio export failed:',e)}
    finally{if(gen===aexGen) D.T.el.classList.remove('busy')}
  };
}
function openAudioExport(){if(!AEX_D) buildAudioExport();AEX_D.open();AEX_D.render()}

/* ═══ IMPORT AUDIO ═══ */
// Tempo of a recording: how loud each moment jumps up (the hits), then which beat length those jumps repeat at.
// A short file that starts right away is most likely a loop, already cut to whole bars: then only tempos that
// make it whole bars count. Returns {bpm, first: the first hit in seconds, loop}. It can land on half or double: the tempo field fixes that.
function findTempo(buf,barQ){
  const HOP=512,r=buf.sampleRate,fps=r/HOP,ch=[...Array(buf.numberOfChannels)].map((_,c)=>buf.getChannelData(c));
  let i0=0;while(i0<buf.length&&ch.every(d=>Math.abs(d[i0])<=.005)) i0++; // silence before the music
  if(i0===buf.length) return {bpm:0,first:0};
  const first=i0/r,N=Math.min(Math.floor((buf.length-i0)/HOP),Math.floor(90*fps)),env=new Float32Array(N);
  let prev=null,prevHi=null;
  for(let i=0;i<N;i++){
    let e=0,h=0;for(let j=i0+i*HOP,z=j+HOP,p=ch[0][Math.max(0,j-1)];j<z;j++){const v=ch[0][j];e+=v*v;h+=(v-p)*(v-p);p=v} // all of it, and its highs
    e=Math.log10(1e-6+e/HOP);h=Math.log10(1e-6+h/HOP);
    if(prev!=null) env[i]=Math.max(0,e-prev)+Math.max(0,h-prevHi);
    prev=e;prevHi=h;
  }
  if(N<fps||!env.some(v=>v>0)) return {bpm:0,first};
  const mean=env.reduce((a,v)=>a+v,0)/N,x=env.map(v=>v-mean);
  const ac=lag=>{const L=Math.floor(lag),f=lag-L,n=N-L-1;if(n<N*.25) return null;let s=0;for(let i=0;i<n;i++) s+=x[i]*(x[i+L]*(1-f)+x[i+L+1]*f);return s/n};
  // a beat repeats after 1, 2, 4 and 8 beats; tempos near 110 are likelier than 60 or 200
  const score=(bpm,ms)=>{const lag=60/bpm*fps;let s=0,w=0;ms.forEach(m=>{const v=ac(lag*m);if(v!=null){s+=v;w++}});return w?s/w*Math.exp(-.5*(Math.log2(bpm/110)/.9)**2):-1e9};
  const best=(lo,hi,st,ms)=>{let b=lo,v=-1e9;for(let t=lo;t<=hi;t+=st){const s=score(t,ms);if(s>v){v=s;b=t}}return b};
  let bpm=best(60,190,.5,[1,2,4]);
  if(buf.duration<20&&first<.06){
    let b=0,v=-1e9;
    for(let n=1;n<=16;n++){const t=n*barQ*60/buf.duration;if(t<60||t>190) continue;
      const s=score(t,[1,2,4])*(n&n-1?.6:1);if(s>v){v=s;b=t}} // 1, 2, 4, 8 bars are likelier than 3 or 5
    if(b&&v>.55*score(bpm,[1,2,4])) return {bpm:b,first:0,loop:true};
  }
  bpm=best(bpm-1,bpm+1,.1,[4,8,16]);bpm=best(bpm-.2,bpm+.2,.02,[16,32,64]);
  return {bpm,first};
}
let AIM_D=null;
function buildAudioImport(){
  let F=null; // {nm, blob, buf, bpm, snap}
  const barQ=()=>S.tsNum*4/S.tsDen,barS=()=>barQ()*60/F.bpm;
  const bars=()=>Math.max(1,Math.round((D.T.b-D.T.a)/barS()));
  // whole bars from the start handle; a clip shorter than a bar takes what there is
  const fit=(a,n)=>{const max=Math.max(1,Math.floor((F.buf.duration-a)/barS()+.03));return Math.min(F.buf.duration,a+Math.max(1,Math.min(n,max))*barS())};
  const D=AIM_D=trimDialog('Import audio',{
    ends:(a,b,k)=>{
      if(!F.snap) return k==='a'?[Math.min(a,b-.05),b]:[a,Math.max(b,a+.05)];
      if(k==='b') return [a,fit(a,Math.round((b-a)/barS()))];
      a=Math.min(a,Math.max(0,F.buf.duration-barS()*.97));return [a,fit(a,bars())]}, // the end keeps its number of bars
    step:k=>k==='b'&&F.snap?barS():.01,
    lines:()=>{const out=[],q=60/F.bpm*4/S.tsDen,n=Math.floor((F.buf.duration-D.T.a)/q+.03);for(let i=0;i<=n;i++) out.push({t:D.T.a+i*q,bar:i%S.tsNum===0,n:i/S.tsNum+1});return out},
    loop:()=>true,on:()=>sync()
  });
  const stp=mk('div','gp-stp'),dn=mk('button','',ico('minus')),up=mk('button','',ico('plus')),val=mk('input','gp-stp-v');
  dn.type=up.type='button';dn.setAttribute('aria-label','Slower');up.setAttribute('aria-label','Faster');
  val.type='number';val.min=40;val.max=240;val.step='any';val.inputMode='decimal';val.setAttribute('aria-label','Tempo of the audio');
  const setT=v=>{v=+v;if(!(v>=40&&v<=240)) return sync();const n=bars();F.bpm=Math.round(v*100)/100;if(F.snap) D.T.sel(D.T.a,fit(D.T.a,n));D.T.draw();sync()};
  dn.addEventListener('click',()=>setT(Math.ceil(F.bpm)-1));up.addEventListener('click',()=>setT(Math.floor(F.bpm)+1));
  val.addEventListener('change',()=>setT(val.value));
  stp.append(dn,val,up);
  const half=mk('button','tr-x','½×'),dbl=mk('button','tr-x','2×');half.type=dbl.type='button';half.setAttribute('aria-label','Half the tempo');dbl.setAttribute('aria-label','Double the tempo');
  half.addEventListener('click',()=>setT(F.bpm/2));dbl.addEventListener('click',()=>setT(F.bpm*2));
  D.row('Tempo',stp,half,dbl);
  const snap=trimSwitch('Snap to bars',v=>{F.snap=v;if(v) D.T.sel(D.T.a,fit(D.T.a,bars()));sync()});
  D.row('Snap to bars',snap);
  D.btn('midi-cancel','Save clip',()=>saveWav(cutBuffer(F.buf,D.T.a,D.T.b-D.T.a),F.nm+' clip'));
  D.btn('ly-primary','Play along',async()=>{
    const n=bars(),t={nm:F.nm,blob:F.blob,a:D.T.a,bpm:F.bpm,q:n*barQ()};D.close();
    setBpm(Math.round(F.bpm));syncControls();
    await setTrack(t,F.buf);toast('Track added. Press Play to play along.')});
  function sync(){
    if(document.activeElement!==val) val.value=+F.bpm.toFixed(1);
    half.disabled=F.bpm/2<40;dbl.disabled=F.bpm*2>240;snap._in.checked=F.snap;
    const n=bars();D.len.textContent=(F.snap?n+(n>1?' bars':' bar')+' · ':'')+(D.T.b-D.T.a).toFixed(1)+' s';
  }
  D.load=(f,a,b)=>{F=f;D.ttl.textContent=f.nm;D.open();D.T.set(f.buf,a,b!=null?b:fit(a,1e6));sync()};
}
async function openAudioImport(file){
  const nm=file.name.replace(/\.[^.]+$/,'');let buf;
  try{buf=await decodeAudio(file)}catch(e){toast('This browser can’t open that audio file.');return}
  if(buf.duration<.1){toast('That file has no sound in it.');return}
  const t=findTempo(buf,S.tsNum*4/S.tsDen),bpm=t.bpm||S.bpm,a=t.first>.03?t.first:0;
  if(!AIM_D) buildAudioImport();
  AIM_D.load({nm,blob:file,buf,bpm:Math.round(bpm*100)/100,snap:true},a);
}
async function editTrack(){
  const t=TRK;if(!t) return;
  const buf=await decodeAudio(t.blob);if(!AIM_D) buildAudioImport();
  AIM_D.load({nm:t.nm,blob:t.blob,buf,bpm:t.bpm,snap:true},t.a,Math.min(buf.duration,t.a+t.q*60/t.bpm));
}
