const $ = id => document.getElementById(id);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const LENGTHS = [3, 4, 5, 6, 7, 8, 9];
const BLITZ_SECONDS = 180, BLITZ_BONUS = 15;

// The little board on each menu card: 2 exact, 1 misplaced, 0 absent, x crossed out.
const GLYPHS = { classic: ['20122'], double: ['212', '022'], quad: ['21', '02', '12', '20'], evil: ['00000'], tally: ['22', '1'], liar: ['20x12'], blitz: ['22222'], chaos: ['1', '20', '012'] };

// Faint tiles behind everything: [left %, top %, size in px, tilt in degrees]. Kept to the sides.
const BACKDROP = [[2, 9, 120, -14], [15, 2, 64, 10], [11, 30, 84, 18], [-2, 46, 150, 8], [13, 58, 70, -20], [3, 76, 104, 14], [16, 88, 130, -8],
  [90, 5, 140, 12], [81, 15, 66, -16], [94, 33, 96, -10], [84, 44, 116, 16], [95, 60, 72, 22], [83, 72, 88, -12], [91, 84, 150, 9]];

const MODES = {
  classic: {},
  double: { boards: 2, extra: 1 },
  quad: { boards: 4, extra: 3 },
  evil: { extra: 2 },
  tally: { extra: 3 },
  liar: { extra: 3 },
  blitz: { run: true },
  chaos: { run: true },
};

const TWISTS = {
  headStart: {},
  shortFuse: { extra: -1 },
  blackout: {},
  tally: { extra: 3 },
  twins: { boards: 2, extra: 1 },
};

// ---------- saved settings and stats ----------
const load = (key, fallback) => {
  try { return { ...fallback, ...JSON.parse(localStorage.getItem(key)) }; } catch { return fallback; }
};
const save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };

// An earlier version saved typing as switched off (in `muted`); keep only the other switches from it.
const silent = (load('wordle.settings', {}).muted || []).filter(group => group !== 'typing');
const settings = load('wordle.settings', { lang: 'en', mode: 'classic', length: 5, pool: 'easy', hard: false, sound: true, volume: 50, softness: 50, tune: 0, ring: 50, echo: 20, marking: false, silent });
const stats = load('wordle.stats', {});
const history = load('wordle.history', { recent: [] });
const rules = load('wordle.rules', { seen: false });
const player = load('wordle.player', { name: '' });
const text = () => TEXT[settings.lang];
const statKey = id => settings.lang === 'en' ? id : `${settings.lang}.${id}`; // each language keeps its own

// ---------- words ----------
const DICTIONARIES = { en: WORDS, ru: WORDS_RU, uk: WORDS_UK, de: WORDS_DE };
const MEANINGS = { en: DEFS_EN, ru: DEFS_RU, uk: DEFS_UK, de: DEFS_DE };
const cache = {};
function wordsFor(n, lang = settings.lang) {
  const key = lang + n;
  if (!cache[key]) {
    const words = DICTIONARIES[lang][n];
    const easy = split(words.easy, n);
    cache[key] = { valid: new Set(split(words.valid, n)), easy, wild: [...easy, ...split(words.wild, n)] };
  }
  return cache[key];
}

function newAnswer(n) {
  let word;
  do word = pick(wordsFor(n)[settings.pool]); while (history.recent.includes(word));
  history.recent = [...history.recent, word].slice(-100);
  save('wordle.history', history);
  return word;
}

// Tiles and keys are shown in capitals, and a browser would turn ß into SS.
const show = letters => letters.replace(/ß/g, 'ẞ');
const upper = letters => show(letters).toUpperCase();

// ---------- menu ----------
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function statLine(id) {
  const s = stats[statKey(id)];
  if (!s) return '';
  return MODES[id].run ? text().bestRun(s.best) : text().record(s);
}

function setting(key, value, label) {
  const b = el('button', '', label);
  b.type = 'button';
  b.dataset.key = key;
  b.dataset.value = value;
  b.onclick = () => { settings[key] = value; save('wordle.settings', settings); syncMenu(); };
  return b;
}

