// The border around a gun with a rarity: stepped corners, brackets and rivets in its rarity's colour, on every view.

/** Armory v13's weapon rarity colours, Common to Isotope. */
export const gradeInk = ['#d9e1e3', '#7fe6a9', '#80c2ff', '#ffd080', '#d9a3ff'] as const;

/** The frame, laid over the nearest positioned plate. A gun with no recorded rarity has none. */
export const rarityFrame = (tier?: number) =>
  tier === undefined ? '' : `<i class="gunFrame" style="--grade:${gradeInk[tier]}" aria-hidden="true"></i>`;

const pixels = (w: number, h: number, path: string, turn = '') =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges"><path transform="${turn}" d="${path}"/></svg>`)}")`;
// Painted on a grid of whole pixels, from the top left corner.
const corner =
  'M4 0h10v1H4zM3 1h1v1H3zM2 2h1v1H2zM1 3h1v1H1zM0 4h1v10H0zM5 3h8v1H5zM5 4h5v1H5zM4 4h1v1H4zM3 5h1v8H3zM4 5h1v5H4zM6 6h2v2H6z';
const crown = 'M0 0h17v1H0zM2 1h13v1H2zM5 2h7v1H5zM8 3h1v2H8z';
const masks = [
  ...['', 'matrix(-1 0 0 1 14 0)', 'matrix(1 0 0 -1 0 14)', 'matrix(-1 0 0 -1 14 14)'].map((turn) => ({
    image: pixels(14, 14, corner, turn),
    size: 'calc(var(--u)*14) calc(var(--u)*14)',
  })),
  ...['', 'matrix(1 0 0 -1 0 5)'].map((turn) => ({
    image: pixels(17, 5, crown, turn),
    size: 'calc(var(--u)*17) calc(var(--u)*5)',
  })),
  ...['calc(100% - var(--u)*28) var(--u)', 'var(--u) calc(100% - var(--u)*28)'].flatMap((size) => [
    { image: 'linear-gradient(#000,#000)', size },
    { image: 'linear-gradient(#000,#000)', size },
  ]),
];
const places = ['0 0', '100% 0', '0 100%', '100% 100%', '50% 0', '50% 100%', '50% 0', '50% 100%', '0 50%', '100% 50%'];

export const rarityStyle = `
:is(#pause,#briefing) .gunFrame{--u:1px;position:absolute;inset:0;z-index:2;pointer-events:none;box-shadow:inset 0 0 calc(var(--u)*13) color-mix(in srgb,var(--grade) 34%,transparent)}
:is(#pause,#briefing) .gunFrame:after{content:'';position:absolute;inset:0;
 background:linear-gradient(155deg,color-mix(in srgb,var(--grade) 58%,#fff),var(--grade) 32% 64%,color-mix(in srgb,var(--grade) 62%,#0a1420));
 mask:${masks.map(({ image, size }, i) => `${image} ${places[i]}/${size} no-repeat`).join(',')}}
#pause :is(.sfWeapon,.mkBay)>.gunFrame{--u:2px}
@media (max-height:480px),(max-width:560px){#pause :is(.sfWeapon,.mkBay)>.gunFrame{--u:1px}}
`;
