// The chips switch what the app is doing. Each one is a recording of the real Ritmo
// (media/<feature>-<d|p>-<light|dark>.mp4: d = wide, p = phone), looping without sound.
(()=>{
  const SAY={
    write:'Ritmo: notes are added on the grid and appear as sheet music',
    hear:'Ritmo: the groove loops while the playing note lights up',
    practice:'Ritmo: practice mode counts in and moves through the sheet music',
    export:'Ritmo: the Share menu, then the Export MIDI window'
  };
  const app=document.getElementById('app'),chips=document.getElementById('chips');
  const dark=matchMedia('(prefers-color-scheme: dark)'),phone=matchMedia('(max-width: 760px)'),still=matchMedia('(prefers-reduced-motion: reduce)');
  let set={},cur=null;
  const feature=()=>chips.querySelector('input:checked').value;

  function clip(name){
    if(set[name]) return set[name];
    const v=document.createElement('video');
    v.muted=v.playsInline=v.loop=true;v.preload='auto';v.setAttribute('aria-hidden','true');
    v.src=`media/${name}-${phone.matches?'p':'d'}-${dark.matches?'dark':'light'}.mp4`;
    app.append(v);
    return set[name]=v;
  }
  function show(name){
    const v=clip(name);cur=v;
    app.setAttribute('aria-label',SAY[name]);
    // wait for the first frame, so the change is always one clean fade
    const go=()=>{
      if(cur!==v) return;
      if(still.matches){v.pause();v.currentTime=Math.max(0,v.duration-.6)}
      else{v.currentTime=0;v.play().catch(()=>{})}
      Object.values(set).forEach(o=>{
        o.classList.toggle('on',o===v);
        if(o!==v) setTimeout(()=>{if(cur!==o) o.pause()},300);
      });
    };
    v.readyState>=2?go():v.addEventListener('loadeddata',go,{once:true});
  }
  function start(){
    const old=set;set={};show(feature());
    Object.values(old).forEach(v=>v.remove());
    // the other three, once the first one is up
    cur.addEventListener('canplaythrough',()=>Object.keys(SAY).forEach(clip),{once:true});
  }
  chips.addEventListener('change',()=>show(feature()));
  [dark,phone,still].forEach(m=>m.addEventListener('change',start));
  start();
})();