function glyph(id) {
  const g = el('i', 'glyph');
  for (const marks of GLYPHS[id]) {
    const group = el('i');
    for (const m of marks) group.append(el('i', `m${m}`));
    g.append(group);
  }
  return g;
}

function buildMenu() {
  [...'wordbully'].forEach((c, i) => $('logo').append(el('span', `tile m${[2, 1, 0, 2, 0, 1, 2, 0, 2][i]}`, c)));
  for (const id in MODES) {
    const b = setting('mode', id, '');
    b.className = 'mode';
    b.append(el('b'), el('span'), el('small'), glyph(id));
    $('modes').append(b);
  }
  for (const lang in TEXT) {
    const b = setting('lang', lang, TEXT[lang].language);
    b.lang = lang;
    $('languages').append(b);
  }
  for (const n of LENGTHS) $('lengths').append(setting('length', n, n));
  $('lengths').append(setting('length', 'random', ''));
  $('pools').append(setting('pool', 'easy', ''), setting('pool', 'wild', ''));
  $('hard').append(setting('hard', false, ''), setting('hard', true, ''));
  $('play').onclick = () => begin();
  $('howTo').onclick = () => showRules();
  $('rulesClose').onclick = () => $('rules').close();
}

function begin(rival) {
  if (rules.seen || Object.keys(stats).length) startSession(rival);
  else showRules(() => startSession(rival)); // a new player reads the rules first
}

function showRules(then) {
  const t = text(), [answer, guess] = t.example, marks = score(guess, answer), row = el('div', 'row'), key = el('ul');
  const tile = i => el('span', `tile m${marks[i]}`, show(guess[i]));
  row.append(...marks.map((_, i) => tile(i)));
  for (const m of [HIT, NEAR, MISS]) {
    const line = el('li'), i = marks.indexOf(m);
    line.append(tile(i), el('span', '', t.rulesMarks[m](upper(guess[i]))));
    key.append(line);
  }
  $('rulesText').replaceChildren(el('p', '', t.rulesGoal), el('p', '', t.rulesGuess(upper(guess))), row, key,
    el('p', '', t.rulesEnd(upper(answer))), el('p', '', t.rulesRows), el('p', '', t.rulesStart));
  $('rules').onclose = () => {
    rules.seen = true;
    save('wordle.rules', rules);
    then?.();
  };
  $('rules').showModal();
  $('rules').scrollTop = 0; // focusing the button scrolls a small screen down to it
}

const noHard = mode => !!MODES[mode].boards || ['tally', 'liar'].includes(mode);

function syncMenu() {
  syncSound();
  const t = text();
  document.documentElement.lang = settings.lang;
  document.title = t.title;
  $('themeToggle').setAttribute('aria-label', t.colors);
  $('backdrop').replaceChildren(...BACKDROP.map(([x, y, size, tilt], i) => {
    const tile = el('span', '', show(t.backdrop[i]));
    tile.style.cssText = `left:${x}%; top:${y}%; --size:${size}px; rotate:${tilt}deg`;
    return tile;
  }));
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = t[e.dataset.t];
  for (const v of ['random', 'easy', 'wild']) document.querySelector(`#options [data-value=${v}]`).textContent = t[v];
  [t.offSound, t.on].forEach((name, i) => { $('hard').children[i].textContent = name; });
  for (const b of document.querySelectorAll('#menu [data-key]'))
    b.setAttribute('aria-pressed', String(settings[b.dataset.key]) === b.dataset.value);
  for (const b of document.querySelectorAll('.mode'))
    [...t.modes[b.dataset.value], statLine(b.dataset.value)].forEach((s, i) => { b.children[i].textContent = s; });
  $('lengths').parentElement.disabled = settings.mode === 'chaos';
  $('hard').parentElement.disabled = noHard(settings.mode);
  $('hardNote').textContent = noHard(settings.mode) ? t.hardOff : t.hardOn;
}

function showMenu() {
  if (MODES[session.mode].run) record(false); // leaving a run still counts its score
  stopClock();
  round = null;
  $('game').hidden = true;
  $('menu').hidden = false;
  syncMenu();
}

