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
  face: ['Angular', 'Fine', 'Broad', 'Round'],
  skin: ['Tone 01', 'Tone 02', 'Tone 03', 'Tone 04', 'Tone 05', 'Tone 06'],
  hair: ['Shaven', 'Side part', 'Coils', 'Undercut', 'Tied back', 'Bob'],
  beard: ['Clean', 'Stubble', 'Mustache', 'Goatee', 'Boxed', 'Full'],
  color: ['Black', 'Umber', 'Copper', 'Wheat', 'Ash', 'Silver'],
  headset: ['In-ear', 'Relay', 'Isolation', 'Recon'],
  outfit: ['Field', 'Refiner', 'Harvester', 'Bastion'],
};

/** A new recruit's look. */
export const defaults: Readonly<Record<Field, number>> = {
  face: 0,
  skin: 2,
  hair: 1,
  beard: 1,
  color: 1,
  headset: 1,
  outfit: 0,
};

/** The officer's look. */
export const commander: Readonly<Look> = {
  face: 2,
  skin: 3,
  hair: 3,
  beard: 5,
  color: 4,
  headset: 2,
  outfit: 3,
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

/** The uniform palettes, by `outfit`; the officer wears the fifth. */
// prettier-ignore
export const suits: readonly Ramp[]=[
 ['#181616','#2e2924','#453c31','#685945','#90826c','#702f2e','#baa17f'],
 ['#0b1019','#161d28','#212d48','#213e81','#5068a3','#c5882c','#f6c96a'],
 ['#0e1514','#17211f','#22352b','#1b5134','#3e7b53','#dbc99f','#d8a756'],
 ['#0f121b','#202133','#332d47','#594974','#8672a1','#a4a4b5','#eadfcb'],
 ['#0e141a','#181e27','#28343e','#435663','#71828a','#ae8350','#edd5a5']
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
  const a=v?.[k]
  if(typeof a==='number'&&Number.isInteger(a)&&a>=0&&a<options[k].length)o[k]=a
 }
 return o
};
