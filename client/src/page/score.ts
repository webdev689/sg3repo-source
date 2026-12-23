import { armoryEvent, ArmorySound } from './armorySound.ts';
import { watchReport, type FoundryReport } from './foundrySound.ts';
// The mission and the game share the page's context, mixer, studio masters and voice budget.
import type { BlurbLine, FallSound, MixLevels, RescueSound, ScoreCommand, Spot } from '../platform/messages.ts';
import { SpeechFocus, surge, blend, release, fadeIn, fadeOut, wire, link, gainOn, applyMix } from './scoreMixer.ts';
import type { Buses, Effect, Loop } from './scoreMixer.ts';
import { RescueMix, rescueClips } from './rescueMix.ts';
import { playSurvey } from './surveySound.ts';
import { AssaultSound } from './assaultSound.ts';
import { DialogueEffects } from './dialogueEffects.ts';
import { BlurbPlayer } from './blurb.ts';
import { place } from './placedSound.ts';
import { HomeScore } from './homeScore.ts';
import { fieldSound, FoleyBank } from './foley.ts';
import { AudioBank, fetchAudio, SURVEY_ROOM, type LoadAudio, type Sample } from './audioBank.ts';
import { effectGain } from './soundMeasure.ts';
import { gainOf, MUSIC, ROOMS, soundOf } from '../platform/soundSheet.ts';
import { Contacts, BAR, BEAT, MOST_VOICES, Wobble, floorPassed, interrupts, victim } from './scoreTables.ts';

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
  private foley: FoleyBank | null = null;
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
  private arrival: HomeScore | null = null;
  private epoch: number | null = null;
  private intensity: Loop | null = null;
  private lastAction = -Infinity;
  private current = '';
  private place = '';
  private seq = 0;
  private pending: Promise<void> = Promise.resolve();
  private failure = '';
  private retryCueAt = Infinity;
  private incomplete = false;
  private duckUntil = 0;
  private readonly kit = new ArmorySound();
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
        if (this.foley) this.aftermath('prepare');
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
    this.cut(() => true, 0.12);
    this.last.clear();
    if (this.track) release(this.track, this.audio.currentTime, action === 0 ? 1.2 : 0.6);
    if (this.room) release(this.room, this.audio.currentTime, 0.45);
    if (this.intensity) release(this.intensity, this.audio.currentTime, 0.34);
    this.track = this.room = this.intensity = null;
    this.epoch = null;
    this.lastAction = -Infinity;
    this.restoreMusic(this.audio.currentTime);
    this.arrival.play(action);
  }
  /** Changes to the cue `asked`. */
  cue(asked: string): void {
    if (!MUSIC[asked]) return;
    const name = this.heard(asked);
    if (name === this.target) {
      if (this.incomplete && Number.isFinite(this.retryCueAt)) this.transition();
      return;
    }
    if (name !== 'triage' && name !== 'signal') this.rescue(null);
    else if (this.audio) this.clips ??= rescueClips(this.audio, this.load);
    this.arrival?.stop();
    if (name === 'title' || name === 'identity' || (name === 'signal' && !MUSIC[this.target]?.inside)) {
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
    this.played = false;
    if (!threat && !relay) this.generation++;
    this.seq++;
    this.pending = Promise.resolve();
    this.retryCueAt = Infinity;
    // On a rapid return to the previous target, keep the pending-layer flag.
    // The interrupted transition may have installed only its lead so far.
    this.transition();
  }

  /** The cue heard for `asked`: itself, but a fight that leaves the area's music playing is the cue it broke into, or
   *  its area's where it broke into none of it. */
  private heard(asked: string): string {
    const { plays, area = asked } = MUSIC[asked]!;
    if (plays !== 'area') return asked;
    const [now, home] = [MUSIC[this.target], MUSIC[area]];
    const there = now && !now.fight && (now.inside ? home?.inside : now.room === home?.room);
    return there ? this.target : area;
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
    if (!cue) {
      this.cut((name) => fieldSound(name), 0.05);
      for (const name of this.last.keys()) if (fieldSound(name)) this.last.delete(name);
      this.foley = null;
      return;
    }
    const bank = (this.foley ??= new FoleyBank());
    const report = (error: unknown) => {
      if (this.foley === bank) this.failure = String(error);
    };
    if (cue === 'prepare') {
      void this.kit.prepare(this.load, this.audio).catch(report);
      if (this.audio) void bank.prepare(this.audio, this.load).catch(report);
      void this.bank?.buffer('orbit.strafe').catch(report);
      void this.bank?.buffer('orbit.panthers').catch(report);
      return;
    }
    const audio = this.audio;
    if (!audio || this.paused) return;
    const ticket = this.generation;
    this.cut((_name, actor) => actor === cue.actor, 0.018);
    void bank
      .hit(audio, this.load, cue)
      .then((sample) => {
        if (!sample || bank !== this.foley || ticket !== this.generation || this.paused) return;
        // A single explosion can finish an entire fire team in one tick. Do not sum
        // synchronized copies of a take. All shots still cancel their own old tails.
        let count = 0;
        for (const voice of this.active.values()) {
          if (voice.actor !== undefined && ++count >= 6) return;
          if (voice.src.buffer === sample.buffer && voice.start === sample.start) return;
        }
        this.admit('soldierFall', 0, { ...sample, at: cue.at }, audio.currentTime + 0.003);
      })
      .catch(report);
  }
  survey(cues: Extract<ScoreCommand, { kind: 'survey' }>['cues']): void {
    if (this.target === 'survey' && this.audio && this.buses && this.bank && !this.paused)
      playSurvey(this.audio, this.bank, this.buses.roomBus, this.active, cues);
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
    if (!film) {
      this.cut((effect) => interrupts(name, effect), 0.041);
      // A reload interrupts the one before it, never itself: its own mark is what lets its parts play.
      for (const pending of this.last.keys())
        if (pending !== name && interrupts(name, pending)) this.last.delete(pending);
    }
    if (armoryEvent(name)) {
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
    this.schedule(name, sound, side, t, gain, spot);
  }
  /** Plays the sheet's `sound` for the event `name`, whose clock it keeps. */
  private schedule(name: string, sound: string, side: number, t: number, gain: number, spot?: Spot): void {
    const audio = this.audio;
    const bank = this.bank;
    const { recording: id, rate = 1, rank = 0 } = soundOf(sound);
    if (!audio || !bank || !id) return;
    const from = (sample: Sample) => ({
      ...sample,
      rate: sample.rate * rate,
      route: (sample.route ?? sample.gain) * gain,
      ...(spot && { at: spot }),
    });
    const cached = bank.peek(id);
    if (cached) return this.admit(sound, side, from(cached), t);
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
        this.admit(sound, side, flicker && when > t ? { ...from(sample), offset: when - t } : from(sample), when);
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
    const bus =
      name === 'dorsetShot'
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
    if (soundOf(name).lifts) {
      this.lastAction = t;
      surge(this.current, this.track, this.intensity, t);
    }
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
      layers: this.intensity ? 2 : this.track ? 1 : 0,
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
    // Two passages play a phrase of their own once. A fight's drums belong to the fight's own piece.
    const phrase = cue.once && cue.piece;
    const silence = cue.plays === 'room' || this.played;
    const combat = cue.fight && !cue.piece && !silence;
    const id = 'orbit.score.' + name;
    const stillHere = () => ticket === this.seq && !this.paused;
    const repairing = name === this.current;
    this.retryCueAt = Infinity;
    this.incomplete = true;
    const errors: string[] = [];
    // `optional`: a layer the mix may leave empty, as a battle loop does a percussion it lacks.
    const read = async (key: string, optional = false) => {
      try {
        const sample = await bank.buffer(key);
        if (!sample && !optional) throw Error('unmapped sound');
        return sample;
      } catch (error) {
        errors.push(key + ' ' + String(error));
        return undefined;
      }
    };
    const begin = audio.currentTime + 0.012;
    const lead = silence ? Promise.resolve(undefined) : read(cue.piece ?? id + '.0');
    // The flight over Raum plays the studio's outdoor loop. Every other room keeps its v3 take.
    const bed = read(name === 'survey' ? SURVEY_ROOM : 'orbit.room.' + room);
    bank.ahead(name);
    const percussion = combat ? read(id + '.1', true) : Promise.resolve(undefined);
    // Warm the calls at the breach, before the gallery. A failed prefetch can retry at the encounter.
    if (cue.inside) void bank.buffer('orbit.flickerCharge').catch(() => undefined);

    // Let the room start independently if the base music is still decoding.
    // A short grace period keeps the normal cached order deterministic.
    const offline = 'startRendering' in audio;
    let started = false;
    const atmosphere = bed.then(async (sample) => {
      if (!stillHere()) return;
      // With a frozen clock all three layers can be committed in order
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
      // The opening's two cuts keep to its picture. Every other waits for the next beat of the music it ends, so none
      // is cut short, and the sky's theme, starting over after a skirmish, for the battle's next bar line.
      const film = name === 'survey' || name === 'wreck';
      const cut = !repairing && (film || ['release', 'sky', 'title', 'bulwark', 'arrival', 'vessel'].includes(name));
      const wait = !cut || film ? 0 : name === 'sky' && this.current === 'siege' ? BAR : BEAT;
      if (this.epoch !== null && wait) this.epoch += Math.ceil((earliest - this.epoch) / wait) * wait;
      else if (this.epoch === null || cut) this.epoch = earliest;
      // A passage's piece plays from its first bar, so it waits for the bar line of the music it follows.
      const steps = phrase && this.track ? 1 / BAR : 5;
      const phase = cut ? 0 : Math.ceil((earliest - this.epoch) * steps) / steps;
      const t = this.epoch + phase;
      const fade = cue.fade ?? (silence ? 1.6 : 0.55);
      if (music && !this.played) {
        // The flight over Raum and the two passages play their phrase once. Every other cue repeats.
        const finish = cue.once ? this.finish : undefined;
        this.track = blend(audio, this.track, music, buses.score, gainOf(cue.level ?? 0), t, fade, phase, finish);
      } else if (this.track) {
        // Do not carry a boss theme into the aftermath when a file is missing.
        fadeOut(this.track, t, fade);
        this.track = null;
      }
      if (this.intensity && !repairing) {
        fadeOut(this.intensity, t, Math.min(fade, 0.58));
        this.intensity = null;
      }
      this.current = name;
      await Promise.all([
        atmosphere,
        percussion.then(async (sample) => {
          if (offline) await atmosphere;
          if (!stillHere()) return;
          if (!sample || !music) {
            if (this.intensity) {
              fadeOut(this.intensity, audio.currentTime, 0.45);
              this.intensity = null;
            }
            return;
          }
          const when = Math.max(t, audio.currentTime + 0.003);
          const offset = phase + (when - t);
          this.intensity = blend(audio, this.intensity, sample, buses.score, 0.35, when, fade, offset);
          const level = this.intensity.gain.gain;
          if (when - this.lastAction < 1.6) level.setTargetAtTime(0.46 * sample.gain, when + fade, 0.12);
          level.setTargetAtTime(0.075 * sample.gain, when + fade + 1.85, 0.82);
        }),
      ]);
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
