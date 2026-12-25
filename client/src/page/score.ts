import { armoryEvent, ArmorySound } from './armorySound.ts';
import { watchReport, type FoundryReport } from './foundrySound.ts';
// The mission and the game share the page's context, mixer, studio masters and voice budget.
import type { BlurbLine, MixLevels, ScoreCommand, Spot } from '../platform/messages.ts';
import type { FallSound, RescueSound } from '../platform/soundSaid.ts';
import { SpeechFocus, surge, blend, release, fadeIn, fadeOut, wire, link, gainOn, applyMix } from './scoreMixer.ts';
import type { Buses, Effect, Loop } from './scoreMixer.ts';
import { RescueMix, rescueClips } from './rescueMix.ts';
import { playSurvey } from './surveySound.ts';
import { AssaultSound } from './assaultSound.ts';
import { DialogueEffects } from './dialogueEffects.ts';
import { BlurbPlayer } from './blurb.ts';
import { place } from './placedSound.ts';
import { HeldSounds } from './heldSound.ts';
import { StrikeSounds } from './strikeSound.ts';
import type { HeldSound, StrikeSound } from '../platform/strikeSounds.ts';
import { HomeScore } from './homeScore.ts';
import { AudioBank, fetchAudio, SURVEY_ROOM, type LoadAudio, type Sample } from './audioBank.ts';
import { effectGain } from './soundMeasure.ts';
import { gainOf, MUSIC, ROOMS, soundOf, takesOf } from '../platform/soundSheet.ts';
import { UtilitySound } from './utilitySound.ts';
import { Contacts, BAR, BEAT, MOST_VOICES, Takes, Wobble, floorPassed, interrupts, victim } from './scoreTables.ts';

/** The hostile patrol, Panthers and airstrike, which fade out on a field reset. The player's shots and reload travel
 *  on separate effect clocks. */
