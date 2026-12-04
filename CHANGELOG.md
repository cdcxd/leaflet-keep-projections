# Changelog

## 0.1.0

- First release: the `keepProjections` option for Leaflet 2's `Polyline`, `Polygon`, `Rectangle` and the layers
  `GeoJSON` makes. An opted-in layer keeps its vertices' CRS projections between zooms (16 bytes per vertex) and moves
  its layer points rather than making new ones, so zooms skip the projection. Output is bit-identical to Leaflet's.
