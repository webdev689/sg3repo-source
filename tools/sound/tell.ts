// How a moment of moments.ts is told to the game's score: each command by the score's own call, with what the game's
// own trackers add. The bench tells it on an offline clock and the owner's sound board as it is heard.
import {
  BOMB,
  BURNS,
  FALL,
  FIRES,
  OPENS,
  PASS,
  PIECE,
  SALVOS,
  SHELLS,
} from '../../client/src/mission/ordnance/clock.ts';
import { AirTrack } from '../../client/src/game/airTrack.ts';
import { EarTrack } from '../../client/src/game/earTrack.ts';
import { HeldTrack } from '../../client/src/game/heldTrack.ts';
import { PantherTrack } from '../../client/src/game/pantherTrack.ts';
import { StrikeTrack } from '../../client/src/game/strikeTrack.ts';
import { SurveyTrack } from '../../client/src/game/surveyTrack.ts';
import { DRIVE } from '../../client/src/mission/scene/departClock.ts';
import { roughAt, wetAt } from '../../client/src/mission/vehicles/road.ts';
import { reading } from '../../client/src/mission/crew/reading.ts';
import { reels } from '../../client/src/platform/introStage.ts';
import { listen } from '../../client/src/page/placedSound.ts';
import type { Score } from '../../client/src/page/score.ts';
import type { ScoreCommand } from '../../client/src/platform/messages.ts';
import type { PlanetMusic } from '../../client/src/platform/planetMusic.ts';
import { pantherLine, siegeSpan } from '../../client/src/platform/panthers.ts';
import type { MissionState } from '../../client/src/rules/mission.ts';
import type { OrdnanceEvent, StrikeWork } from '../../client/src/rules/ordnance.ts';
import type { RoamState, VehicleState } from '../../client/src/rules/vehicles.ts';
import type { Moment, Told } from './moments.ts';
import { wielded } from './wield.ts';

/** A command told to the score: a moment's, or one of the game's own trackers'. */
export type Said =
  Told | Extract<ScoreCommand, { kind: 'fx' | 'held' | 'planet' | 'survey' | 'panthers' | 'strike' | 'guns' }>;
/** The survey shot's length, seconds, and the game's frames a second, at which it follows the camera. */
const [SURVEY, FRAMES] = [21, 60];

