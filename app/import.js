// Ritmo — Import: Library › Import, or drop a file anywhere. MIDI goes on the grid as notes; audio opens the cutter (app/trim.js).

const IMP_BARS=8; // a longer MIDI file asks which bars you want

function importFile(file){
  if(!file) return;
  closePops(null);if(PMO.open) closePracticeMode();
  if(/\.(mid|midi|smf)$/i.test(file.name)||/midi/i.test(file.type)) return importMidi(file);
  return openAudioImport(file);
}
function pickImport(){
  const i=document.createElement('input');i.type='file';i.accept='.mid,.midi,audio/*';
  i.addEventListener('change',()=>importFile(i.files[0]));i.click();
}
function wireImport(){
  // Library: Import, beside Save
  LY.imp=mk('button','ly-ib ly-save ly-imp',ico('folder-open')+'<span>Import</span>');LY.imp.type='button';
  tip(LY.imp,'Import','A MIDI groove, or audio to play along with');
  LY.imp.addEventListener('click',pickImport);
  LY.save.parentNode.insertBefore(LY.imp,LY.save);
  // drop a file anywhere
  const hasFile=e=>e.dataTransfer&&[...e.dataTransfer.types].includes('Files');
  const ov=mk('div','imp-drop','<span>Drop MIDI or audio</span>');ov.hidden=true;document.body.appendChild(ov);
  let t=0;
  window.addEventListener('dragover',e=>{if(!hasFile(e)) return;e.preventDefault();e.dataTransfer.dropEffect='copy';ov.hidden=false;clearTimeout(t);t=setTimeout(()=>{ov.hidden=true},200)});
  window.addEventListener('drop',e=>{if(!hasFile(e)) return;e.preventDefault();ov.hidden=true;importFile(e.dataTransfer.files[0])});
}

/* ═══ MIDI ═══ */
// A standard MIDI file -> {notes: [{q: position in quarter notes, ch, n, v}], bpm, num, den}. The first tempo and time signature count.
function parseMidi(ab){
  const d=new DataView(ab);let p=0;
  const u8=()=>d.getUint8(p++),u16=()=>{p+=2;return d.getUint16(p-2)},u32=()=>{p+=4;return d.getUint32(p-4)};
  const vlq=()=>{let v=0,b;do{b=u8();v=v*128+(b&127)}while(b&128);return v};
  const id=()=>String.fromCharCode(u8(),u8(),u8(),u8());
  if(id()!=='MThd') throw new Error('not a MIDI file');
  const hl=u32();u16();u16();const div=u16();p=8+hl;
  if(div&0x8000||!div) throw new Error('timecode MIDI'); // film timecode: no beats to place notes on
  const notes=[];let bpm=0,sig=null,bAt=1e18,sAt=1e18;
  while(p+8<=d.byteLength){
    const ck=id(),end=Math.min(d.byteLength,u32()+p);
    if(ck==='MTrk'){
      let t=0,run=0;
      while(p<end){
        t+=vlq();let st=d.getUint8(p);if(st&128) p++;else st=run;
        if(st===0xff){const ty=u8(),n=vlq(),at=p;
          if(ty===0x51&&n===3&&t<bAt){bAt=t;bpm=6e7/(d.getUint8(at)<<16|d.getUint8(at+1)<<8|d.getUint8(at+2))}
          if(ty===0x58&&n>=2&&t<sAt){sAt=t;sig=[d.getUint8(at),2**d.getUint8(at+1)]}
          p=at+n;if(ty===0x2f) break}
        else if(st===0xf0||st===0xf7) p+=vlq();
        else if(st>=0x80&&st<0xf0){run=st;const a=u8(),b=(st&0xe0)===0xc0?0:u8();if((st&0xf0)===0x90&&b) notes.push({q:t/div,ch:(st&15)+1,n:a,v:b})}
        else throw new Error('damaged MIDI file');
      }
    }
    p=end;
  }
  notes.sort((a,b)=>a.q-b.q);
  return {notes,bpm:bpm||S.bpm,num:sig?sig[0]:4,den:sig?sig[1]:4};
}
// MIDI drum note -> [row, note type]. General MIDI, plus the extra hi-hats most drum plugins use (22, 26).
const IMP_MAP={35:['kick','o'],36:['kick','o'],44:['kick','f'],38:['snare','o'],40:['snare','o'],37:['snare','x'],104:['snare','z'],
  42:['hihat','x'],22:['hihat','x'],46:['hihat','o'],26:['hihat','o'],49:['hihat','cr'],57:['hihat','cr'],52:['hihat','cr'],55:['hihat','cr'],
  51:['hihat','rd'],59:['hihat','rd'],53:['hihat','rb'],50:['tom1','o'],48:['tom1','o'],47:['tom1','o'],45:['tom2','o'],43:['tom2','o'],41:['tom2','o']};
