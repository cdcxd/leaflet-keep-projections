// Random in-place ring changes, zooms and rings a subclass adds: opted-in layers must still draw as Leaflet does.
// oxlint-disable typescript/no-explicit-any -- the specs read Leaflet internals
import { LatLng, LeafletMap, LineUtil, Polyline } from 'leaflet';
import { afterEach, beforeEach, expect, it } from 'vitest';
// oxlint-disable-next-line import/no-unassigned-import -- installs the plugin
import '../src/index.ts';
import { actual, createContainer, expected, removeMapContainer } from './helpers.ts';

let map: LeafletMap;
let container: HTMLDivElement;
beforeEach(() => {
  container = createContainer();
  map = new LeafletMap(container, { center: [3, 3], zoom: 5 });
});
afterEach(() => {
  removeMapContainer(map, container);
});

for (const seed of Array.from({ length: 50 }, (_, i) => i + 1)) {
  it(`draws as Leaflet through random changes, seed ${seed}`, () => {
    let s = seed;
    const rnd = () => (s = (s * 1103515245 + 12345) >>> 0) / 4294967296;
    const int = (n: number) => Math.floor(rnd() * n);
    const ring = (n: number) => Array.from({ length: n }, () => new LatLng(rnd() * 6, rnd() * 6));
    const extra = { on: false };
    const added = new WeakSet<object>();
    // sometimes adds a ring of its own after a ring, made of that ring's first point
    class Extra extends Polyline {
      _projectLatlngs(latlngs: any, result: any, bounds: any) {
        super._projectLatlngs(latlngs, result, bounds);
        if (extra.on && LineUtil.isFlat(latlngs) && rnd() < 0.5) {
          const tick = [result.at(-1)[0]];
          added.add(tick);
          result.push(tick);
        }
      }
    }
    const layer: any = new Extra(
      Array.from({ length: 4 }, () => ring(1 + int(4))),
      { keepProjections: true },
    ).addTo(map);
    for (let step = 0; step < 200; step++) {
      extra.on = rnd() < 0.5;
      const rings = layer._latlngs;
      const what = int(4);
      if (what === 0) rings[int(rings.length)] = ring(1 + int(4));
      else if (what === 1 && rings.length > 1) {
        // move vertices between two rings: as many in all
        const a = rings[int(rings.length)];
        const b = rings[int(rings.length)];
        if (a !== b && a.length > 1) b.push(a.pop());
      } else if (what === 2) rings.splice(int(rings.length + 1), 0, ring(1 + int(3)));
      else if (rings.length > 1) rings.splice(int(rings.length), 1);
      // another zoom, so that the layer projects again
      map.setZoom(((map.getZoom() - 2 + int(4)) % 5) + 3, { animate: false });
      // the layer's own rings, without the subclass's, exactly as Leaflet's own projection gives them
      const own = { _rings: layer._rings.filter((r: object) => !added.has(r)) };
      expect(actual(own), `step ${step}`).toEqual(expected(layer));
    }
  });
}
