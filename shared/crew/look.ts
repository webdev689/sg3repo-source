// The crew's appearance, as ChatGPT's crew module keeps it: the choices a recruit's look is saved as, the officer's
// own record, and the hair, uniform and comms-gear palettes. The skin ramps are data, loaded with the atlas.

/** A palette of seven colours, darkest first, as the skin, uniform and comms-gear ramps run. */
export type Ramp = readonly [string, string, string, string, string, string, string];

/** A hair palette of five colours, darkest first. */
export type Hair = readonly [string, string, string, string, string];

/** The saved fields of a look, each an index into its list in `options`. */
export type Field = 'face' | 'skin' | 'hair' | 'beard' | 'color' | 'headset' | 'outfit';

/** A look, every field valid; `officer` marks the script-owned officer. */
export type Look = Record<Field, number> & { officer: boolean };

/** A look as a caller hands one in: any field may be missing or wrong, and each falls back to its default alone. */
export type Config = Readonly<Partial<Record<Field | 'officer', unknown>>> | null | undefined;

// Profiles store these positions, so keep old slots in place. Rust's LOOK_OPTIONS counts the same slots.
export const courtCut = { breach: 5, guard: 6, reach: 7, scout: 8 } as const;
const envoyNote = 'Cream wool coat with teal trim and a teal sash.';
const outfits = [
  ['Fleet officer', 'Dark blue dress coat with gold shoulder boards and brass buttons.'],
  ['Flight jacket', 'Brown suede jacket with a pale fleece collar.'],
  ['Envoy', envoyNote],
  ['Envoy', envoyNote], // Index 3 predates the Commander rig and remains an alias for old saves.
  ['Militia fatigues', 'Patched green canvas with a leather chest strap.'],
  ['Breach crew', 'Orange rescue suit with a black harness and reflective bands.'],
  ['Honor guard', 'Claret dress coat with a braided gold cord and ivory sash.'],
  ['Deep Reach', 'Ink blue longcoat with a pale mantle and signal embroidery.'],
  ['Dust scout', 'Sand canvas jacket with a teal scarf and a field satchel.'],
] as const;
export const outfitDescription = (id: number) => outfits[id]?.[1] ?? '';

/** The choices of each field, by name, in the order a look's indices count them. */
export const options: Readonly<Record<Field, readonly string[]>> = {
  skin: ['Tone 01', 'Tone 02', 'Tone 03', 'Tone 04', 'Tone 05', 'Tone 06'],
  headset: ['No hat', 'Service cap', 'Watch cap', 'Beret'],
  hair: ['Bald', 'Crop', 'Side part', 'Curls', 'Swept back', 'Tied back'],
  beard: ['Clean', 'Stubble', 'Mustache', 'Goatee', 'Boxed', 'Full'],
  color: ['Black', 'Brown', 'Auburn', 'Sand', 'Silver', 'White'],
  outfit: outfits.map(([name]) => name),
  face: ['Angular', 'Fine', 'Broad', 'Round'],
};

/** Past the outfits a commander can wear, each faction's own attire, in the order of its Starfarers' portraits
 *  (`portrait.ts`): what its soldiers go on a mission in. Nobody buys or picks one. */
export const attireFrom = options.outfit.length;
const ATTIRES = 4;

/** The historical fourth slot was another copy of Envoy. No counter or equipped look needs a second one. */
export const canonicalOutfit = (id: number) => (id === 3 ? 2 : id);
export function outfitBits(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 0xffffffff) return 0;
  const bits = value & ((1 << attireFrom) - 1);
  return bits & (1 << 3) ? (bits & ~(1 << 3)) | (1 << canonicalOutfit(3)) : bits;
}

/** Check receipt indices before shifting. JavaScript wraps shifts modulo 32. */
export const outfitReceipt = (id: number) =>
  Number.isInteger(id) && id >= 0 && id < attireFrom && id !== defaults.outfit;

/** The checkpoints past the ring where the room issues an officer's uniform (steps.rs). */
export const officer: readonly string[] = ['boarding', 'create', 'history', 'foundries', 'orbit'];
export const uniformOf = (save: unknown, intro: unknown) =>
  intro && typeof save === 'string' && officer.includes(save) ? commander.outfit : defaults.outfit;

