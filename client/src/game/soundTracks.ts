// The sounds that follow the run's own state, where the rules name no effect for them: each track reads every tick and
// says what it hears.
import type { Prefs, ScoreCommand } from '../platform/messages.ts';
import type { MissionEvent } from '../rules/mission.ts';
import type { FieldRun } from './menuState.ts';
import { AirTrack } from './airTrack.ts';
import { EarTrack } from './earTrack.ts';
import { ExpeditionTrack } from './expeditionTrack.ts';
import { FallTrack } from './fallTrack.ts';
import { GunTrack } from './gunTrack.ts';
import { HeldTrack } from './heldTrack.ts';
import { JobTrack } from './jobTrack.ts';
import { MomentTrack } from './momentTrack.ts';
import { PantherTrack } from './pantherTrack.ts';
import { ReloadTrack } from './reloadTrack.ts';
import { RescueTrack } from './rescueTrack.ts';
import { StrikeTrack } from './strikeTrack.ts';
import { SurveyTrack } from './surveyTrack.ts';

export class SoundTracks {
  private readonly send: (command: ScoreCommand) => void;
  private readonly ear = new EarTrack((ear) => this.send({ kind: 'ear', ear }));
  private readonly falls = new FallTrack((run) => this.ear.open(run));
  private readonly moments = new MomentTrack();
  private readonly air = new AirTrack();
  private readonly jobs = new JobTrack();
  private readonly expedition = new ExpeditionTrack();
  private readonly held = new HeldTrack((command) => this.send(command));
  private readonly rescue = new RescueTrack((cue) => this.send(cue));
  private readonly survey = new SurveyTrack((command) => this.send(command));
  private readonly strikes = new StrikeTrack((command) => this.send(command));
  private readonly panthers = new PantherTrack((cue) => this.send(cue));
  private readonly reloads = new ReloadTrack();
  private readonly guns = new GunTrack();

  constructor(send: (command: ScoreCommand) => void) {
    this.send = send;
  }

  volume(prefs: Prefs) {
    const { volume: level, speech, music, ambience, effects } = prefs;
    const set = Object.entries({ speech, music, ambience, effects }).filter(([, share]) => share !== undefined);
    this.send({ kind: 'volume', level, ...Object.fromEntries(set) });
  }

  /** A sound begins at a place in the world: the page is told where the player hears it from as they turn. */
  open(run: FieldRun): void {
    this.ear.open(run);
  }

  follow(run: FieldRun, steady: boolean, events: readonly MissionEvent[]): void {
    this.guns.follow(run, this.send);
    this.falls.follow(run, (cue) => this.send({ kind: 'aftermath', cue }));
    this.moments.follow(run, (voice, pan, gain) => this.send({ kind: 'fx', voice, pan, gain }));
    this.strikes.heard(run, events);
    this.jobs.follow(run, this.send, () => this.ear.open(run));
    this.expedition.follow(run, this.send, () => this.ear.open(run));
    this.air.follow(run, this.send, () => this.ear.open(run));
    this.held.follow(run);
    this.survey.follow(run, steady);
    this.panthers.follow(run);
    this.ear.follow(run);
    this.rescue.follow(run);
    this.reloads.follow(
      run,
      events,
      (sound) => {
        if (sound.at) this.ear.open(run);
        this.send({ kind: 'fx', ...sound });
      },
      () => this.send({ kind: 'fx', voice: 'reloadCut', pan: 0 }),
    );
  }
}
