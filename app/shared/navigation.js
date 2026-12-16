export function setupNavigation(defaultView,aliases={}){
 const screens=[...document.querySelectorAll("[data-screen]")],links=[...document.querySelectorAll("[data-nav]")];
 function apply(){const requested=location.hash.slice(1);const target=Object.hasOwn(aliases,requested)?aliases[requested]:requested;const view=screens.some(x=>x.dataset.screen===target)?target:defaultView;for(const x of screens)x.hidden=x.dataset.screen!==view;for(const x of links){if(x.dataset.nav===(Object.hasOwn(aliases,requested)?requested:view))x.setAttribute("aria-current","page");else x.removeAttribute("aria-current");}window.scrollTo(0,0);}
 window.addEventListener("hashchange",apply);apply();
 return {go(view){if(location.hash==="#"+view)apply();else location.hash=view;},refresh:apply};
}
export function setupTheme(){const toggle=document.getElementById("theme-toggle");let dark=false;try{dark=localStorage.getItem("mp2-theme")==="dark";}catch{}function apply(){document.body.classList.toggle("dark",dark);if(toggle){toggle.textContent=dark?"Modo claro":"Modo oscuro";toggle.setAttribute("aria-pressed",String(dark));}}apply();if(toggle)toggle.onclick=()=>{dark=!dark;try{localStorage.setItem("mp2-theme",dark?"dark":"light");}catch{}apply();};}
