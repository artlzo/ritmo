// Ritmo — How-tos: the small looping pictures on the Learn page (Arturo, 2026-12-30: "so much text… need to be
// instructional"). Each one acts out a move on Ritmo's own parts: a pointer clicks, the notes land.
// They take turns, one at a time, so the page never flickers; a click or tap plays that one. At rest each shows its result.
// A how-to is a function that fills its stage and returns {reset, play(c)}; c moves the pointer and waits.

const HT_STOP={}; // thrown to leave a how-to halfway
const htWave=(()=>{let s=7;const r=()=>(s=s*16807%2147483647)/2147483647;
  return Array.from({length:72},(_,i)=>{const beat=i%6===0?1:i%3===0?.62:.3,part=i<12?.18:i>=54?1.1:.8;return Math.min(1,(beat*.75+r()*.25)*part)})})();

// a small grid with Ritmo's own cells: rows of [instrument, label]
function htGrid(beats,sub,rows=[['hihat','HH'],['snare','SN'],['kick','KK']]){
  const el=mk('div','ht-grid'),cells={},n=beats*sub,pat={};
  rows.forEach(([id,lb])=>{
    const r=mk('div','g-row');r.dataset.inst=id;if(lb) r.appendChild(mk('span','ht-lb',lb));cells[id]=[];pat[id]=Array(n).fill(0);
    for(let b=0;b<beats;b++){const g=mk('div','g-beat');for(let i=0;i<sub;i++){const c=mk('div','cell');cells[id].push(c);g.appendChild(c)}r.appendChild(g)}
    el.appendChild(r)});
  const G={el,cells,pat,n,
    set(id,i,v){pat[id][i]=v;updateCell(cells[id][i],id,v)},
    fill(p){Object.keys(cells).forEach(id=>cells[id].forEach((_,i)=>G.set(id,i,(p[id]||[])[i]||0)))},
    head(i){Object.values(cells).forEach(r=>r.forEach((c,k)=>c.classList.toggle('phead',k===i)))}};
  return G;
}
const htSheet=()=>{const el=mk('div','ht-sheet');
  return {el,draw(p,ts='4-4',div=8){el.innerHTML=thumbSvg({ts,div,measures:1,bpm:80,swing:0,p:Object.assign({},p)})}}};
const HT_ROCK={hihat:['x','x','x','x','x','x','x','x'],snare:[0,0,'o',0,0,0,'o',0],kick:['o',0,0,0,'o',0,0,0]};
const htHats={hihat:HT_ROCK.hihat,snare:Array(8).fill(0),kick:Array(8).fill(0)};
async function htPass(c,G,ms=150,from=0,to=G.n){for(let i=from;i<to;i++){G.head(i);await c.wait(ms)}G.head(-1)}

