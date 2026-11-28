const RAD = Math.PI / 180;
const METERS_PER_DEG = 111320;

/** 从 from 指向 to 的方位角（0–360，正北为 0，顺时针）。 */
export function bearingDeg(from, to) {
  const lat1 = from.lat * RAD;
  const lat2 = to.lat * RAD;
  const dLng = (to.lng - from.lng) * RAD;
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (Math.atan2(y, x) / RAD + 360) % 360;
}

/** 粗略的球面距离（米），只在几十公里内使用。 */
export function distanceMeters(from, to) {
  const dx = (to.lng - from.lng) * Math.cos(((from.lat + to.lat) / 2) * RAD) * METERS_PER_DEG;
  const dy = (to.lat - from.lat) * METERS_PER_DEG;
  return Math.hypot(dx, dy);
}

/**
 * Google 街景查看器封装。
 * - 全屏街景 + 原生连续行走箭头
 * - 优先选择带前进箭头的道路全景，避免卡在无法行走的照片球
 * - 每次加载带令牌，旧请求不会覆盖新回合
 * - 暴露 project(bearing, pitch) 把方位角投影成屏幕坐标，用于叠加文化热点
 */
export class StreetViewViewer {
  constructor(host) {
    this.host = host;
    this.panorama = null;
    this.service = null;
    this.onFrame = null;
    this._raf = 0;
    this._loadToken = 0;
    this._tick = this._tick.bind(this);
  }

  async init() {
    if (!window.google || !google.maps || !google.maps.StreetViewPanorama) {
      throw new Error('Google 地图脚本尚未加载');
    }
    this.panorama = new google.maps.StreetViewPanorama(this.host, {
      position: { lat: 0, lng: 0 },
      pov: { heading: 0, pitch: 0 },
      zoom: 1,
      motionTracking: false,
      fullscreenControl: false,
      addressControl: false,
      showRoadLabels: false,
      linksControl: true,
      panControl: true,
      enableCloseButton: false,
      clickToGo: false,
      disableDoubleClickZoom: true,
    });
    this.panorama.setVisible(false);
    this.service = new google.maps.StreetViewService();
    // 视角/位置变化时立即重算热点，不依赖 rAF 是否被浏览器节流
    ['pov_changed', 'zoom_changed', 'pano_changed', 'position_changed'].forEach((evt) => {
      this.panorama.addListener(evt, () => {
        if (this.onFrame) this.onFrame();
      });
    });
    this._raf = requestAnimationFrame(this._tick);
  }

  _tick() {
    this._raf = requestAnimationFrame(this._tick);
    if (this.onFrame && this.panorama) this.onFrame();
  }

