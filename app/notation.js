// Ritmo — Notation: Ritmo state -> Groove Scribe URL -> engine ABC -> SVG, and lining the staff up with the grid.

/* ═══ ENGINE ADAPTER — render notation via GrooveScribe (groove_utils) ═══ */
const GU=new GrooveUtils();
// Ritmo note id -> GrooveScribe URL letter (nothing lost)
const H_MAP={x:'x',X:'X',o:'o',cr:'c',rd:'r',rb:'b'};   // closed/accent/open/crash/ride/bell
const S_MAP={o:'o',O:'O',g:'g',x:'x',z:'b'};            // normal/accent/ghost/cross-stick/buzz
const K_MAP={o:'o',f:'x'};                              // kick / hi-hat-foot -> splash
const T_MAP={o:'o'};
const STK_MAP={R:'R',L:'L'};
function encVoice(arr,map){return '|'+arr.map(v=>(v&&map[v])?map[v]:'-').join('')+'|';}
// The voices of a groove as URL parameters; enc(inst, map) writes one. The engine has four toms and Ritmo uses
// the first and last: tambourine and clap travel as T2 and T3, and abcToSVG() gives them their own note on the staff.
function voiceParams(enc){
  return '&H='+enc('hihat',H_MAP)+'&S='+enc('snare',S_MAP)+'&K='+enc('kick',K_MAP)+
    '&T1='+enc('tom1',T_MAP)+'&T2='+enc('tamb',T_MAP)+'&T3='+enc('clap',T_MAP)+'&T4='+enc('tom2',T_MAP);
}
// Tambourine: a diamond above the hi-hat. Clap: an x in the space above the snare.
const PERC_ABC='%%beginsvg\n<defs>\n<path id="Tambhead" d="m-3.8,0 l3.8,-3.8 l3.8,3.8 l-3.8,3.8 z" class="fill"/>\n</defs>\n%%endsvg\n'+
  '%%map drum '+constant_ABC_T2_Normal+' heads=Tambhead print=b\n%%map drum '+constant_ABC_T3_Normal+' heads=Xhead print=e\n';
