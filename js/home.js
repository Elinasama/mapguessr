import { getLang, setLang, applyI18n } from './i18n.js?v=12';

const buttons = Array.from(document.querySelectorAll('[data-lang]'));

function sync() {
  const lang = getLang();
  buttons.forEach((btn) => {
    const active = btn.dataset.lang === lang;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}

buttons.forEach((btn) => {
  btn.addEventListener('click', () => {
    setLang(btn.dataset.lang);
    applyI18n();
    sync();
  });
});

applyI18n();
sync();
