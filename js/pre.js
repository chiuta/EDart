(function(){var d=document,h=d.documentElement,L='ro';try{var vq=(d.currentScript&&/\?v=[^"&#]+/.exec(d.currentScript.src)||[''])[0];
if(d.querySelector('base'))L=(h.getAttribute('lang')||'ro').split('-')[0];else{var q=/[?&]lang=([a-z]{2,3})(?:&|#|$)/.exec(location.search),v=null;try{v=JSON.parse(localStorage.getItem('edart.lang'))}catch(e){}L=(q&&q[1])||v||'ro'}
if(!/^[a-z]{2,3}$/.test(L))L='ro';
if(L!=='ro'){h.setAttribute('lang',{zh:'zh-Hans',sr:'sr-Cyrl'}[L]||L);if(L==='yi')h.setAttribute('dir','rtl');if(d.currentScript&&d.currentScript.src){var k=d.createElement('link');k.rel='preload';k.as='script';k.href='i18n/'+L+'.js'+vq;d.head.appendChild(k)}}}catch(e){}
var hh=location.hash,home=!hh||hh==='#'||hh==='#/';
try{var m=null,th=null;try{m=JSON.parse(localStorage.getItem('edart.motion'))}catch(e){}try{th=JSON.parse(localStorage.getItem('edart.theme'))}catch(e){}
if(m===null||m===undefined)m=!matchMedia('(prefers-reduced-motion:reduce)').matches;
h.setAttribute('data-motion',m?'on':'off');/* aceeași valoare ca în aplicație: animațiile titlului pornesc de la prima afișare, fără licărire la hidratare */
h.setAttribute(h.getAttribute('lang')!=='ro'||!home||(th&&th!=='atelier')?'data-nopre':'data-hyd','')}catch(e){}
if(!home)return;var l=document.createElement('link');l.rel='preload';l.as='image';l.href='media/portret.webp';l.setAttribute('fetchpriority','high');document.head.appendChild(l)})();
