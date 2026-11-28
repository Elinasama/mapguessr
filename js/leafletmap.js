/**
 * 基于 Leaflet + OpenStreetMap 瓦片的猜测地图。
 * - 免费、无需 API Key，可缩放到街道级精度
 * - 点击落点，提交后显示真实位置、连线与误差距离
 */
import { getLang, locale } from './i18n.js?v=10';

const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const WORLD_VIEW = { center: [22, 12], zoom: 2 };

// 国名标注：仅在低缩放时补足中文国名，放大后交给 OSM 瓦片自带的地名
const LABEL_TIERS = [
  { maxZoom: 2.5, minArea: 1200000 },
];

const mkIcon = (cls, size, text = '') => window.L.divIcon({
  className: 'mk-wrap',
  html: `<span class="${cls}">${text}</span>`,
  iconSize: size,
  iconAnchor: [size[0] / 2, size[1] / 2],
});

const mkLabel = (text) => window.L.divIcon({
  className: 'mk-wrap',
  html: `<span class="mk-dist">${text}</span>`,
  iconSize: [0, 0],
  iconAnchor: [0, 0],
});

const countryIcon = (name) => window.L.divIcon({
  className: 'map-label-wrap',
  html: `<span class="map-label">${name}</span>`,
  iconSize: [0, 0],
  iconAnchor: [0, 0],
});

export class LeafletMap {
  constructor(el, { onPick, onTileError } = {}) {
    if (!window.L) throw new Error('Leaflet 未能加载，地图不可用。');
    this.onPick = onPick;
    this.onTileError = onTileError;
    this.locked = false;
    this.guess = null;

    this.map = window.L.map(el, {
      center: WORLD_VIEW.center,
      zoom: WORLD_VIEW.zoom,
      minZoom: 2,
      maxZoom: 19,
      zoomSnap: 0.5,
      zoomControl: false,
      worldCopyJump: true,
      maxBounds: [[-85, -190], [85, 190]],
      maxBoundsViscosity: 0.7,
      attributionControl: true,
    });

    this.tiles = window.L.tileLayer(TILE_URL, {
      maxZoom: 19,
      crossOrigin: true,
      attribution: `&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> ${getLang() === 'en' ? 'contributors' : '贡献者'}`,
    }).addTo(this.map);

    let tileErrors = 0;
    this.tiles.on('tileerror', () => {
      tileErrors += 1;
      if (tileErrors === 3 && this.onTileError) this.onTileError();
    });

    this.layer = window.L.layerGroup().addTo(this.map);
    this.labelLayer = window.L.layerGroup().addTo(this.map);
    this.map.on('zoomend', () => this._renderLabels());
    this.map.on('click', (e) => {
      if (this.locked || !this.onPick) return;
      const lat = Math.max(-85, Math.min(85, e.latlng.lat));
      const lng = ((((e.latlng.lng + 540) % 360) + 360) % 360) - 180;
      this.onPick({ lat: Number(lat.toFixed(4)), lng: Number(lng.toFixed(4)) });
    });
  }

  async loadLabels(url) {
    try {
      const res = await fetch(url);
      if (!res.ok) return;
      this._countryLabels = await res.json();
      this._renderLabels();
    } catch (err) {
      console.warn('国名标注加载失败', err);
    }
  }

  _renderLabels() {
    if (!this._countryLabels) return;
    const zoom = this.map.getZoom();
    const tier = LABEL_TIERS.find((t) => zoom <= t.maxZoom);
    this.labelLayer.clearLayers();
    if (!tier) return;
    const size = this.map.getSize();
    const placed = [];
    for (const c of this._countryLabels) {
      if (c.area < tier.minArea) continue;
      const pt = this.map.latLngToContainerPoint([c.lat, c.lng]);
      if (pt.x < -30 || pt.y < -14 || pt.x > size.x + 30 || pt.y > size.y + 14) continue;
      // 简单的碰撞检测，避免国名叠在一起
      if (placed.some((p) => Math.abs(p.x - pt.x) < 54 && Math.abs(p.y - pt.y) < 16)) continue;
      placed.push(pt);
      const name = getLang() === 'en' && c.nameEn ? c.nameEn : c.name;
      window.L.marker([c.lat, c.lng], {
        icon: countryIcon(name),
        interactive: false,
        keyboard: false,
      }).addTo(this.labelLayer);
    }
  }

  setGuess({ lat, lng }) {
    this.guess = { lat, lng };
    this.layer.clearLayers();
    window.L.marker([lat, lng], { icon: mkIcon('mk-guess', [16, 16]), keyboard: false })
      .addTo(this.layer);
  }

  setAnswer({ lat, lng }, distanceKm) {
    this.layer.clearLayers();
    const guess = this.guess;
    if (guess) {
      window.L.polyline([[guess.lat, guess.lng], [lat, lng]], {
        color: '#5eead4',
        weight: 2,
        opacity: 0.85,
        dashArray: '6 8',
      }).addTo(this.layer);
      window.L.marker([guess.lat, guess.lng], { icon: mkIcon('mk-guess', [16, 16]), keyboard: false })
        .addTo(this.layer);
    }
    window.L.marker([lat, lng], { icon: mkIcon('mk-answer', [18, 18]), keyboard: false })
      .addTo(this.layer);

    if (guess) {
      const label = distanceKm < 1
        ? `${Math.round(distanceKm * 1000)} m`
        : `${Math.round(distanceKm).toLocaleString(locale())} km`;
      window.L.marker([(guess.lat + lat) / 2, (guess.lng + lng) / 2], {
        icon: mkLabel(label),
        interactive: false,
      }).addTo(this.layer);
    }

    const pts = guess ? [[guess.lat, guess.lng], [lat, lng]] : [[lat, lng]];
    this.map.fitBounds(window.L.latLngBounds(pts), { padding: [40, 40], maxZoom: 6 });
  }

  clear() {
    this.guess = null;
    this.locked = false;
    this.layer.clearLayers();
    this.map.setView(WORLD_VIEW.center, WORLD_VIEW.zoom, { animate: false });
  }

  lock() {
    this.locked = true;
  }

  zoomIn() {
    this.map.zoomIn();
  }

  zoomOut() {
    this.map.zoomOut();
  }

  resetView() {
    this.map.setView(WORLD_VIEW.center, WORLD_VIEW.zoom);
  }
}
