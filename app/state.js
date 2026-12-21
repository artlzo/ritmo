// Ritmo — Groove state: note types, the pattern, grid math, undo/redo, measures, stickings.

const NT={
  sticking:[{id:0,ch:''},{id:'R',ch:'R'},{id:'L',ch:'L'}],
  hihat:[{id:0,ch:'',lb:'Off'},{id:'x',ch:'×',lb:'Closed'},{id:'X',ch:'×',lb:'Accent'},{id:'o',ch:'○',lb:'Open'},{id:'cr',ch:'✦',lb:'Crash'},{id:'rd',ch:'◇',lb:'Ride'},{id:'rb',ch:'◆',lb:'Ride Bell'}],
  tom1:[{id:0,ch:'',lb:'Off'},{id:'o',ch:'●',lb:'Normal'}],
  snare:[{id:0,ch:'',lb:'Off'},{id:'o',ch:'●',lb:'Normal'},{id:'O',ch:'●',lb:'Accent'},{id:'g',ch:'·',lb:'Ghost'},{id:'x',ch:'×',lb:'Cross Stick'},{id:'z',ch:'z',lb:'Buzz'}],
  tom2:[{id:0,ch:'',lb:'Off'},{id:'o',ch:'●',lb:'Normal'}],
  kick:[{id:0,ch:'',lb:'Off'},{id:'o',ch:'●',lb:'Normal'},{id:'f',ch:'×',lb:'HH Foot'}],
  tamb:[{id:0,ch:'',lb:'Off'},{id:'o',ch:'◆',lb:'Normal'}],
  clap:[{id:0,ch:'',lb:'Off'},{id:'o',ch:'×',lb:'Normal'}]
};
// top to bottom, like the staff
const INSTS=[{id:'sticking',lb:'SK',nm:'Stickings'},{id:'tamb',lb:'TB',nm:'Tambourine'},{id:'hihat',lb:'HH',nm:'Hi-Hat'},{id:'tom1',lb:'T1',nm:'Hi Tom'},{id:'clap',lb:'CL',nm:'Clap'},{id:'snare',lb:'SN',nm:'Snare'},{id:'tom2',lb:'T2',nm:'Lo Tom'},{id:'kick',lb:'KK',nm:'Kick'}];
const CYCLE={sticking:[0,'R','L'],hihat:[0,'x','X','o'],tom1:[0,'o'],snare:[0,'o','O','g','x'],tom2:[0,'o'],kick:[0,'o','f'],tamb:[0,'o'],clap:[0,'o']};
const ROW_OPS={
  sticking:[{lb:'All Off',fn:()=>0},{lb:'Alternate R/L',fn:i=>i%2===0?'R':'L'},{lb:'All R',fn:()=>'R'},{lb:'All L',fn:()=>'L'}],
  hihat:[{lb:'All Off',fn:()=>0},{lb:'All On',fn:()=>hhSound()},{lb:'Downbeats',fn:(i,s)=>i%s===0?hhSound():0},{lb:'Upbeats',fn:(i,s)=>i%s!==0?hhSound():0}],
  tom1:[{lb:'All Off',fn:()=>0},{lb:'All On',fn:()=>'o'}],
  snare:[{lb:'All Off',fn:()=>0},{lb:'All Accented',fn:(_,__,v)=>v?'O':0},{lb:'All Normal',fn:(_,__,v)=>v?'o':0},{lb:'All Ghosts',fn:(_,__,v)=>v?'g':0}],
  tom2:[{lb:'All Off',fn:()=>0},{lb:'All On',fn:()=>'o'}],
  kick:[{lb:'All Off',fn:()=>0},{lb:'All On',fn:()=>'o'},{lb:'HH Foot On Beats',fn:(i,s)=>i%s===0?'f':0}],
  tamb:[{lb:'All Off',fn:()=>0},{lb:'All On',fn:()=>'o'},{lb:'Downbeats',fn:(i,s)=>i%s===0?'o':0},{lb:'Backbeats',fn:(i,s)=>i%(2*s)===s?'o':0}],
  clap:[{lb:'All Off',fn:()=>0},{lb:'Backbeats',fn:(i,s)=>i%(2*s)===s?'o':0}]
};

// The instruments you can show and hide (the drum button on the grid's toolbar). A hidden one leaves the
// grid, the sheet, the sound, MIDI and the mixer; its notes stay in the groove and come back with it.
// S.show = {rowId: bool}, saved with each groove. Stickings aren't an instrument: they have their own button.
const ROWS=[
  {id:'hihat',nm:'Hi-hat',insts:['hihat'],on:true},{id:'toms',nm:'Toms',insts:['tom1','tom2']},
  {id:'snare',nm:'Snare',insts:['snare'],on:true},{id:'kick',nm:'Kick',insts:['kick'],on:true},
  {id:'tamb',nm:'Tambourine',insts:['tamb']},{id:'clap',nm:'Clap',insts:['clap']}];
