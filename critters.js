// Now and then a cat strolls by, birds cross the top, or the cat chases birds or a mouse. Always behind the game.
// Everything is posed and drawn afresh each frame: paws stay planted, joints bend, speed builds up and fades.
const scene = $('critters'), pen = scene.getContext('2d');
const TAU = 2 * Math.PI;
const between = (low, high) => low + Math.random() * (high - low);
const blend = (a, b, t) => a + (b - a) * t;
const wrap = t => t - Math.floor(t);
let actors = [], step = 0; // step: seconds since the last frame
const phone = matchMedia('(max-width: 600px)');
const view = {}; // in the animals' own pixels: width, ground (how far down it is), and size on screen

function measure() { // on a phone the ground is the top of the keyboard, or of the buttons in the menu
  const inMenu = !$('menu').hidden, edge = inMenu ? $('play') : $('game').querySelector('footer');
  view.size = phone.matches ? .75 : 1;
  view.width = scene.clientWidth / view.size;
  view.ground = (phone.matches ? edge.getBoundingClientRect().top : scene.clientHeight) / view.size;
  scene.classList.toggle('front', phone.matches && inMenu); // the menu fills a phone, so there they pass in front
}

// ---------- drawing ----------
function tube(points, radii) { // a soft limb: circles along a smooth curve through the points
  const at = i => points[Math.max(0, Math.min(points.length - 1, i))];
  pen.beginPath();
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], n = Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 1.2) + 1;
    for (let k = 0; k <= n; k++) {
      const t = k / n, on = j => b[j] + .5 * t * (c[j] - a[j] + t * (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j] + t * (3 * (b[j] - c[j]) + d[j] - a[j])));
      const x = on(0), y = on(1), r = blend(radii[i], radii[i + 1], t);
      pen.moveTo(x + r, y);
      pen.arc(x, y, r, 0, TAU);
    }
  }
  pen.fill();
}

function joint(a, b, first, second, side) { // where a knee or elbow goes, given both ends
  const dx = b[0] - a[0], dy = b[1] - a[1], far = Math.min(Math.hypot(dx, dy), first + second - .1) || 1;
  const turn = Math.atan2(dy, dx) + side * Math.acos(Math.max(-1, Math.min(1, (first ** 2 + far ** 2 - second ** 2) / (2 * first * far))));
  return [a[0] + first * Math.cos(turn), a[1] + first * Math.sin(turn)];
}

// ---------- cat ----------
// Drawn facing right with the ground at 0 and up negative. sit, crouch and air go from 0 to 1.
// paws says where the paws are during a jump; otherwise the stride decides.
const newCat = (x, dir) => ({ x, dir, facing: dir, speed: 0, stride: Math.random(), time: 0, sit: 0, crouch: 0, air: 0, y: 0, tilt: 0, look: 0, wag: 0, paws: null, draw: drawCat });

