// The chosen language. The wording itself is in langs.js.
let lang = 'en-GB';
try {
  const saved = localStorage.getItem('lang');
  if (LANGS[saved]) lang = saved;  // 'en', saved by earlier versions, stays on the default
} catch {}

const t = (text, values = {}) => (DICT[lang]?.[text] || text).replace(/\{(\w+)\}/g, (all, key) => values[key] ?? all);
const locale = () => LANGS[lang].locale;
const rtl = () => lang === 'ar';  // Arabic is written from right to left

// The phone notification worker cannot read the setting above, so it gets its own copy.
function saveLanguage() {
  document.documentElement.lang = lang;
  document.documentElement.dir = rtl() ? 'rtl' : 'ltr';
  try { localStorage.setItem('lang', lang); } catch {}
  if (typeof caches !== 'undefined') caches.open('gs-lang').then(c => c.put('lang', new Response(lang))).catch(() => {});
}
saveLanguage();
