import { StreetViewViewer, bearingDeg, distanceMeters } from './streetview.js?v=10';
import { ensureKey } from './keygate.js?v=10';
import { LeafletMap } from './leafletmap.js?v=10';
import { applyI18n, t, pickLang, locale } from './i18n.js?v=10';
import {
  haversineKm,
  scoreForDistance,
  maxScorePerRound,
  formatDistance,
  formatCoord,
  verdictFor,
} from './geo.js';

const ROUNDS_PER_GAME = 5; // 每局从地点库随机抽取的回合数
const defaultTip = () => t('guess.tip');

const els = {
  stage: document.getElementById('stage'),
  loading: document.getElementById('stage-loading'),
  tip: document.getElementById('stage-tip'),
  hotspotLayer: document.getElementById('hotspot-layer'),
  hotspotCard: document.getElementById('hotspot-card'),
  resultCard: document.getElementById('result-card'),
  roundNo: document.getElementById('round-no'),
  roundTotal: document.getElementById('round-total'),
  totalScore: document.getElementById('total-score'),
  readout: document.getElementById('guess-readout'),
  submit: document.getElementById('btn-submit'),
  restart: document.getElementById('btn-restart'),
};

const state = {
  locations: [],
  order: [],
  index: 0,
  roundToken: 0,
  total: 0,
  guess: null,
  phase: 'loading', // loading | guessing | revealed | finished
  history: [],
};

let viewer = null;
let map = null;
let hotspotNodes = [];
let dialogueState = null;
let tipTimer = 0;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}[c]));

const fmt = (n) => Number(n).toLocaleString(locale());

const locName = (loc) => pickLang(loc, 'name');
const locRegion = (loc) => pickLang(loc, 'region');
const locIntro = (loc) => pickLang(loc, 'intro');
const hsTitle = (h) => pickLang(h, 'title') || h.label || '';
const hsContent = (h) => pickLang(h, 'content');