function drawCat(c, near, far, eye) {
  c.time += step;
  const run = Math.max(0, Math.min(1, (c.speed - 90) / 130)), moving = Math.min(1, c.speed / 25);
  const length = blend(58, 128, run), ground = blend(.62, .36, run);
  c.stride = wrap(c.stride + c.speed * step / length);
  const beat = TAU * c.stride, breath = Math.sin(c.time * 2.2) * .5;
  const gather = run * Math.sin(beat) * 5; // a running cat folds and stretches its back
  const bob = moving * Math.sin(beat * (run > .5 ? 1 : 2)) * blend(.5, 3.5, run);
  const wiggle = c.crouch * Math.sin(c.time * 17) * 1.3;
  const hip = [-23 + c.sit * 18 + gather + wiggle, blend(-36, -14, c.sit) + c.crouch * 13 + bob];
  const chest = [21 - c.sit * 6 - gather * .6, -37 - c.sit * 3 + c.crouch * 15 - bob * .7];

  const paw = (from, offset) => { // planted paws move back exactly as fast as the cat moves forward
    const p = wrap(c.stride + offset), reach = length * ground / 2;
    if (p < ground) return [from + blend(reach, -reach, p / ground) * moving, 0, 0]; // the third number: how far the paw is folded
    const t = (p - ground) / (1 - ground);
    return [from + blend(-reach, reach, t * t * (3 - 2 * t)) * moving, -Math.sin(Math.PI * t ** blend(.75, 1, run)) * blend(3.6, 13, run) * moving, Math.sin(Math.PI * t ** .6) * moving];
  };
  const hind = (offset, shift) => {
    let foot = paw(-22 + shift, offset);
    foot = [blend(foot[0], hip[0] + 17 + shift, c.sit), foot[1] * (1 - c.sit)];
    if (c.paws) foot = [c.paws.hind[0] + shift, c.paws.hind[1]];
    const lift = Math.min(1, Math.max(0, -foot[1] / 8)), dx = hip[0] - foot[0], dy = hip[1] - foot[1], away = 11 / Math.hypot(dx, dy);
    const kick = c.air * Math.max(0, Math.min(1, (dx - 5) / 20)); // stretched out behind, the foot lines up with the leg
    const heel = [foot[0] + blend(-blend(5, 9, lift) - c.sit * 7, dx * away, kick), foot[1] + blend(-blend(11, 7, lift) * (1 - c.sit * .75), dy * away, kick)];
    const knee = joint(hip, heel, 16, 16, -1);
    tube([hip, knee, heel, foot], [blend(9.5, 11.5, c.sit), 6.2, 3.1, 2.8]);
    tube([foot, [foot[0] + blend(4, -2, kick), foot[1] + blend(.3, 3, kick)]], [2.9, 2.6]);
  };
  const front = (offset, shift) => {
    let [x, y, fold] = paw(21 + shift, offset);
    const reach = Math.max(Math.min(1, run * 1.5), c.air); // the folded wrist and gliding shoulder belong to the walk; a running or leaping cat throws its legs out
    fold *= 1 - reach;
    if (c.paws) [x, y] = [c.paws.fore[0] + shift, c.paws.fore[1]];
    const shoulder = [chest[0] + (x - 21 - shift) * .22 * (1 - reach), chest[1] + 2 * (1 - reach)]; // the shoulder blade glides along with the leg
    const wrist = [x - .5 + fold * 3.5, y - blend(6, 4, reach) + fold * 1.5], toe = [x + 3.5 - fold * 4.5, y + .3 + fold * 1.2]; // a lifted paw hangs back from the wrist
    const elbow = joint(shoulder, [blend(wrist[0], x, reach), blend(wrist[1], y, reach)], blend(15, 19, reach), blend(16.500, 20, reach), 1);
    tube([shoulder, elbow, wrist, [x - fold * 1.5, y]], [7, 4.3, 2.8, 2.6]);
    tube([[x - fold * 1.5, y], toe], [2.7, 2.4]);
  };
  // Walking, a cat sets down left hind, left front, right hind, right front.
  const [lh, lf, rh, rf] = run > .5 ? [0, .5, .1, .6] : [0, .75, .5, .25];

  pen.save();
  pen.translate(c.x, view.ground - 4 - c.y);
  c.facing = ease(c.facing, c.dir, 12); // turns around rather than flipping
  pen.scale(c.facing, 1);
  pen.translate(0, -30); pen.rotate(c.tilt); pen.translate(0, 30);
  pen.fillStyle = far;
  hind(rh, 3);
  front(rf, 3);
  pen.fillStyle = near;

  const flow = Math.max(run, c.air);
  c.wag += step * blend(2.1, 8, run);
  const tail = [[hip[0] - 7, hip[1] - 3]]; // a wave runs down the tail
  for (let i = 1, turn = blend(blend(3.35, 3.05, flow), 2.85, c.sit); i < 9; i++) {
    turn += blend(blend(.17, .02, flow), -.2, c.sit) + Math.sin(c.wag - i * .65) * blend(.13, .1, run);
    const last = tail.at(-1);
    tail.push([last[0] + 5.6 * Math.cos(turn), Math.min(-2.5, last[1] + 5.6 * Math.sin(turn))]);
  }
  tube(tail, [4.6, 4.1, 3.9, 3.8, 3.7, 3.6, 3.5, 3.3, 2.9]);

  const middle = [(hip[0] + chest[0]) / 2 - c.sit * 5, (hip[1] + chest[1]) / 2 + 1.5 - gather * .7 - c.sit * 4]; // a sitting cat has a round back
  tube([hip, middle, chest], [blend(11, 14, c.sit), blend(10.8, 12.5, c.sit) + breath * .5, 10.6 + breath * .4]);
  hind(lh, 0);
  front(lf, 0);

  const nod = moving * Math.sin(beat * 2 + 1) * blend(.5, 1.6, run);
  const head = [chest[0] + blend(20, 11, c.sit) + run * 2, chest[1] - blend(11, 19, c.sit) + run * 3 + c.crouch * 5 + nod];
  tube([chest, [blend(chest[0], head[0], .55), blend(chest[1], head[1], .5)], head], [9.6, 8.4, 8.4]);
  pen.translate(...head);
  pen.rotate(c.look);
  pen.beginPath();
  pen.ellipse(1, 0, 11.5, 10.3, 0, 0, TAU);
  pen.ellipse(8.5, 3.6, 4.8, 4, .1, 0, TAU);
  pen.fill();
  const flick = Math.max(0, Math.sin(c.time * 1.3) - .96) * 6;
  for (const [x, lean] of [[-5, -.34 - flick - run * .4], [5, .16 - run * .4]]) {
    pen.save(); pen.translate(x, -6.500); pen.rotate(lean);
    pen.beginPath(); pen.moveTo(-5, 1.5); pen.quadraticCurveTo(-3.4, -5, -.6, -8.500); pen.quadraticCurveTo(.2, -9.200, 1, -8.300); pen.quadraticCurveTo(3.8, -4.500, 5, 1.5); pen.fill();
    pen.restore();
  }
  pen.fillStyle = eye;
  pen.beginPath();
  pen.ellipse(6.2, -1, 1.9, wrap(c.time / 3.7) > .96 ? .3 : 2.1, 0, 0, TAU);
  pen.fill();
  pen.restore();
}

