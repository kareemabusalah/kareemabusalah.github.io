
const $=id=>document.getElementById(id);
// Recruiter mode: off by default; the hero button (or ?recruiter=1) turns it on for this visit, the panel's button turns it off.
document.querySelectorAll('[data-rec]').forEach(b=>b.onclick=()=>{
  try{sessionStorage.setItem('kas_rec',b.dataset.rec)}catch(e){location.search='?recruiter='+b.dataset.rec;return}
  location.href=location.pathname;
});
// Work tabs: ALL / HARDWARE / EO & DATA. work.html?track=hw or ?track=eo opens on that tab.
const tracks=[...document.querySelectorAll('.tracks button')];
if(tracks.length){
  const show=t=>{
    if(!tracks.some(b=>b.dataset.track===t))t='all';
    tracks.forEach(b=>b.setAttribute('aria-pressed',b.dataset.track===t));
    document.querySelectorAll('.card[data-track]').forEach(c=>c.hidden=t!=='all'&&c.dataset.track!==t);
  };
  tracks.forEach(b=>b.onclick=()=>{show(b.dataset.track);history.replaceState(null,'',b.dataset.track==='all'?location.pathname:'?track='+b.dataset.track)});
  show(new URLSearchParams(location.search).get('track')||'all');
}
// Rotating Text: cycle the words in [data-rotate]
document.querySelectorAll('[data-rotate]').forEach(el=>{
  if(window.KAS_CALM)return;
  const words=el.dataset.rotate.split('|');let i=0;
  setInterval(()=>{i=(i+1)%words.length;el.classList.remove('flip');void el.offsetWidth;el.textContent=words[i];el.classList.add('flip')},2200);
});
// band videos load YouTube only when clicked
document.querySelectorAll('[data-yt]').forEach(b=>b.onclick=()=>{
  b.outerHTML='<iframe src="https://www.youtube-nocookie.com/embed/'+b.dataset.yt+'?autoplay=1" allow="autoplay; encrypted-media; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>';
});
// Sub-tabs (interests): show one panel at a time, follow the URL hash so tabs are linkable
const subtabs=[...document.querySelectorAll('.subtabs a')];
if(subtabs.length){
  const show=()=>{const id=(location.hash||subtabs[0].hash).slice(1);
    if(!subtabs.some(a=>a.hash==='#'+id))return;
    subtabs.forEach(a=>{const on=a.hash==='#'+id;document.getElementById(a.hash.slice(1)).hidden=!on;if(on)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});};
  addEventListener('hashchange',show);show();
}
