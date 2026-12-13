// The rifle, semi-automatic: one shot a click. As No Shores' chain gun runs its pellets' frames round, each shot's
// first frames (the shot leaving, then its flicker) run round after the last's while clicks keep coming, and the rest
// settle once they stop. Its magazine changes as the last round goes, or on the reload key, over the reload's frames.
// The shot kicks the first person's view up on a spring.

/** How the rifle handles: frames a second, the reload's seconds, the frame the shot leaves on and the kick in design
 *  pixels (No Shores' chain gun's numbers); the frames from it that run round while clicks keep coming, one shot a
 *  round; and the reload's frames. */
export const FEEL = { fps: 12, reload: 1.9, hitFrame: 1, kick: 2.5, round: 2, change: 10 } as const;
/** The shot's frames until the first person's index gives its own: the forge draws six, at rest, the shot, its
 *  flicker and three settling. */
export const DRAWN_FRAMES = 6;
/** The rounds a magazine holds. A placeholder, not game design: the owner has not said; the chain gun's ball. */
export const PLACEHOLDER_ROUNDS = 12;
/** A click the frames are a tick behind is still the next round's. */
const SLACK = 0.03;

type State = 'idle' | 'firing' | 'reloading';

export class Rifle {
  /** The shot's frame the first person shows, 0 at rest; and how many there are, as the forge draws them. */
  frame = 0;
  frames = DRAWN_FRAMES;
  private state: State = 'idle';
  private clock = 0;
  /** Rounds fired in this run of shots, of them seen leaving, and gone from the magazine; and whether the reload key
   *  asked for a change as the shot under way settles. */
  private fed = 0;
  private left = 0;
  private spent = 0;
  private asked = false;

  /** Its shot's frames are playing. */
  get firing(): boolean {
    return this.state === 'firing';
  }

  /** At rest and loaded: a held button fires again now, as No Shores' held fire does for a gun of one shot. */
  get ready(): boolean {
    return this.state === 'idle';
  }

  /** How far through the reload, 0 to 1, or null outside it. */
  get reloading(): number | null {
    return this.state === 'reloading' ? Math.min(1, this.clock / FEEL.reload) : null;
  }

  /** The reload's frame, of `FEEL.change`, or null outside it. */
  get changeFrame(): number | null {
    const share = this.reloading;
    return share === null ? null : Math.min(FEEL.change - 1, Math.floor(share * FEEL.change));
  }

  /** The rounds left in the magazine, as its counter shows them: a new magazine's once its change is done. */
  get rounds(): number {
    return PLACEHOLDER_ROUNDS - this.spent;
  }

  /** A click: true when it fires a round, false while the last round's frames or a reload hold it. */
  fire(): boolean {
    if (this.state === 'firing') {
      const shows = (FEEL.hitFrame + this.fed * FEEL.round) / FEEL.fps;
      if (this.asked || this.spent >= PLACEHOLDER_ROUNDS || this.clock + SLACK < shows - FEEL.hitFrame / FEEL.fps)
        return false;
      this.clock = Math.min(this.clock, shows);
      [this.fed, this.spent] = [this.fed + 1, this.spent + 1];
      return true;
    }
    if (this.state !== 'idle') return false;
    [this.state, this.frame, this.clock] = ['firing', FEEL.hitFrame, FEEL.hitFrame / FEEL.fps];
    [this.fed, this.left, this.spent] = [1, 0, this.spent + 1];
    return true;
  }

  /** The reload key: a magazine with a round gone changes, now or as the shot under way settles. */
  reload(): void {
    if (this.spent === 0) return;
    if (this.state === 'firing') this.asked = true;
    else if (this.state === 'idle') [this.state, this.clock] = ['reloading', 0];
  }

  /** Moves the rifle on by `seconds`. Answers whether a round's shot showed. */
  step(seconds: number): boolean {
    this.clock += Math.max(0, seconds);
    if (this.state === 'reloading') {
      if (this.clock >= FEEL.reload) [this.state, this.clock, this.spent] = ['idle', 0, 0];
      return false;
    }
    if (this.state !== 'firing') return false;
    const { hitFrame, fps, round } = FEEL;
    const reached = Math.floor(this.clock * fps + 1e-9);
    const fired = this.fed * round;
    let shot = false;
    if (this.left < this.fed && reached >= hitFrame + this.left * round) [this.left, shot] = [this.left + 1, true];
    const past = reached - hitFrame;
    const frame = past < 0 ? reached : past < fired ? hitFrame + (past % round) : hitFrame + round + past - fired;
    if (frame < this.frames) this.frame = frame;
    else {
      const change = this.asked || this.spent >= PLACEHOLDER_ROUNDS;
      [this.state, this.clock, this.frame, this.asked] = [change ? 'reloading' : 'idle', 0, 0, false];
    }
    return shot;
  }
}

/** The spring of a shot's kick: how stiff and how damped, and the longest step it is moved over. */
const SPRING = { stiff: 400, damp: 36, step: 0.004 } as const;

/** A shot's kick: the view's pictures up by the kick as the shot leaves, riding back down; a second kick stacks. */
export class Recoil {
  private rise = 0;
  private speed = 0;

  punch(amount: number): void {
    this.rise += amount;
  }

  /** The rise in design pixels after `seconds`. */
  step(seconds: number): number {
    const tick = Math.max(0, seconds);
    const count = Math.max(1, Math.ceil(tick / SPRING.step));
    for (let index = 0; index < count; index++) {
      this.speed += (-SPRING.stiff * this.rise - SPRING.damp * this.speed) * (tick / count);
      this.rise += this.speed * (tick / count);
    }
    return this.rise;
  }
}

/** The third person's rifle shot, the forge's frames by the first person's six: aimed, the shot and its kick going
 *  round while clicks keep coming, settled, then aimed again. */
export const SHOT_FRAMES = [1, 2, 3, 4, 4, 1] as const;