// ---------- mouse ----------
function drawMouse(m, near, far, eye) {
  m.time += step;
  const hop = m.speed > 20 ? Math.abs(Math.sin(m.time * 19)) : 0, kick = Math.sin(m.time * 38) * Math.min(1, m.speed / 60) * 4;
  pen.save();
  pen.translate(m.x, view.ground - 4 - hop * 1.6);
  pen.scale(m.dir, 1);
  pen.fillStyle = far;
  tube([[-9, -4], [-16, -3 + Math.sin(m.time * 9)], [-23, -5 - Math.sin(m.time * 9) * 2], [-30, -4]], [1.4, 1.1, .8, .5]);
  pen.fillStyle = near;
  tube([[-6, -3], [-6 + kick, 0]], [1.8, 1.4]);
  tube([[5, -3], [5 - kick, 0]], [1.5, 1.2]);
  tube([[-6, -6], [1, -6.500], [8, -5], [13, -3.500]], [5.4, 5.4, 3.8, 1.2]);
  pen.beginPath(); pen.arc(5, -10.500, 3.1, 0, TAU); pen.fill();
  pen.fillStyle = eye;
  pen.beginPath(); pen.arc(9.500, -5.600, .8, 0, TAU); pen.fill();
  pen.restore();
}

// ---------- birds ----------
// A flock is one actor: the birds beat their wings together, then glide together.
function drawFlock(f, near, far) {
  f.time += step;
  const cycle = wrap(f.time / 2.9), power = Math.min(1, Math.max(0, Math.min(cycle, .68 - cycle) * 9)); // flap, then glide
  f.beat += step * TAU * blend(1.2, 2.5, power);
  const wing = blend(.32, Math.sin(f.beat), power), tip = blend(.12, Math.sin(f.beat - .9), power); // tips trail behind
  f.birds.forEach(([behind, lower, size], i) => {
    const drift = Math.sin(f.time * .7 + i * 2.1);
    pen.save();
    pen.translate(f.x - f.dir * (behind + drift * 5), f.y + lower + drift * 4 - wing * 2.6 * size + Math.sin(f.time * .9) * 9);
    pen.scale(f.dir * size, size);
    pen.rotate(-f.climb - Math.cos(f.time * .9) * .07);
    const feather = (color, x, scale) => {
      const bend = [x - 3, -2 - 13 * wing * scale], end = [x - 13 - 3 * Math.abs(wing), -2 - (13 * wing + 14 * tip) * scale];
      pen.fillStyle = color;
      pen.beginPath();
      pen.moveTo(x + 5, -2);
      pen.quadraticCurveTo(x + 4, blend(-2, bend[1], .8), bend[0] + 2, bend[1]);
      pen.quadraticCurveTo(x - 7, blend(bend[1], end[1], .7), ...end);
      pen.quadraticCurveTo(x - 9, blend(end[1], -1, .55), x - 7, 0);
      pen.fill();
    };
    feather(far, 3, .85);
    pen.fillStyle = near;
    tube([[-12, 0], [-4, .6], [5, 0], [11, -2.200]], [1.7, 4.5, 4.7, 3.5]);
    pen.beginPath();
    pen.moveTo(-9, -1.500); pen.lineTo(-23, -2.500); pen.lineTo(-19.500, .3); pen.lineTo(-22, 3); pen.lineTo(-9, 2.500);
    pen.moveTo(13, -4); pen.lineTo(18.500, -1.400); pen.lineTo(13, -.2);
    pen.fill();
    feather(near, 0, 1);
    pen.restore();
  });
}

