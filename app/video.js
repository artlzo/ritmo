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
// What can be left out of the picture, in the order the dialog lists it
const VID_SHOW=[['title','Title'],['author','Author'],['tempo','Tempo'],['meter','Time signature'],['div','Subdivision'],['grid','Grid'],['beats','Beat numbers'],['brand','Ritmo']];
const VID_COLORS=[['#d9d3f7','Lavender'],['#eadfcb','Sand'],['#f26b3a','Orange'],['#2f5bea','Blue']];
// bg: 'light' or 'dark' (the app's own colors), a #hex color, or 'image' (VID_IMG)
const VID={fmt:'9x16',bg:'light',hex:'#1f7a53',reps:4,countIn:true,click:false,show:{}};
VID_SHOW.forEach(([k])=>{VID.show[k]=true});
VID.bg=document.documentElement.dataset.theme==='dark'?'dark':'light'; // first time: the app's own
try{
  const o=JSON.parse(localStorage.getItem('ritmo.video')||'{}');
  ['fmt','bg','hex','reps','countIn','click'].forEach(k=>{if(typeof o[k]===typeof VID[k])VID[k]=o[k]});
  if(!o.bg&&o.theme) VID.bg=o.theme==='dark'?'dark':'light';   // saved before there were more backgrounds
  if(o.grid===false) VID.show.grid=false;
  VID_SHOW.forEach(([k])=>{if(o.show&&typeof o.show[k]==='boolean')VID.show[k]=o.show[k]});
}catch(e){}
let VID_IMG=null; // the background picture, a canvas; only kept while the page is open (too big for localStorage)
function saveVid(){try{localStorage.setItem('ritmo.video',JSON.stringify(Object.assign({},VID,VID.bg==='image'?{bg:'light'}:null)))}catch(e){}}

