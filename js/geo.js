import { getLang, locale, t } from './i18n.js?v=10';

const EARTH_RADIUS_KM = 6371;
const MAX_SCORE = 5000;
// 参照 GeoGuessr 的世界地图尺度：5000 * e^(-10d / 14916)
const SCORE_DECAY = 10 / 14916;

const toRad = (deg) => (deg * Math.PI) / 180;

export function haversineKm(a, b) {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function scoreForDistance(km) {
  return Math.max(0, Math.round(MAX_SCORE * Math.exp(-SCORE_DECAY * km)));
}

export function maxScorePerRound() {
  return MAX_SCORE;
}

export function formatDistance(km) {
  const en = getLang() === 'en';
  if (km < 1) {
    const m = Math.max(1, Math.round(km * 1000));
    return en ? `${m} m` : `${m} 米`;
  }
  const n = km < 10 ? km.toFixed(1) : Math.round(km).toLocaleString(locale());
  return en ? `${n} km` : `${n} 公里`;
}

export function formatCoord({ lat, lng }) {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(2)}°${ns}, ${Math.abs(lng).toFixed(2)}°${ew}`;
}

export function verdictFor(score) {
  const ratio = score / MAX_SCORE;
  if (ratio >= 0.9) return t('verdict.excellent');
  if (ratio >= 0.7) return t('verdict.great');
  if (ratio >= 0.45) return t('verdict.good');
  if (ratio >= 0.2) return t('verdict.far');
  return t('verdict.lost');
}