function flock(dir, y, speed) {
  const f = { x: dir > 0 ? -40 : view.width + 40, y, dir, speed, climb: 0, time: Math.random(), beat: 0, draw: drawFlock,
    birds: [[0, 0, 1], [between(42, 54), between(16, 26), .84], [between(76, 92), between(-20, -10), .74]] };
  actors.push(f);
  return f;
}

// ---------- stories ----------
// Each story runs one frame at a time: every yield waits for the next frame.
const ease = (from, to, rate) => from + (to - from) * (1 - Math.exp(-rate * step));
const outside = (a, room) => a.dir > 0 ? a.x > view.width + room : a.x < -room;
const go = (a, speed, rate = 2.5) => { a.speed = ease(a.speed, speed, rate); a.x += a.dir * a.speed * step; };
const seat = () => Math.max(55, Math.min(view.width - 55, view.width * (Math.random() < .5 ? between(.07, .13) : between(.87, .93)))); // at the sides, where it can be seen

function enterCat() {
  const dir = Math.random() < .5 ? 1 : -1, c = newCat(dir > 0 ? -70 : view.width + 70, dir);
  actors.push(c);
  return c;
}

function* leave(c, pace) { while (!outside(c, 80)) { go(c, pace); yield; } }

function* walkTo(c, x, pace) { // slows down over the last steps
  for (let left; (left = (x - c.x) * c.dir) > 2;) { go(c, Math.min(pace, 14 + left * 1.6), 4); yield; }
  while (c.speed > 1) { go(c, 0, 9); yield; }
  c.speed = 0;
}

function* rest(c, seconds, watched) { // sits, looks around or after something, gets up
  let glance = 0;
  for (let t = 0; t < seconds; t += step) {
    c.sit = ease(c.sit, 1, 3.5);
    if (Math.random() < step * .8) glance = between(-.4, .2);
    c.look = ease(c.look, watched?.() ?? glance, 4);
    yield;
  }
  while (c.sit > .02) { c.sit = ease(c.sit, 0, 4.5); c.look = ease(c.look, 0, 4); yield; }
  c.sit = c.look = 0;
}

const smooth = t => t * t * (3 - 2 * t);
const planted = (c, x) => { // a spot on the ground, as seen from the tilted body
  const dx = (x - c.x) * c.dir, dy = c.y + 30, cos = Math.cos(c.tilt), sin = Math.sin(c.tilt);
  return [dx * cos + dy * sin, dy * cos - dx * sin - 30];
};
const midway = (a, b, t) => [blend(a[0], b[0], t), blend(a[1], b[1], t)];

function* pounce(c) {
  while (c.speed > 3) { go(c, 0, 7); c.crouch = ease(c.crouch, 1, 7); yield; }
  c.speed = 0;
  for (let t = 0; t < .55; t += step) { c.crouch = ease(c.crouch, 1, 9); c.look = ease(c.look, -.45, 6); yield; } // aim

  const pace = 190, rise = 440, fall = 1500, off = 14, low = 8; // it leaves the ground and touches down with its legs stretched, so a little high
  const flight = (rise + Math.sqrt(rise ** 2 + 2 * fall * (off - low))) / fall;
  const lean = up => -.42 * Math.atan2(up, pace); // the body follows the arc
  let from = c.x;
  for (let t = 0; t < 1; t += step / .14) { // push off: the front comes up while the hind paws stay on the ground
    c.x = from + c.dir * 13 * t * t;
    c.y = off * t * t;
    c.tilt = lean(rise) * smooth(t);
    c.crouch = 1 - smooth(t);
    c.air = t;
    c.paws = { hind: planted(c, from - 22 * c.dir), fore: [blend(21, 31, t), -20 * smooth(t)] };
    yield;
  }
  from = c.x;
  const first = c.paws, touch = from + c.dir * pace * flight, still = touch + c.dir * 18; // where it touches down and comes to rest
  const reach = planted({ x: touch, y: low, tilt: lean(rise - fall * flight), dir: c.dir }, still + 21 * c.dir);
  c.crouch = 0;
  c.air = 1;
  for (let t = 0; t < flight; t += step) { // stretch out, then reach for the ground and gather the hind legs
    const up = t / flight, half = smooth(up < .5 ? up * 2 : up * 2 - 1), along = (a, b, z) => up < .5 ? midway(a, b, half) : midway(b, z, half);
    c.x = from + c.dir * pace * t;
    c.y = off + rise * t - fall * t * t / 2;
    c.tilt = lean(rise - fall * t);
    c.look = ease(c.look, -c.tilt * .5, 8);
    c.paws = { hind: along(first.hind, [-57, -19], [-24, -12]), fore: along(first.fore, [54, -29], reach) };
    yield;
  }
  const gathered = c.paws.hind;
  for (let t = 0; t < 1; t += step / .5) { // front paws first, then the hind ones; the legs give and straighten
    c.x = touch + c.dir * 18 * (1 - (1 - t) ** 5);
    c.y = low * (1 - smooth(Math.min(1, t / .3)));
    c.tilt = lean(rise - fall * flight) * (1 - smooth(Math.min(1, t / .45)));
    c.crouch = .7 * Math.sin(Math.PI * t ** .7);
    c.air = 1 - smooth(t);
    c.look = ease(c.look, 0, 8);
    c.paws = { hind: midway(gathered, planted(c, still - 22 * c.dir), smooth(Math.min(1, t / .35))), fore: planted(c, still + 21 * c.dir) };
    yield;
  }
  Object.assign(c, { x: still, y: 0, tilt: 0, crouch: 0, air: 0, paws: null });
}

