// oxlint-disable typescript/no-explicit-any -- the specs read Leaflet internals
import { Bounds, LatLng, LineUtil, Point, ProjectedCRS, Transformation, type LeafletMap } from 'leaflet';

export function createContainer(): HTMLDivElement {
  const container = document.createElement('div');
  Object.assign(container.style, { position: 'absolute', top: '0px', left: '0px', width: '400px', height: '400px' });
  document.body.append(container);
  return container;
}

export function removeMapContainer(map: LeafletMap | undefined, container: HTMLElement): void {
  map?.remove();
  container.remove();
}

/** The layer points of each ring as the renderer projects one point: Leaflet's own path. */
export function expected(layer: any): number[][][] {
  const out: number[][][] = [];
  const walk = (latlngs: any) => {
    if (LineUtil.isFlat(latlngs)) {
      out.push(latlngs.map((ll: any) => layer._renderer._latLngToLayerPoint(ll)).map((p: Point) => [p.x, p.y]));
    } else {
      latlngs.forEach(walk);
    }
  };
  walk(layer._latlngs);
  return out;
}

/** The layer points of each ring as projected. */
export const actual = (layer: any): number[][][] => layer._rings.map((ring: Point[]) => ring.map((p) => [p.x, p.y]));

/** The projections a layer keeps, if any. */
export function kept(layer: object): { xy: Float64Array } | undefined {
  const symbol = Object.getOwnPropertySymbols(layer).find((s) => s.description === 'keptProjections');
  return symbol && (layer as any)[symbol];
}

/** A projected CRS with an affine projection and resolutions that aren't powers of 2. */
export class TestCRS extends ProjectedCRS {
  static resolutions = [100, 50, 20, 10, 3];
  static transformation = new Transformation(1, 1000, -1, 2000);
  static projection = {
    bounds: new Bounds([-1000, -2000], [1000, 2000]),
    project: ({ lat, lng }: LatLng) => new Point(lng * 10, lat * 10),
    unproject: ({ x, y }: Point) => new LatLng(y / 10, x / 10),
  } as any;
}
