// Installs the plugin into the Leaflet that `import 'leaflet'` resolves to.
import * as L from 'leaflet';
import { install } from './install.js';

install(L);

export { install };
export type { KeepProjectionsOptions, LeafletNamespace } from './install.js';