/** Add receipts to the campaign's wardrobe before the room reads it, online or alone.
 *  Each piece uses one bit, as read by Profile::has_outfit in crates/mission/src/profile.rs. */
export function withOutfits(save: string, bought: readonly number[]): string {
  let receipts = 0;
  if (Array.isArray(bought))
    for (const id of bought) if (typeof id === 'number' && outfitReceipt(id)) receipts |= 1 << canonicalOutfit(id);
  if (!receipts) return save;
  const file = JSON.parse(save) as { wardrobe?: { headset: number; outfit: number } };
  const outfit = outfitBits(file.wardrobe?.outfit) | receipts;
  return JSON.stringify({ ...file, wardrobe: { headset: 0, ...file.wardrobe, outfit } });
}

/** A new recruit's look. */
export const defaults: Readonly<Record<Field, number>> = {
  face: 0,
  skin: 2,
  hair: 1,
  beard: 1,
  color: 1,
  headset: 0,
  outfit: 4,
};

/** The officer's look. */
export const commander: Readonly<Look> = {
  face: 2,
  skin: 3,
  hair: 4,
  beard: 5,
  color: 4,
  headset: 1,
  outfit: 0,
  officer: true,
};

/** The hair palettes, by `color`. */
// prettier-ignore
export const hairs: readonly Hair[]=[
 ['#080b0e','#13151a','#1a1d22','#2b2e35','#48484a'],
 ['#100d0c','#201611','#37271c','#55392b','#805e46'],
 ['#1b1010','#401b12','#702f1d','#a74f2a','#ca8150'],
 ['#2e211b','#59412a','#946737','#c69c61','#ead4a3'],
 ['#16181a','#303034','#535158','#827f82','#bdb7ab'],
 ['#22232a','#575256','#8e8886','#beb8ae','#eee1ca']
];

/** Comms colours matched to graphite, suede, wool and the wreck's patched canvas. */
const envoy: Ramp = ['#362f29', '#574b40', '#a28b73', '#bca78a', '#e8d4ad', '#96612c', '#e7c280'];
// prettier-ignore
export const suits: readonly Ramp[]=[
 ['#0e141a','#181e27','#28343e','#435663','#71828a','#ae8350','#edd5a5'],
 ['#180f0f','#291a17','#4b2e21','#744e37','#ac7753','#bca78a','#e8d4ad'],
 envoy, envoy,
 ['#101516','#252926','#45493b','#6d6b52','#918967','#64523d','#bbab86'],
 ['#110f0f','#522518','#a43f1d','#dc6430','#ff9c50','#252b32','#fff1c7'],
 ['#130d15','#411522','#812539','#b44148','#df6a58','#be8544','#fff1cc'],
 ['#070d15','#111d2e','#20354a','#35516b','#508e9f','#bfd0ce','#93eddf'],
 ['#201814','#664b34','#a47e51','#d0ac73','#f5da99','#166062','#71c1ae']
];

/** The comms gear's palette. */
export const machine: Ramp = ['#090d12', '#151a21', '#27303a', '#465261', '#7e8a90', '#deb27d', '#a2f4ee'];

/** The colour `t` of the way from `a` to `b`, both `'#rrggbb'`. */
// prettier-ignore
export const mix=(a:string,b:string,t:number)=>'#'+[1,3,5].map(i=>Math.round(parseInt(a.substr(i,2),16)*(1-t)+parseInt(b.substr(i,2),16)*t).toString(16).padStart(2,'0')).join('');

/** The look `v` names: each field valid on its own, else its default. */
// prettier-ignore
export function style(v:Config):Look{
 const o={...defaults,officer:v?.officer===true}
 for(const k of Object.keys(options) as Field[]){
  const a=k==='outfit'&&typeof v?.outfit==='number'?canonicalOutfit(v.outfit):v?.[k]
  const most=options[k].length+(k==='outfit'?ATTIRES:0)
  if(typeof a==='number'&&Number.isInteger(a)&&a>=0&&a<most)o[k]=a
 }
 return o
};