/* ─── the background ─── */
function vidLum(r,g,b){const f=v=>{v/=255;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4)};return .2126*f(r)+.7152*f(g)+.0722*f(b)}
// 'dark' = light text reads better on it (the text color with the higher contrast wins)
function vidTone(bg){
  if(bg==='light'||bg==='dark') return bg;
  let l;
  if(bg==='image'){
    const c=document.createElement('canvas');c.width=c.height=16;const x=c.getContext('2d',{willReadFrequently:true});
    x.drawImage(VID_IMG,0,0,16,16);const d=x.getImageData(0,0,16,16).data;l=0;
    for(let i=0;i<d.length;i+=4) l+=vidLum(d[i],d[i+1],d[i+2])/256;
  }else l=vidLum(...[1,3,5].map(i=>parseInt(bg.slice(i,i+2),16)));
  return 1.05/(l+.05)>(l+.05)/.05?'dark':'light';
}
// A picked file as a canvas, scaled down to what a video needs
async function vidLoadImage(file){
  const url=URL.createObjectURL(file);
  try{
    const img=new Image();img.src=url;await img.decode();
    const k=Math.min(1,2400/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas');
    c.width=Math.max(1,Math.round(img.naturalWidth*k));c.height=Math.max(1,Math.round(img.naturalHeight*k));
    const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);
    return c;
  }finally{URL.revokeObjectURL(url)}
}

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
function vidNotation(fmt,meter){
  let abc;
  if(permActive()) abc=permutationABC();
  else{
    const url=stateToGrooveUrl().replace(/&(Title|Author)=[^&]*/g,'');
    const per=fmt==='16x9'?2:1,w=fmt==='9x16'?Math.max(440,spm()*26):Math.max(per===2?1000:560,spm()*per*22);
    abc=joinMeasureLines(grooveABC(GU.getGrooveDataFromUrlString(url),w),per);
  }
  if(!meter) abc=abc.replace(/^M:.*$/gm,'M:none'); // no time signature on the staff; the notes close up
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
  const F=VID_FMT[opts.fmt],W=F.W,H=F.H,on=opts.show;
  const own=opts.bg==='light'||opts.bg==='dark',tone=vidTone(opts.bg); // own = the app's desk; else a color or a picture
  const C=vidColors(own?tone:'light'),pm=vidModel(),nt=vidNotation(opts.fmt,on.meter);
  if(!own){
    // on a color or a picture: plain ink that reads on it
    const ink=tone==='dark'?'255,255,255':'0,0,0';
    C.desk=opts.bg==='image'?(tone==='dark'?'#000':'#fff'):opts.bg;
    C.tPri='rgb('+ink+')';C.tMut='rgba('+ink+',.78)';C.badge=C.tPri;C.badgeInk=C.desk;
  }else{C.tPri=C.pri;C.tMut=C.mut;C.badge=C.accent;C.badgeInk='#fff'}
  const wide=opts.fmt==='16x9',sq=opts.fmt==='1x1';
  const pad=wide?96:72,innerW=W-2*pad;
  const rows=on.grid&&!permActive()?INSTS.filter(i=>!((i.id==='sticking'&&!S.showStick)||((i.id==='tom1'||i.id==='tom2')&&!S.showToms)||(oneLine()&&ONE_LINE_OFF.includes(i.id)))):[];
  // the words: a title line and a details line, either can be off
  const title=on.title?(document.getElementById('titleIn').value||'').trim()||'Untitled groove':'';
  const author=on.author?(document.getElementById('authorIn').value||'').trim():'';
  const facts=[on.tempo&&S.bpm+' BPM',on.meter&&S.tsNum+'/'+S.tsDen,on.div&&divLabel()].filter(Boolean).join(' · ');
  const meta=[author,facts].filter(Boolean).join('  ·  ');
  // vertical layout, top to bottom: words, sheet, grid, footer
  const small=wide||sq,titleY=title?(small?52:68):0,metaPx=small?28:34,metaY=meta?(title?titleY+(small?44:54):metaPx):0;
  const titleH=title||meta?Math.max(titleY,metaY)+(wide?54:sq?44:68):0,footH=on.brand?(sq?56:72):0;
  const badgeR=wide?36:44,topMin=titleH?pad:Math.max(pad,opts.countIn?2*badgeR+32:0); // the count-in number sits over the sheet
  const cellGap=6,rowGap=8,lblW=wide?64:72,gPad=own?0:28,gHead=on.beats?40:0; // on a color or a picture the grid gets a white panel, like the sheet
  const barSteps=pm.barSteps,beats=S.tsNum,perBeat=barSteps/beats;
  const cellW=rows.length?Math.min(wide?44:56,(innerW-2*gPad-lblW-(barSteps-1)*cellGap-(beats-1)*12)/barSteps):0;
  const cellH=rows.length?Math.min(52,Math.max(28,cellW)):0;
  const gridH=rows.length?rows.length*cellH+(rows.length-1)*rowGap+gHead+2*gPad:0;
  const gridGap=own?40:24;
  const sheetPad=wide?40:32;
  const availH=H-topMin-pad-titleH-footH-(gridH?gridH+gridGap:0);
  let scale=Math.min((innerW-2*sheetPad)/nt.W,(availH-2*sheetPad)/nt.H);
  scale=Math.min(scale,wide?2.4:2.6);
  const gw=lblW+barSteps*cellW+(barSteps-1)*cellGap+(beats-1)*12; // the grid's width, labels included
  const sw=Math.max(nt.W*scale+2*sheetPad,rows.length&&gPad?gw+2*gPad:0),sh=nt.H*scale+2*sheetPad;
  // the words, sheet and grid sit together as one block, centered in the frame
  const block=titleH+sh+(gridH?gridH+gridGap:0);
  const top=Math.max(topMin,(H-footH-block)/2);
  const sx=(W-sw)/2,sy=top+titleH,gy=sy+sh+gridGap+gPad,ty=top;
  const img=await vidImage(nt.svg,scale*2);
  const ci=opts.countIn?barSteps*pm.stepSec:0;
  const loopSec=pm.len*pm.stepSec,dur=ci+opts.reps*loopSec+1.2;
  const font=(w,s)=>w+' '+s+'px '+C.font;
  const rr=(ctx,x,y,w,h,r)=>{ctx.beginPath();ctx.roundRect(x,y,w,h,r)};
  // the backdrop, drawn once
  const back=document.createElement('canvas');back.width=W;back.height=H;
  {const x=back.getContext('2d');x.fillStyle=C.desk;x.fillRect(0,0,W,H);
    if(opts.bg==='image'){
      const k=Math.max(W/VID_IMG.width,H/VID_IMG.height),w=VID_IMG.width*k,h=VID_IMG.height*k;
      x.imageSmoothingQuality='high';x.drawImage(VID_IMG,(W-w)/2,(H-h)/2,w,h);
      if(title||meta||on.brand){x.globalAlpha=.32;x.fillRect(0,0,W,H)} // a veil, so the words read; none without words
    }}
  // where the music is at time t: step in the groove (-1 = counting in / ended)
  function at(t){
    if(t<ci) return {count:Math.floor(t/(ci/beats))+1,step:-1};
    const g=t-ci;if(g>=opts.reps*loopSec) return {step:-1,end:true};
    return {step:Math.floor(g/pm.stepSec)%pm.len};
  }
  function draw(ctx,t){
    const p=at(t);
    ctx.drawImage(back,0,0);
    // the words
    ctx.textBaseline='alphabetic';ctx.textAlign=wide?'left':'center';
    const tx=wide?pad:W/2;
    if(title){ctx.fillStyle=C.tPri;ctx.font=font(600,small?48:60);ctx.fillText(title,tx,ty+titleY,innerW)}
    if(meta){ctx.fillStyle=C.tMut;ctx.font=font(400,metaPx);ctx.fillText(meta,tx,ty+metaY,innerW)}
    // the sheet of paper (always white, like the app)
    ctx.save();ctx.shadowColor='rgba(0,0,0,.08)';ctx.shadowBlur=24;ctx.shadowOffsetY=6;
    ctx.fillStyle='#fff';rr(ctx,sx,sy,sw,sh,8);ctx.fill();ctx.restore();
    const ox=(W-nt.W*scale)/2,oy=sy+sheetPad;
    // playing note: a tint behind it, like the app's highlight
    if(p.step>=0){
      const n=nt.notes[pm.noteAt[p.step]];
      if(n){ctx.save();ctx.globalAlpha=.28;ctx.fillStyle=C.accent;rr(ctx,ox+n.x*scale-4,oy+n.y*scale-4,n.w*scale+8,n.h*scale+8,6);ctx.fill();ctx.restore();}
    }
    ctx.drawImage(img,ox,oy,nt.W*scale,nt.H*scale);
    // count-in: the beat number over the sheet's corner
    if(p.count){
      const r=badgeR,cx=sx+sw-r-16,cy=sy-r-20;
      ctx.fillStyle=C.badge;ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.fill();
      ctx.fillStyle=C.badgeInk;ctx.font=font(600,r);ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(p.count,cx,cy+2);
    }
    // the grid: the bar that's playing, with its playhead
    if(rows.length){
      const bar=p.step>=0?Math.floor(p.step/barSteps):0,b0=bar*barSteps;
      const gx=(W-gw)/2;
      if(gPad){
        ctx.save();ctx.shadowColor='rgba(0,0,0,.08)';ctx.shadowBlur=24;ctx.shadowOffsetY=6;ctx.fillStyle=C.surf;
        rr(ctx,sx,gy-gPad,sw,gridH,8);ctx.fill();ctx.restore();
      }
      ctx.textBaseline='middle';
      // beat numbers
      ctx.fillStyle=C.mut;ctx.font=font(500,wide?18:22);ctx.textAlign='center';
      const cx=i=>gx+lblW+i*(cellW+cellGap)+Math.floor(i/perBeat)*12;
      if(on.beats) for(let b=0;b<beats;b++) ctx.fillText(String(b+1),cx(b*perBeat)+cellW/2,gy+14);
      if(on.beats&&Math.ceil(pm.len/barSteps)>1){ctx.textAlign='right';ctx.fillStyle=C.fnt;ctx.fillText('Bar '+(bar+1)+' of '+Math.ceil(pm.len/barSteps),gx+gw,gy+14)}
      rows.forEach((r,ri)=>{
        const y=gy+gHead+ri*(cellH+rowGap);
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
    if(on.brand){
      ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.fillStyle=own?C.fnt:C.tMut;ctx.font=font(600,wide?24:28);
      ctx.fillText('Ritmo',W/2,H-pad+(sq?8:0));
    }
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

/* ─── the dialog: a live preview, and compact rows like Export audio's ─── */
let VID_DLG=null;
function buildVideoDialog(){
  const ov=mk('div','ly-modal-ov vid-ov');ov.hidden=true;
  const m=mk('div','ly-modal vid-dlg');m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');m.setAttribute('aria-labelledby','vidT');m.tabIndex=-1;
  const prev=mk('div','vid-prev'),cv=mk('canvas','vid-cv');prev.appendChild(cv);
  const side=mk('div','vid-side'),hd=mk('div','tr-head'),ttl=mk('div','ly-modal-h','Record video'),x=mk('button','st-x',ico('x'));
  ttl.id='vidT';x.type='button';x.setAttribute('aria-label','Close');hd.append(ttl,x);
  const rows=mk('div','gp tr-rows');side.append(hd,rows);
  const row=(lb,...n)=>{const r=mk('div','gp-row');r.appendChild(mk('span','gp-l',lb));const c=mk('div','gp-c');c.append(...n);r.appendChild(c);rows.appendChild(r);return r};
  const set=(key,v)=>{VID[key]=v;saveVid();syncVideoDialog(true)};
  const seg=(key,opts)=>{const s=mk('div','seg gp-seg');s.dataset.key=key;
    opts.forEach(([v,lb])=>{const b=mk('button','seg-b',lb);b.type='button';b._v=v;b.addEventListener('click',()=>set(key,v));s.appendChild(b)});return s};
  row('Format',seg('fmt',Object.keys(VID_FMT).map(k=>[k,VID_FMT[k].nm])));
  // Background: the app's light and dark, a few colors, any color, a picture
  const sws=mk('div','vid-sws');sws.setAttribute('role','group');sws.setAttribute('aria-label','Background');
  const sw=(tag,lb,color)=>{const b=mk(tag,'vid-sw');b.title=lb;if(tag==='button'){b.type='button';b.setAttribute('aria-label',lb)}if(color)b.style.setProperty('--c',color);sws.appendChild(b);return b};
  [['light','Light',vidColors('light').desk],['dark','Dark',vidColors('dark').desk],...VID_COLORS.map(([c,n])=>[c,n,c])].forEach(([v,lb,c])=>{
    const b=sw('button',lb,c);b.dataset.bg=v;b.addEventListener('click',()=>set('bg',v))});
  const any=sw('label','Any color');any.insertAdjacentHTML('beforeend',ico('pipette'));
  const pick=mk('input');pick.type='color';pick.setAttribute('aria-label','Any color');any.appendChild(pick);
  const own=()=>{VID.hex=pick.value;set('bg',pick.value)};
  pick.addEventListener('click',own);pick.addEventListener('input',own); // a click brings the last color back, then the picker changes it
  const pic=sw('button','Picture');pic.insertAdjacentHTML('beforeend',ico('image'));
  const file=mk('input');file.type='file';file.accept='image/*';file.hidden=true;sws.appendChild(file);
  pic.addEventListener('click',()=>{if(VID_IMG&&VID.bg!=='image') set('bg','image');else file.click()}); // again: choose another
  file.addEventListener('change',async()=>{
    const f=file.files[0];file.value='';if(!f) return;
    try{VID_IMG=await vidLoadImage(f)}catch(e){VID_DLG.len.textContent='That picture could not be opened';return}
    pic.style.backgroundImage='url('+vidThumb(VID_IMG)+')';set('bg','image');
  });
  row('Background',sws);
  // Show: everything that can be left out
  const chips=mk('div','aa-chips vid-chips');chips.dataset.variant='check';
  VID_SHOW.forEach(([k,lb])=>{const c=mk('label','aa-chip','<input type="checkbox"><span>'+lb+'</span>'),i=c.firstChild;i.dataset.show=k;
    i.addEventListener('change',()=>{VID.show[k]=i.checked;saveVid();syncVideoDialog(true)});chips.appendChild(c)});
  row('Show',chips).classList.add('vid-show');
  row('Length',seg('reps',[[2,'2×'],[4,'4×'],[8,'8×']]));
  const ci=trimSwitch('Count-in',v=>set('countIn',v)),ck=trimSwitch('Click',v=>set('click',v));
  row('Count-in',ci);row('Click',ck);
  const len=mk('span','vid-len'),go=mk('button','ly-primary','Export video'),foot=mk('div','ly-modal-f vid-f');go.type='button';
  foot.append(len,go);side.appendChild(foot);
  m.append(prev,side);ov.appendChild(m);document.body.appendChild(ov);
  VID_DLG={ov,m,cv,prev,x,go,len,any,pick,pic,ci,ck,t0:0};
  const close=()=>{if(VID_DLG.busy)return;ov.hidden=true;cancelAnimationFrame(VID_DLG.raf)};
  go.addEventListener('click',exportVideo);
  x.addEventListener('click',close);
  ov.addEventListener('mousedown',e=>{if(e.target===ov)close()});
  ov.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();close()}});
}
function vidThumb(img){
  const c=document.createElement('canvas');c.width=c.height=64;const k=64/Math.min(img.width,img.height);
  c.getContext('2d').drawImage(img,(64-img.width*k)/2,(64-img.height*k)/2,img.width*k,img.height*k);return c.toDataURL('image/jpeg',.8);
}
// Rebuilds the scene and loops it silently in the preview (sound is in the file)
let vidGen=0;
async function syncVideoDialog(rebuild){
  const D=VID_DLG;
  D.m.querySelectorAll('.seg[data-key] .seg-b').forEach(b=>{const on=b._v===VID[b.parentNode.dataset.key];b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))});
  const named=VID.bg==='image'||!!D.m.querySelector('.vid-sw[data-bg="'+VID.bg+'"]');
  D.m.querySelectorAll('.vid-sw[data-bg]').forEach(b=>{const on=b.dataset.bg===VID.bg;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))});
  D.any.classList.toggle('on',!named);D.any.style.setProperty('--c',named?'':VID.bg);D.any.dataset.tone=named?'':vidTone(VID.bg);D.pick.value=VID.hex;
  D.pic.classList.toggle('on',VID.bg==='image');D.pic.classList.toggle('has',!!VID_IMG);D.pic.setAttribute('aria-pressed',String(VID.bg==='image'));
  D.m.querySelectorAll('[data-show]').forEach(i=>{const k=i.dataset.show;
    i.checked=VID.show[k];
    i.disabled=k==='beats'&&!VID.show.grid; // they sit over the grid
    if(k==='author') i.parentNode.hidden=!(document.getElementById('authorIn').value||'').trim();
    if(k==='grid'||k==='beats') i.parentNode.hidden=permActive()});
  D.ci._in.checked=VID.countIn;D.ck._in.checked=VID.click;
  D.prev.dataset.fmt=VID.fmt;
  if(!rebuild) return;
  const gen=++vidGen,sc=await vidScene(VID);if(gen!==vidGen) return;
  if(!D.busy) D.len.textContent=Math.round(sc.dur)+' s · '+VID_FMT[VID.fmt].hint;
  const k=2,cv=D.cv;cv.width=sc.W/k;cv.height=sc.H/k;
  const ctx=cv.getContext('2d');ctx.setTransform(1/k,0,0,1/k,0,0);
  cancelAnimationFrame(D.raf); // it keeps playing from where it was, so a change shows in place
  const tick=()=>{if(D.ov.hidden)return;sc.draw(ctx,((performance.now()-D.t0)/1000)%sc.dur);D.raf=requestAnimationFrame(tick)};
  tick();
}
async function exportVideo(){
  const D=VID_DLG;if(D.busy) return;
  D.busy=true;D.go.disabled=true;D.x.disabled=true;
  const label=D.go.textContent;
  try{
    const out=await renderVideo(Object.assign({},VID),p=>{D.go.textContent='Rendering '+Math.round(p*100)+'%'});
    D.go.textContent='Saving…';
    const file=new File([out.blob],vidFileName(),{type:'video/mp4'});
    window.__ritmoLastVideo=out; // for checks
    await saveFile(file);
    D.go.textContent='Saved';setTimeout(()=>{D.go.textContent=label},1600);
  }catch(e){
    console.error('Video export failed:',e);D.go.textContent=label;
    D.len.textContent=e&&e.message||'Export failed';
  }finally{D.busy=false;D.go.disabled=false;D.x.disabled=false}
}
function openVideoDialog(){
  if(!VID_DLG) buildVideoDialog();
  if(typeof closePops==='function') closePops(null);
  document.body.classList.remove('side-m');
  VID_DLG.ov.hidden=false;VID_DLG.t0=performance.now();
  syncVideoDialog(true);
  VID_DLG.m.focus({preventScroll:true,focusVisible:false});VID_DLG.m.scrollTop=0;
}
