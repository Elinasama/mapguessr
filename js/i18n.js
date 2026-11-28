const STORE = 'mg_lang';

const STRINGS = {
  zh: {
    'doc.home': 'MapGuessr · 选择游戏模式',
    'doc.guess': 'MapGuessr · 全景猜地点',
    'doc.quiz': 'MapGuessr · 实景问答',
    'common.backToModes': '返回模式选择',
    'common.home': '返回首页',
    'common.loadingPano': '正在加载全景…',
    'common.loadingStreet': '正在加载街景…',
    'common.retry': '重试',

    'home.tagline': '用真实 360° 全景环游世界 · 地理探索小游戏',
    'home.lang': '语言',
    'home.modeTag1': '模式一',
    'home.modeTitle1': '全景猜地点',
    'home.modeDesc1': '像 GeoGuessr 一样，在真实街景里环视观察，然后在可缩放的 OpenStreetMap 上标出你认为的位置。',
    'home.modeLi11': '每局随机抽取 5 个境外街景地点',
    'home.modeLi12': '拖动环视，点地面箭头可沿街前行',
    'home.modeLi13': '画面里的金色光标可点开文化科普',
    'home.modeLi14': '可缩放的 OpenStreetMap 地图定位',
    'home.modeBtn1': '开始探索',
    'home.modeTag2': '模式二',
    'home.modeTitle2': '实景问答',
    'home.modeDesc2': '看着同一张真实全景回答地理四选一：认地标、辨城市、了解背后的文化知识。',
    'home.modeLi21': '每局 8 题，覆盖 8 个实景地点',
    'home.modeLi22': '每个地点随机抽题，选项顺序随机',
    'home.modeLi23': '答完即时显示解析，结算页逐题回顾',
    'home.modeLi24': '答对每题 +100 分',
    'home.modeBtn2': '开始答题',
    'home.coverAlt1': '威尼斯实景全景',
    'home.coverAlt2': '京都实景全景',
    'home.foot1': '8 处境外街景 · 无倒计时，慢慢玩',
    'home.foot2': '全景：Google 街景（首次进入需填入自己的 Maps API Key）· 地图：OpenStreetMap · 小组作业原型',

    'guess.subtitle': '模式一 · 全景猜地点',
    'guess.round': '回合',
    'guess.score': '累计得分',
    'guess.restart': '重新开始',
    'guess.tip': '拖动环视 · 滚轮缩放 · 点地面箭头可沿街前行',
    'guess.mapTitle': '在平面地图上标出你的猜测',
    'guess.readoutEmpty': '尚未选点',
    'guess.readoutPicked': '已选：{coord}',
    'guess.zoomIn': '放大地图',
    'guess.zoomOut': '缩小地图',
    'guess.zoomReset': '复位地图',
    'guess.submit': '提交猜测',
    'guess.submitted': '本回合已提交',
    'guess.finished': '本局结束',
    'guess.sideNote': '地图可缩放拖动：滚轮或 <b>+ −</b>，点选你猜测的位置。提交后会揭晓真实位置、距离与得分。<br>每局从 8 个境外地点随机抽 5 个。全景为 Google 街景，可点地面箭头沿街走动；画面里的金色光标可点开文化科普。地图：OpenStreetMap。',
    'guess.loadingData': '地点数据加载失败 ({status})',
    'guess.emptyData': 'data/locations.json 里还没有可用地点。',
    'guess.viewerFail': '街景查看器初始化失败',
    'guess.noPano': '{name} 附近没有找到 Google 街景，请检查网络或换一个地点。',
    'guess.tileFail': '地图瓦片加载失败，请检查网络',
    'guess.fatalHint': '请确认通过本地 HTTP 服务打开页面（python -m http.server）',

    'round.kicker': '第 {n} 回合 · 揭晓',
    'round.distance': '误差距离',
    'round.coords': '真实坐标',
    'round.next': '下一个地点',
    'round.summary': '查看本局总结',
    'final.kicker': '全部 {n} 回合结束',
    'final.verdictHigh': '相当熟悉这颗星球。',
    'final.verdictMid': '成绩稳健，还有提升空间。',
    'final.verdictLow': '大多数猜点都飘到了别的半球。',
    'final.avg': '平均误差 {d}。',
    'final.again': '再来一局',

    'hotspot.kicker': '文化热点',
    'hotspot.aria': '热点',
    'hotspot.close': '关闭',
    'npc.continue': '继续',
    'npc.end': '结束对话',

    'quiz.subtitle': '模式二 · 实景问答',
    'quiz.questionLabel': '题目',
    'quiz.scoreLabel': '得分',
    'quiz.restart': '重新组卷',
    'quiz.tip': '拖动环视 · 滚轮缩放 · 看图选择答案',
    'quiz.kickerDefault': '看图选择 · 四选一',
    'quiz.preparing': '正在准备题目…',
    'quiz.next': '下一题',
    'quiz.seeResult': '查看成绩',
    'quiz.sideNote': '没有倒计时。答对每题 +100 分，提交后立即显示解析。<br>每局 8 题，每个实景地点随机出一题；结算页可逐题回顾全部解析。',
    'quiz.kicker': '第 {n} 题 · 看图选择',
    'quiz.correct': '回答正确 +100',
    'quiz.wrong': '答错了，正确答案是「{answer}」',
    'quiz.reveal': '答案揭晓：{place}',
    'quiz.dataFail': '数据文件加载失败',
    'quiz.loadFail': '加载失败，请刷新重试',
    'quiz.loadFailHint': '加载失败，请检查网络与 API Key 后刷新。',
    'quiz.streetFail': '{name} 附近没有可用街景',
    'quiz.summaryKicker': '本局结束',
    'quiz.summaryScore': '{score} 分 · 答对 {correct}/{total}',
    'quiz.verdictPerfect': '满分！地理课代表就是你了',
    'quiz.verdictGreat': '很不错，世界你大概都认识了',
    'quiz.verdictOk': '还可以，再去全景里多转转',
    'quiz.verdictLow': '别灰心，看完解析就是收获',
    'quiz.summaryNote': '下面是本局全部题目与解析，可以逐题回顾。',
    'quiz.again': '再来一局',
    'quiz.yourAnswer': '你的选择',
    'quiz.correctAnswer': '正确答案',
    'quiz.noAnswer': '未作答',

    'key.title': '需要 Google Maps API Key',
    'key.desc': '本游戏用 Google 街景显示全景，需要你自己的 Maps JavaScript API Key。Key 只保存在本机浏览器 localStorage，不会上传或写进代码。',
    'key.label': 'API Key',
    'key.placeholder': '粘贴 API Key',
    'key.button': '载入街景',
    'key.hint': '在 Google Cloud Console 启用 <b>Maps JavaScript API</b>，并给 Key 加 HTTP 来源限制：<code>http://127.0.0.1:8123/*</code>、<code>http://localhost:8123/*</code>；部署到 GitHub Pages 后加 <code>https://你的用户名.github.io/*</code>。每月前 5,000 次动态街景加载免费。',
    'key.errorEmpty': '请先粘贴 API Key。',
    'key.errorRejected': 'Key 被拒绝：请确认已启用 Maps JavaScript API、结算账号有效，且 Key 的 HTTP 来源限制允许当前地址。',
    'key.errorNetwork': 'Google 脚本加载失败：当前网络无法访问 maps.googleapis.com（需要香港/境外网络）。',
    'key.errorGeneric': 'Key 加载失败，请换一个再试。',
    'key.errorFinal': 'Google 地图加载失败',

    'verdict.excellent': '几乎就在现场，方向感惊人。',
    'verdict.great': '非常接近，只差一点细节。',
    'verdict.good': '大致方向对了，还能更准。',
    'verdict.far': '差得有点远，但线索确实不多。',
    'verdict.lost': '完全在另一个半球——下次留意植被和光线。',
  },

  en: {
    'doc.home': 'MapGuessr · Choose a Mode',
    'doc.guess': 'MapGuessr · Guess the Place',
    'doc.quiz': 'MapGuessr · Location Quiz',
    'common.backToModes': 'Back to mode selection',
    'common.home': 'Home',
    'common.loadingPano': 'Loading panorama…',
    'common.loadingStreet': 'Loading Street View…',
    'common.retry': 'Retry',

    'home.tagline': 'Travel the world in real 360° panoramas · a geography mini-game',
    'home.lang': 'Language',
    'home.modeTag1': 'Mode 1',
    'home.modeTitle1': 'Guess the Place',
    'home.modeDesc1': 'Explore a real Street View scene, then pin your guess on the zoomable OpenStreetMap — just like GeoGuessr.',
    'home.modeLi11': '5 random street-level locations per game',
    'home.modeLi12': 'Drag to look around; click ground arrows to walk',
    'home.modeLi13': 'Click the gold dots to read cultural notes',
    'home.modeLi14': 'Zoomable OpenStreetMap for your guess',
    'home.modeBtn1': 'Start exploring',
    'home.modeTag2': 'Mode 2',
    'home.modeTitle2': 'Location Quiz',
    'home.modeDesc2': 'Look at the same kind of real panorama and answer four-choice geography questions about landmarks, cities and local culture.',
    'home.modeLi21': '8 questions per quiz, covering all 8 locations',
    'home.modeLi22': 'One random question per location, shuffled options',
    'home.modeLi23': 'Instant explanation; full review at the end',
    'home.modeLi24': '+100 points for each correct answer',
    'home.modeBtn2': 'Start the quiz',
    'home.coverAlt1': 'Venice panorama',
    'home.coverAlt2': 'Kyoto panorama',
    'home.foot1': '8 street-level locations outside mainland China · no timer, take your time',
    'home.foot2': 'Panoramas: Google Street View (bring your own Maps API key on first visit) · Map: OpenStreetMap · course prototype',

    'guess.subtitle': 'Mode 1 · Guess the Place',
    'guess.round': 'Round',
    'guess.score': 'Score',
    'guess.restart': 'Restart',
    'guess.tip': 'Drag to look · scroll to zoom · click ground arrows to walk',
    'guess.mapTitle': 'Mark your guess on the map',
    'guess.readoutEmpty': 'No guess yet',
    'guess.readoutPicked': 'Selected: {coord}',
    'guess.zoomIn': 'Zoom in',
    'guess.zoomOut': 'Zoom out',
    'guess.zoomReset': 'Reset map',
    'guess.submit': 'Submit guess',
    'guess.submitted': 'Guess submitted',
    'guess.finished': 'Game over',
    'guess.sideNote': 'The map is zoomable: use the wheel or <b>+ −</b>, then click to place your guess. After submitting, the real location, distance and score are revealed.<br>Each game picks 5 of 8 locations outside mainland China. Panoramas are Google Street View: click ground arrows to walk, and click the gold dots for cultural notes. Map: OpenStreetMap.',
    'guess.loadingData': 'Failed to load location data ({status})',
    'guess.emptyData': 'No usable locations in data/locations.json.',
    'guess.viewerFail': 'Street View viewer failed to initialize',
    'guess.noPano': 'No Google Street View found near {name}. Check your connection or try another location.',
    'guess.tileFail': 'Map tiles failed to load — check your connection',
    'guess.fatalHint': 'Open this page through a local HTTP server (python -m http.server).',

    'round.kicker': 'Round {n} · Revealed',
    'round.distance': 'Distance off',
    'round.coords': 'Actual coords',
    'round.next': 'Next place',
    'round.summary': 'See final results',
    'final.kicker': 'All {n} rounds complete',
    'final.verdictHigh': 'You know this planet well.',
    'final.verdictMid': 'Solid run — there is still room to improve.',
    'final.verdictLow': 'Most guesses landed in another hemisphere.',
    'final.avg': 'Average error {d}.',
    'final.again': 'Play again',

    'hotspot.kicker': 'Culture spot',
    'hotspot.aria': 'Hotspot',
    'hotspot.close': 'Close',
    'npc.continue': 'Continue',
    'npc.end': 'End chat',

    'quiz.subtitle': 'Mode 2 · Location Quiz',
    'quiz.questionLabel': 'Question',
    'quiz.scoreLabel': 'Score',
    'quiz.restart': 'New quiz',
    'quiz.tip': 'Drag to look · scroll to zoom · pick an answer',
    'quiz.kickerDefault': 'Look and choose · 4 options',
    'quiz.preparing': 'Preparing questions…',
    'quiz.next': 'Next question',
    'quiz.seeResult': 'See results',
    'quiz.sideNote': 'No timer. Each correct answer earns +100 points, with an explanation right away.<br>8 questions per quiz, one random question per location; the summary lets you review every explanation.',
    'quiz.kicker': 'Question {n} · Look and choose',
    'quiz.correct': 'Correct +100',
    'quiz.wrong': 'Wrong — the answer is “{answer}”.',
    'quiz.reveal': 'Answer: {place}',
    'quiz.dataFail': 'Failed to load data files',
    'quiz.loadFail': 'Failed to load. Please refresh.',
    'quiz.loadFailHint': 'Failed to load. Check your connection and API key, then refresh.',
    'quiz.streetFail': 'No Street View available near {name}',
    'quiz.summaryKicker': 'Quiz complete',
    'quiz.summaryScore': '{score} pts · {correct}/{total} correct',
    'quiz.verdictPerfect': 'Perfect score — geography champion!',
    'quiz.verdictGreat': 'Great job — you know your way around the world.',
    'quiz.verdictOk': 'Not bad — keep exploring the panoramas.',
    'quiz.verdictLow': 'Do not worry — the explanations are the real reward.',
    'quiz.summaryNote': 'Here are all the questions and explanations from this quiz.',
    'quiz.again': 'Play again',
    'quiz.yourAnswer': 'Your answer',
    'quiz.correctAnswer': 'Correct answer',
    'quiz.noAnswer': 'Not answered',

    'key.title': 'Google Maps API Key required',
    'key.desc': 'This game shows panoramas with Google Street View, so it needs your own Maps JavaScript API key. The key is stored only in this browser’s localStorage and is never uploaded or written into the code.',
    'key.label': 'API Key',
    'key.placeholder': 'Paste your API key',
    'key.button': 'Load Street View',
    'key.hint': 'In Google Cloud Console, enable <b>Maps JavaScript API</b> and add HTTP referrer restrictions for <code>http://127.0.0.1:8123/*</code> and <code>http://localhost:8123/*</code>; after deploying to GitHub Pages add <code>https://yourname.github.io/*</code>. The first 5,000 dynamic Street View loads each month are free.',
    'key.errorEmpty': 'Please paste an API key first.',
    'key.errorRejected': 'Key rejected: make sure Maps JavaScript API is enabled, billing is active, and the key’s HTTP referrer restrictions allow this address.',
    'key.errorNetwork': 'Could not load the Google script: maps.googleapis.com is unreachable on this network (a Hong Kong/overseas network is required).',
    'key.errorGeneric': 'Could not load with this key. Try another one.',
    'key.errorFinal': 'Failed to load Google Maps',

    'verdict.excellent': 'Practically on site — an amazing sense of direction.',
    'verdict.great': 'Very close — just a small detail off.',
    'verdict.good': 'Right general direction; you can still get closer.',
    'verdict.far': 'Quite far off, but the clues were thin.',
    'verdict.lost': 'The other side of the planet — next time watch the vegetation and light.',
  },
};

