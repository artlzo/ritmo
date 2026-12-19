// Ritmo — Practice playback: count-in, loop (range of bars, how many times) and
// the speed trainer. Count-in and loop are Playback (Play's ▾ in Studio). The settings are saved in localStorage 'ritmo.practice';
// they're practice, not part of the groove, so they don't go into the URL,
// the saved grooves or the song's sections.
//
// How it plays (app/audio.js calls these):
//   practiceStart()      on Play: schedules the count-in clicks, sets the trainer's
//                        start tempo, and returns where the groove starts (in ticks)
//   practiceStep()       on every step: counts the loops, steps the tempo up, and
//                        stops after the last loop (returns false = stay silent)
//   practiceStop()       on Stop: clears what's left and puts the tempo back
//   loopBars()           the bars the sequence plays ([first, last], 0-based)

const PR={countIn:0,loop:true,from:0,to:-1,times:0,trainer:false,tStart:60,tTarget:100,tStep:5,tEvery:2};
// to: -1 = the last bar (so adding bars keeps looping the whole groove) · times: 0 = forever
try{Object.assign(PR,JSON.parse(localStorage.getItem('ritmo.practice')||'{}'))}catch(e){}
function savePractice(){try{localStorage.setItem('ritmo.practice',JSON.stringify(PR))}catch(e){}}

function trainerOn(){return PR.loop&&PR.trainer}
// The bars that loop. Loop off = the whole groove, once. Permutations: the whole sheet.
function loopBars(){
  const last=S.measures-1;
  if(!PR.loop) return [0,last];
  const to=PR.to<0?last:Math.min(PR.to,last),from=Math.min(PR.from,to);
  return [from,to];
}
function loopLimit(){return !PR.loop?1:PR.times} // 0 = no limit
function loopIsPart(){const [f,t]=loopBars();return PR.loop&&!permActive()&&(f>0||t<S.measures-1)}

/* ─── playback ─── */
let RUN=null; // {pass, begun, done, ids, bpm0, bpm, shown, ci}
function practiceStart(){
  const T=Tone.getTransport();
  RUN={pass:0,begun:false,done:false,ids:[],bpm0:S.bpm};
  if(trainerOn()){RUN.bpm=clampBpm(PR.tStart);T.bpm.value=RUN.bpm;showBpm(RUN.bpm);}
  // count-in: a click on every beat (the bar's first one accented), the count in the Play button
  const beat=T.PPQ*4/S.tsDen,n=PR.countIn*S.tsNum;
  for(let i=0;i<n;i++){
    const c=i%S.tsNum+1;
    RUN.ids.push(T.schedule(t=>{metClick(c===1?'acc':'beat',t);Tone.Draw.schedule(()=>showCount(c),t)},Math.round(i*beat)+'i'));
  }
  RUN.ci=Math.round(n*beat);
  if(n) RUN.ids.push(T.schedule(t=>Tone.Draw.schedule(()=>showCount(null),t),RUN.ci+'i'));
  showStat();
  return RUN.ci;
}
function practiceStep(step,time){
  if(!RUN) return true;
  if(RUN.done) return false;
  if(step!==PM.from) return true;
  if(RUN.begun){ // back at the top of the loop: one more done
    RUN.pass++;
    const lim=loopLimit();
    if(lim&&RUN.pass>=lim){
      RUN.done=true;
      Tone.Draw.schedule(()=>{if(isPlaying&&RUN&&RUN.done) togglePlay()},time);
      return false;
    }
    if(trainerOn()&&RUN.bpm!=null&&RUN.pass%Math.max(1,PR.tEvery)===0) trainerBump(time);
  }
  RUN.begun=true;
  Tone.Draw.schedule(showStat,time);
  return true;
}
function trainerBump(time){
  const dir=Math.sign(PR.tTarget-RUN.bpm);if(!dir) return;
  let v=RUN.bpm+dir*Math.max(1,PR.tStep);
  if((v-PR.tTarget)*dir>0) v=PR.tTarget;
  RUN.bpm=clampBpm(v);
  Tone.getTransport().bpm.setValueAtTime(RUN.bpm,time); // on the downbeat, sample-exact
  const b=RUN.bpm;Tone.Draw.schedule(()=>showBpm(b),time);
}
function practiceStop(){
  if(!RUN) return;
  const T=Tone.getTransport();
  RUN.ids.forEach(id=>T.clear(id));
  // the trainer's tempo was practice: back to the groove's own (unless you changed it by hand meanwhile)
  if(RUN.shown!=null&&S.bpm===RUN.shown) setBpm(RUN.bpm0);
  RUN=null;showCount(null);showStat();
}
function clampBpm(v){return Math.max(40,Math.min(240,Math.round(+v)||80))}
// Show a tempo without saving it into the groove (setBpm would, through the song)
function showBpm(v){
  if(!RUN) return;
  RUN.shown=v;S.bpm=v;
  const bv=document.getElementById('bpmV');if(bv) bv.value=v;
  const bd=document.getElementById('bpmDisp');if(bd) bd.textContent=v;
}
function showCount(c){
  const b=document.getElementById('playBtn');if(!b) return;
  let s=b.querySelector('.pr-count');
  if(!s){s=document.createElement('span');s.className='pr-count';b.appendChild(s);}
  s.textContent=c||'';b.classList.toggle('counting',!!c);
}
// "Loop 2 of 4" beside Play, while a run has a count or a trainer
function showStat(){
  const el=document.getElementById('prStat');if(!el) return;
  const lim=loopLimit(),show=RUN&&PR.loop&&(lim||trainerOn());
  el.hidden=!show;
  if(show) el.textContent='Loop '+(RUN.pass+1)+(lim?' of '+lim:'');
}

