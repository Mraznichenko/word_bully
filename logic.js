// Game rules only: no DOM, so this file also runs under Node.
const HIT = 2, NEAR = 1, MISS = 0;
const BASE_GUESSES = { 3: 8, 4: 7, 5: 6, 6: 6, 7: 6, 8: 6, 9: 6 };

function split(str, n) {
  const out = [];
  for (let i = 0; i < str.length; i += n) out.push(str.slice(i, i + n));
  return out;
}

// Exact matches claim their letter first, so repeated letters are never over-reported.
function score(guess, answer) {
  const marks = Array(guess.length).fill(MISS);
  const left = {};
  for (let i = 0; i < guess.length; i++) {
    if (guess[i] === answer[i]) marks[i] = HIT;
    else left[answer[i]] = (left[answer[i]] || 0) + 1;
  }
  for (let i = 0; i < guess.length; i++) {
    if (marks[i] === MISS && left[guess[i]] > 0) {
      marks[i] = NEAR;
      left[guess[i]]--;
    }
  }
  return marks;
}

// Returns the clue a guess ignores, { spot, letter } or { letter, count }, or null if it is allowed.
function hardViolation(guess, rows) {
  for (const { word, marks } of rows) {
    const need = {};
    for (let i = 0; i < word.length; i++) {
      if (marks[i] === HIT && guess[i] !== word[i])
        return { spot: i + 1, letter: word[i] };
      if (marks[i] !== MISS) need[word[i]] = (need[word[i]] || 0) + 1;
    }
    for (const c in need)
      if (guess.split(c).length - 1 < need[c])
        return { letter: c, count: need[c] };
  }
  return null;
}

// Evil mode: keep whichever group of words leaves the most options open.
// Ties go to the group that gives away the least.
function dodge(guess, candidates) {
  const groups = new Map();
  for (const w of candidates) {
    const key = score(guess, w).join('');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(w);
  }
  const given = key => [...key].reduce((a, m) => a + +m, 0);
  let best = null;
  for (const [key, words] of groups)
    if (!best || words.length > best.words.length ||
        (words.length === best.words.length && given(key) < given(best.key)))
      best = { key, words };
  return best.words;
}

// Liar mode: one mark, picked at random, becomes a false exact or misplaced one, so an absent mark
// can always be trusted. Never all exact, because that would look like a win.
function lie(marks) {
  const random = n => Math.floor(Math.random() * n);
  let shown, spot;
  do {
    shown = [...marks];
    spot = random(marks.length);
    shown[spot] = marks[spot] === MISS ? 1 + random(2) : HIT + NEAR - marks[spot];
  } while (shown.every(m => m === HIT));
  return { marks: shown, lie: spot };
}

if (typeof module !== 'undefined')
  module.exports = { HIT, NEAR, MISS, BASE_GUESSES, split, score, hardViolation, dodge, lie };
