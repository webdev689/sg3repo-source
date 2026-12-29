import type { View, V } from './raumPath.ts';

export function courtTan(view: View, aspect: number) {
  return Math.tan(view.fov * 0.5) * Math.max(1, 16 / 9 / aspect);
}

/** The same five clip planes as the reversed-depth camera. Project each upright sprite's
 * horizontal radius and vertical half-height onto each plane to keep partial edge views. */
export function courtFrustum(view: View, aspect: number) {
  const { eye, front, right, up } = view;
  const tan = courtTan(view, aspect);
  function plane(axis: V, scale: number, sign: number, minimum = 0) {
    const x = front[0] * scale + axis[0] * sign;
    const y = front[1] * scale + axis[1] * sign;
    const z = front[2] * scale + axis[2] * sign;
    return { x, y, z, minimum, horizontal: Math.hypot(x, z), vertical: Math.abs(y) };
  }
  const planes = [
    plane(front, 1, 0, 0.09),
    plane(right, tan * aspect, 1),
    plane(right, tan * aspect, -1),
    plane(up, tan, 1),
    plane(up, tan, -1),
  ];
  return (x: number, y: number, z: number, radius: number, halfHeight: number, facingEye = false) => {
    x -= eye[0];
    y -= eye[1];
    z -= eye[2];
    // A commander is a flat card that turns toward the eye. For plants and particles use
    // conservative cylindrical bounds to keep moving tips and glows at the edge of the screen.
    const extent = facingEye ? radius / Math.max(0.001, Math.hypot(x, z)) : 0;
    for (const side of planes) {
      const width = facingEye ? Math.abs(side.x * z - side.z * x) * extent : side.horizontal * radius;
      if (side.x * x + side.y * y + side.z * z < side.minimum - width - side.vertical * halfHeight) return false;
    }
    return true;
  };
}

// Layer zero belongs to the arrival cinematic. Every other layer holds one native rig cell.
export const COURT_LIMIT = 24;
export interface CourtFigure {
  readonly y?: number;
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly portrait: OffscreenCanvas;
  /** Increment when repainting an existing canvas in place. */
  readonly revision?: number;
}

export interface PlacedFigure {
  readonly y?: number;
  readonly x: number;
  readonly z: number;
  readonly layer: number;
}

/** Preserve layer ownership as commanders walk past each other and the distance order changes. */
export function courtLayers(queue: GPUQueue, texture: GPUTexture) {
  const slots = new Map<string, { layer: number; source: OffscreenCanvas; revision: number | undefined }>();
  const free = Array.from({ length: COURT_LIMIT }, (_unused, i) => COURT_LIMIT - i);
  const next = new Map<string, CourtFigure>();
  return (figures: readonly CourtFigure[]) => {
    next.clear();
    for (const figure of figures) {
      if (next.size === COURT_LIMIT) break;
      if (!figure?.id || next.has(figure.id) || !Number.isFinite(figure.x) || !Number.isFinite(figure.z)) continue;
      if (!figure.portrait || figure.portrait.width < 48 || figure.portrait.height < 64) continue;
      next.set(figure.id, figure);
    }
    for (const [id, slot] of slots) {
      if (next.has(id)) continue;
      free.push(slot.layer);
      slots.delete(id);
    }
    const placed: PlacedFigure[] = [];
    for (const [id, { x, y, z, portrait, revision }] of next) {
      const previous = slots.get(id);
      const layer = previous?.layer ?? free[free.length - 1]!;
      if (previous?.source !== portrait || previous.revision !== revision) {
        queue.copyExternalImageToTexture(
          { source: portrait },
          { texture, origin: [0, 0, layer], premultipliedAlpha: true },
          [48, 64],
        );
        if (!previous) free.pop();
        slots.set(id, { layer, source: portrait, revision });
      }
      placed.push({ x, z, layer, ...(y !== undefined && Number.isFinite(y) && { y }) });
    }
    next.clear();
    return placed;
  };
}
