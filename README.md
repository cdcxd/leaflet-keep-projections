# leaflet-keep-projections

Faster zooms for big polylines and polygons in [Leaflet](https://leafletjs.com/) 2.

On every zoom, Leaflet projects each vertex of a `Polyline` again: it copies the `LatLng`, runs the CRS's projection
(trigonometry for Web Mercator, proj4 or similar for a custom CRS), allocates a `Point`, then scales and offsets it.
Only the scale and offset depend on the zoom. This plugin adds a `keepProjections` option: a layer with it keeps its
projected coordinates in one `Float64Array` (16 bytes per vertex) and, on a zoom, only scales and offsets them, moving
the `Point`s it made on the zoom before rather than allocating new ones. The drawn points are bit-identical to
Leaflet's.

It is opt-in per layer, so layers without the option run Leaflet's own code and cost nothing more.

## Numbers

| data                           | layers                    |         memory | zoom in | zoom out |
| ------------------------------ | ------------------------- | -------------: | ------: | -------: |
| one line, 1,000,000 vertices   | Leaflet                   |  52.0 B/vertex |  193 ms |   208 ms |
|                                | plugin loaded, option off |  52.0 B/vertex |  196 ms |   205 ms |
|                                | `keepProjections: true`   |  68.0 B/vertex |   23 ms |    36 ms |
| 20,000 lines, 20 vertices each | Leaflet                   | 134.9 B/vertex |   86 ms |   113 ms |
|                                | plugin loaded, option off | 134.9 B/vertex |   84 ms |   111 ms |
|                                | `keepProjections: true`   | 163.5 B/vertex |   44 ms |    73 ms |

Headless Chromium 156 through Playwright on a Ryzen 9 3900X (Linux), Canvas renderer, `zoomAnimation: false`. The data
starts in view; a zoom is timed from `setZoom(±3)` to the next animation frame, the median of 5 rounds after a warm-up,
then the median of 5 processes. Memory is the V8 heap plus typed-array backing stores plus the Blink heap after a GC,
for the layers only (their `LatLng`s, points and kept projections), per vertex, once added. Run it with
`bun run bench`.

The cost is 16 bytes per vertex plus about 250 bytes per layer. Zooming out gains less than zooming in when more
vertices come into view, since clipping, simplifying and drawing them take the rest of the time.

## Install

```sh
npm install leaflet-keep-projections
```

With a bundler or native ES modules, import it once, after or alongside Leaflet:

```js
import { Polyline } from 'leaflet';
import 'leaflet-keep-projections';

new Polyline(manyLatLngs, { keepProjections: true }).addTo(map);
```

With Leaflet's global build, load the script after Leaflet:

```html
<script src="https://unpkg.com/leaflet@2.0.0-beta.6/dist/leaflet-global.js"></script>
<script src="https://unpkg.com/leaflet-keep-projections@0.1.0/dist/leaflet-keep-projections.global.js"></script>
<script>
  new L.Polyline(manyLatLngs, { keepProjections: true }).addTo(map);
</script>
```

If your code has its own Leaflet namespace (several copies of Leaflet, or a namespace built by hand), install into it:

```js
import * as L from 'leaflet';
import { install } from 'leaflet-keep-projections/install';

install(L);
```

Installing is idempotent.

## Usage

`keepProjections` is an option of `Polyline`, and so of `Polygon` and `Rectangle`:

```js
new Polygon(latlngs, { keepProjections: true });
```

`GeoJSON` passes its options to the layers it makes, so its lines and polygons take it too:

```js
new GeoJSON(data, { keepProjections: true });
```

To turn it on for every polyline and polygon, set it as a default:

```js
Polyline.mergeOptions({ keepProjections: true });
```

TypeScript users get the option typed on `PolylineOptions` and `GeoJSONOptions` once they import the package.

## Caveats

Each applies only to layers with `keepProjections: true`.

- **Coordinates changed in place need `redraw()`.** Leaflet already documents `redraw()` after changing a path's
  coordinates in place, but without it, stock Leaflet also picks up the change on the next zoom. An opted-in layer
  keeps drawing the old coordinates until `redraw()`, `setLatLngs()`, `addLatLng()` or removing and re-adding the
  layer. Replacing, inserting or removing a whole ring in place is picked up on the next zoom. Calling `_reset()` or
  `_project()` instead of `redraw()` doesn't drop the kept projections.
- **The `Point`s in the layer's `_rings` and `_parts` are moved in place on a zoom.** Code that keeps them across zooms
  should copy them.
- **Overrides of `Map#project` or of the renderer's `_latLngToLayerPoint` are not called** for the layer's vertices.
  A CRS that overrides `latLngToPoint` itself is honoured: such layers project as stock Leaflet does and keep nothing.
  A CRS's `projection`, `transformation` and `scale` may be overridden as usual.
- A plugin that calls `_projectLatlngs` with its own result array gets Leaflet's own projection. A subclass may add
  rings of its own to `_rings`; the plugin never moves their points.

## Compatibility

Leaflet `2.0.0-beta.5` and later 2.x. It relies on Leaflet internals (`Polyline#_projectLatlngs`, `_rings`, the
renderer's `_pathZoom` and `_pathOrigin`, `Transformation#_transform`), which a future Leaflet release may change; the
test suite checks the plugin against Leaflet's own projection in Chromium, Firefox and WebKit, and against
`2.0.0-beta.5` in Chromium. Leaflet 1.x is not supported.

## Development

```sh
bun install
bun run check   # format check, lint, build, typecheck, tests in Chromium
TEST_BROWSER=firefox bun run test
bun run bench
```

Tests run in a real browser through Vitest and Playwright (`bunx playwright install chromium` once).

To release, bump `version` in `package.json` and add its section to `CHANGELOG.md` on `main`. The release workflow
stages the package on npm for approval, then tags `vX.Y.Z` and creates the GitHub release.

## License

MIT
