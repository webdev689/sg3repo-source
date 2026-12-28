import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { skyAt } from '../../platform/skyCatalog.ts';
import { provinces } from './provinces.ts';
import { bearing } from './shiftBearing.ts';

test('all 164 landings rotate the local sky by chart longitude and positive-south latitude', () => {
  const rows = readFileSync(new URL('../../../../tools/stargrim/conquest-regions.tsv', import.meta.url), 'utf8')
    .trim()
    .split(/\r?\n/)
    .slice(1);
  const sites = new Set<string>(),
    hosts = new Set<string>();
  for (const row of rows) {
    const [, at, id, , longitude, latitude] = row.split('\t') as [string, string, string, string, string, string];
    const host = provinces.find((p) => p.id === id);
    if (!host) continue;
    const lon = Number(longitude),
      south = Number(latitude);
    const sky = bearing(host, at);
    assert.deepEqual(sky, skyAt(id, lon, south), at);
    // Compute the east and south axes independently, so a mirrored chart fails here too.
    const [x, y, z] = skyAt(id)!.sun;
    const east = x * Math.cos(lon) - y * Math.sin(lon);
    const down = z * Math.cos(south) - (x * Math.sin(lon) + y * Math.cos(lon)) * Math.sin(south);
    assert.ok(Math.abs(sky.sun[0] - east) < 1e-12 && Math.abs(sky.sun[2] - down) < 1e-12, at);
    sites.add(at);
    hosts.add(id);
  }
  assert.equal(sites.size, 164);
  assert.equal(hosts.size, 31);
});

test('a missing, unknown or foreign landing keeps the selected world at its reference meridian', () => {
  for (const host of provinces) {
    const reference = skyAt(host.id)!;
    const foreign = host.id === 'tern' ? 'juniper/white-birch' : 'tern/chain-ridge';
    assert.deepEqual(bearing(host), reference);
    for (const at of ['', foreign, host.id + '/unknown', 'constructor', 'chain-ridge']) {
      assert.deepEqual(bearing(host, at), reference, host.id + ' at ' + at);
    }
  }
});
