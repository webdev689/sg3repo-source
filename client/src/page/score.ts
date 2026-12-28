import { armoryEvent, ArmorySound } from './armorySound.ts';
import type { FoundryReport } from './foundrySound.ts';
// The mission and the game share the page's context, mixer, recordings and voice budget.
import type { BlurbLine, MixLevels, ScoreCommand, Spot } from '../platform/messages.ts';
import type { FallSound, RescueSound } from '../platform/soundSaid.ts';
import { SpeechFocus, EffectMixer, blend, release, fadeOut, wire } from './scoreMixer.ts';
import { applyMix, fieldSound, shortly } from './scoreMixer.ts';
import type { Buses, EffectSample, Loop } from './scoreMixer.ts';
import { RescueMix, rescueClips } from './rescueMix.ts';
import { playSurvey } from './surveySound.ts';
import { AssaultSound } from './assaultSound.ts';
import { DialogueEffects } from './dialogueEffects.ts';
import { BlurbPlayer } from './blurb.ts';
import { HeldSounds } from './heldSound.ts';
import { StrikeSounds } from './strikeSound.ts';
import type { HeldSound, StrikeSound } from '../platform/strikeSounds.ts';
import { HomeScore } from './homeScore.ts';
import { isSting, PlanetScore } from './planetScore.ts';
import type { AskMusic, AskVoice } from './soundThread.ts';
import type { PlanetMusic } from '../platform/planetMusic.ts';
import { AudioBank, fetchAudio, SURVEY_ROOM, type LoadAudio, type Sample } from './audioBank.ts';
import { gainOf, MUSIC, ROOMS, soundOf, soundsOn, takesOf } from '../platform/soundSheet.ts';
import { UtilitySound } from './utilitySound.ts';
import { changeTo, type Dying } from './musicChange.ts';
import { quickened } from './quickened.ts';
import { Contacts, floorPassed, interrupts, sameEncounter, Takes } from './scoreTables.ts';

/** The audio the score plays on: the page's one context. */
export type ScoreAudio = BaseAudioContext & Pick<AudioContext, 'resume' | 'suspend'>;

export interface ScoreState {
  readonly target: string;
  readonly current: string;
  readonly location: string;
  readonly decoded: number;
  readonly volume: number;
  readonly paused: boolean;
  readonly context: string;
  readonly layers: number;
  readonly effects: number;
  readonly error: string;
}

export class Score {
  private audio: ScoreAudio | null = null;
  private buses: Buses | null = null;
  private bank: AudioBank | null = null;
  /** Whether a fire team is near, so its sounds are readied as soon as the audio is. */
  private fielded = false;
  private readonly effects = new EffectMixer();
  private readonly last = new Map<string, number>();
  private readonly contacts = new Contacts();
  private track: Loop | null = null;
  private played = false;
  private readonly finish = (source: AudioBufferSourceNode) => {
    if (this.track?.src !== source) return;
    this.track = null;
    this.played = this.current === this.target;
  };
  private room: Loop | null = null;
  private generation = 0;
  private warming: Promise<void> = Promise.resolve();
  private readonly takes = new Takes();
  private paused = false;
  private level = 1;
  private voiceLevel = 1;
  private dialogue: DialogueEffects | null = null;
  private readonly focus = new SpeechFocus();
  private rescueMix: RescueMix | null = null;
  private clips: ReturnType<typeof rescueClips> | null = null;
  private readonly assault = new AssaultSound();
  private channels: MixLevels = {};
  private speaker: BlurbPlayer | null = null;
  private target = '';
  /** When the target was asked for: its film's first frame. */
  private asked: number | null = null;
  private arrival: HomeScore | null = null;
  private epoch: number | null = null;
  private dying: Dying | null = null;
  private current = '';
  private place = '';
  private seq = 0;
  private pending: Promise<void> = Promise.resolve();
  private failure = '';
  private readonly failed = (error: unknown) => void (this.failure = String(error));
  private retryCueAt = Infinity;
  private incomplete = false;
  private readonly kit = new ArmorySound();
  private readonly armed = new Set<string>();
  private readonly lasting = new HeldSounds();
  private strikes: StrikeSounds | null = null;
  private tools: UtilitySound | null = null;
  private readonly load: LoadAudio;
  /** The planet a mission is on and its music, where there is a thread to make it. */
  private readonly music: AskMusic | undefined;
  private readonly voice: AskVoice | undefined;
  private planets: PlanetScore | null = null;
  private world: PlanetMusic | null = null;
  /** The last mission's ending, until the deck plays its answer or the player goes elsewhere. */
  private result: 'mission.won' | 'mission.lost' | null = null;

