// Blind Heist: the rules. Every number worth tuning is in SETTINGS.
import { Base, clock, rnd, pick, shuffle } from './kit/base.js';
export const SETTINGS = { introSeconds: 6, levelSeconds: 80, gems: 5, gemPays: 100, clearBonus: 150, guards: 2, guardStep: .75, guardSee: 2, moveSeconds: .13, stunSeconds: 2, darkSeconds: 6 };
export const W = 17, H = 9, HOME = [1, 7];
const D = { u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0] }, DIRS = Object.values(D);

export function makeMuseum(level) {
  for (;;) {
    const g = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => !x || !y || x === W - 1 || y === H - 1 || (x % 2 === 0 && y % 2 === 0) ? '#' : '.'));
    for (let y = 2; y < H - 1; y += 2) for (let x = 2; x < W - 1; x += 2) if (Math.random() < .72) { const [a, b] = pick(DIRS); g[y + b][x + a] = '#'; }
    const open = (x, y) => g[y]?.[x] && g[y][x] !== '#', from = (s) => { const d = new Map([[s + '', null]]), q = [s]; while (q.length) { const c = q.shift(); for (const [a, b] of DIRS) { const n = [c[0] + a, c[1] + b]; if (open(...n) && !d.has(n + '')) { d.set(n + '', c); q.push(n); } } } return d; };
    if (!open(...HOME)) continue; const reach = from(HOME), cells = [...reach.keys()].map(k => k.split(',').map(Number)); if (cells.length < 62) continue;
    const far = ([x, y]) => Math.abs(x - HOME[0]) + Math.abs(y - HOME[1]), gems = [], spots = shuffle(cells.filter(c => far(c) > 5));
    for (const c of spots) if (gems.length < SETTINGS.gems && gems.every(q => Math.abs(q[0] - c[0]) + Math.abs(q[1] - c[1]) > 3)) gems.push(c); if (gems.length < SETTINGS.gems) continue;
    const guards = []; for (let tries = 0; guards.length < SETTINGS.guards + level && tries < 300; tries++) { const a = pick(cells), b = pick(cells), pv = from(b); if (far(a) < 6 || far(b) < 6) continue; const path = []; for (let c = a; c; c = pv.get(c + '')) path.push(c); if (path.length < 6 || path.length > 13 || path.some(c => far(c) < 5)) continue; if (guards.some(q => q.path.some(c => c + '' === a + ''))) continue; guards.push({ path }); }
    if (guards.length < SETTINGS.guards + level) continue; g[HOME[1]][HOME[0]] = 'E'; return { rows: g.map(r => r.join('')), gems, guards };
  }
}
export class Game extends Base {
  constructor() { super([['Magpies', '#c43d2b'], ['Foxes', '#7a4fd0'], ['Cats', '#1d8050'], ['Raccoons', '#2467c0']]); this.opts.rounds = 4; }
  howto = 'Steal the gems and bring them back to the green door. Only the lookout can see the map and the guards. Everyone else steers the thief blind, so listen up. Get caught and you drop what you were carrying. The lookout changes each museum.';
  begin() { for (const T of this.teams.values()) Object.assign(T, { cash: 0, caught: 0, gemsOut: 0 }); this.round = 0; this.next(); }
  next() {
    if (++this.round > this.opts.rounds) return this.end(); this.map = makeMuseum(Math.min(3, this.round - 1)); this.stage = 'intro'; this.since = clock(); this.until = this.since + SETTINGS.introSeconds;
    for (const T of this.teams.values()) { T.lookout = this.rotate(T); Object.assign(T, { me: [...HOME], face: [1, 0], left: this.map.gems.map((c, i) => i), bag: [], stun: 0, dark: 0, usedDark: false, clear: false, moved: 0, flash: '' }); } this.event('horn');
  }
  // Where each guard is right now. All teams face the same guards at the same moments.
  guards(now) { const t = Math.max(0, now - this.live) / SETTINGS.guardStep; return this.map.guards.map(({ path }) => { const n = path.length - 1, k = Math.floor(t) % (2 * n), i = k < n ? k : 2 * n - k, j = k < n ? i + 1 : i - 1, a = path[i], b = path[j]; return { c: a, d: [b[0] - a[0], b[1] - a[1]], f: t % 1, next: b }; }); }
  sight(T, now) { const out = []; for (const g of this.guards(now)) { out.push(g.c); if (now < T.dark) continue; let [x, y] = g.c; for (let k = 0; k < SETTINGS.guardSee; k++) { x += g.d[0]; y += g.d[1]; if (this.map.rows[y][x] === '#') break; out.push([x, y]); } } return out; }
  movers(T) { const m = this.members(T.t, true), l = m.length ? m : this.members(T.t), k = l.filter(i => i !== T.lookout); return k.length ? k : l; }
  dirs(T, pid) { const m = this.movers(T), i = m.indexOf(pid); if (i < 0) return []; if (m.length === 1) return ['u', 'd', 'l', 'r']; const flip = this.round % 2; if (m.length === 2) return (i + flip) % 2 ? ['l', 'r'] : ['u', 'd']; if (m.length === 3) return [['u'], ['d'], ['l', 'r']][(i + this.round) % 3]; return [['u', 'd', 'l', 'r'][(i + this.round) % 4]]; }
  step(now) {
    if (this.stage === 'intro') { if (now >= this.until) { this.stage = 'go'; this.live = this.since = now; this.until = now + SETTINGS.levelSeconds; this.event('start'); } return; }
    if (this.stage === 'end') { if (now >= this.until) this.next(); return; }
    for (const T of this.teams.values()) {
      const m = this.members(T.t, true); if (m.length && !m.includes(T.lookout)) T.lookout = m[0]; if (T.clear || now < T.stun) continue;
      if (this.sight(T, now).some(c => c[0] === T.me[0] && c[1] === T.me[1])) { T.caught++; T.left.push(...T.bag); T.bag = []; T.me = [...HOME]; T.stun = now + SETTINGS.stunSeconds; T.flash = 'Caught!'; T.flashAt = now; this.event('alarm'); }
    }
    if (now >= this.until || [...this.teams.values()].every(T => T.clear)) { this.stage = 'end'; this.since = now; this.until = now + 4; this.event('rumble'); }
  }
  input(pid, p, id, v) {
    const T = this.teams.get(p.team), now = clock(); if (this.stage !== 'go' || T.clear) return;
    if (id === 'dark' && pid === T.lookout && !T.usedDark) { T.usedDark = true; T.dark = now + SETTINGS.darkSeconds; this.event('whoosh'); return; }
    if (id !== 'move' || !D[v] || !this.dirs(T, pid).includes(v) || now < T.stun || now - T.moved < SETTINGS.moveSeconds) return;
    const [a, b] = D[v], n = [T.me[0] + a, T.me[1] + b]; T.face = [a, b]; if (this.map.rows[n[1]][n[0]] === '#') return; T.prev = T.me; T.me = n; T.moved = now;
    const g = T.left.find(i => this.map.gems[i] + '' === n + ''); if (g !== undefined) { T.left = T.left.filter(i => i !== g); T.bag.push(g); T.flash = 'Got a gem!'; T.flashAt = now; this.event('coin'); }
    if (n + '' === HOME + '' && T.bag.length) { T.cash += T.bag.length * SETTINGS.gemPays; T.gemsOut += T.bag.length; T.flash = `Banked $${T.bag.length * SETTINGS.gemPays}`; T.flashAt = now; T.bag = []; if (!T.left.length) { T.clear = true; T.cash += SETTINGS.clearBonus; T.flash = 'Museum cleared! +$' + SETTINGS.clearBonus; } this.event('good'); }
  }
  phone(pid, p, T) {
    const now = clock(), look = pid === T.lookout, dirs = this.dirs(T, pid), L = this.name(T.lookout), word = { u: 'up', d: 'down', l: 'left', r: 'right' }, base = { score: '$' + T.cash, n: this.round };
    if (this.stage === 'intro') return { ...base, mid: 1, buzz: ['i' + this.round, look ? [80, 40, 80] : 60], items: [{ t: 'p', cls: 'note', text: `Museum ${this.round} of ${this.opts.rounds}` }, { t: 'big', text: look ? "You're the lookout" : `Listen to ${L}` }, { t: 'p', text: look ? (dirs.length ? 'You get the map and the controls.' : 'Only you can see the guards. Talk your team through it.') : `You steer ${dirs.map(d => word[d]).join(' and ')}. You can't see the guards.` }] };
    if (this.stage === 'end' || T.clear) return { ...base, mid: 1, items: [{ t: 'big', cls: T.clear ? 'good' : '', text: T.clear ? 'Museum cleared!' : "Time's up" }, { t: 'h', text: `Your team has $${T.cash}` }] };
    const items = []; if (look) items.push({ t: 'map', rows: this.map.rows, gems: T.left.map(i => this.map.gems[i]), guards: this.guards(now).map(g => [...g.c, ...g.d]), see: this.sight(T, now), me: T.me, color: this.color(p.team) }, { t: 'p', text: 'Blue: gems. Red: guards and what they can see. Green: the way out.' }, { t: 'btn', id: 'dark', text: T.usedDark ? 'Lights already cut' : `Cut the lights for ${SETTINGS.darkSeconds} seconds`, sub: 'Guards can\'t see ahead. Once per museum.', off: T.usedDark });
    if (dirs.length) items.push(...(look ? [] : [{ t: 'h', text: `${L} is your eyes` }, { t: 'p', cls: 'note', text: 'Hold a button to keep moving.' }]), { t: 'pad', dirs });
    return { ...base, until: this.until, since: this.since, buzz: T.flashAt ? ['x' + T.flashAt, T.flash === 'Caught!' ? [200, 60, 200] : 40] : undefined, items: [...items, { t: 'bar', v: T.bag.length * 20, text: now < T.stun ? 'Caught! Back to the door' : `Carrying ${T.bag.length} gem${T.bag.length === 1 ? '' : 's'}` }] };
  }
  results() { return { head: ['Take', 'Gems', 'Times caught'], rows: [...this.teams.values()].sort((a, b) => b.cash - a.cash || a.caught - b.caught).map(T => ({ t: T.t, cells: ['$' + T.cash, T.gemsOut, T.caught] })) }; }
}
