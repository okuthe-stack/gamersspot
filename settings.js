// How the app looks and behaves on this device. Loaded before app.js, so the sign-in screen follows it too.
const SIZES = { small: ['Small', 0.9], normal: ['Normal', 1], large: ['Large', 1.15], xl: ['Extra large', 1.3] };
const FONTS = { default: 'Default', sporty: 'Sporty', rounded: 'Rounded', classic: 'Classic', readable: 'Easy to read' };
const THEMES = { auto: 'Auto', light: 'Light', dark: 'Dark' };
const COLOURS = { green: 'Green', blue: 'Blue', purple: 'Purple', red: 'Red', orange: 'Orange' };
const LOOK = { size: 'normal', font: 'default', theme: 'auto', colour: 'green', saver: false };
const CHOICES = { size: SIZES, font: FONTS, theme: THEMES, colour: COLOURS };

let prefs = { ...LOOK };
try {
  const saved = JSON.parse(localStorage.getItem('look')) || {};
  for (const [key, list] of Object.entries(CHOICES)) if (Object.hasOwn(list, saved[key])) prefs[key] = saved[key];
  prefs.saver = saved.saver === true;
} catch {}

const darkPhone = window.matchMedia('(prefers-color-scheme: dark)');
function applyLook() {
  const root = document.documentElement;
  root.dataset.theme = prefs.theme === 'auto' ? (darkPhone.matches ? 'dark' : 'light') : prefs.theme;
  root.dataset.colour = prefs.colour;
  root.dataset.font = prefs.font;
  root.style.setProperty('--fs', SIZES[prefs.size][1]);
  // The bar at the top of the phone takes the same colour as the app's header.
  const meta = document.querySelector('meta[name=theme-color]');
  const pitch = getComputedStyle(root).getPropertyValue('--pitch').trim();
  if (meta && pitch) meta.content = pitch;
}
function setPref(key, value) {
  prefs[key] = value;
  try { localStorage.setItem('look', JSON.stringify(prefs)); } catch {}
  applyLook();
}
function resetLook() {
  for (const key of Object.keys(CHOICES)) setPref(key, LOOK[key]);
}
darkPhone.addEventListener('change', applyLook);
applyLook();
