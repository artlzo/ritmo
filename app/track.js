// Ritmo — Backing track: an imported audio clip that plays along with the groove, in the editor, while
// recording on the pads and in practice mode. The clip is cut to whole bars (app/trim.js), so it loops in step with the
// grid. It follows the tempo by playing faster or slower, which also moves its pitch, like a record.
// One track at a time. The file and its cut are kept in IndexedDB ('ritmo' › 'kv' › 'track'), so a reload keeps it.

let TRK=null;     // {nm, blob, a: start in the file (s), bpm: its own tempo, q: length in quarter notes, buf: the cut clip}
let trkSrc=null,trkVol=null;

/* ─── playing ─── the sequencers call these; without a track they do nothing */
// On the run's first step: from quarter note q of the groove, at `time`
function trkBegin(time,q,bpm){
  if(!TRK||trkSrc) return;
  if(!trkVol){trkVol=new Tone.Volume(mixDb('trk')).toDestination()}
  trkSrc=trkSource(trkVol,time,q,bpm);
}
function trkRate(bpm,time){
  if(trkSrc) trkSrc.playbackRate.setValueAtTime(bpm/TRK.bpm,time==null?Tone.now():time);
}
function trkEnd(){
  if(!trkSrc) return;
  const s=trkSrc;trkSrc=null;
  s.onended=()=>s.dispose();
  try{s.stop()}catch(e){s.dispose()} // stopped before it began
}
// Works in any Tone context: the audio export uses it too
function trkSource(out,time,q,bpm){
  const s=new Tone.ToneBufferSource({url:TRK.buf,loop:true,playbackRate:bpm/TRK.bpm}).connect(out);
  s.start(time,(q%TRK.q)*60/TRK.bpm);
  return s;
}

/* ─── the clip ─── */
// A piece of a sound as its own buffer, with 3 ms fades so the cuts don't click.
// `sec` longer than what's there is filled with silence.
function cutBuffer(buf,a,sec){
  const r=buf.sampleRate,n=Math.max(1,Math.round(sec*r)),from=Math.round(a*r),have=Math.max(0,Math.min(n,buf.length-from));
  const out=Tone.getContext().createBuffer(buf.numberOfChannels,n,r),f=Math.min(Math.round(.003*r),have>>1);
  for(let c=0;c<buf.numberOfChannels;c++){
    const d=out.getChannelData(c);d.set(buf.getChannelData(c).subarray(from,from+have));
    if(from>0) for(let i=0;i<f;i++) d[i]*=i/f;
    if(from+have<buf.length) for(let i=0;i<f;i++) d[have-1-i]*=i/f;
  }
  return out;
}
async function decodeAudio(blob){return Tone.getContext().decodeAudioData(await blob.arrayBuffer())}
async function setTrack(t,buf){
  if(isPlaying) togglePlay();
  TRK=Object.assign({},t,{buf:cutBuffer(buf,t.a,t.q*60/t.bpm)});
  syncTrack();await saveTrack();
}
function removeTrack(){if(isPlaying) togglePlay();trkEnd();TRK=null;syncTrack();saveTrack()}

function trkDb(){
  return new Promise((ok,bad)=>{const r=indexedDB.open('ritmo',1);
    r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>ok(r.result);r.onerror=()=>bad(r.error)});
}
async function trkStore(mode,fn){
  const db=await trkDb();
  try{return await new Promise((ok,bad)=>{const tx=db.transaction('kv',mode),r=fn(tx.objectStore('kv'));tx.oncomplete=()=>ok(r.result);tx.onerror=tx.onabort=()=>bad(tx.error)})}
  finally{db.close()}
}
async function saveTrack(){
  try{
    if(!TRK) return await trkStore('readwrite',s=>s.delete('track'));
    const {nm,blob,a,bpm,q}=TRK;await trkStore('readwrite',s=>s.put({nm,blob,a,bpm,q},'track'));
  }catch(e){console.warn('The track plays, but could not be kept for next time:',e)} // private windows, full disk
}
async function restoreTrack(){
  try{
    const t=await trkStore('readonly',s=>s.get('track'));
    if(!t||TRK) return;
    const buf=await decodeAudio(t.blob);
    if(TRK) return; // one was added meanwhile
    TRK=Object.assign(t,{buf:cutBuffer(buf,t.a,t.q*60/t.bpm)});syncTrack();
  }catch(e){}
}

/* ─── in the mixer ─── its own strip, and a line with its name: cut again, remove */
function syncTrack(){
  const box=document.getElementById('mixer');if(!box) return;
  const on=!!TRK;
  box.classList.toggle('has-trk',on);
  box.querySelector('[data-ch="trk"]').hidden=!on;
  let r=box.querySelector('.mix-trk');
  if(!r){
    r=mk('div','mix-trk');
    const cut=mk('button','mix-mute',ico('scissors')),del=mk('button','mix-mute',ico('trash-2'));
    cut.type=del.type='button';cut.setAttribute('aria-label','Trim the track');del.setAttribute('aria-label','Remove the track');
    cut.addEventListener('click',()=>editTrack());del.addEventListener('click',removeTrack);
    r.append(mk('span','mix-trk-n'),cut,del);box.appendChild(r);
    tip(cut,'Trim','Cut the track again, or change its tempo');tip(del,'Remove track');
  }
  r.hidden=!on;if(on) r.firstChild.textContent=TRK.nm;
}
