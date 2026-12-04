// One benchmark case in a fresh headless Chromium: memory per vertex and zoom times for polylines drawn on a Canvas.
// The data starts in view; each round zooms in by 3 and back out. Usage: node bench/case.mts one|many stock|off|on. Prints one JSON line. bench/run.mts runs every case.
// oxlint-disable no-await-in-loop -- the zooms run in order
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

declare const L: any;
declare const map: any;

const [data = 'one', variant = 'on'] = process.argv.slice(2);
if (!['one', 'many'].includes(data) || !['stock', 'off', 'on'].includes(variant)) {
  throw new Error('usage: node bench/case.mts one|many stock|off|on');
}
const median = (a: number[]) => a.toSorted((x, y) => x - y)[a.length >> 1]!;
const root = fileURLToPath(new URL('../', import.meta.url));

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
  await page.setContent('<div id="map" style="width:1024px;height:768px"></div>');
  await page.addScriptTag({ path: `${root}node_modules/leaflet/dist/leaflet-global.js` });
  if (variant !== 'stock') await page.addScriptTag({ path: `${root}dist/leaflet-keep-projections.global.js` });
  const cdp = await page.context().newCDPSession(page);
  const heap = async () => {
    await cdp.send('HeapProfiler.collectGarbage');
    const h: any = await cdp.send('Runtime.getHeapUsage');
    return h.usedSize + (h.backingStorageSize ?? 0) + (h.embedderHeapUsedSize ?? 0);
  };

  const vertices = await page.evaluate((which) => {
    const m = new L.Map('map', { preferCanvas: true, zoomAnimation: false, fadeAnimation: false });
    (window as any).map = m;
    let s = 7;
    const rnd = () => (s = (s * 1103515245 + 12345) >>> 0) / 4294967296;
    const walk = (n: number, lat: number, lng: number) => {
      const out: [number, number][] = [];
      for (let i = 0; i < n; i++) {
        lat += (rnd() - 0.5) * 0.002;
        lng += (rnd() - 0.5) * 0.003;
        out.push([lat, lng]);
      }
      return out;
    };
    const lines =
      which === 'one'
        ? [walk(1_000_000, 40, 116)]
        : Array.from({ length: 20_000 }, () => walk(20, 39 + rnd() * 2, 115 + rnd() * 2));
    (window as any).lines = lines;
    let south = 90,
      west = 180,
      north = -90,
      east = -180;
    for (const l of lines) {
      for (const [lat, lng] of l) {
        south = Math.min(south, lat);
        north = Math.max(north, lat);
        west = Math.min(west, lng);
        east = Math.max(east, lng);
      }
    }
    // all of it in view, zoomed in by 3 and back
    m.fitBounds(
      [
        [south, west],
        [north, east],
      ],
      { animate: false },
    );
    return lines.reduce((n, l) => n + l.length, 0);
  }, data);
  const before = await heap();
  await page.evaluate((keep) => {
    const options = { keepProjections: keep, interactive: false };
    (window as any).layers = (window as any).lines.map((l: unknown) => new L.Polyline(l, options).addTo(map));
    (window as any).lines = undefined;
  }, variant === 'on');
  // the layers' latlngs and points, without the source arrays dropped above
  const added = await heap();

  const zoomIn: number[] = [];
  const zoomOut: number[] = [];
  for (let i = 0; i < 6; i++) {
    for (const [dz, times] of [
      [3, zoomIn],
      [-3, zoomOut],
    ] as const) {
      const ms = await page.evaluate(
        (by) =>
          new Promise<number>((resolve) => {
            const t0 = performance.now();
            map.setZoom(map.getZoom() + by, { animate: false });
            requestAnimationFrame(() => resolve(performance.now() - t0));
          }),
        dz,
      );
      if (i > 0) times.push(ms); // the first round warms up
    }
  }
  const zoomed = await heap();
  console.log(
    JSON.stringify({
      data,
      variant,
      vertices,
      bytesPerVertex: (added - before) / vertices,
      bytesPerVertexAfterZooms: (zoomed - before) / vertices,
      zoomInMs: median(zoomIn),
      zoomOutMs: median(zoomOut),
    }),
  );
} finally {
  await browser.close();
}
