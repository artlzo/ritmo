// Ritmo — MIDI: the Export MIDI dialog (this groove or the whole song, repeats,
// click track, drum map). The notes come from the engine's own MIDI writer
// (GU.MIDI_from_HH_Snare_Kick_Arrays, one measure at a time, exactly as
// GU.create_MIDIURLFromGrooveData does); Ritmo only chooses what goes in, adds
// tempo / time-signature / marker events between sections, and remaps the
// note numbers on the way out. Settings are saved in localStorage 'ritmo.midi'.

// Every note the engine writes in general_MIDI mode, and what it is.
// gm = the note in the General MIDI preset. That's the engine's own note, except
// the buzz roll: the engine writes 104, which isn't a GM drum, so GM sends a snare.
const MIDI_VOICES=[
  {n:35,nm:'Kick',gm:35},
  {n:38,nm:'Snare',gm:38},
  {n:37,nm:'Cross stick',gm:37},
  {n:104,nm:'Buzz roll',gm:38},
  {n:42,nm:'Hi-hat closed',gm:42},
  {n:46,nm:'Hi-hat open',gm:46},
  {n:44,nm:'Hi-hat foot',gm:44},
  {n:49,nm:'Crash',gm:49},
  {n:51,nm:'Ride',gm:51},
  {n:53,nm:'Ride bell',gm:53},
  {n:48,nm:'High tom',gm:48},
  {n:43,nm:'Low tom',gm:43},
  {n:76,nm:'Click accent',gm:76},
  {n:77,nm:'Click',gm:77}
];
const MIDI_KEY='ritmo.midi';
// what: 'groove' | 'song' · reps: 1|2|4|8 · click: bool · map: 'gm' | 'custom' · custom: {engineNote: outNote}
let MIDI_SET={what:'groove',reps:1,click:false,map:'gm',custom:{}};
try{Object.assign(MIDI_SET,JSON.parse(localStorage.getItem(MIDI_KEY)||'{}'))}catch(e){}
function storeMidiSet(){try{localStorage.setItem(MIDI_KEY,JSON.stringify(MIDI_SET))}catch(e){}}

// engine note -> the note to send, for the current drum map
function midiNoteMap(){
  const m={};
  MIDI_VOICES.forEach(v=>{
    const c=MIDI_SET.custom[v.n];
    m[v.n]=MIDI_SET.map==='custom'&&c>=0&&c<=127?c:v.gm;
  });
  return m;
}
// Note name, C3 = 60 (Ableton, Logic, Cubase, most drum plugins)
function midiNoteName(n){return ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][n%12]+(Math.floor(n/12)-2)}

// A saved groove (grooveNow() / a song section) -> a Groove Scribe URL, like stateToGrooveUrl()
function grooveObjToUrl(g){
  const [n,d]=g.ts.split('-');g=Object.assign({},g,{p:shownPattern(g.p)});
  let u='?TimeSig='+n+'/'+d+'&Div='+g.div+'&measures='+(g.measures||1)+'&tempo='+g.bpm+'&swing='+(g.swing||0);
  u+='&H='+encVoice(g.p.hihat||[],H_MAP)+'&S='+encVoice(g.p.snare||[],S_MAP)+'&K='+encVoice(g.p.kick||[],K_MAP);
  if(g.toms) u+='&T1='+encVoice(g.p.tom1||[],T_MAP)+'&T4='+encVoice(g.p.tom2||[],T_MAP);
  return u;
}
// The grid as it is now, in the same shape as a song section
function grooveObjNow(){
  return {ts:S.tsNum+'-'+S.tsDen,div:S.div,bpm:S.bpm,swing:S.swing,measures:S.measures,toms:S.showToms,p:S.pattern};
}