const IMP_CLICK=[33,34,76,77]; // metronome notes: left out without a word
function impMap(){
  const m=Object.assign({},IMP_MAP);
  // your own drum map from Export MIDI reads files back the same way
  if(MIDI_SET.map==='custom') MIDI_VOICES.forEach(v=>{const c=MIDI_SET.custom[v.n];if(c>=0&&c<=127&&IMP_MAP[v.n]) m[c]=IMP_MAP[v.n]});
  return m;
}
// two notes on one row and step: the first in this list wins
const IMP_RANK=['cr','rb','rd','o','X','x', 'O','z','g','f'];

const impMed=a=>a.slice().sort((x,y)=>x-y)[a.length>>1];
// Which grid the notes were played on: {div, swing}. Exact files get the coarsest grid that holds every note;
// played ones the grid they sit closest to, counting that a finer grid is always closer.
function impGrid(qs,den){
  const G=[[2,8],[3,12],[4,16],[6,24],[8,32],[12,48]].filter(g=>divFits(g[1],den));
  const err=(g,sw)=>qs.map(q=>{let p=q*g;if(sw){const u=p%2,b=p-u;p=u>.6&&u<1.8?b+u-sw:p}return Math.abs(p-Math.round(p))/g});
  let best=null;
  const add=(g,div,sw)=>{
    const e=err(g,sw),rms=Math.sqrt(e.reduce((a,v)=>a+v*v,0)/e.length),max=Math.max(...e);
    // swung notes that sit right on 8th triplets are written as triplets
    const s=max<.006?-100+g+(sw?.5:0):(rms+.01)*g*(sw?1.15:1);
    if(!best||s<best.s) best={s,div,swing:Math.round((sw||0)*100)};
  };
  G.forEach(([g,div])=>{
    add(g,div,0);
    if(den!==4||(g!==2&&g!==4)) return;
    const odd=qs.map(q=>q*g%2).filter(u=>u>.6&&u<1.8);if(odd.length<2) return;
    const d=impMed(odd)-1;if(d<.08||d>.65||(g===2&&Math.abs(d-1/3)<.04)) return;
    if(odd.every(u=>Math.abs(u-1-d)<.12)) add(g,div,d);
  });
  return best;
}
// The notes as a groove (the shape of a saved one), for bars from..to
function impRead(mf){
  const map=impMap(),ten=mf.notes.filter(x=>x.ch===10),all=ten.length?ten:mf.notes; // channel 10 = drums; some drum files use another
  const hits=[];let left=0;
  all.forEach(x=>{const m=map[x.n];if(m) hits.push({q:x.q,v:x.v,row:m[0],id:m[1]});else if(!IMP_CLICK.includes(x.n)) left++});
  if(!hits.length||(!ten.length&&hits.length<left)) return null; // a melody, not drums
  let {num,den}=mf;
  if(den===2){num*=2;den=4}
  if(![4,8,16].includes(den)||num<2||num>15){num=4;den=4}
  const g=impGrid(hits.map(h=>h.q),den),perQ={8:2,12:3,16:4,24:6,32:8,48:12}[g.div],sw=g.swing/100,barQ=num*4/den,per=Math.round(barQ*perQ);
  // accents and ghosts stand out from the rest; a file that is loud (or soft) all the way has neither
  const share=f=>hits.filter(f).length/hits.length,acc=share(h=>h.v>=110)<=.5,gh=share(h=>h.v<=60)<=.5;
  hits.forEach(h=>{
    let p=h.q*perQ;const u=p%2;if(sw&&u>.6&&u<1.8) p-=sw;
    h.s=Math.round(p);
    if(h.row==='snare'&&h.id==='o'){if(acc&&h.v>=110) h.id='O';else if(gh&&h.v<=60) h.id='g'}
    if(h.id==='x'&&h.row==='hihat'&&acc&&h.v>=110) h.id='X';
  });
  return {hits,left,num,den,div:g.div,swing:g.swing,per,bpm:Math.max(40,Math.min(240,Math.round(mf.bpm))),
    first:Math.floor(Math.min(...hits.map(h=>h.s))/per),last:Math.floor(Math.max(...hits.map(h=>h.s))/per)};
}
function impApply(r,from,to){
  const n=(to-from+1)*r.per,p={};INSTS.forEach(i=>{p[i.id]=A(n)});
  let toms=false;
  r.hits.forEach(h=>{const s=h.s-from*r.per;if(s<0||s>=n) return;
    const was=p[h.row][s];if(was&&IMP_RANK.indexOf(was)<IMP_RANK.indexOf(h.id)&&!(was==='f')) return;
    if(h.id==='f'&&was) return; // kick and hi-hat foot together: the kick stays
    p[h.row][s]=h.id;if(/^tom/.test(h.row)) toms=true});
  pushUndo();
  LY.active=null;
  applyGroove({ts:r.num+'-'+r.den,div:r.div,bpm:r.bpm,swing:r.swing,measures:to-from+1,stick:false,toms,p});
  renderLibList();
  const b=to-from+1;
  toast((b>1?b+' bars':'1 bar')+' on the grid.'+(r.left?' '+r.left+(r.left>1?' notes':' note')+' left out: no drum for '+(r.left>1?'them':'it')+'.':''));
}
async function importMidi(file){
  let r;
  try{r=impRead(parseMidi(await file.arrayBuffer()))}
  catch(e){toast('That MIDI file can’t be read.');return}
  if(!r){toast('No drum notes in that file.');return}
  if(isPlaying) togglePlay();
  if(r.last-r.first<IMP_BARS) impApply(r,r.first,r.last);
  else openMidiBars(file.name.replace(/\.[^.]+$/,''),r);
}