  constructor(load: LoadAudio = fetchAudio, music?: AskMusic, voice?: AskVoice) {
    [this.load, this.music, this.voice] = [load, music, voice];
  }
  /** Plays on `audio`, the page's one context, from the player's first key or press: the buses made and the banks
   *  fetched the first time, and the audio woken unless the score is paused. */
  unlock(audio: ScoreAudio): void {
    if (!this.audio) {
      this.audio = audio;
      try {
        this.buses = wire(audio, this.level, this.voiceLevel, this.channels);
        this.speaker = new BlurbPlayer(audio, this.buses.speech, this.voice);
        this.bank = new AudioBank(audio, this.load, true);
        if (this.fielded) this.aftermath('prepare');
        this.guns([...this.armed]);
        this.dialogue = new DialogueEffects(audio, this.buses.dry, this.bank, this.load);
        this.planet(this.world);
        this.transition();
        this.warming = this.bank.warm().catch(this.failed);
      } catch (error) {
        this.failure = String(error);
      }
    }
    if (!this.paused) {
      this.resume();
      // A lost connection may have affected a single score layer. A subsequent
      // gesture rechecks it without requiring a scene change or a page reload.
      if (audio.currentTime >= this.retryCueAt) this.transition();
    }
  }
  /** One line owns the foreground. Pausing suspends the context and freezes the same source. */
  blurb(line: BlurbLine | null, offset: number, gain = 1, pan = 0): void {
    const when = this.audio?.currentTime ?? 0;
    this.dialogue?.follow(line, offset, gain, pan, when);
    if (!line) this.speaker?.stop(when);
    else this.speaker?.play(line, offset, gain, pan, when);
    const end = line && this.speaker?.active ? when + line.duration - offset : 0;
    if (this.buses && this.audio) this.focus.line(this.buses, this.audio.currentTime, this.voiceLevel, gain, end);
  }
  /** Follow the current speaker in Sol Court without restarting the line. */
  blurbMove(gain: number, pan: number): void {
    this.speaker?.move(gain, pan);
    this.dialogue?.move(gain, pan);
    if (this.buses && this.audio) this.focus.adjust(this.buses, this.audio.currentTime, this.voiceLevel, gain);
  }
  /** The post-mission score is already mixed. Keep the player's master gain and audio context. */
  home(action: Extract<ScoreCommand, { kind: 'home' }>['action']): void {
    if (!this.audio || !this.buses) return;
    this.arrival ??= new HomeScore(this.audio, this.buses.home, this.load);
    if (action === 'prepare' || action === 'court') {
      const ready = action === 'court' ? this.arrival.warmCourt() : this.arrival.prepare();
      return void ready.catch((error: unknown) => console.warn('Raum prefetch failed', error));
    }
    if (action === 'transmit') {
      this.arrival.transmit();
      // The return scan gives the deck theme time to decode before the planet fades.
      // Outbound missions already have a world, but the deck is still the target there.
      if (this.world && MUSIC[this.target]?.mood) this.fx('deck.next');
      return;
    }
    // Preloading can overlap Venn. Only the cut to flight, a seek or leaving the court ends a line.
    this.blurb(null, 0);
    if (action === 'stop') return this.arrival.stop();
    this.seq++;
    this.target = this.current = this.place = '';
    this.result = null;
    this.incomplete = false;
    this.retryCueAt = Infinity;
    this.pending = Promise.resolve();
    this.generation++;
    this.strike(null);
    this.effects.cut(this.audio, () => true, 0.12);
    this.last.clear();
    if (this.track) release(this.track, this.audio.currentTime, action === 0 ? 1.2 : 0.6);
    if (this.room) release(this.room, this.audio.currentTime, 0.45);
    this.track = this.room = this.dying = null;
    this.epoch = null;
    this.effects.ducking.lift(this.buses, this.audio.currentTime);
    this.planets?.stop(0.6);
    this.arrival.play(action);
  }
  /** Ends what still sounds of a mission, and lets its music up again. */
  private leave(fade: number): void {
    this.effects.cut(this.audio, (effect) => !!soundOf(effect).on, fade);
    if (this.audio) this.effects.ducking.lift(this.buses, this.audio.currentTime);
  }
  /** A mission is on `planet`, whose music is made from now on; or none is. */
  planet(planet: PlanetMusic | null): void {
    if (this.world && (this.world.id !== planet?.id || this.world.ground !== planet.ground)) this.leave(0.5);
    if (planet) this.result = null;
    this.world = planet;
    if (!this.audio || !this.buses || !this.bank) return;
    this.bank.landscape(planet?.ground);
    this.bank.ready(planet ? soundsOn(planet.ground) : []);
    if (!this.music || (!planet && !this.planets)) return;
    // Its music takes the album's place as soon as there is some.
    this.planets ??= new PlanetScore(this.audio, this.buses.score, this.music, () => {
      if (MUSIC[this.target]?.mood) this.incomplete = true;
      this.transition();
    });
    this.planets.open(planet);
  }
  /** Changes to the cue `name`. */
  cue(name: string): void {
    if (!MUSIC[name]) return;
    if (name === this.target) {
      if (this.incomplete && Number.isFinite(this.retryCueAt)) this.transition();
      return;
    }
    if (name !== 'triage' && name !== 'signal') this.rescue(null);
    else if (this.audio) this.clips ??= rescueClips(this.audio, this.load);
    this.arrival?.stop();
    if (name === 'title' || name === 'identity' || (name === 'signal' && !MUSIC[this.target]?.inside)) {
      this.strike(null);
      if (this.audio) this.effects.ducking.lift(this.buses, this.audio.currentTime, false);
      this.effects.cut(this.audio, (effect) => !['click', 'buzz', 'comm'].includes(effect), 0.084);
      this.last.clear();
    }
    if (this.target === 'survey') this.effects.cut(this.audio, (effect) => effect.startsWith('survey.'), 0.11);
    const same = sameEncounter(this.target, name);
    const returning = MUSIC[name].returns && !this.world && MUSIC[this.target]?.mood;
    if (!returning && !MUSIC[name].mood) this.result = null;
    this.target = name;
    this.asked = null;
    this.played = false;
    if (!same) this.generation++;
    this.seq++;
    this.pending = Promise.resolve();
    this.retryCueAt = Infinity;
    // On a rapid return to the previous target, keep the pending-layer flag.
    // The interrupted transition may have installed only its lead so far.
    this.transition();
  }

