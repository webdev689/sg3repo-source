// A title's seal: a shield with a sign of its own, gold on the title's cloth once it is earned and gunmetal before.
import type { Title } from '../../../shared/crew/titles.ts';

const SHIELD = 'M3 0H33L36 3V24C36 32 28 38.5 18 44C8 38.5 0 32 0 24V3Z';
const RIM = 'M4 2.2H32L33.8 4V24C33.8 30.6 27 36.4 18 41.5C9 36.4 2.2 30.6 2.2 24V4Z';

/** Each title's sign, by its number: filled shapes, then lines. */
const signs: Readonly<Record<number, readonly [filled: string, lines: string]>> = {
  // A mast on the air.
  9: [
    'M18 16.4 23.4 31.5H12.6ZM18 10.4a2.3 2.3 0 1 1-.01 0Z',
    'M12.9 17.4a6.6 6.6 0 0 1 0-9.4M23.1 17.4a6.6 6.6 0 0 0 0-9.4M9.2 20.6a11.4 11.4 0 0 1 0-15.8M26.8 20.6a11.4 11.4 0 0 0 0-15.8',
  ],
  // A compass rose.
  12: ['M18 5.5 20.7 16.3 31 19 20.7 21.7 18 32.5 15.3 21.7 5 19 15.3 16.3Z', 'M18 10.4a8.6 8.6 0 1 1-.01 0'],
  // The sun low over dunes.
  15: [
    'M18 8.2a5.3 5.3 0 1 1-.01 0ZM5.5 25.2C10 19.8 14 20.4 18 23.6S26 26.8 30.5 21.4V26.5C26 31.6 22 31.2 18 28.4S10 25.6 5.5 30Z',
    'M9.5 34C13 31.2 15.5 31.6 18 33.6S23.4 35.8 26.6 33',
  ],
  // A commodore's star over two bars of rank.
  18: [
    'M18 5.6 20 11.2H26L21.2 14.8 23 20.6 18 17 13 20.6 14.8 14.8 10 11.2H16ZM7.5 21.5 18 27 28.5 21.5V25L18 30.5 7.5 25ZM10 28.4 18 32.6 26 28.4V31.6L18 35.8 10 31.6Z',
    '',
  ],
  // Whoever leaves last, in the lit doorway.
  21: ['M18 13.4a2.7 2.7 0 1 1-.01 0ZM13.9 32V24.2a4.1 4.1 0 0 1 8.2 0V32Z', 'M9.4 32V8H26.6V32M6.6 32H29.4'],
  // Raum, and a watch kept round it.
  24: [
    'M18 12a7.2 7.2 0 1 1-.01 0Z',
    'M7.4 24.6C5.4 22.6 9.6 18.6 16.6 15.6S29.4 12.2 30 14.4 26.4 21 19.4 24 9 26.2 7.4 24.6M18 5.5V8.4M18 30V33',
  ],
};

export function sealShield({ id, field }: Pick<Title, 'id' | 'field'>, earned: boolean): string {
  const [filled, lines] = signs[id] ?? ['', ''];
  const sign = `<path d="${filled}"/><path class="tiLines" d="${lines}"/>`;
  return `<span class="tiShield" style="--cloth:${field}"${earned ? ' data-earned' : ''} aria-hidden="true"><svg viewBox="0 0 36 44">
 <path class="tiEdge" d="${SHIELD}"/><path class="tiField" d="${RIM}"/><path class="tiShade" d="M18 2.2H32L33.8 4V24C33.8 30.6 27 36.4 18 41.5Z"/>
 <g class="tiDeep" transform="translate(.7 .8)">${sign}</g><g class="tiSign">${sign}</g></svg></span>`;
}

export const sealStyle = `
#pause .tiShield{--light:#a9b0b8;--metal:#646b74;--deep:#2c3036;--ground:#2f333a;position:relative;display:block;flex:none;width:2.7em;aspect-ratio:36/44;filter:drop-shadow(0 .12em .12em #0009)}
#pause .tiShield[data-earned]{--light:#fbe3a0;--metal:#d9a440;--deep:#5a390f;--ground:color-mix(in srgb,var(--cloth) 84%,#fff)}
#pause .tiShield svg{display:block;width:100%;height:100%;overflow:visible}
#pause .tiEdge{fill:var(--metal);stroke:var(--deep);stroke-width:.8}
#pause .tiField{fill:var(--ground);stroke:var(--light);stroke-width:.7}
#pause .tiShade{fill:#050a12;opacity:.3}
#pause .tiSign{fill:var(--light);stroke:var(--light)}
#pause .tiDeep{fill:var(--deep);stroke:var(--deep)}
#pause .tiShield g path{stroke-width:0}
#pause .tiShield g .tiLines{fill:none;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}
/* A glint crosses an earned one now and then, inside its own outline. Held still, it rests outside. */
#pause .tiShield[data-earned]:after{content:'';position:absolute;inset:0;clip-path:polygon(0 7%,8% 0,92% 0,100% 7%,100% 55%,94% 68%,78% 83%,50% 100%,22% 83%,6% 68%,0 55%);background:linear-gradient(105deg,transparent 40%,#fff8 48%,#fffc 50%,#fff8 52%,transparent 60%) 200% 0/250% 100% no-repeat;animation:tiGlint 4s linear infinite}
@keyframes tiGlint{0%,82%{background-position:200% 0}100%{background-position:-100% 0}}
`;
