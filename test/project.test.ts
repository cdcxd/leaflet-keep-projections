// Opted-in layers must project exactly as Leaflet does. Every layer here keeps its projections, through the global
// switch.
// oxlint-disable typescript/no-explicit-any -- the specs read Leaflet internals
import {
  Canvas,
  EPSG3395,
  EPSG3857,
  EPSG4326,
  LatLng,
  LeafletMap,
  LineUtil,
  Polygon,
  Polyline,
  Rectangle,
  SimpleCRS,
  SVG,
} from 'leaflet';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
// oxlint-disable-next-line import/no-unassigned-import -- installs the plugin
import '../src/index.ts';
import { TestCRS, actual, createContainer, expected, kept, removeMapContainer } from './helpers.ts';

describe('kept projections', () => {
  let map: LeafletMap;
  let container: HTMLDivElement;

  beforeAll(() => {
    Polyline.mergeOptions({ keepProjections: true });
  });
  afterAll(() => {
    Polyline.mergeOptions({ keepProjections: false });
  });

  beforeEach(() => {
    container = createContainer();
    map = new LeafletMap(container, { center: [55.8, 37.6], zoom: 6 });
  });
  afterEach(() => {
    removeMapContainer(map, container);
  });

  const crss: [string, unknown, [number, number]][] = [
    ['EPSG3857', EPSG3857, [55.8, 37.6]],
    ['EPSG3395', EPSG3395, [55.8, 37.6]],
    ['EPSG4326', EPSG4326, [55.8, 37.6]],
    ['Simple', SimpleCRS, [1, 1]],
    ['a projected CRS', TestCRS, [1, 1]],
  ];
  for (const [name, crs, center] of crss) {
    it(`projects as the renderer at each zoom, ${name}`, () => {
      map.remove();
      map = new LeafletMap(container, { crs: crs as any, center, zoom: 2, zoomSnap: 0 });
      const layers = [
        new Polyline([
          [
            [55.8, 37.6],
            [56.1, 38.2],
          ],
          [
            [-10, 170],
            [80, -179],
            [1, 1],
          ],
          [],
        ] as any),
        new Polygon([
          [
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
          ],
          [
            [
              [10, 10],
              [11, 12],
              [12, 10],
            ],
          ],
        ] as any),
        new Rectangle([
          [1, 2],
          [3, 4],
        ]),
        new Polyline(
          [
            [1, 1],
            [3, 3],
          ],
          { renderer: new Canvas() },
        ),
        new Polyline(
          [
            [1, 1],
            [3, 3],
            [3, 4],
          ],
          { renderer: new SVG(), noClip: true, smoothFactor: 0 },
        ),
      ].map((layer) => layer.addTo(map));
      for (const layer of layers) expect(kept(layer)).toBeDefined();
      for (const zoom of [3, 0.37, 4.123456, 1, 3]) {
        map.setZoom(zoom, { animate: false });
        for (const layer of layers) expect(actual(layer)).toEqual(expected(layer));
      }
    });
  }

  it('keeps 16 bytes per vertex', () => {
    const polyln = new Polyline([
      [
        [1, 1],
        [2, 2],
        [3, 3],
      ],
      [[4, 4]],
    ] as any).addTo(map);
    expect(kept(polyln)!.xy).toHaveLength(8);
  });

  it('moves the points it made on the zoom before', () => {
    const polyln: any = new Polyline([
      [55.8, 37.6],
      [56.1, 38.2],
      [70, 90],
    ]).addTo(map);
    const before = polyln._rings[0][0];
    map.setZoom(7, { animate: false });
    expect(polyln._rings[0][0]).toBe(before);
    expect(actual(polyln)).toEqual(expected(polyln));
    for (const part of polyln._parts) for (const p of part) expect(Number.isFinite(p.x)).toBe(true);
  });

  it('projects rings inserted in place', () => {
    const polyln: any = new Polyline([
      [
        [55.8, 37.6],
        [56.1, 38.2],
      ],
      [
        [50, 30],
        [51, 31],
      ],
    ] as any).addTo(map);
    polyln._latlngs.unshift([new LatLng(40, 20), new LatLng(41, 21)]);
    map.setZoom(7, { animate: false });
    expect(actual(polyln)).toEqual(expected(polyln));
  });

  it('projects a ring replaced in place with as many vertices', () => {
    const polyln: any = new Polyline([
      [
        [55.8, 37.6],
        [56.1, 38.2],
      ],
      [
        [50, 30],
        [51, 31],
      ],
    ] as any).addTo(map);
    polyln._latlngs[0] = [new LatLng(40, 20), new LatLng(41, 21)];
    map.setZoom(7, { animate: false });
    expect(actual(polyln)).toEqual(expected(polyln));
  });

  it('projects rings replaced in place with other lengths, as many vertices in all', () => {
    const polyln: any = new Polyline([
      [
        [1, 1],
        [2, 2],
      ],
      [
        [5, 5],
        [6, 6],
      ],
    ] as any).addTo(map);
    polyln._latlngs[0] = [new LatLng(1, 1), new LatLng(2, 2), new LatLng(3, 3)];
    polyln._latlngs[1] = [new LatLng(7, 7)];
    map.setZoom(7, { animate: false });
    expect(actual(polyln)).toEqual(expected(polyln));
  });

  it('projects rings grown and shrunk in place, as many vertices in all', () => {
    const polyln: any = new Polyline([
      [
        [1, 1],
        [2, 2],
      ],
      [
        [5, 5],
        [6, 6],
      ],
    ] as any).addTo(map);
    polyln._latlngs[0].push(new LatLng(3, 3));
    polyln._latlngs[1].pop();
    map.setZoom(7, { animate: false });
    expect(actual(polyln)).toEqual(expected(polyln));
  });

  it('picks up coordinates changed in place on redraw and on re-add', () => {
    const polyln: any = new Polyline([
      [55.8, 37.6],
      [56.1, 38.2],
    ]).addTo(map);
    polyln._latlngs[1].lat = 57;
    polyln.redraw();
    expect(actual(polyln)).toEqual(expected(polyln));

    polyln.remove();
    polyln._latlngs[0].lng = 36;
    polyln.addTo(map);
    expect(actual(polyln)).toEqual(expected(polyln));
  });

  it('keeps coordinates changed in place without redraw as drawn (documented)', () => {
    const polyln: any = new Polyline([
      [55.8, 37.6],
      [56.1, 38.2],
    ]).addTo(map);
    const drawn = new Polyline([
      [55.8, 37.6],
      [56.1, 38.2],
    ]).addTo(map);
    polyln._latlngs[1].lat = 57;
    map.setZoom(7, { animate: false });
    expect(actual(polyln)).toEqual(actual(drawn));
    expect(actual(polyln)).not.toEqual(expected(polyln));
  });

  it('follows setLatLngs, addLatLng and coordinates pushed before redraw', () => {
    const polyln: any = new Polyline([
      [55.8, 37.6],
      [56.1, 38.2],
    ]);
    polyln.redraw();
    polyln.setLatLngs([
      [1, 1],
      [2, 2],
      [3, 3],
    ]);
    polyln.addTo(map);
    expect(actual(polyln)).toEqual(expected(polyln));
    polyln.setLatLngs([
      [1, 1],
      [2, 2],
      [3, 4],
    ]);
    expect(actual(polyln)).toEqual(expected(polyln));
    polyln.addLatLng([5, 5]);
    expect(actual(polyln)).toEqual(expected(polyln));
    for (const pushed of [{ lat: 56, lng: 39 }, [56.5, 39.5], { lat: 57, lon: 40 }]) {
      polyln.getLatLngs().push(pushed);
      polyln.redraw();
      expect(actual(polyln)).toEqual(expected(polyln));
    }
  });

  it('keeps no projections once removed', () => {
    const polyln = new Polyline([
      [55.8, 37.6],
      [56.1, 38.2],
    ]).addTo(map);
    expect(kept(polyln)!.xy).toHaveLength(4);
    polyln.remove();
    expect(kept(polyln)).toBeUndefined();
  });

  it('projects again when the map changes its CRS', () => {
    const polyln = new Polyline([
      [10, 10],
      [20, 20],
    ]).addTo(map);
    map.options.crs = EPSG4326;
    map.setView([10, 10], 5, { reset: true } as any);
    expect(actual(polyln)).toEqual(expected(polyln));
    map.setZoom(3, { animate: false });
    expect(actual(polyln)).toEqual(expected(polyln));
  });

  it('projects again on a map with another CRS', () => {
    const container2 = createContainer();
    const map2 = new LeafletMap(container2, { crs: SimpleCRS, center: [10, 10], zoom: 2 });
    const polyln = new Polyline([
      [10, 10],
      [20, 20],
    ]).addTo(map);
    polyln.remove();
    polyln.addTo(map2);
    expect(actual(polyln)).toEqual(expected(polyln));
    map2.removeLayer(polyln);
    map.addLayer(polyln);
    map.setZoom(5, { animate: false });
    expect(actual(polyln)).toEqual(expected(polyln));
    removeMapContainer(map2, container2);
  });

  it('projects again after a projection that throws', () => {
    let throwAt: number | undefined;
    class Throwing extends EPSG3857 {
      static projection = {
        ...EPSG3857.projection,
        project(latlng: LatLng) {
          if (latlng.lat === throwAt) {
            throwAt = undefined;
            throw new Error('once');
          }
          return EPSG3857.projection.project(latlng);
        },
      } as any;
    }
    map.remove();
    map = new LeafletMap(container, { crs: Throwing, center: [2, 2], zoom: 4 });
    const polyln = new Polyline([
      [1, 1],
      [2, 2],
      [3, 3],
      [4, 4],
    ]).addTo(map);
    throwAt = 3;
    expect(() => polyln.redraw()).toThrow('once');
    map.setZoom(5, { animate: false });
    expect(actual(polyln)).toEqual(expected(polyln));
  });

  it('survives a projection that projects the layer again', () => {
    const reenter: { layer?: any } = {};
    class Reentrant extends EPSG4326 {
      static projection = {
        ...EPSG4326.projection,
        project(latlng: LatLng) {
          if (reenter.layer && latlng.lat === 3) {
            const layer = reenter.layer;
            reenter.layer = undefined;
            layer._project();
          }
          return EPSG4326.projection.project(latlng);
        },
      } as any;
    }
    map.remove();
    map = new LeafletMap(container, { crs: Reentrant, center: [2, 2], zoom: 4 });
    const polyln = new Polyline([
      [
        [1, 1],
        [2, 2],
        [3, 3],
        [4, 4],
      ],
      [
        [5, 5],
        [6, 6],
      ],
    ] as any).addTo(map);
    reenter.layer = polyln;
    polyln.redraw();
    expect(actual(polyln)).toEqual(expected(polyln));
    map.setZoom(6, { animate: false });
    expect(actual(polyln)).toEqual(expected(polyln));
  });

  it('moves no points of rings a subclass adds', () => {
    // a tick from each ring's first two points, from zoom 6
    class Ticked extends Polyline {
      _projectLatlngs(latlngs: any, result: any, projectedBounds: any) {
        super._projectLatlngs(latlngs, result, projectedBounds);
        if (LineUtil.isFlat(latlngs) && (this as any)._map.getZoom() >= 6) {
          const ring = result.at(-1);
          result.push([ring[0], ring[1]]);
        }
      }
    }
    const polyln = new Ticked([
      [
        [1, 1],
        [2, 2],
      ],
      [
        [5, 5],
        [6, 6],
      ],
    ] as any).addTo(map);
    map.setZoom(6, { animate: false });
    map.setZoom(5, { animate: false });
    expect(actual(polyln)).toEqual(expected(polyln));
  });

  it('projects as Leaflet into a result array of a plugin', () => {
    const polyln: any = new Polyline([
      [
        [1, 1],
        [2, 2],
      ],
      [
        [5, 5],
        [6, 6],
      ],
    ] as any).addTo(map);
    const xy = kept(polyln)!.xy.slice();
    const result: any[] = [];
    polyln._projectLatlngs(polyln._latlngs, result, { extend() {} });
    expect(result.map((ring) => ring.map((p: any) => [p.x, p.y]))).toEqual(expected(polyln));
    expect(result[0][0]).not.toBe(polyln._rings[0][0]);
    expect(kept(polyln)!.xy).toEqual(xy);
  });

  it('takes scale 1 where the CRS has no scale, as Transformation', () => {
    class NoScale extends TestCRS {
      static resolutions = [1];
    }
    map.remove();
    map = new LeafletMap(container, { crs: NoScale, center: [0, 0], zoom: 0 });
    const polyln = new Polyline([
      [1, 1],
      [2, 2],
    ]).addTo(map);
    expect(actual(polyln)).toEqual(expected(polyln));
  });

  it('projects as Leaflet for a CRS with its own latLngToPoint, keeping nothing', () => {
    class Shifted extends EPSG3857 {
      static latLngToPoint(latlng: LatLng, zoom: number) {
        return super.latLngToPoint(latlng, zoom).add([7, -3] as any);
      }
    }
    map.remove();
    map = new LeafletMap(container, { crs: Shifted as any, center: [55.8, 37.6], zoom: 6 });
    const polyln = new Polyline([
      [55.8, 37.6],
      [56.1, 38.2],
    ]).addTo(map);
    expect(kept(polyln)).toBeUndefined();
    map.setZoom(7, { animate: false });
    expect(actual(polyln)).toEqual(expected(polyln));
  });

  it('keeps the bounds Leaflet computes', () => {
    const polyln: any = new Polyline([
      [
        [55.8, 37.6],
        [56.1, 38.2],
      ],
      [
        [50, 30],
        [51, 31],
      ],
      [],
    ] as any).addTo(map);
    const stock: any = new Polyline(polyln.getLatLngs(), { keepProjections: false }).addTo(map);
    for (const zoom of [6, 3, 8]) {
      map.setZoom(zoom, { animate: false });
      expect(polyln._pxBounds).toEqual(stock._pxBounds);
      expect(polyln._parts.map((r: any) => r.map((p: any) => [p.x, p.y]))).toEqual(
        stock._parts.map((r: any) => r.map((p: any) => [p.x, p.y])),
      );
    }
  });
});