  rescue(cue: RescueSound | null): void {
    if (!this.audio || !this.buses || (cue && this.paused)) return;
    if (cue)
      this.rescueMix ??= new RescueMix(this.audio, this.buses, (this.clips ??= rescueClips(this.audio, this.load)));
    this.rescueMix?.follow(cue);
    if (!cue) this.rescueMix = null;
  }
  /** The kit owns the full fall, including later breaths and landings. A finishing shot
   *  retires just that actor's tail. The player and aircraft keep their normal priority. */
  aftermath(cue: FallSound | 'prepare' | null): void {
    this.fielded = cue !== null;
    if (!cue) {
      this.effects.cut(this.audio, (name) => fieldSound(name), 0.05);
      for (const name of this.last.keys()) if (fieldSound(name)) this.last.delete(name);
      return;
    }
    if (cue === 'prepare') {
      const report = (error: unknown) => {
        if (this.fielded) this.failure = String(error);
      };
      void this.kit.prepare(this.load, this.audio).catch(report);
      void this.bank?.buffer('orbit.strafe').catch(report);
      void this.bank?.buffer('orbit.panthers').catch(report);
      return;
    }
    if (!this.audio || this.paused) return;
    // A soldier's next round cuts that soldier's last fall. A single explosion can finish an entire fire team in one
    // tick, so only six are heard at once, and no two of a take together.
    this.effects.cut(this.audio, (_name, { actor }) => actor === cue.actor, 0.018);
    const when = this.audio.currentTime + 0.003;
    const falling = [...this.effects.active.values()].filter(({ actor }) => actor !== undefined).length;
    if (falling < 6 && floorPassed(this.last, 'soldierFall', when))
      this.schedule('soldierFall', 'soldierFall', 0, when, cue.gain, { at: cue.at, actor: cue.actor });
  }
  survey(cues: Extract<ScoreCommand, { kind: 'survey' }>['cues']): void {
    if (this.target === 'survey' && this.audio && this.buses && this.bank && !this.paused)
      playSurvey(this.audio, this.bank, this.buses.roomBus, this.effects.active, cues);
  }
  /** What goes on now: engines, the road, the Axis. */
  held(sounds: readonly HeldSound[]): void {
    if (!this.audio || !this.buses || !this.bank || this.paused) return;
    // The close loop runs through every shot of the pursuit. Leave the turret, warning and cannon alone.
    // With the music down, or when the Panther is driven elsewhere, the full motor is heard.
    const moving = this.target === 'depart' || this.target === 'chase' || this.target === 'tank';
    const music = moving && this.track ? (this.channels.music ?? 1) : 0;
    const road = music
      ? sounds.map((sound) => {
          const part = sound.voice === 'drive.motor' ? 0.58 : sound.voice === 'drive.ground' ? 0.4 : 0;
          return part ? { ...sound, gain: sound.gain * (1 - part * music) } : sound;
        })
      : sounds;
    this.lasting.follow(this.audio, this.bank, this.buses, road);
  }
  /** Readies the sounds `names` of the guns come into play, now or once the page may sound. */
  guns(names: readonly string[]): void {
    for (const name of names) this.armed.add(name);
    this.bank?.ready(names);
  }
  /** A commander's strike: a sound of it, all of them readied, or none any more. */
  strike(sound: StrikeSound | 'prepare' | null): void {
    if (!sound) return this.strikes?.hush();
    if (!this.audio || !this.buses || !this.bank) return;
    this.strikes ??= new StrikeSounds(this.audio, this.buses, this.bank);
    if (sound === 'prepare') void this.strikes.prepare().catch(this.failed);
    else if (!this.paused) this.strikes.play(sound);
  }
  /** Keep both stereo takes on the clock through the last frame of Fletcher's pass. */
  panthers(offset: number | null, pan: number, rear = false): void {
    if (offset === null)
      return this.effects.cut(this.audio, (effect) => effect === 'panthers' || effect === 'strafe', 0.054);
    if (!this.bank || !this.audio || this.paused || !Number.isFinite(offset) || offset < 0) return;
    this.assault.follow(this.audio, this.bank, this.effects.active, offset, pan, rear, (name, side, sample, when) =>
      this.admit(name, side, sample, when),
    );
  }
  /** Plays the effect `name` at `pan`, from -1, left, to 1, at `gain` times its level where it sounds from far off,
   *  or from `at` in the world; `awakeCut` cuts the awakening and the roar short, `holdCut` a hold let go,
   *  `reloadCut` the player's own reload broken off and `planet.cut` all of a mission; `deck.next` readies the deck's
   *  music, unheard, before the player is there. */
  // eslint-disable-next-line id-length -- The Hollow Orbit's own name for it, `Score.fx`.
  fx(name: string, pan = 0, gain = 1, spot?: Spot, film?: FoundryReport, rate = 1): void {
    const audio = this.audio;
    const buses = this.buses;
    if (!audio || !buses || !this.bank) return;
    const t = audio.currentTime + 0.004;
    if (name === 'awakeCut') {
      this.generation++;
      this.effects.cut(this.audio, (effect) => effect === 'awakening' || effect === 'roar', 0.092);
      this.last.delete('awakening');
      this.last.delete('roar');
      this.effects.ducking.lift(buses, t);
      return;
    }
    if (name === 'holdCut') return this.effects.cut(this.audio, (effect) => effect === 'court.hold', 0.05);
    if (name === 'reloadCut')
      return this.effects.cut(this.audio, (effect, { at }) => !at && interrupts('equip', effect), 0.05);
    if (name === 'deck.next') return void this.bank.buffer(MUSIC.vessel!.piece!).catch(() => undefined);
    if (name === 'planet.cut') {
      // On a retry the player is still on the ground. On boarding, JobTrack sends this cut after the deck cue.
      if (this.world) this.result = null;
      return this.leave(0.3);
    }
    if ((name === 'mission.won' || name === 'mission.lost') && this.world && MUSIC[this.target]?.mood)
      this.result = name;
    // Another commander's gun, heard from where they stand, is apart from the player's own of the same name.
    const gun = armoryEvent(name);
    const clock = gun && spot ? name + '@' : name;
    if (this.paused || (!film && !floorPassed(this.last, clock, t))) return;
    if (name === 'utility.start' || name === 'utility.stop') {
      this.tools ??= new UtilitySound(audio, buses, this.load);
      return void this.tools.trigger(name === 'utility.start' ? 'start' : 'stop').catch(this.failed);
    }
    if (!film) {
      // The player's own reload stops for what they do next, and no reload does for what somebody else does.
      const stops = (effect: string, place?: Spot) =>
        interrupts(name, effect) && !(armoryEvent(effect) && (place || spot));
      this.effects.cut(this.audio, (effect, { at }) => stops(effect, at), 0.041);
      // A reload interrupts the one before it, never itself: its own mark is what lets its parts play.
      for (const pending of this.last.keys()) if (pending !== clock && stops(pending)) this.last.delete(pending);
    }
    if (isSting(name)) {
      // A mission's moment is told in its planet's own music, on the beat of it.
      const buffer = this.planets?.sting(name);
      const sample = { buffer: buffer!, gain, rate: 1, ...(spot && { at: spot }) };
      if (buffer) return this.admit(name, pan, sample, spot ? t : this.planets!.onBeat(t));
      const { standIn } = soundOf(name);
      return standIn ? this.fx(standIn, pan, gain, spot) : undefined;
    }
    // The kit builds a blade's sounds of several takes. A gun's are recordings.
    if (gun && !soundOf(name).recording) {
      const ticket = this.generation;
      const valid = () => !this.paused && ticket === this.generation && this.last.get(clock) === t;
      const emit = (sample: Sample, when: number, side: number) =>
        this.admit(name, side, { ...sample, gain: sample.gain * gain, ...(spot && { at: spot }) }, when);
      void this.kit.play(audio, this.load, name, t, pan, valid, emit).catch((error: unknown) => {
        if (valid()) this.failure = String(error);
      });
      return;
    }
    const [sound, offset] = this.contacts.next(name, MUSIC[this.target]?.room);
    const side = Math.max(-1, Math.min(1, (Number.isFinite(pan) ? pan : 0) + offset));
    this.schedule(clock, sound, side, t, gain, { ...(spot && { at: spot }), pace: rate }, film);
  }
  /** Plays the sheet's `sound` for the event `name`, whose clock it keeps; a gun's keeps its pitch at any `pace`. */
  private schedule(
    name: string,
    sound: string,
    side: number,
    t: number,
    gain: number,
    { pace = 1, ...more }: { at?: Spot; actor?: number; pace?: number } = {},
    film?: FoundryReport,
  ): void {
    const audio = this.audio;
    const bank = this.bank;
    const { rate = 1, rank = 0, takes } = soundOf(sound);
    const ids = takesOf(soundOf(sound));
    const id = this.takes.next(sound, ids);
    if (!audio || !bank || !id) return;
    const from = (sample: Sample) => ({
      ...sample,
      buffer: armoryEvent(sound) ? quickened(audio, sample.buffer, pace) : sample.buffer,
      rate: sample.rate * rate * (armoryEvent(sound) ? 1 : pace),
      route: (sample.route ?? sample.gain) * gain * gainOf(takes?.[ids.indexOf(id)] ?? 0),
      ...more,
    });
    const cached = bank.peek(id);
    if (cached) return this.admit(sound, side, from(cached), t, film);
    const ticket = this.generation;
    // No late bursts, interrupted calls, or effects from a skipped scene after a cold fetch.
    void bank
      .buffer(id)
      .then((sample) => {
        if (!sample || ticket !== this.generation || this.paused) return;
        if (!(film ? film.current() && audio.state === 'running' : this.last.get(name) === t)) return;
        // A late charge would teach the wrong moment to dodge.
        const flicker = name.startsWith('flicker');
        const grace = rank >= 5 && !flicker ? 0.46 : 0.12;
        if (audio.currentTime - t > grace) return;
        const when = Math.max(t, audio.currentTime + 0.002);
        this.admit(sound, side, flicker && when > t ? { ...from(sample), offset: when - t } : from(sample), when, film);
      })
      .catch((error: unknown) => {
        if (ticket === this.generation) this.failure = String(error);
      });
  }
  private admit(name: string, side: number, sample: EffectSample, t: number, film?: FoundryReport): void {
    if (!this.audio || !this.buses) return;
    const track = this.track ?? this.planets?.lead ?? null;
    this.effects.admit(this.audio, this.buses, this.current, track, name, side, sample, t, film);
  }
  /** Pauses the score, suspending its audio, or plays on. */
  pause(flag: boolean): void {
    if (flag === this.paused) return;
    this.paused = flag;
    if (!this.audio) return;
    if (flag) {
      this.seq++;
      this.generation++;
      // A quick pause and unpause can occur before suspend resolves.
      void this.audio
        .suspend()
        .then(() => {
          if (!this.paused) this.resume();
        })
        .catch(() => undefined);
    } else {
      this.resume();
      this.transition();
    }
  }
  /** These user gains survive a suspended context or a later first gesture.
   * A complete preference message resets absent buses to their original levels. */
  volume(level: number, speech = this.voiceLevel, mix: MixLevels = this.channels): void {
    this.channels = applyMix(this.buses, this.audio?.currentTime ?? 0, mix);
    if (Number.isFinite(speech)) {
      this.voiceLevel = Math.max(0, Math.min(1, speech));
      if (this.audio && this.buses) {
        this.buses.speech.gain.setTargetAtTime(this.voiceLevel, this.audio.currentTime, 0.015);
        this.focus.adjust(this.buses, this.audio.currentTime, this.voiceLevel);
      }
    }
    if (!Number.isFinite(level)) return;
    this.level = Math.max(0, Math.min(1, level));
    if (this.audio && this.buses) this.buses.master.gain.setTargetAtTime(this.level, this.audio.currentTime, 0.023);
  }
  /** What the score is doing now. */
  state(): ScoreState {
    return {
      target: this.target,
      current: this.current,
      location: this.place,
      decoded: this.bank?.count ?? 0,
      volume: this.level,
      paused: this.paused,
      context: this.audio?.state || 'locked',
      layers: this.track ? 1 : 0,
      effects: this.effects.active.size,
      error: this.failure,
    };
  }
  /** The last change of cue, settled once its loops play or it is given up. */
  ready(): Promise<void> {
    return Promise.all([this.pending, this.warming, this.planets?.settled()]).then(() => undefined);
  }
  private resume(): void {
    if (this.audio && this.audio.state !== 'running') void this.audio.resume().catch(() => undefined);
  }