/* ─── the panels ───
   Playback (count-in, loop): how Play plays. In Studio it's the popover on Play's ▾;
   in the other layouts it sits at the top of Practice.
   Practice (speed trainer): sidebar › Practice, above Permutations. */
function prTog(id){return `<label class="aa-switch"><input type="checkbox" role="switch" id="${id}"><span class="aa-switch-track"></span></label>`}
function prChanged(replay){savePractice();syncPractice();if(replay) recreateSeq();}
function playbackPanel(){
  const p=document.createElement('div');p.className='pnl pr';p.id='playback';
  p.innerHTML=
    `<div class="pr-blk"><span class="ly-blk-h">Count-in</span>
      <div class="seg aa-group" data-variant="tray" role="group" id="segCountIn"><button class="seg-b aa-btn" type="button" data-ci="0">Off</button><button class="seg-b aa-btn" type="button" data-ci="1">1 bar</button><button class="seg-b aa-btn" type="button" data-ci="2">2 bars</button></div></div>
    <div class="pr-blk"><div class="pop-row-between"><span class="pop-cap">Loop</span>${prTog('loopTog')}</div>
      <p class="pop-note" id="loopNote"></p>
      <div class="pr-body" id="loopBody">
        <div class="pr-row" id="loopRange"><span class="pr-lbl">Bars</span><select class="sel" id="loopFrom" aria-label="First bar"></select><span class="pr-to">to</span><select class="sel" id="loopTo" aria-label="Last bar"></select></div>
        <div class="pr-row"><span class="pr-lbl">Repeat</span><div class="seg aa-group" data-variant="tray" role="group" id="segLoopTimes"><button class="seg-b aa-btn" type="button" data-t="0" title="Until you stop">∞</button><button class="seg-b aa-btn" type="button" data-t="2">2×</button><button class="seg-b aa-btn" type="button" data-t="4">4×</button><button class="seg-b aa-btn" type="button" data-t="8">8×</button></div></div>
      </div></div>`;
  const $=s=>p.querySelector(s);
  p.querySelectorAll('#segCountIn .seg-b').forEach(b=>b.addEventListener('click',()=>{PR.countIn=+b.dataset.ci;prChanged()}));
  $('#loopTog').addEventListener('change',e=>{PR.loop=e.target.checked;if(!PR.loop)PR.trainer=false;prChanged(true)});
  $('#loopFrom').addEventListener('change',e=>{PR.from=+e.target.value;const t=loopBars()[1];if(PR.from>t)PR.to=PR.from;prChanged(true)});
  $('#loopTo').addEventListener('change',e=>{const v=+e.target.value;PR.to=v===S.measures-1?-1:v;if(PR.from>v)PR.from=v;prChanged(true)});
  p.querySelectorAll('#segLoopTimes .seg-b').forEach(b=>b.addEventListener('click',()=>{PR.times=+b.dataset.t;prChanged()}));
  return p;
}
function practicePanel(){
  const p=document.createElement('div');p.className='pnl pr';p.id='practice';
  const num=(id,min,max,lbl)=>`<input type="number" class="pr-in" id="${id}" min="${min}" max="${max}" inputmode="numeric" aria-label="${lbl}">`;
  p.innerHTML=
    `<div class="pr-blk"><div class="pop-row-between"><span class="pop-cap">Speed trainer</span>${prTog('trainTog')}</div>
      <p class="pop-note" id="trainNote"></p>
      <div class="pr-body pr-grid" id="trainBody">
        <label class="pr-f"><span class="pr-lbl">Start</span>${num('trStart',40,240,'Start tempo')}<span class="pr-u">BPM</span></label>
        <label class="pr-f"><span class="pr-lbl">Target</span>${num('trTarget',40,240,'Target tempo')}<span class="pr-u">BPM</span></label>
        <label class="pr-f"><span class="pr-lbl">Step</span>${num('trStep',1,40,'Tempo step')}<span class="pr-u">BPM</span></label>
        <label class="pr-f"><span class="pr-lbl">Every</span>${num('trEvery',1,32,'Loops per step')}<span class="pr-u">loops</span></label>
      </div></div>`;
  const $=s=>p.querySelector(s);
  $('#trainTog').addEventListener('change',e=>{PR.trainer=e.target.checked;if(PR.trainer)PR.loop=true;prChanged(true)});
  [['#trStart','tStart',clampBpm],['#trTarget','tTarget',clampBpm],['#trStep','tStep',v=>Math.max(1,Math.min(40,Math.round(+v)||5))],['#trEvery','tEvery',v=>Math.max(1,Math.min(32,Math.round(+v)||1))]]
    .forEach(([s,k,f])=>$(s).addEventListener('change',e=>{PR[k]=f(e.target.value);prChanged()}));
  return p;
}
function syncPractice(){
  markLoopRange();
  const $=s=>document.querySelector(s);
  if(typeof syncPlayCar==='function') syncPlayCar();
  if($('#playback')){
    document.querySelectorAll('#segCountIn .seg-b').forEach(b=>segOn(b,+b.dataset.ci===PR.countIn));
    $('#loopTog').checked=PR.loop;
    $('#loopBody').classList.toggle('off',!PR.loop);
    const perm=permActive(),many=S.measures>1&&!perm,[f,t]=loopBars();
    $('#loopRange').hidden=!many;
    if(many){
      const opts=sel=>{if(sel.options.length!==S.measures) sel.innerHTML=Array.from({length:S.measures},(_,i)=>`<option value="${i}">${i+1}</option>`).join('')};
      opts($('#loopFrom'));opts($('#loopTo'));$('#loopFrom').value=f;$('#loopTo').value=t;
    }
    const times=PR.times,reps=!PR.loop?'':times?times+' times':'until you stop';
    $('#loopNote').textContent=!PR.loop?'Plays the groove once, then stops.'
      :perm?'Loops the whole permutation sheet, '+reps+'.'
      :(S.measures>1&&(f>0||t<S.measures-1)?'Loops '+(f===t?'bar '+(f+1):'bars '+(f+1)+'–'+(t+1))+', '+reps+'.':'Loops the groove, '+reps+'.');
    document.querySelectorAll('#segLoopTimes .seg-b').forEach(b=>segOn(b,+b.dataset.t===PR.times));
  }
  if($('#practice')){
    $('#trainTog').checked=PR.trainer;
    $('#trainBody').classList.toggle('off',!PR.trainer);
    $('#trStart').value=PR.tStart;$('#trTarget').value=PR.tTarget;$('#trStep').value=PR.tStep;$('#trEvery').value=PR.tEvery;
    const up=PR.tTarget>=PR.tStart;
    $('#trainNote').textContent=PR.tStart===PR.tTarget?'Start and target are the same: it stays at '+PR.tStart+' BPM.'
      :'Starts at '+PR.tStart+' BPM and '+(up?'adds ':'takes off ')+PR.tStep+' every '+(PR.tEvery>1?PR.tEvery+' loops':'loop')+' until '+PR.tTarget+'.'+(PR.trainer?'':' Turns Loop on.');
  }
}
// Bars outside the loop fade in the grid
function markLoopRange(){
  const part=loopIsPart(),[f,t]=loopBars(),s=spm();
  document.querySelectorAll('#gridWrap .cell').forEach(c=>{const m=Math.floor(+c.dataset.step/s);c.classList.toggle('out-loop',part&&(m<f||m>t))});
}
