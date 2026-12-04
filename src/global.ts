// For a <script> after Leaflet's global build: installs the plugin into the global `L`.
import { install, type LeafletNamespace } from './install.js';

const L = (globalThis as { L?: LeafletNamespace }).L;
if (!L) throw new Error('leaflet-keep-projections: load Leaflet (leaflet-global.js) first');
install(L);
