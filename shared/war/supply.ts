// A forward post belongs to the ground. A successful mission unloads one lot of construction stores, however many
// seats flew. Stores on hostile ground wait with that front until the result decides who may build there.
import type { Foundry } from '../armory.ts';
import { orbitalControl } from './fleet.ts';
import { beside, hasGround, holderOf, type Holder } from './galaxy.ts';
import type { Front, Result, War } from './war.ts';

export const POST_LOADS = 2;
export const REROUTE_HOURS = 6;

export interface ForwardPost {
  readonly owner: Foundry;
  readonly loads: number;
  /** The region sending supplies. A broken route keeps its old name until the replacement opens. */
  readonly source: string | null;
  readonly cut?: number;
}

export interface Delivery {
  readonly region: string;
  readonly opened: number;
  readonly loads: number;
  readonly staged: boolean;
}

export interface SupplyView {
  readonly owner: Foundry;
  readonly loads: number;
  readonly source: string | null;
  readonly status: 'building' | 'linked' | 'cut' | 'orbital' | 'staged';
  readonly hours: number;
  /** This commander's pledged faction's stores waiting for a change of control. */
  readonly staged: number;
  /** The post that can survey a second landing for this squad on the current front. */
  readonly support: string | null;
}

type MapState = Pick<War, 'held' | 'posts' | 'fronts' | 'hour' | 'orbits'>;
const foundry = (owner: Holder): owner is Foundry => !!owner && owner !== 'Lattice';
const routes = new Map<string, readonly string[]>();

function roads(region: string) {
  let near = routes.get(region);
  if (!near) {
    near = beside(region).filter(hasGround);
    routes.set(region, near);
  }
  return near;
}

/** Prefer a quiet source, then chart order (local before neighbouring worlds). A depot needs only ground. */
function depot(war: MapState, region: string, owner: Foundry): string | null {
  const ours = roads(region).filter((other) => holderOf(war, other) === owner);
  return ours.find((other) => !war.fronts.some((front) => front.region === other)) ?? ours[0] ?? null;
}

function built(war: MapState, region: string, owner: Foundry, loads: number): ForwardPost {
  const source = loads === POST_LOADS ? depot(war, region, owner) : null;
  return { owner, loads, source, ...(!source && loads === POST_LOADS && { cut: war.hour }) };
}

/** A lost depot stops dispatch immediately. After six campaign hours the next friendly ground takes over.
 *  Isolated posts receive an orbital lift on that same deadline and switch back when a road opens. */
export function reconnect(war: War): War {
  if (!war.posts) return war;
  let changed: Record<string, ForwardPost> | undefined;
  for (const [region, post] of Object.entries(war.posts)) {
    const { owner, loads, source, cut } = post;
    if (!hasGround(region) || holderOf(war, region) !== owner) {
      changed ??= { ...war.posts };
      delete changed[region];
      continue;
    }
    if (loads < POST_LOADS) continue;
    const intact = source && holderOf(war, source) === owner && roads(region).includes(source);
    if (intact && cut === undefined) continue;
    if (!intact && cut !== undefined && war.hour - cut < REROUTE_HOURS) continue;
    const next: ForwardPost = intact
      ? { owner, loads, source }
      : source && cut === undefined
        ? { ...post, cut: war.hour }
        : { owner, loads, source: depot(war, region, owner) };
    if (next.source === source && next.cut === cut) continue;
    changed ??= { ...war.posts };
    changed[region] = next;
  }
  return changed ? { ...war, posts: changed } : war;
}

/** Close the old owner's works, commission only the winner's stores and check routes that depended on this region. */
export function takeOver(war: War, front: Front, winner: Holder): War {
  const { region, freight } = front;
  if (front.defender === winner) return war;
  const loads = foundry(winner) && freight?.[winner];
  if (loads && foundry(winner)) war = { ...war, posts: { ...war.posts, [region]: built(war, region, winner, loads) } };
  return reconnect(war);
}

