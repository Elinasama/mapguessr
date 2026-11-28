/**
 * 猜测地图：MapLibre GL + OpenFreeMap 矢量瓦片（免费、无需 Key）。
 * 强制使用英文地名（name_en → name:latin → name），避免日本等地区显示本地文字。
 * 对外接口与旧 Leaflet 版本保持一致，main.js 无需改动调用方式。
 */
import { locale } from './i18n.js?v=10';

const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const WORLD_CENTER = [12, 22]; // [lng, lat]
const WORLD_ZOOM = 2;
const EN_FIELD = ['coalesce', ['get', 'name_en'], ['get', 'name:latin'], ['get', 'name']];

export class LeafletMap {
  constructor(el, { onPick, onTileError } = {}) {
    if (!window.maplibregl) throw new Error('MapLibre 未能加载，地图不可用。');
    this.onPick = onPick;
    this.onTileError = onTileError;
    this.locked = false;
    this.guess = null;
    this.markers = [];
    this._tileErrors = 0;

    this.map = new window.maplibregl.Map({
      container: el,
      style: STYLE_URL,
      center: WORLD_CENTER,
      zoom: WORLD_ZOOM,
      minZoom: 2,
      maxZoom: 19,
      dragRotate: false,
      pitchWithRotate: false,
      attributionControl: false,
    });

    this.map.addControl(new window.maplibregl.AttributionControl({
      compact: true,
      customAttribution: '© <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> · © <a href="https://openmaptiles.org" target="_blank" rel="noopener">OpenMapTiles</a> · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
    }), 'bottom-right');

    this.map.on('load', () => {
      this._forceEnglishLabels();
      const canvas = this.map.getCanvas();
      if (canvas) canvas.style.cursor = 'crosshair';
    });
    this.map.on('style.load', () => this._forceEnglishLabels());

    this.map.on('click', (e) => {
      if (this.locked || !this.onPick) return;
      const lat = Math.max(-85, Math.min(85, e.lngLat.lat));
      const lng = ((((e.lngLat.lng + 540) % 360) + 360) % 360) - 180;
      this.onPick({ lat: Number(lat.toFixed(4)), lng: Number(lng.toFixed(4)) });
    });

    this.map.on('error', (e) => {
      if (!e || !e.sourceId) return;
      this._tileErrors += 1;
      if (this._tileErrors === 3 && this.onTileError) this.onTileError();
    });
  }

  /** 把所有含地名的符号图层强制成英文。 */
  _forceEnglishLabels() {
    const style = this.map.getStyle();
    if (!style || !Array.isArray(style.layers)) return;
    for (const layer of style.layers) {
      if (layer.type !== 'symbol') continue;
      const field = layer.layout && layer.layout['text-field'];
      if (!field || !JSON.stringify(field).includes('name')) continue;
      try {
        this.map.setLayoutProperty(layer.id, 'text-field', EN_FIELD);
      } catch (err) { /* 某些图层可能已移除，忽略 */ }
    }
  }

  // 矢量底图自带地名，不再需要额外的国名标注层
  loadLabels() { return Promise.resolve(); }

  _clearMarkers() {
    for (const marker of this.markers) marker.remove();
    this.markers = [];
  }

  _marker(lng, lat, className, text = '') {
    const el = document.createElement('span');
    el.className = className;
    if (text) el.textContent = text;
    const marker = new window.maplibregl.Marker({ element: el, anchor: 'center' })
      .setLngLat([lng, lat])
      .addTo(this.map);
    this.markers.push(marker);
    return marker;
  }

  _clearLine() {
    const src = this.map.getSource('mg-line');
    if (src) src.setData({ type: 'FeatureCollection', features: [] });
  }

  _drawLine(coords) {
    const data = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'LineString', coordinates: coords },
    };
    const src = this.map.getSource('mg-line');
    if (src) {
      src.setData(data);
      return;
    }
    this.map.addSource('mg-line', { type: 'geojson', data });
    this.map.addLayer({
      id: 'mg-line',
      type: 'line',
      source: 'mg-line',
      paint: {
        'line-color': '#5eead4',
        'line-width': 2,
        'line-opacity': 0.85,
        'line-dasharray': [2, 2],
      },
    });
  }

  setGuess({ lat, lng }) {
    this.guess = { lat, lng };
    this._clearMarkers();
    this._marker(lng, lat, 'mk-guess');
  }

  setAnswer({ lat, lng }, distanceKm) {
    if (!this.map.isStyleLoaded()) {
      this.map.once('load', () => this.setAnswer({ lat, lng }, distanceKm));
      return;
    }
    this._clearMarkers();
    const guess = this.guess;
    const coords = guess ? [[guess.lng, guess.lat], [lng, lat]] : [[lng, lat]];
    this._drawLine(coords);
    if (guess) this._marker(guess.lng, guess.lat, 'mk-guess');
    this._marker(lng, lat, 'mk-answer');
    if (guess) {
      const label = distanceKm < 1
        ? `${Math.round(distanceKm * 1000)} m`
        : `${Math.round(distanceKm).toLocaleString(locale())} km`;
      this._marker((guess.lng + lng) / 2, (guess.lat + lat) / 2, 'mk-dist-bubble', label);
    }
    if (guess) {
      const bounds = new window.maplibregl.LngLatBounds();
      coords.forEach((c) => bounds.extend(c));
      this.map.fitBounds(bounds, { padding: 40, maxZoom: 6, duration: 600 });
    } else {
      this.map.flyTo({ center: [lng, lat], zoom: 6 });
    }
  }

  clear() {
    this.guess = null;
    this.locked = false;
    this._clearMarkers();
    this._clearLine();
    this.map.jumpTo({ center: WORLD_CENTER, zoom: WORLD_ZOOM });
  }

  lock() { this.locked = true; }

  zoomIn() { this.map.zoomIn(); }

  zoomOut() { this.map.zoomOut(); }

  resetView() { this.map.easeTo({ center: WORLD_CENTER, zoom: WORLD_ZOOM }); }
}
