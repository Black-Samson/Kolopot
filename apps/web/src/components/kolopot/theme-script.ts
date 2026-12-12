// Runs in <head> before the page paints: picks light or dark from the saved choice (or the
// system setting) so the page never flashes the wrong theme. Mirrors applyTheme() in
// lib/client/theme.ts; keep the two in step.
export const THEME_SCRIPT = `(function(){try{var p=localStorage.getItem("kolopot:theme");var d=p==="dark"||(p!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);var r=document.documentElement;r.dataset.theme=d?"dark":"light";r.style.colorScheme=d?"dark":"light";var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",d?"#120f0c":"#faf6f1");}catch(e){document.documentElement.dataset.theme="light";}})();`;
