// Sounds: a soft, low marimba, and the panel for tuning it.
let audio = null;

const pitch = name => { // 'F#4' -> Hz
  const [, letter, octave] = name.match(/^([A-G]#?)(\d)$/);
  const step = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 }[letter];
  return 440 * 2 ** (octave - 4 + (step - 9) / 12);
};

// ---------- the marimba ----------
let notes = []; // [{ freq, buffer, onset }], ready once the recordings are decoded

async function decode([freq, data]) {
  const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
  const buffer = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(bytes.buffer);
  const onset = Math.max(0, buffer.getChannelData(0).findIndex(v => Math.abs(v) > .01) / buffer.sampleRate - .003);
  return { freq, buffer, onset }; // onset skips the silence an encoder adds
}

const loading = Promise.all(SAMPLES.map(decode)).then(ready => { notes = ready; });

// ---------- playing notes ----------
let delay = 0; // lets a sample queue one sound after another

function output() { // notes -> softness filter -> volume -> speakers, partly by way of a room
  if (!audio.input) {
    const volume = audio.createGain(), limiter = audio.createDynamicsCompressor();
    const echo = audio.createConvolver(), level = audio.createGain(), length = Math.ceil(audio.sampleRate * 1.6);
    audio.input = audio.createBiquadFilter();
    audio.input.type = 'lowpass';
    audio.input.Q.value = -3; // no emphasis at the cut-off
    audio.volume = volume;
    limiter.threshold.value = -9;
    limiter.ratio.value = 12;
    echo.buffer = audio.createBuffer(2, length, audio.sampleRate);
    for (const side of [0, 1]) {
      const wave = echo.buffer.getChannelData(side);
      for (let i = 0; i < length; i++) wave[i] = (Math.random() * 2 - 1) * Math.exp(-6 * i / length);
    }
    audio.echo = level;
    audio.input.connect(volume);
    audio.input.connect(echo).connect(level).connect(volume);
    volume.connect(limiter).connect(audio.destination);
  }
  return audio.input;
}

function note(name, volume, length, at = 0) {
  if (!notes.length) return; // still being prepared
  length *= 2 ** ((settings.ring - 50) / 25); // the Length slider: a quarter to four times
  const freq = pitch(name) * 2 ** (settings.tune / 12), away = n => Math.abs(Math.log(n.freq / freq));
  const near = notes.reduce((a, b) => away(b) < away(a) ? b : a);
  const start = audio.currentTime + delay + at, player = audio.createBufferSource(), gain = audio.createGain();
  player.buffer = near.buffer;
  player.playbackRate.value = freq / near.freq;
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + .006);
  gain.gain.setTargetAtTime(0, start + length * .5, length * .2);
  player.connect(gain).connect(output());
  player.start(start, near.onset);
  player.stop(start + length * 1.7);
}

// ---------- what plays when ----------
const LINE = ['A2', 'C3', 'D3', 'E3', 'G3', 'A3', 'G3', 'E3', 'D3']; // a small bass line, one note per letter typed

const SOUNDS = {
  key: count => note(LINE[count - 1], .3, .45),
  erase: count => note(LINE[count], .16, .25),
  // Absent letters are barely there; misplaced and exact ones step up.
  reveal: (marks, step) => marks.forEach((m, i) =>
    note(['A2', 'E3', 'A3'][m], [.1, .22, .3][m], [.25, .5, .7][m], i * Math.max(step, 40) / 1000 + .1)),
  board: () => { note('E3', .28, .7); note('A3', .28, .9, .14); },
  reject: () => { note('A2', .26, .2); note('A2', .2, .25, .13); },
  win: () => [['A2', 0], ['E3', .16], ['A3', .32], ['C4', .48], ['E4', .64]].forEach(([n, at]) => note(n, .3, 1.1, at)),
  lose: () => [['E3', 0], ['D3', .24], ['A2', .48]].forEach(([n, at]) => note(n, .28, 1, at)),
  tick: () => note('A2', .2, .2),
};
// The switches in the panel. The first sound of each is its sample.
const GROUPS = { typing: ['key', 'erase'], tiles: ['reveal', 'board'], mistakes: ['reject'], ending: ['win', 'lose'], countdown: ['tick'] };

