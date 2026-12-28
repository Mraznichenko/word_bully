// Colours. The player picks four; every other shade is worked out from them.
// Runs in <head>, before anything is drawn, so the page never flashes the wrong colours.
const PRESETS = {
  violet:   { bg: '#f3f1f7', accent: '#5a35b8', hit: '#0b7a5c', near: '#f2b632' },
  night:    { bg: '#1a1426', accent: '#a78bfa', hit: '#14906e', near: '#f2b632' },
  sky:      { bg: '#dfeaf0', accent: '#c93a17', hit: '#17784f', near: '#ffc23c' },
  forest:   { bg: '#16302a', accent: '#f0c05a', hit: '#2f9e6e', near: '#f0a03c' },
  graphite: { bg: '#24272b', accent: '#7cc4ff', hit: '#2b9268', near: '#f2b941' },
  burgundy: { bg: '#ecd6d8', accent: '#7e1f3b', hit: '#1f7a57', near: '#f2b941' },
};
const DEFAULT_TILES = 8; // how visible the background letters are, in percent

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, share) => {
  const [x, y] = [rgb(a), rgb(b)];
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * share).toString(16).padStart(2, '0')).join('');
};
const luminance = hex => {
  const [r, g, b] = rgb(hex).map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  return .2126 * r + .7152 * g + .0722 * b;
};
const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
};
// White text where it reads well enough, otherwise whichever of white and black reads better.
const textOn = (hex, enough) => contrast(hex, '#ffffff') >= enough ||
  contrast(hex, '#ffffff') > contrast(hex, '#000000') ? '#ffffff' : '#000000';

function palette({ bg, accent, hit, near, tiles }) {
  const pole = textOn(bg, 21), dark = pole === '#ffffff';
  let card = mix(bg, '#ffffff', dark ? .08 : .7);
  if (contrast(card, pole) < 5) card = mix(bg, '#000000', .15); // mid-tones: a lighter card would wash out the text
  // Tint text with the background colour as far as it stays readable.
  const reads = (color, target) => Math.min(contrast(color, bg), contrast(color, card)) >= target;
  const mean = rgb(bg).reduce((a, v) => a + v) / 3;
  const deep = '#' + rgb(bg).map(v => Math.round(Math.min(60, Math.max(0, 24 + (v - mean) * 6))).toString(16).padStart(2, '0')).join('');
  const tinted = (share, target) => {
    for (const end of dark ? [pole] : [deep, pole])
      for (let s = share; s <= 1; s += .05)
        if (reads(mix(bg, end, s), target)) return mix(bg, end, s);
    return pole;
  };
  const ink = tinted(.85, 7), miss = mix(bg, ink, .5);
  return {
    dark,
    vars: {
      bg, card, ink, soft: tinted(.6, 4.5), line: mix(bg, ink, .24), ghost: mix(bg, ink, tiles / 100),
      accent, 'on-accent': textOn(accent, 4.5), hit, 'hit-ink': textOn(hit, 3),
      near, 'near-ink': textOn(near, 4.5), miss, 'miss-ink': textOn(miss, 3),
    },
  };
}

const prefersDark = typeof matchMedia === 'undefined' ? null : matchMedia('(prefers-color-scheme: dark)');
let chosen = null; // null: violet, light or dark to match the computer

const theme = () => chosen || { ...PRESETS[prefersDark.matches ? 'night' : 'violet'], tiles: DEFAULT_TILES };

function applyTheme() {
  const { dark, vars } = palette(theme());
  const { style } = document.documentElement;
  for (const name in vars) style.setProperty(`--${name}`, vars[name]);
  style.colorScheme = dark ? 'dark' : 'light';
}

function chooseTheme(change) {
  chosen = change && { ...theme(), ...change };
  try {
    if (chosen) localStorage.setItem('wordle.theme', JSON.stringify(chosen));
    else localStorage.removeItem('wordle.theme');
  } catch {}
  applyTheme();
  syncThemePanel();
}

function syncThemePanel() {
  const now = theme();
  for (const input of document.querySelectorAll('#theme input')) input.value = now[input.name];
  for (const b of document.querySelectorAll('#presets button'))
    b.setAttribute('aria-pressed', ['bg', 'accent', 'hit', 'near'].every(k => PRESETS[b.dataset.preset][k] === now[k]));
}

function hideThemePanel() {
  document.getElementById('theme').hidden = true;
  document.getElementById('themeToggle').setAttribute('aria-expanded', false);
}

function buildThemePanel() {
  const panel = document.getElementById('theme'), toggle = document.getElementById('themeToggle');
  for (const id in PRESETS) {
    const b = document.createElement('button'), swatch = document.createElement('i'), name = document.createElement('span');
    const { bg, accent, hit, near } = PRESETS[id];
    b.type = 'button';
    b.dataset.preset = id;
    swatch.style.background = `linear-gradient(90deg, ${bg} 40%, ${accent} 40% 60%, ${hit} 60% 80%, ${near} 80%)`;
    name.dataset.t = id;
    b.append(swatch, name);
    b.onclick = () => chooseTheme(PRESETS[id]);
    document.getElementById('presets').append(b);
  }
  for (const input of panel.querySelectorAll('input'))
    input.oninput = () => chooseTheme({ [input.name]: input.type === 'range' ? +input.value : input.value });
  const show = open => { panel.hidden = !open; toggle.setAttribute('aria-expanded', open); };
  toggle.onclick = () => { showSoundPanel(false); show(panel.hidden); };
  document.getElementById('themeClose').onclick = () => { show(false); toggle.focus(); };
  document.getElementById('themeReset').onclick = () => chooseTheme(null);
  document.getElementById('play').addEventListener('click', hideThemePanel);
  prefersDark.onchange = () => { applyTheme(); syncThemePanel(); };
  syncThemePanel();
}

if (typeof module !== 'undefined') module.exports = { PRESETS, palette, contrast };
else {
  try { chosen = JSON.parse(localStorage.getItem('wordle.theme')); } catch {}
  applyTheme();
}
