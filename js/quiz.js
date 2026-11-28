import { StreetViewViewer } from './streetview.js?v=10';
import { ensureKey } from './keygate.js?v=14';
import { applyI18n, t, pickLang, getLang } from './i18n.js?v=10';

const $ = (id) => document.getElementById(id);
let viewer = null;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

const locName = (loc) => pickLang(loc, 'name');
const locRegion = (loc) => pickLang(loc, 'region');
const qText = (q) => pickLang(q, 'question');
const qExplain = (q) => pickLang(q, 'explain');
const qChoices = (q) => (getLang() === 'en' && Array.isArray(q.choicesEn) ? q.choicesEn : q.choices);

function showLoading(text) {
  const el = $('stage-loading');
  const p = el.querySelector('p');
  if (p) p.textContent = text;
  el.hidden = false;
  el.classList.remove('fade');
}

function hideLoading() {
  const el = $('stage-loading');
  el.classList.add('fade');
  setTimeout(() => {
    if (el.classList.contains('fade')) el.hidden = true;
  }, 320);
}

const state = {
  locations: [],
  bank: [],
  byLocation: new Map(),
  paper: [],   // 本局试卷：[{loc, q, options:[{text,correct}]}]
  index: 0,
  score: 0,
  correct: 0,
  answered: false,
  token: 0,
};

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

async function init() {
  try {
    await ensureKey();
    viewer = new StreetViewViewer($('sv-view'));
    await viewer.init();

    const [locRes, qRes] = await Promise.all([
      fetch('data/locations.json?v=12'),
      fetch('data/questions.json?v=6'),
    ]);
    if (!locRes.ok || !qRes.ok) throw new Error(t('quiz.dataFail'));
    const locData = await locRes.json();
    const qData = await qRes.json();
    state.locations = locData.locations;
    state.bank = qData.questions;
    for (const q of state.bank) {
      if (!state.byLocation.has(q.location)) state.byLocation.set(q.location, []);
      state.byLocation.get(q.location).push(q);
    }
    $('btn-restart').addEventListener('click', startGame);
    $('btn-next').onclick = nextQuestion;
    startGame();
  } catch (err) {
    console.error(err);
    showLoading(t('quiz.loadFail'));
    $('quiz-question').textContent = t('quiz.loadFailHint');
  }
}

function startGame() {
  state.token++;
  state.index = 0;
  state.score = 0;
  state.correct = 0;
  // 每个地点随机出一题，地点顺序随机，组成一局试卷
  const locs = shuffle(state.locations.filter((l) => state.byLocation.has(l.id)));
  state.paper = locs.map((loc) => {
    const q = shuffle(state.byLocation.get(loc.id))[0];
    const choices = qChoices(q);
    const options = shuffle(choices.map((text, i) => ({ text, correct: i === q.answer })));
    return { loc, q, options, picked: -1, ok: false };
  });
  $('q-total').textContent = state.paper.length;
  $('quiz-score').textContent = '0';
  $('btn-next').hidden = true;
  $('btn-next').onclick = nextQuestion;
  showQuestion();
}

async function showQuestion() {
  const item = state.paper[state.index];
  if (!item) return;
  state.answered = false;
  const token = ++state.token;
  $('q-no').textContent = state.index + 1;
  $('quiz-kicker').textContent = t('quiz.kicker', { n: state.index + 1 });
  $('quiz-question').textContent = qText(item.q);
  $('quiz-feedback').hidden = true;
  $('quiz-feedback').innerHTML = '';
  $('btn-next').hidden = true;

  const box = $('quiz-options');
  box.innerHTML = '';
  item.options.forEach((opt, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'quiz-option';
    btn.innerHTML = `<span class="opt-key">${'ABCD'[i]}</span><span>${opt.text}</span>`;
    btn.addEventListener('click', () => answer(i));
    box.appendChild(btn);
  });

  // 加载对应地点的街景，视角对准题目相关景物
  showLoading(t('common.loadingStreet'));
  try {
    const ok = await viewer.load({
      lat: item.loc.lat,
      lng: item.loc.lng,
      lookAt: item.q.lookAt || item.loc.landmark,
      pitch: item.loc.sv ? item.loc.sv.pitch : 0,
      zoom: item.loc.sv ? item.loc.sv.zoom : 1,
    });
    if (token !== state.token) return;
    if (!ok) throw new Error(t('quiz.streetFail', { name: locName(item.loc) }));
    hideLoading();
  } catch (err) {
    console.error(err);
    if (token === state.token) showLoading(t('quiz.loadFail'));
  }
}

