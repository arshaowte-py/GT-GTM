// Street maps for the admin (Leaflet + OpenStreetMap tiles, no key needed), loaded on first use.
let ready = null;
export function leaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (!ready) ready = new Promise((ok, bad) => {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css'; document.head.append(css);
    const js = document.createElement('script'); js.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js';
    js.onload = () => ok(window.L); js.onerror = () => { ready = null; bad(new Error('map_load')); }; document.head.append(js);
  });
  return ready;
}
export const PUNE = [18.5204, 73.8567];
/** A map in `el`, or the one already there. Light tiles so pins stand out. */
export function makeMap(L, el, { zoom = 12 } = {}) {
  if (el._map) return el._map;
  const m = L.map(el, { zoomControl: true, scrollWheelZoom: true, attributionControl: true }).setView(PUNE, zoom);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, className: 'osm-soft', referrerPolicy: 'strict-origin-when-cross-origin',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(m);
  el._map = m;
  return m;
}
export const pin = (L, label, cls = '') => L.divIcon({ className: '', html: `<div class="mpin ${cls}"><b>${label}</b></div>`, iconSize: [30, 30], iconAnchor: [15, 30] });