  private transition(): void {
    const audio = this.audio,
      buses = this.buses,
      bank = this.bank;
    const name = this.target,
      cue = MUSIC[name],
      room = cue?.room;
    if (!audio || !buses || !bank || !room || this.paused || (name === this.current && !this.incomplete)) return;
    const ticket = ++this.seq;
    const silence = cue.plays === 'room' || this.played;
    const stillHere = () => ticket === this.seq && !this.paused;
    const repairing = name === this.current;
    this.retryCueAt = Infinity;
    this.incomplete = true;
    const errors: string[] = [];
    const read = async (key: string) => {
      try {
        const sample = await bank.buffer(key);
        if (!sample) throw Error('unmapped sound');
        return sample;
      } catch (error) {
        errors.push(key + ' ' + String(error));
        return undefined;
      }
    };
    // Asked again after a pause, a film's music still keeps to the first frame of its picture.
    const begin = (this.asked ??= audio.currentTime + 0.012);
    const planet = cue.mood && this.planets?.ready ? this.planets : null;
    // The planet's air is all there is to hear until its music is made; the album stands in for one that cannot be.
    const { piece, level } = cue.standIn ? MUSIC[cue.standIn]! : cue;
    const lead =
      silence || planet || (cue.mood && this.planets?.making) || !piece ? Promise.resolve(undefined) : read(piece);
    // The flight over Raum plays the open air the owner picked for it. Every other room keeps its v3 take.
    const bed = ROOMS[room]?.told
      ? Promise.resolve(undefined)
      : read(name === 'survey' ? SURVEY_ROOM : 'orbit.room.' + room);
    bank.ahead(name, this.current);
    // Warm the calls at the breach, before the gallery. A failed prefetch can retry at the encounter.
    if (cue.inside) void bank.buffer('orbit.flickerHurt').catch(() => undefined);

    // Let the room start independently if the base music is still decoding.
    // A short grace period keeps the normal cached order deterministic.
    const offline = 'startRendering' in audio;
    let started = false;
    const atmosphere = bed.then(async (sample) => {
      if (!stillHere()) return;
      // With a frozen clock both layers can be committed in order
      // without consuming any playback time.
      if (!started && offline) await lead;
      else if (!started) await shortly(lead);
      if (!stillHere()) return;
      const when = Math.max(begin, audio.currentTime + 0.003);
      if (sample) {
        if (sample.partial) errors.push('Using fallback ambience for ' + room);
        const bus = name === 'survey' && !sample.partial ? buses.roomTone : buses.roomBus;
        const roomLevel = (ROOMS[room]?.level ?? 0) + (cue.roomTrim ?? 0);
        this.room = blend(audio, this.room, sample, bus, gainOf(roomLevel), when, 1.08, 0);
        this.place = room;
      } else if (this.room && this.place !== room) {
        fadeOut(this.room, when, 0.64);
        this.room = null;
        this.place = '';
      }
      buses.wet.gain.setTargetAtTime(ROOMS[room]?.echo ?? 0, when, 0.12);
    });
    this.pending = (async () => {
      const music = await lead;
      if (!stillHere()) return;
      started = true;
      const earliest = audio.currentTime + 0.012;
      const { track, dying, epoch, current: from } = this;
      const change = changeTo(name, {
        ...{ from, epoch, earliest, begin, repairing, dying, sounding: !!track, silent: silence, planet: !!planet },
      });
      const { t, fade, phase, rise, opens } = change;
      this.epoch = change.epoch;
      // One fight's music at a time: what is left of the last goes as this one comes.
      if (cue.fight && dying && dying.gone > t) release(dying.loop, t, rise);
      if (cue.fight) this.dying = null;
      else if (track && epoch !== null && MUSIC[from]?.fight) this.dying = { loop: track, epoch, gone: t + fade };
      if (music && !this.played) {
        // The two passages play their phrase once. Every other cue repeats.
        const finish = cue.once ? this.finish : undefined;
        const how = { rise, opens, finish };
        let offset = 0;
        if (this.result && cue.returns && cue.beat) {
          // An earlier cut of this recording has different phrases. Start it at the top like a fresh boarding.
          const { length, sampleRate } = music.buffer;
          const bar = 4 * cue.beat * sampleRate;
          if (Math.abs(length - Math.round(cue.returns.bars * bar)) <= 1)
            offset = Math.round(cue.returns[this.result] * bar) / sampleRate;
          this.result = null;
          this.epoch -= offset;
        }
        this.track = blend(audio, track, music, buses.score, gainOf(level ?? 0), t, fade, phase + offset, how);
      } else if (this.track) {
        // Do not carry a boss theme into the aftermath when a file is missing.
        fadeOut(this.track, t, fade);
        this.track = null;
      }
      if (planet && cue.mood) planet.play(cue.mood, t, gainOf(cue.level ?? 0));
      else this.planets?.stop(fade);
      this.current = name;
      await atmosphere;
      if (!stillHere()) return;
      this.incomplete = errors.length > 0;
      this.failure = errors.join(', ');
      if (this.incomplete) this.retryCueAt = audio.currentTime + 1.5;
    })().catch((error: unknown) => {
      if (stillHere()) {
        this.failure = String(error);
        this.incomplete = true;
        this.retryCueAt = audio.currentTime + 1.5;
      }
    });
  }
}