function abcToSVG(gu,abc){return gu.renderABCtoSVG(abc.replace(/^K:/m,()=>PERC_ABC+'K:')).svg}
let NOTE_META=false; // true while export draws the title and author into the SVG
function stateToGrooveUrl(){
  const p=shownPattern(S.pattern);
  let u='?TimeSig='+S.tsNum+'/'+S.tsDen+'&Div='+S.div+'&measures='+S.measures+'&tempo='+S.bpm+'&swing='+S.swing;
  u+=voiceParams((k,map)=>encVoice(p[k],map));
  if(S.showStick) u+='&Stickings='+encVoice(p.sticking,STK_MAP);
  // Score details -> engine renders Title (T:) and Author (C:), only for what leaves the app (NOTE_META):
  // on screen the title and author are text fields on the paper (layouts.js: sheetMeta)
  if(!NOTE_META) return u;
  const title=(document.getElementById('titleIn').value||'').trim();
  const author=(document.getElementById('authorIn').value||'').trim();
  if(title) u+='&Title='+encodeURIComponent(title);
  if(author) u+='&Author='+encodeURIComponent(author);
  return u;
}
// Size the page for ONE staff line: joinMeasureLines puts up to measuresPerLine()
// measures per line, so the widest line has min(measures, mpl) measures.
// The engine's SVG comes out exactly renderWidth CSS px wide, so render at the
// size we want to show — no browser rescaling, which kept shrinking the music.
// Desktop (grid on one line): a measure of staff is as wide as a measure of
// cells, and both the sheet and the grid are centered, so the staff sits over
// the grid (see gridGeom). Otherwise (phone) a measure gets at least
// 600px (more for 32nds), capped at the width the sheet of paper can take.
const MEASURE_PX=600;
// Widest the music can be: the desk's width minus its padding and the sheet's.
function notationAvail(){
  const d=document.getElementById('notWrap'),sh=document.getElementById('sheet');
  const dc=getComputedStyle(d),sc=getComputedStyle(sh);
  const w=d.clientWidth-parseFloat(dc.paddingLeft)-parseFloat(dc.paddingRight)-parseFloat(sc.paddingLeft)-parseFloat(sc.paddingRight);
  const sheetMax=800-parseFloat(sc.paddingLeft)-parseFloat(sc.paddingRight); // the sheet is at most 800px wide
  return Math.min(1400,w,sheetMax)||MEASURE_PX+40;
}
// Two measures per line? When lined up with the grid: if two grid measures fit
// on the sheet AND in the dock next to the row labels and ＋ (88px), so the
// grid stays centered and the staff matches its first two measures.
// Otherwise the usual readable-width rule.
function twoPerLine(g){return g?gridLineWidth(g,2)<=Math.min(notationAvail(),g.right-g.dockLeft-88)+1:40+2*480<=notationAvail()}
// Where the grid's cells sit: left edge of the first cell, width of one
// measure of cells, gap between measures. null when there's nothing to line
// up with: a phone, where one measure of cells is
// wider than the screen — the notation then fills the screen width instead.
function gridGeom(){
  const row=document.querySelector('#gridWrap .g-row');if(!row) return null;
  const bt=row.querySelectorAll('.g-beat'),n=S.tsNum;if(bt.length<n) return null;
  const gw=document.getElementById('gridWrap'),sl=gw.scrollLeft;
  const a=bt[0].getBoundingClientRect(),b=bt[n-1].getBoundingClientRect();
  const d=document.getElementById('dock'),dr=d.getBoundingClientRect(),dc=getComputedStyle(d);
  const right=dr.right-parseFloat(dc.paddingRight),dockLeft=dr.left+parseFloat(dc.paddingLeft);
  if(b.right+sl>right+1) return null; // first measure doesn't fit on screen
  return {left:a.left+sl,measW:b.right-a.left,dockLeft,
    sep:bt.length>n?bt[n].getBoundingClientRect().left-b.right:32,
    right,                                        // right edge of the dock's content
    scrolls:gw.scrollWidth>gw.clientWidth+1}; // grid wider than the screen (several measures)
}
function gridLineWidth(g,k){return k*g.measW+(k-1)*g.sep}
function notationWidth(){
  const measuresOnLine=Math.min(S.measures,measuresPerLine()),g=gridGeom();
  if(g) return Math.round(Math.min(gridLineWidth(g,measuresOnLine),notationAvail()));
  const perMeasure=Math.max(MEASURE_PX,spm()*24);
  return Math.max(280,Math.min(notationAvail(),40+measuresOnLine*perMeasure));
}
// The sheet sizes itself around the music and is centered on the desk, and
// the grid is centered in the dock (labels on the left, ＋ on the right, same
// width), so a staff as wide as the grid's measures lands right over them.
// Nothing to position by hand any more; this just clears what older builds set.
function alignNotation(){
  const w=document.getElementById('notWrap');
  w.style.width=w.style.marginLeft=w.style.alignSelf=w.style.maxWidth='';
}

/* ═══ NOTATION — engine ABC → SVG ═══ */