export function tell(score: Score, audio: BaseAudioContext, command: Said): void {
  switch (command.kind) {
    case 'cue':
      return score.cue(command.name);
    case 'crewLine': {
      const { step, born } = command;
      const actor = { step, t: born, age: step === 'tank' ? born - 14 : born, profile: {} } as MissionState;
      if (command.who === 'Venn') score.fx('comm');
      return score.blurb(reading(actor, command), 0);
    }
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
    case 'reflections':
      return score.reflect(command.mode);
    case 'planet':
      return score.planet(command.planet);
    case 'fx': {
      const rate = 'rate' in command ? command.rate : 1;
      return score.fx(command.voice, command.pan, command.gain, command.at, undefined, rate);
    }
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
    case 'held':
      return score.held(command.sounds);
    case 'strike':
      return score.strike(command.sound);
    case 'guns':
      return score.guns(command.names);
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

/** A vehicle `far` metres behind the player and `side` to their right, at `speed` metres a second. */
const car = (id: number, frame: VehicleState['frame'], side: number, far: number, speed: number) =>
  ({
    ...{ id, frame, x: side, z: -far, speed, rpm: Math.min(0.98, 0.14 + speed / 22) },
    ...{ throttle: 0.8, skid: 0, slip: 0, yawRate: 0, braking: 0, running: true, wrecked: null },
  }) as VehicleState;

/** The intro now uses the field suspension. Give the motor its load, the tyre sounds the fraction
 *  of wheels on the ground and the two tank belts their actual metres of travel. */
function sprung(vehicle: VehicleState, z: number, age: number): VehicleState {
  const tank = vehicle.frame === 'meerkat';
  const drop = vehicle.id === 1 && roughAt(z) > 0 && age >= 5.7 && age < 6.1;
  const roll = roughAt(z) * 0.06 * Math.sin(age);
  const travel = vehicle.speed * age;
  const roam: RoamState = {
    arms: tank ? 'cannon' : 'roof',
    by: 0,
    crew: 1,
    sides: [0, 0, 0, 0],
    dirt: 0,
    service: 0,
    side: 0,
    shows: 0,
    contact: drop ? 0 : 1,
    springs: Array<number>(tank ? 10 : 4).fill(0),
    grade: [0, 0],
    rough: roughAt(z) * (0.62 + 0.36 * wetAt(z)),
    traverse: 0,
    hand: false,
    tumbles: false,
    tipped: false,
  };
  return { ...vehicle, z: z + vehicle.z, yaw: Math.PI, roll, roam, left: travel, right: travel };
}

/** What is on the road `second` seconds into `step`, the first the player's own: in the chase a Panther closing until
 *  it is destroyed, and the Meerkat from its landing until it is. */
const roadOf = (step: MissionState['step'], second: number): VehicleState[] =>
  step === 'chase'
    ? [
        car(1, 'panther', 0, 0, second < 14 ? 18.5 : Math.max(10, 15.2 - 0.3 * (second - 14))),
        ...(second < 7.5 ? [car(2, 'panther', 3, 60 - 4.5 * second, 21)] : []),
        ...(second >= 20.64 && second < 40
          ? [car(3, 'meerkat', Math.max(0, 16 - 4 * (second - 20.64)), Math.min(25, 5 * (second - 20.64)), 9)]
          : []),
      ]
    : step === 'depart' || step === 'axis'
      ? [car(1, 'panther', 0, 0, step === 'axis' ? 9.2 : 18.5)]
      : [];

/** What the game tells the score of `step` from second `from` for `seconds`, fifteen times a second as it does. */
function onRoad(step: MissionState['step'], from: number, seconds: number): [number, Said][] {
  const said: [number, Said][] = [];
  let age = 0;
  const track = new HeldTrack((command) => said.push([from + age, command as Said]));
  const player = { x: 0, z: 0, yaw: 0 } as MissionState['p'];
  const pursuit = { ride: 1, pace: 18.5 } as NonNullable<MissionState['pursuit']>;
  for (let tick = 0; (age = tick / 15) < seconds; tick++) {
    // Two excerpts: the first jump and wash from 785 m, then the tank from its ridge at 2300 m.
    const ride = step === 'chase';
    const tank = ride && age >= 14;
    const z = tank ? -3700 - 13 * (age - 14) : ride ? -2185 - 18.5 * age : 0;
    const vehicles = roadOf(step, age).map((car) => (ride || step === 'axis' ? sprung(car, z, age) : car));
    const chase = ride
      ? {
          ...pursuit,
          pace: vehicles[0]!.speed,
          landing: age >= 6.1 ? 6.1 : null,
          repairing: age >= 9.9 && age < 13.7,
          omen: Math.max(0, Math.min(1, (age - 31) / 13.6)),
        }
      : pursuit;
    track.follow({
      step: tank ? 'tank' : step,
      t: age,
      age: tank ? age - 14 : age,
      dead: false,
      paused: false,
      p: { ...player, z },
      host: [],
      vehicles,
      ...((step !== 'depart' || age > DRIVE.road) && { pursuit: chase }),
    });
  }
  // The step after it has none of the film's own.
  age = seconds;
  track.follow({ step: 'orbit', t: age, age, dead: false, paused: false, p: player, host: [], vehicles: [] });
  return said;
}

/** What the rules say of a call `age` seconds after its throw, thirty times a second: each at its own place. */
type Happens = readonly [age: number, what: OrdnanceEvent['what'], x: number, z: number];
/** The shells of a barrage, three a second apart to a salvo, `every` seconds from one salvo to the next. */
const shells = (opens: number, every: number, place: (salvo: number, shell: number) => [number, number]): Happens[] =>
  [...Array(SALVOS * SHELLS).keys()].flatMap((nth) => {
    const [salvo, shell] = [Math.floor(nth / SHELLS), nth % SHELLS];
    const lands = opens + salvo * every + shell;
    const [x, z] = place(salvo, shell);
    return [[lands - FALL, 'shell', x, z] as const, [lands, 'shellHit', x, z] as const];
  });
// The flat test range takes 0.36 s from muzzle to ground. As in a live pass, each shot still in flight
// counts until it lands. Only the count is read by the mixer.
const travel = 0.36;
const firedAt = (age: number) =>
  Math.max(0, Math.min(PASS.rounds, Math.ceil(((age - PASS.opens) * PASS.rounds) / PASS.fires)));
function flightSample(age: number) {
  const fired = firedAt(age);
  const shots = Array<readonly [number, number, number, number, number, number]>(fired - firedAt(age - travel));
  return { fired, shots };
}

/** Each call: when it is thrown, its piece, how long it is at work, and what comes of it. */
const calls: Readonly<Record<'jets' | 'vessel', readonly (readonly [number, number, number, readonly Happens[]])[]>> = {
  jets: [
    [1, PIECE.artillery, 6, [[BOMB.hits, 'bomb', 4, -30]]],
    [
      ...([9, PIECE.strafe, 7] as const),
      [...Array(52).keys()].map((nth) => [PASS.opens + travel + (nth * 3) / 65, 'roundOff', 0, 6 - nth * 0.7] as const),
    ],
  ],
  vessel: [
    [
      ...([1, PIECE.beam, 14] as const),
      [
        [FIRES, 'beamOn', 0, -24],
        [FIRES + 2, 'ash', 3, -20],
        [FIRES + BURNS, 'beamOff', 6, -14],
      ],
    ],
    [
      ...([15, PIECE.railcannon, 6] as const),
      [
        [OPENS[PIECE.railcannon]!, 'slug', 0, -26],
        [OPENS[PIECE.railcannon]! + 0.05, 'slugHit', 0, -26],
      ],
    ],
    [
      ...([20, PIECE.barrage, 32] as const),
      shells(OPENS[PIECE.barrage]!, 4.5, (salvo, shell) => [22 * Math.sin(salvo * 2 + shell * 2.1), -34 + 6 * shell]),
    ],
  ],
};

/** What the game tells the score of a commander's calls for `seconds`, thirty times a second as it does. */
function called(which: 'jets' | 'vessel', seconds: number): [number, Said][] {
  const said: [number, Said][] = [];
  let second = 0;
  const send = (command: ScoreCommand) => said.push([second, command as Said]);
  const [strikes, held] = [new StrikeTrack(send), new HeldTrack(send)];
  const player = { x: 0, z: 0, yaw: 0 } as MissionState['p'];
  const lane = { x: 0, y: 0, z: 6, dx: 0, dz: -1 };
  for (let tick = 0; (second = tick / 30) < seconds; tick++) {
    const works: StrikeWork[] = [];
    const events: OrdnanceEvent[] = [];
    for (const [thrown, slot, lasts, happens] of calls[which]) {
      const age = second - thrown;
      if (age < 0 || age > lasts) continue;
      const burning = slot === PIECE.beam && age > FIRES && age < FIRES + BURNS;
      const [x, z] = [(6 * (age - FIRES)) / BURNS, -24 + (10 * (age - FIRES)) / BURNS];
      works.push({
        ...{ slot, age, x: 0, y: 0, z: -24, yaw: 0, seed: slot },
        ...(slot === PIECE.strafe && { lane, ...flightSample(age) }),
        ...(burning && { foot: [x, 0, z] as const }),
      });
      for (const [when, what, east, south] of happens)
        if (when <= age && when > age - 1 / 30)
          events.push({
            ...{ kind: 'ordnance', what, x: east, y: 0, z: south, on: '', size: 1, born: second },
            ...{ dx: 0, dy: 0, dz: 0 },
          });
    }
    const state = { t: second, dead: false, paused: false, p: player, host: [], brought: [], works };
    strikes.heard(state, events);
    held.follow({ ...state, step: 'operation', age: second });
  }
  return said;
}

/** What the game tells the score on `planet` as the player walks east for `seconds`, under its own weather. */
function visited(planet: PlanetMusic, seconds: number): [number, Said][] {
  const said: [number, Said][] = [[0, { kind: 'planet', planet }]],
    world = { id: planet.id, ground: planet.ground, sky: planet.seed },
    air = new AirTrack();
  let t = 0;
  const say = (command: ScoreCommand) => said.push([t, command as Said]),
    held = new HeldTrack(say),
    ear = new EarTrack((ear) => say({ kind: 'ear', ear }));
  for (let tick = 0; (t = tick / 15) < seconds; tick++) {
    const run = { t, dead: false, paused: false, p: { x: 3 * t, z: 0, yaw: 0 } as MissionState['p'], world };
    // The listener follows the walk just as it does in SoundTracks, so distant calls stay at their source.
    air.follow(run, say, () => ear.open(run));
    held.follow({ ...run, step: 'operation', age: t, host: [] });
    ear.follow(run);
  }
  return said;
}

/** All a moment tells the score, each at its second. */
export const saidIn = (moment: Moment): (readonly [number, Said])[] => [
  ...(moment.planet ? visited(moment.planet, moment.seconds) : []),
  ...moment.at,
  ...(moment.flyover ? flyover() : []),
  ...(moment.armour === undefined ? [] : armour(moment.armour, moment.seconds)),
  ...(moment.road ? onRoad('chase', 0, moment.seconds).slice(0, -1) : []),
  ...(moment.films ?? []).flatMap(([from, step]) => onRoad(step, from, reels[step]!)),
  ...(moment.calls ? called(moment.calls, moment.seconds) : []),
  ...(moment.weapon ? wielded(moment.weapon, moment.seconds) : []),
];