const STORIES = {
  *stroll() {
    const c = enterCat(), pace = between(48, 62);
    if (Math.random() < .6) { yield* walkTo(c, seat(), pace); yield* rest(c, between(3, 6)); }
    yield* leave(c, pace);
  },
  *birds() {
    const f = flock(Math.random() < .5 ? 1 : -1, view.ground * between(.1, .28), between(105, 135));
    while (!outside(f, 160)) { go(f, f.speed); yield; }
  },
  *birdChase() { // the birds skim low, the cat jumps, they climb away
    const c = enterCat(), f = flock(c.dir, view.ground - 125, 215), jumpAt = view.width * (c.dir > 0 ? .88 : .12) - c.dir * 175; // lands about 175 px further on
    const fly = () => {
      const lead = (f.x - c.x) * f.dir; // the last bird stays just out of reach
      go(f, f.climb ? 190 : c.crouch > .1 ? 45 : lead < 165 ? 270 : 165, 2);
      if (c.air || f.climb) { f.climb = ease(f.climb, .4, 1.5); f.y -= f.speed * f.climb * step; }
    };
    const along = function* (story) { for (const _ of story) { fly(); yield; } };
    while ((jumpAt - c.x) * c.dir > 0) { go(c, 205, 3); fly(); yield; }
    yield* along(pounce(c));
    yield* along(rest(c, between(3, 4.5), () => -.4));
    yield* leave(c, 50);
  },
  *mouseChase() { // the mouse is always a little quicker; the cat gives up and wanders back
    const c = enterCat(), m = { x: c.x + c.dir * 40, dir: c.dir, speed: 0, time: 0, draw: drawMouse }, giveUp = view.width * (c.dir > 0 ? .88 : .12);
    actors.push(m);
    const scurry = () => go(m, (m.x - c.x) * m.dir < 130 ? 285 : 175, 5);
    while ((giveUp - 60 * c.dir - c.x) * c.dir > 0) { go(c, 215 + Math.sin(c.time * 2) * 20, 3); scurry(); yield; }
    for (const _ of walkTo(c, giveUp, 90)) { scurry(); yield; }
    for (const _ of rest(c, between(2.5, 4), () => .12)) { scurry(); yield; }
    c.dir *= -1;
    yield* leave(c, 50);
  },
};

function draw() {
  measure();
  const { clientWidth: w, clientHeight: h } = scene, sharp = devicePixelRatio, style = getComputedStyle(scene);
  if (scene.width !== Math.round(w * sharp) || scene.height !== Math.round(h * sharp)) { scene.width = Math.round(w * sharp); scene.height = Math.round(h * sharp); }
  pen.setTransform(sharp, 0, 0, sharp, 0, 0);
  pen.clearRect(0, 0, w, h);
  pen.scale(view.size, view.size);
  for (const a of actors) a.draw(a, style.color, style.outlineColor, style.caretColor); // near side, far side, eyes
}

function tell(name) { // resolves when everyone has left
  measure();
  const story = STORIES[name]();
  let last = performance.now();
  return new Promise(done => requestAnimationFrame(function frame(now) {
    step = Math.min(.05, Math.max(0, now - last) / 1000);
    last = now;
    const over = story.next().done;
    if (over) actors = [];
    draw();
    if (over) done(); else requestAnimationFrame(frame);
  }));
}

function wander(wait, before) {
  setTimeout(async () => {
    const next = ['stroll', 'stroll', 'birds', 'birds', 'birdChase', 'mouseChase'].filter(s => s !== before), name = next[Math.floor(Math.random() * next.length)];
    if (!document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches) await tell(name);
    wander(between(20000, 50000), name);
  }, wait);
}
wander(6000);
