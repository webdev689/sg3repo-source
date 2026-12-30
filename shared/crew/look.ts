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

/** The choices of each field, by name, in the order a look's indices count them. */
export const options: Readonly<Record<Field, readonly string[]>> = {
  skin: ['Tone 01', 'Tone 02', 'Tone 03', 'Tone 04', 'Tone 05', 'Tone 06'],
  headset: ['No hat', 'Service cap', 'Watch cap', 'Beret'],
  hair: ['Bald', 'Crop', 'Side part', 'Curls', 'Swept back', 'Tied back'],
  beard: ['Clean', 'Stubble', 'Mustache', 'Goatee', 'Boxed', 'Full'],
  color: ['Black', 'Brown', 'Auburn', 'Sand', 'Silver', 'White'],
  // Index 3 predates the Commander rig and remains the Envoy alias for old saves.
  outfit: ['Fleet officer', 'Flight jacket', 'Envoy', 'Envoy', 'Militia fatigues'],
  face: ['Angular', 'Fine', 'Broad', 'Round'],
};

/** Past the outfits a commander can wear, each faction's own attire, in the order of its Starfarers' portraits
 *  (`portrait.ts`): what its soldiers go on a mission in. Nobody buys or picks one. */
export const attireFrom = options.outfit.length;
const ATTIRES = 4;

/** Add receipts to the campaign's wardrobe before the room reads it, online or alone.
 *  Each piece uses one bit, as read by Profile::has_outfit in crates/mission/src/profile.rs. */
export function withOutfits(save: string, bought: readonly number[]): string {
  if (!bought.length) return save;
  const file = JSON.parse(save) as { wardrobe?: { headset: number; outfit: number } };
  const outfit = bought.reduce((bits, id) => bits | (1 << id), file.wardrobe?.outfit ?? 0);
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
 ['#101516','#252926','#45493b','#6d6b52','#918967','#64523d','#bbab86']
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
  const a=k==='outfit'&&v?.outfit===3?2:v?.[k]
  const most=options[k].length+(k==='outfit'?ATTIRES:0)
  if(typeof a==='number'&&Number.isInteger(a)&&a>=0&&a<most)o[k]=a
 }
 return o
};
