import { kit } from '../platform/kitSurface.ts';
import { surfaceInk } from './starfarerSurface.ts';
import { sideInk } from '../platform/postMark.ts';

/** The pause menu's plates, type and buttons, for the screens before a mission and after it: what is inside `root`. */
export const plates = (root: string) => `
${root}{${surfaceInk} --red:#ff8a7c;--tick:polygon(38% 74%,86% 14%,100% 26%,40% 98%,0 56%,14% 42%);
 --warn:polygon(evenodd,50% 0,100% 92%,0 92%,50% 0,50% 32%,42% 34%,45% 62%,55% 62%,58% 34%,50% 32%,50% 68%,43% 70%,43% 80%,57% 80%,57% 70%,50% 68%)}
${root},${root} *{box-sizing:border-box}
${root} *{min-width:0;scrollbar-width:thin;scrollbar-color:#526c84 var(--hard)}
${root} :is(h1,h2,h3,h4,p,b,small,ul,ol,dl,dt,dd){margin:0;padding:0;font-weight:400;font-style:normal;list-style:none}
${root} button{position:relative;display:flex;align-items:center;justify-content:center;gap:.7em;margin:0;padding:.35em .9em;min-height:2.4em;font:inherit;
 letter-spacing:0;text-transform:none;text-shadow:none;color:var(--text);cursor:pointer;appearance:none;border:1px solid;border-color:var(--edge);border-radius:0;background:var(--plate);box-shadow:var(--raised)}
${root} button:disabled{opacity:.45;cursor:default}
${root} button[aria-pressed=true]:disabled{opacity:1}
${root} button:enabled:hover{border-color:var(--gold);filter:brightness(1.12)}
${root} button:enabled:active{filter:brightness(1.3);box-shadow:var(--socket)}
${root} :is(button,canvas):focus-visible,${root}[data-pad] :is(button,canvas):focus{outline:2px solid #fff1bd;outline-offset:2px}
${root} kbd{display:inline-grid;place-items:center;padding:.14em .42em;min-width:1.65em;color:#dce9f2;font:.9em/1.18 var(--small);border:1px solid #60798c;background:#182c3d;border-radius:.2em;box-shadow:0 2px #080f17}
${root} :is(h1,h2,h3,h4){text-transform:uppercase}
${root} h2{font:2.1em/1.05 var(--title);letter-spacing:${kit.headingTrack}em}
${root} h3{font:1.14em/1.05 var(--title);letter-spacing:.05em;color:var(--gold)}
${root} p{color:var(--muted);font:1.04em/1.4 var(--label);letter-spacing:0;text-transform:none;text-shadow:none}
${root} small{color:var(--muted);font:.88em/1.3 var(--label)}
${root} .brLine{display:flex;align-items:center;gap:.8em;margin-top:.1em}
${root} .brLine h3{display:flex;align-items:center;gap:.45em;text-shadow:0 2px 1px #020a13}
${root} .brLine h3:before{content:'';width:.16em;height:.75em;background:linear-gradient(${kit.slash[0]},${kit.slash[1]});transform:skewX(-11deg)}
${root} .brLine i{flex:1;height:1px;background:var(--rail);box-shadow:0 1px #020d18}
${root} :where(.brFrame)>header{flex:none;display:flex;align-items:center;gap:1.1em;height:3.9em;padding:0 var(--g);background:var(--grain),linear-gradient(115deg,${kit.header[0]},${kit.header[1]} 45%,${kit.header[2]});box-shadow:inset 0 1px #c6e6ff44}
${root} header img{width:10.5em;max-height:72%;object-fit:contain}
${root} h1{border-left:1px solid var(--line);padding-left:.75em;font:1.7em/1 var(--title);letter-spacing:.03em;color:var(--gold);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${root} .brWhere{margin-right:auto;font:1em var(--label);text-transform:uppercase;letter-spacing:.04em;color:var(--ice);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${root} header button{flex:none;white-space:nowrap}
${root} footer button{flex:none;text-shadow:0 1px #ffffff3a;white-space:nowrap;min-width:11.5em;min-height:2.6em;border:0;font-size:1.1em;color:${kit.resumeText};background:linear-gradient(110deg,#ffffff28,transparent 65%),${kit.resume};clip-path:polygon(0 0,100% 0,100% calc(100% - .45em),calc(100% - .45em) 100%,0 100%)}
${root} footer button kbd{color:#d0fff5;background:#18353a;border:0;box-shadow:none}
${root} footer button:focus-visible,${root}[data-pad] footer button:focus{outline-color:#17423e;outline-offset:-4px}
${root} dl{display:flex}
${root} dl div{display:flex;flex-direction:column;justify-content:center;gap:.15em;padding:.45em .95em;border-left:1px solid var(--line)}
${root} dt{color:var(--muted);font:.86em/1.2 var(--label);white-space:nowrap}
${root} dd{font:1.25em/1.1 var(--reading);white-space:nowrap}
${root} .brNumber{flex:none;display:grid;place-items:center;width:1.65em;height:1.65em;margin:.35em;transform:rotate(45deg);border:1.5px solid #ffd082;background:#06121e}
${root} .brNumber b{transform:rotate(-45deg);color:#ffd082;font:1em/1 var(--reading)}
${root} .brFrame{position:relative;isolation:isolate;display:flex;flex-direction:column;padding:2px;background:linear-gradient(135deg,#b1c6d4,#475d70 15% 80%,#92aebe);clip-path:var(--cut)}
${root} .brFrame:before{content:'';position:absolute;inset:2px;clip-path:var(--cut);background:radial-gradient(ellipse at 12% 0,#213344,transparent 60%),linear-gradient(135deg,#0c1825,#07101b 70%,#122335);z-index:-1}
${root} .brPost{flex:none;display:grid;place-items:center;width:1.9em;height:2.1em;background:${sideInk.none};clip-path:polygon(0 6%,100% 6%,100% 94%,0 94%)}
${root} .brPost b{color:#06121e;font:600 1em/1 var(--label)}
${root} .brPost[data-holder=ours]{background:${sideInk.ours};clip-path:polygon(0 0,100% 0,100% 62%,50% 100%,0 62%)}
${root} .brPost[data-holder=theirs]{background:${sideInk.theirs};clip-path:polygon(50% 0,100% 38%,100% 100%,0 100%,0 38%)}
`;