const rowOf=inst=>ROWS.find(r=>r.insts.includes(inst));
function showDefault(){const o={};ROWS.forEach(r=>o[r.id]=!!r.on);return o}
// what a saved groove shows; ones saved before the menu existed only knew toms on / off
function showOf(g){
  const s=Object.assign(showDefault(),{toms:!!g.toms},g.show);
  return ROWS.some(r=>s[r.id])?s:showDefault();
}
// Is this row on the grid? (1-line staff = one instrument: only the snare)
function rowOn(inst,show){
  if(inst==='sticking') return S.showStick;
  return oneLine()?inst==='snare':!!(show||S.show)[rowOf(inst).id];
}
function rowHasNotes(r){return r.insts.some(i=>(S.pattern[i]||[]).some(Boolean))}
function canHideRow(id){return !oneLine()&&ROWS.some(r=>r.id!==id&&S.show[r.id])} // never the last one
function toggleRow(id){
  if(S.show[id]&&!canHideRow(id)) return;
  S.show[id]=!S.show[id];syncAll();
}
// a sound on step j of these voices ({inst: steps})
function soundsIn(v,j){return INSTS.some(i=>i.id!=='sticking'&&v[i.id]&&v[i.id][j])}

// The hi-hat row can be played on another cymbal as a whole: its label menu's
// "Change all to" turns every note into that sound, and while the row is all one
// cymbal, new notes on it use that cymbal too (and its label says RD, CR…).
const HH_SOUNDS=[{id:'x',lb:'Hi-hat',ab:'HH',nm:'Hi-Hat'},{id:'o',lb:'Open hi-hat',ab:'OH',nm:'Open Hi-Hat'},{id:'rd',lb:'Ride',ab:'RD',nm:'Ride'},{id:'rb',lb:'Ride bell',ab:'RB',nm:'Ride Bell'},{id:'cr',lb:'Crash',ab:'CR',nm:'Crash'}];
let hhPick='x'; // what an empty row was last set to
// The one sound every note on the row shares ('x' counts accents too), or null when mixed or empty
function hhRowSound(){
  const v=(S.pattern.hihat||[]).filter(Boolean).map(t=>t==='X'?'x':t);
  return v.length&&v.every(t=>t===v[0])?v[0]:null;
}
function hhSound(){const r=hhRowSound();return r||((S.pattern.hihat||[]).some(Boolean)?'x':hhPick)}
function setHhSound(id){
  hhPick=id;const p=S.pattern.hihat;
  for(let i=0;i<p.length;i++) if(p[i]&&!(id==='x'&&p[i]==='X')) p[i]=id; // hi-hat accents stay accents
}

let S={tsNum:4,tsDen:4,div:16,bpm:80,swing:0,met:'off',measures:1,showStick:false,show:showDefault(),pattern:{},
  // permutations: which voice moves, which sections are on (defaults match the legacy app)
  perm:{on:false,voice:'kick',simplify:false,snareStyle:'plain',
    groups:{ostinato:false,singles:true,doubles:true,updown:false,triples:true,quads:false},
    subs:{singles:[1,1,1,1],doubles:[1,1,1,1],updown:[1,1],triples:[1,1,1,1]}}};
let undoStack=[],redoStack=[];

// Tone.js subdivision per GrooveScribe division (straight + triplet)
const TONE_SUB={8:'8n',16:'16n',32:'32n',12:'8t',24:'16t',48:'32t'};
function spm(){return GU.calc_notes_per_measure(S.div,S.tsNum,S.tsDen)}  // steps per measure (engine-accurate, incl. triplets)
function spb(){return spm()/S.tsNum}                                      // steps per beat
function subLabelsFor(n){
  if(n===2) return ['','&'];
  if(n===4) return ['','e','&','a'];
  if(n===3) return ['','·','·'];              // 8th triplet
  if(n===6) return ['','·','·','·','·','·'];  // 16th triplet
  if(n===8) return ['','·','e','·','&','·','a','·']; // 32nd
  const a=new Array(n).fill('·'); a[0]=''; return a;
}
function numSteps(){return spm()*S.measures}
function A(n){return new Array(n).fill(0)}
function makeEmpty(){const n=numSteps();const p={};INSTS.forEach(i=>p[i.id]=A(n));return p}
function initPattern(){
  S.pattern=makeEmpty();
  for(let m=0;m<S.measures;m++){
    const o=m*spm(),s=spb();
    for(let i=0;i<spm();i++) S.pattern.hihat[o+i]='x';
    if(o+1*s<numSteps()) S.pattern.snare[o+1*s]='o';
    if(o+3*s<numSteps()) S.pattern.snare[o+3*s]='o';
    S.pattern.kick[o]='o';
    if(o+2*s<numSteps()) S.pattern.kick[o+2*s]='o';
  }
}
function clonePat(){return JSON.parse(JSON.stringify(S.pattern))}
// History snapshots hold the grid settings too, so undoing a subdivision or
// time-signature change restores the notes AND the grid they were written on.
function snap(){return {p:clonePat(),div:S.div,tsNum:S.tsNum,tsDen:S.tsDen,measures:S.measures}}
// pushUndo() is called just BEFORE a change, so the stack holds the states to go back to
let editRev=0; // bumps on every change; tells changeGrid() whether the groove was edited since
function pushUndo(){undoStack.push(snap());if(undoStack.length>80)undoStack.shift();redoStack=[];editRev++}
function restoreHist(h){S.pattern=h.p;S.div=h.div;S.tsNum=h.tsNum;S.tsDen=h.tsDen;S.measures=h.measures;editRev++;syncAll()}
function undo(){if(undoStack.length){redoStack.push(snap());restoreHist(undoStack.pop())}}
function redo(){if(redoStack.length){undoStack.push(snap());restoreHist(redoStack.pop())}}

