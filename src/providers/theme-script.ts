/**
 * Runs in <head> before first paint so the page never flashes the wrong theme.
 * Mirrors ThemeProvider's resolution: saved mode → Telegram scheme → media query.
 */
export const THEME_BOOTSTRAP_SCRIPT = `(function(){try{var m=localStorage.getItem("fb_theme_mode");var t=m==="light"||m==="dark"?m:null;if(!t){var s=window.Telegram&&window.Telegram.WebApp&&window.Telegram.WebApp.colorScheme;t=s==="light"||s==="dark"?s:(window.matchMedia&&window.matchMedia("(prefers-color-scheme: light)").matches?"light":"dark");}var r=document.documentElement;r.classList.add(t);r.classList.remove(t==="dark"?"light":"dark");r.style.colorScheme=t;}catch(e){}})();`;
