import { t, getLang } from './i18n.js?v=10';

const KEY_STORE = 'mg_gmaps_key';
let apiPromise = null;

export const storedKey = () => localStorage.getItem(KEY_STORE) || '';

/** 动态加载 Google Maps JavaScript API，同一个页面只加载一次。 */
export function loadMapsApi(key) {
  if (window.google && window.google.maps && window.google.maps.StreetViewPanorama) {
    return Promise.resolve();
  }
  if (apiPromise) return apiPromise;

  apiPromise = new Promise((resolve, reject) => {
    window.__mgMapsReady = () => resolve();
    window.gm_authFailure = () => reject(new Error(t('key.errorRejected')));

    const script = document.createElement('script');
    const lang = getLang() === 'en' ? 'en' : 'zh-CN';
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly&language=${lang}&region=HK&callback=__mgMapsReady`;
    script.async = true;
    script.onerror = () => reject(new Error(t('key.errorNetwork')));
    document.head.appendChild(script);
  }).catch((err) => {
    apiPromise = null;
    throw err;
  });

  return apiPromise;
}

/** 弹出输入层，返回用户填写的 Key。 */
export function askForKey(message = '') {
  return new Promise((resolve) => {
    const layer = document.createElement('div');
    layer.className = 'key-gate';
    layer.innerHTML = `
      <form class="key-gate-card">
        <span class="kg-mark">MG</span>
        <h2>${t('key.title')}</h2>
        <p class="kg-sub">${t('key.desc')}</p>
        <label class="kg-field">
          <span>${t('key.label')}</span>
          <input name="key" type="password" autocomplete="off" spellcheck="false" placeholder="${t('key.placeholder')}">
        </label>
        <p class="kg-err">${message}</p>
        <button class="primary-btn" type="submit">${t('key.button')}</button>
        <p class="kg-hint">${t('key.hint')}</p>
      </form>`;
    const form = layer.querySelector('form');
    const input = layer.querySelector('input');
    const err = layer.querySelector('.kg-err');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const value = input.value.trim();
      if (!value) {
        err.textContent = t('key.errorEmpty');
        input.focus();
        return;
      }
      localStorage.setItem(KEY_STORE, value);
      layer.remove();
      resolve(value);
    });
    document.body.appendChild(layer);
    requestAnimationFrame(() => input.focus());
  });
}

/**
 * 确保拿到一个可用 Key 并加载 API。
 * 失败时重新弹层让用户更换，最多尝试 5 次。
 */
export async function ensureKey() {
  let key = storedKey() || new URLSearchParams(location.search).get('key') || '';
  let message = '';
  for (let attempt = 0; attempt < 5; attempt++) {
    if (!key) key = await askForKey(message);
    try {
      await loadMapsApi(key);
      localStorage.setItem(KEY_STORE, key);
      return key;
    } catch (error) {
      localStorage.removeItem(KEY_STORE);
      key = '';
      message = error.message || t('key.errorGeneric');
    }
  }
  throw new Error(message || t('key.errorFinal'));
}