// ---------- playing ----------
let session = null; // { mode, solved, words, rival, score }
let round = null;   // { n, boards, typed, guesses, max, twist, tally, liar, notes, over, busy }
let clock = null;   // { ends, timer }

// rival: the challenge being answered, if any (see readChallenge)
function startSession(rival) {
  stopClock();
  session = { mode: settings.mode, solved: 0, words: [], rival };
  buildKeyboard();
  $('menu').hidden = true;
  $('game').hidden = false;
  if (session.mode === 'blitz') startClock(BLITZ_SECONDS);
  startRound();
}

function startRound() {
  const mode = MODES[session.mode];
  const chaos = session.mode === 'chaos';
  const twistId = chaos ? pick(Object.keys(TWISTS).filter(t => t !== session.lastTwist)) : null;
  session.lastTwist = twistId;
  const twist = TWISTS[twistId] || {};
  const n = chaos || settings.length === 'random' ? pick(LENGTHS) : settings.length;
  const count = twist.boards || mode.boards || 1;
  const given = session.rival?.words || [];

  round = {
    n, twist: twistId, tally: session.mode === 'tally' || twistId === 'tally', liar: session.mode === 'liar', notes: {}, typed: '', guesses: [], over: false, busy: false,
    max: BASE_GUESSES[n] + (mode.extra || 0) + (twist.extra || 0),
    boards: Array.from({ length: count }, (_, i) => ({ answer: given[i] || newAnswer(n), rows: [], solved: false })),
    candidates: session.mode === 'evil' ? wordsFor(n)[settings.pool] : null,
    ghost: twistId === 'headStart' ? Math.floor(Math.random() * n) : -1,
  };
  $('twist').hidden = !chaos;
  if (chaos) {
    const [name, about] = text().twists[twistId];
    $('twist').replaceChildren(el('b', '', name), `: ${about}`);
  }
  renderMarker();
  document.activeElement.blur(); // a hidden button would otherwise swallow Enter
  $('result').hidden = true;
  $('keyboard').hidden = false;
  $('giveUp').hidden = false;
  $('giveUp').textContent = session.mode === 'blitz' ? text().skip : text().giveUp;
  render();
}

function submit() {
  const r = round;
  if (r.over || r.busy) return;
  const guess = r.typed;
  if (guess.length < r.n) return reject(text().needs(r.n));
  if (r.guesses.includes(guess)) return reject(text().tried);
  if (!wordsFor(r.n).valid.has(guess)) return reject(text().unknown);
  if (settings.hard && r.boards.length === 1 && !r.tally && !r.liar) {
    const missed = hardViolation(guess, r.boards[0].rows);
    if (missed) {
      const letter = upper(missed.letter);
      return reject(missed.spot ? text().hardSpot(missed.spot, letter) : text().hardUse(letter, missed.count));
    }
  }

  if (r.candidates) {
    r.candidates = dodge(guess, r.candidates);
    r.boards[0].answer = pick(r.candidates);
  }
  $('toast').classList.remove('show');
  r.guesses.push(guess);
  r.typed = '';
  for (const b of r.boards) {
    if (b.solved) continue;
    b.solved = guess === b.answer;
    const marks = score(guess, b.answer);
    b.rows.push({ word: guess, ...(r.liar && !b.solved ? lie(marks) : { marks }) });
  }

  // Hold the keyboard colours and the result until the tiles have turned over.
  const step = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : session.mode === 'blitz' ? 40 : 90;
  r.busy = true;
  renderBoards(step);
  // With several boards each tile sounds its best result. Tally must not give positions away.
  const fresh = r.boards.filter(b => b.rows.length === r.guesses.length).map(b => b.rows.at(-1));
  play('reveal', [...guess].map((_, i) => r.tally ? MISS : Math.max(...fresh.map(row => row.marks[i]))), step);
  setTimeout(() => {
    if (round !== r || r.over) return;
    r.busy = false;
    renderKeyboard();
    if (r.boards.every(b => b.solved)) endRound(true);
    else if (r.guesses.length >= r.max) endRound(false);
    else if (fresh.some(row => row.word === guess && row.marks.every(m => m === HIT))) play('board');
  }, step ? step * r.n + 320 : 0);
}