const HOWTO={
  write(st){
    const S1=htSheet(),G=htGrid(4,2);st.append(S1.el,G.el);
    const draw=()=>S1.draw(G.pat);
    return {reset(){G.head(-1);G.fill(htHats);draw()},
      async play(c){for(const [id,i] of [['kick',0],['snare',2],['kick',4],['snare',6]]){await c.click(G.cells[id][i]);G.set(id,i,'o');draw();await c.wait(260)}
        c.hide();await htPass(c,G)}};
  },
  accent(st){
    const S1=htSheet(),G=htGrid(4,2),m=mk('div','ht-menu');st.append(S1.el,G.el,m);
    const rows=['Normal','Accent','Ghost'].map(t=>{const r=mk('div','ht-mi',t);m.appendChild(r);return r});
    const draw=()=>S1.draw(G.pat);
    return {reset(){m.hidden=true;G.fill(HT_ROCK);draw()},
      async play(c){for(const [i,k,v] of [[2,1,'O'],[3,2,'g'],[6,1,'O']]){
        const cell=G.cells.snare[i];await c.click(cell,true);
        const a=st.getBoundingClientRect(),b=cell.getBoundingClientRect();m.hidden=false;m.style.left=b.right-a.left+4+'px';m.style.top=b.top-a.top-62+'px';
        if(i>4){m.style.left=b.left-a.left-m.offsetWidth-4+'px'}
        await c.wait(250);rows[k].classList.add('on');await c.click(rows[k]);rows[k].classList.remove('on');m.hidden=true;G.set('snare',i,v);draw();await c.wait(400)}
        c.hide()}};
  },
  triplets(st){
    const S1=htSheet(),bar=mk('div','ht-bar'),ts=mk('span','','4/4'),div=mk('span'),seg=mk('div','ht-seg'),a=mk('span','','Straight'),b=mk('span','','Triplets'),box=mk('div','ht-box');
    seg.append(a,b);bar.append(ts,div,seg);st.append(S1.el,bar,box);
    const show=tr=>{const n=tr?6:4,G=htGrid(2,n,[['hihat','HH'],['kick','KK']]),p={hihat:Array(2*n).fill('x'),snare:Array(2*n).fill(0),kick:Array.from({length:2*n},(_,i)=>i%n?0:'o')};
      G.fill(p);box.replaceChildren(G.el);div.textContent=tr?'1/16T':'1/16';a.classList.toggle('on',!tr);b.classList.toggle('on',tr);S1.draw(p,'2-4',tr?24:16)};
    ts.textContent='2/4';
    return {reset(){seg.classList.remove('in');show(false)},
      async play(c){await c.click(div);seg.classList.add('in');await c.wait(400);await c.click(b);show(true);await c.wait(700);c.hide()}};
  },
  record(st){
    const bar=mk('div','ht-rec'),dot=mk('span','ht-dot'),pads=mk('div','ht-pads'),G=htGrid(4,2);
    const pad=(t,k)=>{const p=mk('span','ht-pad',`<b>${t}</b><kbd>${k}</kbd>`);pads.appendChild(p);return p};
    const P={snare:pad('Snare','D'),kick:pad('Kick','F'),hihat:pad('Hi-hat','J')};
    bar.append(dot,pads);st.append(bar,G.el);
    return {reset(){dot.className='ht-dot';dot.textContent='';G.head(-1);G.fill({})},
      async play(c){await c.click(dot);c.hide();dot.classList.add('on');
        for(let i=1;i<5;i++){dot.textContent=i;await c.wait(330)}dot.textContent='';
        for(let i=0;i<8;i++){G.head(i);['hihat','snare','kick'].forEach(id=>{const v=HT_ROCK[id][i];if(!v) return;G.set(id,i,v);P[id].classList.add('hit');c.later(()=>P[id].classList.remove('hit'),130)});await c.wait(260)}
        G.head(-1);dot.className='ht-dot'}};
  },
  loop(st){
    const two=mk('div','ht-two');st.append(two);
    const M=[1,2].map(n=>{const w=mk('div','ht-m'),pill=mk('span','ht-pill','Measure '+n),G=htGrid(2,2,[['hihat',''],['snare',''],['kick','']]);w.append(pill,G.el);two.appendChild(w);
      G.fill(n===1?{hihat:['x','x','x','x'],snare:[0,0,'o',0],kick:['o',0,0,0]}:{hihat:['x',0,'x',0],snare:[0,'o','o','o'],kick:['o',0,0,'o']});return {w,pill,G}});
    const pick=on=>{M[1].pill.classList.toggle('on',on);M[0].w.classList.toggle('out',on)};
    return {reset(){pick(false);M.forEach(m=>m.G.head(-1))},
      async play(c){await htPass(c,M[0].G,200);c.over(M[1].pill);await htPass(c,M[1].G,200);await c.click(M[1].pill);pick(true);c.hide();
        for(let k=0;k<3;k++) await htPass(c,M[1].G,200)}};
  },
  practice(st){
    const S1=htSheet(),row=mk('div','ht-train'),lb=mk('span','','Speed trainer'),sw=mk('span','ht-sw'),n=mk('div','ht-bpm');
    S1.el.classList.add('ht-big');S1.draw(HT_ROCK);row.append(lb,sw);st.append(S1.el,n,row);
    const bpm=v=>{n.innerHTML=`<b>${v}</b> BPM`};
    return {reset(){sw.classList.remove('on');bpm(60)},
      async play(c){await c.click(sw);sw.classList.add('on');c.hide();for(let v=60;v<=100;v+=5){bpm(v);await c.wait(320)}}};
  },
  transcribe(st){
    const tags=mk('div','ht-tags'),w=mk('div','ht-wave',htWave.map(v=>`<i style="height:${Math.max(6,v*100).toFixed(0)}%"></i>`).join('')),ph=mk('span','ht-ph'),keys=mk('div','ht-keys');
    const tch=matchMedia('(hover:none)').matches,K={G:mk('kbd','',tch?'+ Groove':'G'),F:mk('kbd','',tch?'+ Fill':'F')};keys.append(K.G,K.F);w.appendChild(ph);st.append(tags,w,keys);
    const T=[[12,'Groove A','G'],[36,'Fill','F'],[42,'A',''],[54,'Groove B','G']].map(([i,t,k],j,all)=>{const e=mk('span','ht-tag'+(k==='F'?' fill':''),k==='F'?'':t);e.style.left=i/72*100+'%';e.style.width=((all[j+1]?all[j+1][0]:72)-i)/72*100+'%';tags.appendChild(e);return {i,k,e}});
    const at=i=>{ph.style.left=i/72*100+'%'};
    return {reset(){at(0);T.forEach(t=>t.e.classList.remove('in'))},
      async play(c){for(let i=0;i<=72;i++){at(i);const t=T.find(x=>x.i===i);if(t){t.e.classList.add('in');if(t.k){K[t.k].classList.add('hit');c.later(()=>K[t.k].classList.remove('hit'),260)}}await c.wait(65)}}};
  },
  share(st){
    const S1=htSheet(),b=mk('span','ht-ic',ico('share')),m=mk('div','ht-menu ht-share'),ok=mk('div','ht-toast','Image copied');
    const rows=[['copy','Copy image'],['file-music','Export MIDI…'],['file-audio','Export audio…'],['video','Record video…']].map(([i,t])=>{const r=mk('div','ht-mi',ico(i)+t);m.appendChild(r);return r});
    S1.el.classList.add('ht-paper');S1.draw(HT_ROCK);st.append(S1.el,b,m,ok);
    return {reset(){m.classList.remove('in');ok.classList.remove('in')},
      async play(c){await c.click(b);m.classList.add('in');await c.wait(500);rows[0].classList.add('on');await c.click(rows[0]);rows[0].classList.remove('on');ok.classList.add('in');c.hide();await c.wait(500)}};
  }
};

