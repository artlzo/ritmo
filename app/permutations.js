// Ritmo — Permutations: the 4/4 practice-sheet generator (port of the legacy app's).

/* ═══ PERMUTATIONS — practice-sheet generator ═══
   Port of the legacy app's generator (groove_writer.js:1631–2330, which Ritmo
   doesn't load). Measure 1's hi-hat (+ toms/stickings, + the voice that isn't
   moving) is repeated once per section while the kick or snare moves through
   singles / doubles / down-upbeats / triples / quads on each 16th. Arrays are
   in the engine's full-size grid: 32 per 4/4 bar, 48 for triplet divisions.
   Notation, MIDI and playback all come from the same section arrays. */
const PERM_GROUPS=[
  {id:'ostinato',nm:'Ostinato',subs:[],tsubs:[],secs:[0]},
  {id:'singles',nm:'Singles',subs:['1','e','&','a'],tsubs:['1','&','a'],secs:[1,2,3,4]},
  {id:'doubles',nm:'Doubles',subs:['1','e','&','a'],tsubs:['1','&','a'],secs:[5,6,7,8]},
  {id:'updown',nm:'Downbeats & upbeats',subs:['Downs','Ups'],tsubs:null,secs:[9,10]},
  {id:'triples',nm:'Triples',subs:['1','e','&','a'],tsubs:[],secs:[11,12,13,14]},
  {id:'quads',nm:'Quads',subs:[],tsubs:null,secs:[15]}  // tsubs null = not available with triplets
];
function is44(){return S.tsNum===4&&S.tsDen===4}
function permActive(){return S.perm.on&&is44()}
function permTriplets(){return isTriplet()}
function permSectionOn(sec){
  const g=S.perm.groups,sb=S.perm.subs,trip=permTriplets();
  if(sec===0) return g.ostinato;
  if(sec<=4) return g.singles&&!!sb.singles[sec-1]&&!(trip&&sec===4);
  if(sec<=8) return g.doubles&&!!sb.doubles[sec-5]&&!(trip&&sec===8);
  if(sec<=10) return !trip&&g.updown&&!!sb.updown[sec-9];
  if(sec===11) return g.triples&&(trip||!!sb.triples[0]);
  if(sec<=14) return !trip&&g.triples&&!!sb.triples[sec-11];
  return !trip&&g.quads;
}
function permActiveSections(){
  const out=[];for(let i=0;i<16;i++) if(permSectionOn(i)) out.push(i);
  return out.length?out:[0]; // nothing ticked -> just the ostinato
}
// Kick hits for one section. Straight: offsets within each beat (8 x 32nds per beat).
const PERM_BEAT={0:[],1:[0],2:[2],3:[4],4:[6],5:[0,2],6:[2,4],7:[4,6],8:[0,6],9:[0,4],10:[2,6],11:[0,2,4],12:[2,4,6],13:[0,4,6],14:[0,2,6],15:[0,2,4,6]};
// "Simplify multiple kicks": groups that wrap round the beat skip their
// leading hit on beat 1 (legacy get_kick16th_minus_some_strait_permutation_array)
const PERM_SIMPLIFY_DROP={8:[0],13:[0],14:[0,2]};
function permKickArray(sec){
  const a=[];
  if(permTriplets()){ // 48ths, 12 per beat; triplet partials at 0/4/8
    const T={0:[],1:[0],2:[4],3:[8],5:[0,4],6:[4,8],7:[0,8]};
    const offs=T[sec]||[0,4,8]; // 11 (triples) = every partial
    for(let i=0;i<48;i++) a.push(offs.includes(i%12)?'F':false);
    return a;
  }
  const drop=S.perm.simplify?(PERM_SIMPLIFY_DROP[sec]||[]):[];
  for(let i=0;i<32;i++){
    const o=i%8,beat=Math.floor(i/8);
    a.push(PERM_BEAT[sec].includes(o)&&!(beat===0&&drop.includes(o))?'F':false);
  }
  return a;
}
function permSnareArray(sec){
  const k=permKickArray(sec),st=S.perm.snareStyle;
  if(st==='plain') return k.map(v=>v?constant_ABC_SN_Normal:false);
  if(sec===0) return k.map(()=>false); // ostinato: snare tacet
  if(st==='accent') return k.map((v,i)=>v?constant_ABC_SN_Accent:(i%2===0?constant_ABC_SN_Ghost:false));
  // accents + diddles: accents are singles, everything else is diddled (32nd ghosts)
  const a=k.slice();
  for(let i=0;i<a.length;i++){ if(a[i]){a[i]=constant_ABC_SN_Buzz;i++;} else a[i]=constant_ABC_SN_Ghost; }
  return a;
}
// keep the user's hi-hat-foot (splash) notes under a moving kick
function permMergeKick(perm,user){
  return perm.map((p,i)=>{
    const foot=user[i]===constant_ABC_KI_Splash||user[i]===constant_ABC_KI_SandK;
    if(!p) return foot?constant_ABC_KI_Splash:false;
    return foot?constant_ABC_KI_SandK:p;
  });
}
// Measure 1 of the user's groove as full-size engine arrays
function permBase(){
  const gd=GU.getGrooveDataFromUrlString(stateToGrooveUrl()),npm=gd.notesPerMeasure;
  const full=a=>GU.scaleNoteArrayToFullSize(a.slice(0,npm),1,npm,4,4);
  return {gd,hh:full(gd.hh_array),sn:full(gd.snare_array),kk:full(gd.kick_array),
    stk:full(gd.sticking_array),toms:gd.toms_array.map(full)};
}
// The sheet, one entry per active section: {sec, group, hh, sn, kk, toms, stk}
function permSheet(){
  const b=permBase();
  return permActiveSections().map(sec=>{
    const g=PERM_GROUPS.find(x=>x.secs.includes(sec));
    const moveKick=S.perm.voice==='kick';
    return {sec,group:g,hh:b.hh,stk:b.stk,toms:b.toms,
      sn:moveKick?b.sn:permSnareArray(sec),
      kk:moveKick?permMergeKick(permKickArray(sec),b.kk):b.kk,gd:b.gd};
  });
}
function permutationABC(){
  const sheet=permSheet(),gd=sheet[0].gd,N=sheet[0].hh.length,trip=permTriplets();
  // two sections per line when they fit; on desktop each bar is as wide as the grid's measure
  const g=gridGeom(),mpl=twoPerLine(g)?2:1;
  const title=(document.getElementById('titleIn').value||'').trim();
  const author=(document.getElementById('authorIn').value||'').trim();
  const width=g?Math.round(gridLineWidth(g,mpl)):Math.min(notationAvail(),40+mpl*MEASURE_PX);
  let abc=GU.get_top_ABC_BoilerPlate(true,title,author,'',false,trip,true,4,4,width);
  sheet.forEach((s,i)=>{
    const first=i===0||sheet[i-1].group!==s.group;
    const k=sheet.slice(0,i+1).filter(x=>x.group===s.group).length-1; // index within its group
    const last=i===sheet.length-1||sheet[i+1].group!==s.group;
    // a heading per group; each group ends with a double bar, mpl sections per line
    if(first) abc+=(i===0?'':'T: \n')+'P: '+s.group.nm+'\n';
    const post=last?'|\n':((k+1)%mpl===0?'\n':'\\\n');
    abc+=GU.create_ABC_from_snare_HH_kick_arrays(s.stk.slice(),s.hh,s.sn,s.kk,s.toms,post,N,S.div,N,true,4,4);
  });
  return abc;
}
// MIDI for the whole sheet (legacy createMidiUrlFromClickableUI, permutation branch),
// written into `track` (the Export MIDI dialog's, see app/midi.js); click = with the metronome
function permutationMIDI(track,click){
  const sheet=permSheet(),gd=sheet[0].gd,N=sheet[0].hh.length;
  const freq=click?parseInt(metLastRate,10)||4:0;
  sheet.forEach(s=>GU.MIDI_from_HH_Snare_Kick_Arrays(track,s.hh,s.sn,s.kk,s.toms,'general_MIDI',freq,N,gd.timeDivision,S.swing/100,4,4));
}
// Engine ABC note -> Ritmo note id, for playing the generated voice
const PERM_SN_ID={[constant_ABC_SN_Normal]:'o',[constant_ABC_SN_Accent]:'O',[constant_ABC_SN_Ghost]:'g',[constant_ABC_SN_Buzz]:'z',[constant_ABC_SN_XStick]:'x'};
const PERM_KK_ID={[constant_ABC_KI_Normal]:'o',[constant_ABC_KI_Splash]:'f',[constant_ABC_KI_SandK]:'of'};
