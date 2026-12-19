// Ritmo — Video: Share › Record video… turns the groove into a video for social
// media: the engine's notation on a white sheet, the playing note lit, the grid
// below it with its playhead, and the drum samples as the soundtrack.
//
// Nothing is recorded off the screen. Each frame is drawn on a canvas from the
// groove itself, and the sound is rendered offline from the same samples, so the
// file is frame-exact and comes out faster than real time, whatever the screen
// or the tab is doing. Encoding: WebCodecs (H.264 + AAC where the browser has
// them) into an MP4 written by mp4-muxer (app/mp4-muxer.js, loaded on first use).

const VID_FMT={
  '9x16':{W:1080,H:1920,nm:'Vertical',hint:'Reels, TikTok, Shorts'},
  '1x1': {W:1080,H:1080,nm:'Square',hint:'Instagram feed'},
  '16x9':{W:1920,H:1080,nm:'Wide',hint:'YouTube, X'}
};
const VID_FPS=30;
const VID={fmt:'9x16',grid:true,theme:'light',reps:4,countIn:true,click:false};
VID.theme=document.documentElement.dataset.theme==='dark'?'dark':'light'; // first time: the app's own
try{Object.assign(VID,JSON.parse(localStorage.getItem('ritmo.video')||'{}'))}catch(e){}
function saveVid(){try{localStorage.setItem('ritmo.video',JSON.stringify(VID))}catch(e){}}

/* ─── colors: the app's own CSS variables (theme, palette, accent), read for the
   video's theme even when the app shows the other one ─── */
function vidColors(theme){
  const root=document.documentElement,was=root.dataset.theme;
  root.dataset.theme=theme;syncAATheme();
  // the variables point at aa tokens (some through color-mix), so let the browser resolve each to rgb for the canvas
  const cs=getComputedStyle(root),probe=document.createElement('i');probe.style.display='none';document.body.appendChild(probe);
  const v=n=>{const raw=cs.getPropertyValue(n).trim();if(!raw) return raw;probe.style.color='';probe.style.color=raw;return probe.style.color?getComputedStyle(probe).color:raw};
  const c={desk:v('--desk'),surf:v('--surf'),pri:v('--pri'),sec:v('--sec'),mut:v('--mut'),fnt:v('--fnt'),
    cell:v('--bg-c'),ink:v('--cell-ink'),mark:v('--cell-mark'),markO:v('--cell-mark-o'),accent:v('--on-ink'),
    on:{sticking:v('--c-stick'),hihat:v('--c-hh'),tom1:v('--c-tom'),snare:v('--c-sn'),tom2:v('--c-tom'),kick:v('--c-kick')},
    font:getComputedStyle(document.body).fontFamily};
  probe.remove();root.dataset.theme=was;syncAATheme();
  return c;
}