function shuffle(list) {
  const arr = list.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const currentLocation = () => state.order[state.index];

/* ---------------- 启动 ---------------- */

async function init() {
  try {
    const data = await fetch('data/locations.json?v=10').then((r) => {
      if (!r.ok) throw new Error(t('guess.loadingData', { status: r.status }));
      return r.json();
    });

    state.locations = (data.locations || []).filter((l) => l && Number.isFinite(l.lat) && Number.isFinite(l.lng));
    if (!state.locations.length) throw new Error(t('guess.emptyData'));

    await ensureKey();
    viewer = new StreetViewViewer(document.getElementById('sv-view'));
    await viewer.init();
    viewer.onFrame = onViewerFrame;

    map = new LeafletMap(document.getElementById('world-map'), {
      onPick: handlePick,
      onTileError: () => flashTip(t('guess.tileFail')),
    });
    map.loadLabels('assets/country-labels.json');

    els.stage.addEventListener('pointerdown', (e) => {
      if (!e.target.closest('.hotspot-card, .hotspot')) closeHotspot();
    });

    startGame();
  } catch (err) {
    console.error(err);
    showFatal(err);
  }
}

function showFatal(err) {
  els.loading.hidden = false;
  els.loading.classList.remove('fade');
  els.loading.innerHTML = `
    <div style="max-width:420px;text-align:center;line-height:1.8;color:#fca5a5">
      <p>${esc(err.message || t('quiz.loadFail'))}</p>
      <p style="color:#93a8bf;font-size:12px">${esc(t('guess.fatalHint'))}</p>
      <button class="primary-btn" id="fatal-retry" type="button" style="margin-top:12px">${esc(t('common.retry'))}</button>
    </div>`;
  const retry = document.getElementById('fatal-retry');
  if (retry) {
    retry.addEventListener('click', () => {
      if (viewer && state.locations.length) startRound();
      else location.reload();
    });
  }
}

/* ---------------- 回合流程 ---------------- */

function startGame() {
  state.order = shuffle(state.locations).slice(0, Math.min(ROUNDS_PER_GAME, state.locations.length));
  state.index = 0;
  state.total = 0;
  state.history = [];
  els.totalScore.textContent = '0';
  els.roundTotal.textContent = String(state.order.length);
  els.restart.textContent = t('guess.restart');
  startRound();
}

async function startRound() {
  const token = ++state.roundToken;
  state.phase = 'loading';
  state.guess = null;

  els.roundNo.textContent = String(state.index + 1);
  els.submit.disabled = true;
  els.submit.textContent = t('guess.submit');
  els.readout.textContent = t('guess.readoutEmpty');
  els.readout.classList.add('muted');
  els.tip.textContent = defaultTip();
  els.tip.classList.remove('hide');
  hideResult();
  closeHotspot();
  setHotspots([]);
  if (map) map.clear();
  showLoading(t('common.loadingStreet'));

  const loc = currentLocation();
  if (!viewer) {
    showFatal(new Error(t('guess.viewerFail')));
    return;
  }

  try {
    const ok = await viewer.load({
      lat: loc.lat,
      lng: loc.lng,
      lookAt: loc.landmark,
      heading: loc.sv ? loc.sv.heading : 0,
      pitch: loc.sv ? loc.sv.pitch : 0,
      zoom: loc.sv ? loc.sv.zoom : 1,
    });
    if (token !== state.roundToken) return;
    if (!ok) throw new Error(t('guess.noPano', { name: locName(loc) }));
    setHotspots(loc.hotspots);
    state.phase = 'guessing';
    hideLoading();
  } catch (err) {
    if (token !== state.roundToken) return;
    console.error(err);
    showFatal(err);
  }
}

function handlePick(latlng) {
  if (state.phase !== 'guessing') return;
  state.guess = latlng;
  map.setGuess(latlng);
  els.readout.textContent = t('guess.readoutPicked', { coord: formatCoord(latlng) });
  els.readout.classList.remove('muted');
  els.submit.disabled = false;
}

function submitGuess() {
  if (state.phase !== 'guessing' || !state.guess) return;
  state.phase = 'revealed';

  const loc = currentLocation();
  const distance = haversineKm(state.guess, loc);
  const score = scoreForDistance(distance);

  state.total += score;
  state.history.push({ loc, distance, score, guess: state.guess });
  els.totalScore.textContent = fmt(state.total);

  map.setAnswer({ lat: loc.lat, lng: loc.lng }, distance);
  map.lock();
  els.submit.disabled = true;
  els.submit.textContent = t('guess.submitted');
  closeHotspot();
  showRoundResult(loc, distance, score);
}

function nextRound() {
  if (state.index + 1 >= state.order.length) {
    finishGame();
    return;
  }
  state.index += 1;
  startRound();
}

function finishGame() {
  state.phase = 'finished';
  const max = state.order.length * maxScorePerRound();
  const totalDist = state.history.reduce((sum, h) => sum + h.distance, 0);
  const avg = totalDist / Math.max(1, state.history.length);
  const ratio = state.total / max;

  const rows = state.history.map((h, i) => `
    <li>
      <span>${i + 1}. ${esc(locName(h.loc))}</span>
      <span>${formatDistance(h.distance)}</span>
      <em>+${fmt(h.score)}</em>
    </li>`).join('');

  els.resultCard.hidden = false;
  els.resultCard.innerHTML = `
    <div class="rc-top">
      <div class="rc-kicker">${esc(t('final.kicker', { n: state.order.length }))}</div>
      <div class="rc-score">${fmt(state.total)}<small>/ ${fmt(max)}</small></div>
    </div>
    <p class="rc-verdict">
      ${esc(ratio >= 0.75 ? t('final.verdictHigh') : ratio >= 0.45 ? t('final.verdictMid') : t('final.verdictLow'))}
      ${esc(t('final.avg', { d: formatDistance(avg) }))}
    </p>
    <ul class="rc-list">${rows}</ul>
    <div class="rc-actions">
      <button class="primary-btn" id="btn-again" type="button">${esc(t('final.again'))}</button>
    </div>`;
  els.resultCard.querySelector('#btn-again').addEventListener('click', startGame);
  els.submit.disabled = true;
  els.submit.textContent = t('guess.finished');
  els.tip.classList.add('hide');
}

/* ---------------- 提示条 ---------------- */

function flashTip(text) {
  clearTimeout(tipTimer);
  els.tip.textContent = text;
  els.tip.classList.remove('hide');
  tipTimer = setTimeout(() => {
    els.tip.textContent = defaultTip();
    if (state.phase === 'revealed' || state.phase === 'finished') {
      els.tip.classList.add('hide');
    }
  }, 1700);
}

function onViewerFrame() {
  updateHotspotPositions();
}

/* ---------------- 结果卡片 ---------------- */

function showRoundResult(loc, distance, score) {
  const isLast = state.index + 1 >= state.order.length;
  els.resultCard.hidden = false;
  els.resultCard.innerHTML = `
    <div class="rc-top">
      <div class="rc-kicker">${esc(t('round.kicker', { n: state.index + 1 }))}</div>
      <div class="rc-score">+${fmt(score)}<small>/ 5000</small></div>
    </div>
    <div class="rc-place">
      <b>${esc(locName(loc))}</b>
      <span>${esc(locRegion(loc))}</span>
    </div>
    <div class="rc-metrics">
      <div class="rc-metric"><span>${esc(t('round.distance'))}</span><strong>${formatDistance(distance)}</strong></div>
      <div class="rc-metric"><span>${esc(t('round.coords'))}</span><strong>${formatCoord(loc)}</strong></div>
    </div>
    <p class="rc-verdict">${esc(verdictFor(score))}${locIntro(loc) ? ' ' + esc(locIntro(loc)) : ''}</p>
    <div class="rc-actions">
      <button class="primary-btn" id="btn-next" type="button">${esc(isLast ? t('round.summary') : t('round.next'))}</button>
    </div>`;
  els.resultCard.querySelector('#btn-next').addEventListener('click', nextRound);
  els.tip.classList.add('hide');
}

function hideResult() {
  els.resultCard.hidden = true;
  els.resultCard.innerHTML = '';
}

/* ---------------- 文化热点 / NPC 对话 ---------------- */

function setHotspots(list) {
  els.hotspotLayer.innerHTML = '';
  hotspotNodes = (list || []).map((h) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `hotspot hotspot-${h.type === 'npc' ? 'npc' : 'culture'}`;
    btn.setAttribute('aria-label', hsTitle(h) || (h.npc && h.npc.name) || t('hotspot.aria'));
    btn.innerHTML = '<span class="hotspot-dot"></span>';
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      openHotspot(h);
    });
    els.hotspotLayer.appendChild(btn);
    return { btn, h };
  });
  updateHotspotPositions();
}