// Meta events between sections: tempo, time signature, a marker with the name
function midiMeta(track,bpm,num,den,name){
  track.setTempo(bpm);
  track.addEvent(new Midi.MetaEvent({type:Midi.MetaEvent.TIME_SIG,data:[num,Math.round(Math.log2(den)),24,8]}));
  if(name) track.addEvent(new Midi.MetaEvent({type:Midi.MetaEvent.MARKER,data:[...unescape(encodeURIComponent(name))].map(c=>c.charCodeAt(0))}));
}
// One groove, written `reps` times: the engine's per-measure loop from create_MIDIURLFromGrooveData
function midiWriteGroove(track,g,reps,click,name){
  const gd=GU.getGrooveDataFromUrlString(grooveObjToUrl(g));
  gd.metronomeFrequency=click?midiClickRate():0;
  midiMeta(track,gd.tempo,gd.numBeats,gd.noteValue,name);
  const full=a=>GU.scaleNoteArrayToFullSize(a,gd.numberOfMeasures,gd.notesPerMeasure,gd.numBeats,gd.noteValue);
  const hh=full(gd.hh_array),sn=full(gd.snare_array),kk=full(gd.kick_array);
  const mn=hh.length/gd.numberOfMeasures,swing=gd.swingPercent/100;
  for(let r=0;r<reps;r++) for(let m=0;m<gd.numberOfMeasures;m++){
    const toms=[];
    for(let i=0;i<constant_NUMBER_OF_TOMS;i++){
      const o=gd.notesPerMeasure;
      toms[i]=GU.scaleNoteArrayToFullSize(gd.toms_array[i].slice(o*m,o*(m+1)),1,gd.notesPerMeasure,gd.numBeats,gd.noteValue);
    }
    const sl=a=>a.slice(mn*m,mn*(m+1));
    GU.MIDI_from_HH_Snare_Kick_Arrays(track,sl(hh),sl(sn),sl(kk),toms,'general_MIDI',gd.metronomeFrequency,mn,gd.timeDivision,swing,gd.numBeats,gd.noteValue);
  }
}
// The engine's MIDI click knows 4, 8 and 16; the triplet rate (3) clicks on the beat
function midiClickRate(){const r=parseInt(metLastRate,10);return [4,8,16].includes(r)?r:4}
// A track whose notes go through the drum map
function mappedTrack(){
  const t=new Midi.Track(),map=midiNoteMap(),on=t.addNoteOn,off=t.addNoteOff;
  t.addNoteOn=t.noteOn=function(ch,p,time,vel){return on.call(t,ch,p in map?map[p]:p,time,vel)};
  t.addNoteOff=t.noteOff=function(ch,p,time,vel){return off.call(t,ch,p in map?map[p]:p,time,vel)};
  return t;
}
function songSections(){return typeof SONG!=='undefined'&&SONG&&SONG.sections&&SONG.sections.length>1?SONG.sections:null}
function midiFileName(){
  const t=(document.getElementById('titleIn').value||'').trim()||'groove';
  if(MIDI_SET.what==='song'&&songSections()) return t+'.mid';
  const sec=typeof SONG!=='undefined'&&SONG&&SONG.sections&&SONG.sections.length>1?SONG.sections[SONG.active]:null;
  return (sec?t+' - '+sec.nm:t)+'.mid';
}
// Build the file for the current settings; returns a data: URL
function buildMIDI(){
  const file=new Midi.File(),track=mappedTrack();file.addTrack(track);
  track.setInstrument(0,0x13);
  const reps=MIDI_SET.reps||1,click=!!MIDI_SET.click,secs=songSections();
  if(MIDI_SET.what==='song'&&secs){
    if(typeof songCommit==='function') songCommit(); // the grid's last edit lands in its section first
    secs.forEach(s=>midiWriteGroove(track,s.g,reps,click,s.nm));
  }else if(permActive()){
    midiMeta(track,S.bpm,4,4);
    for(let r=0;r<reps;r++) permutationMIDI(track,click);
  }else midiWriteGroove(track,grooveObjNow(),reps,click);
  return 'data:audio/midi;base64,'+btoa(file.toBytes());
}
function exportMIDI(){
  try{
    const a=document.createElement('a');a.href=buildMIDI();a.download=midiFileName();
    document.body.appendChild(a);a.click();a.remove();
  }catch(e){console.error('MIDI export failed:',e)}
}

