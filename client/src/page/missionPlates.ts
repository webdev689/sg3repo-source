import { kit } from '../platform/kitSurface.ts';
import { sideInk } from '../platform/postMark.ts';

/** The pause menu's plates, type and buttons, for the screens before a mission and after it: what is inside `root`. */
export const plates = (root: string) => `
${root}{--red:#ff8a7c;--tick:polygon(38% 74%,86% 14%,100% 26%,40% 98%,0 56%,14% 42%);
 --warn:polygon(evenodd,50% 0,100% 92%,0 92%,50% 0,50% 32%,42% 34%,45% 62%,55% 62%,58% 34%,50% 32%,50% 68%,43% 70%,43% 80%,57% 80%,57% 70%,50% 68%)}
${root},${root} *{box-sizing:border-box}
${root} *{min-width:0;scrollbar-width:thin;scrollbar-color:#526c84 var(--hard)}
${root} :is(h1,h2,h3,h4,p,b,small,ul,ol,dl,dt,dd){margin:0;padding:0;font-weight:400;font-style:normal;list-style:none}
${root} button{position:relative;display:flex;align-items:center;justify-content:center;gap:.7em;margin:0;padding:.35em .9em;min-height:2.4em;font:inherit;
 letter-spacing:0;text-transform:none;text-shadow:none;color:var(--text);cursor:pointer;appearance:none;border:1px solid var(--line);border-radius:0;background:#182a3a;box-shadow:inset 0 1px #ffffff0a}
${root} button:disabled{opacity:.45;cursor:default}
${root} button[aria-pressed=true]:disabled{opacity:1}
${root} button:enabled:hover{border-color:var(--gold)}
${root} button:enabled:active{filter:brightness(1.3)}
${root} :is(button,canvas):focus-visible{outline:2px solid #fff1bd;outline-offset:2px}
${root} kbd{display:inline-grid;place-items:center;padding:.14em .42em;min-width:1.65em;color:#dce9f2;font:.9em/1.18 var(--small);border:1px solid #60798c;background:#182c3d;border-radius:.2em;box-shadow:0 2px #080f17}
${root} :is(h1,h2,h3,h4){text-transform:uppercase}
${root} h2{font:2.1em/1.05 var(--title);letter-spacing:${kit.headingTrack}em}
${root} h3{font:.92em/1.3 var(--small);letter-spacing:.09em;color:var(--gold)}
${root} p{color:var(--muted);font:1.04em/1.4 Space;letter-spacing:0;text-transform:none;text-shadow:none}
${root} small{color:var(--muted);font:.88em/1.3 var(--small)}
${root} .brLine{display:flex;align-items:center;gap:.8em;margin-top:.1em}
${root} .brLine i{flex:1;height:1px;background:var(--line)}
${root} header{flex:none;display:flex;align-items:center;gap:1.1em;height:3.9em;padding:0 var(--g);background:linear-gradient(90deg,#091421,#15253790 40%,#09141fe0)}
${root} header img{width:10.5em;max-height:72%;object-fit:contain}
${root} h1{border-left:1px solid var(--line);padding-left:.75em;font:1.7em/1 var(--title);letter-spacing:.03em;color:var(--gold);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${root} .brWhere{margin-right:auto;font:1em var(--small);text-transform:uppercase;letter-spacing:.04em;color:var(--ice);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${root} header button{flex:none;white-space:nowrap}
${root} footer button{min-width:11.5em;min-height:2.6em;border:0;font-size:1.1em;color:${kit.resumeText};background:${kit.resume};clip-path:polygon(0 0,100% 0,100% calc(100% - .45em),calc(100% - .45em) 100%,0 100%)}
${root} footer button kbd{color:#d0fff5;background:#18353a;border:0;box-shadow:none}
${root} footer button:focus-visible{outline-color:#17423e;outline-offset:-4px}
${root} dl{display:flex}
${root} dl div{display:flex;flex-direction:column;justify-content:center;gap:.15em;padding:.45em .95em;border-left:1px solid var(--line)}
${root} dt{color:var(--muted);font:.86em/1.2 Space;white-space:nowrap}
${root} dd{font:1.25em/1.1 var(--small);white-space:nowrap}
${root} .brNumber{flex:none;display:grid;place-items:center;width:1.65em;height:1.65em;margin:.35em;transform:rotate(45deg);border:1.5px solid #ffd082;background:#06121e}
${root} .brNumber b{transform:rotate(-45deg);color:#ffd082;font:600 1em/1 Space}
${root} .brFrame{position:relative;isolation:isolate;display:flex;flex-direction:column;padding:2px;background:linear-gradient(135deg,#b1c6d4,#475d70 15% 80%,#92aebe);clip-path:var(--cut)}
${root} .brFrame:before{content:'';position:absolute;inset:2px;clip-path:var(--cut);background:linear-gradient(125deg,#142334fc,#0a1420fd 52%,#101c29fc);z-index:-1}
${root} .brPost{flex:none;display:grid;place-items:center;width:1.9em;height:2.1em;background:${sideInk.none};clip-path:polygon(0 6%,100% 6%,100% 94%,0 94%)}
${root} .brPost b{color:#06121e;font:600 1em/1 Space}
${root} .brPost[data-holder=ours]{background:${sideInk.ours};clip-path:polygon(0 0,100% 0,100% 62%,50% 100%,0 62%)}
${root} .brPost[data-holder=theirs]{background:${sideInk.theirs};clip-path:polygon(50% 0,100% 38%,100% 100%,0 100%,0 38%)}
`;