/* ─── the music: the play model, and the engine's notation rendered for the video ─── */
const VID_SUB_Q={'8n':.5,'16n':.25,'32n':.125,'8t':1/3,'16t':1/6,'32t':1/12}; // a step, in quarter notes
function vidModel(){
  const pm=buildPlayModel(); // the whole groove, not Practice's loop range
  pm.from=0;pm.to=pm.len;
  const toms=S.showToms;
  const sounds=j=>!!(pm.v.hihat[j]||pm.v.snare[j]||pm.v.kick[j]||(toms&&(pm.v.tom1[j]||pm.v.tom2[j])));
  // the engine's note index for each step (= # of sounding steps so far); rests keep the last note lit
  const noteAt=[];let idx=-1;
  for(let j=0;j<pm.len;j++){if(sounds(j))idx++;noteAt.push(idx)}
  pm.noteAt=noteAt;
  pm.stepSec=60/S.bpm*(VID_SUB_Q[pm.sub]||.25);
  pm.barSteps=permActive()?pm.len/permSheet().length:spm();
  return pm;
}
// The notation SVG for the video: the engine, without the title (the video sets
// its own), one measure per line in tall formats, two in wide. Returns the lines
// stacked into one SVG plus every note's box (abcNoteNum rects) in its units.
function vidNotation(fmt){
  let abc;
  if(permActive()) abc=permutationABC();
  else{
    const url=stateToGrooveUrl().replace(/&(Title|Author)=[^&]*/g,'');
    const per=fmt==='16x9'?2:1,w=fmt==='9x16'?Math.max(440,spm()*26):Math.max(per===2?1000:560,spm()*per*22);
    abc=joinMeasureLines(grooveABC(GU.getGrooveDataFromUrlString(url),w),per);
  }
  const box=document.createElement('div');
  box.style.cssText='position:fixed;left:-99999px;top:0;visibility:hidden';
  box.innerHTML=staffLines(GU.renderABCtoSVG(abc).svg);
  document.body.appendChild(box);
  const svgs=[...box.querySelectorAll('svg')];
  const dims=svgs.map(s=>{const vb=(s.getAttribute('viewBox')||'').split(' ').map(Number);return{w:vb[2]||s.getBoundingClientRect().width,h:vb[3]||s.getBoundingClientRect().height}});
  const W=Math.max(...dims.map(d=>d.w))+2,H=dims.reduce((a,d)=>a+d.h,0);
  const notes=[];let y=0,inner='';
  svgs.forEach((s,i)=>{
    const sr=s.getBoundingClientRect(),k=dims[i].w/(sr.width||dims[i].w);
    s.querySelectorAll('rect[id^="abcNoteNum_"]').forEach(r=>{
      const n=+r.id.split('_').pop(),b=r.getBoundingClientRect();
      notes[n]={x:(b.left-sr.left)*k,y:(b.top-sr.top)*k+y,w:b.width*k,h:b.height*k};
    });
    const c=s.cloneNode(true);
    c.setAttribute('x',0);c.setAttribute('y',y);c.setAttribute('width',dims[i].w);c.setAttribute('height',dims[i].h);c.setAttribute('overflow','visible');
    inner+=new XMLSerializer().serializeToString(c);y+=dims[i].h;
  });
  box.remove();
  return {svg:'<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'">'+inner+'</svg>',W,H,notes};
}
function vidImage(svg,scale){
  return new Promise((ok,bad)=>{
    const img=new Image();img.onload=()=>ok(img);img.onerror=bad;
    // rasterize at the size it's drawn, so the staff stays sharp
    const s=svg.replace(/width="([\d.]+)" height="([\d.]+)"/,(m,w,h)=>'width="'+(w*scale)+'" height="'+(h*scale)+'"');
    img.src='data:image/svg+xml;base64,'+btoa(unescape(encodeURIComponent(s)));
  });
}

/* ─── the scene: what a frame at time t looks like ─── */
async function vidScene(opts){
  const F=VID_FMT[opts.fmt],W=F.W,H=F.H,C=vidColors(opts.theme),pm=vidModel(),nt=vidNotation(opts.fmt);
  const wide=opts.fmt==='16x9',sq=opts.fmt==='1x1';
  const pad=wide?96:72,innerW=W-2*pad;
  const rows=opts.grid&&!permActive()?INSTS.filter(i=>!((i.id==='sticking'&&!S.showStick)||((i.id==='tom1'||i.id==='tom2')&&!S.showToms)||(oneLine()&&ONE_LINE_OFF.includes(i.id)))):[];
  // vertical layout, top to bottom: title block, sheet, grid, footer
  const titleH=sq?140:wide?150:190,footH=sq?56:72;
  const cellGap=6,rowGap=8,lblW=wide?64:72;
  const barSteps=pm.barSteps,beats=S.tsNum,perBeat=barSteps/beats;
  const cellW=rows.length?Math.min(wide?44:56,(innerW-lblW-(barSteps-1)*cellGap-(beats-1)*12)/barSteps):0;
  const cellH=rows.length?Math.min(52,Math.max(28,cellW)):0;
  const gridH=rows.length?rows.length*cellH+(rows.length-1)*rowGap+40:0;
  const sheetPad=wide?40:32;
  const availH=H-pad*2-titleH-footH-(gridH?gridH+40:0);
  let scale=Math.min((innerW-2*sheetPad)/nt.W,(availH-2*sheetPad)/nt.H);
  scale=Math.min(scale,wide?2.4:2.6);
  const sw=nt.W*scale+2*sheetPad,sh=nt.H*scale+2*sheetPad;
  // the title, sheet and grid sit together as one block, centered in the frame
  const block=titleH+sh+(gridH?gridH+40:0);
  const top=Math.max(pad,(H-footH-block)/2);
  const sx=(W-sw)/2,sy=top+titleH,gy=sy+sh+40,ty=top;
  const img=await vidImage(nt.svg,scale*2);
  const title=(document.getElementById('titleIn').value||'').trim()||'Untitled groove';
  const author=(document.getElementById('authorIn').value||'').trim();
  const meta=S.bpm+' BPM · '+S.tsNum+'/'+S.tsDen+' · '+divLabel();
  const ci=opts.countIn?barSteps*pm.stepSec:0;
  const loopSec=pm.len*pm.stepSec,dur=ci+opts.reps*loopSec+1.2;
  const font=(w,s)=>w+' '+s+'px '+C.font;
  const rr=(ctx,x,y,w,h,r)=>{ctx.beginPath();ctx.roundRect(x,y,w,h,r)};
  // where the music is at time t: step in the groove (-1 = counting in / ended)
  function at(t){
    if(t<ci) return {count:Math.floor(t/(ci/beats))+1,step:-1};
    const g=t-ci;if(g>=opts.reps*loopSec) return {step:-1,end:true};
    return {step:Math.floor(g/pm.stepSec)%pm.len};
  }
  function draw(ctx,t){
    const p=at(t);
    ctx.fillStyle=C.desk;ctx.fillRect(0,0,W,H);
    // title block
    ctx.textBaseline='alphabetic';ctx.textAlign=wide?'left':'center';
    const tx=wide?pad:W/2;
    ctx.fillStyle=C.pri;ctx.font=font(600,wide?48:sq?48:60);
    ctx.fillText(title,tx,ty+(wide?52:sq?52:68),innerW);
    ctx.fillStyle=C.mut;ctx.font=font(400,wide?28:sq?28:34);
    ctx.fillText(author?author+'  ·  '+meta:meta,tx,ty+(wide?96:sq?96:122),innerW);
    // the sheet of paper (always white, like the app)
    ctx.save();ctx.shadowColor='rgba(0,0,0,.08)';ctx.shadowBlur=24;ctx.shadowOffsetY=6;
    ctx.fillStyle='#fff';rr(ctx,sx,sy,sw,sh,8);ctx.fill();ctx.restore();
    const ox=sx+sheetPad,oy=sy+sheetPad;
    // playing note: a tint behind it, like the app's highlight
    if(p.step>=0){
      const n=nt.notes[pm.noteAt[p.step]];
      if(n){ctx.save();ctx.globalAlpha=.28;ctx.fillStyle=C.accent;rr(ctx,ox+n.x*scale-4,oy+n.y*scale-4,n.w*scale+8,n.h*scale+8,6);ctx.fill();ctx.restore();}
    }
    ctx.drawImage(img,ox,oy,nt.W*scale,nt.H*scale);
    // count-in: the beat number over the sheet's corner
    if(p.count){
      const r=wide?36:44,cx=sx+sw-r-16,cy=sy-r-20;
      ctx.fillStyle=C.accent;ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#fff';ctx.font=font(600,r);ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(p.count,cx,cy+2);
    }
    // the grid: the bar that's playing, with its playhead
    if(rows.length){
      const bar=p.step>=0?Math.floor(p.step/barSteps):0,b0=bar*barSteps;
      const gw=lblW+barSteps*cellW+(barSteps-1)*cellGap+(beats-1)*12,gx=(W-gw)/2;
      ctx.textBaseline='middle';
      // beat numbers
      ctx.fillStyle=C.mut;ctx.font=font(500,wide?18:22);ctx.textAlign='center';
      const cx=i=>gx+lblW+i*(cellW+cellGap)+Math.floor(i/perBeat)*12;
      for(let b=0;b<beats;b++) ctx.fillText(String(b+1),cx(b*perBeat)+cellW/2,gy+14);
      if(Math.ceil(pm.len/barSteps)>1){ctx.textAlign='right';ctx.fillStyle=C.fnt;ctx.fillText('Bar '+(bar+1)+' of '+Math.ceil(pm.len/barSteps),gx+gw,gy+14)}
      rows.forEach((r,ri)=>{
        const y=gy+40+ri*(cellH+rowGap);
        ctx.textAlign='left';ctx.fillStyle=C.sec;ctx.font=font(500,wide?18:22);ctx.fillText(r.lb,gx,y+cellH/2);
        for(let i=0;i<barSteps;i++){
          const v=S.pattern[r.id][b0+i],x=cx(i),ph=p.step===b0+i;
          const shown=v&&!(oneLine()&&ONE_LINE_OFF.includes(r.id));
          ctx.fillStyle=shown?C.on[r.id]:C.cell;rr(ctx,x,y,cellW,cellH,6);ctx.fill();
          if(ph){
            ctx.save();
            if(shown){ctx.globalAlpha=.35;ctx.fillStyle='#fff';ctx.fill();}
            else{ctx.globalAlpha=.22;ctx.fillStyle=C.accent;ctx.fill();ctx.globalAlpha=.6;ctx.lineWidth=3;ctx.strokeStyle=C.accent;rr(ctx,x+1.5,y+1.5,cellW-3,cellH-3,5);ctx.stroke();}
            ctx.restore();
          }
          if(shown){
            if(v==='X'||v==='O'){ctx.fillStyle=C.mark;ctx.fillRect(x+4,y+cellH-4,cellW-8,3)}
            if(v==='o'&&r.id==='hihat'){ctx.strokeStyle=C.markO;ctx.lineWidth=3;rr(ctx,x+2.5,y+2.5,cellW-5,cellH-5,4);ctx.stroke()}
            const ch=charFor(r.id,v);
            if(ch){ctx.fillStyle=C.ink;ctx.textAlign='center';ctx.font=font(500,v==='g'?cellH*.32:cellH*.38);ctx.fillText(ch,x+cellW/2,y+cellH/2+1)}
          }
        }
      });
    }
    // footer
    ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.fillStyle=C.fnt;ctx.font=font(600,wide?24:28);
    ctx.fillText('Ritmo',W/2,H-pad+(sq?8:0));
    // fade out over the ring-out
    const fade=Math.max(0,Math.min(1,(t-(dur-0.6))/0.6));
    if(fade>0){ctx.save();ctx.globalAlpha=fade;ctx.fillStyle=C.desk;ctx.fillRect(0,0,W,H);ctx.restore()}
  }
  return {W,H,dur,draw,pm,ci,loopSec};
}
function divLabel(){
  const t={8:'1/8',16:'1/16',32:'1/32',12:'1/8 triplets',24:'1/16 triplets',48:'1/32 triplets'};
  return t[S.div]||('1/'+S.div);
}

/* ─── sound: the same samples, rendered offline (mixer levels, metronome click) ─── */
async function vidAudio(sc,opts,rate){
  initAudio();await Tone.loaded();
  const pm=sc.pm,len=Math.ceil(sc.dur*rate);
  const ctx=new OfflineAudioContext(2,len,rate);
  const comp=ctx.createDynamicsCompressor();comp.threshold.value=-18;comp.ratio.value=4;comp.connect(ctx.destination);
  const hit=(key,time)=>{
    if(!players.has(key)) return;
    const buf=players.player(key).buffer.get();if(!buf) return;
    const db=mixDb(mixChOf(key))+(key==='met_sub'?-9:0);if(db===-Infinity) return;
    const s=ctx.createBufferSource(),g=ctx.createGain();s.buffer=buf;g.gain.value=Math.pow(10,db/20);
    s.connect(g);g.connect(comp);s.start(time);
  };
  const keys=(inst,type)=>{
    if(!type) return [];
    if(inst==='hihat') return ['hh_'+type];
    if(inst==='snare') return ['sn_'+type];
    if(inst==='kick') return type==='of'?['kk_o','kk_f']:['kk_'+type];
    if(inst==='tom1') return S.showToms?['t1_o']:[];
    if(inst==='tom2') return S.showToms?['t2_o']:[];
    return [];
  };
  const t0=0,beat=pm.spb;
  // count-in: a click on every beat, beat 1 high
  if(opts.countIn) for(let b=0;b<S.tsNum;b++) hit(b?'met_lo':'met_hi',t0+b*beat*pm.stepSec);
  for(let r=0;r<opts.reps;r++) for(let j=0;j<pm.len;j++){
    const time=t0+sc.ci+(r*pm.len+j)*pm.stepSec;
    INSTS.forEach(i=>keys(i.id,pm.v[i.id][j]).forEach(k=>hit(k,time)));
    if(opts.click&&j%beat===0) hit(j%pm.barSteps===0?'met_hi':'met_lo',time);
  }
  return ctx.startRendering();
}

/* ─── encoding: WebCodecs → MP4 ─── */
function loadMuxer(){
  if(window.Mp4Muxer) return Promise.resolve();
  return new Promise((ok,bad)=>{const s=document.createElement('script');s.src='app/mp4-muxer.js';s.onload=ok;s.onerror=bad;document.head.appendChild(s)});
}
async function vidCodecs(W,H){
  if(!window.VideoEncoder||!window.AudioEncoder) return null;
  const vids=[['avc','avc1.640028'],['avc','avc1.4d0028'],['vp9','vp09.00.40.08']];
  const auds=[['aac','mp4a.40.2'],['opus','opus']];
  let v=null,a=null;
  for(const [m,c] of vids){try{if((await VideoEncoder.isConfigSupported({codec:c,width:W,height:H,bitrate:8e6,framerate:VID_FPS})).supported){v={m,c};break}}catch(e){}}
  for(const [m,c] of auds){try{if((await AudioEncoder.isConfigSupported({codec:c,sampleRate:48000,numberOfChannels:2,bitrate:192000})).supported){a={m,c};break}}catch(e){}}
  return v&&a?{v,a}:null;
}
async function renderVideo(opts,onProgress){
  const sc=await vidScene(opts),{W,H}=sc;
  const codecs=await vidCodecs(W,H);
  if(!codecs) throw new Error('This browser can’t encode video. Try Chrome or Safari.');
  await loadMuxer();
  const rate=48000,audio=await vidAudio(sc,opts,rate);
  const target=new Mp4Muxer.ArrayBufferTarget();
  const mux=new Mp4Muxer.Muxer({target,fastStart:'in-memory',firstTimestampBehavior:'offset',
    video:{codec:codecs.v.m,width:W,height:H,frameRate:VID_FPS},
    audio:{codec:codecs.a.m,numberOfChannels:2,sampleRate:rate}});
  let err=null;
  const ve=new VideoEncoder({output:(c,m)=>mux.addVideoChunk(c,m),error:e=>err=e});
  ve.configure({codec:codecs.v.c,width:W,height:H,bitrate:W*H>1.5e6?10e6:7e6,framerate:VID_FPS,latencyMode:'quality'});
  const ae=new AudioEncoder({output:(c,m)=>mux.addAudioChunk(c,m),error:e=>err=e});
  ae.configure({codec:codecs.a.c,sampleRate:rate,numberOfChannels:2,bitrate:192000});
  // sound first (quick), then the frames
  const L=audio.getChannelData(0),R=audio.getChannelData(1),N=audio.length,CH=4800;
  for(let i=0;i<N;i+=CH){
    const n=Math.min(CH,N-i),d=new Float32Array(n*2);d.set(L.subarray(i,i+n),0);d.set(R.subarray(i,i+n),n);
    const ad=new AudioData({format:'f32-planar',sampleRate:rate,numberOfFrames:n,numberOfChannels:2,timestamp:Math.round(i/rate*1e6),data:d});
    ae.encode(ad);ad.close();
  }
  const cv=document.createElement('canvas');cv.width=W;cv.height=H;const ctx=cv.getContext('2d');
  const frames=Math.ceil(sc.dur*VID_FPS),fd=1e6/VID_FPS;
  for(let f=0;f<frames;f++){
    if(err) throw err;
    sc.draw(ctx,f/VID_FPS);
    const vf=new VideoFrame(cv,{timestamp:Math.round(f*fd),duration:Math.round(fd)});
    ve.encode(vf,{keyFrame:f%(VID_FPS*2)===0});vf.close();
    if(ve.encodeQueueSize>8) await new Promise(r=>{const w=()=>ve.encodeQueueSize>4?setTimeout(w,4):r();w()});
    if(f%10===0){onProgress&&onProgress(f/frames);await new Promise(r=>setTimeout(r,0))}
  }
  await ve.flush();await ae.flush();
  if(err) throw err;
  mux.finalize();
  return {blob:new Blob([target.buffer],{type:'video/mp4'}),codecs,sec:sc.dur};
}
function vidFileName(){
  const t=(document.getElementById('titleIn').value||'').trim()||'groove';
  return t.replace(/[\\/:*?"<>|]+/g,'').slice(0,60)+'.mp4';
}

/* ─── the dialog: a live preview and four choices ─── */
let VID_DLG=null;
function buildVideoDialog(){
  const el=(tag,cls,html)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(html!=null)e.innerHTML=html;return e};
  const ov=el('div','ly-modal-ov vid-ov');ov.hidden=true;
  const m=el('div','ly-modal vid-dlg');m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');m.setAttribute('aria-labelledby','vidT');
  const prev=el('div','vid-prev'),cv=el('canvas','vid-cv');prev.appendChild(cv);
  const side=el('div','vid-side');
  side.appendChild(el('div','ly-modal-h','Record video'));side.firstChild.id='vidT';
  side.appendChild(el('p','ly-modal-p','The groove playing, with its notation and sound, ready to post or send.'));
  const fld=(lbl,node)=>{const l=el('div','ly-fld');l.append(el('span','ly-fld-l',lbl),node);side.appendChild(l);return l};
  const seg=(key,opts)=>{
    const s=el('div','seg aa-group');s.dataset.variant='tray';
    opts.forEach(([v,lb])=>{const b=el('button','seg-b aa-btn',lb);b.type='button';b.dataset.v=v;
      b.addEventListener('click',()=>{VID[key]=typeof VID[key]==='number'?+v:typeof VID[key]==='boolean'?v==='1':v;saveVid();syncVideoDialog(true)});s.appendChild(b)});
    s.dataset.key=key;return s;
  };
  fld('Format',seg('fmt',Object.keys(VID_FMT).map(k=>[k,VID_FMT[k].nm])));
  VID_DLG={ov,m,cv,prev};
  VID_DLG.hint=el('span','vid-hint');side.querySelector('.ly-fld:last-of-type').appendChild(VID_DLG.hint);
  VID_DLG.gridF=fld('Grid',seg('grid',[['1','Shown'],['0','Hidden']]));
  fld('Background',seg('theme',[['light','Light'],['dark','Dark']]));
  fld('Length',seg('reps',[['2','2×'],['4','4×'],['8','8×']]));
  fld('Count-in',seg('countIn',[['0','Off'],['1','1 bar']]));
  fld('Click',seg('click',[['0','Off'],['1','On']]));
  VID_DLG.len=el('span','vid-len');
  const go=el('button','aa-btn','Export video');go.type='button';go.dataset.variant='primary';
  const cancel=el('button','aa-btn','Cancel');cancel.type='button';
  const foot=el('div','ly-modal-f vid-f');foot.append(VID_DLG.len,cancel,go);side.appendChild(foot);
  VID_DLG.go=go;VID_DLG.cancel=cancel;
  m.append(prev,side);ov.appendChild(m);document.body.appendChild(ov);
  const close=()=>{if(VID_DLG.busy)return;ov.hidden=true;cancelAnimationFrame(VID_DLG.raf)};
  go.addEventListener('click',exportVideo);
  cancel.addEventListener('click',close);
  ov.addEventListener('mousedown',e=>{if(e.target===ov)close()});
  ov.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();close()}});
}
// Rebuilds the scene and loops it silently in the preview (sound is in the file)
let vidGen=0;
async function syncVideoDialog(rebuild){
  const D=VID_DLG;
  D.m.querySelectorAll('.seg[data-key]').forEach(s=>{
    const v=VID[s.dataset.key],sv=typeof v==='boolean'?(v?'1':'0'):String(v);
    s.querySelectorAll('.seg-b').forEach(b=>segOn(b,b.dataset.v===sv));
  });
  D.hint.textContent=VID_FMT[VID.fmt].hint;
  D.gridF.hidden=permActive();
  D.prev.dataset.fmt=VID.fmt;
  if(!rebuild) return;
  const gen=++vidGen,sc=await vidScene(VID);if(gen!==vidGen) return;
  D.sc=sc;D.len.textContent=Math.round(sc.dur)+' s';
  const k=2,cv=D.cv;cv.width=sc.W/k;cv.height=sc.H/k;
  const ctx=cv.getContext('2d');ctx.setTransform(1/k,0,0,1/k,0,0);
  const t0=performance.now();cancelAnimationFrame(D.raf);
  const tick=()=>{if(D.ov.hidden)return;sc.draw(ctx,((performance.now()-t0)/1000)%sc.dur);D.raf=requestAnimationFrame(tick)};
  tick();
}
async function exportVideo(){
  const D=VID_DLG;if(D.busy) return;
  D.busy=true;D.go.disabled=true;D.cancel.disabled=true;
  const label=D.go.textContent;
  try{
    const out=await renderVideo(Object.assign({},VID),p=>{D.go.textContent='Rendering '+Math.round(p*100)+'%'});
    D.go.textContent='Saving…';
    const file=new File([out.blob],vidFileName(),{type:'video/mp4'});
    window.__ritmoLastVideo=out; // for checks
    // phones: the share sheet (Instagram, TikTok, Messages…); elsewhere a download
    if(window.ritmoSaveFile) await window.ritmoSaveFile(file); // a host that saves files itself (the preview copy)
    else if(matchMedia('(pointer:coarse)').matches&&navigator.canShare&&navigator.canShare({files:[file]})){
      try{await navigator.share({files:[file],title:file.name})}catch(e){}
    }else{
      const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=file.name;
      document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
    }
    D.go.textContent='Saved';setTimeout(()=>{D.go.textContent=label},1600);
  }catch(e){
    console.error('Video export failed:',e);D.go.textContent=label;
    D.len.textContent=e&&e.message||'Export failed';
  }finally{D.busy=false;D.go.disabled=false;D.cancel.disabled=false}
}
function openVideoDialog(){
  if(!VID_DLG) buildVideoDialog();
  if(typeof closePops==='function') closePops(null);
  document.body.classList.remove('side-m');
  VID_DLG.ov.hidden=false;
  syncVideoDialog(true);
  VID_DLG.go.focus({preventScroll:true});VID_DLG.m.scrollTop=0;
}