/* ─── the dialog ─── */
let MIDI_DLG=null;
function buildMidiDialog(){
  const el=(tag,cls,html)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(html!=null)e.innerHTML=html;return e};
  const ov=el('div','ly-modal-ov midi-ov');ov.hidden=true;
  const m=el('div','ly-modal midi-dlg');m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');m.setAttribute('aria-labelledby','midiT');
  m.appendChild(el('div','ly-modal-h','Export MIDI'));m.firstChild.id='midiT';
  m.appendChild(el('p','ly-modal-p','A standard MIDI file on channel 10, ready for a DAW or a drum plugin.'));
  const fld=(lbl,node,cls)=>{const l=el('div','ly-fld'+(cls?' '+cls:''));l.append(el('span','ly-fld-l',lbl),node);m.appendChild(l);return l};
  const seg=(key,opts)=>{
    const s=el('div','seg aa-group');s.dataset.variant='tray';
    opts.forEach(([v,lb])=>{const b=el('button','seg-b aa-btn',lb);b.type='button';b.dataset.v=v;
      b.addEventListener('click',()=>{MIDI_SET[key]=typeof MIDI_SET[key]==='number'?+v:typeof MIDI_SET[key]==='boolean'?v==='1':v;storeMidiSet();syncMidiDialog()});s.appendChild(b)});
    s.dataset.key=key;return s;
  };
  MIDI_DLG={ov,m};
  MIDI_DLG.what=fld('Export',seg('what',[['groove','This groove'],['song','Whole song']]));
  fld('Repeat',seg('reps',[['1','Once'],['2','2×'],['4','4×'],['8','8×']]));
  fld('Click track',seg('click',[['0','Off'],['1','On']]));
  fld('Drum map',seg('map',[['gm','General MIDI'],['custom','Custom']]));
  // custom map: one row per voice, the note number and its name
  const tbl=el('div','midi-map');
  MIDI_VOICES.forEach(v=>{
    const r=el('label','midi-row');
    const inp=el('input','meta-in midi-n');inp.type='number';inp.min=0;inp.max=127;inp.dataset.n=v.n;
    const nm=el('span','midi-nm');
    inp.addEventListener('input',()=>{const x=parseInt(inp.value,10);if(x>=0&&x<=127){MIDI_SET.custom[v.n]=x;storeMidiSet()}nm.textContent=x>=0&&x<=127?midiNoteName(x):''});
    r.append(el('span','midi-v',v.nm),inp,nm);tbl.appendChild(r);
  });
  const reset=el('button','aa-btn midi-reset','Reset to General MIDI');reset.type='button';reset.dataset.variant='link';reset.dataset.size='sm';
  reset.addEventListener('click',()=>{MIDI_SET.custom={};storeMidiSet();syncMidiDialog()});
  MIDI_DLG.map=el('div','midi-map-w');MIDI_DLG.map.append(tbl,reset);m.appendChild(MIDI_DLG.map);
  const go=el('button','aa-btn','Export');go.type='button';go.dataset.variant='primary';
  const cancel=el('button','aa-btn','Cancel');cancel.type='button';
  const foot=el('div','ly-modal-f');foot.append(cancel,go);m.appendChild(foot);
  ov.appendChild(m);document.body.appendChild(ov);
  const close=()=>{ov.hidden=true};
  go.addEventListener('click',()=>{exportMIDI();close()});
  cancel.addEventListener('click',close);
  ov.addEventListener('mousedown',e=>{if(e.target===ov)close()});
  ov.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();close()}});
}
function syncMidiDialog(){
  const D=MIDI_DLG,secs=songSections();
  D.what.hidden=!secs;
  if(secs) D.what.querySelector('[data-v="groove"]').textContent='This section ('+SONG.sections[SONG.active].nm+')';
  D.m.querySelectorAll('.seg[data-key]').forEach(s=>{
    const v=MIDI_SET[s.dataset.key],sv=typeof v==='boolean'?(v?'1':'0'):String(v);
    s.querySelectorAll('.seg-b').forEach(b=>segOn(b,b.dataset.v===sv));
  });
  D.map.hidden=MIDI_SET.map!=='custom';
  const map=midiNoteMap();
  D.map.querySelectorAll('.midi-n').forEach(inp=>{
    if(document.activeElement===inp) return;
    inp.value=map[inp.dataset.n];inp.nextElementSibling.textContent=midiNoteName(map[inp.dataset.n]);
  });
}
function openMidiDialog(){
  if(!MIDI_DLG) buildMidiDialog();
  if(typeof closePops==='function') closePops(null);
  document.body.classList.remove('side-m');
  syncMidiDialog();MIDI_DLG.ov.hidden=false;
  (MIDI_DLG.m.querySelector('[data-variant="primary"]')).focus();
}
