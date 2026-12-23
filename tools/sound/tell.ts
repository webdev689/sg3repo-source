// How a moment of moments.ts is told to the game's score: each command by the score's own call, with what the game's
// own trackers add. The bench tells it on an offline clock and the owner's sound board as it is heard.
import { PantherTrack } from '../../client/src/game/pantherTrack.ts';
import { SurveyTrack } from '../../client/src/game/surveyTrack.ts';
import { listen } from '../../client/src/page/placedSound.ts';
import type { Score } from '../../client/src/page/score.ts';
import type { ScoreCommand } from '../../client/src/platform/messages.ts';
import { pantherLine, siegeSpan } from '../../client/src/platform/panthers.ts';
import type { MissionState } from '../../client/src/rules/mission.ts';
import type { Moment, Told } from './moments.ts';

/** A command told to the score: a moment's, or one of the game's own trackers'. */
export type Said = Told | Extract<ScoreCommand, { kind: 'survey' | 'panthers' }>;
/** The survey shot's length, seconds, and the game's frames a second, at which it follows the camera. */
const [SURVEY, FRAMES] = [21, 60];

export function tell(score: Score, audio: BaseAudioContext, command: Said): void {
  switch (command.kind) {
    case 'cue':
      return score.cue(command.name);
    case 'rescue':
      // The cable to the right, the casualty ahead.
      return score.rescue({
        phase: command.phase,
        age: 0,
        wire: { pan: 0.4, gain: 0.58 },
        body: { pan: 0, gain: 1 },
      });
    case 'ear':
      return listen(audio, command.ear);
    case 'fx':
      return score.fx(command.voice, command.pan, command.gain, command.at);
    case 'home':
      return score.home(command.action);
    case 'blurb':
      return score.blurb(command.line, 0);
    case 'aftermath':
      return score.aftermath(command.cue);
    case 'panthers':
      return score.panthers(command.offset, command.pan, command.rear);
    case 'survey':
      return score.survey(command.cues);
  }
}

/** What the game tells the score as the survey shot plays, frame by frame. */
function flyover(): [number, Said][] {
  const said: [number, Said][] = [];
  let age = 0;
  const track = new SurveyTrack((command) => said.push([age, command]));
  for (let frame = 0; frame <= SURVEY * FRAMES; frame++) {
    age = frame / FRAMES;
    track.follow({ step: 'survey', age, paused: false }, false);
  }
  return said;
}

/** What the game tells the score of the armoured pass from second `from` on, fifteen times a second as it does. */
function armour(from: number, to: number): [number, Said][] {
  const said: [number, Said][] = [];
  const track = new PantherTrack((command) => said.push([from + age, command]));
  let age = 0;
  const still = { x: 0, z: 0, yaw: 0 } as MissionState['p'];
  for (let tick = 0; from + tick / 15 < to; tick++) {
    age = tick / 15;
    const clock = age + pantherLine[0].start;
    const passing = clock >= siegeSpan;
    track.follow({
      step: passing ? 'strafe' : 'siege',
      age: passing ? clock - siegeSpan : clock,
      dead: false,
      paused: false,
      p: still,
    });
  }
  return said;
}

/** All a moment tells the score, each at its second. */
export const saidIn = (moment: Moment): (readonly [number, Said])[] => [
  ...moment.at,
  ...(moment.flyover ? flyover() : []),
  ...(moment.armour === undefined ? [] : armour(moment.armour, moment.seconds)),
];