/* ─── a long file: which bars? ─── */
let IMB=null;
function openMidiBars(nm,r){
  if(!IMB){
    const ov=mk('div','ly-modal-ov');ov.hidden=true;
    const m=mk('div','ly-modal imb');m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');m.tabIndex=-1;
    const hd=mk('div','tr-head'),x=mk('button','st-x',ico('x'));x.type='button';x.setAttribute('aria-label','Close');
    const ttl=mk('div','ly-modal-h'),map=mk('div','imb-map');hd.append(ttl,x);
    const sel=lb=>{const s=mk('select','sel');s.setAttribute('aria-label',lb);return s},from=sel('First bar'),to=sel('Last bar');
    const rows=mk('div','gp'),row=mk('div','gp-row'),c=mk('div','gp-c');c.append(from,mk('span','gp-l','to'),to);row.append(mk('span','gp-l','Bars'),c);rows.appendChild(row);
    const go=mk('button','ly-primary','Put on the grid'),foot=mk('div','ly-modal-f');go.type='button';foot.appendChild(go);
    m.append(hd,mk('p','ly-modal-p'),map,rows,foot);ov.appendChild(m);document.body.appendChild(ov);
    IMB={ov,m,ttl,map,from,to,note:m.querySelector('.ly-modal-p')};
    const close=()=>{ov.hidden=true};
    x.addEventListener('click',close);ov.addEventListener('mousedown',e=>{if(e.target===ov)close()});
    ov.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();close()}});
    from.addEventListener('change',()=>{const n=+to.value-IMB.a;IMB.a=+from.value;to.value=Math.min(IMB.r.last,IMB.a+Math.max(0,n));IMB.sync()});
    to.addEventListener('change',()=>{if(+to.value<+from.value) from.value=to.value;IMB.sync()});
    // the bars as a strip, taller where more is played: click one to start there
    map.addEventListener('click',e=>{const b=e.target.closest('i');if(b){from.value=b.dataset.b;from.dispatchEvent(new Event('change'))}});
    IMB.sync=()=>{IMB.a=+from.value;[...map.children].forEach(b=>b.classList.toggle('on',+b.dataset.b>=+from.value&&+b.dataset.b<=+to.value))};
    go.addEventListener('click',()=>{close();impApply(IMB.r,+from.value,+to.value)});
  }
  IMB.r=r;IMB.ttl.textContent=nm;
  const n=r.last-r.first+1,ct=Array(n).fill(0);r.hits.forEach(h=>ct[Math.floor(h.s/r.per)-r.first]++);
  const top=Math.max(...ct);
  IMB.note.textContent=n+' bars · '+r.num+'/'+r.den+' · '+r.bpm+' BPM. Pick the ones you want.';
  const opts=ct.map((_,i)=>`<option value="${r.first+i}">${i+1}</option>`).join('');
  IMB.from.innerHTML=opts;IMB.to.innerHTML=opts;
  IMB.map.innerHTML=ct.map((c,i)=>`<i data-b="${r.first+i}" style="--h:${Math.round(12+c/top*88)}%"></i>`).join('');
  IMB.from.value=r.first;IMB.to.value=Math.min(r.last,r.first+3);
  IMB.sync();closePops(null);IMB.ov.hidden=false;IMB.m.focus({focusVisible:false});
}
