'use strict';

// Both pages play the same web cuts. Times follow the original edits, in seconds.
window.stargrimFilms = [
  {
    id: 'beyond-sol',
    title: 'Beyond Sol',
    kind: 'Devlog 01',
    description: 'See how humanity lost Sol, meet the four Foundries and take a squad from Sol Court into Conquest.',
    version: 4,
    wide: '/film/beyond-sol-wide-r4.jpg',
    seconds: 198.733333,
    chapters: [
      [0, 'First contact'],
      [41, 'Foundries'],
      [75.7, 'Sol Court'],
      [111.7, 'Galactic war'],
      [144.117, 'Operations'],
      [160.867, 'Conquest'],
    ],
  },
  {
    id: 'ship',
    title: 'From Ship to Field',
    kind: 'Game tour',
    description: 'Recruit Brink in Sol Court, take a rifle to the range and fight for Black Lens.',
    seconds: 272,
    chapters: [
      [0, 'Crew'],
      [51.8, 'Cold Harbor'],
      [109.067, 'Range'],
      [154.367, 'Workshop'],
      [173.067, 'Conquest'],
      [230.467, 'Extraction'],
    ],
  },
  {
    id: 'harbor',
    title: 'Cold Harbor',
    kind: 'Defense film',
    description:
      'It’s the first drop for all three recruits. Iles has a machine to defend and orders to bring everyone back.',
    seconds: 102,
    chapters: [
      [0, 'Orders'],
      [12.57, 'Tern'],
      [28.29, 'East gate'],
      [42.53, 'Loot'],
      [50.04, 'Rescue'],
      [71.46, 'Extraction'],
    ],
  },
  {
    id: 'search',
    title: 'Search Four',
    kind: 'Story trailer',
    description: 'A search party finds a way into a sealed Deep Reach wreck. Venn tries to raise them on the radio.',
    seconds: 76,
    chapters: [
      [0, 'Contact'],
      [19.17, 'Ambush'],
      [23.2, 'Venn'],
      [29.3, 'The wreck'],
      [47.5, 'Support'],
      [56.34, 'Hold'],
    ],
  },
  {
    id: 'ice',
    title: 'The Ice House',
    kind: 'Earlier build · Spoilers',
    description:
      'An earlier Expedition aboard the freighter. This film predates The Last Shift and reveals the original ending.',
    seconds: 162,
    spoilers: true,
    chapters: [
      [0, 'Freighter'],
      [21.5, 'Manifest'],
      [39, 'Relay'],
      [82, 'Detour'],
      [111, 'Recording'],
      [123.2, 'Return'],
    ],
  },
].map((entry) => {
  const base = '/film/' + entry.id + '-r' + (entry.version || 1);
  return { ...entry, poster: base + '.jpg', src: base + '.mp4', captions: base + '.vtt' };
});