  _query(lat, lng, radius, timeoutMs = 9000) {
    return new Promise((resolve) => {
      let settled = false;
      const done = (data, status) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({ data, status });
      };
      const timer = setTimeout(() => done(null, 'TIMEOUT'), timeoutMs);
      try {
        this.service.getPanorama(
          {
            location: { lat, lng },
            radius,
            source: google.maps.StreetViewSource.OUTDOOR,
          },
          (data, status) => done(data, status),
        );
      } catch (err) {
        done(null, 'ERROR');
      }
    });
  }

  /** 返回的全景若没有前进箭头，就在周围找一条可步行的道路机位。 */
  async _findWalkable(lat, lng, token) {
    const dLat = 0.0012; // 约 130 米
    const dLng = dLat / Math.max(0.2, Math.cos(lat * RAD));
    const ring = [
      [dLat, 0], [-dLat, 0], [0, dLng], [0, -dLng],
      [dLat, dLng], [dLat, -dLng], [-dLat, dLng], [-dLat, -dLng],
    ];
    const results = await Promise.all(
      ring.map(([a, b]) => this._query(lat + a, lng + b, 90)),
    );
    if (token !== this._loadToken) return null;
    const walkable = results
      .filter((r) => r.status === 'OK' && r.data && r.data.location && (r.data.links || []).length)
      .map((r) => ({
        data: r.data,
        d: distanceMeters({ lat, lng }, { lat: r.data.location.latLng.lat(), lng: r.data.location.latLng.lng() }),
      }))
      .sort((a, b) => a.d - b.d);
    return walkable.length ? walkable[0].data : null;
  }

  /** 确认 pano 真的切过去了；没切过去就补一次 setPano。 */
  _waitForPano(panoId, token) {
    return new Promise((resolve) => {
      if (this.panorama.getPano() === panoId) {
        resolve(true);
        return;
      }
      let done = false;
      const finish = (ok) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        clearTimeout(retry);
        if (listener && listener.remove) listener.remove();
        resolve(ok);
      };
      const listener = this.panorama.addListener('pano_changed', () => {
        if (this.panorama.getPano() === panoId) finish(true);
      });
      const retry = setTimeout(() => {
        if (done) return;
        if (token !== this._loadToken) {
          finish(false);
          return;
        }
        if (this.panorama.getPano() !== panoId) this.panorama.setPano(panoId);
      }, 300);
      const timer = setTimeout(() => finish(this.panorama.getPano() === panoId), 1300);
    });
  }

  /**
   * 加载某坐标附近的街景。
   * lookAt 存在且距离足够远时，初始朝向会自动对准目标景物。
   */
  async load({ lat, lng, lookAt, heading = 0, pitch = 0, zoom = 1 }) {
    const token = ++this._loadToken;

    let result = await this._query(lat, lng, 150);
    if (token !== this._loadToken) return false;
    if (result.status !== 'OK' || !result.data || !result.data.location) return false;

    let pano = result.data;
    if (!(pano.links || []).length) {
      const walkable = await this._findWalkable(lat, lng, token);
      if (token !== this._loadToken) return false;
      if (walkable) pano = walkable;
    }

    const here = pano.location.latLng;
    const pos = { lat: here.lat(), lng: here.lng() };
    let finalHeading = Number(heading) || 0;
    if (lookAt && distanceMeters(pos, lookAt) > 25) {
      finalHeading = bearingDeg(pos, lookAt);
    }

    this.panorama.setPano(pano.location.pano);
    this.panorama.setOptions({ linksControl: true });
    this.panorama.setPov({ heading: (finalHeading + 360) % 360, pitch });
    this.panorama.setZoom(zoom);
    this.panorama.setVisible(true);

    const switched = await this._waitForPano(pano.location.pano, token);
    if (!switched || token !== this._loadToken) return false;

    // 等切片渲染一帧，避免加载层消失时仍是黑屏
    await new Promise((resolve) => setTimeout(resolve, 220));
    return token === this._loadToken;
  }

  getPosition() {
    const p = this.panorama && this.panorama.getPosition();
    return p ? { lat: p.lat(), lng: p.lng() } : null;
  }

  /** 把绝对方位角 + 仰角投影为容器内的 CSS 像素坐标。 */
  project(bearing, pitchDeg) {
    if (!this.panorama) return { visible: false, x: 0, y: 0 };
    const pov = this.panorama.getPov();
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    if (!w || !h) return { visible: false, x: 0, y: 0 };

    const heading = Number(pov.heading);
    const pitch = Number(pov.pitch);
    const rawZoom = typeof this.panorama.getZoom === 'function' ? this.panorama.getZoom() : pov.zoom;
    const zoom = Number.isFinite(Number(rawZoom)) ? Number(rawZoom) : 1;
    if (!Number.isFinite(heading) || !Number.isFinite(pitch)) {
      return { visible: false, x: 0, y: 0 };
    }

    // Google 街景每加一级 zoom，水平视场角减半：zoom 0 ≈ 180°
    const fovH = 180 / Math.pow(2, zoom);
    const f = w / 2 / Math.tan((fovH / 2) * RAD);
    const rel = (((bearing - heading + 540) % 360) - 180) * RAD;
    if (Math.cos(rel) <= 0.08) return { visible: false, x: 0, y: 0 };

    const x = w / 2 + f * Math.tan(rel);
    const y = h / 2 - f * Math.tan((pitchDeg - pitch) * RAD);
    if (x < -24 || x > w + 24 || y < -24 || y > h + 24) {
      return { visible: false, x, y };
    }
    return { visible: true, x, y };
  }
}
