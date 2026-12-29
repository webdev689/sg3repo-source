// A performance changes how this person speaks. The cast and the shape of the throat stay fixed.
import type { VoiceMood } from './messages.ts';

interface Delivery {
  pace: number;
  pitch: number;
  range: number;
  air: number;
  shake: number;
  drive: number;
  pause: number;
  level: number;
  fall: number;
}

export const styles: Readonly<Record<VoiceMood, Delivery>> = {
  relaxed: { pace: 1, pitch: 1, range: 0.93, air: 1, shake: 0.005, drive: 1, pause: 1, level: 1, fall: 0.05 },
  nervous: {
    pace: 1.13,
    pitch: 1.08,
    range: 1.21,
    air: 1.45,
    shake: 0.032,
    drive: 0.96,
    pause: 1.38,
    level: 0.94,
    fall: 0.015,
  },
  aggressive: {
    pace: 1.16,
    pitch: 1.13,
    range: 1.25,
    air: 0.68,
    shake: 0.009,
    drive: 1.56,
    pause: 0.63,
    level: 1.18,
    fall: 0.095,
  },
  panicked: {
    pace: 1.34,
    pitch: 1.23,
    range: 1.46,
    air: 1.98,
    shake: 0.047,
    drive: 1.29,
    pause: 0.76,
    level: 1.13,
    fall: 0.02,
  },
  injured: {
    pace: 0.87,
    pitch: 0.94,
    range: 0.79,
    air: 2.35,
    shake: 0.042,
    drive: 0.82,
    pause: 1.69,
    level: 0.86,
    fall: 0.11,
  },
  exhausted: {
    pace: 0.77,
    pitch: 0.91,
    range: 0.6,
    air: 2.9,
    shake: 0.014,
    drive: 0.75,
    pause: 1.55,
    level: 0.82,
    fall: 0.13,
  },
  whispering: {
    pace: 0.96,
    pitch: 0.91,
    range: 0.48,
    air: 4.2,
    shake: 0.014,
    drive: 0.52,
    pause: 1.17,
    level: 0.59,
    fall: 0.035,
  },
  relieved: {
    pace: 0.94,
    pitch: 1.035,
    range: 1.15,
    air: 1.72,
    shake: 0.009,
    drive: 0.9,
    pause: 1.24,
    level: 0.93,
    fall: 0.164,
  },
};
