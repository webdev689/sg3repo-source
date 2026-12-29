// Movement, interactions and the room still use the commander’s feet. Only the lens orbits.
import { courtHeight, seatedAt, type Seat } from '../gpu/courtAnnex.ts';
import type { CourtFigure } from '../gpu/courtFigures.ts';
import type { City } from '../gpu/raumData.ts';
import { lens, type View } from '../gpu/raumPath.ts';
import { rig } from '../mission/crew/atlas.ts';
import { deckBlocks, type Aboard, type Camera } from '../mission/keel/keel.ts';
import type { Gaps } from '../mission/keel/pressureDoors.ts';
import { deckClearance } from '../mission/scene/cameraClearance.ts';
import type { MissionState } from '../rules/mission.ts';
import { commanderCard, type CommanderPose } from './courtActors.ts';
import { CommanderLens, courtClearance, type Clearance, type Eye } from './commanderLens.ts';
import type { HomeFrame } from './homeInput.ts';
import type { Shell } from './shell.ts';
import { commandDeck } from './vesselAccess.ts';

type Place = 'deck' | 'court';
type Shot = { camera: Camera; figure: CourtFigure; yaw: number };
type DeckShot = { deckCamera?: Camera; aboard: Aboard | undefined };

function travelYaw(deltaX: number, deltaZ: number) {
  return Math.hypot(deltaX, deltaZ) > 0.0001 ? Math.atan2(deltaX, -deltaZ) : undefined;
}

/** One choice per game, shared by the two places the player walks as their commander. */
export class CommanderView {
  third = true;
  private card?: ReturnType<typeof commanderCard>;
  private previous: { place: Place; x: number; z: number; time: number; yaw: number; seated: boolean } | undefined;
  private moved = -Infinity;
  private readonly lens = new CommanderLens();
  private stride = 0;

  reset() {
    this.third = true;
    this.previous = undefined;
  }

  toggle() {
    this.third = !this.third;
    this.previous = undefined;
  }

  /** A Company sees the same body heading while its owner looks around on the spot. */
  onDeck(player: Pick<Eye, 'x' | 'z' | 'yaw'>, yaw = player.yaw) {
    const { x, z } = player;
    const last = this.previous;
    if (this.third && last?.place === 'deck' && Math.hypot(x - last.x, z - last.z) <= 2)
      yaw = travelYaw(x - last.x, z - last.z) ?? last.yaw;
    return { x, z, yaw };
  }

  /** While still, look around the body. Start walking in the direction of actual travel,
   * including strafing and sliding along a surface. Keep the pose between simulation ticks. */
  private follow(
    place: Place,
    eye: Eye,
    time: number,
    steady: boolean,
    pose: CommanderPose,
    clearance: Clearance,
  ): Shot | undefined {
    if (!this.third || !rig || !pose.look) {
      this.previous = undefined;
      return;
    }
    const { x, z, yaw } = eye;
    const seated = pose.gesture === 'sit';
    const last = this.previous;
    const dt = last && last.place === place ? time - last.time : Infinity;
    const distance = last ? Math.hypot(x - last.x, z - last.z) : 0;
    const reset = !last || dt < 0 || dt > 0.5 || distance > 2 || seated !== last.seated;
    let heading = yaw;
    if (reset) {
      this.moved = -Infinity;
      this.stride = 0;
    } else {
      const moving = travelYaw(x - last.x, z - last.z);
      if (moving !== undefined) {
        this.moved = time;
        this.stride += distance;
      }
      heading = moving ?? last.yaw;
    }
    if (pose.yaw !== undefined) heading = pose.yaw;
    if (pose.gesture && pose.gesture !== 'idle') this.moved = -Infinity;
    this.previous = { place, x, z, yaw: heading, time, seated };
    const camera = this.lens.place(eye, pose.ground ?? 0, seated, clearance, dt, steady, reset);
    if (!camera) return;
    this.card ??= commanderCard();
    const walking = time - this.moved < 0.075;
    const figure = this.card('local/commander', { ...pose, yaw: heading, walking, distance: this.stride }, time, [
      camera.x,
      camera.y,
      camera.z,
    ]);
    return { camera, figure, yaw: heading };
  }

  /** Both the bridge and its chart start with the same cast and lens. Leave the Court's history alone. */
  bridge(shell: Shell, gaps: Gaps, aboard: Aboard | undefined): DeckShot {
    const run = shell.run;
    if (!aboard || !run) {
      if (this.previous?.place === 'deck') this.previous = undefined;
      return { aboard };
    }
    return this.deck(run, { ...run.p, ...shell.facing() }, gaps, aboard, shell.prefs.steady);
  }

  deck(run: MissionState, player: Eye, gaps: Gaps, aboard: Aboard | undefined, steady: boolean): DeckShot {
    if (!commandDeck(run) || !aboard) {
      this.previous = undefined;
      return { aboard };
    }
    const { x, z } = player;
    const shot = this.follow(
      'deck',
      player,
      run.age,
      steady,
      { x, z, look: run.profile.look, sprint: run.sprint },
      (from, to) => deckClearance(from, to, deckBlocks(), gaps),
    );
    if (!shot) return { aboard };
    return {
      deckCamera: shot.camera,
      aboard(camera, aspect) {
        const others = aboard(camera, aspect);
        // The galaxy chart borrows this pass as it moves past the shoulder to the glass.
        const deltaX = x - camera.x,
          deltaZ = z - camera.z;
        if (deltaX * Math.sin(camera.yaw) - deltaZ * Math.cos(camera.yaw) < 1.07) return others;
        return { ...others, figures: [shot.figure, ...others.figures] };
      },
    };
  }

  court(
    player: Omit<Eye, 'y'> & { bob: number },
    frame: HomeFrame,
    seat: Seat | undefined,
    gesture: HomeFrame['gesture'],
    began: number,
    city: City,
    sight: City['blocks'],
    aspect: number,
  ): { cam: View; figure?: CourtFigure; yaw: number } {
    const { yaw, pitch, bob } = player;
    const { x, z } = seat ? seatedAt(seat) : player;
    const ground = courtHeight(x, z);
    const y = ground + (seat ? 1.16 : 1.65) + (frame.steady ? 0 : Math.sin(bob) * 0.027);
    const shot = this.follow(
      'court',
      { x, y, z, yaw, pitch },
      frame.time,
      frame.steady,
      {
        x,
        z,
        ground,
        look: frame.look,
        sprint: frame.sprint,
        ...(seat ? { gesture: 'sit', yaw: seat.yaw } : gesture && { gesture, gestureAge: frame.time - began }),
      },
      (from, to) => courtClearance(from, to, city.blocks, sight, !!seat),
    );
    const fov = 2 * Math.atan(Math.tan((shot?.camera.fov ?? 1.095) / 2) * Math.min(1, Math.max(0.62, aspect)));
    if (!shot) {
      const heading = this.previous?.place === 'court' ? this.previous.yaw : yaw;
      return { cam: lens([x, y, z], yaw, pitch, 0, fov), yaw: seat?.yaw ?? heading };
    }
    const camera = shot.camera;
    const cam = lens([camera.x, camera.y, camera.z], camera.yaw, camera.pitch, 0, fov);
    return { cam, figure: shot.figure, yaw: shot.yaw };
  }
}
