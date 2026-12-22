// Armory 13, Sidearms/Source/{catalog,pose,model}.cjs. Sample the original
// shot's registration marks once. The renderer only moves R5 sprite layers.
type Point = [number, number];
const recoil = [0.15, 0.66, 1, 0.95, 0.79, 0.56, 0.33, 0.13, -0.045, -0.061, -0.012, 0];
const eye = -7.65;
type Shape = {
  tip: Point;
  bore: number;
  mark: number;
  length: number;
  pitch: number;
  roll: number;
  front: number;
  blade?: boolean;
  readyImpulse?: number;
};
export const gripPin = { x: 141, y: 91 };
export const breech = 129;

function marks(k: number, aim: boolean, pitch: number, roll: number) {
  const tilt = k * (aim ? 0.147 : pitch),
    yaw = -0.033 * k,
    cant = -roll * k;
  const focal = aim ? 99 : 64;
  // The original hinge was at (0, 7, 0.82). The rest offsets cancel
  // when we take the difference from the same mark at zero impulse.
  return (x: number, y: number, z: number) => {
    const down = (y - 7) * Math.cos(tilt) - (z - 0.82) * Math.sin(tilt);
    const forward = (y - 7) * Math.sin(tilt) + (z - 0.82) * Math.cos(tilt);
    const across = x * Math.cos(yaw) + forward * Math.sin(yaw);
    const depth = (aim ? 18.3 : 30) - 2.88 * k + 0.82 + forward * Math.cos(yaw) - x * Math.sin(yaw);
    const sx = (aim ? 0.31 * k : 18.7 + 0.7 * k) + across * Math.cos(cant) - down * Math.sin(cant);
    const sy = (aim ? -eye - 0.31 * k : 12.1 - 1.93 * k) + 7 + across * Math.sin(cant) + down * Math.cos(cant);
    return { x: (focal * sx) / depth, y: (focal * sy) / depth, depth };
  };
}

function stroke(k: number, aim: boolean, gun: Shape) {
  const { tip, bore, mark, length, pitch, roll, front } = gun;
  const rest = marks(0, aim, pitch, roll),
    shot = marks(k, aim, pitch, roll);
  function travel(x: number, y: number, z: number) {
    const p = rest(x, y, z),
      q = shot(x, y, z);
    return { x: q.x - p.x, y: q.y - p.y, scale: p.depth / q.depth };
  }
  if (aim) {
    // Front cap, not the small point painted against the rear sight.
    const cap = travel(0, eye, length - front - 0.67);
    const left = shot(-1.89, eye, 1.331),
      right = shot(1.89, eye, 1.331);
    const angle = Math.atan2(right.y - left.y, right.x - left.x);
    const zoom = travel(0, eye, 4).scale;
    const a = zoom * Math.cos(angle),
      b = zoom * Math.sin(angle);
    const x = 96 + cap.x,
      y = mark + cap.y;
    return { x, y, a, b, port: [x - b * (bore - mark), y + a * (bore - mark)] as Point, barrel: undefined };
  }
  const palm = travel(0, 7, 0.82),
    sight = travel(0, eye, 4),
    muzzle = travel(0, -0.69, length + 1.68);
  // The grip sprite and backstrap share a rigid turn from wrist to sight.
  const x = gripPin.x + palm.x,
    y = gripPin.y + palm.y;
  const a = 1 + (palm.y - sight.y) / 18,
    b = (sight.x - palm.x) / 18;
  const port: Point = [tip[0] + muzzle.x, tip[1] + muzzle.y];
  // Resolve the tip in that local frame. Only the forward length changes
  // with pitch. Both pieces coincide along the entire breech edge.
  const u = port[0] - x,
    v = port[1] - y,
    n = a * a + b * b;
  const localX = (a * u + b * v) / n,
    localY = (a * v - b * u) / n;
  const span = tip[0] + 0.5 - breech;
  const barrel = { along: 1 + (localX - (tip[0] - gripPin.x)) / span, across: (localY - (tip[1] - gripPin.y)) / span };
  return { x, y, a, b, port, barrel };
}

function handgun(gun: Shape) {
  const sample = (aim: boolean) =>
    recoil.map((k) => {
      // R5 bakes axial lift into the cel. Marshal also lifts its front blade.
      const baked = aim ? Math.round(2 * k) * (gun.blade ? 2 : 1) : 0;
      // Ease the entire ready stroke together so the muzzle, flash and wrist stay registered.
      const impulse = aim ? k : k * (gun.readyImpulse ?? 1);
      return { baked, arc: impulse ? stroke(impulse, aim, gun) : undefined };
    });
  return { tip: gun.tip, bore: gun.bore, mark: gun.mark, ready: sample(false), aim: sample(true) };
}

// R5 pixel registrations paired with the dimensions and angles from the
// first Sidearms catalog. Angles are in radians at peak impulse.
export const handguns: Record<string, ReturnType<typeof handgun>> = {
  Carmine: handgun({ tip: [110, 61], bore: 72, mark: 62, length: 40, pitch: 0.44, roll: 0.064, front: 3.2 }),
  Undertow: handgun({ tip: [108, 61], bore: 73, mark: 64, length: 39, pitch: 0.39, roll: 0.064, front: 3.2 }),
  Equinox: handgun({ tip: [106, 59], bore: 74, mark: 64, length: 42, pitch: 0.38, roll: 0.064, front: 7 }),
  Marshal: handgun({
    tip: [108, 60],
    bore: 76,
    mark: 62,
    length: 41,
    pitch: 0.53,
    roll: 0.095,
    front: 3.2,
    blade: true,
    readyImpulse: 0.75,
  }),
};
