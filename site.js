
const $=id=>document.getElementById(id);
// Recruiter mode toggle: remembers the choice (or ?recruiter=1 / ?recruiter=0 in the URL). On = plain, still page with the recruiter panel on home.
if($('fxbtn')){
  $('fxbtn').textContent='RECRUITER MODE '+(window.KAS_CALM?'ON':'OFF');
  $('fxbtn').onclick=()=>{try{localStorage.setItem('kas_fx',window.KAS_CALM?'on':'off')}catch(e){}location.href=location.pathname+location.hash};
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