function endRound(won, reason) {
  const r = round;
  if (!r.over) session.words.unshift(...r.boards);
  r.over = true;
  r.typed = '';
  play(won ? 'win' : 'lose');
  session.solved += r.boards.filter(b => b.solved).length; // words, not rounds: Twins has two

  if (session.mode === 'blitz' && reason !== 'time') {
    if (won) clock.ends += BLITZ_BONUS * 1000;
    toast(won ? text().bonus : text().itWas(upper(r.boards[0].answer)));
    setTimeout(() => { if (round === r && clock) startRound(); }, won ? 700 : 1400);
    renderStatus();
    return;
  }

  const chaosGoesOn = session.mode === 'chaos' && won;
  stopClock();
  record(won);
  renderStatus();

  const t = text();
  let title = won ? t.solvedIn(r.guesses.length) : reason === 'time' ? t.timeUp : t.lost;
  if (MODES[session.mode].run && !won) title += `: ${t.runTotal(session.solved)}`;
  const next = el('button', 'primary', chaosGoesOn ? t.next : t.again);
  next.onclick = chaosGoesOn ? startRound : () => startSession();
  const summary = el('div', 'summary'), heading = el('div'), meanings = el('dl');
  heading.append(el('h2', '', title),
    el('p', '', chaosGoesOn ? `${t.soFar(session.solved)} ${statLine('chaos')}` : statLine(session.mode)));
  const actions = el('div', 'actions');
  actions.append(next);
  summary.append(heading, actions);
  if (!chaosGoesOn) {
    session.score = MODES[session.mode].run ? session.solved : won ? r.guesses.length : 0;
    if (session.rival) heading.append(...verdict(session.rival));
    const dare = el('button', '', t.challenge);
    dare.type = 'button';
    dare.onclick = openShare;
    actions.append(dare);
  }
  for (const b of session.mode === 'blitz' ? session.words : r.boards) meanings.append(...meaning(b));
  $('result').replaceChildren(summary, meanings);
  $('keyboard').hidden = true;
  $('giveUp').hidden = true;
  renderMarker();
  $('result').hidden = false;
  renderBoards(); // drop the unused rows and refit above the meanings
  next.focus({ preventScroll: true });
}

// ---------- challenge links ----------
// The whole challenge travels after the # of the link, so nothing is stored online.
// score: words solved in a run; otherwise guesses used, or 0 when the word was not found.
const SITE = 'https://mraznichenko.github.io/word_bully/';

function challengeLink() {
  const run = !!MODES[session.mode].run, sameWord = !run && session.mode !== 'evil'; // Evil has no fixed word
  const data = [settings.lang, session.mode, run ? settings.length : round.n, settings.pool, settings.hard && !noHard(session.mode),
    player.name, session.score, sameWord ? round.boards.map(b => b.answer) : []];
  const code = btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(data))));
  const page = location.protocol === 'file:' ? SITE : location.origin + location.pathname;
  return `${page}#c=${code.replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')}`;
}

// Anyone can edit a link, so everything in it is checked. Returns null when something is off.
function readChallenge(code) {
  try {
    const bytes = Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    const [lang, mode, length, pool, hard, sender, score, words] = JSON.parse(new TextDecoder().decode(bytes));
    const name = sender.trim().slice(0, 20), known = Object.hasOwn(MODES, mode), run = known && MODES[mode].run;
    const count = run || mode === 'evil' ? 0 : MODES[mode]?.boards || 1;
    const good = known && Object.hasOwn(TEXT, lang) && ['easy', 'wild'].includes(pool) && typeof hard === 'boolean' && name &&
      (LENGTHS.includes(length) || (run && length === 'random')) && Number.isInteger(score) && score >= 0 && score < 1000 &&
      words.length === count && words.every(w => w.length === length && wordsFor(length, lang).valid.has(w));
    return good ? { lang, mode, length, pool, hard, name, score, words } : null;
  } catch { return null; }
}