/** Called only on the accepted room result, before settlement, so the last flight can complete a post. */
export function deliver(war: War, front: Front, result: Result): { war: War; front: Front; delivery?: Delivery } {
  const { region, opened } = front,
    { pledges, out } = result,
    [side] = pledges;
  if (!out || !side || !hasGround(region) || !pledges.every((one) => one === side)) return { war, front };
  const post = war.posts?.[region],
    staged = holderOf(war, region) !== side,
    was = staged ? (front.freight?.[side] ?? 0) : post?.owner === side ? post.loads : 0;
  if (was >= POST_LOADS) return { war, front };
  const loads = was + 1,
    delivery = { region, opened, loads, staged };
  if (staged) return { war, delivery, front: { ...front, freight: { ...front.freight, [side]: loads } } };
  const posts = { ...war.posts, [region]: built(war, region, side, loads) };
  return { war: { ...war, posts }, front, delivery };
}

/** Leave ordinary history at 64 reports. Beyond that, keep only paid receipts while their front can still accept
 *  a retry. Each faction has a cap on freight and marks. The public snapshot never includes this list. */
export function receipts(counted: War['counted'], fronts: War['fronts']): War['counted'] {
  if (counted.length <= 64) return counted;
  return counted.filter(
    (entry, n) =>
      n < 64 ||
      ((!!entry.delivery || entry.fleet?.status === 'scored' || !!entry.fleet?.countedRun) &&
        fronts.some(({ region, opened }) => region === entry.region && opened === entry.opened)),
  );
}

function ready(war: Omit<MapState, 'hour'>, region: string, owner: Foundry) {
  const post = war.posts?.[region];
  return (
    post?.owner === owner &&
    post.loads === POST_LOADS &&
    post.cut === undefined &&
    holderOf(war, region) === owner &&
    (!post.source || (roads(region).includes(post.source) && holderOf(war, post.source) === owner))
  );
}

/** A home post serves its own defense. A quiet post may stage an attack one hop away. Each landing offers at most
 *  one alternative, and a post committed at home cannot also support an offensive. */
export function supportFor(war: Omit<MapState, 'hour'>, front: Front, side: Foundry): string | null {
  if (!war.posts || !foundry(front.attacker) || !foundry(front.defender) || !hasGround(front.region)) return null;
  const control = orbitalControl(war, front.region, front.opened);
  if (control && control !== side) return null;
  if (front.defender === side && control === side) {
    const post = war.posts[front.region];
    if (post?.owner === side && post.loads === POST_LOADS && holderOf(war, front.region) === side) return front.region;
  }
  if (front.defender === side) return ready(war, front.region, side) ? front.region : null;
  if (front.attacker !== side) return null;
  return (
    roads(front.region).find((other) => ready(war, other, side) && !war.fronts.some((one) => one.region === other)) ??
    null
  );
}

/** Only losing an established line causes a shortage. An alternate source or orbital escort restores it. */
export function shortOfStores(war: MapState, front: Front, side: Foundry): boolean {
  if (!war.posts || supportFor(war, front, side)) return false;
  const cut = (region: string) => {
    const post = war.posts?.[region];
    return post?.owner === side && post.loads === POST_LOADS && post.cut !== undefined;
  };
  if (front.defender === side) return cut(front.region);
  return (
    front.attacker === side &&
    roads(front.region).some((region) => cut(region) && !war.fronts.some((one) => one.region === region))
  );
}

/** Read the same line in the chart and at the launch pads. Unclaimed ground can show a pledge's staged stores. */
export function supplyAt(war: MapState, region: string, pledge: Foundry | null): SupplyView | null {
  if (!hasGround(region)) return null;
  const holder = holderOf(war, region),
    front = war.fronts.find((one) => one.region === region);
  const owner = foundry(holder) ? holder : pledge;
  if (!owner) return null;
  const post = war.posts?.[region],
    own = post?.owner === owner && holder === owner ? post : undefined,
    staged = pledge && pledge !== holder ? (front?.freight?.[pledge] ?? 0) : 0,
    source = own?.source ?? null,
    loads = foundry(holder) ? (own?.loads ?? 0) : staged;
  const status = !foundry(holder)
    ? 'staged'
    : loads < POST_LOADS
      ? 'building'
      : own?.cut !== undefined
        ? 'cut'
        : source
          ? 'linked'
          : 'orbital';
  const hours = own?.cut === undefined ? 0 : Math.max(0, REROUTE_HOURS - (war.hour - own.cut));
  return {
    owner,
    loads,
    source,
    status,
    hours,
    staged,
    support: front && pledge ? supportFor(war, front, pledge) : null,
  };
}