function updateHotspotPositions() {
  if (!hotspotNodes.length || !viewer) return;
  const pos = viewer.getPosition();
  for (const { btn, h } of hotspotNodes) {
    let bearing = Number(h.heading);
    let pitch = Number(h.pitch) || 0;
    if (h.anchor && pos) {
      bearing = bearingDeg(pos, h.anchor);
      // 用「相机到锚点」的水平距离和景物高度算仰角，走动时自动贴合建筑
      if (Number.isFinite(h.height)) {
        const dist = Math.max(1, distanceMeters(pos, h.anchor));
        pitch = Math.atan2(h.height - 1.7, dist) * (180 / Math.PI);
      }
    }
    if (!Number.isFinite(bearing) || !Number.isFinite(pitch)) {
      btn.style.display = 'none';
      continue;
    }
    const p = viewer.project(bearing, pitch);
    if (!p.visible || !Number.isFinite(p.x) || !Number.isFinite(p.y)) {
      btn.style.display = 'none';
      continue;
    }
    btn.style.display = '';
    btn.style.transform = `translate3d(${p.x}px, ${p.y}px, 0) translate(-50%, -50%)`;
  }
}

function openHotspot(h) {
  if (h.npc && Array.isArray(h.npc.dialogue) && h.npc.dialogue.length) {
    dialogueState = { npc: h.npc, step: 0 };
    renderDialogue();
  } else {
    dialogueState = null;
    renderCulture(h);
  }
  els.hotspotCard.hidden = false;
}

function renderCulture(h) {
  els.hotspotCard.innerHTML = `
    <div class="hc-head">
      <span class="hc-kicker culture">${esc(t('hotspot.kicker'))}</span>
      <div>
        <h3 class="hc-title">${esc(hsTitle(h))}</h3>
      </div>
      <button class="hc-close" type="button" data-close aria-label="${esc(t('hotspot.close'))}">✕</button>
    </div>
    <p class="hc-body">${esc(hsContent(h))}</p>`;
  wireCardClose();
}

function renderDialogue() {
  const { npc, step } = dialogueState;
  const line = npc.dialogue[step];
  const isLast = step >= npc.dialogue.length - 1;
  els.hotspotCard.innerHTML = `
    <div class="hc-head">
      <span class="hc-kicker">NPC</span>
      <div>
        <h3 class="hc-title">${esc(npc.name || '')}</h3>
        ${npc.role ? `<p class="hc-role">${esc(npc.role)}</p>` : ''}
      </div>
      <button class="hc-close" type="button" data-close aria-label="${esc(t('hotspot.close'))}">✕</button>
    </div>
    <div class="hc-dialogue">
      <div class="hc-speaker">${esc(line.speaker || npc.name || '')}</div>
      <p class="hc-line">${esc(line.text || '')}</p>
    </div>
    <div class="hc-foot">
      <button class="ghost-btn" type="button" data-step>${esc(isLast ? t('npc.end') : t('npc.continue'))}</button>
      <span class="hc-step">${step + 1} / ${npc.dialogue.length}</span>
    </div>`;
  wireCardClose();
  els.hotspotCard.querySelector('[data-step]').addEventListener('click', () => {
    if (isLast) {
      closeHotspot();
    } else {
      dialogueState.step += 1;
      renderDialogue();
    }
  });
}

function wireCardClose() {
  els.hotspotCard.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', closeHotspot);
  });
}

function closeHotspot() {
  dialogueState = null;
  els.hotspotCard.hidden = true;
  els.hotspotCard.innerHTML = '';
}

/* ---------------- 加载状态 ---------------- */

function showLoading(text) {
  const p = els.loading.querySelector('p');
  if (p) p.textContent = text;
  els.loading.hidden = false;
  els.loading.classList.remove('fade');
}

function hideLoading() {
  els.loading.classList.add('fade');
  setTimeout(() => {
    if (els.loading.classList.contains('fade')) els.loading.hidden = true;
  }, 320);
}

/* ---------------- 事件绑定 ---------------- */

els.submit.addEventListener('click', submitGuess);
document.querySelectorAll('[data-zoom]').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (!map) return;
    const kind = btn.dataset.zoom;
    if (kind === 'in') map.zoomIn();
    else if (kind === 'out') map.zoomOut();
    else map.resetView();
  });
});
els.restart.addEventListener('click', () => {
  if (state.phase === 'loading') return;
  startGame();
});

applyI18n();
init();