const scoreText = (t, mode, score) => MODES[mode].run ? t.runTotal(score) : score ? t.guesses(score) : t.notSolved;

function verdict({ mode, name, score }) {
  const t = text(), worth = s => MODES[mode].run ? s : -(s || Infinity); // more words, or fewer guesses
  const mine = worth(session.score), theirs = worth(score);
  return [el('p', 'verdict', mine > theirs ? t.youWin : mine < theirs ? t.theyWin(name) : t.tie),
    el('p', '', `${name}: ${scoreText(t, mode, score)} · ${t.you}: ${scoreText(t, mode, session.score)}`)];
}

function offerChallenge() {
  if (!location.hash.startsWith('#c=')) return;
  const rival = readChallenge(location.hash.slice(3));
  window.history.replaceState(null, '', location.pathname + location.search); // a refresh should not ask again
  const t = rival ? TEXT[rival.lang] : text();
  $('inviteTitle').textContent = rival ? t.invites(rival.name) : t.badLink;
  $('inviteText').replaceChildren();
  if (rival) {
    const about = [t.modes[rival.mode][0]];
    if (rival.mode !== 'chaos') about.push(`${t.letters}: ${rival.length === 'random' ? t.random : rival.length}`);
    if (rival.hard) about.push(t.hard);
    $('inviteText').append(el('p', '', about.join(' · ')), el('p', '', t.modes[rival.mode][1]),
      el('p', 'verdict', `${rival.name}: ${scoreText(t, rival.mode, rival.score)}`));
  }
  $('accept').hidden = !rival;
  $('accept').textContent = t.accept;
  $('decline').textContent = rival ? t.notNow : t.done;
  $('accept').onclick = () => {
    $('invite').close();
    if (round) showMenu();
    const { lang, mode, length, pool, hard } = rival;
    Object.assign(settings, { lang, mode, length, pool, hard });
    syncMenu();
    begin(rival);
  };
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  $('invite').showModal();
}

function openShare() {
  $('nickname').value = player.name;
  $('copyLink').textContent = text().copyLink;
  $('shareText').hidden = true;
  $('share').showModal();
}

$('shareForm').onsubmit = async e => {
  e.preventDefault();
  const name = $('nickname').value.trim();
  if (!name) return;
  player.name = name;
  save('wordle.player', player);
  const t = text(), { mode, rival, score } = session;
  const results = [...(rival ? [rival] : []), { name, score }].map(p => `${p.name}: ${scoreText(t, mode, p.score)}`);
  const message = `Word Bully, ${t.modes[mode][0]}. ${results.join(' · ')}. ${t.beatIt}\n${challengeLink()}`;
  try {
    await navigator.clipboard.writeText(message);
    $('copyLink').textContent = t.copied;
  } catch { // some browsers refuse; let the player copy it by hand
    $('shareText').value = message;
    $('shareText').hidden = false;
    $('shareText').select();
  }
};
$('shareClose').onclick = () => $('share').close();
$('decline').onclick = () => $('invite').close();
addEventListener('hashchange', offerChallenge); // a link opened while the game is already open

function meaning({ answer, solved }) {
  const t = text();
  const [note, ...senses] = MEANINGS[settings.lang][answer] || ['', t.noMeaning];
  const term = el('dt', solved ? 'solved' : 'missed'), body = el('dd');
  const spelled = settings.lang === 'de' && note; // German nouns get their capital back
  term.append(el('b', '', spelled || answer));
  if (note && !spelled) term.append(el('span', '', note === 'en' ? t.inEnglish : note));
  const link = el('a', '', t.lookUp);
  link.href = t.dictionary + encodeURIComponent(note && note !== 'en' ? note.split(' / ')[0] : answer);
  link.target = '_blank';
  link.rel = 'noreferrer';
  term.append(link);
  for (const s of senses) body.append(el('p', '', s));
  return [term, body];
}