// Fills a stage; run(true) plays it, run(false) jumps to the result
function htMake(kind,stage){
  const cur=mk('span','ht-cur',matchMedia('(hover:none)').matches?'':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3v16l4.5-4 2.7 6 2.6-1.2-2.7-5.8H18z"/></svg>');
  cur.classList.toggle('dot',!cur.firstChild);
  const d=HOWTO[kind](stage);stage.appendChild(cur);
  let gen=0,cut=null;
  const stop=()=>{gen++;if(cut) cut()};
  async function run(slow){
    stop();const me=gen;
    // stopping ends the wait at once, so a tap answers right away
    const wait=ms=>slow?new Promise((ok,no)=>{const id=setTimeout(()=>{cut=null;ok()},ms);cut=()=>{cut=null;clearTimeout(id);no(HT_STOP)}}):Promise.resolve();
    const over=el=>{if(!slow) return;const a=stage.getBoundingClientRect(),b=el.getBoundingClientRect();cur.style.transform=`translate(${b.left-a.left+b.width/2}px,${b.top-a.top+b.height/2}px)`;cur.classList.add('in')};
    const c={wait,over,hide(){cur.classList.remove('in')},later(fn,ms){slow?setTimeout(()=>{if(me===gen) fn()},ms):fn()},
      async click(el,right){over(el);await wait(620);cur.classList.add('press');if(right) cur.classList.add('right');
        await wait(150);cur.classList.remove('press','right')}};
    const start=()=>{cur.classList.remove('in','press','right');d.reset()};
    try{
      if(slow){stage.classList.add('swap');await wait(180)} // fades from the result back to the start, no jump
      start();stage.classList.remove('swap');await wait(600);await d.play(c);await wait(1400)}catch(e){if(e!==HT_STOP) throw e}
    if(me===gen) stage.classList.remove('swap');
  }
  return {run,stop};
}
// One plays at a time, in order, among those on screen. A click plays that one next, now. go(false) stops them.
function htTurns(cards){
  let on=false,turn=0,next=null,playing=null;
  const seen=new Set(),io=new IntersectionObserver(es=>es.forEach(e=>e.isIntersecting?seen.add(e.target):seen.delete(e.target)),{threshold:.7});
  const still=matchMedia('(prefers-reduced-motion:reduce)');
  const act=async(k,me)=>{playing=k;cards.forEach(x=>x.el.classList.toggle('live',x===k));await k.how.run(true);if(me===turn){playing=null;k.el.classList.remove('live')}};
  const loop=async(me,first)=>{
    let last=first?cards.indexOf(first)-1:-1;next=first||null;
    while(on&&me===turn){
      let k=next;next=null;
      if(!k&&!still.matches) for(let i=1;i<=cards.length&&!k;i++){const x=cards[(last+i)%cards.length];if(seen.has(x.el)) k=x}
      if(!k&&still.matches) return; // only what you click moves
      if(!k||document.hidden){next=k;await new Promise(r=>setTimeout(r,300));continue}
      last=cards.indexOf(k);await act(k,me);
    }
  };
  cards.forEach(k=>{io.observe(k.el);k.el.addEventListener('click',()=>{
    const p=playing;turn++;if(p){p.how.stop();if(p!==k) p.how.run(false)}
    loop(turn,k)})});
  return {go(v){
    on=v;turn++;playing=null;
    cards.forEach(k=>{k.how.stop();k.el.classList.remove('live');if(v) k.how.run(false)}); // at rest: the result
    if(v) loop(turn);
  }};
}
