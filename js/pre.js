(function(){var d=document,h=d.documentElement,L='ro';
/* Anti-clickjacking, cel mai bun efort (GitHub Pages nu poate trimite X-Frame-Options / frame-ancestors; vezi docs/security.md).
   Doar când pagina este servită de la domeniul ei canonic (producție) și este încadrată de ALT site: se ascunde (visibility, nu display:none, ca documentul
   să mai primească primul gest) și încearcă să iasă din cadru — acum și la primul gest al utilizatorului (navigarea ferestrei de sus din cadre
   străine cere gest). Localhost, file: și previzualizările nu sunt afectate. */
try{var cn=d.querySelector('link[rel=canonical]'),nh=function(s){return String(s).toLowerCase().replace(/^www\.|\.$/g,'')};
if(top!==self&&cn&&nh(new URL(cn.href).hostname)===nh(location.hostname)){var sm=0;try{sm=top.location.origin===location.origin}catch(e){}
if(!sm){h.style.setProperty('visibility','hidden','important');var bust=function(){try{top.location.replace(location.href)}catch(e){}};bust();
['pointerdown','keydown','touchstart'].forEach(function(t){addEventListener(t,bust,{once:true,capture:true})});
try{console.warn('artED: pagina nu poate fi afișată în cadrul altui site (protecție anti-clickjacking). Deschide-o direct: '+location.href)}catch(e){}return}}}catch(e){}
try{var vq=(d.currentScript&&/\?v=[^"&#]+/.exec(d.currentScript.src)||[''])[0];
if(d.querySelector('base'))L=(h.getAttribute('lang')||'ro').split('-')[0];else{var q=/[?&]lang=([a-z]{2,3})(?:&|#|$)/.exec(location.search),v=null;try{v=JSON.parse(localStorage.getItem('edart.lang'))}catch(e){}L=(q&&q[1])||v||'ro'}
if(h.hasAttribute('data-nf')){/* 404.html: limba din prefixul adresei (/ja/…) sau, în lipsa lui, din alegerea salvată */var pm=/^\/([a-z]{2,3})(?:\/|$)/.exec(location.pathname),sv=null;try{sv=JSON.parse(localStorage.getItem('edart.lang'))}catch(e){}
var NFL='|en|fr|it|es|pt|de|hu|uk|ru|bg|sr|mk|pl|cs|sk|hr|sq|el|hy|tr|crh|rmy|rue|yi|eo|la|ja|ko|zh|';L=pm&&NFL.indexOf('|'+pm[1]+'|')>-1?pm[1]:(sv&&NFL.indexOf('|'+sv+'|')>-1?sv:'ro')}
if(!/^[a-z]{2,3}$/.test(L))L='ro';
if(L!=='ro'){h.setAttribute('lang',{zh:'zh-Hans',sr:'sr-Cyrl'}[L]||L);if(L==='yi')h.setAttribute('dir','rtl');if(d.currentScript&&d.currentScript.src){var k=d.createElement('link');k.rel='preload';k.as='script';k.href='i18n/'+L+'.js'+vq;d.head.appendChild(k)}}}catch(e){}
/* portretul din hero se preîncarcă doar pe pagina de start (SPA fără rută sau pagina de start statică a unei limbi), nu pe celelalte pagini statice */
var hh=location.hash,hm=!hh||hh==='#'||hh==='#/',home=hm&&!(d.querySelector('base')&&!/^\/[a-z]{2,3}\/?(index\.html)?$/.test(location.pathname));
try{var m=null,th=null;try{m=JSON.parse(localStorage.getItem('edart.motion'))}catch(e){}try{th=JSON.parse(localStorage.getItem('edart.theme'))}catch(e){}
if(m===null||m===undefined)m=!matchMedia('(prefers-reduced-motion:reduce)').matches;
h.setAttribute('data-motion',m?'on':'off');/* aceeași valoare ca în aplicație: animațiile titlului pornesc de la prima afișare, fără licărire la hidratare */
h.setAttribute(h.getAttribute('lang')!=='ro'||!hm||(th&&th!=='atelier')?'data-nopre':'data-hyd','')}catch(e){}
if(home){var l=d.createElement('link');l.rel='preload';l.as='image';l.href='media/portret.webp';l.setAttribute('fetchpriority','high');d.head.appendChild(l)}
})();