function record(won) {
  const id = statKey(session.mode);
  if (MODES[session.mode].run) {
    const best = stats[id] ? stats[id].best : 0;
    stats[id] = { best: Math.max(best, session.solved) };
  } else {
    const s = stats[id] || (stats[id] = { played: 0, won: 0, streak: 0, best: 0 });
    s.played++;
    if (won) s.won++;
    s.streak = won ? s.streak + 1 : 0;
    s.best = Math.max(s.best, s.streak);
  }
  save('wordle.stats', stats);
}

// ---------- clock ----------
function startClock(seconds) {
  clock = { ends: Date.now() + seconds * 1000 };
  clock.timer = setInterval(() => {
    const left = Math.ceil((clock.ends - Date.now()) / 1000);
    if (left > 0) {
      if (left <= 10 && left !== clock.last) play('tick');
      clock.last = left;
      return renderStatus();
    }
    if (round.busy) return; // a guess made in time still counts
    endRound(false, 'time');
  }, 200);
}

function stopClock() {
  if (clock) clearInterval(clock.timer);
  clock = null;
}

// ---------- drawing ----------
function render() { renderStatus(); renderBoards(); renderKeyboard(); }

function renderStatus() {
  const parts = [text().modes[session.mode][0]];
  if (MODES[session.mode].run) parts.push(text().solvedCount(session.solved));
  if (clock) {
    const s = Math.max(0, Math.ceil((clock.ends - Date.now()) / 1000));
    parts.push(`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
  }
  $('status').textContent = parts.join('  ·  ');
}

// step: when given, the newest row flips over with this delay per tile (ms).
function renderBoards(step) {
  const r = round;
  $('boards').replaceChildren(...r.boards.map((b, i) => {
    const board = el('div', b.solved && r.boards.length > 1 && !r.over ? 'board solved' : 'board');
    for (let y = 0; y < shownRows(); y++) {
      const row = el('div', 'row');
      const done = b.rows[y];
      const current = !done && !b.solved && !r.over && y === r.guesses.length;
      for (let x = 0; x < r.n; x++) {
        const t = el('span', 'tile');
        if (done) {
          t.textContent = show(done.word[x]);
          t.classList.add(r.tally ? noteClass(done.word[x], x) : `m${done.marks[x]}`);
          if (r.tally) Object.assign(t.dataset, { letter: done.word[x], spot: x });
          if (r.liar) {
            Object.assign(t.dataset, { row: y, spot: x });
            t.classList.toggle('crossed', x === (r.over ? done.lie : done.crossed)); // the real lies, once it is over
          }
          if (step && y === r.guesses.length - 1) {
            t.classList.add('flip');
            t.style.setProperty('--i', x);
            t.style.setProperty('--step', `${step}ms`);
          }
        } else if (current && r.typed[x]) {
          t.textContent = show(r.typed[x]);
          t.classList.add('typed');
        } else if (current && x === r.ghost) {
          t.textContent = show(b.answer[x]);
          t.classList.add('ghost');
        }
        row.append(t);
      }
      if (r.tally) {
        const cell = el('span', 'tally');
        if (done) for (const [mark, cls] of [[HIT, 'h'], [NEAR, 'n']])
          cell.append(el('span', cls, done.marks.filter(m => m === mark).length));
        row.append(cell);
      }
      if (current) {
        row.classList.add('current');
        row.dataset.board = i;
      }
      board.append(row);
    }
    return board;
  }));
  fitBoards();
}

// Once a round is over only the rows that were played are drawn.
const shownRows = () => round.over ? Math.max(round.guesses.length, 1) : round.max;

// Try every column count and keep the one that allows the largest tiles.
function fitBoards() {
  if (!round) return;
  const area = $('boards'), count = round.boards.length;
  const cells = round.n + (round.tally ? 1.7 : 0);
  let best = { tile: 0 };
  for (let cols = 1; cols <= count; cols++) {
    const rows = Math.ceil(count / cols);
    const w = (area.clientWidth - 24 * (cols - 1)) / cols / cells - 4;
    const h = (area.clientHeight - 14 * (rows - 1)) / rows / shownRows() - 4;
    const tile = Math.floor(Math.min(w, h, 62));
    if (tile > best.tile) best = { tile, cols };
  }
  area.style.setProperty('--tile', `${Math.max(best.tile, 16)}px`);
  area.style.gridTemplateColumns = `repeat(${best.cols || 1}, max-content)`;
}

function buildKeyboard() {
  $('keyboard').replaceChildren();
  for (const line of text().keyboard) {
    const row = el('div', 'keys');
    for (const c of line) {
      const name = { '>': 'Enter', '<': 'Backspace' }[c] || c;
      const b = el('button', name === c ? 'key' : 'key wide', { Enter: text().enter, Backspace: text().del }[name] || show(c));
      b.type = 'button';
      b.dataset.k = name;
      b.tabIndex = -1; // the real keyboard already does this job
      b.onmousedown = e => e.preventDefault();
      b.onclick = () => press(name);
      row.append(b);
    }
    $('keyboard').append(row);
  }
}

function renderKeyboard() {
  const r = round, multi = r.boards.length > 1;
  const known = r.boards.map(b => {
    const best = {};
    if (r.tally) { // only what the player has marked
      for (const c in r.notes) {
        const { absent, spots } = r.notes[c], marks = Object.values(spots);
        if (absent) best[c] = MISS;
        else if (marks.length) best[c] = Math.max(...marks);
      }
      return best;
    }
    for (const { word, marks, crossed } of b.rows)
      marks.forEach((m, i) => { if (i !== crossed) best[word[i]] = Math.max(best[word[i]] ?? 0, m); });
    return best;
  });
  for (const key of document.querySelectorAll('.key:not(.wide)')) {
    const c = key.dataset.k;
    key.className = 'key';
    key.replaceChildren(show(c));
    if (r.twist === 'blackout') continue;
    if (!multi) {
      if (c in known[0]) key.classList.add(`m${known[0][c]}`);
      continue;
    }
    // One pip per board, in reading order. Solved boards no longer need the letter.
    const marks = known.map((k, i) => r.boards[i].solved ? MISS : k[c]);
    if (marks.every(m => m === MISS)) key.classList.add('m0');
    const pips = el('span', 'pips');
    marks.forEach(m => pips.append(el('i', m === undefined ? '' : `p${m}`)));
    key.append(pips);
  }
}

// ---------- coloring letters in Tally ----------
// notes[letter] = { absent, spots: { position: NEAR or HIT } }. Absent covers every tile with that
// letter; the spots are kept underneath, so stepping past it loses nothing.
function noteClass(letter, spot) {
  const note = round.notes[letter];
  const mark = note?.absent ? MISS : note?.spots[spot];
  return mark === undefined ? 'typed' : `m${mark}`;
}

// Each press moves on: plain, not in the word, wrong spot, right spot, plain.
function markLetter({ letter, spot }) {
  const note = round.notes[letter] ||= { absent: false, spots: {} };
  if (note.absent) {
    note.absent = false;
    note.spots[spot] = NEAR;
  } else if (note.spots[spot] === NEAR) note.spots[spot] = HIT;
  else if (note.spots[spot] === HIT) delete note.spots[spot];
  else note.absent = true;
  for (const t of document.querySelectorAll('#boards [data-letter]'))
    if (t.dataset.letter === letter) t.className = `tile ${noteClass(letter, t.dataset.spot)}`;
  renderKeyboard();
}

// ---------- crossing out lies in Liar ----------
// One per guess, since each has one lie, and never an absent mark, since those are true. The keyboard ignores what is crossed out.
function crossOut({ row, spot }) {
  const guess = round.boards[0].rows[row];
  if (guess.marks[spot] === MISS) return;
  guess.crossed = guess.crossed === +spot ? undefined : +spot;
  for (const t of document.querySelectorAll(`#boards [data-row="${row}"]`))
    t.classList.toggle('crossed', +t.dataset.spot === guess.crossed);
  renderKeyboard();
}

// ---------- the button for both ----------
function renderMarker() {
  const on = settings.marking, { tally, liar, over } = round, t = text();
  const lied = liar && over && round.boards[0].rows.some(row => row.lie !== undefined);
  $('marker').hidden = over ? !lied : !tally && !liar;
  $('mark').hidden = over;
  $('mark').className = liar ? 'cross' : '';
  $('markLabel').textContent = liar ? t.cross : t.mark;
  $('mark').setAttribute('aria-pressed', on);
  $('marker').classList.toggle('on', on || over);
  $('markHint').textContent = over ? t.liesWere : !on ? t.markHint : liar ? t.crossOn : t.markOn;
  $('boards').classList.toggle('marking', (tally || liar) && !over && on);
}

$('mark').onclick = () => {
  settings.marking = !settings.marking;
  save('wordle.settings', settings);
  $('mark').blur(); // so Enter goes back to submitting
  renderMarker();
  fitBoards();
};
$('boards').onmousedown = e => { if (round.tally || round.liar) e.preventDefault(); }; // Shift + click would select text
$('boards').onclick = e => {
  const tile = e.target.closest('[data-spot]');
  if (tile && !round.over && (e.shiftKey || settings.marking)) (round.liar ? crossOut : markLetter)(tile.dataset);
};

let toastTimer;
function toast(message) {
  $('toast').textContent = message;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 1600);
}

function reject(message) {
  play('reject');
  toast(message);
  for (const row of document.querySelectorAll('.current')) {
    row.classList.remove('shake');
    void row.offsetWidth; // restart the animation
    row.classList.add('shake');
  }
}

// ---------- input ----------
const KEY_CODES = [...[...'QWERTYUIOP'].map(c => 'Key' + c), 'BracketLeft', 'BracketRight',
  ...[...'ASDFGHJKL'].map(c => 'Key' + c), 'Semicolon', 'Quote',
  ...[...'ZXCVBNM'].map(c => 'Key' + c), 'Comma', 'Period', 'Backslash', 'Minus'];

// Falls back to the key's position, so any input layout can type any language.
function letterFor(e) {
  const { layout } = text(), c = e.key.toLowerCase();
  if (c.length !== 1 || c === ' ') return e.key;
  if (layout.includes(c)) return c;
  if (c === 'ё' && settings.lang === 'ru') return 'е';
  return layout[KEY_CODES.indexOf(e.code)] || '';
}

function press(key) {
  if (!round || round.over) return;
  if (key === 'Enter') return submit();
  if (round.busy && round.guesses.length >= round.max) return;
  const before = round.typed;
  if (key === 'Backspace') round.typed = before.slice(0, -1);
  else if (key.length === 1 && key !== ' ' && round.typed.length < round.n) round.typed += key;
  else return;
  if (round.typed !== before) play(key === 'Backspace' ? 'erase' : 'key', round.typed.length);
  renderTyped();
}

// Redraw only the typing row, so a flip in progress is not cut short.
function renderTyped() {
  const r = round;
  document.querySelectorAll('.current').forEach(row => {
    const ghost = r.boards[row.dataset.board].answer[r.ghost];
    [...row.querySelectorAll('.tile')].forEach((t, x) => {
      const isGhost = !r.typed[x] && x === r.ghost;
      t.textContent = show(r.typed[x] || (isGhost ? ghost : ''));
      t.className = r.typed[x] ? 'tile typed' : isGhost ? 'tile ghost' : 'tile';
    });
  });
}

addEventListener('keydown', e => {
  if (!round || document.querySelector('dialog[open]') || e.metaKey || e.ctrlKey || (e.altKey && e.key.toLowerCase() !== 'ґ')) return;
  if (e.key === 'Enter' && e.target.closest('button')) return; // let a focused button act
  press(letterFor(e));
});
addEventListener('resize', fitBoards);
$('back').onclick = showMenu;
$('giveUp').onclick = () => { $('giveUp').blur(); if (!round.over && !round.busy) endRound(false); };

buildMenu();
buildThemePanel();
buildSoundPanel();
syncMenu();
offerChallenge();
