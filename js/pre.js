(function(){var d=document,h=d.documentElement,L='ro';try{var vq=(d.currentScript&&/\?v=[^"&#]+/.exec(d.currentScript.src)||[''])[0];
if(d.querySelector('base'))L=h.getAttribute('lang')||'ro';else{var q=/[?&]lang=([a-z]{2,3})(?:&|#|$)/.exec(location.search),v=null;try{v=JSON.parse(localStorage.getItem('edart.lang'))}catch(e){}L=(q&&q[1])||v||'ro'}
if(!/^[a-z]{2,3}$/.test(L))L='ro';
if(L!=='ro'){h.setAttribute('lang',L);if(L==='yi')h.setAttribute('dir','rtl');if(d.currentScript&&d.currentScript.src){var k=d.createElement('link');k.rel='preload';k.as='script';k.href='i18n/'+L+'.js'+vq;d.head.appendChild(k)}}}catch(e){}
var hh=location.hash;if(hh&&hh!=='#'&&hh!=='#/')return;var l=document.createElement('link');l.rel='preload';l.as='image';l.href='media/portret.webp';l.setAttribute('fetchpriority','high');document.head.appendChild(l)})();
