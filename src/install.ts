// Keeps each polyline's CRS projections between zooms. Leaflet projects every vertex again on each zoom (copy the
// LatLng, run the projection, allocate a Point, then transform and offset it), though only the transform and offset
// depend on the zoom. An opted-in layer keeps the projected x, y in one Float64Array (16 bytes per vertex) and on a
// zoom only transforms them, moving the Points it made on the zoom before rather than allocating new ones.
// oxlint-disable unicorn/no-new-array -- arrays of a known length, filled right after
import type * as Leaflet from 'leaflet';

/** The Leaflet namespace, as `import * as L from 'leaflet'` or the global `L`. */
export type LeafletNamespace = Pick<typeof Leaflet, 'CRS' | 'LatLng' | 'LineUtil' | 'Point' | 'Polyline'>;

/** Options this plugin adds to `Polyline`, `Polygon` and `Rectangle`. */
export interface KeepProjectionsOptions {
  /**
   * Keep the vertices' projections between zooms: zooms get faster for 16 bytes per vertex. Coordinates changed in
   * place then need `redraw()`, as Leaflet documents. Default false.
   */
  keepProjections?: boolean;
}

declare module 'leaflet' {
  // oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type -- adds the option
  interface PolylineOptions extends KeepProjectionsOptions {}
  // oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type -- passed to its layers
  interface GeoJSONOptions extends KeepProjectionsOptions {}
}

// The parts of Leaflet's internals used here, as of 2.0.0-beta.5 and beta.6.
interface Point {
  x: number;
  y: number;
  _subtract(p: Point): Point;
}
interface Transformation {
  _transform(p: Point, scale?: number): Point;
}
interface Crs {
  latLngToPoint: unknown;
  projection: { project(latlng: unknown): { x: number; y: number } };
  transformation: Transformation;
  scale(zoom: number): number;
}
interface Bounds {
  extend(p: Point): unknown;
}
type Nested = unknown[];
interface Layer {
  options: KeepProjectionsOptions;
  _latlngs: Nested;
  _rings: Point[][];
  _map: { options: { crs: Crs }; _zoom: number };
  _renderer: { _pathZoom: number | undefined; _pathOrigin: Point; _latLngToLayerPoint(latlng: unknown): Point };
  _projectLatlngs(latlngs: Nested, result: Point[][], bounds: Bounds): void;
  [KEPT]?: Kept;
}
type ProjectLatlngs = (this: Layer, latlngs: Nested, result: Point[][], bounds: Bounds) => void;

/** The CRS projections of a layer's vertices, kept between zooms. */
interface Kept {
  crs: Crs;
  /** projected x, y of each vertex, ring after ring */
  xy: Float64Array;
  /** the rings projected, by index */
  rings: (unknown[] | undefined)[];
  /** where each ring's vertices start in xy */
  starts: number[];
  /** the layer points made for each ring, moved on the next zoom */
  points: Point[][];
  /** the _rings of the projection under way, and the index of the next of the layer's own rings in it */
  pass: Point[][] | undefined;
  next: number;
}

const KEPT: unique symbol = Symbol('keptProjections');
// Shared by every copy of this module, so that two copies don't wrap the methods twice.
const INSTALLED = Symbol.for('leaflet-keep-projections');

/**
 * Adds the `keepProjections` option to Leaflet's `Polyline` (and so to `Polygon`, `Rectangle` and the layers
 * `GeoJSON` makes). Installing again, or into a Leaflet that has it, does nothing.
 */