function answer(i) {
  if (state.answered) return;
  state.answered = true;
  const item = state.paper[state.index];
  const buttons = Array.from($('quiz-options').children);
  const rightIndex = item.options.findIndex((o) => o.correct);
  buttons.forEach((b, idx) => {
    b.disabled = true;
    if (idx === rightIndex) b.classList.add('correct');
  });
  const ok = i === rightIndex;
  item.picked = i;
  item.ok = ok;
  if (ok) {
    state.score += 100;
    state.correct += 1;
    $('quiz-score').textContent = state.score;
  } else {
    buttons[i].classList.add('wrong');
  }
  const feedback = $('quiz-feedback');
  feedback.hidden = false;
  feedback.className = `quiz-feedback ${ok ? 'ok' : 'no'}`;
  const locationLine = `${locName(item.loc)} · ${locRegion(item.loc)}`;
  feedback.innerHTML = `
    <b>${esc(ok ? t('quiz.correct') : t('quiz.wrong', { answer: item.options[rightIndex].text }))}</b>
    <p>${esc(qExplain(item.q))}</p>
    <p class="quiz-loc">${esc(t('quiz.reveal', { place: locationLine }))}</p>`;
  $('btn-next').hidden = false;
  $('btn-next').textContent = state.index === state.paper.length - 1 ? t('quiz.seeResult') : t('quiz.next');
}

function nextQuestion() {
  if (state.index === state.paper.length - 1) {
    showSummary();
    return;
  }
  state.index++;
  showQuestion();
}

function showSummary() {
  const total = state.paper.length;
  const ratio = state.correct / total;
  const verdict = ratio === 1 ? t('quiz.verdictPerfect')
    : ratio >= 0.75 ? t('quiz.verdictGreat')
    : ratio >= 0.5 ? t('quiz.verdictOk')
    : t('quiz.verdictLow');
  $('quiz-kicker').textContent = t('quiz.summaryKicker');
  $('quiz-question').textContent = t('quiz.summaryScore', {
    score: state.score,
    correct: state.correct,
    total,
  });
  $('quiz-options').innerHTML = `
    <div class="quiz-review">
      ${state.paper.map(renderReview).join('')}
    </div>`;
  const feedback = $('quiz-feedback');
  feedback.hidden = false;
  feedback.className = 'quiz-feedback ok';
  feedback.innerHTML = `<b>${esc(verdict)}</b><p>${esc(t('quiz.summaryNote'))}</p>`;
  const btn = $('btn-next');
  btn.hidden = false;
  btn.textContent = t('quiz.again');
  btn.onclick = () => {
    btn.onclick = nextQuestion;
    startGame();
  };
}

function renderReview(item, index) {
  const rightIndex = item.options.findIndex((o) => o.correct);
  const picked = item.options[item.picked];
  return `
    <article class="review-item ${item.ok ? 'ok' : 'no'}">
      <div class="review-head">
        <span class="review-no">${index + 1}</span>
        <b>${esc(qText(item.q))}</b>
      </div>
      <p class="review-line"><span>${esc(t('quiz.yourAnswer'))}</span>${picked ? esc(picked.text) : esc(t('quiz.noAnswer'))}</p>
      ${item.ok ? '' : `<p class="review-line right"><span>${esc(t('quiz.correctAnswer'))}</span>${esc(item.options[rightIndex].text)}</p>`}
      <p class="review-explain">${esc(qExplain(item.q))}</p>
      <p class="review-loc">${esc(locName(item.loc))} · ${esc(locRegion(item.loc))}</p>
    </article>`;
}

applyI18n();
init();
