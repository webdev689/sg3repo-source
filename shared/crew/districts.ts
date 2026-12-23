import { FACTION_NAMES } from '../armory.ts';

// The addresses and livery are the same on the avenue, at the desk and on the recruiting papers.
export const districts = [
  { name: 'Cinder Ward', faction: FACTION_NAMES.Crimson, trim: '#ad4840', light: '#ffb066' },
  { name: 'Slip Exchange', faction: FACTION_NAMES.Jovian, trim: '#2c6198', light: '#95e8ff' },
  { name: 'The Terraces', faction: FACTION_NAMES.Saturnian, trim: '#317654', light: '#aff5ba' },
  { name: 'Bastion Row', faction: FACTION_NAMES.Dorset, trim: '#715490', light: '#e3c0ff' },
] as const;
