// `node tools/survey/sweep.ts [seeds]`: holds that many seeds of every world and landform to `checkRegion`, in turn on
// the machine's spare cores, and fails if any region breaks it.
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { formations } from '../../client/src/mission/operations/geography.ts';
import { provinces } from '../../client/src/mission/operations/provinces.ts';
import { generateRegion } from '../../client/src/mission/operations/regions.ts';
import { checkRegion } from './regionCheck.ts';

interface Job {
  world: number;
  shape: number;
  seed: number;
}
interface Found {
  region: string;
  clearance: number;
  grade: number;
  failure?: string;
}

function hold({ world, shape, seed }: Job): Found {
  const radius = (seed + shape) % 3 === 1 ? 1472 : 1024,
    region = [provinces[world]!.id, formations[shape], seed, radius].join(' ');
  try {
    return { region, ...checkRegion(generateRegion(provinces[world]!, seed, formations[shape], radius)) };
  } catch (error) {
    return { region, clearance: Infinity, grade: 0, failure: String(error).split('\n')[0]! };
  }
}

if (isMainThread) {
  const seeds = Number(process.argv[2] ?? 4),
    hands = Math.max(1, availableParallelism() - 1);
  const jobs: Job[] = [];
  for (let i = 0; i < seeds; i++)
    for (const shape of formations.keys())
      for (const world of provinces.keys())
        jobs.push({ world, shape, seed: (Math.imul(i + 1, 3109909) + 97512 + shape * 127) >>> 0 });
  const shares = Array.from({ length: hands }, (_unused, hand) => jobs.filter((_job, i) => i % hands === hand));
  const found = (
    await Promise.all(
      shares.map(
        (share) =>
          new Promise<Found[]>((done, failed) => {
            const worker = new Worker(new URL(import.meta.url), { workerData: share });
            worker.once('message', done).once('error', failed);
          }),
      ),
    )
  ).flat();
  const broken = found.filter(({ failure }) => failure);
  for (const { region, failure } of broken) console.log(`${region}: ${failure}`);
  const least = Math.min(...found.map(({ clearance }) => clearance)),
    most = Math.max(...found.map(({ grade }) => grade));
  console.log(
    `${found.length} regions, ${broken.length} broken. Steepest road ${most.toFixed(3)}, ` +
      `least clearance ${least.toFixed(3)} m.`,
  );
  process.exitCode = broken.length ? 1 : 0;
} else parentPort!.postMessage((workerData as Job[]).map(hold));
