// The <script> build installs into the global L of Leaflet's global build.
// oxlint-disable typescript/no-explicit-any -- the global L is untyped here
import { expect, it } from 'vitest';
import leafletGlobal from '../node_modules/leaflet/dist/leaflet-global.js?raw';
import plugin from '../dist/leaflet-keep-projections.global.js?raw';
import { actual, createContainer, expected, kept, removeMapContainer } from './helpers.ts';

const run = (source: string) => {
  const script = document.createElement('script');
  script.textContent = source;
  document.head.append(script);
  script.remove();
};

it('installs into the global L', () => {
  run(leafletGlobal);
  run(plugin);
  const L = (window as any).L;
  const proto = L.Polyline.prototype;
  const methods = [proto._projectLatlngs, proto.redraw, proto.onRemove];
  // a second copy of the script finds it installed
  run(plugin);
  expect([proto._projectLatlngs, proto.redraw, proto.onRemove]).toEqual(methods);
  const container = createContainer();
  const map = new L.Map(container, { center: [55.8, 37.6], zoom: 6 });
  try {
    const polyln = new L.Polyline(
      [
        [55.8, 37.6],
        [56.1, 38.2],
      ],
      { keepProjections: true },
    ).addTo(map);
    const before = polyln._rings[0][0];
    map.setZoom(7, { animate: false });
    expect(kept(polyln)).toBeDefined();
    expect(polyln._rings[0][0]).toBe(before);
    expect(actual(polyln)).toEqual(expected(polyln));
  } finally {
    removeMapContainer(map, container);
  }
});
