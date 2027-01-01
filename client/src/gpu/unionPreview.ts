import type { Frigate, Sigil } from '../../../shared/union/types.ts';
import { validPlacement } from '../../../shared/union/catalog.ts';
import type { UnionDraft } from '../platform/union.ts';
import { DistrictMesh } from './districtMesh.ts';
import { lens } from './raumPath.ts';
import { buildUnionDeck, type UnionDeck } from './unionDeck.ts';
import { furnish } from './unionProps.ts';

/** Preview only. Keep the last authoritative layout, collision and seating
 * intact until an edit is acknowledged. Hide the origin during a move. */
export class FittingPreview {
  private base: UnionDeck | undefined;
  private scene: UnionDeck | undefined;
  private hidden = 0;
  private key = '';
  private vertices = new Float32Array();
  clear() {
    this.base = this.scene = undefined;
    this.key = '';
  }
  compose(base: UnionDeck, ship: Frigate, sigil: Sigil, draft: UnionDraft) {
    const { kind, id, x, z, turn } = draft;
    const allowed = validPlacement(ship, x, z, turn, id);
    const hidden = allowed ? id : 0;
    if (this.base !== base || hidden !== this.hidden || !this.scene) {
      this.base = base;
      this.key = '';
      this.hidden = hidden;
      this.scene = !hidden
        ? base
        : buildUnionDeck(base.city, { ...ship, props: ship.props.filter((prop) => prop.id !== id) }, sigil);
    }
    const key = JSON.stringify(draft);
    if (this.key !== key) {
      const local = { ...base.city, blocks: [], lights: [] };
      const mesh = new DistrictMesh(local, 'north', () => [0, 0, 0, 0]);
      const color = allowed ? '#72dfcc' : '#ff6144';
      for (const side of [-1, 1]) {
        mesh.box(x * 2 + side * 0.958, 0.065, -z * 2, 0.035, 0.029, 1.95, color, 11);
        mesh.box(x * 2, 0.065, -z * 2 + side * 0.958, 1.95, 0.029, 0.035, color, 11);
      }
      if (allowed) furnish(mesh, { id, kind, x, z, turn, by: '' }, sigil, []);
      this.key = key;
      this.vertices = new Float32Array(mesh.finish());
    }
    // A diagonal sightline keeps the insignia in view at every quarter turn.
    // Frame the whole fitting between the title and prop rack, below the pendant lights.
    const tall = kind === 'banner' || kind === 'shelf' || kind === 'partition';
    const yaw = 0.72;
    const camera = tall
      ? lens([x * 2 - 3 * Math.sin(yaw), 4, z * 2 + 3 * Math.cos(yaw)], yaw, -0.76, 0, 1.5)
      : lens([x * 2, 3.7, z * 2 + 2.12], 0, -1.01, 0, 1.24);
    return { deck: this.scene, camera, vertices: this.vertices };
  }
}