// createABCFromGrooveData ends EVERY measure with "|\n" — a hard line break, so
// abc2svg gives each measure its own staff line. The legacy app instead joins
// measures with an ABC continuation ("\\\n") and only breaks every
// numberOfMeasuresPerLine (2, or 1 for 32nds+). Mirror that here by rewriting
// the measure-line endings inside each voice block. (groove_writer.js:2890)
// 2 measures per line like the legacy app (1 for 32nds+), but only when two
// measures still get a readable width — on a phone it's one per line.
function measuresPerLine(){
  if(spm()>=32) return 1;
  const g=gridGeom();
  return twoPerLine(g)?2:1;
}
function joinMeasureLines(abc,mpl){
  if(mpl<=1) return abc;
  const lines=abc.split('\n');
  let k=-1; // music-line index within the current voice block
  const isMusic=l=>/\|\s*$/.test(l)&&!/^[%A-Za-z]:/.test(l)&&l.charAt(0)!=='%';
  for(let i=0;i<lines.length;i++){
    if(/^V:/.test(lines[i])){k=-1;continue}
    if(!isMusic(lines[i])) continue;
    k++;
    // continue this line onto the next unless it ends the group of mpl,
    // ends the tune (||), or is the block's last music line
    if(k%mpl===mpl-1) continue;
    if(/\|\|\s*$/.test(lines[i])) continue;
    let j=i+1; while(j<lines.length&&!isMusic(lines[j])&&!/^V:/.test(lines[j]))j++;
    if(j<lines.length&&isMusic(lines[j])) lines[i]=lines[i].replace(/\s*$/,'')+'\\';
  }
  return lines.join('\n');
}
// The engine's ABC for a groove, one measure per line. Rendered a measure at a
// time and joined back up, because the engine's beaming counts groups from the
// start of the GROOVE, not of the measure (groove_utils.js:1793): when a
// measure isn't a whole number of groups (5/8, 7/8, 7/16…) measure 2 onward
// gets shifted beams and a Stickings voice that's too short, so abc2svg drops
// barlines and wraps lines mid-measure. Meters shorter than 4/4 also come out
// two measures per line, which joinMeasureLines would then pair up again.
// For a single measure, and for 4/4, this is the engine's output unchanged.
function grooveABC(gd,width){
  const full=GU.createABCFromGrooveData(gd,width),n=gd.numberOfMeasures,per=gd.notesPerMeasure;
  if(!(n>1)) return full;
  const split=abc=>{const i=abc.search(/^V:/m);return {head:abc.slice(0,i),blocks:abc.slice(i).split(/^(?=V:)/m)}};
  const isDir=l=>/^V:|^%|^[A-Za-z]:/.test(l);
  const f=split(full),bodies=f.blocks.map(()=>[]);
  for(let m=0;m<n;m++){
    const cut=a=>a&&a.slice(m*per,(m+1)*per);
    const one=Object.assign(Object.create(Object.getPrototypeOf(gd)),gd,{numberOfMeasures:1,
      sticking_array:cut(gd.sticking_array),hh_array:cut(gd.hh_array),snare_array:cut(gd.snare_array),
      kick_array:cut(gd.kick_array),toms_array:(gd.toms_array||[]).map(cut)});
    const b=split(GU.createABCFromGrooveData(one,width)).blocks;
    if(b.length!==f.blocks.length) return full;
    b.forEach((blk,k)=>bodies[k].push(blk.split('\n').filter(l=>l.trim()&&!isDir(l)).join(' ').replace(/\|+\s*$/,'')));
  }
  return f.head+f.blocks.map((blk,k)=>blk.split('\n').filter(l=>isDir(l)).join('\n')+'\n'+
    bodies[k].map((s,m)=>s+(m<n-1?'|':'||')).join('\n')+'\n').join('');
}
// The engine sets the title close over the first staff (the beams almost touch
// it). With a title, give the music more room below the header: a %%musicspace
// just before K: (the end of the header) wins over any the engine set earlier.
// The author goes centered under the title (Arturo, 2026-12-21), not right-aligned as the engine's C: line:
// it becomes the tune's second T: line, which abc2svg draws as a centered subtitle.
function centerAuthor(abc){
  const m=abc.match(/^C:(.*)$/m);if(!m) return abc;
  abc=abc.replace(/^C:.*\n?/m,'');
  const hasT=/^T:/m.test(abc);
  return hasT?abc.replace(/^(T:.*)$/m,'$1\nT:'+m[1]).replace(/^K:/m,'%%subtitlefont serif-Italic 14\nK:')
             :abc.replace(/^K:/m,'T:'+m[1]+'\n%%titlefont serif-Italic 14\nK:');
}
function titleSpace(abc){
  if(!/^T: *\S/m.test(abc)) return abc;
  return abc.replace(/^K:/m,'%%musicspace 36px\nK:');
}
// Staff lines (Settings): the classic 5, or 3 or 1 for a lighter drum staff.
// The engine always draws 5 lines and places every note on them; this only
// redraws the staff in its SVG, so nothing moves. 3 lines run through the
// kick, snare and hi-hat (a line each); 1 line runs through the snare, kick
// below it, cymbals above. Bar lines, clef and time signature follow the
// staff; ledger lines (5-line only) go. Copy, print and download read this SVG.
const STAFF_KEY='ritmo.staff';
function staffPref(){try{const v=localStorage.getItem(STAFF_KEY);return v==='3'||v==='1'?v:'5'}catch(e){return '5'}}
// 1 line = one instrument: the grid keeps only the snare row (and stickings),
// and the notation, playback and MIDI leave the other voices out. Their notes
// stay in the groove and come back with 3 or 5 lines. Permutations move a voice
// against the others, so they keep 5 lines.
function oneLine(){return staffPref()==='1'&&!permActive()}
// The pattern without the rows that are hidden (rowOn, state.js); shown rows are the same arrays, not copies.
// show = which rows, for a saved groove (default: the grid's)
function shownPattern(p,show){
  const q=Object.assign({},p);
  INSTS.forEach(i=>{if(i.id!=='sticking'&&q[i.id]&&!rowOn(i.id,show)) q[i.id]=q[i.id].map(()=>0)});return q;
}
function staffLines(svg,n){return musicGlyphs(staffLines_(svg,n))}
function staffLines_(svg,n){
  n=n||(staffPref()==='1'&&permActive()?'5':staffPref());if(n==='5') return svg;
  const bots={};
  svg=svg.replace(/<path class="stroke" d="m([\d.]+) ([\d.]+)\nh([\d.]+)(?:m-[\d.]+ -6h[\d.]+){4}"(?:\/>|><\/path>)/g,(m,x,y,w)=>{
    bots[y]=1;y=+y;
    const ls=n==='3'?[3,15,27]:[15];
    return '<path class="stroke" d="'+ls.map(d=>'M'+x+' '+(y-d).toFixed(2)+'h'+w).join('')+'"></path>';
  });
  const on=y=>bots[y];
  // bar lines: 3 lines span kick to hi-hat; 1 line, a space each side
  svg=svg.replace(/d="m([\d.]+) ([\d.]+)v-24\.00"/g,(m,x,y)=>!on(y)?m:
    n==='3'?'d="m'+x+' '+(+y-3).toFixed(2)+'v-24.00"':'d="m'+x+' '+(+y-7).toFixed(2)+'v-16.00"');
  // clef and time signature: centered on the staff, which sits 3px higher now
  svg=svg.replace(/(<use x="[\d.]+" y=")([\d.]+)(" xlink:href="#pclef")/g,(m,a,y,b)=>on((+y+12).toFixed(2))?a+(+y-3).toFixed(2)+b:m);
  svg=svg.replace(/transform="translate\(([\d.]+),([\d.]+)\) scale\(1\.2,1\)"/g,(m,x,y)=>on(y)?'transform="translate('+x+','+(+y-3).toFixed(2)+') scale(1.2,1)"':m);
  // ledger lines belong to the 5-line staff
  return svg.replace(/<use x="[\d.]+" y="[\d.]+" xlink:href="#g?hl[12]?"\/>\n?/g,'');
}
// Music font: the engine draws its clef as a thin box and its time signatures in
// the browser's bold serif. Swap them for Bravura's (app/glyphs.js), in the SVG
// itself, so screen, print and the copied image match. Notes don't move.
function musicGlyphs(svg){
  const F=BRAVURA;
  const n=v=>(+v).toFixed(2);
  const word=(str,cx,y)=>{ // a row of digits centered on cx, baseline y
    const gs=str.split('').map(c=>F[c]).filter(Boolean);
    let x=cx-gs.reduce((a,g)=>a+g.w,0)/2;
    return gs.map(g=>{const t='<path class="fill" transform="translate('+n(x)+','+n(y)+')" d="'+g.d+'"/>';x+=g.w;return t}).join('');
  };
  // clef: the glyph's middle sits on the staff's middle line, like the engine's box
  svg=svg.replace(/<path id="pclef"[^>]*?(?:\/>|><\/path>)/,'<path id="pclef" class="fill" transform="translate(-4.5,0)" d="'+F.clef.d+'"/>');
  // numeric time signatures: top digits on the 4th line, bottom on the 2nd
  svg=svg.replace(/<g style="font:bold 1[68]px serif"\s*transform="translate\(([\d.]+),([\d.]+)\) scale\(1\.2,1\)">\s*<text y="(-?\d+)" text-anchor="middle">([^<]*)<\/text>\s*(?:<text text-anchor="middle">([^<]*)<\/text>\s*)?<\/g>/g,
    (m,x,y,dy,top,bot)=>{x=+x;y=+y;
      return '<g class="tsig">'+(bot!==undefined?word(top,x,y-18)+word(bot,x,y-6):word(top,x,y-12))+'</g>';});
  // common and cut time
  const cs=(id,g)=>'<path id="'+id+'" class="fill" transform="translate(-1,0)" d="'+g.d+'"/>';
  svg=svg.replace(/<path id="csig"[\s\S]*?(?:\/>|><\/path>)/,cs('csig',F.C));
  svg=svg.replace(/<g id="ctsig">[\s\S]*?<\/g>/,cs('ctsig',F['C|']));
  return svg;
}
function renderNotation(){
  try{
    let abc;
    if(permActive()) abc=permutationABC();
    else{
      abc=grooveABC(GU.getGrooveDataFromUrlString(stateToGrooveUrl()),notationWidth());
      abc=joinMeasureLines(abc,measuresPerLine());
    }
    abc=titleSpace(centerAuthor(abc));
    document.getElementById('notArea').innerHTML=staffLines(abcToSVG(GU,abc));
    alignNotation();
  }catch(e){document.getElementById('notArea').innerHTML='<div style="color:#b00;padding:8px;font-size:12px">notation error: '+(e&&e.message||e)+'</div>';}
}
