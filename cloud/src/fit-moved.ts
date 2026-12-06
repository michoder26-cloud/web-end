// Parts the owner drags in the editor keep how far they were moved, in pixels ("translate: -323px -32px"). That is
// right on the screen they were moved on, but on a narrower one the same pixels can push a heading or a button off
// the edge, or out of sight. This small script runs on the visitor's page: each moved part keeps its move as far as
// it can, and is pulled back just enough to stay wholly on screen, a little in from the edge. It looks again when the window changes size.
// Parts inside something the site itself put off screen (a slide waiting its turn) are left alone.
export const fitMoved = `(function(){var d=document,L=[].slice.call(d.querySelectorAll('[style*="translate"]')).filter(function(n){var t=n.style.translate;return t&&t!=='none'&&/px/.test(t)}).map(function(n){return[n,n.style.translate]});if(!L.length)return;function away(n,w){for(var u=n.parentElement;u&&u!==d.body;u=u.parentElement){var b=u.getBoundingClientRect();if(b.width&&(b.right<=0||b.left>=w))return true}return false}function fit(){var w=d.documentElement.clientWidth;L.forEach(function(p){p[0].style.translate=p[1]});L.forEach(function(p){var n=p[0],b=n.getBoundingClientRect();if(!b.width||away(n,w))return;var t=p[1].split(/\\s+/),x=parseFloat(t[0])||0,y=t[1]||'0px',s=0;var m=Math.max(0,Math.min(16,(w-b.width)/2));if(b.width>=w)s=-b.left;else if(b.left<0)s=m-b.left;else if(b.right>w)s=w-m-b.right;if(s)n.style.translate=Math.round(x+s)+'px '+y})}fit();var r;addEventListener('resize',function(){clearTimeout(r);r=setTimeout(fit,120)});addEventListener('load',fit)})()`

/** For the page's Content-Security-Policy: this one script may run, and no other. */
// The script's sha256, worked out once; tests/fit-moved.test.mjs fails if the script changes without it.
export const fitMovedHash = "'sha256-sY1Yp/rfRwtxY165QeZneMjzQKEKxyJPlexYtbe9vJ4='"
