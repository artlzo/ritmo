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
// Vertical videos keep clear of what Reels, TikTok and Shorts put on top: the bar above, the caption below, the buttons
// on the right. The apps publish no exact map; these cover the figures creators go by (about 180, 380 and 150 px; the sheet's own margin adds to side).
const VID_SAFE={top:200,bottom:380,side:118};
// What can be left out of the picture, in the order the dialog lists it
const VID_SHOW=[['title','Title'],['author','Author'],['tempo','Tempo'],['meter','Time signature'],['div','Subdivision'],['grid','Grid'],['beats','Beat numbers'],['brand','Ritmo']];
const VID_COLORS=[['#d9d3f7','Lavender'],['#eadfcb','Sand'],['#f26b3a','Orange'],['#2f5bea','Blue']];
// bg: 'light' or 'dark' (the app's own colors), a #hex color, or 'image' (VID_IMG)
// size: 'large' = one bar at a time, as big as fits; 'regular' = every bar on the sheet
const VID={fmt:'9x16',size:'large',bg:'light',hex:'#1f7a53',reps:4,countIn:true,click:false,show:{}};
VID_SHOW.forEach(([k])=>{VID.show[k]=true});
VID.bg=document.documentElement.dataset.theme==='dark'?'dark':'light'; // first time: the app's own
try{
  const o=JSON.parse(localStorage.getItem('ritmo.video')||'{}');
  ['fmt','size','bg','hex','reps','countIn','click'].forEach(k=>{if(typeof o[k]===typeof VID[k])VID[k]=o[k]});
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
// Each bar over two staff lines, broken after half its beats. Gives null when the voices don't break at the same spot.
// at = the step the second line starts on.
function splitBars(abc,barSteps){
  const lines=abc.split('\n'),isMusic=l=>/\|\s*$/.test(l)&&!/^[%A-Za-z]:/.test(l)&&l.charAt(0)!=='%';
  const music=lines.map((l,i)=>i).filter(i=>isMusic(lines[i]));if(!music.length) return null;
  const toks=i=>lines[i].replace(/\|+\s*$/,'').trim().split(/\s+/),n=toks(music[0]).length,half=Math.ceil(n/2);
  if(n<2||music.some(i=>toks(i).length!==n)) return null;
  // the sticking voice comes first, one x (rest) or lettered x per note: its lengths say where the break falls
  const len=a=>a.reduce((t,k)=>t+[...k.matchAll(/x(\d*)/g)].reduce((u,m)=>u+(+m[1]||1),0),0),t0=toks(music[0]);
  const at=len(t0.slice(0,half))/len(t0)*barSteps;
  if(!(at>0&&at<barSteps)||Math.abs(at-Math.round(at))>1e-6) return null;
  music.forEach(i=>{const t=toks(i),bar=lines[i].match(/\|+\s*$/)[0];lines[i]=t.slice(0,half).join(' ')+'\n'+t.slice(half).join(' ')+' '+bar});
  return {abc:lines.join('\n'),at:Math.round(at)};
}
// The notation for the Large size: a page per bar, on one staff line or two. Lines are cropped to their ink and the
// staff sits at the same height on every page, so nothing jumps from bar to bar. fit(W,H) gives the scale a page of
// that size is drawn at; if its height is what limits it, the staff is set wider so it still fills the width (fullW px).
function vidPages(meter,per,barSteps,fit,fullW){
  const base=w=>{let a=grooveABC(GU.getGrooveDataFromUrlString(stateToGrooveUrl().replace(/&(Title|Author)=[^&]*/g,'')),w),at=0;
    if(per===2){const s=splitBars(a,barSteps);if(!s) return null;a=s.abc;at=s.at}
    a=a.replace(/^%%pagewidth .*$/m,'%%pagewidth '+Math.round(w*.75)+'px'); // the engine stops at 300, too wide for half a bar
    return {abc:meter?a:a.replace(/^M:.*$/gm,'M:none'),at}};
  const make=w=>{
    const b=base(w);if(!b) return null;
    const box=document.createElement('div');box.style.cssText='position:fixed;left:-99999px;top:0;visibility:hidden';
    box.innerHTML=staffLines(GU.renderABCtoSVG(b.abc).svg);document.body.appendChild(box);
    const L=[...box.querySelectorAll('svg')].map(el=>{
      const vb=el.getAttribute('viewBox').split(' ').map(Number),r=el.getBoundingClientRect(),k=vb[2]/r.width;
      let top=1e9,bot=-1e9,staff=0,widest=0;const notes=[];
      el.querySelectorAll('path,use,text,ellipse,circle,rect').forEach(e=>{
        if(e.closest('defs')) return;
        const q=e.getBoundingClientRect(),y=(q.top-r.top)*k,h=q.height*k,m=e.id.match(/^abcNoteNum_.*_(\d+)$/);
        if(m){notes[+m[1]]={x:(q.left-r.left)*k,y,w:q.width*k,h};return}
        if(!q.width&&!q.height) return;
        top=Math.min(top,y);bot=Math.max(bot,y+h);
        if(e.tagName==='path'&&e.classList.contains('stroke')&&q.width>widest){widest=q.width;staff=y+h/2}
      });
      return {w:vb[2],h:vb[3],src:(el.setAttribute('width',vb[2]),el.setAttribute('height',vb[3]),new XMLSerializer().serializeToString(el)),notes,up:staff-top+2,down:bot-staff+2,staff};
    });
    box.remove();
    if(L.length%per) return null;
    const up=Math.max(...L.map(l=>l.up)),lh=up+Math.max(...L.map(l=>l.down)),GAP=14,W=Math.max(...L.map(l=>l.w))+2,H=per*lh+(per-1)*GAP,pages=[];
    for(let i=0;i<L.length;i+=per){
      const notes=[];
      const inner=L.slice(i,i+per).map((l,j)=>{const y=j*(lh+GAP)+up-l.staff;
        l.notes.forEach((n,k)=>{notes[k]=Object.assign({},n,{y:n.y+y})});
        return l.src.replace(/^<svg /,'<svg x="0" y="'+y+'" overflow="visible" ')}).join('');
      pages.push({svg:'<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'">'+inner+'</svg>',notes});
    }
    return {W,H,pages,at:b.at,per};
  };
  const w0=Math.max(230,40+Math.ceil(barSteps/per)*26);
  let p=make(w0);if(!p) return null;
  let s=fit(p.W,p.H);
  if(p.W*s<fullW-2){const q=make(w0*fullW/(p.W*s));if(q){p=q;s=fit(p.W,p.H)}}
  p.scale=s;return p;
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
  const C=vidColors(own?tone:'light'),pm=vidModel();
  if(!own){
    // on a color or a picture: plain ink that reads on it
    const ink=tone==='dark'?'255,255,255':'0,0,0';
    C.desk=opts.bg==='image'?(tone==='dark'?'#000':'#fff'):opts.bg;
    C.tPri='rgb('+ink+')';C.tMut='rgba('+ink+',.78)';C.badge=C.tPri;C.badgeInk=C.desk;
  }else{C.tPri=C.pri;C.tMut=C.mut;C.badge=C.accent;C.badgeInk='#fff'}
  const wide=opts.fmt==='16x9',sq=opts.fmt==='1x1';
  const tall=opts.fmt==='9x16',large=opts.size==='large'&&!permActive();
  const pad=wide?96:tall?VID_SAFE.side:72,innerW=W-2*pad,yTop=tall?VID_SAFE.top:pad,yEnd=H-(tall?VID_SAFE.bottom:pad);
  const rows=on.grid&&!permActive()?INSTS.filter(i=>!((i.id==='sticking'&&!S.showStick)||((i.id==='tom1'||i.id==='tom2')&&!S.showToms)||(oneLine()&&ONE_LINE_OFF.includes(i.id)))):[];
  // the words: a title line and a details line, either can be off
  const title=on.title?(document.getElementById('titleIn').value||'').trim()||'Untitled groove':'';
  const author=on.author?(document.getElementById('authorIn').value||'').trim():'';
  const facts=[on.tempo&&S.bpm+' BPM',on.meter&&S.tsNum+'/'+S.tsDen,on.div&&divLabel()].filter(Boolean).join(' · ');
  const meta=[author,facts].filter(Boolean).join('  ·  ');
  // vertical layout, top to bottom: words, sheet, grid, footer
  const small=wide||sq,titleY=title?(small?52:68):0,metaPx=small?28:34,metaY=meta?(title?titleY+(small?44:54):metaPx):0;
  const titleH=title||meta?Math.max(titleY,metaY)+(wide?54:sq?44:68):0,footH=on.brand?(sq?56:72):0;
  const badgeR=wide?36:44,topMin=titleH?yTop:Math.max(yTop,opts.countIn?2*badgeR+32:0); // the count-in number sits over the sheet
  const sheetPad=wide?40:32,gridGap=own?40:24;
  const barSteps=pm.barSteps,beats=S.tsNum,perBeat=barSteps/beats,roomH=yEnd-footH-topMin-titleH; // for the sheet and the grid
  // the grid: a bar on one row of cells, or on two like the staff (cut = the steps each row starts and ends on)
  const cellGap=6,rowGap=8,beatGap=12,cutGap=20,lblW=wide?64:72,gPad=own?0:28,gHead=on.beats?40:0; // on a color or a picture it gets a white panel, like the sheet
  const gInner=innerW-2*(tall?Math.max(gPad,sheetPad):gPad);
  const beatOf=i=>Math.floor(i/perBeat+1e-9);
  const grid=cut=>{
    if(!rows.length) return {cut,h:()=>0,gw:0,cellW:0};
    const fitW=([a,z])=>(gInner-lblW-(z-a-1)*cellGap-(beatOf(z-1)-beatOf(a))*beatGap)/(z-a);
    const cellW=Math.min(large?(tall?96:72):wide?44:56,...cut.map(fitW));
    const gw=lblW+Math.max(...cut.map(([a,z])=>(z-a)*cellW+(z-a-1)*cellGap+(beatOf(z-1)-beatOf(a))*beatGap));
    return {cut,cellW,gw,h:ch=>cut.length*(rows.length*ch+(rows.length-1)*rowGap+gHead)+(cut.length-1)*cutGap+2*gPad,
      // the tallest cell that keeps the grid within h
      fit:h=>(h-2*gPad-(cut.length-1)*cutGap-cut.length*(gHead+(rows.length-1)*rowGap))/(cut.length*rows.length)};
  };
  let g=grid([[0,barSteps]]),cellH=rows.length?Math.min(52,Math.max(28,g.cellW)):0,nt=null,scale;
  if(large){
    // one bar at a time: try it on one staff line and on two, and keep the bigger
    const fullW=innerW-2*sheetPad;
    const tryPer=per=>{
      const half=per===2&&splitBars(grooveABC(GU.getGrooveDataFromUrlString(stateToGrooveUrl()),500),barSteps);if(per===2&&!half) return null;
      const gr=grid(per===2&&tall?[[0,half.at],[half.at,barSteps]]:[[0,barSteps]]);
      const min=rows.length?Math.max(22,Math.min(44,gr.cellW,gr.fit(roomH*.46))):0,gridMin=rows.length?gr.h(min)+gridGap:0;
      const p=vidPages(on.meter,per,barSteps,(w,h)=>Math.min(fullW/w,(roomH-gridMin-2*sheetPad)/h,5),fullW);if(!p) return null;
      const left=roomH-gridGap-p.H*p.scale-2*sheetPad;
      return {p,gr,ch:rows.length?Math.max(min,Math.min(64,gr.cellW,gr.fit(left))):0};
    };
    const best=[1,2].map(tryPer).filter(Boolean).sort((a,b)=>b.p.scale-a.p.scale)[0];
    if(best){nt=best.p;g=best.gr;cellH=best.ch;scale=nt.scale}
  }
  if(!nt){
    const n=vidNotation(opts.fmt,on.meter);nt={W:n.W,H:n.H,pages:[n]};
    const availH=roomH-(rows.length?g.h(cellH)+gridGap:0);
    scale=Math.min((innerW-2*sheetPad)/nt.W,(availH-2*sheetPad)/nt.H,wide?2.4:2.6);
  }
  const cellW=g.cellW,gridH=rows.length?g.h(cellH):0;
  const sw=Math.max(nt.W*scale+2*sheetPad,rows.length&&gPad?g.gw+2*gPad:0),sh=nt.H*scale+2*sheetPad;
  // the words, sheet and grid sit together as one block, centered in the room there is
  const block=titleH+sh+(gridH?gridH+gridGap:0);
  const top=topMin+Math.max(0,(roomH+titleH-block)/2);
  const sx=(W-sw)/2,sy=top+titleH,gy=sy+sh+gridGap+gPad,ty=top;
  const imgs=await Promise.all(nt.pages.map(p=>vidImage(p.svg,scale*2)));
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
    const m=t-ci;if(m>=opts.reps*loopSec) return {step:-1,end:true};
    const j=Math.floor(m/pm.stepSec+1e-6),step=j%pm.len;
    // a swung note comes late: until it sounds, the one before stays lit
    return {step:step&&m-j*pm.stepSec<trSwing(step,pm)-1e-6?step-1:step};
  }
  function draw(ctx,t){
    const p=at(t),bar=p.step>=0?Math.floor(p.step/barSteps):p.end?Math.ceil(pm.len/barSteps)-1:0,pg=nt.pages.length>1?bar:0;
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
      const n=nt.pages[pg].notes[pm.noteAt[p.step]];
      if(n){ctx.save();ctx.globalAlpha=.28;ctx.fillStyle=C.accent;rr(ctx,ox+n.x*scale-4,oy+n.y*scale-4,n.w*scale+8,n.h*scale+8,6);ctx.fill();ctx.restore();}
    }
    ctx.drawImage(imgs[pg],ox,oy,nt.W*scale,nt.H*scale);
    // count-in: the beat number over the sheet's corner
    if(p.count){
      const r=badgeR,cx=sx+sw-r-16,cy=sy-r-20;
      ctx.fillStyle=C.badge;ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.fill();
      ctx.fillStyle=C.badgeInk;ctx.font=font(600,r);ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(p.count,cx,cy+2);
    }
    // the grid: the bar that's playing, with its playhead
    if(rows.length){
      const b0=bar*barSteps,gx=(W-g.gw)/2,nBars=Math.ceil(pm.len/barSteps);let barDone=false;
      if(gPad){
        ctx.save();ctx.shadowColor='rgba(0,0,0,.08)';ctx.shadowBlur=24;ctx.shadowOffsetY=6;ctx.fillStyle=C.surf;
        rr(ctx,sx,gy-gPad,sw,gridH,8);ctx.fill();ctx.restore();
      }
      ctx.textBaseline='middle';
      g.cut.forEach(([a,z],half)=>{
      const y0=gy+half*(gHead+rows.length*cellH+(rows.length-1)*rowGap+cutGap);
      const cx=i=>gx+lblW+(i-a)*(cellW+cellGap)+(beatOf(i)-beatOf(a))*beatGap;
      // beat numbers
      ctx.fillStyle=C.mut;ctx.font=font(500,wide?18:22);ctx.textAlign='center';
      if(on.beats) for(let b=0;b<beats;b++){const i=b*perBeat;if(i>=a&&i<z) ctx.fillText(String(b+1),cx(i)+cellW/2,y0+14)}
      // which bar this is, at the right end of the first row where no beat number is in the way
      if(on.beats&&nBars>1&&!barDone){
        const s='Bar '+(bar+1)+' of '+nBars,last=Math.floor((z-1)/perBeat+1e-9)*perBeat;
        if(cx(last)+cellW/2+20<gx+g.gw-ctx.measureText(s).width){barDone=true;ctx.textAlign='right';ctx.fillStyle=C.fnt;ctx.fillText(s,gx+g.gw,y0+14)}
      }
      rows.forEach((r,ri)=>{
        const y=y0+gHead+ri*(cellH+rowGap);
        ctx.textAlign='left';ctx.fillStyle=C.sec;ctx.font=font(500,wide?18:22);ctx.fillText(r.lb,gx,y+cellH/2);
        for(let i=a;i<z;i++){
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
      })});
    }
    // footer
    if(on.brand){
      ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.fillStyle=own?C.fnt:C.tMut;ctx.font=font(600,wide?24:28);
      ctx.fillText('Ritmo',W/2,yEnd+(sq?8:0));
    }
    // fade out over the ring-out
    const fade=Math.max(0,Math.min(1,(t-(dur-0.6))/0.6));
    if(fade>0){ctx.save();ctx.globalAlpha=fade;ctx.fillStyle=C.desk;ctx.fillRect(0,0,W,H);ctx.restore()}
  }
  return {W,H,dur,draw,at,pm,ci,loopSec,scale};
}
function divLabel(){
  const t={8:'1/8',16:'1/16',32:'1/32',12:'1/8 triplets',24:'1/16 triplets',48:'1/32 triplets'};
  return t[S.div]||('1/'+S.div);
}

/* ─── sound: Export audio's render (app/trim.js), so swing, the Sound preset, the mixer and the click are what Play gives ─── */
async function vidAudio(sc,opts,rate){
  const {buf}=await renderGroove({reps:opts.reps,click:opts.click,lead:sc.ci,rate});
  const out=cutBuffer(buf,0,sc.dur),f=Math.round(.5*rate); // as long as the picture, and it fades out with it
  for(let c=0;c<out.numberOfChannels;c++){const d=out.getChannelData(c);for(let i=0;i<f;i++) d[d.length-1-i]*=i/f}
  return out;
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
  row('Size',seg('size',[['regular','Regular'],['large','Large']]));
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
