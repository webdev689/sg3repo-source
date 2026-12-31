// [duration in milliseconds, base damage, reach in metres]. The room compiles these same rows into
// crates/mission/src/blade/stats.rs. Keep the keys in order and reach to at most one decimal place.
export const meleeStats = {
  honorblade: {
    draw: [480, 0, 0],
    sheathe: [440, 0, 0],
    quick: [510, 36, 3],
    light1: [420, 32, 3],
    light2: [390, 36, 3],
    light3: [550, 52, 3.4],
    heavy: [950, 84, 3.5],
    sprint: [650, 54, 8],
    aerial: [790, 66, 5],
  },
  shiv: {
    draw: [320, 0, 0],
    sheathe: [300, 0, 0],
    quick: [340, 26, 2.2],
    light1: [280, 24, 2.2],
    light2: [260, 26, 2.2],
    light3: [360, 36, 2.4],
    heavy: [650, 58, 2.5],
    sprint: [480, 40, 6.5],
    aerial: [560, 48, 4],
  },
  cleaver: {
    draw: [630, 0, 0],
    sheathe: [570, 0, 0],
    quick: [700, 52, 2.8],
    light1: [580, 48, 2.8],
    light2: [550, 54, 2.8],
    light3: [760, 72, 3.1],
    heavy: [1250, 118, 3.3],
    sprint: [850, 78, 7],
    aerial: [1020, 96, 4.5],
  },
  estoc: {
    draw: [490, 0, 0],
    sheathe: [450, 0, 0],
    quick: [520, 32, 3.8],
    light1: [460, 30, 3.8],
    light2: [430, 34, 3.8],
    light3: [570, 46, 4],
    heavy: [980, 74, 4.2],
    sprint: [620, 62, 9.5],
    aerial: [820, 62, 5.5],
  },
} as const;

// Damage percentages for Common, Uncommon, Rare, Legendary and Isotope, then what each +1 adds. No level or random
// modifier.
export const meleePower = [100, 107, 115, 125, 138] as const;
export const meleeStep = 3;
