// Ritmo — Export: copy link, print, download SVG, copy as PNG.

function copyLink(){
  const enc=k=>S.pattern[k].map(v=>v||'-').join('');
  const url=`${location.origin}${location.pathname}?ts=${S.tsNum}-${S.tsDen}&div=${S.div}&bpm=${S.bpm}&m=${S.measures}&H=${enc('hihat')}&S=${enc('snare')}&K=${enc('kick')}`;
  navigator.clipboard.writeText(url).then(()=>{
    const b=document.getElementById('shareBtn');b.textContent='Copied!';setTimeout(()=>b.textContent='Copy Link',1500);
  }).catch(()=>{});
}

// The engine emits one <svg> per staff line — combine them all (stacked by y)
// so copy/download include every measure, not just the first system. Nesting
// the originals keeps <use href="#pclef"> etc. resolvable via the first
// system's <defs> within the combined document.
// The title and author are fields on the paper on screen; what leaves the app gets the engine's own
// title and author, so this draws the notation once with them (NOTE_META) and puts the screen back.
function combinedNotationSVG(){
  const meta=!permActive()&&(document.getElementById('titleIn').value.trim()||document.getElementById('authorIn').value.trim());
  if(!meta) return combinedNotationSVG1();
  NOTE_META=true;try{renderNotation();return combinedNotationSVG1()}finally{NOTE_META=false;renderNotation()}
}
function combinedNotationSVG1(){
  const svgs=[...document.querySelectorAll('#notArea svg')];if(!svgs.length)return null;
  const dims=svgs.map(s=>{const vb=s.getAttribute('viewBox').split(' ').map(Number);return{w:vb[2],h:vb[3]}});
  // +2: abc2svg draws a staff line's closing barline ON its right edge (x = width), so a tight box cuts it off
  const W=Math.max(...dims.map(d=>d.w))+2,H=dims.reduce((a,d)=>a+d.h,0);
  let y=0,inner='';
  svgs.forEach((s,i)=>{
    const c=s.cloneNode(true);
    c.setAttribute('x',0);c.setAttribute('y',y);
    c.setAttribute('width',dims[i].w);c.setAttribute('height',dims[i].h);c.setAttribute('overflow','visible');
    inner+=new XMLSerializer().serializeToString(c);y+=dims[i].h;
  });
  return {data:'<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'">'+inner+'</svg>',W,H};
}

function downloadSVG(){
  const combo=combinedNotationSVG();if(!combo)return;
  const blob=new Blob([combo.data],{type:'image/svg+xml'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);
  a.download=(document.getElementById('titleIn').value||'groove')+'.svg';
  a.click();URL.revokeObjectURL(a.href);
}

// A made file to the person: phones get the share sheet (Messages, Files, Instagram…), elsewhere a download
async function saveFile(file){
  if(window.ritmoSaveFile) return window.ritmoSaveFile(file); // a host that saves files itself (the preview copy)
  if(matchMedia('(pointer:coarse)').matches&&navigator.canShare&&navigator.canShare({files:[file]})){
    try{await navigator.share({files:[file],title:file.name});return}catch(e){if(e.name==='AbortError') return} // refused (too long after the tap): download
  }
  const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=file.name;
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
}

// MIDI export lives in app/midi.js (the Export MIDI dialog)

function copyPNG(){svgToClipboard(combinedNotationSVG())}
function svgToClipboard(combo){
  if(!combo)return;
  const scale=Math.min(3,14000/combo.H); // a long song: canvases have a height limit
  const w=combo.W*scale,h=combo.H*scale;
  const data=combo.data;
  const img=new Image();
  img.onload=function(){
    const c=document.createElement('canvas');
    c.width=w;c.height=h;
    const ctx2=c.getContext('2d');
    ctx2.fillStyle='#fff';ctx2.fillRect(0,0,w,h);
    ctx2.drawImage(img,0,0,w,h);
    c.toBlob(function(blob){
      if(!blob)return;
      navigator.clipboard.write([new ClipboardItem({'image/png':blob})]).then(()=>{
        copiedToast();
      }).catch(()=>{});
    },'image/png');
  };
  img.src='data:image/svg+xml;base64,'+btoa(unescape(encodeURIComponent(data)));
}

// Copy image lives in the Share menu, which closes on click
function copiedToast(){toast('Image copied. Paste it anywhere.')}
// A short note at the bottom of the screen
function toast(text){
  let t=document.getElementById('toast');
  if(!t){t=document.createElement('div');t.id='toast';t.className='toast';t.setAttribute('role','status');document.body.appendChild(t)}
  t.textContent=text;
  t.classList.add('show');clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove('show'),1800);
}
