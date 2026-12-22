// The chips switch the headline and what the app is doing. Each feature is a silent
// loop recorded from the real Ritmo, in media/<feature>-<d|p>-<light|dark>:
//   .jpg   a still, always underneath, so the app is never blank
//   .mp4   the loop on wide screens
//   .webp  the loop on phones: iOS can refuse to start a video, an image always plays
(()=>{
  const SAY={
    write:'Ritmo: notes are added on the grid and appear as sheet music',
    hear:'Ritmo: the groove loops while the playing note lights up',
    practice:'Ritmo: practice mode counts in and moves through the sheet music',
    export:'Ritmo: the Share menu, then the Export MIDI window'
  };
  const $=id=>document.getElementById(id),app=$('app'),chips=$('chips');
  const dark=matchMedia('(prefers-color-scheme: dark)'),phone=matchMedia('(max-width: 760px), (max-width: 900px) and (orientation: portrait)'),still=matchMedia('(prefers-reduced-motion: reduce)');
  let set={},cur='';
  const picked=()=>chips.querySelector('input:checked').value;
  const add=(parent,tag,props)=>parent.appendChild(Object.assign(document.createElement(tag),props));

  function clip(name){
    if(set[name]) return set[name];
    const src=`media/${name}-${phone.matches?'p':'d'}-${dark.matches?'dark':'light'}`;
    const el=add(app,'div',{className:'clip'}),c=set[name]={el,src};
    c.still=add(el,'img',{alt:'',src:src+'.jpg'});
    if(still.matches) return c;
    if(phone.matches){
      // kept in memory, so picking the chip again starts the loop from the top
      c.file=fetch(src+'.webp').then(r=>r.ok?r.blob():Promise.reject()).catch(()=>null);
    }else{
      c.video=add(el,'video',{muted:true,playsInline:true,loop:true,preload:'auto',src:src+'.mp4'});
      c.video.style.opacity=0;
      c.video.addEventListener('playing',()=>{c.video.style.opacity=1});
    }
    return c;
  }
  function play(name,c){
    if(c.video){c.video.currentTime=0;c.video.play().catch(()=>{})}
    else if(c.file) c.file.then(b=>{
      if(cur!==name||set[name]!==c) return;
      rest(c);
      const img=c.loop=new Image();c.url=b&&URL.createObjectURL(b);
      img.alt='';
      img.onerror=()=>{img.onerror=null;img.src=c.src+'.webp'}; // some hosts block in-memory images
      img.src=c.url||c.src+'.webp';
      img.onload=()=>{if(c.loop===img) c.el.append(img)};
    });
  }
  function rest(c){
    if(c.video) c.video.pause();
    if(c.loop){c.loop.remove();c.loop=null;if(c.url) URL.revokeObjectURL(c.url)}
  }
  function show(name){
    cur=name;
    const c=clip(name);
    app.setAttribute('aria-label',SAY[name]);
    Object.values(set).forEach(o=>o.el.classList.toggle('on',o===c));
    document.querySelectorAll('.line').forEach(l=>l.classList.toggle('on',l.dataset.f===name));
    play(name,c);
    setTimeout(()=>Object.keys(set).forEach(n=>{if(n!==cur) rest(set[n])}),320);
  }
  function start(){
    Object.values(set).forEach(c=>c.el.remove());
    set={};show(picked());
    setTimeout(()=>Object.keys(SAY).forEach(clip),600); // the rest, once the first is on its way
  }
  chips.addEventListener('change',()=>show(picked()));
  [dark,phone,still].forEach(m=>m.addEventListener('change',start));
  start();
})();
