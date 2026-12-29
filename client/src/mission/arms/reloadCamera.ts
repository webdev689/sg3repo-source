// The gun kit's 134-pixel lens at twice the native pitch. Start in the ready
// camera's axes, where depth is forward distance in metres. Return uncropped
// fine-grid coordinates so feature lines and the atlas share the same origin.
import { rigs } from './reloadTransforms.ts';

export function reloadCamera(name: string, tick: number) {
  const rig = rigs[name];
  const pose = rig?.index[tick];
  if (!rig || pose === undefined) return;
  const m = rig.transforms[pose]!;
  return (x: number, y: number, depth: number): readonly [number, number] => {
    const u = (x - 192) * (depth / 268);
    const v = (108 - y) * (depth / 268);
    const at = (k: number) => m[k]! * u + m[k + 1]! * v + m[k + 2]! * depth + m[9 + k / 3]!;
    const scale = 268 / at(6);
    return [192 + scale * at(0), 108 - scale * at(3)];
  };
}