// Changing subdivision or time signature re-places every note by its beat
// position (beat 3's "&" stays on beat 3's "&"), measure by measure. Notes with
// no slot on the new grid (16th "e"s on an 8th grid) are left out — but the
// groove as you last edited it is kept as the source, so switching back (or
// to any finer grid) brings them back, as long as you haven't edited since.
let gridSrc=null; // {rev, div, tsNum, tsDen, p}
// A beat has to hold a whole number of steps: 8th triplets don't fit a /8
// beat, and 8ths or 8th/16th triplets don't fit a /16 one (the grid and the
// engine would get half-steps). When a change lands on one of those, move to
// the next finer subdivision with the same feel (32nds and 32nd triplets fit any beat).
function divFits(div,den){den=den||S.tsDen;return div>=den&&Number.isInteger(div/den)}
function fitDiv(){
  if(divFits(S.div)) return;
  const fam=[12,24,48].includes(S.div)?[12,24,48]:[8,16,32];
  S.div=fam.find(d=>d>S.div&&divFits(d))||fam[2];
}
function changeGrid(apply){
  if(!gridSrc||gridSrc.rev!==editRev) gridSrc={div:S.div,tsNum:S.tsNum,tsDen:S.tsDen,p:clonePat()};
  pushUndo();apply();fitDiv();
  S.pattern=remapFrom(gridSrc);
  gridSrc.rev=editRev; // this change itself doesn't count as an edit
  syncAll();
}
function remapFrom(src){
  const oSpm=GU.calc_notes_per_measure(src.div,src.tsNum,src.tsDen),oSpb=oSpm/src.tsNum;
  const nSpm=spm(),nSpb=spb(),out=makeEmpty();
  for(let m=0;m<S.measures;m++) for(let j=0;j<oSpm;j++){
    const x=j/oSpb*nSpb,k=Math.round(x);
    if(Math.abs(x-k)>1e-6||k>=nSpm) continue; // no slot on the new grid / beat no longer exists
    INSTS.forEach(i=>{const v=src.p[i.id][m*oSpm+j];if(v)out[i.id][m*nSpm+k]=v});
  }
  return out;
}
function resizePattern(){
  const n=numSteps(),s=spm();
  INSTS.forEach(inst=>{
    const arr=S.pattern[inst.id];
    if(arr.length<n){const first=arr.slice(0,s);while(S.pattern[inst.id].length<n){const idx=S.pattern[inst.id].length%s;S.pattern[inst.id].push(first[idx]||0)}}
    else if(arr.length>n) S.pattern[inst.id]=arr.slice(0,n);
  });
}
// Point-and-click measure editing (no upper limit)
function addMeasure(){
  pushUndo();
  const s=spm(),lastStart=(S.measures-1)*s;
  INSTS.forEach(inst=>{const arr=S.pattern[inst.id],seg=arr.slice(lastStart,lastStart+s);for(let i=0;i<s;i++)arr.push(seg[i]||0)});
  S.measures++;syncAll();
}
function removeMeasure(m){
  if(S.measures<=1) return;
  pushUndo();
  const s=spm();
  INSTS.forEach(inst=>{S.pattern[inst.id].splice(m*s,s)});
  S.measures--;syncAll();
}
// Sticking presets (Alternate / All R / All L / Reverse / Clear). Any op auto-enables stickings.
function applySticking(op){
  pushUndo();
  const n=numSteps(),arr=S.pattern.sticking;
  if(op==='rev'){for(let i=0;i<n;i++){if(arr[i]==='R')arr[i]='L';else if(arr[i]==='L')arr[i]='R';}}
  else if(op==='off'){for(let i=0;i<n;i++)arr[i]=0;}
  else if(op==='alt'){for(let i=0;i<n;i++)arr[i]=i%2===0?'R':'L';}
  else{for(let i=0;i<n;i++)arr[i]=op;} // 'R' or 'L'
  if(op!=='off'){S.showStick=true;const t=document.getElementById('stickTog');if(t)t.checked=true;}
  syncAll();
}
