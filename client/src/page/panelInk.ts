import { fontFamily } from '../platform/fonts.ts';
import { kit } from '../platform/kitSurface.ts';

/** Headings, interface copy and numerical readings. Also used by standalone panels outside the game stage. */
export const typeInk = `--title:${fontFamily.Barlow};--label:${fontFamily.Space};--reading:${fontFamily.DM};`;
export const panelInk = ` --gold:${kit.gold};--ice:${kit.ice};--text:${kit.text};--muted:${kit.muted};--line:${kit.line};--hard:${kit.hard};
 --p:1.08em;--g:1.2em;--gap:.8em;${typeInk}--small:var(--reading);
 --corner:.92em;--cut:polygon(var(--corner) 0,calc(100% - var(--corner)) 0,100% var(--corner),100% calc(100% - var(--corner)),calc(100% - var(--corner)) 100%,var(--corner) 100%,0 calc(100% - var(--corner)),0 var(--corner));
`;
