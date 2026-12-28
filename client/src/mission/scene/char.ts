// A room scorch can be a bullet pit, the seat of a Frag or the footprint of a larger weapon.
// Each reuses the existing deck mark. Only its four cached pictures change with the age of the hit.
import { floorStamp, hashFloat } from './smoke.ts';

const char = ['#151419', '#211c1f', '#302728', '#42383a', '#524644'];
const ember = ['#faad47', '#f46825', '#af351d'];
const coal = ['#aa3d22', '#782b20', '#562421'];

export function burntFloor(age: number, radius: number, steady: boolean) {
  const small = radius < 0.35;
  const life = age / (small ? 0.22 : 1.52);
  const bank = steady || life >= 1 ? (small ? 2 : 3) : life < 0.39 ? 0 : 1;
  return floorStamp('floorscorch' + bank, 56, 56, (b) => {
    // A ragged, dark centre with a broken ring of thrown material. Keep the same sparks
    // in the same places as they dim. Each mark's own angle breaks up repeated shots.
    for (let i = 0; i < 860; i++) {
      const angle = hashFloat(i * 3) * Math.PI * 2;
      const spoke = Math.floor(angle * 5);
      const r = Math.pow(hashFloat(i * 3 + 1), 0.69) * (12 + 14 * hashFloat(spoke + 43));
      const x = Math.round(27 + Math.cos(angle) * r);
      const y = Math.round(27 + Math.sin(angle) * r);
      const grit = hashFloat(i * 3 + 2);
      const palette = bank < 2 && r > 4 && r < 15 && grit > 0.88 ? (bank ? coal : ember) : char;
      b.fillStyle = palette === char ? char[Math.min(4, Math.floor(r * 0.13 + grit * 1.7))]! : palette[i % 3]!;
      b.fillRect(x, y, r < 10 ? 2 : 1, r < 8 || i % 4 === 0 ? 2 : 1);
    }
    // Small-arms hits expose a sharp lip. A heavier blast leaves the cracked bottom of the bowl.
    if (bank === 2) {
      b.fillStyle = '#0e0e13';
      b.fillRect(22, 24, 12, 8);
      b.fillRect(24, 22, 8, 12);
    } else if (bank === 3) {
      b.fillStyle = '#151316';
      for (let j = 0; j < 5; j++)
        for (let d = 3; d < 19; d++) {
          const turn = j * 1.25 + 0.08 * hashFloat(j + d);
          b.fillRect(Math.round(27 + Math.cos(turn) * d), Math.round(27 + Math.sin(turn) * d), 1, 2);
        }
    }
  });
}