function prepare() {
  audio ||= new AudioContext();
  if (audio.state === 'suspended') audio.resume().catch(() => {}); // browsers wait for a first click or key
  output().frequency.value = 3200 * 2 ** (-settings.softness / 25); // 3200 Hz down to 200 Hz
  audio.echo.gain.value = settings.echo / 125;
  audio.volume.gain.value = (settings.volume / 50) ** 1.5;
}

function play(name, ...args) {
  if (!settings.sound || settings.silent.some(g => GROUPS[g].includes(name))) return;
  prepare();
  SOUNDS[name](...args);
}

const typeSample = () => [1, 2, 3, 4, 5].forEach(count => { delay = (count - 1) * .17; SOUNDS.key(count); delay = 0; });

async function sample(group) { // heard even if that switch is off
  if (!settings.sound) return;
  prepare();
  await loading;
  if (group === 'typing') typeSample();
  else if (group) SOUNDS[GROUPS[group][0]]([0, 1, 2, 0, 2], 90);
  else {
    typeSample();
    delay = 1.3;
    SOUNDS.win();
    delay = 0;
  }
}

// ---------- panel ----------
function changeSound(change) {
  Object.assign(settings, change);
  save('wordle.settings', settings);
  syncSound();
}

function syncSound() {
  for (const b of document.querySelectorAll('.sound')) {
    b.dataset.on = settings.sound;
    b.setAttribute('aria-label', text().sound);
    b.setAttribute('aria-expanded', !$('soundPanel').hidden);
  }
  for (const b of $('styles').children)
    b.setAttribute('aria-pressed', b.dataset.style === (settings.sound ? 'marimba' : 'off'));
  for (const slider of document.querySelectorAll('#soundPanel [type=range]')) slider.value = settings[slider.name];
  for (const box of document.querySelectorAll('#soundPanel [type=checkbox]')) box.checked = !settings.silent.includes(box.name);
}

function showSoundPanel(open) {
  $('soundPanel').hidden = !open;
  if (open) hideThemePanel();
  syncSound();
}

function buildSoundPanel() {
  for (const id of ['marimba', 'off']) {
    const b = el('button');
    b.type = 'button';
    b.dataset.style = id;
    b.dataset.t = `${id}Sound`;
    b.onclick = () => {
      changeSound({ sound: id !== 'off' });
      sample();
    };
    $('styles').append(b);
  }
  for (const group in GROUPS) {
    const row = el('label'), name = el('span'), box = el('input');
    name.dataset.t = `${group}Sound`;
    box.type = 'checkbox';
    box.name = group;
    box.onchange = () => {
      changeSound({ silent: Object.keys(GROUPS).filter(g => g === group ? !box.checked : settings.silent.includes(g)) });
      if (box.checked) sample(group);
    };
    row.append(name, box);
    $('soundPanel').append(row);
  }
  for (const slider of document.querySelectorAll('#soundPanel [type=range]')) {
    slider.oninput = () => { changeSound({ [slider.name]: +slider.value }); if (audio) prepare(); };
    slider.onchange = () => sample('typing');
  }
  for (const b of document.querySelectorAll('.sound')) b.onclick = () => showSoundPanel($('soundPanel').hidden);
  $('soundClose').onclick = () => showSoundPanel(false);
  // During a game the keyboard belongs to the guess: hand it back after every click here.
  for (const e of [$('soundPanel'), ...document.querySelectorAll('.sound')])
    e.addEventListener('click', () => { if (round && !round.over) document.activeElement.blur(); });
  addEventListener('keydown', e => { if (e.key === 'Escape') showSoundPanel(false); });
}
