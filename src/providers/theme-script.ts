/**
 * Runs in <head> before first paint so the page never flashes the wrong theme.
 * Defaults to light mode unless the user explicitly saved "dark" or "system".
 */
export const THEME_BOOTSTRAP_SCRIPT = `(function(){try{var m=localStorage.getItem("fb_theme_mode");var t;if(m==="light"||m==="dark"){t=m;}else if(m==="system"){var s=window.Telegram&&window.Telegram.WebApp&&window.Telegram.WebApp.colorScheme;t=s==="light"||s==="dark"?s:(window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");}else{t="light";}var r=document.documentElement;r.classList.add(t);r.classList.remove(t==="dark"?"light":"dark");r.style.colorScheme=t;}catch(e){}})();`;