const rifles = ['crimsonShot', 'jovianShot', 'saturnianShot', 'dorsetShot'];
const fieldSound = (effect: string) =>
  rifles.includes(effect) || ['dorsetReload', 'soldierFall', 'strafe', 'panthers'].includes(effect);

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
  private readonly active = new Map<AudioBufferSourceNode, Effect>();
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
  private readonly wobble = new Wobble();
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
  private current = '';
  private place = '';
  private seq = 0;
  private pending: Promise<void> = Promise.resolve();
  private failure = '';
  private retryCueAt = Infinity;
  private incomplete = false;
  private duckUntil = 0;
  private readonly kit = new ArmorySound();
  private readonly lasting = new HeldSounds();
  private strikes: StrikeSounds | null = null;
  private tools: UtilitySound | null = null;
  private readonly load: LoadAudio;

  constructor(load: LoadAudio = fetchAudio) {
    this.load = load;
  }
  /** Plays on `audio`, the page's one context, from the player's first key or press: the buses made and the banks
   *  fetched the first time, and the audio woken unless the score is paused. */
  unlock(audio: ScoreAudio): void {
    if (!this.audio) {
      this.audio = audio;
      try {
        this.buses = wire(audio, this.level, this.voiceLevel, this.channels);
        this.speaker = new BlurbPlayer(audio, this.buses.speech);
        this.bank = new AudioBank(audio, this.load, true);
        if (this.fielded) this.aftermath('prepare');
        this.dialogue = new DialogueEffects(audio, this.buses.dry, this.bank, this.load);
        this.transition();
        this.warming = this.bank.warm().catch((error: unknown) => {
          this.failure = String(error);
        });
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
    if (action === 'prepare') {
      void this.arrival.prepare().catch((error: unknown) => console.warn('Raum prefetch failed', error));
      return;
    }
    if (action === 'transmit') return this.arrival.transmit();
    // Preloading can overlap Venn. Only the cut to flight, a seek or leaving the court ends a line.
    this.blurb(null, 0);
    if (action === 'stop') return this.arrival.stop();
    this.seq++;
    this.target = this.current = this.place = '';
    this.incomplete = false;
    this.retryCueAt = Infinity;
    this.pending = Promise.resolve();
    this.generation++;
    this.strike(null);
    this.cut(() => true, 0.12);
    this.last.clear();
    if (this.track) release(this.track, this.audio.currentTime, action === 0 ? 1.2 : 0.6);
    if (this.room) release(this.room, this.audio.currentTime, 0.45);
    this.track = this.room = null;
    this.epoch = null;
    this.restoreMusic(this.audio.currentTime);
    this.arrival.play(action);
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
      if (this.audio && this.duckUntil > this.audio.currentTime) this.restoreMusic(this.audio.currentTime);
      this.cut((effect) => !['click', 'buzz', 'comm'].includes(effect), 0.084);
      this.last.clear();
    }
    if (this.target === 'survey') this.cut((effect) => effect.startsWith('survey.'), 0.11);
    // The threat detector changes the musical state of the same encounter.
    // A pending door impact or first shot still belongs to that encounter.
    const threat = MUSIC[this.target]?.inside && MUSIC[name]?.inside;
    const relay = (this.target === 'sky' && name === 'siege') || (this.target === 'siege' && name === 'sky');
    this.target = name;
    this.asked = null;
    this.played = false;
    if (!threat && !relay) this.generation++;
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
      this.cut((name) => fieldSound(name), 0.05);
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
    this.cut((_name, actor) => actor === cue.actor, 0.018);
    const when = this.audio.currentTime + 0.003;
    const falling = [...this.active.values()].filter(({ actor }) => actor !== undefined).length;
    if (falling < 6 && floorPassed(this.last, 'soldierFall', when))
      this.schedule('soldierFall', 'soldierFall', 0, when, cue.gain, { at: cue.at, actor: cue.actor });
  }
  survey(cues: Extract<ScoreCommand, { kind: 'survey' }>['cues']): void {
    if (this.target === 'survey' && this.audio && this.buses && this.bank && !this.paused)
      playSurvey(this.audio, this.bank, this.buses.roomBus, this.active, cues);
  }
  /** What goes on now: engines, the road, the Axis. */
  held(sounds: readonly HeldSound[]): void {
    if (this.audio && this.buses && this.bank && !this.paused)
      this.lasting.follow(this.audio, this.bank, this.buses.motors, sounds);
  }
  /** A commander's strike: a sound of it, all of them readied, or none any more. */
  strike(sound: StrikeSound | 'prepare' | null): void {
    if (!sound) return this.strikes?.hush();
    if (!this.audio || !this.buses || !this.bank) return;
    this.strikes ??= new StrikeSounds(this.audio, this.buses, this.bank);
    if (sound === 'prepare')
      void this.strikes.prepare().catch((error: unknown) => {
        this.failure = String(error);
      });
    else if (!this.paused) this.strikes.play(sound);
  }
  /** Keep both stereo takes on the clock through the last frame of Fletcher's pass. */
  panthers(offset: number | null, pan: number, rear = false): void {
    if (offset === null) return this.cut((effect) => effect === 'panthers' || effect === 'strafe', 0.054);
    if (!this.bank || !this.audio || this.paused || !Number.isFinite(offset) || offset < 0) return;
    this.assault.follow(this.audio, this.bank, this.active, offset, pan, rear, (name, side, sample, when) =>
      this.admit(name, side, sample, when),
    );
  }
  private cut(matches: (effect: string, actor: number | undefined) => boolean, fade: number): void {
    if (!this.audio) return;
    for (const [src, voice] of this.active) {
      if (!matches(voice.effect, voice.actor)) continue;
      release(voice, this.audio.currentTime + 0.002, fade);
      this.active.delete(src);
    }
  }
  /** Plays the effect `name` at `pan`, from -1, left, to 1, at `gain` times its level where it sounds from far off,
   *  or from `at` in the world; `awakeCut` cuts the awakening and the roar short, and `holdCut` a hold let go. */
  // eslint-disable-next-line id-length -- The Hollow Orbit's own name for it, `Score.fx`.
  fx(name: string, pan = 0, gain = 1, spot?: Spot, film?: FoundryReport): void {
    const audio = this.audio;
    const buses = this.buses;
    if (!audio || !buses || !this.bank) return;
    const t = audio.currentTime + 0.004;
    if (name === 'awakeCut') {
      this.generation++;
      this.cut((effect) => effect === 'awakening' || effect === 'roar', 0.092);
      this.last.delete('awakening');
      this.last.delete('roar');
      this.restoreMusic(t);
      return;
    }
    if (name === 'holdCut') return this.cut((effect) => effect === 'court.hold', 0.05);
    if (this.paused || (!film && !floorPassed(this.last, name, t))) return;
    if (name === 'utility.start' || name === 'utility.stop') {
      this.tools ??= new UtilitySound(audio, buses, this.load);
      return void this.tools.trigger(name === 'utility.start' ? 'start' : 'stop').catch((error: unknown) => {
        this.failure = String(error);
      });
    }
    if (!film) {
      this.cut((effect) => interrupts(name, effect), 0.041);
      // A reload interrupts the one before it, never itself: its own mark is what lets its parts play.
      for (const pending of this.last.keys())
        if (pending !== name && interrupts(name, pending)) this.last.delete(pending);
    }
    // The kit builds a gun's sounds of several takes, but one with a recording of its own plays that.
    if (armoryEvent(name) && !soundOf(name).recording) {
      const ticket = this.generation;
      const current = () => (film ? film.current() && audio.state === 'running' : this.last.get(name) === t);
      const valid = () => !this.paused && ticket === this.generation && current();
      void this.kit
        .play(audio, this.load, name, t, pan, valid, (sample, when, side) => this.admit(name, side, sample, when, film))
        .catch((error: unknown) => {
          if (valid()) this.failure = String(error);
        });
      return;
    }
    const [sound, offset] = this.contacts.next(name, MUSIC[this.target]?.room);
    const side = Math.max(-1, Math.min(1, (Number.isFinite(pan) ? pan : 0) + offset));
    this.schedule(name, sound, side, t, gain, { ...(spot && { at: spot }) }, film);
  }
  /** Plays the sheet's `sound` for the event `name`, whose clock it keeps. */
  private schedule(
    name: string,
    sound: string,
    side: number,
    t: number,
    gain: number,
    more: { at?: Spot; actor?: number } = {},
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
      rate: sample.rate * rate,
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
        if (!sample || ticket !== this.generation || this.paused || this.last.get(name) !== t) return;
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
  private admit(
    name: string,
    side: number,
    sample: Sample & { actor?: number; offset?: number; start?: number; at?: Spot },
    t: number,
    film?: FoundryReport,
  ): void {
    const audio = this.audio;
    const buses = this.buses;
    if (!audio || !buses) return;
    // Keep the Fletcher pass and staged Bulwark collapse intact when many
    // contacts land in a single video frame. Choose the oldest lowest rank.
    if (this.active.size >= MOST_VOICES) {
      const oldest = victim(
        Array.from(this.active, ([src, voice]) => [src, voice.effect] as const),
        name,
      );
      const voice = oldest && this.active.get(oldest);
      if (!oldest || !voice) return;
      release(voice, t, 0.013);
      this.active.delete(oldest);
    }
    const bus = rifles.includes(name)
      ? buses.rifles
      : name === 'panthers'
        ? buses.motors
        : fieldSound(name)
          ? buses.field
          : buses.dry;
    const gain = gainOn(audio, effectGain(name, sample), bus);
    const panner = link(place(audio, name, side, t, sample.at), gain);
    const src = link(audio.createBufferSource(), panner);
    src.buffer = sample.buffer;
    src.playbackRate.value = sample.rate * (1 + (this.wobble.next() - 0.5) * 2 * (soundOf(name).stray ?? 0));
    const actor = sample.actor;
    const start = sample.start ?? t - (sample.offset ?? 0);
    this.active.set(src, { src, gain, effect: name, pan: panner.pan, start, ...(actor !== undefined && { actor }) });
    if ((name === 'panthers' || name === 'strafe') && sample.offset) fadeIn(gain, t);
    if (soundOf(name).lifts) surge(this.current, this.track, t);
    const ducked = (soundOf(name).ducks ?? 0) - (name === 'strafe' ? (sample.offset ?? 0) : 0);
    if (ducked > 0) {
      const param = buses.score.gain;
      param.cancelScheduledValues(t);
      param.setTargetAtTime(0.57, t, 0.055);
      this.duckUntil = Math.max(this.duckUntil, t + ducked);
      param.setTargetAtTime(1, this.duckUntil, 0.34);
    }
    const detach = film && watchReport(film.signal, src, this.active);
    src.onended = () => {
      detach?.();
      src.disconnect();
      panner.disconnect();
      gain.disconnect();
      this.active.delete(src);
    };
    src.start(t, sample.offset ?? 0);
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
      effects: this.active.size,
      error: this.failure,
    };
  }
  /** The last change of cue, settled once its loops play or it is given up. */
  ready(): Promise<void> {
    return Promise.all([this.pending, this.warming]).then(() => undefined);
  }
  private resume(): void {
    if (this.audio && this.audio.state !== 'running') void this.audio.resume().catch(() => undefined);
  }

  private restoreMusic(t: number): void {
    this.duckUntil = t;
    const param = this.buses?.score.gain;
    param?.cancelScheduledValues(t);
    param?.setTargetAtTime(1, t, 0.12);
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
    const lead = silence || !cue.piece ? Promise.resolve(undefined) : read(cue.piece);
    // The flight over Raum plays the studio's outdoor loop. Every other room keeps its v3 take.
    const bed = read(name === 'survey' ? SURVEY_ROOM : 'orbit.room.' + room);
    bank.ahead(name);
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
      else if (!started)
        await Promise.race([
          lead,
          new Promise<void>((resolve) => {
            const timer = setTimeout(resolve, 45);
            void lead.then(() => clearTimeout(timer));
          }),
        ]);
      if (!stillHere()) return;
      const when = Math.max(begin, audio.currentTime + 0.003);
      if (sample) {
        if (sample.partial) errors.push('Using fallback ambience for ' + room);
        const bus = name === 'survey' && !sample.partial ? buses.roomTone : buses.roomBus;
        this.room = blend(audio, this.room, sample, bus, gainOf(ROOMS[room]?.level ?? 0), when, 1.08, 0);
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
      // The sky's theme, starting over after a skirmish, waits for the battle's next bar line.
      const starts = repairing ? undefined : name === 'sky' && this.current === 'siege' ? 'bar' : cue.starts;
      const cut = starts !== undefined;
      const beat = MUSIC[this.current]?.beat ?? BEAT;
      const wait = starts === 'bar' ? 4 * beat : starts === 'beat' ? beat : 0;
      if (this.epoch !== null && wait) this.epoch += Math.ceil((earliest - this.epoch) / wait) * wait;
      // A film's piece that comes late joins its picture where it has got to.
      else if (this.epoch === null || cut) this.epoch = starts === 'film' ? begin : earliest;
      // A passage's piece plays from its first bar, so it waits for the bar line of the music it follows.
      const steps = cue.once && this.track ? 1 / BAR : 5;
      const phase = cut ? Math.max(0, earliest - this.epoch) : Math.ceil((earliest - this.epoch) * steps) / steps;
      const t = this.epoch + phase;
      const fade = cue.fade ?? (silence ? 1.6 : 0.55);
      if (music && !this.played) {
        // The two passages play their phrase once. Every other cue repeats.
        const finish = cue.once ? this.finish : undefined;
        const [level, rise] = [gainOf(cue.level ?? 0), cue.whole ? 0.02 : fade];
        this.track = blend(audio, this.track, music, buses.score, level, t, fade, phase, { rise, finish });
      } else if (this.track) {
        // Do not carry a boss theme into the aftermath when a file is missing.
        fadeOut(this.track, t, fade);
        this.track = null;
      }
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
