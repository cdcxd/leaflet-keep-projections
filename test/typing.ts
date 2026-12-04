// Type-checked only (tsc --noEmit): the option is typed for TypeScript users.
import { GeoJSON, Polyline, Polygon } from 'leaflet';
import type { KeepProjectionsOptions } from '../src/index.ts';

export const typed = () => {
  Polyline.mergeOptions({ keepProjections: true });
  return [
    new Polyline([[1, 1]], { keepProjections: true }),
    new Polygon([[1, 1]], { keepProjections: false }),
    new GeoJSON(undefined, { keepProjections: true }),
  ];
};

export const options: KeepProjectionsOptions = { keepProjections: true };