export function install(L: LeafletNamespace): void {
  const proto = L.Polyline.prototype as unknown as Record<PropertyKey, unknown> & Layer;
  if (proto[INSTALLED]) return;

  const { LatLng, LineUtil, Point } = L;
  const latLngToPoint = L.CRS.latLngToPoint;
  const projectLatlngs = proto._projectLatlngs as ProjectLatlngs;
  // Polyline's own redraw and onRemove if it has them (Leaflet's don't), else Path's, looked up on each call so
  // that patches made to Path's later still reach polylines
  type Method = (this: Layer, ...args: unknown[]) => unknown;
  const parent = Object.getPrototypeOf(proto) as Record<string, Method>;
  const ownMethod = (name: 'redraw' | 'onRemove') => (Object.hasOwn(proto, name) ? (proto[name] as Method) : undefined);
  const redraw = ownMethod('redraw');
  const onRemove = ownMethod('onRemove');

  const define = (name: PropertyKey, value: unknown) =>
    Object.defineProperty(proto, name, { value, writable: true, configurable: true, enumerable: false });

  define('_projectLatlngs', function (this: Layer, latlngs: Nested, result: Point[][], bounds: Bounds) {
    if (!this.options.keepProjections) {
      // turned off on a live layer: what was kept may go stale meanwhile
      if (this[KEPT]) this[KEPT] = undefined;
      projectLatlngs.call(this, latlngs, result, bounds);
    } else if (LineUtil.isFlat(latlngs as never)) {
      result.push(ringToLayerPoints(this, latlngs, result, bounds));
    } else {
      // forEach as Leaflet, which skips holes in a sparse array
      latlngs.forEach((inner) => this._projectLatlngs(inner as Nested, result, bounds));
    }
  });

  // The kept projections are of the coordinates as they were: dropped on a redraw, which follows any change of
  // them (setLatLngs and addLatLng call it), and on removal.
  define('redraw', function (this: Layer) {
    if (this[KEPT]) this[KEPT] = undefined;
    return (redraw ?? parent.redraw!).call(this);
  });
  define('onRemove', function (this: Layer, map: unknown) {
    if (this[KEPT]) this[KEPT] = undefined;
    return (onRemove ?? parent.onRemove!).call(this, map);
  });

  // last, so that an install that failed partway isn't taken for done
  define(INSTALLED, true);

  // The layer points of a ring, from the kept projections when there are some.
  function ringToLayerPoints(layer: Layer, latlngs: Nested, result: Point[][], bounds: Bounds): Point[] {
    const renderer = layer._renderer;
    // only the layer's own rings, not others a plugin may project
    const own = result === layer._rings;
    // the ring's index among the layer's own rings, which rings a subclass adds to the result don't shift: each
    // projection starts a new _rings
    const last = layer[KEPT];
    const k = last?.pass === result ? last.next : 0;
    const c = own ? keptProjections(layer, latlngs, k) : undefined;
    if (!c) {
      const ring = latlngs.map((latlng) => renderer._latLngToLayerPoint(latlng));
      for (const p of ring) bounds.extend(p);
      return ring;
    }

    const { xy } = c;
    const t = c.crs.transformation;
    const start = c.starts[k]!;
    const len = latlngs.length;
    // as Map#project
    const scale = c.crs.scale(renderer._pathZoom ?? layer._map._zoom);
    const origin = renderer._pathOrigin;
    // the points made for this ring on the last zoom are moved rather than made again: a million new points cost
    // more than projecting them
    const made = c.points[k];
    const reuse = made?.length === len;
    const ring: Point[] = reuse ? made : new Array(len);
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (let i = 0; i < len; i++) {
      const j = 2 * (start + i);
      const p = reuse ? ring[i]! : (ring[i] = new Point(0, 0) as unknown as Point);
      p.x = xy[j]!;
      p.y = xy[j + 1]!;
      // as crs.latLngToPoint and the renderer's offset
      t._transform(p, scale)._subtract(origin);
      const x = p.x;
      const y = p.y;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
    c.points[k] = ring;
    c.pass = result;
    c.next = k + 1;
    if (len) {
      bounds.extend(new Point(minX, minY) as unknown as Point);
      bounds.extend(new Point(maxX, maxY) as unknown as Point);
    }
    return ring;
  }

  // The kept projections, with the k-th ring's points: kept from before if the ring at that place is the same array
  // of the same length, else projected now (and the rings after it on their turn). Undefined for a CRS with its own
  // latLngToPoint, or a ring beyond the vertices counted.
  function keptProjections(layer: Layer, latlngs: Nested, k: number): Kept | undefined {
    const crs = layer._map.options.crs;
    const len = latlngs.length;
    let c = layer[KEPT];
    if (k === 0) {
      if (crs.latLngToPoint !== latLngToPoint) {
        c = undefined;
      } else {
        const n = 2 * countPoints(layer._latlngs);
        if (c?.crs !== crs || c.xy.length !== n) {
          // arrays of the right size: a layer of a few points shouldn't carry room for 17 rings
          const r = countRings(layer._latlngs);
          c = {
            crs,
            xy: new Float64Array(n),
            rings: new Array(r),
            starts: new Array(r + 1),
            points: new Array(r),
            pass: undefined,
            next: 0,
          };
          c.starts[0] = 0;
        }
      }
      layer[KEPT] = c;
    }
    const start = c?.starts[k];
    if (!c || start === undefined || 2 * (start + len) > c.xy.length) return undefined;

    if (c.rings[k] !== latlngs || c.starts[k + 1]! - start !== len) {
      // recorded once projected, so that a projection that throws leaves nothing half done
      c.rings.fill(undefined, k);
      for (let i = 0; i < len; i++) {
        const p = crs.projection.project(new LatLng(latlngs[i] as never));
        c.xy[2 * (start + i)] = p.x;
        c.xy[2 * (start + i) + 1] = p.y;
      }
      c.rings[k] = latlngs;
      c.starts[k + 1] = start + len;
    }
    return c;
  }

  // reduce, like forEach, skips holes in a sparse array
  function countPoints(latlngs: Nested): number {
    if (LineUtil.isFlat(latlngs as never)) return latlngs.length;
    return latlngs.reduce((n: number, inner) => n + countPoints(inner as Nested), 0);
  }

  function countRings(latlngs: Nested): number {
    if (LineUtil.isFlat(latlngs as never)) return 1;
    return latlngs.reduce((n: number, inner) => n + countRings(inner as Nested), 0);
  }
}
