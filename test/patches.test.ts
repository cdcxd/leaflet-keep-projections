// Living with other patches and odd input: later patches to Path, the option turned off and on, sparse arrays, and a
// second copy of the plugin.
// oxlint-disable typescript/no-explicit-any -- the specs read and patch Leaflet internals
import * as L from 'leaflet';
import { LeafletMap, Path, Polyline } from 'leaflet';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { install } from '../src/index.ts';
import { actual, createContainer, expected, kept, removeMapContainer } from './helpers.ts';

let map: LeafletMap;
let container: HTMLDivElement;
beforeEach(() => {
  container = createContainer();
  map = new LeafletMap(container, { center: [55.8, 37.6], zoom: 6 });
});
afterEach(() => {
  removeMapContainer(map, container);
});

const line = (options?: object) =>
  new Polyline(
    [
      [55.8, 37.6],
      [56.1, 38.2],
    ],
    options,
  );

for (const keepProjections of [false, true]) {
  it(`lets patches made later to Path#onRemove and #redraw reach polylines, option ${keepProjections}`, () => {
    const proto = Path.prototype as any;
    const { onRemove, redraw } = proto;
    const seen: string[] = [];
    proto.onRemove = function (this: any, m: unknown) {
      seen.push(`onRemove ${this.constructor.name}`);
      return onRemove.call(this, m);
    };
    proto.redraw = function (this: any) {
      seen.push(`redraw ${this.constructor.name}`);
      return redraw.call(this);
    };
    try {
      const l: any = line({ keepProjections }).addTo(map);
      l.setLatLngs([
        [1, 1],
        [2, 2],
      ]);
      l.remove();
      expect(seen).toEqual(['redraw Polyline', 'onRemove Polyline']);
    } finally {
      Object.assign(proto, { onRemove, redraw });
    }
  });
}

it('drops what it kept when the option is turned off, so turning it on again draws the coordinates as they are', () => {
  const l: any = line({ keepProjections: true }).addTo(map);
  expect(kept(l)).toBeDefined();
  l.options.keepProjections = false;
  map.setZoom(7, { animate: false });
  expect(kept(l)).toBeUndefined();
  // Leaflet picks this up on the next zoom
  l._latlngs[1].lat = 57;
  map.setZoom(8, { animate: false });
  expect(actual(l)).toEqual(expected(l));
  l.options.keepProjections = true;
  map.setZoom(6, { animate: false });
  expect(actual(l)).toEqual(expected(l));
});

it('skips the holes of a sparse multi-polyline, as Leaflet does', () => {
  const latlngs: any = [
    [
      [55.8, 37.6],
      [56, 38],
    ],
    undefined,
    [
      [56, 38],
      [57, 39],
    ],
  ];
  // a hole, as `[a, , b]` makes
  delete latlngs[1];
  const stock: any = new Polyline(latlngs).addTo(map);
  const l: any = new Polyline(latlngs, { keepProjections: true }).addTo(map);
  map.setZoom(7, { animate: false });
  expect(l._rings).toHaveLength(2);
  expect(actual(l)).toEqual(actual(stock));
  expect(kept(l)!.xy).toHaveLength(8);
});

it('installs once across copies of the module', async () => {
  const proto = Polyline.prototype as any;
  const methods = [proto._projectLatlngs, proto.redraw, proto.onRemove];
  // the built module: another copy, with its own symbols but the same install mark
  const built = await import('../dist/install.js');
  expect(built.install).not.toBe(install);
  built.install(L);
  expect([proto._projectLatlngs, proto.redraw, proto.onRemove]).toEqual(methods);
});