export function getLang() {
  return localStorage.getItem(STORE) === 'en' ? 'en' : 'zh';
}

// 其他标签页切换语言时整体刷新，避免「静态文案中文、动态文案英文」的错乱
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === STORE && e.newValue !== e.oldValue) location.reload();
  });
}

export function setLang(lang) {
  localStorage.setItem(STORE, lang === 'en' ? 'en' : 'zh');
}

export function locale() {
  return getLang() === 'en' ? 'en-US' : 'zh-CN';
}

export function t(key, vars) {
  const lang = getLang();
  let text = (STRINGS[lang] && STRINGS[lang][key]);
  if (text == null) text = STRINGS.zh[key];
  if (text == null) text = key;
  if (vars) {
    for (const name of Object.keys(vars)) {
      text = text.split(`{${name}}`).join(String(vars[name]));
    }
  }
  return text;
}

/** 取数据对象里的双语字段：*En 后缀优先（英文时）。 */
export function pickLang(obj, field) {
  if (!obj) return '';
  if (getLang() === 'en' && obj[`${field}En`]) return obj[`${field}En`];
  return obj[field] ?? '';
}

/** 把页面里带 data-i18n* 标记的静态文案替换成当前语言。 */
export function applyI18n(root = document) {
  document.documentElement.lang = getLang() === 'en' ? 'en' : 'zh-CN';
  root.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  root.querySelectorAll('[data-i18n-html]').forEach((el) => {
    el.innerHTML = t(el.dataset.i18nHtml);
  });
  root.querySelectorAll('[data-i18n-alt]').forEach((el) => {
    el.alt = t(el.dataset.i18nAlt);
  });
  root.querySelectorAll('[data-i18n-aria]').forEach((el) => {
    el.setAttribute('aria-label', t(el.dataset.i18nAria));
  });
  root.querySelectorAll('[data-i18n-title]').forEach((el) => {
    el.title = t(el.dataset.i18nTitle);
  });
  const titleKey = document.documentElement.dataset.pageTitle;
  if (titleKey) document.title = t(titleKey);
}
