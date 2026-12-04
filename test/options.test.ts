// The option, the global switch, installing, and layers left as Leaflet makes them.
// oxlint-disable typescript/no-explicit-any -- the specs read Leaflet internals
import * as L from 'leaflet';
import { GeoJSON, LeafletMap, Polygon, Polyline, Rectangle } from 'leaflet';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { install } from '../src/index.ts';
import { actual, createContainer, expected, kept, removeMapContainer } from './helpers.ts';

describe('keepProjections option', () => {
  let map: LeafletMap;
  let container: HTMLDivElement;

  beforeEach(() => {
    container = createContainer();
    map = new LeafletMap(container, { center: [55.8, 37.6], zoom: 6 });
  });
  afterEach(() => {
    removeMapContainer(map, container);
  });

  it('is off by default: Leaflet projects, keeps nothing and makes new points on each zoom', () => {
    const layers: any[] = [
      new Polyline([
        [55.8, 37.6],
        [56.1, 38.2],
      ]),
      new Polygon([
        [55.8, 37.6],
        [56.1, 38.2],
        [56, 39],
      ]),
      new Rectangle([
        [55, 37],
        [56, 38],
      ]),
    ].map((layer) => layer.addTo(map));
    const before = layers.map((layer) => layer._rings[0][0]);
    map.setZoom(7, { animate: false });
    layers.forEach((layer, i) => {
      expect(layer._rings[0][0]).not.toBe(before[i]);
      expect(actual(layer)).toEqual(expected(layer));
      layer.redraw();
      layer.remove();
      expect(Object.getOwnPropertySymbols(layer)).toEqual([]);
    });
  });

  it('turns on per layer', () => {
    const on: any = new Polyline(
      [
        [55.8, 37.6],
        [56.1, 38.2],
      ],
      { keepProjections: true },
    ).addTo(map);
    const off: any = new Polyline([
      [55.8, 37.6],
      [56.1, 38.2],
    ]).addTo(map);
    expect(kept(on)).toBeDefined();
    expect(kept(off)).toBeUndefined();
    const before = on._rings[0][0];
    map.setZoom(7, { animate: false });
    expect(on._rings[0][0]).toBe(before);
    expect(actual(on)).toEqual(actual(off));
  });

  it('turns on for all polylines and polygons with mergeOptions', () => {
    Polyline.mergeOptions({ keepProjections: true });
    try {
      const layers = [
        new Polyline([
          [55.8, 37.6],
          [56.1, 38.2],
        ]),
        new Polygon([
          [55.8, 37.6],
          [56.1, 38.2],
          [56, 39],
        ]),
        new Rectangle([
          [55, 37],
          [56, 38],
        ]),
      ].map((layer) => layer.addTo(map));
      for (const layer of layers) expect(kept(layer)).toBeDefined();
      const off = new Polyline(
        [
          [55.8, 37.6],
          [56.1, 38.2],
        ],
        { keepProjections: false },
      ).addTo(map);
      expect(kept(off)).toBeUndefined();
    } finally {
      Polyline.mergeOptions({ keepProjections: false });
    }
  });

  it('turns on for the layers of a GeoJSON layer', () => {
    const geojson = new GeoJSON(
      {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: {},
            geometry: {
              type: 'LineString',
              coordinates: [
                [37.6, 55.8],
                [38.2, 56.1],
              ],
            },
          },
          {
            type: 'Feature',
            properties: {},
            geometry: {
              type: 'MultiPolygon',
              coordinates: [
                [
                  [
                    [37, 55],
                    [38, 55],
                    [38, 56],
                  ],
                ],
                [
                  [
                    [39, 55],
                    [40, 56],
                    [39, 56],
                  ],
                ],
              ],
            },
          },
        ],
      },
      { keepProjections: true },
    ).addTo(map);
    const layers = geojson.getLayers() as any[];
    expect(layers).toHaveLength(2);
    map.setZoom(8, { animate: false });
    for (const layer of layers) {
      expect(kept(layer)).toBeDefined();
      expect(actual(layer)).toEqual(expected(layer));
    }
  });

  it('can be turned off on a layer that kept projections', () => {
    const polyln: any = new Polyline(
      [
        [55.8, 37.6],
        [56.1, 38.2],
      ],
      { keepProjections: true },
    ).addTo(map);
    polyln.options.keepProjections = false;
    polyln.redraw();
    expect(kept(polyln)).toBeUndefined();
    map.setZoom(7, { animate: false });
    expect(kept(polyln)).toBeUndefined();
    expect(actual(polyln)).toEqual(expected(polyln));
  });

  it('installs once', () => {
    const proto = Polyline.prototype as any;
    const methods = [proto._projectLatlngs, proto.redraw, proto.onRemove];
    install(L);
    install(L);
    expect([proto._projectLatlngs, proto.redraw, proto.onRemove]).toEqual(methods);
    expect(Object.keys(proto)).toEqual([]);
  });
});
