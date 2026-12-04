// Animated zooms, with a layer added and one changed mid-animation: opted-in layers must match Leaflet's.
// oxlint-disable typescript/no-explicit-any -- the specs read Leaflet internals
import { Canvas, LeafletMap, Polygon, Polyline, SVG } from 'leaflet';
import { afterEach, beforeEach, expect, it } from 'vitest';
// oxlint-disable-next-line import/no-unassigned-import -- installs the plugin
import '../src/index.ts';
import { createContainer, kept, removeMapContainer } from './helpers.ts';

let map: any;
let container: HTMLDivElement;
beforeEach(() => {
  container = createContainer();
  map = new LeafletMap(container, { center: [3, 3], zoom: 5 });
});
afterEach(() => removeMapContainer(map, container));
const pts = (rings: any[][]) => rings.map((r) => r.map((p: any) => [p.x, p.y]));
const snap = (l: any) => ({
  rings: pts(l._rings),
  parts: pts(l._parts),
  px: l._pxBounds && [l._pxBounds.min, l._pxBounds.max].map((p: any) => [p.x, p.y]),
});
const zoomend = () => new Promise<void>((r) => map.once('zoomend', () => setTimeout(r, 0)));

for (const R of [Canvas, SVG] as any[]) {
  it(`animated zooms match stock, ${R.name}`, async () => {
    const renderer = new R();
    const ll: any = [
      [
        [1, 1],
        [2, 3],
        [4, 1],
      ],
      [
        [1.5, 1.5],
        [1.6, 1.6],
        [1.7, 1.5],
      ],
    ];
    const a: any = new Polygon(ll, { renderer, keepProjections: true }).addTo(map);
    const b: any = new Polygon(ll, { renderer }).addTo(map);
    let a2: any, b2: any;
    for (const z of [6, 7, 5, 6]) {
      const done = zoomend();
      map.once('zoomanim', () => {
        if (!a2) {
          a2 = new Polyline(
            [
              [0, 0],
              [3, 3],
              [5, 1],
            ],
            { renderer, keepProjections: true },
          ).addTo(map);
          b2 = new Polyline(
            [
              [0, 0],
              [3, 3],
              [5, 1],
            ],
            { renderer },
          ).addTo(map);
        } else {
          for (const l of [a2, b2])
            l.setLatLngs([
              [0, 0],
              [3, 3],
              [5, z],
            ]);
        }
        expect(snap(a2)).toEqual(snap(b2));
      });
      map.setZoom(z, { animate: true });
      // oxlint-disable-next-line no-await-in-loop -- one zoom after another
      await done;
      expect(map.getZoom()).toBe(z);
      expect(snap(a)).toEqual(snap(b));
      expect(snap(a2)).toEqual(snap(b2));
    }
    expect(kept(a)).toBeDefined();
  });
}
