// Ritmo — Groove library: the built-in example grooves and loading one.

const LIB={
  'Rock':{'8th Note Rock':{ts:'4-4',div:16,bpm:100,p:{hihat:['x',0,'x',0,'x',0,'x',0,'x',0,'x',0,'x',0,'x',0],snare:[0,0,0,0,'o',0,0,0,0,0,0,0,'o',0,0,0],kick:['o',0,0,0,0,0,0,0,'o',0,0,0,0,0,0,0]}},'16th Note Rock':{ts:'4-4',div:16,bpm:80,p:{hihat:['x','x','x','x','x','x','x','x','x','x','x','x','x','x','x','x'],snare:[0,0,0,0,'o',0,0,0,0,0,0,0,'o',0,0,0],kick:['o',0,0,0,0,0,0,0,'o',0,0,0,0,0,0,0]}},'Train Beat':{ts:'4-4',div:16,bpm:110,p:{hihat:['x','x','x','x','x','x','x','x','x','x','x','x','x','x','x','x'],snare:['o',0,'o',0,'o',0,'o',0,'o',0,'o',0,'o',0,'o',0],kick:['o',0,0,0,'o',0,0,0,'o',0,0,0,'o',0,0,0]}}},
  'Funk':{'Basic Funk':{ts:'4-4',div:16,bpm:95,p:{hihat:['x','x','x','x','x','x','x','x','x','x','x','x','x','x','x','x'],snare:[0,0,0,0,'o',0,0,'g',0,0,0,0,'o',0,0,0],kick:['o',0,0,'o',0,0,0,0,'o',0,'o',0,0,0,0,0]}},'Disco':{ts:'4-4',div:16,bpm:110,p:{hihat:['x',0,'x',0,'x',0,'x',0,'x',0,'x',0,'x',0,'x',0],snare:[0,0,0,0,'o',0,0,0,0,0,0,0,'o',0,0,0],kick:['o',0,0,'o',0,0,'o',0,'o',0,0,'o',0,0,'o',0]}},'Hip Hop':{ts:'4-4',div:16,bpm:85,p:{hihat:['x',0,'x',0,'x',0,'x',0,'x',0,'x',0,'x',0,'x',0],snare:[0,0,0,0,'o',0,0,0,0,0,0,0,'o',0,0,0],kick:['o',0,0,0,0,0,'o',0,0,0,'o',0,0,0,0,'o']}}},
  'World':{'Bossa Nova':{ts:'4-4',div:16,bpm:130,p:{hihat:['x',0,'x',0,'x',0,'x',0,'x',0,'x',0,'x',0,'x',0],snare:[0,0,0,'x',0,0,'x',0,0,0,'x',0,0,'x',0,0],kick:['o',0,0,0,0,0,'o',0,0,0,'o',0,0,0,0,0]}},'Songo':{ts:'4-4',div:16,bpm:100,p:{hihat:['x',0,'x','x',0,'x',0,'x','x',0,'x','x',0,'x',0,'x'],snare:[0,0,0,0,'O',0,'g',0,0,0,'g',0,'O',0,0,'g'],kick:['o',0,0,0,0,0,0,0,'o',0,0,'o',0,0,0,0]}}}
};

function buildLibrary(){
  const body=document.getElementById('sec-library');body.innerHTML='';
  Object.entries(LIB).forEach(([grp,items])=>{
    const gl=document.createElement('div');gl.className='lib-grp-lbl';gl.textContent=grp;body.appendChild(gl);
    Object.entries(items).forEach(([name,data])=>{
      const b=document.createElement('button');b.className='lib-item';b.textContent=name;
      b.addEventListener('click',()=>loadLib(data));body.appendChild(b);
    });
  });
}

function loadLib(data){
  pushUndo();
  if(data.ts){const[n,d]=data.ts.split('-').map(Number);S.tsNum=n;S.tsDen=d;}
  if(data.div){S.div=data.div;}
  if(data.bpm) setBpm(data.bpm);
  S.measures=1;
  resizePattern();
  const ns=numSteps();
  INSTS.forEach(inst=>{
    if(data.p&&data.p[inst.id]) S.pattern[inst.id]=data.p[inst.id].slice(0,ns).concat(A(Math.max(0,ns-data.p[inst.id].length)));
    else S.pattern[inst.id]=A(ns);
  });
  ROWS.forEach(r=>{if(rowHasNotes(r)) S.show[r.id]=true}); // bring back a hidden row the example plays
  syncAll();
}
