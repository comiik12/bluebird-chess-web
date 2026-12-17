/* Bluebird Chess: UI, bots, hints and puzzles. */
(() => {
  'use strict';
  const C = window.Chess;
  const { Position, Searcher, P, N, B, R, Q, K, WHITE, BLACK, NAMES, MATE,
    mFrom, mTo, mFlags, mPromo, sqName, F_CAPTURE, F_EP, F_CASTLE, F_PROMO } = C;

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const GLYPH = ['', '♟', '♞', '♝', '♜', '♛', '♚'].map((g) => g && g + '︎');
  const PV = [0, 100, 300, 310, 500, 900, 20000]; // piece values for explanations
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const lowerFirst = (s) => s.charAt(0).toLowerCase() + s.slice(1);
  const sideName = (c) => (c === WHITE ? 'White' : 'Black');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------------------------------------------------------------- settings
  const settings = Object.assign(
    { autoHint: true, feedback: true, sound: true, coords: true, hintTime: 800, boardTheme: 'baby', world: 'birds' },
    JSON.parse(localStorage.getItem('bb.settings') || '{}'));
  const saveSettings = () => localStorage.setItem('bb.settings', JSON.stringify(settings));
  const stats = JSON.parse(localStorage.getItem('bb.stats') || '{}');
  const puzzleProgress = JSON.parse(localStorage.getItem('bb.puzzles') || '{}');

  // Your profile: a picture (any emoji) and an optional name.
  const profile = Object.assign({ emoji: '🙂', name: '' }, JSON.parse(localStorage.getItem('bb.profile') || '{}'));
  const saveProfile = () => localStorage.setItem('bb.profile', JSON.stringify(profile));
  const myEmoji = () => profile.emoji || '🙂';
  const myName = () => (profile.name || '').trim() || 'You';
  // A picture you uploaded wins over the emoji. Only small images made by our own canvas are kept.
  const okImg = (u) => typeof u === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(u) && u.length < 400000;
  if (profile.img && !okImg(profile.img)) delete profile.img;
  const avatarOf = (p) => (p && okImg(p.img) ? `<img class="av-img" src="${p.img}" alt="">` : esc((p && p.emoji) || '🙂'));
  const myAvatar = () => avatarOf(profile);
  const meHtml = (extra) => `<div class="avatar">${myAvatar()}</div><span class="pname">${esc(myName())}</span>${extra || ''}`;

  // ---------------------------------------------------------------- bots
  // Bot strength levels. The look and personality of each bot comes from the chosen world (birds or sea);
  // ids stay the same in both worlds so win/loss records carry over.
  const BOTS = [
    { id: 'puffin', rating: 400, level: 'Brand new', depth: 1, noise: 220, blunder: 0.3 },
    { id: 'sky', rating: 800, level: 'Casual', depth: 2, noise: 100, blunder: 0.12 },
    { id: 'marina', rating: 1200, level: 'Club player', depth: 2, noise: 40, blunder: 0.05 },
    { id: 'harbor', rating: 1500, level: 'Solid', depth: 3, noise: 18, blunder: 0.02 },
    { id: 'glacier', rating: 1900, level: 'Strong', think: true, time: 900, maxDepth: 6 },
    { id: 'aurora', rating: 2300, level: 'Full strength', think: true, time: 2200, maxDepth: 30 },
  ];
  const WORLDS = {
    birds: {
      label: 'Birds', emoji: '🐦', tagline: 'fly slow · think calm',
      coach: { name: 'Coach Blue', emoji: '🐦', hi: 'a little bluebird' },
      bots: [
        { name: 'Pip', emoji: '🐣', blurb: 'Pip just hatched and is still learning how the pieces move. Leaves things hanging a lot, which makes for a nice first win.',
          hello: 'Peep! I just hatched. Which one’s the horsey? 🐣', win: 'Peep peep! I won?!', lose: 'Good game! I’ll keep practicing my pecking.' },
        { name: 'Dottie', emoji: '🦆', blurb: 'Dottie paddles along and spots simple captures, but still misses a lot of tactics.',
          hello: 'Let’s just float along. 🦆', win: 'Quack! Floated my way to a win.', lose: 'Nicely played. Water off a duck’s back!' },
        { name: 'Rio', emoji: '🦜', blurb: 'Rio repeats the good habits: develop, castle, grab free pieces. Squawks off course now and then.',
          hello: 'Ready! Ready! 🦜', win: 'Squawk! That one’s mine.', lose: 'Great game! Great game!' },
        { name: 'Penny', emoji: '🐧', blurb: 'Penny is calm and steady on the ice and rarely gives anything away. A good test.',
          hello: 'Steady on the ice. 🐧', win: 'Slid right in. Good effort though!', lose: 'You out-waddled me. Well played!' },
        { name: 'Sage', emoji: '🦉', blurb: 'Sage thinks long and wisely. You’ll need a plan, and the hints help.',
          hello: 'Let us think this through. 🦉', win: 'Whooo saw that coming? I did.', lose: 'Very wise play. I’m impressed!' },
        { name: 'Aria', emoji: '🦅', blurb: 'Aria sees the whole board from above, at the engine’s full strength. Lean on the hints and enjoy the flight.',
          hello: 'Let’s soar. 🦅', win: 'The view from up here is lovely.', lose: 'Wow, you beat Aria! Incredible.' },
      ],
    },
    sea: {
      label: 'Sea', emoji: '🐠', tagline: 'swim slow · think calm',
      coach: { name: 'Coach Finn', emoji: '🐠', hi: 'a friendly reef fish' },
      bots: [
        { name: 'Scampi', emoji: '🦐', blurb: 'Scampi is tiny and still learning which way the pieces swim. Leaves things hanging a lot, which makes for a nice first win.',
          hello: 'Hi! I’m small but I’m brave. 🦐', win: 'Wait, the little shrimp won?!', lose: 'Good game! Teach me that trick sometime.' },
        { name: 'Pinch', emoji: '🦀', blurb: 'Pinch scuttles sideways and snaps up simple captures, but misses a lot of tactics.',
          hello: 'Snip snap, let’s play! 🦀', win: 'Pinched that one!', lose: 'Nicely played. I’ll scuttle off and practice.' },
        { name: 'Shelly', emoji: '🐢', blurb: 'Shelly takes her time: develop, castle, take free pieces. Slips up now and then.',
          hello: 'Slow and steady, ready when you are. 🐢', win: 'Slow and steady wins again.', lose: 'Great game, you outswam me.' },
        { name: 'Inky', emoji: '🐙', blurb: 'Inky has an arm on every square and rarely gives anything away. A good test.',
          hello: 'I’ve got this covered. All of it. 🐙', win: 'Eight arms beat two hands!', lose: 'You slipped right through my tentacles. Well played!' },
        { name: 'Marina', emoji: '🐬', blurb: 'Marina is a clever dolphin who calculates carefully. You’ll need a plan, and the hints help.',
          hello: 'Let’s make some waves. 🐬', win: 'Splash! That one’s mine.', lose: 'Impressive. You out-thought a dolphin!' },
        { name: 'Atlas', emoji: '🐋', blurb: 'Atlas thinks deep, at the engine’s full strength. Lean on the hints and enjoy the dive.',
          hello: 'Welcome to the deep. 🐋', win: 'The deep always wins.', lose: 'Wow, you beat Atlas! Incredible.' },
      ],
    },
  };
  if (!WORLDS[settings.world]) settings.world = 'birds';
  const world = () => WORLDS[settings.world];
  // gives the bots, coach and page the chosen world's look (the DOM parts run once the page is ready)
  function skinBots() { BOTS.forEach((b, i) => Object.assign(b, world().bots[i])); }
  skinBots();

  // drifting background: clouds + birds, or bubbles + fish + a wave
  function buildWorldDeco() {
    let deco = document.querySelector('.world-deco');
    if (!deco) { deco = document.createElement('div'); deco.className = 'world-deco'; deco.setAttribute('aria-hidden', 'true'); document.body.prepend(deco); }
    const rnd = (a, b) => a + Math.random() * (b - a);
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // with fewer animations wanted, things are scattered across the page and stay put
    const at = (top) => (still ? `left:${rnd(2, 95).toFixed(0)}%;top:${top.toFixed(0)}%;` : '');
    let html = '';
    if (settings.world === 'sea') {
      for (let i = 0; i < 16; i++) {
        const s = rnd(6, 18);
        html += `<i class="bubble${still ? ' still' : ''}" style="${at(rnd(8, 92))}left:${still ? rnd(2, 97).toFixed(1) : rnd(0, 100).toFixed(1)}%;width:${s.toFixed(0)}px;height:${s.toFixed(0)}px;animation-duration:${rnd(14, 30).toFixed(1)}s;animation-delay:-${rnd(0, 30).toFixed(1)}s"></i>`;
      }
      const fish = '<svg viewBox="0 0 40 20"><path d="M2 10c6-8 18-9 26-2l8-6v16l-8-6C20 19 8 18 2 10z" fill="currentColor"/><circle cx="9" cy="8.5" r="1.6" fill="#fff"/></svg>';
      for (let i = 0; i < 3; i++) html += `<i class="fish${still ? ' still' : ''}" style="${at(0)}top:${rnd(18, 80).toFixed(0)}%;animation-duration:${rnd(55, 85).toFixed(0)}s;animation-delay:-${rnd(0, 80).toFixed(0)}s;--s:${rnd(0.7, 1.3).toFixed(2)}">${fish}</i>`;
      html += '<svg class="wave" viewBox="0 0 1440 120" preserveAspectRatio="none"><path d="M0 60c120 30 240 30 360 0s240-30 360 0 240 30 360 0 240-30 360 0v60H0z" fill="currentColor"/></svg>';
    } else {
      for (let i = 0; i < 5; i++) html += `<i class="cloud${still ? ' still' : ''}" style="${at(0)}top:${rnd(4, 75).toFixed(0)}%;animation-duration:${rnd(90, 150).toFixed(0)}s;animation-delay:-${rnd(0, 150).toFixed(0)}s;--s:${rnd(0.6, 1.4).toFixed(2)}"></i>`;
      const bird = '<svg viewBox="0 0 40 16"><path d="M0 9c6-6 12-6 20 2 8-8 14-8 20-2-7-2-13 0-20 7C13 7 7 7 0 9z" fill="currentColor"/></svg>';
      for (let i = 0; i < 4; i++) html += `<i class="bird${still ? ' still' : ''}" style="${at(0)}top:${rnd(8, 55).toFixed(0)}%;animation-duration:${rnd(40, 70).toFixed(0)}s;animation-delay:-${rnd(0, 70).toFixed(0)}s;--s:${rnd(0.6, 1.2).toFixed(2)}">${bird}</i>`;
    }
    deco.innerHTML = html;
  }

  // ---------------------------------------------------------------- engine worker
  let worker, reqId = 0;
  const pending = new Map();
  function startWorker() {
    worker = new Worker('engine.js');
    worker.onmessage = (e) => {
      const cb = pending.get(e.data.id);
      pending.delete(e.data.id);
      if (cb) cb(e.data.res && e.data.res.error ? null : e.data.res);
    };
    worker.onerror = (e) => console.error('engine worker error', e.message);
  }
  function resetWorker() {
    worker.terminate();
    for (const cb of pending.values()) cb(null);
    pending.clear();
    startWorker();
  }
  function ask(type, fen, moves, opts) {
    return new Promise((resolve) => {
      const id = ++reqId;
      pending.set(id, resolve);
      worker.postMessage({ id, type, fen, moves, opts: opts || {} });
    });
  }
  const localSearcher = new Searcher(); // small mate checks in puzzles

  // ---------------------------------------------------------------- state
  const state = {
    view: 'play',
    pos: new Position(),
    startFen: Position.START,
    moves: [],
    player: WHITE,
    manualFlip: false,
    bot: BOTS[Number(localStorage.getItem('bb.botIndex') || 1)] || BOTS[1],
    colorChoice: 'w',
    inGame: false,
    over: null,
    thinking: false,
    selected: -1,
    lastMove: null,
    analysis: null,
    analysisPromise: null,
    hint: null,
    hintVisible: true,
    feedback: null,
    evalWhite: 0,
    analysisPly: -1,
    tc: (localStorage.getItem('bb.tc') || '0,0').split(',').map(Number), // [base seconds, increment]
    clock: null,          // {inc, rem: {0: ms, 8: ms}, running: -1|0|8, since}
    premove: null,        // {from, to}
    drawings: { arrows: [], circles: [] },
    // puzzles
    pIndex: 0,
    pStep: 0,
    pHintLevel: 0,
    pSolved: false,
    pMistake: false,
    pBusy: false,
  };
  let gen = 0; // bumps whenever the game resets, so stale async results get dropped

  const movesUci = () => state.moves.map((m) => m.uci);
  const flipped = () => (state.player === BLACK) !== state.manualFlip;
  const lastMoveSquares = () => {
    const last = state.moves[state.moves.length - 1];
    return last ? [C.sqFromName(last.uci.slice(0, 2)), C.sqFromName(last.uci.slice(2, 4))] : null;
  };

  // ---------------------------------------------------------------- clocks
  const now = () => performance.now();
  function clockLeft(color) {
    const c = state.clock;
    if (!c) return Infinity;
    return c.rem[color] - (c.running === color ? now() - c.since : 0);
  }
  // like lichess, nobody's clock runs until White has made the first move
  function clockStart(color) { if (state.clock && (state.moves.length || color !== WHITE)) { state.clock.running = color; state.clock.since = now(); } }
  function clockPause() {
    const c = state.clock;
    if (!c || c.running < 0) return;
    c.rem[c.running] = Math.max(0, clockLeft(c.running));
    c.running = -1;
  }
  function clockPress() { // end of a move: stop and add increment
    const c = state.clock;
    if (!c || c.running < 0) return;
    const col = c.running;
    clockPause();
    c.rem[col] += c.inc * 1000;
  }
  function fmtClock(ms) {
    if (ms <= 0) return '0:00';
    if (ms < 10000) return (Math.floor(ms / 100) / 10).toFixed(1);
    const s = Math.ceil(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
  const tcLabel = (tc) => (tc[0] ? `${tc[0] >= 60 ? tc[0] / 60 : tc[0] + 's'}${tc[1] ? ' | ' + tc[1] : ' min'}` : '');
  function renderClocks() {
    if (!state.clock) return;
    const lowAt = state.clock.base >= 120000 ? 20000 : 10000;
    for (const [id, color] of [['#clock-top', state.player ^ 8], ['#clock-bottom', state.player]]) {
      const el = $(id);
      if (!el) continue;
      const left = clockLeft(color);
      el.textContent = fmtClock(left);
      el.classList.toggle('active', state.clock.running === color);
      el.classList.toggle('low', left < lowAt);
    }
  }
  function canMate(color) {
    let minors = 0, major = false;
    eachPiece(state.pos, (s, p) => {
      if ((p & 8) !== color) return;
      const t = p & 7;
      if (t === P || t === R || t === Q) major = true;
      else if (t === N || t === B) minors++;
    });
    return major || minors >= 2;
  }
  function tickClocks() {
    const c = state.clock;
    if (!c || state.view !== 'play' || !state.inGame || state.over) return;
    renderClocks();
    if (c.running === state.player && !c.warned && c.base >= 60000) {
      const left = clockLeft(state.player);
      if (left > 0 && left < (c.base >= 120000 ? 20000 : 10000)) { c.warned = true; sfx.low(); }
    }
    if (c.running >= 0 && clockLeft(c.running) <= 0) flagFall(c.running);
  }
  function flagFall(color) {
    gen++; resetWorker();
    clockPause();
    state.clock.rem[color] = 0;
    renderClocks();
    const winner = color ^ 8;
    const over = canMate(winner)
      ? { result: winner === WHITE ? '1-0' : '0-1', reason: 'timeout', how: 'on time' }
      : { result: '1/2-1/2', reason: 'timeout vs. insufficient material', how: 'by timeout vs. insufficient material' };
    finishGame(over);
  }
  setInterval(tickClocks, 100);

  // ---------------------------------------------------------------- sound
  let audio;
  function tone(freq, dur, type, vol, when) {
    if (!settings.sound) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const t = audio.currentTime + (when || 0);
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol || 0.15, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(audio.destination);
      o.start(t); o.stop(t + dur + 0.02);
    } catch (e) { /* audio not available */ }
  }
  const sfx = {
    move: () => { tone(420, 0.09, 'triangle', 0.12); },
    capture: () => { tone(300, 0.12, 'triangle', 0.16); tone(220, 0.1, 'sine', 0.08, 0.03); },
    check: () => { tone(660, 0.12, 'sine', 0.1); tone(880, 0.16, 'sine', 0.08, 0.08); },
    good: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, 'sine', 0.09, i * 0.09)); },
    bad: () => { tone(260, 0.18, 'sine', 0.1); tone(210, 0.22, 'sine', 0.08, 0.1); },
    end: () => { [392, 494, 587].forEach((f, i) => tone(f, 0.35, 'sine', 0.08, i * 0.12)); },
    low: () => { tone(880, 0.09, 'sine', 0.09); tone(880, 0.09, 'sine', 0.09, 0.18); },
    badge: () => { [659, 784, 988, 1319].forEach((f, i) => tone(f, 0.3, 'triangle', 0.07, i * 0.08)); },
  };

  // ---------------------------------------------------------------- toast
  let toastTimer;
  function toast(msg, ms) {
    const t = $('#toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), ms || 2200);
  }

  // ======================================================================
  // Explanations
  // ======================================================================
  function attacksFrom(pos, s) {
    const b = pos.board, p = b[s], t = p & 7, out = [];
    if (!p) return out;
    if (t === P) {
      for (const d of (p & 8) ? [-15, -17] : [15, 17]) { const x = s + d; if (!(x & 0x88)) out.push(x); }
    } else if (t === N || t === K) {
      for (const d of t === N ? C.N_OFF : C.K_OFF) { const x = s + d; if (!(x & 0x88)) out.push(x); }
    } else {
      const dirs = t === B ? C.B_OFF : t === R ? C.R_OFF : C.K_OFF;
      for (const d of dirs) { let x = s + d; while (!(x & 0x88)) { out.push(x); if (b[x]) break; x += d; } }
    }
    return out;
  }
  function eachPiece(pos, fn) {
    for (let s = 0; s < 128; s++) { if (s & 0x88) { s += 7; continue; } if (pos.board[s]) fn(s, pos.board[s]); }
  }
  // Pieces of `side` that can be won: attacked and undefended, or attacked by something cheaper.
  function hanging(pos, side) {
    const out = [], them = side ^ 8;
    eachPiece(pos, (s, p) => {
      if ((p & 8) !== side || (p & 7) === K) return;
      const def = pos.attackers(s, side);
      const att = pos.attackers(s, them).filter((a) => (pos.board[a] & 7) !== K || def.length === 0);
      if (!att.length) return;
      const minAtt = Math.min(...att.map((a) => PV[pos.board[a] & 7]));
      if (!def.length || minAtt < PV[p & 7]) out.push({ sq: s, type: p & 7 });
    });
    return out;
  }
  // Does the side to move have a mate in one? Returns SAN or null.
  function mateInOne(pos) {
    const legal = pos.legalMoves();
    for (const m of legal) {
      pos.make(m);
      const mate = pos.inCheck() && pos.legalMoves().length === 0;
      pos.unmake();
      if (mate) return pos.san(m, legal);
    }
    return null;
  }
  // What would the opponent threaten if we passed?
  function opponentMateThreat(pos) {
    if (pos.inCheck()) return null;
    pos.makeNull();
    const t = mateInOne(pos);
    pos.unmakeNull();
    return t;
  }
  const pieceList = (arr) => {
    const names = arr.map((t) => (t.type === K ? 'king' : `${NAMES[t.type]} on ${sqName(t.sq)}`));
    return names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0];
  };
  const homeRank = (s, side) => (s >> 4) === (side === WHITE ? 0 : 7);
  function isPassed(pos, s, side) {
    const f = s & 7, r = s >> 4, dir = side === WHITE ? 1 : -1, enemyPawn = P | (side ^ 8);
    for (let rr = r + dir; rr >= 0 && rr <= 7; rr += dir) {
      for (let ff = Math.max(0, f - 1); ff <= Math.min(7, f + 1); ff++) if (pos.board[rr * 16 + ff] === enemyPawn) return false;
    }
    return true;
  }
  function fileInfo(pos, f, side) {
    let own = 0, theirs = 0;
    for (let r = 0; r < 8; r++) {
      const p = pos.board[r * 16 + f];
      if ((p & 7) === P) { if ((p & 8) === side) own++; else theirs++; }
    }
    return { own, theirs };
  }
  function scoreText(score) {
    if (score > MATE - 1000) return `M${Math.ceil((MATE - score) / 2)}`;
    if (score < -MATE + 1000) return `-M${Math.ceil((MATE + score) / 2)}`;
    const v = score / 100;
    return (v > 0 ? '+' : '') + v.toFixed(1);
  }
  function evalWords(score) {
    if (score > MATE - 1000) return 'you have a forced mate';
    if (score < -MATE + 1000) return 'you are getting mated';
    const a = Math.abs(score);
    const who = score > 0 ? 'you' : 'your opponent';
    if (a < 40) return 'the position is about equal';
    if (a < 120) return `${who} ${score > 0 ? 'are' : 'is'} slightly better`;
    if (a < 300) return `${who} ${score > 0 ? 'are' : 'is'} clearly better`;
    return `${who} ${score > 0 ? 'are' : 'is'} winning`;
  }
  function pvToSan(fen, prior, line, maxPlies) {
    const p = new Position(fen);
    for (const u of prior) { const m = p.moveFromUci(u); if (m) p.make(m); }
    const out = [];
    for (const u of line.slice(0, maxPlies)) {
      const m = p.moveFromUci(u);
      if (!m) break;
      const num = p.turn === WHITE ? `${p.fullmove}. ` : (out.length === 0 ? `${p.fullmove}… ` : '');
      out.push(num + p.san(m));
      p.make(m);
    }
    return out.join(' ');
  }

  // Explain a move from the mover's point of view. `pos` is the position before the move.
  function describeMove(pos, uci, info) {
    info = info || {};
    const p = pos.clone();
    const m = p.moveFromUci(uci);
    if (!m) return null;
    const legal = p.legalMoves();
    const san = p.san(m, legal);
    const us = p.turn, them = us ^ 8;
    const from = mFrom(m), to = mTo(m), fl = mFlags(m);
    const piece = p.board[from] & 7;
    const capType = fl & F_EP ? P : (p.board[to] & 7);
    const pn = NAMES[piece];
    const wasCheck = p.inCheck();
    const checkers = wasCheck ? p.attackers(p.kings[us ? 1 : 0], them) : [];
    const hangBefore = hanging(p, us);
    const threatBefore = opponentMateThreat(p);
    const attackedBefore = new Set();
    eachPiece(p, (s, pc) => { if ((pc & 8) === us) for (const x of attacksFrom(p, s)) if (p.board[x] && (p.board[x] & 8) === them) attackedBefore.add(x); });
    const pstBefore = C.evaluate(p);

    p.make(m);
    const reasons = [];
    const replies = p.legalMoves();
    const givesCheck = p.inCheck();
    if (!replies.length && givesCheck) {
      return { san, reasons: ['Checkmate! The king is in check with no escape square, no block and no way to capture the attacker.'], mate: true };
    }
    if (!replies.length) reasons.push('Careful: this is stalemate, so the game ends in a draw.');

    if (info.score !== undefined && info.score > MATE - 1000) {
      const n = Math.ceil((MATE - info.score) / 2);
      reasons.push(n <= 1 ? 'Sets up checkmate next move.' : `Starts a forced checkmate in ${n}.`);
    }
    if (wasCheck) {
      if (capType && checkers.includes(to)) reasons.push(`Gets out of check by capturing the attacking ${NAMES[capType]}.`);
      else if (piece === K) reasons.push('Steps your king out of check to a safer square.');
      else reasons.push(`Blocks the check with your ${pn}.`);
    }
    if (fl & F_CASTLE) reasons.push('Castles, tucking your king behind its pawns and bringing a rook toward the center.');
    if (fl & F_PROMO) reasons.push(`Promotes your pawn to a ${NAMES[mPromo(m)]}!`);

    if (capType && !(wasCheck && checkers.includes(to))) {
      const recapturable = p.attackers(to, them).length > 0;
      const prev = info.prevUci;
      const isRecapture = prev && prev.slice(2, 4) === sqName(to) && info.prevWasCapture;
      const cn = NAMES[capType];
      if (isRecapture) reasons.push(`Recaptures on ${sqName(to)} and wins back the material.`);
      else if (!recapturable) reasons.push(`Wins a free ${cn} on ${sqName(to)}. Nothing can take back.`);
      else if (PV[capType] > PV[piece] + 50) reasons.push(`Wins material: your ${pn} for their ${cn}.`);
      else if (Math.abs(PV[capType] - PV[piece]) <= 50) reasons.push(`Trades your ${pn} for their ${cn}${info.ahead ? '. Trading down is good when you’re ahead' : ''}.`);
      else reasons.push(`Takes the ${cn} on ${sqName(to)}. It can be taken back, but the follow-up works out for you.`);
    }

    // direct threats from the moved piece
    const myTargets = attacksFrom(p, to).filter((x) => p.board[x] && (p.board[x] & 8) === them)
      .map((x) => ({ sq: x, type: p.board[x] & 7 }));
    const juicy = myTargets.filter((t) => t.type === K || PV[t.type] > PV[piece] || p.attackers(t.sq, them).length === 0);
    const movedSafe = p.attackers(to, them).length === 0 || hanging(p, us).every((h) => h.sq !== to);
    if (juicy.length >= 2 && movedSafe) {
      reasons.push(`Forks the ${pieceList(juicy)}! It's a double attack, so they can't save both.`);
    } else if (juicy.length === 1 && juicy[0].type !== K && movedSafe) {
      const t = juicy[0];
      const undefended = p.attackers(t.sq, them).length === 0;
      reasons.push(`Attacks their ${NAMES[t.type]} on ${sqName(t.sq)}${undefended ? ', which has no defender' : ''}.`);
    }
    if (givesCheck && !reasons.some((r) => r.startsWith('Forks'))) {
      const direct = attacksFrom(p, to).includes(p.kings[them ? 1 : 0]);
      reasons.push(direct ? 'Gives check, so your opponent has to deal with that first.' : 'Discovered check! Moving this piece opens a line to the king.');
    }

    // discovered attacks (by other pieces)
    if (!givesCheck) {
      const disc = [];
      eachPiece(p, (s, pc) => {
        if ((pc & 8) !== us || s === to) return;
        for (const x of attacksFrom(p, s)) {
          const v = p.board[x];
          if (v && (v & 8) === them && !attackedBefore.has(x) && (v & 7) !== K && (PV[v & 7] > PV[pc & 7] || p.attackers(x, them).length === 0)) disc.push({ sq: x, type: v & 7 });
        }
      });
      if (disc.length && disc[0].sq !== to) reasons.push(`Opens a line for another piece to attack their ${NAMES[disc[0].type]} on ${sqName(disc[0].sq)}.`);
    }

    // pins & skewers by a slider
    if (piece === B || piece === R || piece === Q) {
      const dirs = piece === B ? C.B_OFF : piece === R ? C.R_OFF : C.K_OFF;
      for (const d of dirs) {
        let x = to + d, first = -1;
        while (!(x & 0x88)) {
          const v = p.board[x];
          if (v) {
            if ((v & 8) !== them) break;
            if (first < 0) { first = x; } else {
              const a = p.board[first] & 7, bT = v & 7;
              if (bT === K && a !== K) reasons.push(`Pins their ${NAMES[a]} to the king, so it can't move.`);
              else if (PV[bT] > PV[a] && a !== P) reasons.push(`Pins their ${NAMES[a]} to the ${NAMES[bT]} behind it.`);
              else if (a === K || (PV[a] > PV[bT] + 100 && p.attackers(x, them).length === 0)) reasons.push(`Skewers the ${NAMES[a]}: once it moves, the ${NAMES[bT]} behind it falls.`);
              break;
            }
          }
          x += d;
        }
      }
    }

    // escaping / defending
    if (!capType && piece !== K && hangBefore.some((h) => h.sq === from) && !hanging(p, us).some((h) => h.sq === to)) {
      reasons.push(`Moves your ${pn} out of danger. It was under attack on ${sqName(from)}.`);
    }
    const hangAfter = hanging(p, us);
    const saved = hangBefore.filter((h) => h.sq !== from && !hangAfter.some((a) => a.sq === h.sq) && (p.board[h.sq] & 7) === h.type);
    if (saved.length) reasons.push(`Protects your ${NAMES[saved[0].type]} on ${sqName(saved[0].sq)}.`);
    if (threatBefore && !mateInOne(p)) reasons.push(`Stops your opponent's mate threat (${threatBefore}).`);
    // blocking: the moved piece cuts an enemy bishop/rook/queen line to one of our pieces
    if (reasons.length < 3) {
      const blocked = [];
      eachPiece(pos, (s, pc) => {
        if ((pc & 8) !== them || ![B, R, Q].includes(pc & 7) || p.board[s] !== pc) return;
        const now = attacksFrom(p, s);
        for (const x of attacksFrom(pos, s)) {
          const v = p.board[x];
          if (x !== to && x !== from && !now.includes(x) && v && (v & 8) === us) blocked.push({ by: pc & 7, from: s, sq: x, type: v & 7 });
        }
      });
      blocked.sort((a, b2) => PV[b2.type] - PV[a.type]);
      const bl = blocked[0];
      if (bl) reasons.push(`Blocks their ${NAMES[bl.by]} on ${sqName(bl.from)} from hitting your ${bl.type === K ? 'king' : `${NAMES[bl.type]} on ${sqName(bl.sq)}`}.`);
    }

    // positional ideas when nothing tactical was said
    if (reasons.length < 2) {
      const fm = pos.fullmove;
      if (fm <= 12 && (piece === N || piece === B) && homeRank(from, us)) reasons.push(`Develops your ${pn} toward the center. Getting pieces out early is the main goal of the opening.`);
      else if (piece === P && ['d4', 'e4', 'd5', 'e5'].includes(sqName(to)) && fm <= 15) reasons.push('Claims space in the center, which gives your pieces more room.');
      else if (piece === P && ['c4', 'c5', 'f4', 'f5'].includes(sqName(to)) && fm <= 12) reasons.push('Fights for the center from the side.');
      else if (piece === R) {
        const fi = fileInfo(p, to & 7, us);
        const seventh = (to >> 4) === (us === WHITE ? 6 : 1);
        if (seventh) reasons.push('Puts your rook on the 7th rank, where it attacks pawns and hems in the king.');
        else if (!fi.own && !fi.theirs && (from & 7) !== (to & 7)) reasons.push('Puts your rook on an open file, its best highway.');
        else if (!fi.own && (from & 7) !== (to & 7)) reasons.push('Puts your rook on a half-open file to pressure their pawns.');
      } else if (piece === P && isPassed(p, to, us) && fm > 15) {
        reasons.push('Pushes your passed pawn closer to becoming a queen.');
      } else if (piece === K && fm > 30) reasons.push('Activates your king. In the endgame the king is a strong piece.');
      else if (piece === P && fm <= 12 && ['h3', 'a3', 'h6', 'a6'].includes(sqName(to))) reasons.push('A small useful pawn move that keeps enemy pieces off a key square.');
      if (reasons.length < 1) {
        const pstAfter = -C.evaluate(p);
        if (pstAfter - pstBefore > 12) reasons.push(`Moves your ${pn} to a more active square.`);
        else reasons.push('A quiet move that keeps everything safe and coordinated.');
      }
    }
    return { san, reasons: reasons.slice(0, 3) };
  }

  // Win-probability model used for move ratings
  const toCp = (s) => (s > MATE - 1000 ? 10000 - (MATE - s) : s < -MATE + 1000 ? -10000 + (MATE + s) : s);
  const winPct = (cp) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
  // ---------------------------------------------------------------- move classes (shared by in-game ratings and Game Review)
  const ICON_SVG = {
    excellent: '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M1.5 7h2.8v7H1.5zM5.4 7.2 8.3 2.3c.9-.2 1.9.6 1.6 1.8L9.4 6.4h3.7c1 0 1.7.9 1.4 1.9l-1.3 4.6c-.2.7-.8 1.1-1.5 1.1H5.4z"/></svg>',
    book: '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M1 3.2C3 2.4 5.6 2.5 7.4 3.8v10C5.6 12.6 3 12.5 1 13.3zM15 3.2c-2-.8-4.6-.7-6.4.6v10c1.8-1.2 4.4-1.3 6.4-.5z"/></svg>',
  };
  const QUAL = {
    brilliant: { label: 'Brilliant', sym: '!!', emoji: '💎', says: 'is brilliant' },
    great: { label: 'Great', sym: '!', emoji: '❗', says: 'is a great move' },
    best: { label: 'Best', sym: '★', emoji: '🌟', says: 'is best' },
    excellent: { label: 'Excellent', sym: '', emoji: '✅', says: 'is excellent' },
    good: { label: 'Good', sym: '✓', emoji: '👍', says: 'is good' },
    book: { label: 'Book', sym: '', emoji: '📖', says: 'is a book move' },
    inaccuracy: { label: 'Inaccuracy', sym: '?!', emoji: '🤔', says: 'is an inaccuracy' },
    mistake: { label: 'Mistake', sym: '?', emoji: '⚠️', says: 'is a mistake' },
    miss: { label: 'Miss', sym: '✗', emoji: '😮', says: 'is a miss' },
    blunder: { label: 'Blunder', sym: '??', emoji: '❌', says: 'is a blunder' },
    forced: { label: 'Forced', sym: '→', emoji: '➡️', says: 'is forced' },
  };
  const Q_ORDER = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder'];
  const qIcon = (q, big) => `<span class="qi q-${q}${big ? ' big' : ''}" title="${QUAL[q].label}">${ICON_SVG[q] || QUAL[q].sym}</span>`;
  const GOOD_Q = new Set(['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'forced']);

  // Rates one move from win-percentage numbers (0-100, from the mover's side).
  // c: {loss, same, wb, wa, forced, book, trainerBook, sac, gap, prevW, bestMateIn, playedMate}
  function classifyMove(c) {
    if (c.forced) return 'forced';
    if (c.book && c.loss < (c.trainerBook ? 25 : 12)) return 'book';
    const nearBest = c.same || c.loss < 1.5;
    // a sound sacrifice (a piece for pawns, or more), not when already totally winning unless it forces mate
    if (nearBest && c.sac >= 100 && c.wa >= 45 && (c.wb <= 92 || c.playedMate)) return 'brilliant';
    // the only good move: everything else is much worse
    if (c.same && c.gap != null && c.gap >= 15 && c.wa >= 30) return 'great';
    if (c.bestMateIn && c.bestMateIn <= 3 && !c.playedMate && c.wa >= 50) return 'miss';
    // the opponent just slipped and this move lets the chance go (without losing more than that)
    if (c.loss >= 10 && c.prevW != null && c.wb - c.prevW >= 10 && c.wa >= c.prevW - 7) return 'miss';
    if (nearBest) return 'best';
    if (c.loss < 3) return 'excellent';
    if (c.loss < 7) return 'good';
    if (c.loss < 12) return 'inaccuracy';
    if (c.loss < 22) return 'mistake';
    return 'blunder';
  }
  const moveAccuracy = (loss) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));

  // How much material the move leaves for the taking (in centipawns, minus anything it captured).
  // >= 100 means a real sacrifice: a piece (or the exchange) the opponent can win right away.
  function sacrificeValue(posBefore, uci) {
    const p = posBefore.clone();
    const m = p.moveFromUci(uci);
    if (!m) return 0;
    const us = p.turn, fl = mFlags(m);
    const took = fl & F_EP ? PV[P] : fl & F_CAPTURE ? PV[p.board[mTo(m)] & 7] : 0;
    const looseBefore = new Set(hanging(p, us).map((h) => h.sq));
    p.make(m);
    let worst = 0;
    for (const r of p.legalMoves()) {
      if (!(mFlags(r) & F_CAPTURE) || (mFlags(r) & F_EP)) continue;
      const to = mTo(r), victim = p.board[to] & 7;
      if (victim < N || victim === K) continue;
      if (to !== mTo(m) && looseBefore.has(to)) continue; // was already loose before this move
      const at = p.board[mFrom(r)] & 7, attacker = at === K ? 0 : PV[at];
      p.make(r);
      const defended = p.attackers(to, us).length > 0;
      p.unmake();
      worst = Math.max(worst, PV[victim] - (defended ? attacker : 0));
    }
    return worst - took;
  }

  // Opening book: the trainer's openings plus a list of popular lines (openings.js).
  const BOOK = (() => {
    const map = new Map();
    const keyOf = (p) => p.fen().split(' ').slice(0, 4).join(' ');
    const entry = (k) => { let e = map.get(k); if (!e) map.set(k, (e = { moves: new Map(), names: new Set(), exact: null })); return e; };
    const add = (name, sans, trainer) => {
      const p = new Position(Position.START);
      for (const san of sans) {
        const legal = p.legalMoves();
        const m = legal.find((x) => p.san(x, legal) === san);
        if (!m) return;
        const e = entry(keyOf(p)), u = p.uci(m), had = e.moves.get(u);
        e.moves.set(u, { trainer: !!(trainer || (had && had.trainer)) });
        p.make(m);
        entry(keyOf(p)).names.add(name);
      }
      const end = entry(keyOf(p));
      if (!end.exact) end.exact = name;
    };
    // resolve lines that continue another one ("after": "line-id:N")
    for (const o of window.OPENINGS || []) {
      const byId = Object.fromEntries(o.lines.map((l) => [l.id, l]));
      const full = (l) => {
        if (!l.after) return l.moves;
        const [pid, n] = l.after.split(':');
        return full(byId[pid]).slice(0, Number(n)).concat(l.moves);
      };
      o.lines.forEach((l) => { l.full = full(l); l.branch = l.after ? Number(l.after.split(':')[1]) : 0; });
    }
    for (const [name, line] of window.BOOK_LINES || []) add(name, line.split(' '), false);
    for (const o of window.OPENINGS || []) for (const l of o.lines) add(o.bookName || o.name, l.full.map((x) => x[0]), true);
    return {
      move: (p, uci) => { const e = map.get(keyOf(p)); return (e && e.moves.get(uci)) || null; },
      name(p) {
        const e = map.get(keyOf(p));
        if (!e) return null;
        if (e.exact) return e.exact;
        const names = [...e.names];
        if (names.length <= 1) return names[0] || null;
        const fams = new Set(names.map((n) => n.split(':')[0]));
        if (fams.size !== 1) return null;
        const spec = [...new Set(names.filter((n) => n.includes(':')))];
        return spec.length === 1 && names.every((n) => n === spec[0] || !n.includes(':')) ? spec[0] : [...fams][0];
      },
    };
  })();

  function rateMove(beforePos, userUci, best, after, ply) {
    const same = userUci === best.uci;
    const playedScore = -after.score;
    const wb = winPct(toCp(best.score)), wa = same ? wb : winPct(toCp(playedScore));
    const loss = Math.max(0, wb - wa);
    const bk = BOOK.move(beforePos, userUci);
    const q = classifyMove({
      loss, same, wb, wa, forced: beforePos.legalMoves().length === 1, book: !!bk, trainerBook: !!(bk && bk.trainer),
      sac: same || loss < 1.5 ? sacrificeValue(beforePos, userUci) : 0,
      bestMateIn: best.score > MATE - 1000 ? Math.ceil((MATE - best.score) / 2) : 0,
      playedMate: (same ? best.score : playedScore) > MATE - 1000,
    });
    const label = QUAL[q].label;
    void ply;

    const userDesc = describeMove(beforePos, userUci, {});
    const bestDesc = same ? userDesc : describeMove(beforePos, best.uci, { score: best.score });
    let text;
    if (q === 'forced') text = `${userDesc.san} was your only legal move.`;
    else if (q === 'brilliant') text = `${userDesc.san}!! Brilliant! You give up material, and it really works. ${userDesc.reasons[0] || ''}`;
    else if (q === 'miss') text = best.score > MATE - 1000
      ? `So close! There was a forced checkmate starting with ${bestDesc.san}.`
      : `${userDesc.san} lets a big chance slip. ${bestDesc.san} was much stronger: ${lowerFirst(bestDesc.reasons[0] || 'it wins more.')}`;
    else if (same) text = `${userDesc.san} was the engine's top choice. ${userDesc.reasons[0] || ''}`;
    else if (q === 'best') text = `${userDesc.san} is just as strong as the engine's pick (${bestDesc.san}). ${userDesc.reasons[0] || ''}`;
    else if (q === 'book') text = `${userDesc.san} is a normal opening move. ${userDesc.reasons[0] || ''}`;
    else if (q === 'excellent') text = `${userDesc.san} is nearly as good as the top move (${bestDesc.san}). ${userDesc.reasons[0] || ''}`;
    else if (q === 'good') text = `${userDesc.san} is fine. ${bestDesc.san} was a little stronger: ${lowerFirst(bestDesc.reasons[0] || 'it was a bit more active.')}`;
    else {
      const parts = [];
      const afterPos = beforePos.clone();
      afterPos.make(afterPos.moveFromUci(userUci));
      if (after.score > MATE - 1000) parts.push('This allows a forced checkmate.');
      const reply = after.uci ? describeMove(afterPos, after.uci, { score: after.score }) : null;
      if (reply && reply.reasons.length && !(after.score > MATE - 1000)) parts.push(`Your opponent can answer ${reply.san}: ${theirs(reply.reasons[0])}`);
      else if (reply && after.score > MATE - 1000) parts.push(`It starts with ${reply.san}.`);
      if (!reply || !reply.reasons.length) {
        const h = hanging(afterPos, beforePos.turn);
        if (h.length) parts.push(`It leaves your ${NAMES[h[0].type]} on ${sqName(h[0].sq)} unprotected.`);
      }
      if (best.score > MATE - 1000) parts.push(`You missed a forced mate starting with ${bestDesc.san}!`);
      else parts.push(`Better was ${bestDesc.san}: ${lowerFirst(bestDesc.reasons[0] || 'it keeps your position together.')}`);
      text = parts.join(' ');
    }
    return { q, label, text, san: userDesc.san };
  }

  // ======================================================================
  // Board rendering & input
  // ======================================================================
  const boardEl = $('#board');

  function displayIndex(sq) {
    const r = sq >> 4, f = sq & 7;
    return flipped() ? { row: r, col: 7 - f } : { row: 7 - r, col: f };
  }
  function sqAt(clientX, clientY) {
    const rect = boardEl.getBoundingClientRect();
    const col = Math.floor(((clientX - rect.left) / rect.width) * 8);
    const row = Math.floor(((clientY - rect.top) / rect.height) * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return -1;
    return flipped() ? row * 16 + (7 - col) : (7 - row) * 16 + col;
  }

  function currentArrow() {
    if (state.view === 'play' && state.hint && state.hintVisible && settings.autoHint !== false && state.inGame && !state.over && state.pos.turn === state.player) return state.hint.uci;
    if (state.view === 'play' && state.hint && state.hint.forced) return state.hint.uci;
    if (state.view === 'puzzles' && state.pHintLevel >= 2 && state.pHintUci) return state.pHintUci;
    if (state.view === 'openings') return opArrow();
    return null;
  }

  // Squares a piece could reach "on an empty board" (used for premoves, like lichess/chess.com).
  function premoveTargets(sq, pos) {
    const p = (pos || state.pos).board[sq];
    if (!p) return [];
    const t = p & 7, col = p & 8, out = [];
    const add = (x) => { if (!(x & 0x88) && x !== sq) out.push(x); };
    if (t === P) {
      const f = col === WHITE ? 16 : -16;
      add(sq + f);
      if ((sq >> 4) === (col === WHITE ? 1 : 6)) add(sq + 2 * f);
      add(sq + f - 1); add(sq + f + 1);
    } else if (t === N) C.N_OFF.forEach((d) => add(sq + d));
    else if (t === K) {
      C.K_OFF.forEach((d) => add(sq + d));
      if (sq === (col === WHITE ? 0x04 : 0x74)) { add(sq + 2); add(sq - 2); }
    } else {
      const dirs = t === B ? C.B_OFF : t === R ? C.R_OFF : C.K_OFF;
      for (const d of dirs) { let x = sq + d; while (!(x & 0x88)) { out.push(x); x += d; } }
    }
    return out;
  }
  const isPremoveTime = () => state.view === 'play' && state.inGame && !state.over && state.pos.turn !== state.player;
  const playerPiece = (sq) => { const p = state.pos.board[sq]; return !!p && (p & 8) === state.player; };

  function renderBoard(anim) {
    const pos = state.pos;
    const targets = new Map();
    const premoveMode = isPremoveTime();
    if (state.selected >= 0) {
      if (premoveMode) for (const x of premoveTargets(state.selected)) targets.set(x, 'pre');
      else for (const m of pos.legalMoves()) if (mFrom(m) === state.selected) targets.set(mTo(m), m);
    }
    const checkSq = pos.inCheck() ? pos.kings[pos.turn ? 1 : 0] : -1;
    const hintUci = state.view === 'puzzles' && state.pHintLevel === 1 ? state.pHintUci : state.view === 'openings' ? opHintFrom() : null;
    const hintFrom = hintUci ? C.sqFromName(hintUci.slice(0, 2)) : -1;
    const badge = state.view === 'review' ? rvBadge() : null;
    const trM = state.view === 'train' ? trMarks() : null;
    const pm = state.premove;
    const frag = document.createDocumentFragment();
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const sq = flipped() ? row * 16 + (7 - col) : (7 - row) * 16 + col;
        const light = ((sq >> 4) + (sq & 7)) % 2 === 1;
        const el = document.createElement('div');
        el.className = 'sq ' + (light ? 'light' : 'dark');
        el.dataset.sq = sq;
        if (state.lastMove && (sq === state.lastMove[0] || sq === state.lastMove[1])) el.classList.add('last');
        if (sq === state.selected) el.classList.add(premoveMode ? 'pre-selected' : 'selected');
        if (pm && (sq === pm.from || sq === pm.to)) el.classList.add('premove');
        if (sq === checkSq) el.classList.add('check');
        if (sq === hintFrom) el.classList.add('hint-from');
        if (trM && trM.has(sq)) el.classList.add(trM.get(sq));
        if (settings.coords) {
          if (row === 7) { const c = document.createElement('span'); c.className = 'coord file'; c.textContent = 'abcdefgh'[sq & 7]; el.appendChild(c); }
          if (col === 0) { const c = document.createElement('span'); c.className = 'coord rank'; c.textContent = (sq >> 4) + 1; el.appendChild(c); }
        }
        const p = pos.board[sq];
        if (targets.has(sq)) {
          const d = document.createElement('span');
          const tgt = targets.get(sq);
          if (tgt === 'pre') d.className = 'dot pre';
          else d.className = p || (mFlags(tgt) & F_EP) ? 'ring' : 'dot';
          el.appendChild(d);
        }
        if (badge && badge.sq === sq) {
          const bd = document.createElement('span');
          bd.className = 'qbadge';
          bd.innerHTML = qIcon(badge.q);
          el.appendChild(bd);
        }
        if (p) {
          const pc = document.createElement('span');
          pc.className = 'piece ' + (p & 8 ? 'b' : 'w');
          pc.textContent = GLYPH[p & 7];
          pc.dataset.sq = sq;
          if (anim && anim.to === sq) pc.dataset.anim = '1';
          el.appendChild(pc);
        }
        frag.appendChild(el);
      }
    }
    boardEl.replaceChildren(frag);
    renderArrows();
    const animated = boardEl.querySelector('[data-anim]');
    if (animated) {
      const sqSize = boardEl.clientWidth / 8;
      const a = displayIndex(anim.from), bpos = displayIndex(anim.to);
      animated.style.transform = `translate(${(a.col - bpos.col) * sqSize}px, ${(a.row - bpos.row) * sqSize}px)`;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        animated.classList.add('anim');
        animated.style.transform = '';
      }));
    }
  }

  // ---------------------------------------------------------------- arrows & circles
  const DRAW_COLORS = { normal: '#f2a93b', shift: '#3fae7a', ctrl: '#e06b6b', alt: '#9b7fe0' };
  const HINT_COLOR = '#2f86c9';
  const f3 = (pt) => pt.map((v) => v.toFixed(3)).join(',');
  function arrowShape(from, to, color, opacity) {
    const a = displayIndex(from), b = displayIndex(to);
    const pts = [[a.col + 0.5, a.row + 0.5]];
    const dc = Math.abs(b.col - a.col), dr = Math.abs(b.row - a.row);
    // knight jumps get an L-shaped arrow, long leg first (like chess.com)
    if ((dc === 1 && dr === 2) || (dc === 2 && dr === 1)) pts.push(dr === 2 ? [a.col + 0.5, b.row + 0.5] : [b.col + 0.5, a.row + 0.5]);
    pts.push([b.col + 0.5, b.row + 0.5]);
    let ux = pts[1][0] - pts[0][0], uy = pts[1][1] - pts[0][1], l = Math.hypot(ux, uy);
    pts[0] = [pts[0][0] + (ux / l) * 0.3, pts[0][1] + (uy / l) * 0.3];
    const n = pts.length;
    ux = pts[n - 1][0] - pts[n - 2][0]; uy = pts[n - 1][1] - pts[n - 2][1]; l = Math.hypot(ux, uy); ux /= l; uy /= l;
    const tip = [pts[n - 1][0] - ux * 0.08, pts[n - 1][1] - uy * 0.08];
    const headLen = 0.42, hw = 0.27;
    const base = [tip[0] - ux * headLen, tip[1] - uy * headLen];
    pts[n - 1] = [base[0] + ux * 0.02, base[1] + uy * 0.02];
    const px = -uy, py = ux;
    const head = [tip, [base[0] + px * hw, base[1] + py * hw], [base[0] - px * hw, base[1] - py * hw]];
    return `<g opacity="${opacity}"><polyline points="${pts.map(f3).join(' ')}" fill="none" stroke="${color}" stroke-width=".17" stroke-linejoin="miter"/><polygon points="${head.map(f3).join(' ')}" fill="${color}"/></g>`;
  }
  function circleShape(sq, color, opacity) {
    const a = displayIndex(sq);
    return `<circle cx="${a.col + 0.5}" cy="${a.row + 0.5}" r=".44" fill="none" stroke="${color}" stroke-width=".075" opacity="${opacity || 0.85}"/>`;
  }
  let drawing = null; // right-click drag in progress
  function renderArrows() {
    boardEl.querySelectorAll('svg.arrows').forEach((n) => n.remove());
    let html = '';
    const hint = currentArrow();
    if (hint) html += arrowShape(C.sqFromName(hint.slice(0, 2)), C.sqFromName(hint.slice(2, 4)), HINT_COLOR, 0.72);
    if (state.view === 'review') for (const a of rvArrows()) html += arrowShape(C.sqFromName(a.uci.slice(0, 2)), C.sqFromName(a.uci.slice(2, 4)), a.color, 0.75);
    if (state.view === 'train') for (const a of trArrows()) html += arrowShape(C.sqFromName(a.uci.slice(0, 2)), C.sqFromName(a.uci.slice(2, 4)), a.color, 0.8);
    for (const c of state.drawings.circles) html += circleShape(c.sq, c.color);
    for (const a of state.drawings.arrows) html += arrowShape(a.from, a.to, a.color, 0.82);
    if (drawing) html += drawing.to === drawing.from ? circleShape(drawing.from, drawing.color, 0.5) : arrowShape(drawing.from, drawing.to, drawing.color, 0.55);
    if (!html) return;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 8 8');
    svg.setAttribute('class', 'arrows');
    svg.innerHTML = html;
    boardEl.appendChild(svg);
  }
  function clearDrawings() {
    if (!state.drawings.arrows.length && !state.drawings.circles.length) return;
    state.drawings = { arrows: [], circles: [] };
    renderArrows();
  }
  // toggles a drawing; returns true if something was added (not removed)
  function toggleDrawing(from, to, color) {
    if (from === to) {
      const list = state.drawings.circles, i = list.findIndex((c) => c.sq === from);
      if (i >= 0) { const same = list[i].color === color; list.splice(i, 1); if (same) return false; }
      list.push({ sq: from, color });
      return true;
    }
    const list = state.drawings.arrows, i = list.findIndex((a) => a.from === from && a.to === to);
    if (i >= 0) { const same = list[i].color === color; list.splice(i, 1); if (same) return false; }
    list.push({ from, to, color });
    return true;
  }

  function canMove() {
    if (state.view === 'play') return state.inGame && !state.over && !state.thinking && state.pos.turn === state.player;
    if (state.view === 'review') return rvCanMove();
    if (state.view === 'openings') return opCanMove();
    if (state.view === 'train') return trCanMove();
    if (state.view === 'coach') return false;
    return !state.pSolved && !state.pBusy && state.pos.turn === state.player;
  }
  const ownPiece = (sq) => { const p = state.pos.board[sq]; return p && (p & 8) === state.pos.turn; };

  // ---------------------------------------------------------------- pointer input
  // left: click-to-move + drag (or premove while the bot thinks) · right: draw arrows/circles
  let drag = null;
  const drawColor = (e) => (e.shiftKey ? DRAW_COLORS.shift : (e.ctrlKey || e.metaKey) ? DRAW_COLORS.ctrl : e.altKey ? DRAW_COLORS.alt : DRAW_COLORS.normal);
  boardEl.addEventListener('contextmenu', (e) => e.preventDefault());

  function startDrag(e, sq, pre) {
    try { boardEl.setPointerCapture(e.pointerId); } catch (err) { /* pointer already gone */ }
    const wasSelected = state.selected === sq;
    state.selected = sq;
    renderBoard();
    const pieceEl = boardEl.querySelector(`.piece[data-sq="${sq}"]`);
    if (!pieceEl) return;
    const ghost = pieceEl.cloneNode(true);
    ghost.classList.add('drag-ghost');
    ghost.style.fontSize = getComputedStyle(pieceEl).fontSize;
    ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px';
    ghost.style.display = 'none';
    document.body.appendChild(ghost);
    drag = { from: sq, ghost, pieceEl, wasSelected, startX: e.clientX, startY: e.clientY, moved: false, pre };
  }

  // chess.com-style castling: dropping (or clicking) the king onto its own rook means "castle that side".
  // Returns the king's real castling square, or `to` unchanged for any other move.
  function castleTarget(pos, from, to) {
    const k = pos.board[from], r = pos.board[to];
    if (!k || (k & 7) !== K || r !== (R | (k & 8))) return to;
    if ((from >> 4) !== (to >> 4) || (from & 7) !== 4) return to;
    return from + (to > from ? 2 : -2);
  }
  const isCastleDrop = (from, to) => from >= 0 && castleTarget(state.pos, from, to) !== to;

  function setPremove(from, to) {
    to = castleTarget(state.pos, from, to);
    if (!isPremoveTime()) { tryMove(from, to, true); return; } // bot already moved: just play it
    if (premoveTargets(from).includes(to)) {
      state.premove = { from, to };
      state.selected = -1;
      tone(520, 0.06, 'sine', 0.06);
    } else state.selected = playerPiece(to) ? to : -1;
    renderBoard();
  }

  boardEl.addEventListener('pointerdown', (e) => {
    const sq = sqAt(e.clientX, e.clientY);
    if (sq < 0) return;
    if (e.pointerType !== 'mouse') e.preventDefault();
    if (drag) { drag.ghost.remove(); drag.pieceEl.classList.remove('dragging'); drag = null; } // stale (finger-up was lost)
    if (state.view === 'coach' && e.button === 0) coachGo('daily'); // the daily puzzle on the home board: solve it for real
    if (state.view === 'play' && !state.inGame && e.button === 0) {
      toast('Tap “Play” below to start a game', 1800);
      const sb = $('#start-btn'); if (sb) sb.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (e.button === 2) {
      // right-click cancels premoves (like chess.com) and starts drawing
      if (state.premove || (state.selected >= 0 && isPremoveTime())) { state.premove = null; state.selected = -1; renderBoard(); }
      drawing = { from: sq, to: sq, color: drawColor(e) };
      boardEl.setPointerCapture(e.pointerId);
      renderArrows();
      return;
    }
    if (e.button !== 0) return;
    clearDrawings();
    if (state.view === 'train' && trSquareClick(sq)) return;
    if (isPremoveTime()) {
      if (state.selected >= 0 && sq !== state.selected && (!playerPiece(sq) || isCastleDrop(state.selected, sq))) { setPremove(state.selected, sq); return; }
      if (playerPiece(sq)) { startDrag(e, sq, true); return; }
      if (state.premove) toast('Premove cancelled', 1000);
      state.selected = -1; state.premove = null;
      renderBoard();
      return;
    }
    if (!canMove()) return;
    if (state.selected >= 0 && sq !== state.selected && (!ownPiece(sq) || isCastleDrop(state.selected, sq))) {
      tryMove(state.selected, sq);
      return;
    }
    if (ownPiece(sq)) startDrag(e, sq, false);
    else {
      state.selected = -1;
      renderBoard();
    }
  });
  boardEl.addEventListener('pointermove', (e) => {
    if (drawing) {
      const sq = sqAt(e.clientX, e.clientY);
      const to = sq < 0 ? drawing.from : sq;
      if (to !== drawing.to) { drawing.to = to; renderArrows(); }
      return;
    }
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 4) {
      drag.moved = true;
      drag.ghost.style.display = '';
      drag.pieceEl.classList.add('dragging');
    }
    drag.ghost.style.left = e.clientX + 'px';
    drag.ghost.style.top = e.clientY + 'px';
  });
  function endDrag(e, cancel) {
    if (drawing) {
      const d = drawing; drawing = null;
      if (!cancel && toggleDrawing(d.from, d.to, d.color)) { renderArrows(); coachOnDrawing(d.from, d.to); }
      else renderArrows();
      return;
    }
    if (!drag) return;
    const d = drag; drag = null;
    d.ghost.remove();
    d.pieceEl.classList.remove('dragging');
    if (cancel) { renderBoard(); return; }
    const sq = sqAt(e.clientX, e.clientY);
    if (d.moved && sq >= 0 && sq !== d.from) {
      if (d.pre) setPremove(d.from, sq); else tryMove(d.from, sq, true);
      return;
    }
    if (!d.moved && d.wasSelected) state.selected = -1; // click on selected piece toggles off
    renderBoard();
  }
  boardEl.addEventListener('pointerup', (e) => endDrag(e, false));
  boardEl.addEventListener('pointercancel', (e) => endDrag(e, true));

  function tryMove(from, to, dragged) {
    const target = castleTarget(state.pos, from, to);
    const options = state.pos.legalMoves().filter((m) => mFrom(m) === from && mTo(m) === target);
    if (!options.length) {
      state.selected = ownPiece(to) ? to : -1;
      renderBoard();
      return;
    }
    const finish = (m) => {
      state.selected = -1;
      if (state.view === 'play') commitUserMove(m, dragged);
      else if (state.view === 'review') rvUserMove(m, dragged);
      else if (state.view === 'openings') opUserMove(m, dragged);
      else if (state.view === 'train') trUserMove(m, dragged);
      else puzzleUserMove(m, dragged);
    };
    if (options.length > 1) choosePromotion(to, options, finish);
    else finish(options[0]);
  }

  function choosePromotion(to, options, cb) {
    const box = $('#promo');
    const color = state.pos.turn === WHITE ? 'w' : 'b';
    box.innerHTML = '';
    for (const t of [Q, R, B, N]) {
      const m = options.find((o) => mPromo(o) === t);
      const btn = document.createElement('button');
      btn.innerHTML = `<span class="piece ${color}" style="font-size:40px">${GLYPH[t]}</span>`;
      btn.title = cap(NAMES[t]);
      btn.onclick = () => { box.classList.add('hidden'); cb(m); };
      box.appendChild(btn);
    }
    const sqEl = boardEl.querySelector(`.sq[data-sq="${to}"]`).getBoundingClientRect();
    box.classList.remove('hidden');
    box.style.left = Math.max(8, sqEl.left + sqEl.width / 2 - 124) + 'px';
    box.style.top = (sqEl.top + sqEl.height + 6) + 'px';
  }

  // ---------------------------------------------------------------- strips, eval, moves
  function capturedHtml(color) {
    // pieces of `color` that have been captured
    const start = { [P]: 8, [N]: 2, [B]: 2, [R]: 2, [Q]: 1 };
    const have = { [P]: 0, [N]: 0, [B]: 0, [R]: 0, [Q]: 0 };
    eachPiece(state.pos, (s, p) => { if ((p & 8) === color && (p & 7) !== K) have[p & 7]++; });
    let out = '';
    for (const t of [Q, R, B, N, P]) for (let i = 0; i < Math.max(0, start[t] - have[t]); i++) out += GLYPH[t];
    return out;
  }
  function materialDiff(color) {
    let s = 0;
    eachPiece(state.pos, (sq, p) => { const v = [0, 1, 3, 3, 5, 9, 0][p & 7]; s += (p & 8) === color ? v : -v; });
    return s;
  }
  function renderStrips() {
    const me = state.player, opp = state.player ^ 8;
    const capByMe = capturedHtml(opp), capByOpp = capturedHtml(me);
    const dMe = materialDiff(me);
    const thinking = state.view === 'play' && state.thinking ? '<span class="thinking">thinking <i></i><i></i><i></i></span>' : '';
    let top, bottom;
    if (state.view === 'play') {
      const showClock = state.clock && state.inGame;
      top = `<div class="avatar">${state.bot.emoji}</div><span class="pname">${state.bot.name}</span><span class="prating">(${state.bot.rating})</span>
        <span class="captured">${capByOpp}${dMe < 0 ? `<span class="adv">+${-dMe}</span>` : ''}</span>${thinking}${showClock ? '<div class="clock" id="clock-top"></div>' : ''}`;
      bottom = `${meHtml()}
        <span class="captured">${capByMe}${dMe > 0 ? `<span class="adv">+${dMe}</span>` : ''}</span>${showClock ? '<div class="clock" id="clock-bottom"></div>' : ''}`;
    } else {
      if (state.view === 'review') { [top, bottom] = rvStrips(); }
      else if (state.view === 'openings') { [top, bottom] = opStrips(); }
      else if (state.view === 'train') { [top, bottom] = trStrips(); }
      else if (state.view === 'coach') { [top, bottom] = coachStrips(); }
      else {
      const pz = window.PUZZLES[state.pIndex];
      top = `<div class="avatar">🧩</div><span class="pname">Puzzle ${pz.num || pz.id}</span><span class="prating">${esc(pz.theme)}</span>`;
      bottom = meHtml(`<span class="prating">playing ${sideName(state.player)}</span>`);
      }
    }
    $('#strip-top').innerHTML = top;
    $('#strip-bottom').innerHTML = bottom;
    renderClocks();
  }
  function setEval(scoreForSideToMove, sideToMove) {
    const white = sideToMove === WHITE ? scoreForSideToMove : -scoreForSideToMove;
    state.evalWhite = white;
    renderEval();
  }
  function renderEval() {
    const bar = $('#evalbar');
    const s = state.evalWhite;
    const cp = toCp(s);
    let pct = winPct(cp);
    if (s > MATE - 1000) pct = 100; else if (s < -MATE + 1000) pct = 0;
    const fill = $('#evalfill');
    bar.classList.toggle('flipped', flipped());
    fill.style.height = (flipped() ? 100 - pct : pct) + '%';
    const txt = $('#evaltext');
    let label;
    if (s > MATE - 1000) label = 'M' + Math.ceil((MATE - s) / 2);
    else if (s < -MATE + 1000) label = 'M' + Math.ceil((MATE + s) / 2);
    else label = Math.abs(s / 100).toFixed(1);
    txt.textContent = label;
    // Show the number on the side that's ahead
    const whiteAhead = s >= 0;
    const atBottom = flipped() ? !whiteAhead : whiteAhead;
    txt.classList.toggle('top', !atBottom);
    txt.style.color = atBottom === !flipped() ? '#3d5a78' : '#fff';
    if (flipped()) txt.style.color = whiteAhead ? '#3d5a78' : '#fff';
    else txt.style.color = whiteAhead ? '#3d5a78' : '#fff';
  }
  function renderMoveList() {
    const el = $('#move-list');
    if (state.view !== 'play') return;
    const startTurn = new Position(state.startFen);
    let num = startTurn.fullmove, html = '';
    let i = 0;
    if (startTurn.turn === BLACK && state.moves.length) { html += `<span class="mv-num">${num}.</span><span class="mv">…</span>`; }
    for (const m of state.moves) {
      if (m.color === WHITE) html += `<span class="mv-num">${num}.</span>`;
      const dot = m.feedback ? `<i class="q-${m.feedback.q}" title="${m.feedback.label}"></i>` : '';
      html += `<span class="mv${i === state.moves.length - 1 ? ' cur' : ''}">${esc(m.san)}${dot}</span>`;
      if (m.color === BLACK) num++;
      i++;
    }
    el.innerHTML = html;
    el.scrollTop = el.scrollHeight;
  }

  // ======================================================================
  // PLAY mode
  // ======================================================================
  function renderBotPicker() {
    const grid = $('#bot-grid');
    grid.innerHTML = '';
    BOTS.forEach((b, i) => {
      const st = stats[b.id] || { w: 0, l: 0, d: 0 };
      const el = document.createElement('button');
      el.className = 'bot' + (b === state.bot ? ' active' : '');
      el.innerHTML = `<div class="avatar">${b.emoji}</div><div><div class="bot-name">${b.name}${st.w ? ` <span class="beaten" title="You’ve beaten ${b.name}">🏅</span>` : ''}</div>
        <div class="bot-level">${b.level} · ${b.rating}</div><div class="bot-record">${st.w}W ${st.l}L ${st.d}D</div></div>`;
      el.onclick = () => { state.bot = b; localStorage.setItem('bb.botIndex', i); renderBotPicker(); renderStrips(); };
      grid.appendChild(el);
    });
    let blurb = $('#bot-blurb');
    if (!blurb) { blurb = document.createElement('div'); blurb.id = 'bot-blurb'; blurb.className = 'bot-blurb'; grid.after(blurb); }
    blurb.innerHTML = `<b>${state.bot.emoji} ${state.bot.name}:</b> ${esc(state.bot.blurb)}`;
  }

  function showPicker() {
    gen++; resetWorker();
    state.inGame = false; state.over = null; state.thinking = false; state.hint = null;
    state.clock = null; state.premove = null; state.drawings = { arrows: [], circles: [] };
    $('#bot-picker').classList.remove('hidden');
    $('#game-card').classList.add('hidden');
    hideOverlay();
    state.pos = new Position(); state.moves = []; state.lastMove = null; state.selected = -1;
    state.player = state.colorChoice === 'b' ? BLACK : WHITE;
    state.evalWhite = 0;
    renderBotPicker(); renderAll();
  }

  function startGame(opts) {
    gen++; resetWorker();
    const pre = opts && Array.isArray(opts.moves) ? opts : null;
    const choice = pre ? (pre.player === BLACK ? 'b' : 'w') : state.colorChoice === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : state.colorChoice;
    state.player = choice === 'w' ? WHITE : BLACK;
    state.manualFlip = false;
    state.startFen = Position.START;
    state.pos = new Position(state.startFen);
    state.moves = []; state.lastMove = null; state.selected = -1; state.over = null; state.drawAskedAt = null;
    state.inGame = true; state.thinking = false; state.hint = null; state.analysis = null; state.feedback = null;
    state.hintVisible = settings.autoHint;
    state.evalWhite = 0;
    state.premove = null; state.drawings = { arrows: [], circles: [] }; state.analysisPly = -1;
    const [base, inc] = state.tc;
    state.clock = base ? { base: base * 1000, inc, rem: { [WHITE]: base * 1000, [BLACK]: base * 1000 }, running: -1, since: 0 } : null;
    $('#bot-picker').classList.add('hidden');
    $('#game-card').classList.remove('hidden');
    if (pre) {
      for (const u of pre.moves) {
        const m = state.pos.moveFromUci(u);
        if (!m) break;
        const legal = state.pos.legalMoves();
        state.moves.push({ uci: u, san: state.pos.san(m, legal), color: state.pos.turn, capture: !!(mFlags(m) & F_CAPTURE) });
        state.pos.make(m);
      }
      state.lastMove = lastMoveSquares();
    }
    $('#feedback').innerHTML = `<b>${state.bot.emoji} ${state.bot.name}:</b> ${esc(pre ? `Let’s play on from your ${pre.name || 'opening'}! Good luck.` : state.bot.hello)}`;
    hideOverlay();
    clockStart(state.pos.turn);
    renderAll();
    if (state.pos.turn !== state.player) botMove(); else onPlayerTurn();
  }

  function renderStatus(text, pill) {
    if (pill === undefined && state.clock) pill = '⏱ ' + tcLabel(state.tc);
    $('#status-line').innerHTML = `<span>${text}</span>${pill ? `<span class="pill">${pill}</span>` : ''}`;
  }

  async function onPlayerTurn() {
    const g = gen, ply = state.moves.length;
    state.analysis = null; state.hint = null;
    renderStatus('Your move', sideName(state.player));
    renderHint('loading');
    const prom = ask('think', state.startFen, movesUci(), { timeMs: settings.hintTime });
    state.analysisPromise = prom;
    state.analysisPly = ply;
    const r = await prom;
    if (g !== gen || state.moves.length !== ply || !r) return;
    state.analysis = r;
    setEval(r.score, state.pos.turn);
    const prev = state.moves[ply - 1];
    const desc = describeMove(state.pos, r.uci, { score: r.score, prevUci: prev && prev.uci, prevWasCapture: prev && prev.capture, ahead: r.score > 150 });
    const warnings = [];
    if (state.pos.inCheck()) warnings.push('You’re in check! You have to deal with it this move.');
    else {
      const threat = opponentMateThreat(state.pos.clone());
      if (threat) warnings.push(`Heads up: your opponent threatens checkmate with ${threat}.`);
      const h = hanging(state.pos, state.player);
      if (h.length) warnings.push(`Heads up: your ${NAMES[h[0].type]} on ${sqName(h[0].sq)} is under attack.`);
    }
    state.hint = { uci: r.uci, san: desc.san, reasons: desc.reasons, score: r.score, pv: r.pv, warnings };
    renderHint();
    renderBoard();
  }

  function renderHint(mode) {
    const el = $('#hint-card');
    $('#hint-switch').checked = state.hintVisible;
    if (!state.hintVisible && mode !== 'waiting' && !state.over) {
      el.innerHTML = '<div class="hint-off">💤 Hints are off. Flip the switch (or press H) whenever you want one.</div>';
      return;
    }
    if (mode === 'loading') {
      el.innerHTML = '<div class="hint-head">💡 Finding a good idea…</div><div class="shimmer" style="width:85%"></div><div class="shimmer" style="width:60%"></div>';
      return;
    }
    if (mode === 'waiting') {
      el.innerHTML = `<div class="hint-head">⏳ ${state.bot.name}'s turn</div><div class="muted small">Your hint for the next move will show up here.</div>`;
      return;
    }
    if (!state.hint) { el.innerHTML = ''; return; }
    const h = state.hint;
    const line = pvToSan(state.startFen, movesUci(), h.pv || [], 5);
    el.innerHTML = `<div class="hint-head">💡 Try <span class="hint-move">${esc(h.san)}</span><span class="eval-chip" title="Engine evaluation from your side">${scoreText(h.score)}</span></div>
      <ul class="hint-reasons">${h.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
      <div class="hint-line"><b>Overall:</b> ${evalWords(h.score)}.${line ? ` <b>Likely line:</b> ${esc(line)}` : ''}</div>
      ${h.warnings.map((w) => `<div class="hint-warn">${esc(w)}</div>`).join('')}`;
  }

  function renderFeedback() {
    const el = $('#feedback');
    const f = state.feedback;
    if (!f) return;
    el.innerHTML = `<span class="badge q-${f.q}">${f.label}</span>${esc(f.text)}`;
  }

  function applyMove(m) {
    const pos = state.pos;
    const legal = pos.legalMoves();
    const san = pos.san(m, legal);
    const uci = pos.uci(m);
    const color = pos.turn;
    const capture = !!(mFlags(m) & F_CAPTURE);
    const timed = state.clock && state.view === 'play' && state.inGame;
    if (timed) clockPress();
    pos.make(m);
    if (timed) clockStart(pos.turn);
    state.moves.push({ uci, san, color, capture });
    state.lastMove = [mFrom(m), mTo(m)];
    state.drawings = { arrows: [], circles: [] }; // like chess.com, drawings clear when a move is made
    if (pos.inCheck()) sfx.check(); else if (capture) sfx.capture(); else sfx.move();
    return { uci, san };
  }

  function commitUserMove(m, dragged) {
    const g = gen, ply = state.moves.length;
    const before = state.pos.clone();
    const movesBefore = movesUci();
    const known = state.analysisPly === ply ? state.analysisPromise : null;
    const { uci } = applyMove(m);
    state.hint = null;
    renderAll(dragged ? null : { from: mFrom(m), to: mTo(m) });
    renderHint('waiting');
    if (checkGameOver()) return;
    // The bot's search is queued first so its clock isn't eaten by our analysis.
    botMove();
    if (!settings.feedback) return;
    const best = known || ask('think', state.startFen, movesBefore, { timeMs: 350 });
    const after = ask('think', state.startFen, movesBefore.concat(uci), { timeMs: 350 });
    (async () => {
      const [bestRes, afterRes] = await Promise.all([best, after]);
      if (g !== gen || !bestRes || !afterRes || !state.moves[ply] || state.moves[ply].uci !== uci) return;
      if (state.moves.length === ply + 1) setEval(afterRes.score, state.pos.turn);
      const fb = rateMove(before, uci, bestRes, afterRes, ply);
      state.moves[ply].feedback = fb;
      state.feedback = fb;
      renderFeedback();
      renderMoveList();
    })();
  }

  const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

  async function botMove() {
    const g = gen;
    state.thinking = true;
    renderStrips();
    renderStatus(`${state.bot.name} is thinking…`);
    renderHint('waiting');
    const t0 = performance.now();
    const bot = state.bot, ply = state.moves.length;
    // time management: spend roughly 1/30 of the remaining clock (+ most of the increment)
    let budget = bot.time || 2000, minDelay = 550 + Math.random() * 450;
    if (state.clock) {
      const left = clockLeft(state.pos.turn), inc = state.clock.inc * 1000;
      budget = Math.max(60, Math.min(budget, left / 30 + inc * 0.8));
      minDelay = Math.min(minDelay, left / 45 + inc * 0.4);
    }
    let uci = null;
    if (bot.think && ply >= 6) {
      const r = await ask('think', state.startFen, movesUci(), { timeMs: budget, maxDepth: bot.maxDepth });
      uci = r && r.uci;
    } else {
      const ranked = await ask('rank', state.startFen, movesUci(), { depth: bot.think ? 3 : bot.depth, timeMs: Math.max(200, Math.min(2500, budget * 2)) });
      if (ranked && ranked.length) {
        if (bot.think) {
          const top = ranked.filter((x) => x.score >= ranked[0].score - 20);
          uci = top[Math.floor(Math.random() * top.length)].uci;
        } else if (Math.random() < bot.blunder) {
          uci = ranked[Math.floor(Math.random() * ranked.length)].uci;
        } else {
          let bestScore = -Infinity;
          for (const x of ranked) {
            const s = (Math.abs(x.score) > MATE - 1000 ? x.score : x.score + gauss() * bot.noise);
            if (s > bestScore) { bestScore = s; uci = x.uci; }
          }
        }
      }
    }
    if (g !== gen) return;
    const wait = minDelay - (performance.now() - t0);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    if (g !== gen) return;
    const m = uci && state.pos.moveFromUci(uci);
    state.thinking = false;
    if (!m) { checkGameOver(); return; }
    applyMove(m);
    renderAll({ from: mFrom(m), to: mTo(m) });
    if (checkGameOver()) return;
    if (state.premove && playPremove()) return;
    onPlayerTurn();
  }

  // Try the queued premove right after the bot moves. Returns true if it was played.
  function playPremove() {
    const pm = state.premove;
    state.premove = null;
    const opts = state.pos.legalMoves().filter((x) => mFrom(x) === pm.from && mTo(x) === pm.to);
    if (!opts.length) {
      toast('Premove cancelled: it wasn’t legal anymore', 1600);
      renderBoard();
      return false;
    }
    const mv = opts.find((x) => !(mFlags(x) & F_PROMO) || mPromo(x) === Q) || opts[0];
    commitUserMove(mv, false);
    return true;
  }

  function checkGameOver() {
    const over = state.pos.gameOver();
    if (!over) return false;
    finishGame(over);
    return true;
  }

  function finishGame(over) {
    clockPause();
    state.premove = null;
    state.over = over;
    state.thinking = false;
    const winner = over.result === '1-0' ? WHITE : over.result === '0-1' ? BLACK : -1;
    const st = stats[state.bot.id] || (stats[state.bot.id] = { w: 0, l: 0, d: 0 });
    let emoji, title, quote;
    if (winner === state.player) { st.w++; emoji = '🎉'; title = 'You won!'; quote = state.bot.lose; }
    else if (winner === -1) { st.d++; emoji = '🤝'; title = 'Draw'; quote = 'A peaceful result. Good game.'; }
    else { st.l++; emoji = '🌧️'; title = `${state.bot.name} wins`; quote = state.bot.win; }
    localStorage.setItem('bb.stats', JSON.stringify(stats));
    const rec = saveGameRecord(over);
    sfx.end();
    bump('games');
    setTimeout(checkAchievements, 900);
    renderAll();
    renderStatus(title, over.reason);
    $('#hint-card').innerHTML = `<div class="hint-head">${emoji} ${title.replace(/!$/, "")} ${over.how || 'by ' + over.reason}</div><div class="muted small">See every move rated, from Brilliant to Blunder.</div>
      <button class="btn primary tiny review-btn" id="hint-review">📊 Game Review</button>`;
    $('#hint-review').onclick = () => openReview(rec);
    showGameOver(emoji, title, over.how || 'by ' + over.reason, `“${esc(quote)}” — ${state.bot.name}`, rec);
    return true;
  }
  function showGameOver(emoji, title, sub, quote, rec) {
    showOverlay(`<div class="result-box"><div class="result-emoji">${emoji}</div><div class="result-title">${title}</div>
      <div class="result-sub">${sub}</div><div class="result-quote">${quote}</div>${recordLine()}
      <div class="row gap" style="justify-content:center">${rec ? '<button class="btn primary" id="review">📊 Game Review</button>' : ''}<button class="btn${rec ? '' : ' primary'}" id="rematch">Rematch</button><button class="btn" id="newbot">New bot</button></div>
      <button class="link-btn" id="viewboard">View the board</button></div>`);
    $('#rematch').onclick = () => startGame();
    $('#newbot').onclick = showPicker;
    $('#viewboard').onclick = hideOverlay;
    if (rec) $('#review').onclick = () => openReview(rec);
  }

  function recordLine() {
    const st = stats[state.bot.id];
    if (!st || st.w + st.l + st.d < 2) return '';
    return `<div class="result-record">Your record vs ${esc(state.bot.name)}: <b>${st.w}</b> won · <b>${st.d}</b> drawn · <b>${st.l}</b> lost</div>`;
  }
  function showOverlay(html) { const o = $('#board-overlay'); o.innerHTML = html; o.classList.remove('hidden'); }
  function hideOverlay() { $('#board-overlay').classList.add('hidden'); }

  function takeback() {
    if (!state.inGame) return;
    gen++; resetWorker();
    let n = 0;
    // remove back to the last position where it's the player's turn, at least one player move
    const playerMoveIdx = (() => { for (let i = state.moves.length - 1; i >= 0; i--) if (state.moves[i].color === state.player) return i; return -1; })();
    clockPause();
    state.premove = null;
    if (playerMoveIdx < 0) { toast('Nothing to take back yet'); clockStart(state.pos.turn); onPlayerTurnIfNeeded(); return; }
    n = state.moves.length - playerMoveIdx;
    state.moves.splice(playerMoveIdx, n);
    state.pos = new Position(state.startFen);
    for (const mv of state.moves) state.pos.make(state.pos.moveFromUci(mv.uci));
    state.lastMove = lastMoveSquares();
    state.over = null; state.thinking = false; state.selected = -1; state.feedback = null;
    clockStart(state.pos.turn);
    $('#feedback').innerHTML = '';
    hideOverlay();
    renderAll();
    toast('Move taken back');
    onPlayerTurnIfNeeded();
  }
  function onPlayerTurnIfNeeded() {
    if (state.pos.turn === state.player) onPlayerTurn(); else botMove();
  }

  // Offer the bot a draw. It accepts when it's worse, or when a long game is dead level.
  function offerDraw() {
    if (!state.inGame || state.over) { toast('Start a game first'); return; }
    const plies = state.moves.length;
    if (state.drawAskedAt != null && plies - state.drawAskedAt < 6) { toast(`${state.bot.name} just said no. Try again in a few moves.`, 1800); return; }
    state.drawAskedAt = plies;
    const bot = state.player ^ 8;
    const raw = state.evalWhite || 0;
    const botCp = toCp(bot === WHITE ? raw : -raw);
    const name = state.bot.name;
    let yes = false, say;
    if (botCp <= -80) { yes = true; say = 'Hmm, I’m in trouble here. A draw sounds good to me!'; }
    else if (plies >= 50 && Math.abs(botCp) <= 40) { yes = true; say = 'It’s very even. Draw it is, good game!'; }
    else if (plies >= 80 && botCp <= 60) { yes = true; say = 'We’ve played a long time. Fine, a draw!'; }
    else if (plies < 20) say = 'It’s a bit early for that. Let’s keep playing!';
    else if (botCp > 150) say = 'No thanks, I like my position!';
    else say = 'Not yet. I think there’s still a game here.';
    $('#feedback').innerHTML = `<b>${state.bot.emoji} ${esc(name)}:</b> ${say}`;
    if (!yes) { toast(`${name} declined the draw`, 1500); return; }
    gen++; resetWorker();
    finishGame({ result: '1/2-1/2', reason: 'agreement', how: 'by agreement' });
  }

  function resign() {
    if (!state.inGame || state.over) { showPicker(); return; }
    gen++; resetWorker();
    clockPause();
    state.premove = null;
    state.over = { result: state.player === WHITE ? '0-1' : '1-0', reason: 'resignation' };
    const st = stats[state.bot.id] || (stats[state.bot.id] = { w: 0, l: 0, d: 0 });
    st.l++; localStorage.setItem('bb.stats', JSON.stringify(stats));
    state.thinking = false;
    const rec = saveGameRecord(state.over);
    if (rec) bump('games');
    renderAll();
    renderStatus('You resigned', 'no worries');
    $('#hint-card').innerHTML = `<div class="hint-head">🌤️ You resigned</div><div class="muted small">Want to see where it went wrong?</div>
      <button class="btn primary tiny review-btn" id="hint-review">📊 Game Review</button>`;
    $('#hint-review').onclick = () => openReview(rec);
    showGameOver('🌤️', 'Game over', 'You resigned', `“${esc(state.bot.win)}” — ${state.bot.name}`, rec);
  }

  // ======================================================================
  // PUZZLE mode
  // ======================================================================
  const NUDGE = {
    'Back-rank mate': 'The king is stuck behind its own pawns. Which piece can reach the back rank?',
    'Early-game mate': 'The king’s diagonal has just opened up. Look for a check along it.',
    'Weak f7 square': 'f7 (or f2) is guarded only by the king. Two of your pieces are aiming at it.',
    'King + queen mate': 'Use your king to take away squares, and let the queen do the rest. Watch out for stalemate!',
    'Smothered mate': 'The king is boxed in by its own pieces. A knight can check without being blocked.',
    'King + rook mate': 'Your king already guards the escape squares. Find the rook check.',
    'Rook + knight mate': 'Your knight guards key squares around the king. Let the rook land next to it.',
    'Anastasia’s mate': 'The knight covers the king’s escape squares. Which file is open for your rook?',
    'Two-rook ladder': 'One rook cuts off a rank and the other one gives the check.',
    'Classic sacrifice': 'Sometimes you give up your biggest piece to drag a defender away.',
    'Queen sacrifice trap': 'Your opponent grabbed the queen. Now punish their king with checks.',
    'Knight fork': 'Can your knight attack two valuable pieces at the same time?',
    'Skewer': 'Check the king along a line. What is standing behind it?',
    'Pawn fork': 'Even a humble pawn can attack two pieces at once.',
    'Rook lift': 'Look for an open line straight to the back rank.',
  };

  function puzzleLabel(pz) { return pz.goal === 'mate' ? `Mate in ${pz.n}` : 'Win material'; }

  function renderPuzzleGrid() {
    const grid = $('#puzzle-grid');
    grid.innerHTML = '';
    window.PUZZLES.forEach((pz, i) => {
      const t = document.createElement('button');
      const st = puzzleProgress[pz.id];
      t.className = 'ptile' + (pz.goal === 'win' ? ' win' : pz.n > 1 ? ' m2' : '') + (st ? ' ' + st : '') + (i === state.pIndex ? ' cur' : '');
      t.textContent = st === 'solved' ? '✓' : pz.num || pz.id;
      t.title = `${pz.title} · ${puzzleLabel(pz)}`;
      t.onclick = () => loadPuzzle(i);
      grid.appendChild(t);
    });
    let legend = $('#puzzle-legend');
    if (!legend) {
      legend = document.createElement('div'); legend.id = 'puzzle-legend'; legend.className = 'legend';
      legend.innerHTML = '<span style="--c:#fff">Mate in 1</span><span style="--c:#f4f2fd">Win material</span><span style="--c:#f1f8fe">Mate in 2</span><span style="--c:#e6f6ee">Solved</span>';
      grid.after(legend);
    }
    const solved = window.PUZZLES.filter((p) => puzzleProgress[p.id] === 'solved').length;
    $('#puzzle-score').textContent = `${solved} / ${window.PUZZLES.length} solved`;
  }

  function loadPuzzle(i) {
    gen++; resetWorker();
    state.pIndex = (i + window.PUZZLES.length) % window.PUZZLES.length;
    localStorage.setItem(pzIndexKey(), state.pIndex);
    const pz = window.PUZZLES[state.pIndex];
    state.pos = new Position(pz.fen);
    state.startFen = pz.fen;
    state.pSolution = pz.solution.slice();
    state.moves = [];
    state.player = state.pos.turn;
    state.manualFlip = false;
    state.pStep = 0; state.pHintLevel = 0; state.pHintUci = null; state.pShownSolution = false; state.pRevealed = false; state.pSolved = false; state.pMistake = false; state.pBusy = false;
    state.lastMove = null; state.selected = -1;
    state.evalWhite = 0;
    $('#puzzle-title').textContent = pz.title;
    $('#puzzle-meta').textContent = [`#${pz.num || pz.id}`, pz.theme, puzzleLabel(pz)].filter((x, i, a) => a.indexOf(x) === i).join(' · ');
    setPuzzleStatus(pz.intro || `${sideName(state.player)} to move: ${pz.goal === 'mate' ? `find checkmate in ${pz.n}` : 'find the move that wins material'}.`);
    renderPuzzleHint();
    renderPuzzleGrid();
    renderAll();
  }

  function setPuzzleStatus(t, pill) {
    $('#puzzle-status').innerHTML = `<span>${t}</span>${pill ? `<span class="pill">${pill}</span>` : ''}`;
  }

  function expectedPuzzleMove() {
    const pz = window.PUZZLES[state.pIndex];
    const sol = state.pSolution[state.pStep];
    return sol && state.pos.moveFromUci(sol) ? sol : null;
  }

  function renderPuzzleHint() {
    const pz = window.PUZZLES[state.pIndex];
    const el = $('#puzzle-hint');
    if (state.pSolved) {
      el.innerHTML = `<div class="hint-head">${state.pShownSolution ? '📖 Here’s how it goes' : state.pMistake ? '🎉 Solved, with a slip along the way' : '🎉 Solved, nice!'}</div>
        <div class="hint-reasons" style="padding:0">${esc(state.pSolvedText || '')}</div>`;
      return;
    }
    const nudge = NUDGE[pz.theme] || 'Look for checks, captures and threats, in that order.';
    const exp = expectedPuzzleMove();
    state.pHintUci = exp;
    let body = `<div class="hint-head">💡 Nudge</div><ul class="hint-reasons"><li>${esc(nudge)}</li>`;
    if (state.pHintLevel >= 1 && exp) {
      const pc = state.pos.board[C.sqFromName(exp.slice(0, 2))] & 7;
      body += `<li>Move your <b>${NAMES[pc]}</b> (highlighted).</li>`;
    }
    body += '</ul>';
    if (state.pHintLevel >= 2 && exp) {
      const remaining = pz.goal === 'mate' ? pz.n - Math.floor(state.pStep / 2) : null;
      const d = describeMove(state.pos, exp, remaining ? { score: MATE - (remaining * 2 - 1) } : {});
      body = `<div class="hint-head">💡 Play <span class="hint-move">${esc(d.san)}</span></div><ul class="hint-reasons">${d.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>`;
      const line = pvToSan(state.startFen, movesUci(), state.pSolution.slice(state.pStep), 5);
      if (line) body += `<div class="hint-line"><b>Solution line:</b> ${esc(line)}</div>`;
    }
    el.innerHTML = body;
    $('#p-hint-btn').textContent = state.pHintLevel === 0 ? '💡 Hint' : state.pHintLevel === 1 ? '💡 Show move' : '💡 Hint shown';
  }

  function flashSquare(sq, cls) {
    const el = boardEl.querySelector(`.sq[data-sq="${sq}"]`);
    if (!el) return;
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
  }

  function isCheckmate(pos) { return pos.inCheck() && pos.legalMoves().length === 0; }

  function puzzleUserMove(m, dragged) {
    const pz = window.PUZZLES[state.pIndex];
    const g = gen;
    const uci = state.pos.uci(m);
    const expected = state.pSolution[state.pStep];
    const movesLeft = pz.goal === 'mate' ? pz.n - Math.floor(state.pStep / 2) : 0;
    // decide correctness
    const test = state.pos.clone();
    test.make(m);
    let correct = uci === expected;
    if (!correct && pz.goal === 'mate') {
      if (isCheckmate(test)) correct = true;
      else if (state.pStep === 0) correct = pz.accept.includes(uci);
      else if (movesLeft - 1 <= 2) correct = localSearcher.defend(test, (movesLeft - 1) * 2);
    }
    // generated puzzles and your own mistakes: another move that's just as good also counts
    if (!correct && pz.goal === 'win' && pz.loose && state.pStep === 0) {
      const r = localSearcher.think(test, { timeMs: 220 });
      const mine = r ? -r.score : -MATE;
      correct = mine >= Math.min(pz.best, 700) - 60 && (pz.best < 150 || mine >= 120);
    }
    const before = state.pos.clone();
    applyMove(m);
    renderAll(dragged ? null : { from: mFrom(m), to: mTo(m) });
    if (!correct) {
      state.pMistake = true;
      if (!puzzleProgress[pz.id]) { puzzleProgress[pz.id] = 'failed'; savePuzzles(); }
      sfx.bad();
      flashSquare(mTo(m), 'flash-bad');
      const d = describeMove(before, uci, {});
      setPuzzleStatus(`${d.san} isn't it. Try again!`, 'oops');
      state.pBusy = true;
      setTimeout(() => {
        if (g !== gen) return;
        state.moves.pop();
        state.pos.unmake();
        const last = state.moves[state.moves.length - 1];
        state.lastMove = last ? [C.sqFromName(last.uci.slice(0, 2)), C.sqFromName(last.uci.slice(2, 4))] : null;
        state.pBusy = false;
        renderAll();
      }, 750);
      return;
    }
    flashSquare(mTo(m), 'flash-good');
    if (isCheckmate(state.pos) || (pz.goal === 'win' && state.pStep + 1 >= state.pSolution.length)) {
      return puzzleSolved(before, uci);
    }
    // opponent reply
    const followSolution = uci === expected;
    state.pStep += 1;
    state.pBusy = true;
    state.pHintLevel = 0;
    setPuzzleStatus('Correct! Keep going…', '✓');
    renderPuzzleHint();
    (async () => {
      let reply = followSolution ? state.pSolution[state.pStep] : null;
      if (!reply) {
        const r = await ask('think', state.startFen, movesUci(), { timeMs: 500 });
        reply = r && r.uci;
      }
      await new Promise((r) => setTimeout(r, 550));
      if (g !== gen) return;
      const rm = reply && state.pos.moveFromUci(reply);
      if (!rm) { puzzleSolved(before, uci); return; }
      applyMove(rm);
      state.pStep += 1;
      state.pBusy = false;
      if (!followSolution) {
        // we're off the stored line; recompute the remaining solution so hints still work
        const rest = localSearcher.mateMoves(state.pos.clone(), Math.max(1, movesLeft - 1)).map((x) => state.pos.uci(x));
        state.pSolution = state.pSolution.slice(0, state.pStep).concat(rest.length ? [rest[0]] : []);
      }
      setPuzzleStatus(`Your move. ${pz.goal === 'mate' ? `Mate in ${pz.n - Math.floor(state.pStep / 2)}.` : 'Finish the job.'}`);
      renderPuzzleHint();
      renderAll({ from: mFrom(rm), to: mTo(rm) });
    })();
  }

  function puzzleSolved(before, uci) {
    const pz = window.PUZZLES[state.pIndex];
    state.pSolved = true;
    state.pBusy = false;
    const d = describeMove(before, uci, {});
    state.pSolvedText = (d.mate ? `${d.san} is checkmate. ` : `${d.san}. `) + (d.mate ? '' : d.reasons[0] || '');
    state.pShownSolution = !!state.pRevealed;
    if (!state.pRevealed) puzzleProgress[pz.id] = 'solved';
    else if (puzzleProgress[pz.id] !== 'solved') puzzleProgress[pz.id] = 'failed';
    savePuzzles();
    if (state.pRevealed) sfx.move(); else sfx.good();
    if (!state.pRevealed) { bump('puzzles'); setTimeout(checkAchievements, 700); }
    renderPzSets();
    setPuzzleStatus(state.pRevealed ? 'That’s the solution. Hit Retry to play it yourself.' : 'Puzzle solved! 🎉', puzzleLabel(pz));
    state.pRevealed = false;
    renderPuzzleHint();
    renderPuzzleGrid();
    renderAll();
  }
  function savePuzzles() { localStorage.setItem('bb.puzzles', JSON.stringify(puzzleProgress)); }

  async function showSolution() {
    const pz = window.PUZZLES[state.pIndex];
    if (state.pSolved) return;
    const g = gen;
    state.pRevealed = true;
    state.pMistake = true;
    state.pBusy = true;
    while (g === gen && !state.pSolved) {
      const exp = expectedPuzzleMove();
      if (!exp) break;
      state.pHintUci = exp; state.pHintLevel = 2;
      renderPuzzleHint(); renderBoard();
      await new Promise((r) => setTimeout(r, 900));
      if (g !== gen) return;
      const before = state.pos.clone();
      const m = state.pos.moveFromUci(exp);
      applyMove(m);
      state.pHintLevel = 0;
      renderAll({ from: mFrom(m), to: mTo(m) });
      if (isCheckmate(state.pos) || state.pStep + 1 >= state.pSolution.length) { puzzleSolved(before, exp); return; }
      state.pStep++;
      await new Promise((r) => setTimeout(r, 700));
      if (g !== gen) return;
      const rm = state.pos.moveFromUci(state.pSolution[state.pStep]);
      if (!rm) break;
      applyMove(rm);
      state.pStep++;
      renderAll({ from: mFrom(rm), to: mTo(rm) });
      await new Promise((r) => setTimeout(r, 700));
    }
    state.pBusy = false;
  }

  // ======================================================================
  // Views & wiring
  // ======================================================================
  function renderAll(anim) {
    document.documentElement.dataset.board = settings.boardTheme;
    renderBoard(anim);
    renderStrips();
    renderEval();
    renderMoveList();
  }

  function switchView(v) {
    const prev = state.view;
    if (prev === 'review') rvLeave();
    if (prev === 'openings') opLeave();
    if (prev === 'train') trLeave();
    state.view = v;
    $$('.tab').forEach((t) => t.classList.toggle('active', t.dataset.view === v));
    $('#bot-picker').classList.toggle('hidden', v !== 'play' || state.inGame);
    $('#game-card').classList.toggle('hidden', v !== 'play' || !state.inGame);
    $('#puzzle-card').classList.toggle('hidden', v !== 'puzzles');
    $('#review-card').classList.toggle('hidden', v !== 'review');
    $('#openings-card').classList.toggle('hidden', v !== 'openings');
    $('#train-card').classList.toggle('hidden', v !== 'train');
    $('#coach-card').classList.toggle('hidden', v !== 'coach');
    hideOverlay();
    $('#evalbar').style.visibility = ['puzzles', 'openings', 'train', 'coach'].includes(v) ? 'hidden' : '';
    state.premove = null; state.selected = -1;
    state.drawings = { arrows: [], circles: [] };
    if (prev === 'play' && v !== 'play') {
      // pause the current game (and its clocks) so it can be resumed later
      gen++; resetWorker();
      clockPause();
      state.savedGame = state.inGame && !state.over ? {
        startFen: state.startFen, moves: state.moves.slice(), player: state.player, manualFlip: state.manualFlip,
        evalWhite: state.evalWhite, feedback: state.feedback, feedbackHtml: $('#feedback').innerHTML, clock: state.clock,
      } : null;
      state.clock = null;
      if (state.savedGame) toast('Game paused. It’ll be waiting on the Play tab.');
      state.inGame = false; state.over = null; state.thinking = false;
    }
    if (v === 'puzzles') {
      pzEnter();
    } else if (v === 'train') {
      trEnter();
    } else if (v === 'coach') {
      coachEnter();
    } else if (v === 'review') {
      rvEnter();
    } else if (v === 'openings') {
      opEnter();
    } else if (state.savedGame) {
      resumeGame(state.savedGame);
      state.savedGame = null;
    } else {
      showPicker();
    }
  }

  function resumeGame(sg) {
    gen++; resetWorker();
    Object.assign(state, { startFen: sg.startFen, moves: sg.moves, player: sg.player, manualFlip: sg.manualFlip, evalWhite: sg.evalWhite, feedback: sg.feedback, clock: sg.clock });
    state.pos = new Position(sg.startFen);
    for (const mv of state.moves) state.pos.make(state.pos.moveFromUci(mv.uci));
    state.lastMove = lastMoveSquares();
    state.inGame = true; state.over = null; state.thinking = false; state.selected = -1; state.hint = null;
    clockStart(state.pos.turn);
    $('#bot-picker').classList.add('hidden');
    $('#game-card').classList.remove('hidden');
    $('#feedback').innerHTML = sg.feedbackHtml;
    renderAll();
    toast('Welcome back. Your game is right where you left it.');
    onPlayerTurnIfNeeded();
  }

  $$('.tab').forEach((t) => t.addEventListener('click', () => { if (t.dataset.view !== state.view) switchView(t.dataset.view); }));
  $$('#color-seg button').forEach((b) => b.addEventListener('click', () => {
    state.colorChoice = b.dataset.color;
    $$('#color-seg button').forEach((x) => x.classList.toggle('active', x === b));
    if (!state.inGame) { state.player = state.colorChoice === 'b' ? BLACK : WHITE; renderAll(); }
  }));
  $('#start-btn').addEventListener('click', startGame);
  $('#undo-btn').addEventListener('click', takeback);
  $('#flip-btn').addEventListener('click', () => { state.manualFlip = !state.manualFlip; renderAll(); });
  $('#resign-btn').addEventListener('click', resign);
  $('#draw-btn').addEventListener('click', offerDraw);
  function setHints(on) {
    settings.autoHint = on;
    state.hintVisible = on;
    saveSettings();
    $('#hint-switch').checked = on;
    if (state.inGame && !state.over) renderHint(state.thinking ? 'waiting' : state.hint ? undefined : 'loading');
    renderBoard();
    toast(on ? 'Hints on 💡' : 'Hints off', 1000);
  }
  $('#hint-switch').addEventListener('change', (e) => setHints(e.target.checked));
  $$('#tc-grid button').forEach((b) => {
    b.classList.toggle('active', b.dataset.tc === state.tc.join(','));
    b.addEventListener('click', () => {
      state.tc = b.dataset.tc.split(',').map(Number);
      localStorage.setItem('bb.tc', b.dataset.tc);
      $$('#tc-grid button').forEach((x) => x.classList.toggle('active', x === b));
    });
  });
  $('#p-hint-btn').addEventListener('click', () => {
    if (state.pSolved) return;
    state.pHintLevel = Math.min(2, state.pHintLevel + 1);
    if (state.pHintLevel === 2) { state.pMistake = true; }
    renderPuzzleHint(); renderBoard();
  });
  $('#p-retry-btn').addEventListener('click', () => loadPuzzle(state.pIndex));
  $('#p-next-btn').addEventListener('click', () => {
    // jump to next unsolved puzzle if there is one
    const n = window.PUZZLES.length;
    for (let k = 1; k <= n; k++) {
      const i = (state.pIndex + k) % n;
      if (puzzleProgress[window.PUZZLES[i].id] !== 'solved') { loadPuzzle(i); return; }
    }
    loadPuzzle(state.pIndex + 1);
  });
  $('#p-solution-btn').addEventListener('click', showSolution);

  document.addEventListener('keydown', (e) => {
    if (e.target.matches('input, textarea, select')) return;
    if (e.key === 'f') { state.manualFlip = !state.manualFlip; renderAll(); }
    if (e.key === 'h' && state.view === 'play') setHints(!settings.autoHint);
    if (e.key === 'v' && !e.ctrlKey && !e.metaKey) toggleVideo();
    if (state.view === 'review' && rvKey(e.key)) e.preventDefault();
    if (state.view === 'openings' && opKey(e.key)) e.preventDefault();
    if (e.key === 'Escape') { state.selected = -1; state.premove = null; $('#promo').classList.add('hidden'); clearDrawings(); renderBoard(); }
  });
  window.addEventListener('resize', () => renderBoard());

  // ---------------------------------------------------------------- settings dialog
  const dlg = $('#settings');
  $('#settings-btn').addEventListener('click', () => {
    $('#set-autohint').checked = settings.autoHint;
    $('#set-feedback').checked = settings.feedback;
    $('#set-sound').checked = settings.sound;
    $('#set-coords').checked = settings.coords;
    $('#set-hinttime').value = String(settings.hintTime);
    $$('#swatches button').forEach((b) => b.classList.toggle('active', b.dataset.theme === settings.boardTheme));
    window.BBSpotify && window.BBSpotify.fillSettings();
    dlg.showModal();
  });
  const bindSetting = (id, key, parse) => $(id).addEventListener('change', (e) => {
    settings[key] = parse ? parse(e.target) : e.target.checked;
    saveSettings();
    if (key === 'autoHint') { setHints(settings.autoHint); return; }
    renderAll();
  });
  bindSetting('#set-autohint', 'autoHint');
  bindSetting('#set-feedback', 'feedback');
  bindSetting('#set-sound', 'sound');
  bindSetting('#set-coords', 'coords');
  bindSetting('#set-hinttime', 'hintTime', (t) => Number(t.value));
  $$('#swatches button').forEach((b) => b.addEventListener('click', () => {
    settings.boardTheme = b.dataset.theme; saveSettings();
    $$('#swatches button').forEach((x) => x.classList.toggle('active', x === b));
    renderAll();
  }));

  // ======================================================================
  // Coach Blue: a little offline chat coach built on the engine + move explanations
  // ======================================================================
  const chatEl = $('#chat');
  const Q_EMOJI = Object.fromEntries(Object.entries(QUAL).map(([k, v]) => [k, v.emoji]));
  const PATTERN = {
    [P]: 'Pawns move straight forward (two squares on their first move) and capture diagonally.',
    [N]: 'Knights jump in an L: two squares one way, then one to the side.',
    [B]: 'Bishops slide diagonally.',
    [R]: 'Rooks slide in straight lines along ranks and files.',
    [Q]: 'The queen slides in straight lines and diagonals.',
    [K]: 'The king steps one square in any direction (or castles).',
  };
  function chatAdd(cls, html) {
    const d = document.createElement('div');
    d.className = 'msg ' + cls;
    d.innerHTML = html;
    chatEl.appendChild(d);
    while (chatEl.children.length > 60) chatEl.firstChild.remove();
    chatEl.scrollTop = chatEl.scrollHeight;
    return d;
  }
  async function coachReply(work) {
    const typing = chatAdd('coach typing', '<i></i><i></i><i></i>');
    let html;
    try { html = await work(); } catch (e) { console.error(e); html = 'Oops, I got a bit confused there. Try again?'; }
    await new Promise((r) => setTimeout(r, 250));
    // the reply replaces its own typing bubble, so answers stay next to their questions
    if (!html) { typing.remove(); return; }
    typing.className = 'msg coach';
    typing.innerHTML = html;
    chatEl.scrollTop = chatEl.scrollHeight;
  }
  const whoIs = (side) => (side === state.player ? 'you' : state.view === 'play' ? state.bot.name : sideName(side));
  const article = (w) => (/^[aeiou]/i.test(w) ? 'an' : 'a');
  const sqList = (pos, arr) => arr.map((s) => `${NAMES[pos.board[s] & 7]} ${sqName(s)}`).join(', ');
  const theirs = (t) => lowerFirst(t).replace(/\byour opponent's\b/gi, '\u0002').replace(/\byour opponent\b/gi, '\u0001')
    .replace(/\byour\b/g, 'their').replace(/\bYour\b/g, 'Their').replace(/\byou\b/g, 'they').replace(/\u0002/g, 'your').replace(/\u0001/g, 'you');
  const hintsAllowed = () => (state.view === 'play' && settings.autoHint) || state.view === 'review';

  // Engine search after a move, but answers directly when that move ends the game (mate/stalemate/draw).
  function thinkAfter(fen, moves, timeMs) {
    const p = new Position(fen);
    for (const u of moves) p.make(p.moveFromUci(u));
    const over = p.gameOver();
    if (over) return Promise.resolve({ score: over.reason === 'checkmate' ? -MATE : 0, uci: null, pv: [] });
    return ask('think', fen, moves, { timeMs });
  }
  async function currentBest() {
    if (state.view === 'play' && state.analysisPly === state.moves.length && state.analysisPromise) {
      const r = await state.analysisPromise;
      if (r) return r;
    }
    return ask('think', state.startFen, movesUci(), { timeMs: 700 });
  }
  function legalOptionsText(pos, from) {
    const dests = [...new Set(pos.legalMoves().filter((m) => mFrom(m) === from).map((m) => sqName(mTo(m))))];
    return dests.length ? `From ${sqName(from)} it can go to ${dests.join(', ')}.` : 'Right now it has no legal moves.';
  }
  function whyNoCastle(pos, k, short) {
    const side = pos.board[k] & 8, them = side ^ 8;
    const right = side === WHITE ? (short ? 1 : 2) : (short ? 4 : 8);
    const wing = short ? 'kingside' : 'queenside';
    if ((k & 7) !== 4 || !(pos.castle & right)) return `Castling ${wing} isn’t allowed anymore: the king or that rook has already moved.`;
    const between = short ? [k + 1, k + 2] : [k - 1, k - 2, k - 3];
    const blockers = between.filter((x) => pos.board[x]);
    if (blockers.length) return `To castle ${wing}, the ${pieceList(blockers.map((x) => ({ sq: x, type: pos.board[x] & 7 })))} ${blockers.length > 1 ? 'have' : 'has'} to get out of the way first.`;
    if (pos.attackers(k, them).length) return 'You can’t castle while your king is in check.';
    const hot = [k + (short ? 1 : -1), k + (short ? 2 : -2)].find((x) => pos.attackers(x, them).length);
    if (hot !== undefined) return `The king can’t castle through or into check, and ${sqName(hot)} is attacked.`;
    return `Castling ${wing} isn’t possible right now.`;
  }
  function whyIllegal(pos, from, to) {
    const p = pos.board[from], t = p & 7, name = NAMES[t], target = pos.board[to];
    if (target && (target & 8) === (p & 8)) return `A piece can't land on its own ${NAMES[target & 7]}.`;
    if (!premoveTargets(from, pos).includes(to)) return `The ${name} can't move like that. ${PATTERN[t]}`;
    if (t === P && (to & 7) !== (from & 7)) return 'Pawns only move diagonally when they capture something there.';
    if (t === K && Math.abs((to & 7) - (from & 7)) === 2) return whyNoCastle(pos, from, to > from);
    if (pos.pseudo(false).some((m) => mFrom(m) === from && mTo(m) === to)) {
      return pos.inCheck() ? 'It doesn’t get the king out of check, so it isn’t allowed.' : `The ${name} is pinned: moving it would leave the king in check.`;
    }
    if (t === P) return 'Something is blocking the pawn.';
    return `Something is in the way between ${sqName(from)} and ${sqName(to)}.`;
  }
  function isOutpost(pos, sq, side) {
    const r = sq >> 4, f = sq & 7, rel = side === WHITE ? r : 7 - r;
    if (rel < 3 || rel > 5 || f === 0 || f === 7) return false;
    const enemyPawn = P | (side ^ 8);
    for (const ff of [f - 1, f + 1]) {
      for (let rr = 0; rr < 8; rr++) {
        const ahead = side === WHITE ? rr > r : rr < r;
        if (ahead && pos.board[rr * 16 + ff] === enemyPawn) return false;
      }
    }
    return true;
  }
  function kingShield(pos, side) {
    const k = pos.kings[side ? 1 : 0], dir = side === WHITE ? 16 : -16;
    let n = 0;
    for (const d of [dir - 1, dir, dir + 1, 2 * dir - 1, 2 * dir, 2 * dir + 1]) {
      const x = k + d;
      if (!(x & 0x88) && pos.board[x] === (P | side)) n++;
    }
    return n;
  }
  function squareReport(pos, sq) {
    const p = pos.board[sq], n = sqName(sq), me = state.player, them = me ^ 8;
    if (p) {
      const side = p & 8, t = p & 7;
      const def = pos.attackers(sq, side), att = pos.attackers(sq, side ^ 8);
      const whose = side === me ? 'Your' : 'Their';
      if (t === K) {
        const shield = kingShield(pos, side);
        return `${whose} king on ${n} ${att.length ? `is in check from the ${sqList(pos, att)}!` : 'is not in check.'} It has ${shield} pawn${shield === 1 ? '' : 's'} sheltering it${shield >= 2 ? ', which is pretty cozy' : shield === 0 ? ', so it’s a bit exposed' : ''}.`;
      }
      let s = `${whose} ${NAMES[t]} on ${n} is attacked ${att.length ? `by ${att.length} (${sqList(pos, att)})` : 'by nothing'} and defended ${def.length ? `by ${def.length} (${sqList(pos, def)})` : 'by nothing'}.`;
      if (hanging(pos, side).some((h) => h.sq === sq)) {
        s += side === me ? ' ⚠️ It’s in danger and can be won. Move it, defend it, or create a bigger threat.' : ' 🎯 It’s loose: you may be able to win it!';
      } else if (att.length) s += ' It’s attacked, but safely defended for now.';
      else s += ' It’s safe right now.';
      return s;
    }
    const mine = pos.attackers(sq, me), theirs = pos.attackers(sq, them);
    let s = `${n} is empty. You control it with ${mine.length ? `${mine.length} (${sqList(pos, mine)})` : 'nothing'}; your opponent with ${theirs.length ? `${theirs.length} (${sqList(pos, theirs)})` : 'nothing'}.`;
    if (mine.length > theirs.length) s += ' You’d win a fight over this square.';
    else if (theirs.length > mine.length) s += ' Your opponent controls it, so a piece placed there could get captured.';
    else if (mine.length) s += ' It’s evenly contested.';
    if (isOutpost(pos, sq, me) && mine.some((a) => (pos.board[a] & 7) === P)) s += ' 🐴 It would make a great outpost for a knight: no enemy pawn can ever chase it away.';
    return s;
  }

  async function analyzeMove(pos, m, base, fen0, g) {
    const uci = pos.uci(m), ply = base.length;
    const known = state.view === 'play' && state.analysisPly === ply && state.analysisPromise && fen0 === state.startFen ? await state.analysisPromise : null;
    const [best, after] = await Promise.all([known || ask('think', fen0, base, { timeMs: 600 }), thinkAfter(fen0, base.concat(uci), 500)]);
    if (!best || !after) return 'Hmm, the position changed before I finished thinking. Draw it again?';
    const fb = rateMove(pos, uci, best, after, ply);
    const forWho = pos.turn === state.player ? '' : ` for ${whoIs(pos.turn)}`;
    if (!hintsAllowed() && pos.turn === state.player) fb.text = fb.text.replace(/\s*Better was [^:]+:[^.]*\./, '').replace(/ starting with [^!.]+/, ''); // no spoilers
    let html = `${Q_EMOJI[fb.q]} <b>${esc(fb.san)}</b> would be ${article(fb.label)} <span class="badge q-${fb.q}">${fb.label}</span> move${esc(forWho)}. ${esc(fb.text)}`;
    if (best.uci !== uci && !/Better was/.test(fb.text)) {
      if (hintsAllowed() || pos.turn !== state.player) {
        const bd = describeMove(pos, best.uci, { score: best.score });
        html += `<div class="sub">My pick: <b>${esc(bd.san)}</b> (${scoreText(best.score)}). ${esc(bd.reasons[0] || '')}</div>`;
      } else html += `<div class="sub">${state.view === 'puzzles' ? 'No spoilers! There’s something stronger here. Keep looking, or tap “Best move?” if you’re stuck.' : 'Hints are off, so I’ll keep my own pick a secret. Ask “Best move?” if you want it.'}</div>`;
    }
    if (g !== gen || ply !== state.moves.length) html += '<div class="sub">(That was about the position when you asked.)</div>';
    return html;
  }

  async function analyzeThreat(pos, m, g) {
    const side = pos.turn; // pos here is the "null move" position: the drawn piece's side is to move
    const uci = pos.uci(m);
    const d = describeMove(pos, uci, {});
    const fen = pos.fen();
    const [theirBest, after, cur] = await Promise.all([
      ask('think', fen, [], { timeMs: 350 }), thinkAfter(fen, [uci], 400), currentBest(),
    ]);
    if (!theirBest || !after || !cur || g !== gen) return 'Hmm, I lost my train of thought. Try drawing it again?';
    const ideaScore = -after.score; // for `side`, after their idea
    const realSideToMove = side ^ 8;
    const baseline = state.pos.turn === realSideToMove ? -cur.score : cur.score; // current eval for `side`
    const gain = toCp(ideaScore) - toCp(baseline);
    let verdict;
    if (ideaScore > MATE - 1000) verdict = '⚠️ That’s a <b>checkmate threat</b>!';
    else if (gain > 150) verdict = `⚠️ That’s a real threat, worth about ${(gain / 100).toFixed(1)} pawns.`;
    else if (gain > 50) verdict = '🤔 That’s a decent idea, but not a disaster.';
    else verdict = '🙂 Not much of a threat: it doesn’t gain anything special.';
    const who = whoIs(side);
    let html = who === 'you'
      ? `Next turn, <b>${esc(d.san)}</b> would ${esc(lowerFirst(d.reasons[0] || 'be playable.'))} ${verdict.replace('threat', 'idea')}`
      : `If ${esc(who)} got to play <b>${esc(d.san)}</b>, it would ${esc(theirs(d.reasons[0] || 'be playable.'))} ${verdict}`;
    if (who !== 'you' && theirBest.uci !== uci) {
      const tb = describeMove(pos, theirBest.uci, {});
      html += `<div class="sub">Their most dangerous idea is actually <b>${esc(tb.san)}</b>: ${esc(theirs(tb.reasons[0] || ''))}</div>`;
    }
    if (who !== 'you' && gain > 50 && state.pos.turn === state.player) {
      if (hintsAllowed()) {
        const bd = describeMove(state.pos, cur.uci, { score: cur.score });
        html += `<div class="sub">To handle it, I’d look at <b>${esc(bd.san)}</b>.</div>`;
      } else html += '<div class="sub">Look for a move that defends against it, or a stronger threat of your own.</div>';
    }
    return html;
  }

  async function analyzeIdea(from, to) {
    const pos = state.pos.clone(), base = movesUci(), fen0 = state.startFen, g = gen;
    const castleTo = castleTarget(pos, from, to); // an arrow from the king to its rook means castling
    const castling = castleTo !== to;
    to = castleTo;
    const p = pos.board[from];
    if (!p) return `There’s no piece on ${sqName(from)}. Planning a route? Here’s the scoop on ${sqName(to)}: ${esc(squareReport(pos, to))}`;
    const side = p & 8;
    if (side === pos.turn) {
      const opts = pos.legalMoves().filter((m) => mFrom(m) === from && mTo(m) === to);
      if (!opts.length && castling) return `🚫 You can’t castle that way yet. ${esc(whyNoCastle(pos, from, to > from))}`;
      if (!opts.length) return `🚫 That’s not a legal move. ${esc(whyIllegal(pos, from, to))} ${esc(legalOptionsText(pos, from))}`;
      const m = opts.find((x) => !(mFlags(x) & F_PROMO) || mPromo(x) === Q) || opts[0];
      return analyzeMove(pos, m, base, fen0, g);
    }
    if (pos.inCheck()) return 'The side to move is in check right now, so that has to be dealt with before any other plans.';
    const np = pos.clone();
    np.makeNull();
    const opts = np.legalMoves().filter((m) => mFrom(m) === from && mTo(m) === to);
    if (!opts.length) return `🚫 Even on ${sideName(side)}’s turn, that wouldn’t be legal. ${esc(whyIllegal(np, from, to))}`;
    const m = opts.find((x) => !(mFlags(x) & F_PROMO) || mPromo(x) === Q) || opts[0];
    return analyzeThreat(np, m, g);
  }

  function coachOnDrawing(from, to) {
    if (from === to) {
      chatAdd('me', `⭕ What about ${sqName(from)}?`);
      const pos = state.pos.clone();
      coachReply(async () => esc(squareReport(pos, from)));
      return;
    }
    const p = state.pos.board[from];
    chatAdd('me', `✏️ ${p ? cap(NAMES[p & 7]) + ' ' : ''}${sqName(from)} → ${sqName(to)}?`);
    coachReply(() => analyzeIdea(from, to));
  }

  // ---------------------------------------------------------------- typed questions
  function findMoveInText(text, pos) {
    const tokens = text.replace(/[!?+#,.;:()"“”]/g, ' ').split(/\s+/).filter(Boolean);
    const positions = [pos];
    if (!pos.inCheck()) { const np = pos.clone(); np.makeNull(); positions.push(np); }
    for (const tok of tokens) {
      let cands = [tok];
      if (/^0-0(-0)?$/.test(tok) || /^o-o(-o)?$/i.test(tok)) cands = [tok.toUpperCase().replace(/0/g, 'O')];
      else if (/^castl/i.test(tok)) cands = ['O-O', 'O-O-O'];
      else if (/^[nbrqk][a-h1-8x]/.test(tok) && tok.length >= 3) cands.push(tok[0].toUpperCase() + tok.slice(1));
      if (!/^([KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](=?[QRBNqrbn])?|O-O(-O)?|[a-h][1-8][a-h][1-8][qrbn]?)$/.test(cands[cands.length - 1]) && !/^O-O/.test(cands[0])) continue;
      for (const sp of positions) {
        const legal = sp.legalMoves();
        for (const c of cands) {
          if (/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(c)) { const m = sp.moveFromUci(c); if (m) return { from: mFrom(m), to: mTo(m) }; continue; }
          for (const m of legal) {
            const san = sp.san(m, legal).replace(/[+#]/g, '');
            if (san === c || san.replace('x', '') === c.replace('x', '') || san.replace('=', '') === c.replace('=', '')) return { from: mFrom(m), to: mTo(m) };
          }
        }
      }
    }
    const wanted = tokens.find((t) => /^([KQRBNkqrbn][a-h]?[1-8]?x?[a-h][1-8]|[0Oo]-[0Oo](-[0Oo])?|castl\w*)$/.test(t));
    return wanted ? { missing: wanted } : null;
  }

  async function threatAnswer() {
    const pos = state.pos.clone(), me = state.player;
    const tp = pos.clone();
    if (tp.turn === me) {
      if (tp.inCheck()) return `You’re in check from the ${esc(sqList(tp, tp.attackers(tp.kings[me ? 1 : 0], me ^ 8)))}! Deal with that first.`;
      tp.makeNull();
    }
    const parts = [];
    const mate = mateInOne(tp.clone());
    if (mate) parts.push(`⚠️ <b>They threaten checkmate with ${esc(mate)}!</b>`);
    const h = hanging(pos, me);
    if (h.length) parts.push(`⚠️ Your ${esc(pieceList(h))} ${h.length > 1 ? 'are' : 'is'} under attack and not safely defended.`);
    const r = await ask('think', tp.fen(), [], { timeMs: 500 });
    if (r && !mate) {
      const d = describeMove(tp, r.uci, { score: r.score });
      const scary = h.length || /Wins|Forks|checkmate|Pins|Skewers|Attacks/.test(d.reasons.join(' '));
      parts.push(scary
        ? `If they could move right now, they’d play <b>${esc(d.san)}</b>: ${esc(theirs(d.reasons[0] || ''))}`
        : `🙂 Nothing scary right now. Their best idea is just <b>${esc(d.san)}</b> (${esc(theirs(d.reasons[0] || 'a quiet move'))}).`);
    }
    return parts.join(' ') || '🙂 I don’t see any threats right now.';
  }
  async function bestAnswer() {
    if (state.view === 'play' && state.inGame && !state.over && state.pos.turn !== state.player) return `It’s ${esc(state.bot.name)}’s move right now. Ask me again on your turn!`;
    const pos = state.pos.clone();
    const r = await currentBest();
    if (!r) return 'Give me a second and ask again?';
    const d = describeMove(pos, r.uci, { score: r.score });
    const line = pvToSan(state.startFen, movesUci(), r.pv || [], 5);
    const from = C.sqFromName(r.uci.slice(0, 2)), to = C.sqFromName(r.uci.slice(2, 4));
    if (pos.fen() === state.pos.fen()) { state.drawings.arrows.push({ from, to, color: DRAW_COLORS.shift }); renderArrows(); }
    return `I’d play <b>${esc(d.san)}</b> (${scoreText(r.score)}). ${d.reasons.map(esc).join(' ')}${line ? `<div class="sub">Likely line: ${esc(line)}</div>` : ''}`;
  }
  function lastAnswer() {
    const last = [...state.moves].reverse().find((m) => m.color === state.player);
    if (!last) return 'You haven’t made a move yet. Go for it! 🙂';
    if (state.view === 'puzzles') return 'In puzzles I check every move as you play it. Green flash = correct!';
    if (!last.feedback) return `I’m still looking at ${esc(last.san)}. Ask me again in a second.`;
    const f = last.feedback;
    return `${Q_EMOJI[f.q]} Your last move <b>${esc(last.san)}</b> was <span class="badge q-${f.q}">${f.label}</span>. ${esc(f.text)}`;
  }
  async function evalAnswer() {
    const pos = state.pos.clone();
    const r = await currentBest();
    if (!r) return 'Give me a second and ask again?';
    const sc = pos.turn === state.player ? r.score : -r.score;
    const md = materialDiff(state.player);
    const mat = md > 0 ? `You’re up ${md} point${md > 1 ? 's' : ''} of material.` : md < 0 ? `You’re down ${-md} point${md < -1 ? 's' : ''} of material.` : 'Material is even.';
    return `📊 ${esc(cap(evalWords(sc)))} (${scoreText(sc)} from your side). ${mat}`;
  }
  function planAnswer() {
    const pos = state.pos.clone(), me = state.player, tips = [];
    let pieces = 0, undeveloped = 0;
    eachPiece(pos, (s, p) => {
      const t = p & 7;
      if (t !== P && t !== K) pieces++;
      if ((p & 8) === me && (t === N || t === B) && homeRank(s, me)) undeveloped++;
    });
    const k = pos.kings[me ? 1 : 0];
    const castled = homeRank(k, me) && ((k & 7) >= 6 || (k & 7) <= 2);
    const rights = me === WHITE ? pos.castle & 3 : pos.castle & 12;
    if (pieces <= 6) {
      tips.push('It’s an endgame: bring your king toward the center. It’s a fighter now.');
      const passed = [];
      eachPiece(pos, (s, p) => { if (p === (P | me) && isPassed(pos, s, me)) passed.push(s); });
      if (passed.length) tips.push(`Push your passed pawn on ${sqName(passed[0])} and escort it with your king or a rook.`);
      tips.push('Rooks are strongest behind passed pawns, and trades help the side that’s ahead.');
    } else if (pos.fullmove <= 12) {
      if (undeveloped) tips.push(`Develop your pieces: ${undeveloped} knight${undeveloped > 1 ? 's/bishops are' : ' or bishop is'} still at home.`);
      if (!castled && rights) tips.push('Castle soon to get your king safe and connect your rooks.');
      tips.push('Fight for the center (d4, e4, d5, e5) with pawns and pieces.');
      tips.push('Try not to move the same piece twice or bring your queen out too early.');
    } else {
      const loose = hanging(pos, me ^ 8);
      if (loose.length) tips.push(`Their ${pieceList(loose)} looks loose. See if you can win it.`);
      const mp = pos.clone();
      if (mp.turn !== me && !mp.inCheck()) mp.makeNull();
      if (mp.turn === me) {
        const mob = new Map();
        for (const m of mp.pseudo(false)) mob.set(mFrom(m), (mob.get(mFrom(m)) || 0) + 1);
        let worst = -1, worstN = 99;
        eachPiece(mp, (s, p) => { const t = p & 7; if ((p & 8) === me && t !== P && t !== K && (mob.get(s) || 0) < worstN) { worst = s; worstN = mob.get(s) || 0; } });
        if (worst >= 0 && worstN <= 3) tips.push(`Your ${NAMES[mp.board[worst] & 7]} on ${sqName(worst)} isn’t doing much. Find it a better square.`);
      }
      let rookBlocked = false, openFile = -1;
      eachPiece(pos, (s, p) => { if (p === (R | me) && fileInfo(pos, s & 7, me).own) rookBlocked = true; });
      for (let f = 0; f < 8 && openFile < 0; f++) if (!fileInfo(pos, f, me).own) openFile = f;
      if (rookBlocked && openFile >= 0) tips.push(`Rooks love open files: try putting one on the ${'abcdefgh'[openFile]}-file.`);
      if (!castled && homeRank(k, me) && (k & 7) >= 3 && (k & 7) <= 5) tips.push('Your king is still in the center. Think about its safety.');
      tips.push('Every move, check: checks, captures and threats, for both sides.');
    }
    return `🗺️ Here’s a plan:<ul style="margin:6px 0 0;padding-left:18px">${tips.slice(0, 4).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`;
  }
  // "Why did the bot play that?": explains an opponent move (the last one, or one named by its SAN).
  async function whyAnswer(sanWanted) {
    const opp = state.player ^ 8;
    let idx = -1;
    for (let i = state.moves.length - 1; i >= 0; i--) {
      const mv = state.moves[i];
      if (mv.color !== opp) continue;
      if (!sanWanted || mv.san.replace(/[+#]/g, '').toLowerCase() === sanWanted.replace(/[+#]/g, '').toLowerCase()) { idx = i; break; }
    }
    const who = state.view === 'play' ? state.bot.name : 'Your opponent';
    if (idx < 0) {
      if (sanWanted) return `I can’t find a move ${esc(sanWanted)} by ${esc(who)} in this game. Ask about one of their moves, or just “why did they play that?”`;
      return state.view === 'play' && !state.inGame
        ? 'Start a game first, then ask me about any move the bot makes!'
        : `${esc(who)} hasn’t moved yet. Once they do, ask me why!`;
    }
    const fen0 = state.startFen, all = state.moves.map((x) => x.uci);
    const before = new Position(fen0);
    for (let i = 0; i < idx; i++) before.make(before.moveFromUci(all[i]));
    const mv = state.moves[idx], prev = state.moves[idx - 1], g = gen, plyNow = state.moves.length;
    const d = describeMove(before, mv.uci, { prevUci: prev && prev.uci, prevWasCapture: prev && prev.capture });
    const [best, after] = await Promise.all([ask('think', fen0, all.slice(0, idx), { timeMs: 500 }), thinkAfter(fen0, all.slice(0, idx + 1), 450)]);
    const moveNo = before.fullmove;
    let html = `${state.view === 'play' ? state.bot.emoji : '🎯'} <b>${esc(who)}</b> played <b>${esc(mv.san)}</b>${idx < plyNow - 1 ? ` (move ${moveNo})` : ''}. Here’s the idea: ${d.reasons.map((r) => esc(cap(theirs(r)))).join(' ')}`;
    if (best && after) {
      const fb = rateMove(before, mv.uci, best, after, idx);
      if (['best', 'excellent', 'good', 'book'].includes(fb.q)) {
        html += `<div class="sub">${Q_EMOJI[fb.q]} Verdict: a <span class="badge q-${fb.q}">${fb.label}</span> move. ${fb.q === 'good' ? 'Reasonable, if not perfect.' : 'Nothing wrong with it.'}</div>`;
      } else {
        html += `<div class="sub">${Q_EMOJI[fb.q]} Verdict: actually ${article(fb.label)} <span class="badge q-${fb.q}">${fb.label}</span>!`;
        if (state.view === 'play' && state.bot.rating <= 1500) html += ` ${esc(state.bot.name)} is still learning, so it sometimes slips on purpose.`;
        const punish = after.uci && idx === plyNow - 1 && state.pos.turn === state.player;
        if (punish && hintsAllowed()) {
          const pd = describeMove(state.pos, after.uci, { score: after.score });
          html += ` You can punish it with <b>${esc(pd.san)}</b>: ${esc(lowerFirst(pd.reasons[0] || 'it wins the advantage.'))}`;
        } else if (punish) html += ' There’s a way to take advantage. See if you can find it, or tap “Best move?”.';
        html += '</div>';
      }
    }
    // what it threatens now (only for the latest move, from the current position)
    if (idx === plyNow - 1 && g === gen && state.pos.turn === state.player) {
      const tp = state.pos.clone();
      const loose = hanging(tp, state.player);
      let mate = null;
      if (!tp.inCheck()) { tp.makeNull(); mate = mateInOne(tp); }
      if (mate) html += `<div class="sub">⚠️ Careful: it now threatens checkmate with <b>${esc(mate)}</b>!</div>`;
      else if (loose.length) html += `<div class="sub">⚠️ Heads up: your ${esc(pieceList(loose))} ${loose.length > 1 ? 'are' : 'is'} under attack now.</div>`;
    }
    return html;
  }

  const HELP = 'Here’s how I work: <b>right-click and drag</b> on the board to draw an arrow, and I’ll rate that move and explain why. <b>Right-click a square</b> to circle it and I’ll tell you who controls it. You can also type a move like <b>Nf3</b> or <b>e2e4</b>, ask <b>“why did they play that?”</b>, or tap a button below.';

  async function coachQuestion(text) {
    const t = text.toLowerCase().trim();
    if (/\bwhy\b/.test(t) && !/\bwhy not\b/.test(t)) {
      const oppSans = state.moves.filter((x) => x.color !== state.player).map((x) => x.san.replace(/[+#]/g, ''));
      const named = text.replace(/[!?+#,.;:()"“”]/g, ' ').split(/\s+/).find((w) => oppSans.some((sn) => sn.toLowerCase() === w.toLowerCase()));
      const aboutBot = /\b(bot|they|them|their|opponent|he|she|it|that)\b/.test(t) || (state.view === 'play' && t.includes(state.bot.name.toLowerCase()));
      if (named || (aboutBot && !/\b(my|i)\b/.test(t))) return whyAnswer(named);
    }
    const mv = findMoveInText(text, state.pos.clone());
    if (mv && mv.missing) {
      const pos = state.pos, k = pos.kings[pos.turn ? 1 : 0];
      if (/^(castl|[0Oo]-)/.test(mv.missing)) {
        const long = /-[0Oo]-/.test(mv.missing) || /queen|long/i.test(text);
        return `🚫 Not yet! ${esc(whyNoCastle(pos, k, !long))}`;
      }
      return `🚫 I can\u2019t find a legal move “${esc(mv.missing)}” for either side right now. Maybe something is in the way, or there\u2019s no such piece that can get there. Try drawing it as an arrow and I\u2019ll explain.`;
    }
    if (mv) {
      if (!state.drawings.arrows.some((a) => a.from === mv.from && a.to === mv.to)) { state.drawings.arrows.push({ from: mv.from, to: mv.to, color: DRAW_COLORS.normal }); renderArrows(); }
      return analyzeIdea(mv.from, mv.to);
    }
    if (/threat|danger|threaten|worr|attack/.test(t)) return threatAnswer();
    if (/best|should i|what (move|do|to play)|hint|suggest|recommend/.test(t)) return bestAnswer();
    if (/last|previous|my move|why was|mistake|blunder/.test(t)) return lastAnswer();
    if (/eval|doing|winning|losing|score|ahead|behind|advantage|who.*better/.test(t)) return evalAnswer();
    if (/plan|strateg|what now|next|how (do|can) i win|idea/.test(t)) return planAnswer();
    const sq = t.match(/\b([a-h][1-8])\b/);
    if (sq) return esc(squareReport(state.pos.clone(), C.sqFromName(sq[1])));
    if (/^(hi|hey|hello|yo|sup|howdy)\b/.test(t)) return 'Hey! 👋 Draw an arrow on the board and I’ll tell you what I think of it.';
    if (/thank|thx|ty\b/.test(t)) return 'Any time! 💙';
    if (/how|help|draw|arrow|circle|what can you/.test(t)) return HELP;
    return 'I’m a simple chess coach, so I understand moves (like <b>Nf3</b> or <b>e2e4</b>), squares (like <b>f7</b>) and a few questions. Try the buttons below, or draw an arrow on the board.';
  }

  const CHIP = { why: () => whyAnswer(), threat: threatAnswer, best: bestAnswer, last: lastAnswer, eval: evalAnswer, plan: planAnswer };
  $$('#chips button').forEach((b) => b.addEventListener('click', () => {
    chatAdd('me', esc(b.textContent));
    coachReply(async () => CHIP[b.dataset.q]());
  }));
  $('#chat-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#chat-input');
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    chatAdd('me', esc(text));
    coachReply(() => coachQuestion(text));
  });
  const coachCard = $('#coach-card');
  coachCard.classList.toggle('collapsed', localStorage.getItem('bb.coachCollapsed') === '1');
  $('#coach-collapse').textContent = coachCard.classList.contains('collapsed') ? '+' : '–';
  $('#coach-collapse').addEventListener('click', () => {
    const c = coachCard.classList.toggle('collapsed');
    localStorage.setItem('bb.coachCollapsed', c ? '1' : '0');
    $('#coach-collapse').textContent = c ? '+' : '–';
  });
  chatAdd('coach', `Hi, I’m ${world().coach.name} ${world().coach.emoji}! ` + HELP);

  // ---------------------------------------------------------------- worlds (birds / sea)
  function applyWorld(announce) {
    const w = world();
    skinBots();
    document.documentElement.dataset.world = settings.world;
    $('.brand-sub').textContent = w.tagline;
    $('#coach-avatar').textContent = w.coach.emoji;
    $('#coach-name').textContent = w.coach.name;
    $$('#world-seg button').forEach((b) => b.classList.toggle('active', b.dataset.world === settings.world));
    buildWorldDeco();
    renderBotPicker();
    renderStrips();
    if (announce) {
      chatAdd('coach', `${w.coach.emoji} Hi, I’m ${w.coach.name}, ${w.coach.hi}! Same advice, new fins and feathers.`.replace('new fins and feathers', settings.world === 'sea' ? 'just a bit more splashy' : 'just a bit more fluttery'));
      toast(`${w.emoji} ${w.label} theme`, 1200);
    }
  }
  $$('#world-seg button').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.world === settings.world) return;
    settings.world = b.dataset.world;
    saveSettings();
    applyWorld(true);
  }));


  // ======================================================================
  // GAME REVIEW (Analyze tab): every move rated, accuracy, key moments, retry
  // ======================================================================
  const rv = {
    game: null, fens: [], objs: [], evals: [], second: [], cls: [], ply: 0, tab: 'summary',
    gen: 0, liveGen: 0, analyzing: false, done: 0, total: 1, depth: localStorage.getItem('bb.rvDepth') === 'deep' ? 'deep' : 'quick',
    explore: null, retry: null, showBest: false, you: WHITE, opening: null, retryTimer: 0,
  };
  const GAMES_KEY = 'bb.games';
  function loadGames() { try { return JSON.parse(localStorage.getItem(GAMES_KEY) || '[]'); } catch (e) { return []; } }
  function saveGames(list) {
    const tries = [list.slice(0, 30), list.slice(0, 30).map((g, i) => (i < 5 ? g : Object.assign({}, g, { analysis: undefined }))), list.slice(0, 10)];
    for (const l of tries) { try { localStorage.setItem(GAMES_KEY, JSON.stringify(l)); return; } catch (e) { /* storage full, try smaller */ } }
  }
  function saveGameRecord(over) {
    if (!state.moves.length) return null;
    const me = { name: myName(), emoji: myEmoji() }, bot = { name: state.bot.name, emoji: state.bot.emoji, rating: state.bot.rating };
    const rec = {
      id: String(Date.now()), date: new Date().toISOString(), startFen: state.startFen, moves: movesUci(), player: state.player,
      white: state.player === WHITE ? me : bot, black: state.player === WHITE ? bot : me, result: over.result, how: over.how || 'by ' + over.reason,
      tc: state.clock ? state.tc.slice() : null, opening: gameOpeningName(),
    };
    const list = loadGames();
    list.unshift(rec);
    saveGames(list);
    return rec;
  }
  function gameOpeningName() {
    let name = null;
    try {
      const p = new Position(state.startFen);
      for (let i = 0; i < Math.min(state.moves.length, 40); i++) {
        const m = p.moveFromUci(state.moves[i].uci);
        if (!m) break;
        p.make(m);
        const n = BOOK.name(p);
        if (n) name = n;
      }
    } catch (e) { /* not important */ }
    return name;
  }
  function openReview(rec) {
    if (!rec) return;
    if (state.view !== 'review') switchView('review');
    rvLoad(rec);
  }

  // ---- a small pool of engine workers just for reviews (keeps the game's worker free)
  const pool = { workers: [], idle: [], queue: [], n: Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)) };
  let poolId = 0;
  function poolEnsure() {
    while (pool.workers.length < pool.n) {
      const w = new Worker('engine.js');
      const done = (res) => { const job = w.job; w.job = null; if (job) job.resolve(res); poolNext(w); };
      w.onmessage = (e) => done(e.data.res && e.data.res.error ? null : e.data.res);
      w.onerror = (e) => { console.error('review worker', e.message); done(null); };
      pool.workers.push(w);
      pool.idle.push(w);
    }
  }
  function poolNext(w) {
    if (!pool.workers.includes(w)) return;
    const job = pool.queue.shift();
    if (!job) { pool.idle.push(w); return; }
    w.job = job;
    w.postMessage({ id: ++poolId, type: job.type, fen: job.fen, moves: job.moves, opts: job.opts });
  }
  function rvAsk(type, fen, moves, opts, urgent) {
    poolEnsure();
    return new Promise((resolve) => {
      const job = { type, fen, moves, opts: opts || {}, resolve };
      if (urgent) pool.queue.unshift(job); else pool.queue.push(job);
      const w = pool.idle.shift();
      if (w) poolNext(w);
    });
  }
  function poolStop() {
    const ws = pool.workers;
    pool.workers = []; pool.idle = [];
    for (const w of ws) { w.terminate(); if (w.job) w.job.resolve(null); }
    for (const j of pool.queue.splice(0)) j.resolve(null);
  }
  function overScore(p) {
    const o = p.gameOver();
    return o ? { score: o.reason === 'checkmate' ? -MATE : 0, uci: null, pv: [], over: true } : null;
  }
  const slimEval = (r) => Object.assign({ score: r.score, uci: r.uci || null, pv: (r.pv || []).slice(0, 8) }, r.over ? { over: true } : {});
  const fenTurn = (fen) => (fen.split(' ')[1] === 'b' ? BLACK : WHITE);
  const whiteScore = (e, turn) => (turn === WHITE ? e.score : -e.score);
  function moveNo(i) {
    const f = rv.fens[i].split(' ');
    return f[1] === 'w' ? `${f[5]}. ` : `${f[5]}… `;
  }
  const rvPlayer = (s) => {
    const p = (s === WHITE ? rv.game.white : rv.game.black) || { name: sideName(s), emoji: s === WHITE ? '⚪' : '⚫' };
    if (rv.game.player !== s) return p;
    return Object.assign({}, p, rv.game.source ? { emoji: myEmoji(), img: profile.img } : { name: myName(), emoji: myEmoji(), img: profile.img });
  };
  const rvWho = (s) => (s === rv.you && rv.game.player != null ? 'You' : rvPlayer(s).name);

  // ---- entering / leaving the tab
  function rvEnter() {
    if (!rv.game) { rvShowHome(); return; }
    rvShowMain();
    rvSync();
    rvRender();
    if (rv.game.free || rv.explore) rvLive();
    else if (rvNeedsAnalysis()) rvAnalyze();
  }
  function rvLeave() {
    rv.gen++; rv.liveGen++;
    clearTimeout(rv.retryTimer);
    poolStop();
    rv.analyzing = false;
  }
  function rvNeedsAnalysis() {
    for (let i = 0; i < rv.fens.length; i++) if (!rv.evals[i]) return true;
    return !rv.cls.length;
  }
  function rvShowMain() {
    $('#rv-home').classList.add('hidden');
    $('#rv-main').classList.remove('hidden');
    $('#rv-avatar').textContent = world().coach.emoji;
  }
  function rvShowHome() {
    rvLeave();
    rv.game = null; rv.explore = null; rv.retry = null;
    $('#rv-home').classList.remove('hidden');
    $('#rv-main').classList.add('hidden');
    $$('#rv-depth button').forEach((b) => b.classList.toggle('active', b.dataset.depth === rv.depth));
    const list = loadGames();
    $('#rv-games').innerHTML = list.length ? list.map((g, i) => {
      const mine = g.player != null;
      const res = g.result === '1/2-1/2' ? 'draw' : !mine || g.result === '*' ? null : (g.result === '1-0') === (g.player === WHITE) ? 'won' : 'lost';
      const opp0 = (g.player === WHITE ? g.black : g.white) || { name: 'Bot', emoji: '🤖' };
      const opp = !mine ? { name: `${(g.white || {}).name || 'White'} vs ${(g.black || {}).name || 'Black'}`, emoji: '♟️', vs: false }
        : Object.assign({}, opp0, { name: opp0.name + (g.source && opp0.rating ? ` (${opp0.rating})` : ''), emoji: g.source ? (g.player === WHITE ? '♔' : '♚') : opp0.emoji });
      const srcTag = g.source ? (g.source === 'pgn' ? 'PGN · ' : g.source + ' · ') : '';
      const date = new Date(g.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      const acc = g.analysis && g.analysis.acc ? ` · ${g.analysis.acc}% accuracy` : '';
      const tc = g.tc && g.tc[0] ? ` · ⏱ ${tcLabel(g.tc)}` : '';
      const opening = g.opening ? esc(g.opening.split(':')[0]) + ' · ' : '';
      const resPill = res ? `<span class="res res-${res}">${{ won: 'Won', lost: 'Lost', draw: 'Draw' }[res]}</span>` : `<span class="res res-draw">${esc(g.result || '*')}</span>`;
      return `<button class="rv-game" data-game="${i}"><span class="avatar">${opp.emoji}</span><span class="rv-game-main"><b>${opp.vs === false ? '' : 'vs '}${esc(opp.name)}</b>
        ${resPill}<span class="small muted">${srcTag}${opening}${Math.ceil(g.moves.length / 2)} moves${tc} · ${date}${acc}</span></span><span class="rv-go">Review ›</span></button>`;
    }).join('') : '<div class="muted small rv-empty">No games yet. Finish a game against a bot, or bring one in above, and it will show up here.</div>';
    impOnHome();
    state.pos = new Position(); state.moves = []; state.startFen = Position.START; state.lastMove = null;
    state.player = WHITE; state.manualFlip = false; state.evalWhite = 0; state.selected = -1;
    renderAll();
  }

  // ---- loading a game
  function rvLoad(game) {
    rvLeave();
    const g = JSON.parse(JSON.stringify(game));
    rv.game = g;
    rv.fens = []; rv.objs = [];
    const p = new Position(g.startFen);
    rv.fens.push(p.fen());
    for (const u of g.moves) {
      const m = p.moveFromUci(u);
      if (!m) break;
      const legal = p.legalMoves();
      rv.objs.push({ uci: u, san: p.san(m, legal), color: p.turn, capture: !!(mFlags(m) & F_CAPTURE), from: mFrom(m), to: mTo(m), forced: legal.length === 1 });
      p.make(m);
      rv.fens.push(p.fen());
    }
    g.moves = rv.objs.map((o) => o.uci);
    const a = g.analysis && g.analysis.depth === rv.depth && g.analysis.evals && g.analysis.evals.length === rv.fens.length ? g.analysis : null;
    rv.evals = a ? a.evals : [];
    rv.second = a ? a.second : [];
    rv.cls = [];
    rv.explore = null; rv.retry = null; rv.showBest = false;
    rv.you = g.player != null ? g.player : WHITE;
    rv.tab = g.free ? 'moves' : 'summary';
    rv.opening = rvOpeningName();
    state.player = rv.you; state.manualFlip = false; state.startFen = g.startFen; state.selected = -1;
    state.drawings = { arrows: [], circles: [] };
    rvShowMain();
    if (a) rvClassifyAll();
    rvGoto(g.free ? rv.objs.length : 0);
    if (!g.free && !a) rvAnalyze();
  }
  function rvOpeningName() {
    let name = null;
    for (let i = 1; i < Math.min(rv.fens.length, 41); i++) {
      const n = BOOK.name(new Position(rv.fens[i]));
      if (n) name = n;
    }
    return name;
  }

  // ---- analysis: one engine search per position, then "is the best move the only good one?"
  async function rvAnalyze() {
    const g = ++rv.gen, game = rv.game, N = rv.objs.length;
    const [tEval, tSecond] = rv.depth === 'deep' ? [1100, 500] : [380, 220];
    rv.analyzing = true;
    rv.cls = [];
    rv.total = N + 1;
    rv.done = 0;
    const jobs = [];
    for (let i = 0; i <= N; i++) {
      if (rv.evals[i]) { rv.done++; continue; }
      const o = overScore(new Position(rv.fens[i]));
      if (o) { rv.evals[i] = o; rv.done++; continue; }
      jobs.push(rvAsk('think', game.startFen, game.moves.slice(0, i), { timeMs: tEval }).then((r) => {
        if (g !== rv.gen) return;
        rv.evals[i] = r ? slimEval(r) : { score: 0, uci: null, pv: [], failed: true };
        rv.done++;
        rvTick();
      }));
    }
    rvRender();
    await Promise.all(jobs);
    if (g !== rv.gen) return;
    const jobs2 = [];
    for (let i = 0; i < N; i++) {
      if (rv.second[i] !== undefined) continue;
      if (!rvNeedsSecond(i)) { rv.second[i] = null; continue; }
      rv.total++;
      jobs2.push(rvAsk('think', game.startFen, game.moves.slice(0, i), { timeMs: tSecond, exclude: [rv.evals[i].uci] }).then((r) => {
        if (g !== rv.gen) return;
        rv.second[i] = r ? r.score : null;
        rv.done++;
        rvTick();
      }));
    }
    await Promise.all(jobs2);
    if (g !== rv.gen) return;
    rvClassifyAll();
    rv.analyzing = false;
    rvSaveAnalysis();
    rvSync();
    rvRender();
    if (state.view === 'review' && !rv.explore && !rv.retry) sfx.good();
  }
  let tickQueued = false;
  function rvTick() {
    if (tickQueued) return;
    tickQueued = true;
    requestAnimationFrame(() => {
      tickQueued = false;
      if (state.view !== 'review' || !rv.game) return;
      rvRenderProgress();
      rvGraph();
      if (rv.ply === 0) rvRenderBubble();
      if (!rv.explore && !rv.retry && rv.evals[rv.ply]) { state.evalWhite = whiteScore(rv.evals[rv.ply], state.pos.turn); renderEval(); }
    });
  }
  function rvNeedsSecond(i) {
    const e = rv.evals[i], o = rv.objs[i];
    if (!e || !e.uci || e.uci !== o.uci || o.forced) return false;
    if (rv.evals[i + 1] && rv.evals[i + 1].over) return false; // checkmate is just "best"
    const p = new Position(rv.fens[i]);
    if (p.inCheck() || BOOK.move(p, o.uci)) return false;
    const prev = rv.objs[i - 1];
    return !(prev && prev.capture && prev.to === o.to); // simple recaptures are never "great"
  }
  // rates one move from the evals before (E) and after (F) it
  function rvRate(before, o, E, F, extra) {
    extra = extra || {};
    const same = !E.uci || E.uci === o.uci;
    const playedScore = -F.score;
    const wb = winPct(toCp(E.score)), wa = same ? wb : winPct(toCp(playedScore));
    const loss = Math.max(0, wb - wa);
    const bk = BOOK.move(before, o.uci);
    const q = classifyMove({
      loss, same, wb, wa, forced: o.forced, book: !!bk, trainerBook: !!(bk && bk.trainer),
      sac: same || loss < 1.5 ? sacrificeValue(before, o.uci) : 0,
      gap: extra.gap == null ? null : extra.gap, prevW: extra.prevW == null ? null : extra.prevW,
      bestMateIn: E.score > MATE - 1000 ? Math.ceil((MATE - E.score) / 2) : 0,
      playedMate: (same ? E.score : playedScore) > MATE - 1000,
    });
    return { q, loss, wb, wa, acc: o.forced ? null : moveAccuracy(loss) };
  }
  function rvClassify(i) {
    const E = rv.evals[i], F = rv.evals[i + 1];
    if (!E || !F || E.failed || F.failed) return null;
    const prevE = rv.evals[i - 1], sec = rv.second[i];
    return rvRate(new Position(rv.fens[i]), rv.objs[i], E, F, {
      prevW: prevE && !prevE.failed ? 100 - winPct(toCp(prevE.score)) : null,
      gap: sec == null || F.over ? null : winPct(toCp(E.score)) - winPct(toCp(sec)),
    });
  }
  function rvClassifyAll() { rv.cls = rv.objs.map((o, i) => rvClassify(i)); }
  // What the coach needs to know about your game: move types, pieces you left hanging, shots you missed, phases.
  function rvGameSummary() {
    if (rv.game.player == null) return null;
    const you = rv.game.player, counts = {};
    let hung = 0, missed = 0;
    rv.cls.forEach((c, i) => {
      if (!c || rv.objs[i].color !== you) return;
      counts[c.q] = (counts[c.q] || 0) + 1;
      if (!['mistake', 'blunder', 'miss'].includes(c.q)) return;
      try {
        const reply = rv.evals[i + 1] && rv.evals[i + 1].uci, after = new Position(rv.fens[i + 1]);
        const rm = reply && after.moveFromUci(reply);
        if (rm && after.board[mTo(rm)]) hung++;
        const best = rv.evals[i] && rv.evals[i].uci, before = new Position(rv.fens[i]);
        const bm = best && before.moveFromUci(best);
        if (bm) { const cap = before.board[mTo(bm)]; before.make(bm); if (cap || before.inCheck()) missed++; }
      } catch (e) { /* skip */ }
    });
    const ph = rvPhases(you), r1 = (x) => (x ? Math.round(x.a * 10) / 10 : null);
    return { counts, hung, missed, phases: { open: r1(ph.open), mid: r1(ph.mid), end: r1(ph.end) } };
  }
  function rvSaveAnalysis() {
    const g = rv.game;
    if (!g.id) return;
    const list = loadGames(), k = list.findIndex((x) => x.id === g.id);
    if (k < 0) return;
    const acc = rvAccuracy(rv.you);
    const firstReview = !list[k].analysis;
    list[k].analysis = {
      depth: rv.depth, evals: rv.evals.map(slimEval), second: rv.second.map((x) => (x == null ? null : x)),
      acc: acc == null ? null : acc.toFixed(1),
      brilliant: rv.cls.filter((c, i) => c && c.q === 'brilliant' && rv.objs[i].color === rv.you).length,
      sum: rvGameSummary(),
    };
    saveGames(list);
    if (firstReview && g.player != null) bump('reviews');
    checkAchievements();
  }

  // ---- accuracy, game rating, phases
  function rvAccuracy(side) {
    const accs = [];
    rv.cls.forEach((c, i) => { if (c && c.acc != null && rv.objs[i].color === side) accs.push(c.acc); });
    if (!accs.length) return null;
    const mean = accs.reduce((a, b) => a + b, 0) / accs.length;
    const harm = accs.length / accs.reduce((a, b) => a + 1 / Math.max(b, 5), 0);
    return (mean + harm) / 2;
  }
  const RATING_MAP = [[0, 100], [40, 300], [55, 600], [65, 900], [72, 1200], [78, 1500], [84, 1800], [89, 2100], [93, 2400], [96, 2700], [100, 3000]];
  function accToRating(a) {
    for (let k = 1; k < RATING_MAP.length; k++) {
      const [x1, y1] = RATING_MAP[k - 1], [x2, y2] = RATING_MAP[k];
      if (a <= x2) return Math.round((y1 + ((y2 - y1) * (a - x1)) / (x2 - x1)) / 50) * 50;
    }
    return 3000;
  }
  function rvPhaseOf(i) {
    const p = new Position(rv.fens[i]);
    let mat = 0;
    eachPiece(p, (s, pc) => { const t = pc & 7; if (t !== P && t !== K) mat += [0, 0, 3, 3, 5, 9][t]; });
    if (mat <= 26) return 'end';
    if ((i < 24 && mat >= 50) || (rv.cls[i] && rv.cls[i].q === 'book')) return 'open';
    return 'mid';
  }
  function rvPhases(side) {
    const out = {};
    for (const ph of ['open', 'mid', 'end']) {
      const idx = rv.objs.map((o, i) => i).filter((i) => rv.objs[i].color === side && rv.cls[i] && rvPhaseOf(i) === ph);
      const accs = idx.map((i) => rv.cls[i].acc).filter((x) => x != null);
      if (!accs.length) { out[ph] = null; continue; }
      const a = accs.reduce((x, y) => x + y, 0) / accs.length;
      const q = idx.every((i) => rv.cls[i].q === 'book') ? 'book' : a >= 93 ? 'best' : a >= 85 ? 'excellent' : a >= 75 ? 'good' : a >= 62 ? 'inaccuracy' : a >= 48 ? 'mistake' : 'blunder';
      out[ph] = { a, q };
    }
    return out;
  }

  // ---- moving around
  function rvGoto(ply, anim) {
    if (!rv.game) return;
    rv.ply = Math.max(0, Math.min(rv.objs.length, ply));
    rv.explore = null; rv.retry = null;
    clearTimeout(rv.retryTimer);
    state.selected = -1;
    state.drawings = { arrows: [], circles: [] };
    rvSync(anim);
    rvRender();
    if (rv.game.free) rvLive();
  }
  function rvSync(anim) {
    if (!rv.game) return;
    const ex = rv.explore, rt = rv.retry;
    let pos, objs, e = null;
    if (ex) { pos = ex.pos; objs = rv.objs.slice(0, ex.base).concat(ex.objs); e = ex.evals[ex.objs.length]; }
    else if (rt) { pos = rt.pos; objs = rv.objs.slice(0, rt.ply).concat(rt.tried ? [rt.tried] : []); }
    else { pos = new Position(rv.fens[rv.ply]); objs = rv.objs.slice(0, rv.ply); e = rv.evals[rv.ply]; }
    state.pos = pos;
    state.moves = objs;
    state.startFen = rv.game.startFen;
    const last = objs[objs.length - 1];
    state.lastMove = last ? [last.from, last.to] : null;
    if (e) state.evalWhite = whiteScore(e, pos.turn);
    renderAll(anim);
  }
  function rvNav(dir) {
    if (!rv.game) return;
    if (rv.retry) { rvGoto(rv.retry.ply + 1); return; }
    if (rv.explore) {
      if (dir === 'prev') rvExploreBack();
      else if (dir === 'first') rvGoto(0);
      else if (dir === 'last') rvGoto(rv.objs.length);
      return;
    }
    const n = rv.objs.length;
    const to = dir === 'first' ? 0 : dir === 'last' ? n : dir === 'prev' ? rv.ply - 1 : rv.ply + 1;
    if (to === rv.ply || to < 0 || to > n) return;
    let anim = null;
    if (dir === 'next') {
      const o = rv.objs[rv.ply];
      anim = { from: o.from, to: o.to };
      const after = new Position(rv.fens[to]);
      if (after.inCheck()) sfx.check(); else if (o.capture) sfx.capture(); else sfx.move();
    }
    if (rv.tab === 'summary' && to > 0 && !rv.game.free) rv.tab = 'moves';
    rvGoto(to, anim);
  }
  function rvExploreBack() {
    const ex = rv.explore;
    ex.objs.pop();
    ex.qs.length = ex.objs.length;
    ex.evals.length = ex.objs.length + 1;
    if (!ex.objs.length) { rvGoto(ex.base); return; }
    const p = new Position(rv.fens[ex.base]);
    for (const o of ex.objs) p.make(p.moveFromUci(o.uci));
    ex.pos = p;
    rvSync();
    rvRender();
  }
  const KEY_Q = new Set(['brilliant', 'great', 'miss', 'mistake', 'blunder']);
  function rvKeyMoment() {
    const n = rv.objs.length;
    for (let k = 1; k <= n; k++) {
      const i = (rv.ply - 1 + k + n) % n;
      if (rv.cls[i] && KEY_Q.has(rv.cls[i].q)) { rv.tab = 'moves'; rvGoto(i + 1); return; }
    }
    toast('No big moments in this game. Nice and smooth!');
  }
  function rvJump(q, side) {
    const n = rv.objs.length;
    for (let k = 1; k <= n; k++) {
      const i = (rv.ply - 1 + k + n) % n;
      if (rv.cls[i] && rv.cls[i].q === q && rv.objs[i].color === side) { rv.tab = 'moves'; rvGoto(i + 1); return; }
    }
  }
  function rvKey(key) {
    if (!rv.game) return false;
    const map = { ArrowLeft: 'prev', ArrowRight: 'next', Home: 'first', End: 'last', ArrowUp: 'first', ArrowDown: 'last' };
    if (!map[key]) return false;
    rvNav(map[key]);
    return true;
  }

  // ---- playing moves on the review board: explore a different idea (or edit the free board)
  function rvCanMove() {
    if (!rv.game) return false;
    if (rv.retry) return !rv.retry.checking && !rv.retry.tried;
    return true;
  }
  function rvUserMove(m, dragged) {
    const pos = state.pos.clone();
    const legal = pos.legalMoves();
    const o = { uci: pos.uci(m), san: pos.san(m, legal), color: pos.turn, capture: !!(mFlags(m) & F_CAPTURE), from: mFrom(m), to: mTo(m), forced: legal.length === 1 };
    const anim = dragged ? null : { from: o.from, to: o.to };
    pos.make(m);
    if (pos.inCheck()) sfx.check(); else if (o.capture) sfx.capture(); else sfx.move();
    if (rv.retry) { rvRetryMove(o, pos, anim); return; }
    if (rv.game.free) {
      // on the free board your moves are the game; playing in the middle replaces what came after
      const g = rv.game, i = rv.ply;
      if (g.moves[i] !== o.uci) {
        g.moves = g.moves.slice(0, i).concat(o.uci);
        rv.objs = rv.objs.slice(0, i).concat(o);
        rv.fens = rv.fens.slice(0, i + 1).concat(pos.fen());
        rv.evals = rv.evals.slice(0, i + 1);
        rv.cls = rv.cls.slice(0, i);
        rv.second = [];
      }
      rv.ply = i + 1;
      rvSync(anim); rvRender(); rvLive();
      return;
    }
    if (!rv.explore && rv.objs[rv.ply] && rv.objs[rv.ply].uci === o.uci) { rvGoto(rv.ply + 1, anim); return; } // that's the game move
    if (!rv.explore) rv.explore = { base: rv.ply, objs: [], evals: [rv.evals[rv.ply] || null], qs: [] };
    const ex = rv.explore;
    ex.objs.push(o);
    ex.pos = pos;
    rvSync(anim); rvRender(); rvLive();
  }
  // live engine for explored moves and the free board: eval here + rating of the move that led here
  async function rvLive() {
    const g = ++rv.liveGen, ex = rv.explore, free = rv.game && rv.game.free;
    if (!ex && !free) return;
    const fen = rv.game.startFen, moves = state.moves.map((o) => o.uci), pos = state.pos.clone();
    const idx = ex ? ex.objs.length : rv.ply;
    const store = ex ? ex.evals : rv.evals;
    const evalAt = async (k, list, p) => {
      if (store[k]) return store[k];
      const r = overScore(p) || await rvAsk('think', fen, list, { timeMs: 900 }, true);
      if (r && g === rv.liveGen) store[k] = slimEval(r);
      return g === rv.liveGen ? store[k] : null;
    };
    rvRenderBubble();
    const here = await evalAt(idx, moves, pos);
    if (!here || g !== rv.liveGen) return;
    if (idx > 0) {
      const before = new Position(fen);
      for (const u of moves.slice(0, -1)) before.make(before.moveFromUci(u));
      const prevEval = await evalAt(idx - 1, moves.slice(0, -1), before);
      if (!prevEval || g !== rv.liveGen) return;
      const r = rvRate(before, state.moves[state.moves.length - 1], prevEval, here);
      if (ex) ex.qs[idx - 1] = r.q; else rv.cls[idx - 1] = r;
    }
    state.evalWhite = whiteScore(here, pos.turn);
    renderAll();
    rvRender();
  }

  // ---- retry: find a better move than your mistake
  function rvRetryStart() {
    const i = rv.ply - 1;
    if (i < 0 || !rv.evals[i]) return;
    rv.explore = null;
    rv.retry = { ply: i, tries: 0, pos: new Position(rv.fens[i]), tried: null };
    state.selected = -1;
    rvSync(); rvRender();
  }
  async function rvRetryMove(o, posAfter, anim) {
    const rt = rv.retry, i = rt.ply;
    rt.tried = o; rt.pos = posAfter; rt.checking = true; rt.q = null; rt.ok = false;
    rvSync(anim); rvRender();
    const E = rv.evals[i];
    const F = overScore(posAfter) || await rvAsk('think', rv.game.startFen, rv.game.moves.slice(0, i).concat(o.uci), { timeMs: 700 }, true);
    if (rv.retry !== rt) return;
    rt.checking = false;
    const reset = () => { rt.tried = null; rt.q = null; rt.pos = new Position(rv.fens[i]); rvSync(); rvRender(); };
    if (!F || !E) { reset(); return; }
    const before = new Position(rv.fens[i]);
    const r = rvRate(before, o, E, F);
    rt.q = r.q;
    rt.ok = o.uci === E.uci || ['brilliant', 'great', 'best', 'excellent', 'good'].includes(r.q);
    if (rt.ok) {
      rt.reason = describeMove(before, o.uci, {}).reasons[0] || '';
      sfx.good();
    } else {
      rt.tries++;
      sfx.bad();
      rv.retryTimer = setTimeout(() => { if (rv.retry === rt) reset(); }, 1400);
    }
    rvSync(); rvRender();
  }

  // ---- what the board shows
  function rvBadge() {
    if (!rv.game) return null;
    if (rv.retry) return rv.retry.tried && rv.retry.q ? { sq: rv.retry.tried.to, q: rv.retry.q } : null;
    if (rv.explore) {
      const k = rv.explore.objs.length, o = rv.explore.objs[k - 1], q = rv.explore.qs[k - 1];
      return o && q ? { sq: o.to, q } : null;
    }
    const i = rv.ply - 1, c = rv.cls[i];
    return c ? { sq: rv.objs[i].to, q: c.q } : null;
  }
  const NO_ARROW = new Set(['brilliant', 'great', 'best', 'book', 'forced']);
  function rvArrows() {
    const out = [];
    if (!rv.game) return out;
    if (rv.retry) {
      const e = rv.evals[rv.retry.ply];
      if (rv.retry.reveal && e && e.uci) out.push({ uci: e.uci, color: '#3fae7a' });
      return out;
    }
    if (!rv.explore) {
      // the better move, on the board where the played move went (like a coach pointing it out)
      const i = rv.ply - 1, c = rv.cls[i], e = rv.evals[i];
      if (c && e && e.uci && !NO_ARROW.has(c.q)) out.push({ uci: e.uci, color: '#3fae7a' });
    }
    if (rv.showBest) {
      const e = rv.explore ? rv.explore.evals[rv.explore.objs.length] : rv.evals[rv.ply];
      if (e && e.uci) out.push({ uci: e.uci, color: HINT_COLOR });
    }
    return out;
  }
  function rvStrips() {
    const g = rv.game;
    if (!g) return [`<div class="avatar">📊</div><span class="pname">Analyze</span><span class="prating">pick a game</span>`, meHtml()];
    const bottom = flipped() ? BLACK : WHITE;
    const strip = (s) => {
      const pl = rvPlayer(s), d = materialDiff(s);
      const acc = rv.cls.length && !rv.analyzing && !g.free ? rvAccuracy(s) : null;
      return `<div class="avatar">${avatarOf(pl)}</div><span class="pname">${esc(pl.name)}</span>${pl.rating ? `<span class="prating">(${pl.rating})</span>` : ''}
        <span class="captured">${capturedHtml(s ^ 8)}${d > 0 ? `<span class="adv">+${d}</span>` : ''}</span>${acc != null ? `<span class="acc-chip" title="Accuracy">${acc.toFixed(1)}</span>` : ''}`;
    };
    return [strip(bottom ^ 8), strip(bottom)];
  }

  // ---- the coach's words
  function rvExplain(i) {
    const o = rv.objs[i], c = rv.cls[i], E = rv.evals[i], F = rv.evals[i + 1];
    const before = new Position(rv.fens[i]), after = new Position(rv.fens[i + 1]);
    const mover = o.color, other = mover ^ 8, prev = rv.objs[i - 1];
    const pov = (t, side) => esc(cap(side === rv.you ? t : theirs(t)));
    const d = describeMove(before, o.uci, { prevUci: prev && prev.uci, prevWasCapture: prev && prev.capture });
    const why = d.reasons[0] ? pov(d.reasons[0], mover) : '';
    const label = esc(moveNo(i) + o.san);
    if (!c) return `<div class="rv-say"><span><b>${label}</b></span></div><div class="rv-text">${why}</div><div class="sub">${rv.analyzing ? 'Still looking at this one…' : ''}</div>`;
    const evalChip = F ? `<span class="rv-eval-chip" title="Evaluation (+ means White is better)">${scoreText(whiteScore(F, after.turn))}</span>` : '';
    const bestD = E && E.uci && E.uci !== o.uci ? describeMove(before, E.uci, { score: E.score }) : null;
    const bestWhy = (fallback) => lowerFirst(pov((bestD && bestD.reasons[0]) || fallback, mover));
    const parts = [];
    switch (c.q) {
      case 'forced': parts.push('It was the only legal move.'); break;
      case 'book': {
        const n = BOOK.name(after) || rv.opening;
        parts.push(`A well-known opening move${n ? ` (${esc(n)})` : ''}.`);
        if (why) parts.push(why);
        break;
      }
      case 'brilliant': parts.push(`${esc(rvWho(mover))} ${rvWho(mover) === 'You' ? 'give' : 'gives'} up material, and it really works!`); if (why) parts.push(why); break;
      case 'great': parts.push('The only good move here. Anything else lets the advantage slip away.'); if (why) parts.push(why); break;
      case 'best': if (why) parts.push(why); break;
      case 'excellent':
      case 'good':
        if (why) parts.push(why);
        if (bestD) parts.push(`${c.q === 'good' ? 'Even stronger' : 'The top move'} was <b>${esc(bestD.san)}</b>: ${bestWhy('it was a bit more active.')}`);
        break;
      case 'miss':
        if (E.score > MATE - 1000 && bestD) parts.push(`There was a forced checkmate starting with <b>${esc(bestD.san)}</b>!`);
        else if (bestD) parts.push(`${prev ? `After ${esc(prev.san)}, ` : ''}<b>${esc(bestD.san)}</b> was a big chance: ${bestWhy('it wins material.')}`);
        break;
      default: {
        if (F && F.score > MATE - 1000) parts.push('This allows a forced checkmate.');
        const reply = F && F.uci ? describeMove(after, F.uci, { score: F.score }) : null;
        if (reply && reply.reasons.length) parts.push(`${esc(rvWho(other))} can answer <b>${esc(reply.san)}</b>: ${lowerFirst(pov(reply.reasons[0], other))}`);
        else {
          const h = hanging(after, mover);
          if (h.length) parts.push(`It leaves the ${NAMES[h[0].type]} on ${sqName(h[0].sq)} loose.`);
        }
        if (bestD) parts.push(`Better was <b>${esc(bestD.san)}</b>: ${bestWhy('it keeps everything together.')}`);
      }
    }
    const retry = !rv.game.free && !GOOD_Q.has(c.q) && (rv.game.player == null || mover === rv.you)
      ? '<button class="btn tiny" data-act="retry">↺ Retry this move</button>' : '';
    return `<div class="rv-say">${qIcon(c.q, true)}<span><b>${label}</b> ${QUAL[c.q].says}</span>${evalChip}</div><div class="rv-text">${parts.join(' ')}</div>${retry}`;
  }
  function rvResultLine() {
    const g = rv.game;
    if (!g.result || g.result === '*') return '';
    if (g.player == null) return g.result === '1-0' ? 'White won.' : g.result === '0-1' ? 'Black won.' : 'The game was drawn.';
    const opp = rvPlayer(g.player ^ 8).name, how = g.how ? ' ' + esc(g.how) : '';
    if (g.result === '1/2-1/2') return `A draw${how}.`;
    return ((g.result === '1-0') === (g.player === WHITE)) ? `You beat ${esc(opp)}${how}! 🎉` : `${esc(opp)} won${how}.`;
  }
  function rvSummaryText() {
    if (rv.analyzing || !rv.cls.length) {
      return `<div class="rv-say"><span>Let me look through this game…</span><span class="rv-eval-chip">${Math.round((100 * rv.done) / Math.max(1, rv.total))}%</span></div><div class="sub">I’m rating every move, from Brilliant to Blunder. You can already step through the moves.</div>`;
    }
    const g = rv.game, you = g.player != null ? g.player : null;
    const mine = (i) => you == null || rv.objs[i].color === you;
    const parts = [];
    const res = rvResultLine();
    if (res) parts.push(res);
    if (you != null) {
      const a = rvAccuracy(you);
      if (a != null) parts.push(`You played with <b>${a.toFixed(1)}%</b> accuracy, about a <b>${accToRating(a)}</b>-level game. ${a >= 85 ? 'Lovely!' : a >= 70 ? 'Nice and steady.' : 'Plenty to learn from here, which is the fun part.'}`);
    }
    const jump = (i) => `<button class="link-btn" data-ply="${i + 1}">${esc(moveNo(i) + rv.objs[i].san)}</button> ${qIcon(rv.cls[i].q)}`;
    const shine = rv.cls.findIndex((c, i) => c && mine(i) && (c.q === 'brilliant' || c.q === 'great'));
    if (shine >= 0) parts.push(`Best moment: ${jump(shine)}`);
    let worst = -1;
    rv.cls.forEach((c, i) => { if (c && mine(i) && ['blunder', 'mistake', 'miss'].includes(c.q) && (worst < 0 || c.loss > rv.cls[worst].loss)) worst = i; });
    if (worst >= 0) parts.push(`${shine >= 0 ? '<br>' : ''}Turning point: ${jump(worst)}`);
    return `<div class="rv-text">${parts.join(' ')}</div>`;
  }
  function rvExploreText() {
    const ex = rv.explore, k = ex.objs.length, o = ex.objs[k - 1], q = ex.qs[k - 1], e = ex.evals[k];
    const parentE = ex.evals[k - 1];
    let html = '<div class="rv-explore-tag">🔍 Trying a different idea</div>';
    if (q) {
      html += `<div class="rv-say">${qIcon(q, true)}<span><b>${esc(o.san)}</b> ${QUAL[q].says}</span>${e ? `<span class="rv-eval-chip">${scoreText(whiteScore(e, ex.pos.turn))}</span>` : ''}</div>`;
      if (!NO_ARROW.has(q) && parentE && parentE.uci && parentE.uci !== o.uci) {
        const before = new Position(rv.fens[ex.base]);
        for (const x of ex.objs.slice(0, -1)) before.make(before.moveFromUci(x.uci));
        html += `<div class="rv-text">The top move there was <b>${esc(before.san(before.moveFromUci(parentE.uci)))}</b>.</div>`;
      }
    } else html += `<div class="rv-text">Checking <b>${esc(o.san)}</b>…</div>`;
    if (e && e.uci) html += `<div class="sub">Best now: <b>${esc(ex.pos.san(ex.pos.moveFromUci(e.uci)))}</b></div>`;
    return html + '<button class="btn tiny" data-act="back">↩ Back to the game</button>';
  }
  function rvRetryText() {
    const rt = rv.retry, o = rv.objs[rt.ply];
    if (rt.tried && rt.checking) return `<div class="rv-text">Checking <b>${esc(rt.tried.san)}</b>…</div>`;
    if (rt.tried && rt.ok) {
      return `<div class="rv-say">${qIcon(rt.q, true)}<span>Yes! <b>${esc(rt.tried.san)}</b> ${QUAL[rt.q].says}.</span></div><div class="rv-text">${esc(rt.reason || '')}</div>
        <button class="btn tiny primary" data-act="done">✓ Back to the review</button>`;
    }
    if (rt.tried) return `<div class="rv-say">${qIcon(rt.q, true)}<span><b>${esc(rt.tried.san)}</b> ${QUAL[rt.q].says} too. Try again!</span></div>`;
    let html = `<div class="rv-text">↺ <b>Retry:</b> find a better move than <b>${esc(o.san)}</b>${rt.tries ? ` (${rt.tries} ${rt.tries === 1 ? 'try' : 'tries'} so far)` : ''}.</div>`;
    if (rt.reveal) {
      const before = new Position(rv.fens[rt.ply]), e = rv.evals[rt.ply];
      const d = describeMove(before, e.uci, { score: e.score });
      html += `<div class="sub">The best move was <b>${esc(d.san)}</b> (the green arrow): ${esc(lowerFirst(d.reasons[0] || 'it was the strongest.'))}</div>`;
    }
    return html + `<div class="row gap">${rt.tries && !rt.reveal ? '<button class="btn tiny" data-act="reveal">Show me</button>' : ''}<button class="btn tiny ghost" data-act="done">Cancel</button></div>`;
  }
  function rvFreeText() {
    const e = rv.evals[rv.ply], i = rv.ply - 1, c = rv.cls[i];
    let html = '';
    if (c) html += `<div class="rv-say">${qIcon(c.q, true)}<span><b>${esc(moveNo(i) + rv.objs[i].san)}</b> ${QUAL[c.q].says}</span></div>`;
    else if (!rv.objs.length) html += '<div class="rv-text">Move the pieces for both sides. I’ll rate each move and show the evaluation.</div>';
    if (!e) html += '<div class="sub">Thinking…</div>';
    else if (e.over) html += `<div class="rv-text"><b>${state.pos.inCheck() ? 'Checkmate!' : 'Draw.'}</b></div>`;
    else {
      const d = describeMove(state.pos, e.uci, { score: e.score });
      html += `<div class="sub">${scoreText(whiteScore(e, state.pos.turn))} · best for ${sideName(state.pos.turn)}: <b>${esc(d.san)}</b>. ${esc(d.reasons[0] || '')}</div>`;
    }
    if (rv.objs.length >= 4) html += '<button class="btn tiny" data-act="review-free">📊 Full review of these moves</button>';
    return html;
  }

  // ---- rendering the panel
  function rvRender() {
    if (!rv.game || state.view !== 'review') return;
    const g = rv.game;
    $('#rv-title').innerHTML = g.free
      ? '<b>♟ Free analysis</b><span class="small muted">Play moves for both sides</span>'
      : `<b>${avatarOf(rvPlayer(WHITE))} ${esc(rvPlayer(WHITE).name)} vs ${avatarOf(rvPlayer(BLACK))} ${esc(rvPlayer(BLACK).name)}</b><span class="small muted">${esc(rv.opening || 'Game Review')}</span>`;
    $('#rv-tabs').classList.toggle('hidden', !!g.free);
    $$('#rv-tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === rv.tab));
    $('#rv-summary').classList.toggle('hidden', rv.tab !== 'summary');
    $('#rv-moves').classList.toggle('hidden', rv.tab !== 'moves');
    rvRenderProgress();
    rvRenderBubble();
    rvGraph();
    if (rv.tab === 'summary') rvRenderSummary(); else rvRenderMoves();
    const n = rv.objs.length, busy = !!(rv.explore || rv.retry);
    $('#rv-nav [data-nav="first"]').disabled = !busy && rv.ply === 0;
    $('#rv-nav [data-nav="prev"]').disabled = !busy && rv.ply === 0;
    $('#rv-nav [data-nav="next"]').disabled = busy || rv.ply >= n;
    $('#rv-nav [data-nav="last"]').disabled = !busy && rv.ply >= n;
    $('#rv-key').classList.toggle('hidden', !!g.free);
    $('#rv-key').disabled = !rv.cls.some((c) => c && KEY_Q.has(c.q));
    $('#rv-best').classList.toggle('active', rv.showBest);
  }
  function rvRenderProgress() {
    const show = rv.analyzing && !rv.game.free;
    $('#rv-progress').classList.toggle('hidden', !show);
    if (!show) return;
    const pct = Math.round((100 * rv.done) / Math.max(1, rv.total));
    $('#rv-progress-fill').style.width = pct + '%';
    $('#rv-progress-text').textContent = `Analyzing… ${pct}%`;
  }
  function rvRenderBubble() {
    const el = $('#rv-bubble');
    if (!rv.game) return;
    if (rv.retry) el.innerHTML = rvRetryText();
    else if (rv.explore) el.innerHTML = rvExploreText();
    else if (rv.game.free) el.innerHTML = rvFreeText();
    else if (rv.ply === 0) el.innerHTML = rvSummaryText();
    else el.innerHTML = rvExplain(rv.ply - 1);
  }
  function rvGraph() {
    const svg = $('#rv-graph'), N = rv.objs.length;
    svg.classList.toggle('hidden', !!rv.game.free && N < 2);
    const W = Math.max(100, svg.clientWidth || 340), H = 72;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    if (!N) { svg.innerHTML = ''; return; }
    const x = (i) => (i / N) * W;
    const y = (i) => {
      const e = rv.evals[i];
      if (!e) return null;
      const w = whiteScore(e, fenTurn(rv.fens[i]));
      const pct = w > MATE - 1000 ? 100 : w < -MATE + 1000 ? 0 : winPct(toCp(w));
      return H - (pct / 100) * H;
    };
    const pts = [];
    let lastX = 0;
    for (let i = 0; i <= N; i++) { const yy = y(i); if (yy == null) continue; pts.push(`${x(i).toFixed(1)},${yy.toFixed(1)}`); lastX = x(i); }
    let html = `<line x1="0" y1="${H / 2}" x2="${W}" y2="${H / 2}" stroke="rgba(255,255,255,.25)" stroke-dasharray="3 3"/>`;
    if (pts.length) html += `<polygon points="0,${H} ${pts.join(' ')} ${lastX.toFixed(1)},${H}" fill="#f7fbff"/>`;
    rv.cls.forEach((c, i) => {
      if (!c || !KEY_Q.has(c.q)) return;
      const yy = y(i + 1);
      if (yy == null) return;
      html += `<circle class="q-${c.q}" cx="${x(i + 1).toFixed(1)}" cy="${yy.toFixed(1)}" r="3.6" stroke="#fff" stroke-width="1.2"/>`;
    });
    html += `<line x1="${x(rv.ply).toFixed(1)}" y1="0" x2="${x(rv.ply).toFixed(1)}" y2="${H}" stroke="${HINT_COLOR}" stroke-width="2"/>`;
    svg.innerHTML = html;
  }
  function rvRenderSummary() {
    const el = $('#rv-summary');
    if (rv.analyzing || !rv.cls.length) { el.innerHTML = '<div class="rv-wait">The summary appears here when the analysis is done.</div>'; return; }
    const sides = [WHITE, BLACK];
    const acc = sides.map(rvAccuracy);
    const counts = { [WHITE]: {}, [BLACK]: {} };
    rv.cls.forEach((c, i) => { if (c) { const t = counts[rv.objs[i].color]; t[c.q] = (t[c.q] || 0) + 1; } });
    const types = Q_ORDER.concat(counts[WHITE].forced || counts[BLACK].forced ? ['forced'] : []);
    const ph = sides.map(rvPhases);
    const phIcon = (x) => (x ? `<span class="n" title="${x.a.toFixed(0)}% accuracy">${qIcon(x.q)}</span>` : '<span class="n muted">–</span>');
    const me = rv.game.player;
    el.innerHTML = `
      <div class="rv-players">${sides.map((s, k) => `<div class="rv-player${me === s ? ' me' : ''}"><span class="avatar">${avatarOf(rvPlayer(s))}</span><b>${esc(rvPlayer(s).name)}</b>
        <div class="rv-acc">${acc[k] == null ? '–' : acc[k].toFixed(1)}</div><div class="small muted">Accuracy</div></div>`).join('')}</div>
      <div class="rv-table">${types.map((q) => `<div class="rv-row">
        <button class="n" data-jump="${q}" data-side="${WHITE}" ${counts[WHITE][q] ? '' : 'disabled'}>${counts[WHITE][q] || 0}</button>
        <span class="lab">${qIcon(q)} ${QUAL[q].label}</span>
        <button class="n" data-jump="${q}" data-side="${BLACK}" ${counts[BLACK][q] ? '' : 'disabled'}>${counts[BLACK][q] || 0}</button></div>`).join('')}</div>
      <div class="rv-row rv-rating"><span class="n">${acc[0] == null ? '–' : accToRating(acc[0])}</span><span class="lab">Game rating</span><span class="n">${acc[1] == null ? '–' : accToRating(acc[1])}</span></div>
      <div class="rv-phases">${[['open', 'Opening'], ['mid', 'Middlegame'], ['end', 'Endgame']].map(([k, name]) => `<div class="rv-row">${phIcon(ph[0][k])}<span class="lab">${name}</span>${phIcon(ph[1][k])}</div>`).join('')}</div>
      <button class="btn primary rv-start" data-act="start">▶ Start review</button>`;
  }
  function rvRenderMoves() {
    const el = $('#rv-movelist');
    const start = new Position(rv.fens[0]);
    let html = '', num = start.fullmove;
    if (start.turn === BLACK && rv.objs.length) html += `<span class="mv-num">${num}.</span><span class="rv-mv empty">…</span>`;
    rv.objs.forEach((o, i) => {
      if (o.color === WHITE) html += `<span class="mv-num">${num}.</span>`;
      const c = rv.cls[i];
      html += `<button class="rv-mv${rv.ply === i + 1 && !rv.explore && !rv.retry ? ' cur' : ''}" data-ply="${i + 1}">${c ? qIcon(c.q) : ''}<span>${esc(o.san)}</span></button>`;
      if (o.color === BLACK) num++;
    });
    el.innerHTML = html || '<div class="muted small rv-hint">Make a move on the board to start.</div>';
    const cur = el.querySelector('.cur');
    if (cur && (cur.offsetTop < el.scrollTop || cur.offsetTop > el.scrollTop + el.clientHeight - 28)) el.scrollTop = cur.offsetTop - el.clientHeight / 2;
  }

  // ---- PGN in and out
  // Reads what people actually paste: chess.com / lichess exports (clock comments, NAGs, variations),
  // several games at once, bare move lists, long algebraic (e2-e4, Ng1f3), UCI, or a FEN.
  const RESULT_RE = /^(1-0|0-1|1\/2-1\/2|½-½|\*)$/;
  function splitPgnGames(text) {
    const out = [];
    let cur = [], seenMoves = false;
    for (const line of text.split('\n')) {
      const t = line.trim();
      if (t.startsWith('[') && /^\[\w+\s+"/.test(t) && seenMoves) { out.push(cur.join('\n')); cur = []; seenMoves = false; }
      if (t && !t.startsWith('[') && !t.startsWith('%')) seenMoves = true;
      cur.push(line);
    }
    if (cur.join('').trim()) out.push(cur.join('\n'));
    return out;
  }
  function pgnDate(tags) {
    const d = (tags.UTCDate && !/\?/.test(tags.UTCDate) ? tags.UTCDate : tags.Date) || '';
    const m = /^(\d{4})\.(\d{2})\.(\d{2})$/.exec(d);
    if (!m) return null;
    const t = /^\d{2}:\d{2}:\d{2}$/.test(tags.UTCTime || '') ? tags.UTCTime : '12:00:00';
    const iso = `${m[1]}-${m[2]}-${m[3]}T${t}Z`;
    return isNaN(Date.parse(iso)) ? null : new Date(iso).toISOString();
  }
  function pgnTc(tag) {
    const m = /^(\d+)(?:\+(\d+))?$/.exec((tag || '').trim());
    return m ? [Number(m[1]), Number(m[2] || 0)] : null; // "1/259200" (daily) and "-" give null
  }
  function pgnHow(tags, result) {
    const t = (tags.Termination || '').trim();
    let m = /\bwon (by .+?)\.?$/i.exec(t) || /\bdrawn? (by .+?)\.?$/i.exec(t);
    if (m) return m[1].replace(/^by time$/i, 'on time');
    if (/time forfeit/i.test(t)) return 'on time';
    if (/abandon/i.test(t)) return 'by abandonment';
    if (result === '1/2-1/2' && /stalemate/i.test(t)) return 'by stalemate';
    return '';
  }
  function matchMove(p, tok) {
    const legal = p.legalMoves();
    const clean = (s) => s.replace(/[+#!?]+$/g, '').replace(/[=()/]/g, '').replace(/e\.?p\.?$/i, '').replace(/^[0oO]-[0oO]-[0oO]$/, 'O-O-O').replace(/^[0oO]-[0oO]$/, 'O-O').replace(/^P(?=[a-h])/, '');
    let want = clean(tok);
    if (/[a-h][18][qrbn]$/.test(want)) want = want.slice(0, -1) + want.slice(-1).toUpperCase();
    let m = legal.find((x) => clean(p.san(x, legal)) === want);
    if (m) return m;
    if (/^[a-h][1-8][a-h][1-8][qrbnQRBN]?$/.test(want)) { m = p.moveFromUci(want.toLowerCase()); if (m) return m; }
    // loose: over-specified or long algebraic (Ng1f3, Ng1-f3, e2-e4, Qd1xh5)
    const L = /^([NBRQK])?([a-h])?([1-8])?[x:-]?([a-h][1-8])([NBRQ])?$/.exec(want.replace(/[x:-](?=[a-h][1-8])/, ''));
    if (!L) return null;
    const type = L[1] ? { N, B, R, Q, K }[L[1]] : P, to = C.sqFromName(L[4]), promo = L[5] ? { N, B, R, Q }[L[5]] : 0;
    const hits = legal.filter((x) => (p.board[mFrom(x)] & 7) === type && mTo(x) === to
      && (!L[2] || C.sqName(mFrom(x))[0] === L[2]) && (!L[3] || C.sqName(mFrom(x))[1] === L[3])
      && (mPromo(x) || 0) === (promo || (mPromo(x) ? Q : 0)));
    return hits.length === 1 ? hits[0] : null;
  }
  function parseOnePgn(text) {
    const tags = {};
    text.replace(/^\s*\[(\w+)\s+"((?:[^"\\]|\\.)*)"\s*\]\s*$/gm, (m, k, v) => { tags[k] = v.replace(/\\(.)/g, '$1'); return ''; });
    if (tags.Variant && !/^(standard|from position)$/i.test(tags.Variant)) return { error: `That game is ${tags.Variant}. I can only review standard chess.` };
    let body = text.replace(/\{[^}]*\}/g, ' ').replace(/^\s*\[\w+\s+"(?:[^"\\]|\\.)*"\s*\]\s*$/gm, ' ').replace(/;[^\n]*/g, ' ').replace(/^%.*$/gm, ' ');
    let prev;
    do { prev = body; body = body.replace(/\([^()]*\)/g, ' '); } while (body !== prev);
    body = body.replace(/\$\d+/g, ' ').replace(/\b\d+\s*\.(\s*\.\.)?/g, ' ').replace(/\b\d+\s*…/g, ' ').replace(/…/g, ' ');
    let bodyResult = null;
    const tokens = body.split(/\s+/).filter((t) => {
      if (!t) return false;
      if (RESULT_RE.test(t)) { bodyResult = t === '½-½' ? '1/2-1/2' : t; return false; }
      return t === "--" || (!/^[!?±∓=+⩲⩱∞□⨀-]+$/.test(t) && !/^\.+$/.test(t));
    });
    let startFen = Position.START;
    const fenTag = tags.FEN && tags.FEN.trim();
    if (fenTag) {
      try { startFen = new Position(fenTag.split(/\s+/).length >= 4 ? fenTag : fenTag + ' - - 0 1').fen(); } catch (e) { return { error: 'The FEN tag in that PGN isn’t a legal position.' }; }
    }
    const p = new Position(startFen), moves = [];
    let warn = '';
    for (const tok of tokens) {
      if (/^(--|Z0|null)$/i.test(tok)) { warn = `Stopped at move ${Math.floor(moves.length / 2) + 1}: it’s a “null move”, which isn’t a real move.`; break; }
      const m = matchMove(p, tok);
      if (!m) {
        const no = (p.fullmove || Math.floor(moves.length / 2) + 1) + (p.turn === WHITE ? '.' : '…');
        warn = `I couldn’t read ${no} “${tok}”, so the game stops there.`;
        break;
      }
      moves.push(p.uci(m));
      p.make(m);
    }
    if (!moves.length) return { error: warn || 'I didn’t find any moves in that.' };
    const name = (s) => (s && s !== '?' && s !== '-' ? s : '');
    const elo = (s) => (/^\d{3,4}$/.test(s || '') ? Number(s) : null);
    const site = /lichess\.org\/(\w{8})/.exec(tags.Site || '') ;
    const link = tags.Link || (site ? `https://lichess.org/${site[1]}` : '');
    const source = /chess\.com/i.test((tags.Site || '') + link) ? 'chess.com' : site ? 'lichess' : 'pgn';
    let result = (tags.Result && RESULT_RE.test(tags.Result) ? tags.Result : bodyResult) || '*';
    if (result === '½-½') result = '1/2-1/2';
    return {
      startFen, moves, warn, tags, source, link, result,
      white: { name: name(tags.White) || 'White', rating: elo(tags.WhiteElo) },
      black: { name: name(tags.Black) || 'Black', rating: elo(tags.BlackElo) },
      date: pgnDate(tags), tc: pgnTc(tags.TimeControl), how: pgnHow(tags, result),
    };
  }
  // Returns { games: [...] } or { fenOnly, startFen } or { error }.
  function parsePgnText(text) {
    text = (text || '').replace(/^﻿/, '').replace(/\r\n?/g, '\n').trim();
    if (!text) return { error: 'Paste a game first.' };
    const fenRe = /^[pnbrqkPNBRQK1-8]+(\/[pnbrqkPNBRQK1-8]+){7}\s+[wb](\s|$)/;
    if (fenRe.test(text)) {
      const fen = text.split(/\s+/).length >= 6 ? text : text.split(/\s+/).slice(0, 4).concat(['-', '-', '0', '1']).slice(0, 6).join(' ');
      try {
        const board = fen.split(' ')[0];
        if ((board.match(/K/g) || []).length !== 1 || (board.match(/k/g) || []).length !== 1) throw new Error('kings');
        const p = new Position(fen);
        return { fenOnly: true, startFen: p.fen() };
      } catch (e) { return { error: 'That FEN doesn’t look like a legal position.' }; }
    }
    const games = [];
    let firstErr = null;
    for (const chunk of splitPgnGames(text)) {
      const r = parseOnePgn(chunk);
      if (r.error) firstErr = firstErr || r.error; else games.push(r);
    }
    return games.length ? { games } : { error: firstErr || 'I didn’t find any moves in that.' };
  }
  // ---- importing a game (pasted, from a file, or from chess.com / lichess) into your games list
  const ACCOUNTS_KEY = 'bb.accounts';
  const accounts = (() => { try { return JSON.parse(localStorage.getItem(ACCOUNTS_KEY) || '{}') || {}; } catch (e) { return {}; } })();
  const saveAccounts = () => localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  const knownNames = () => [accounts.chesscom, accounts.lichess, ...(accounts.names || []), myName()].filter(Boolean).map((s) => s.toLowerCase());
  function guessSide(g) {
    const names = knownNames();
    if (names.includes(g.white.name.toLowerCase())) return WHITE;
    if (names.includes(g.black.name.toLowerCase())) return BLACK;
    return null;
  }
  function rememberName(n) {
    if (!n || /^(white|black)$/i.test(n) || knownNames().includes(n.toLowerCase())) return;
    accounts.names = [n].concat(accounts.names || []).slice(0, 6);
    saveAccounts();
  }
  function importId(g) {
    if (g.link) return 'imp:' + g.link.replace(/^https?:\/\/(www\.)?/, '');
    let h = 0;
    const s = g.white.name + '|' + g.black.name + '|' + (g.date || '') + '|' + g.moves.join(' ');
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return 'imp:' + (h >>> 0).toString(36);
  }
  function importOpening(g) {
    let name = null;
    try {
      const p = new Position(g.startFen);
      for (let i = 0; i < Math.min(g.moves.length, 40); i++) { const m = p.moveFromUci(g.moves[i]); if (!m) break; p.make(m); name = BOOK.name(p) || name; }
    } catch (e) { /* ignore */ }
    return name || (g.tags && g.tags.Opening && g.tags.Opening !== '?' ? g.tags.Opening : null);
  }
  function importGame(g, side) {
    const id = importId(g);
    const list = loadGames();
    let rec = list.find((x) => x.id === id);
    if (rec) {
      if (rec.player !== side) { rec.player = side; if (rec.analysis) delete rec.analysis.sum; saveGames(list); }
    } else {
      const who = (s) => ({ name: s.name, emoji: '♟️', rating: s.rating });
      rec = {
        id, date: g.date || new Date().toISOString(), startFen: g.startFen, moves: g.moves.slice(), player: side,
        white: who(g.white), black: who(g.black), result: g.result, how: g.how, tc: g.tc, opening: importOpening(g),
        source: g.source, link: g.link || '',
      };
      list.unshift(rec);
      saveGames(list);
    }
    if (side != null) rememberName(side === WHITE ? g.white.name : g.black.name);
    rvLoad(rec);
  }
  function rvPgn() {
    const g = rv.game, d = new Date(g.date || Date.now());
    const two = (n) => String(n).padStart(2, '0');
    const tags = [['Event', 'Bluebird Chess'], ['Date', `${d.getFullYear()}.${two(d.getMonth() + 1)}.${two(d.getDate())}`], ['White', rvPlayer(WHITE).name], ['Black', rvPlayer(BLACK).name], ['Result', g.result || '*']];
    if (g.startFen !== Position.START) tags.push(['SetUp', '1'], ['FEN', g.startFen]);
    const p = new Position(g.startFen);
    let body = '';
    rv.objs.forEach((o, i) => {
      if (o.color === WHITE) body += `${p.fullmove}. `; else if (i === 0) body += `${p.fullmove}... `;
      body += o.san + ' ';
      p.make(p.moveFromUci(o.uci));
    });
    return tags.map(([k, v]) => `[${k} "${String(v).replace(/"/g, "'")}"]`).join('\n') + '\n\n' + body + (g.result || '*');
  }
  function rvFreeGame(startFen) {
    return { free: true, startFen: startFen || Position.START, moves: [], white: { name: 'White', emoji: '⚪' }, black: { name: 'Black', emoji: '⚫' } };
  }

  // ---- wiring
  function rvAct(act) {
    if (act === 'start') { rv.tab = 'moves'; rvGoto(Math.max(1, rv.ply)); }
    else if (act === 'back') { if (rv.explore) rvGoto(rv.explore.base); }
    else if (act === 'retry') rvRetryStart();
    else if (act === 'reveal') { if (rv.retry) { rv.retry.reveal = true; rvSync(); rvRender(); } }
    else if (act === 'done') { if (rv.retry) rvGoto(rv.retry.ply + 1); }
    else if (act === 'review-free') {
      rv.game.free = false;
      rv.game.result = '*';
      rv.tab = 'summary';
      rv.opening = rvOpeningName();
      rvGoto(0);
      rvAnalyze();
    }
  }
  $('#review-card').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.dataset.game != null) { rvLoad(loadGames()[Number(b.dataset.game)]); return; }
    if (b.dataset.depth) {
      rv.depth = b.dataset.depth;
      localStorage.setItem('bb.rvDepth', rv.depth);
      $$('#rv-depth button').forEach((x) => x.classList.toggle('active', x === b));
      return;
    }
    if (!rv.game) return;
    if (b.dataset.nav) rvNav(b.dataset.nav);
    else if (b.dataset.ply) { if (!rv.game.free) rv.tab = 'moves'; rvGoto(Number(b.dataset.ply)); }
    else if (b.dataset.tab) { rv.tab = b.dataset.tab; rvRender(); }
    else if (b.dataset.jump) rvJump(b.dataset.jump, Number(b.dataset.side));
    else if (b.dataset.act) rvAct(b.dataset.act);
  });
  $('#rv-graph').addEventListener('click', (e) => {
    if (!rv.game || !rv.objs.length) return;
    const r = e.currentTarget.getBoundingClientRect();
    const ply = Math.round(((e.clientX - r.left) / r.width) * rv.objs.length);
    if (ply > 0 && !rv.game.free) rv.tab = 'moves';
    rvGoto(ply);
  });
  $('#rv-back').addEventListener('click', rvShowHome);
  $('#rv-free').addEventListener('click', () => rvLoad(rvFreeGame()));
  // ---- the "Review any game" box on the Analyze home screen
  const imp = { src: localStorage.getItem('bb.importSrc') || 'paste', parsed: null, idx: 0, timer: 0, gen: 0, acct: [], acctFor: '' };
  const SRC_NAME = { chesscom: 'chess.com', lichess: 'lichess' };
  function impSetSrc(src, fetchNow = true) {
    imp.src = src;
    localStorage.setItem('bb.importSrc', src);
    $$('#rv-src button').forEach((b) => b.classList.toggle('active', b.dataset.src === src));
    $('#rv-src-paste').classList.toggle('hidden', src !== 'paste');
    $('#rv-src-account').classList.toggle('hidden', src === 'paste');
    if (src === 'paste') { impRenderPreview(); return; }
    $('#rv-preview').innerHTML = '';
    const input = $('#rv-acct');
    input.placeholder = `Your ${SRC_NAME[src]} username`;
    input.value = accounts[src] || '';
    $('#rv-acct-msg').textContent = '';
    $('#rv-acct-games').innerHTML = '';
    if (accounts[src] && fetchNow) impFetchAccount(src, accounts[src]);
  }
  function impOnHome() {
    if (imp.src === 'paste') return;
    if (accounts[imp.src] && imp.acctFor !== accounts[imp.src]) impFetchAccount(imp.src, accounts[imp.src]);
    else if (imp.acct.length) impRenderAccount();
  }
  function impParseNow() {
    clearTimeout(imp.timer);
    const text = $('#rv-pgn').value.trim();
    $('#rv-pgn-err').textContent = '';
    if (!text) { imp.parsed = null; impRenderPreview(); return; }
    const li = /lichess\.org\/(?:game\/export\/)?(\w{8})(\w{4})?\b/.exec(text);
    if (li && text.length < 200) { impFetchLichessGame(li[1]); return; }
    if (/chess\.com\/(?:analysis\/)?game\/(live|daily)\//.test(text) && text.length < 200) {
      imp.parsed = null; impRenderPreview();
      $('#rv-pgn-err').innerHTML = 'chess.com links can’t be opened directly. Use the <b>chess.com</b> button above with your username, or on the game page tap <b>Share → PGN → Copy</b> and paste that here.';
      return;
    }
    imp.parsed = parsePgnText(text);
    imp.idx = 0;
    impRenderPreview();
  }
  async function impFetchLichessGame(id) {
    const gen = ++imp.gen;
    $('#rv-preview').innerHTML = '<div class="muted small rv-prev">Fetching that game from lichess…</div>';
    try {
      const r = await fetch(`https://lichess.org/game/export/${id}?clocks=false&evals=false`);
      if (gen !== imp.gen) return;
      if (!r.ok) throw new Error(r.status === 404 ? 'notfound' : 'http');
      imp.parsed = parsePgnText(await r.text());
    } catch (e) {
      if (gen !== imp.gen) return;
      imp.parsed = { error: e.message === 'notfound' ? 'lichess doesn’t know that game. Check the link.' : 'I couldn’t reach lichess. Are you online?' };
    }
    imp.idx = 0;
    impRenderPreview();
  }
  function impGameLine(g, noDate) {
    const bits = [];
    if (g.tc) bits.push('⏱ ' + tcLabel(g.tc));
    if (g.date && !noDate) bits.push(new Date(g.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }));
    bits.push(plural(Math.ceil(g.moves.length / 2), 'move'));
    const op = importOpening(g);
    if (op) bits.push(op.split(':')[0]);
    return bits.join(' · ');
  }
  const impResult = (g) => (g.result === '1-0' ? `${g.white.name} won` : g.result === '0-1' ? `${g.black.name} won` : g.result === '1/2-1/2' ? 'Draw' : 'Unfinished') + (g.how ? ' ' + g.how : '');
  const impName = (s) => `<b>${esc(s.name)}</b>${s.rating ? ` <span class="muted">(${s.rating})</span>` : ''}`;
  // show the previewed game's final position on the board (only on the Analyze home screen)
  function impShowOnBoard(fen, moves, flip) {
    if (state.view !== 'review' || rv.game) return;
    const p = new Position(fen || Position.START);
    let last = null;
    for (const u of moves || []) { const m = p.moveFromUci(u); if (!m) break; p.make(m); last = [mFrom(m), mTo(m)]; }
    state.pos = p; state.lastMove = last; state.player = flip ? BLACK : WHITE; state.selected = -1;
    renderAll();
  }
  function impRenderPreview() {
    const el = $('#rv-preview'), r = imp.parsed;
    if (imp.src !== 'paste' || !r || r.error) impShowOnBoard();
    if (imp.src !== 'paste' || !r) { el.innerHTML = ''; return; }
    if (r.error) { el.innerHTML = ''; $('#rv-pgn-err').textContent = r.error; return; }
    if (r.fenOnly) {
      impShowOnBoard(r.startFen, [], fenTurn(r.startFen) === BLACK);
      el.innerHTML = `<div class="rv-prev"><div><b>A position</b> · ${fenTurn(r.startFen) === WHITE ? 'White' : 'Black'} to move</div>
        <div class="row gap wrap"><button class="btn primary tiny" data-imp="fen">♟ Open it on the analysis board</button></div></div>`;
      return;
    }
    const g = r.games[imp.idx], guess = guessSide(g);
    impShowOnBoard(g.startFen, g.moves, guess === BLACK);
    const pick = r.games.length > 1 ? `<select id="rv-imp-pick" class="rv-imp-pick">${r.games.map((x, i) =>
      `<option value="${i}"${i === imp.idx ? ' selected' : ''}>Game ${i + 1}: ${esc(x.white.name)} vs ${esc(x.black.name)} (${x.result})</option>`).join('')}</select>` : '';
    const btn = (side, label) => `<button class="btn tiny${guess === side ? ' primary' : ''}" data-imp="${side === WHITE ? 'w' : 'b'}">${label}</button>`;
    el.innerHTML = `<div class="rv-prev">${pick}
      <div class="rv-prev-head">${impName(g.white)} <span class="muted">vs</span> ${impName(g.black)}</div>
      <div class="small muted">${esc(impGameLine(g))} · ${esc(impResult(g))}</div>
      ${g.warn ? `<div class="small rv-warn">⚠️ ${esc(g.warn)}</div>` : ''}
      <div class="small rv-prev-q">${guess != null ? `You were <b>${guess === WHITE ? 'White' : 'Black'}</b>, right? Tap to review:` : 'Which side were you? Your coach learns from your moves.'}</div>
      <div class="row gap wrap">${btn(WHITE, `♔ I was ${esc(g.white.name)}`)}${btn(BLACK, `♚ I was ${esc(g.black.name)}`)}
        <button class="btn tiny ghost" data-imp="n">Just analyze it</button></div></div>`;
    $('#rv-pgn-err').textContent = '';
  }
  async function impFetchAccount(src, user) {
    user = user.trim().replace(/^@/, '').replace(/^https?:\/\/\S+\/(member|@)\//i, '').replace(/\/.*$/, '');
    if (!user) return;
    const gen = ++imp.gen, msg = $('#rv-acct-msg');
    msg.textContent = `Looking up ${user} on ${SRC_NAME[src]}…`;
    $('#rv-acct-games').innerHTML = '';
    let games = [];
    try {
      if (src === 'chesscom') {
        const r = await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(user.toLowerCase())}/games/archives`);
        if (r.status === 404) throw new Error('notfound');
        if (!r.ok) throw new Error('http');
        const months = ((await r.json()).archives || []).slice(-3).reverse();
        for (const url of months) {
          const j = await (await fetch(url)).json();
          for (const x of (j.games || []).slice().reverse()) if (x.rules === 'chess' && x.pgn) games.push({ pgn: x.pgn, end: x.end_time * 1000 });
          if (games.length >= 25 || gen !== imp.gen) break;
        }
      } else {
        const r = await fetch(`https://lichess.org/api/games/user/${encodeURIComponent(user)}?max=25&pgnInJson=true&clocks=false&evals=false&opening=true`, { headers: { Accept: 'application/x-ndjson' } });
        if (r.status === 404) throw new Error('notfound');
        if (!r.ok) throw new Error('http');
        for (const line of (await r.text()).split('\n')) {
          if (!line.trim()) continue;
          const x = JSON.parse(line);
          if (/^(standard|fromPosition)$/.test(x.variant) && x.pgn) games.push({ pgn: x.pgn, end: x.lastMoveAt });
        }
      }
    } catch (e) {
      if (gen !== imp.gen) return;
      msg.textContent = e.message === 'notfound' ? `I couldn’t find “${user}” on ${SRC_NAME[src]}. Check the spelling.` : `I couldn’t reach ${SRC_NAME[src]}. Are you online?`;
      return;
    }
    if (gen !== imp.gen) return;
    accounts[src] = user;
    saveAccounts();
    imp.acct = games.slice(0, 25).map((x) => { const r = parsePgnText(x.pgn); return r.games ? Object.assign(r.games[0], { end: x.end }) : null; }).filter(Boolean);
    imp.acctFor = user;
    impRenderAccount();
  }
  function impRenderAccount() {
    const user = imp.acctFor.toLowerCase(), have = new Map(loadGames().map((g) => [g.id, g]));
    $('#rv-acct-msg').textContent = imp.acct.length ? `${imp.acct.length} recent games for ${imp.acctFor}. Tap one to review it.` : `No recent standard games for ${imp.acctFor}.`;
    $('#rv-acct-games').innerHTML = imp.acct.map((g, i) => {
      const side = g.white.name.toLowerCase() === user ? WHITE : g.black.name.toLowerCase() === user ? BLACK : null;
      const opp = side === BLACK ? g.white : g.black;
      const res = g.result === '1/2-1/2' ? 'draw' : side == null || g.result === '*' ? null : (g.result === '1-0') === (side === WHITE) ? 'won' : 'lost';
      const done = have.get(importId(g));
      const acc = done && done.analysis && done.analysis.acc ? ` · ✓ ${done.analysis.acc}%` : done ? ' · ✓ opened' : '';
      const when = new Date(g.end || g.date || Date.now()).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      return `<button class="rv-game" data-acct="${i}"><span class="avatar">${side === BLACK ? '♚' : '♔'}</span><span class="rv-game-main"><b>vs ${esc(opp.name)}${opp.rating ? ` (${opp.rating})` : ''}</b>
        ${res ? `<span class="res res-${res}">${{ won: 'Won', lost: 'Lost', draw: 'Draw' }[res]}</span>` : ''}<span class="small muted">${esc(impGameLine(g, true))} · ${when}${acc}</span></span><span class="rv-go">Review ›</span></button>`;
    }).join('');
  }
  $('#rv-src').addEventListener('click', (e) => { const b = e.target.closest('[data-src]'); if (b) impSetSrc(b.dataset.src); });
  $('#rv-pgn').addEventListener('input', () => { clearTimeout(imp.timer); imp.timer = setTimeout(impParseNow, 350); });
  $('#rv-pgn').addEventListener('paste', () => setTimeout(impParseNow, 0));
  $('#rv-clip').addEventListener('click', async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (!t.trim()) { toast('Your clipboard is empty. Copy a game first.'); return; }
      $('#rv-pgn').value = t; impParseNow();
    } catch (e) { $('#rv-pgn').focus(); toast('Press Ctrl+V (or long-press → Paste) in the box'); }
  });
  $('#rv-file-btn').addEventListener('click', () => $('#rv-file').click());
  async function impLoadFile(file) {
    if (!file) return;
    if (file.size > 3e6) { toast('That file is too big for one game list'); return; }
    impSetSrc('paste');
    $('#rv-pgn').value = await file.text();
    impParseNow();
  }
  $('#rv-file').addEventListener('change', (e) => { impLoadFile(e.target.files[0]); e.target.value = ''; });
  $('#rv-preview').addEventListener('change', (e) => { if (e.target.id === 'rv-imp-pick') { imp.idx = Number(e.target.value); impRenderPreview(); } });
  $('#rv-preview').addEventListener('click', (e) => {
    const b = e.target.closest('[data-imp]');
    if (!b || !imp.parsed) return;
    if (b.dataset.imp === 'fen') { rvLoad(rvFreeGame(imp.parsed.startFen)); return; }
    importGame(imp.parsed.games[imp.idx], b.dataset.imp === 'w' ? WHITE : b.dataset.imp === 'b' ? BLACK : null);
  });
  $('#rv-acct-form').addEventListener('submit', (e) => { e.preventDefault(); impFetchAccount(imp.src, $('#rv-acct').value); });
  $('#rv-acct-games').addEventListener('click', (e) => {
    const b = e.target.closest('[data-acct]');
    if (!b) return;
    const g = imp.acct[Number(b.dataset.acct)], user = imp.acctFor.toLowerCase();
    importGame(g, g.white.name.toLowerCase() === user ? WHITE : g.black.name.toLowerCase() === user ? BLACK : null);
  });
  // Ctrl+V anywhere on the Analyze home screen, or drop a .pgn file on it
  document.addEventListener('paste', (e) => {
    if (state.view !== 'review' || rv.game || e.target.closest('input, textarea, [contenteditable]')) return;
    const t = (e.clipboardData && e.clipboardData.getData('text')) || '';
    if (!t.trim()) return;
    e.preventDefault();
    impSetSrc('paste');
    $('#rv-pgn').value = t;
    impParseNow();
  });
  const card = $('#review-card');
  card.addEventListener('dragover', (e) => { if (!rv.game && e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); card.classList.add('rv-drop'); } });
  card.addEventListener('dragleave', (e) => { if (!card.contains(e.relatedTarget)) card.classList.remove('rv-drop'); });
  card.addEventListener('drop', (e) => {
    card.classList.remove('rv-drop');
    if (rv.game || !e.dataTransfer || !e.dataTransfer.files.length) return;
    e.preventDefault();
    impLoadFile(e.dataTransfer.files[0]);
  });
  impSetSrc(['paste', 'chesscom', 'lichess'].includes(imp.src) ? imp.src : 'paste', false);
  $('#rv-key').addEventListener('click', rvKeyMoment);
  $('#rv-best').addEventListener('click', () => { rv.showBest = !rv.showBest; renderArrows(); rvRender(); if (rv.showBest && (rv.explore || rv.game.free)) rvLive(); });
  $('#rv-flip').addEventListener('click', () => { state.manualFlip = !state.manualFlip; renderAll(); });
  $('#rv-pgn-copy').addEventListener('click', () => {
    const pgn = rvPgn();
    const done = () => toast('PGN copied to the clipboard');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(pgn).then(done, () => { window.prompt('Copy this PGN:', pgn); });
    else window.prompt('Copy this PGN:', pgn);
  });
  window.addEventListener('resize', () => { if (state.view === 'review' && rv.game) rvGraph(); });

  // ======================================================================
  // OPENINGS trainer: learn a line move by move, then practice it from memory
  // ======================================================================
  const OPS = window.OPENINGS || [];
  for (const o of OPS) for (const l of o.lines) {
    const p = new Position(Position.START);
    l.ucis = [];
    for (const [san] of l.full) {
      const legal = p.legalMoves();
      const m = legal.find((x) => p.san(x, legal) === san);
      if (!m) break;
      l.ucis.push(p.uci(m));
      p.make(m);
    }
  }
  const opProg = (() => { try { return JSON.parse(localStorage.getItem('bb.openings') || '{}'); } catch (e) { return {}; } })();
  const opSaveProg = () => { try { localStorage.setItem('bb.openings', JSON.stringify(opProg)); } catch (e) { /* storage full */ } };
  const op = { screen: 'home', opening: null, line: null, all: false, mode: 'learn', played: [], log: [], wrong: 0, hint: 0, mistakes: 0, done: false, waiting: false, flash: null, timer: 0, gen: 0 };
  const opSide = () => (op.opening && op.opening.side === 'b' ? BLACK : WHITE);
  const lineStatus = (l) => { const p = opProg[l.id] || {}; return p.clean ? 'mastered' : p.runs || p.learned ? 'learning' : 'new'; };
  const prefixOk = (l) => op.played.every((u, k) => l.ucis[k] === u);
  const opCands = () => (op.all ? op.opening.lines : [op.line]).filter((l) => l.ucis.length >= op.played.length && prefixOk(l));
  function opOptions() {
    const k = op.played.length, out = new Map();
    for (const l of opCands()) {
      if (l.ucis.length <= k) continue;
      const u = l.ucis[k];
      if (!out.has(u)) out.set(u, { uci: u, san: l.full[k][0], note: l.full[k][1], lines: [] });
      out.get(u).lines.push(l);
    }
    return out;
  }
  const turnAfter = (n) => (n % 2 === 0 ? WHITE : BLACK);
  const plyLabel = (k, san) => `${Math.floor(k / 2) + 1}${k % 2 === 0 ? '.' : '…'} ${san}`;

  function opEnter() {
    if (op.screen === 'session' && op.opening) { opScreens(); opSync(); opRender(); if (!op.done) opSchedule(); }
    else if (op.screen === 'detail' && op.opening) opShowDetail(op.opening);
    else opShowHome();
  }
  function opLeave() { clearTimeout(op.timer); op.gen++; op.waiting = false; }
  function opScreens() {
    $('#op-home').classList.toggle('hidden', op.screen !== 'home');
    $('#op-detail').classList.toggle('hidden', op.screen !== 'detail');
    $('#op-session').classList.toggle('hidden', op.screen !== 'session');
    $('#op-avatar').textContent = world().coach.emoji;
  }
  function opSetBoard(ucis, player, anim) {
    const p = new Position(Position.START), objs = [];
    for (const u of ucis) {
      const m = p.moveFromUci(u);
      const legal = p.legalMoves();
      objs.push({ uci: u, san: p.san(m, legal), color: p.turn, capture: !!(mFlags(m) & F_CAPTURE), from: mFrom(m), to: mTo(m) });
      p.make(m);
    }
    state.pos = p; state.moves = objs; state.startFen = Position.START; state.player = player;
    const last = objs[objs.length - 1];
    state.lastMove = last ? [last.from, last.to] : null;
    state.selected = -1;
    renderAll(anim);
  }
  function opShowHome() {
    opLeave();
    op.screen = 'home'; op.opening = null;
    opScreens();
    const due = dueLines();
    $('#op-list').innerHTML = (due.length ? `<button class="op-due" data-act="due"><span>🔁</span><span><b>${plural(due.length, 'line')} to review today</b><span class="small muted">Quick practice keeps them in your memory</span></span><span class="co-arrow">›</span></button>` : '') + OPS.map((o, i) => {
      const done = o.lines.filter((l) => lineStatus(l) === 'mastered').length;
      return `<button class="op-card" data-op="${i}"><span class="op-emoji">${o.emoji}</span><span class="op-main"><b>${esc(o.name)}</b>
        <span class="small muted">${esc(o.tagline)}</span>
        <span class="op-meta"><span class="pill">${o.side === 'w' ? 'You play White' : 'You play Black'}</span><span class="pill">${esc(o.level)}</span></span>
        <span class="op-prog"><i style="width:${((100 * done) / o.lines.length).toFixed(0)}%"></i></span>
        <span class="small muted">${done}/${o.lines.length} lines mastered</span></span></button>`;
    }).join('');
    state.manualFlip = false;
    opSetBoard([], WHITE);
  }
  function opShowDetail(o) {
    opLeave();
    op.screen = 'detail'; op.opening = o; op.done = false;
    opScreens();
    $('#op-detail').innerHTML = `
      <div class="rv-top"><button class="btn tiny ghost" data-act="home">‹ Openings</button>
        <div class="rv-title"><b>${o.emoji} ${esc(o.name)}</b><span class="small muted">${o.side === 'w' ? 'You play White' : 'You play Black'} · ${esc(o.level)}</span></div></div>
      <p class="op-about">${esc(o.about)}</p>
      <div class="field-label">Key ideas</div>
      <ul class="op-ideas">${o.ideas.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      ${o.plans ? `<div class="field-label">Plans after the opening</div><ul class="op-ideas op-plans">${o.plans.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      <div class="field-label">Lines</div>
      <div class="op-lines">${o.lines.map((l) => {
        const st = lineStatus(l), p = opProg[l.id] || {};
        return `<div class="op-line ${st}"><span class="op-dot" title="${st}">${st === 'mastered' ? '⭐' : st === 'learning' ? '◐' : '○'}</span>
          <span class="op-line-main"><b>${esc(l.name)}</b><span class="small muted">${Math.ceil(l.full.length / 2)} moves${l.mate ? ' · ends in mate!' : ''}${p.clean ? ` · ${p.clean} clean run${p.clean > 1 ? 's' : ''}` : ''}</span></span>
          <button class="btn tiny" data-line="${l.id}" data-mode="learn">Learn</button><button class="btn tiny primary" data-line="${l.id}" data-mode="practice">Practice</button></div>`;
      }).join('')}</div>
      <button class="btn primary op-all" data-act="all">🎯 Practice all lines, mixed</button>`;
    state.manualFlip = false;
    opSetBoard(o.lines[0].ucis, opSide());
  }
  function opStart(line, mode) {
    opLeave();
    op.screen = 'session'; op.line = line; op.all = !line; op.mode = line ? mode : 'practice';
    op.played = []; op.log = []; op.wrong = 0; op.hint = 0; op.mistakes = 0; op.done = false; op.waiting = false; op.flash = null;
    if (line && op.mode === 'learn' && line.branch) {
      op.played = line.ucis.slice(0, line.branch);
      const k = line.branch - 1;
      op.log = [{ label: 'New line', note: `It branches off after ${plyLabel(k, line.full[k][0])}. Press ◀ to see the earlier moves.` }];
    }
    state.manualFlip = false;
    opScreens(); opSync(); opSchedule(op.played.length ? 900 : 700);
  }
  function opSync(anim) { opSetBoard(op.played, opSide(), anim); }
  function opSchedule(delay) {
    clearTimeout(op.timer);
    if (!opOptions().size) { opComplete(); return; }
    if (state.pos.turn !== opSide()) {
      op.waiting = true;
      const g = op.gen;
      op.timer = setTimeout(() => { if (g === op.gen && state.view === 'openings') opOpponentMove(); }, delay != null ? delay : 650);
    } else op.waiting = false;
    opRender();
  }
  function opOpponentMove() {
    const opts = [...opOptions().values()];
    if (!opts.length) { opComplete(); return; }
    opPlay(op.all ? opts[Math.floor(Math.random() * opts.length)] : opts[0], false);
  }
  function opPlay(opt, byUser, dragged) {
    const m = state.pos.moveFromUci(opt.uci);
    const capture = !!(mFlags(m) & F_CAPTURE);
    const k = op.played.length;
    op.played.push(opt.uci);
    if (op.all) { const keep = opt.lines; op.cands = keep; }
    op.log.push({ label: plyLabel(k, opt.san), note: opt.note, ok: byUser && op.mode === 'practice' });
    op.log = op.log.filter((e) => e.label !== 'New line').slice(-2);
    op.wrong = 0; op.hint = 0; op.flash = null; op.waiting = false;
    opSync(dragged ? null : { from: mFrom(m), to: mTo(m) });
    if (state.pos.inCheck()) sfx.check(); else if (capture) sfx.capture(); else sfx.move();
    opSchedule(byUser ? 750 : 650);
  }
  function opCanMove() { return op.screen === 'session' && !op.done && !op.waiting && state.pos.turn === opSide(); }
  function opUserMove(m, dragged) {
    const uci = state.pos.uci(m), san = state.pos.san(m);
    const opts = opOptions(), hit = opts.get(uci);
    if (hit) { opPlay(hit, true, dragged); return; }
    op.wrong++;
    if (op.mode === 'practice') op.mistakes++;
    const want = [...opts.values()][0];
    const sib = op.opening.lines.find((l) => l !== op.line && l.ucis.length > op.played.length && prefixOk(l) && l.ucis[op.played.length] === uci);
    if (op.mode === 'learn') op.flash = `In this line the move is <b>${esc(want.san)}</b>. Follow the blue arrow.`;
    else if (sib && !op.all) op.flash = `<b>${esc(san)}</b> is the move in “${esc(sib.name)}”. This line goes differently. Try again!`;
    else op.flash = `<b>${esc(san)}</b> isn’t the move here.${opWhyNot(m, want.uci)} ${op.wrong >= 3 ? 'Follow the arrow.' : op.wrong >= 2 ? 'I’ve outlined the piece to move.' : 'Think about the opening’s ideas and try again.'}`
      + (op.wrong >= 2 && want.note ? `<div class="op-idea">💭 The idea here: ${esc(want.note)}</div>` : '');
    if (op.mode === 'practice') op.hint = Math.max(op.hint, op.wrong >= 3 ? 2 : op.wrong >= 2 ? 1 : 0);
    sfx.bad();
    state.selected = -1;
    renderBoard();
    const sqEl = boardEl.querySelector(`.sq[data-sq="${mTo(m)}"]`);
    if (sqEl) sqEl.classList.add('flash-bad');
    opRender();
  }
  function opComplete() {
    if (op.done) return;
    op.done = true; op.waiting = false;
    const pool2 = op.all ? op.opening.lines : [op.line];
    const finished = pool2.find((l) => l.ucis.length === op.played.length && prefixOk(l)) || op.line;
    if (finished) {
      const p = opProg[finished.id] || (opProg[finished.id] = {});
      if (op.mode === 'learn') { p.learned = true; if (!p.due) p.due = Date.now(); }
      else {
        p.runs = (p.runs || 0) + 1;
        if (!op.mistakes) p.clean = (p.clean || 0) + 1;
        // spaced review: a clean run pushes the next review further out (1, 3, 8, 20... days)
        p.ivl = op.mistakes ? 1 : Math.min(60, Math.max(1, Math.round((p.ivl || 0.4) * 2.5)));
        p.due = Date.now() + p.ivl * 864e5 - 2 * 36e5;
      }
      opSaveProg();
    }
    op.finished = finished;
    sfx.good();
    opRender();
    bump('openings');
    setTimeout(checkAchievements, 700);
  }
  function opBack() {
    if (!op.played.length || (op.line && op.mode === 'learn' && op.played.length <= 0)) return;
    opLeave();
    op.done = false; op.flash = null; op.hint = 0; op.wrong = 0;
    op.played.pop();
    if (op.mode === 'practice' && op.played.length && turnAfter(op.played.length) !== opSide()) op.played.pop();
    op.log = [];
    const k = op.played.length - 1;
    const l = opCands()[0];
    if (k >= 0 && l) op.log.push({ label: plyLabel(k, l.full[k][0]), note: l.full[k][1] });
    opSync();
    opRender();
  }
  function opForward() {
    if (op.done) return;
    if (op.waiting) { clearTimeout(op.timer); opOpponentMove(); return; }
    const opts = [...opOptions().values()];
    if (opts.length) opPlay(opts[0], false);
  }
  function opKey(key) {
    if (op.screen !== 'session') return false;
    if (key === 'ArrowLeft') { opBack(); return true; }
    if (key === 'ArrowRight' && op.mode === 'learn') { opForward(); return true; }
    return false;
  }
  function opArrow() {
    if (op.screen !== 'session' || op.done || op.waiting || state.pos.turn !== opSide()) return null;
    if (op.mode !== 'learn' && op.hint < 2) return null;
    const first = opOptions().values().next().value;
    return first ? first.uci : null;
  }
  function opHintFrom() {
    if (op.screen !== 'session' || op.done || op.mode !== 'practice' || op.hint !== 1 || state.pos.turn !== opSide()) return null;
    const first = opOptions().values().next().value;
    return first ? first.uci : null;
  }
  function opStrips() {
    const o = op.opening;
    const you = meHtml(o ? `<span class="prating">playing ${sideName(opSide())}</span>` : '');
    if (!o) return ['<div class="avatar">📚</div><span class="pname">Openings</span>', you];
    const sub = op.screen === 'session' ? (op.line ? op.line.name : 'All lines, mixed') : o.tagline;
    return [`<div class="avatar">${o.emoji}</div><span class="pname">${esc(o.name)}</span><span class="prating">${esc(sub)}</span>`, you];
  }
  function opRender() {
    if (op.screen !== 'session' || state.view !== 'openings') return;
    const o = op.opening, l = op.line;
    $('#op-title').innerHTML = `<b>${o.emoji} ${esc(o.name)}</b><span class="small muted">${esc(l ? l.name : 'All lines, mixed')}</span>`;
    $('#op-mode').classList.toggle('hidden', op.all);
    $$('#op-mode button').forEach((b) => b.classList.toggle('active', b.dataset.mode === op.mode));
    const target = Math.max(op.played.length, ...opCands().map((x) => x.ucis.length)) || 1;
    $('#op-bar-fill').style.width = ((100 * op.played.length) / target).toFixed(0) + '%';
    // the coach bubble: last notes + what to do now
    let html = op.log.map((e) => `<div class="op-note${e.ok ? ' ok' : ''}"><b>${esc(e.label)}</b> ${esc(e.note || '')}</div>`).join('');
    const yourTurn = state.pos.turn === opSide();
    if (op.done) {
      html += `<div class="op-done">🎉 <b>Line complete!</b> ${op.mode === 'practice'
        ? (op.mistakes ? `${op.mistakes} slip${op.mistakes > 1 ? 's' : ''} this time. Go again for a clean run!` : 'A perfect run, no slips! ⭐')
        : 'Now try it from memory in Practice mode.'}${o.lines.indexOf(op.finished) > -1 && op.finished && op.finished.mate ? ' (And that’s checkmate! 😄)' : ''}</div>`;
    } else if (op.flash) html += `<div class="op-flash">✗ ${op.flash}</div>`;
    else if (op.waiting) html += `<div class="op-wait">${sideName(state.pos.turn)} is replying…</div>`;
    else if (yourTurn) {
      const first = opOptions().values().next().value;
      if (op.mode === 'learn' && first) html += `<div class="op-prompt">Your move: play <b>${esc(first.san)}</b>. ${esc(first.note)}</div>`;
      else html += `<div class="op-prompt">Your move!${op.played.length === 0 ? ` You’re ${sideName(opSide())}.` : ''} What does the ${esc(o.name)} want here?</div>`;
    }
    $('#op-bubble').innerHTML = html;
    // moves so far (and the rest of the line, faded, while learning)
    const showAll = op.mode === 'learn' && l;
    const list = showAll ? l.full.map((x) => x[0]) : op.played.map((u, k) => (opCands()[0] || l || {}).full ? (opCands()[0] || l).full[k][0] : u);
    $('#op-moves').innerHTML = list.map((san, k) => `${k % 2 === 0 ? `<b>${k / 2 + 1}.</b>` : ''}<span class="${k === op.played.length - 1 ? 'cur' : k >= op.played.length ? 'future' : ''}">${esc(san)}</span>`).join(' ') || '<span class="muted">Moves will appear here.</span>';
    // buttons
    let ctl;
    if (op.done) {
      ctl = '<button class="btn" data-act="again">↺ Again</button>'
        + (op.mode === 'learn' ? '<button class="btn primary" data-act="practice">🎯 Practice it</button>' : '<button class="btn primary" data-act="next">Next line ›</button>')
        + `<button class="btn" data-act="playbot">⚔️ Play on vs ${state.bot.emoji} ${esc(state.bot.name)}</button>`
        + (dueLines().length ? `<button class="btn" data-act="nextdue">🔁 Next review (${dueLines().length})</button>` : '');
    } else {
      ctl = `<button class="btn" data-act="back" ${op.played.length ? '' : 'disabled'}>◀ Back</button>`
        + (op.mode === 'learn' ? '<button class="btn primary" data-act="fwd">Next ▶</button>' : `<button class="btn" data-act="hint" ${yourTurn && !op.waiting ? '' : 'disabled'}>💡 Hint</button>`)
        + '<button class="btn ghost" data-act="restart">↺ Restart</button>';
    }
    $('#op-controls').innerHTML = ctl;
  }
  function opNextLine() {
    const lines = op.opening.lines, i = lines.indexOf(op.finished || op.line);
    const order = lines.slice(i + 1).concat(lines.slice(0, i + 1));
    const next = order.find((l) => lineStatus(l) !== 'mastered') || order[0];
    opStart(next, lineStatus(next) === 'new' ? 'learn' : 'practice');
  }
  function opPlayBot() {
    const moves = op.played.slice(), player = opSide(), name = op.opening.name;
    if (state.savedGame) toast('Starting a fresh game (your paused one is closed).');
    state.savedGame = null;
    switchView('play');
    startGame({ moves, player, name });
  }
  function opAct(act) {
    if (act === 'home') opShowHome();
    else if (act === 'lines') opShowDetail(op.opening);
    else if (act === 'all') opStart(null, 'practice');
    else if (act === 'back') opBack();
    else if (act === 'fwd') opForward();
    else if (act === 'hint') {
      op.hint = Math.min(2, op.hint + 1);
      if (op.mode === 'practice') op.mistakes++;
      op.flash = null;
      renderBoard();
      opRender();
    } else if (act === 'restart' || act === 'again') opStart(op.all ? null : op.line, op.mode);
    else if (act === 'practice') opStart(op.line, 'practice');
    else if (act === 'next') opNextLine();
    else if (act === 'playbot') opPlayBot();
    else if (act === 'due' || act === 'nextdue') opStartDue();
  }
  $('#openings-card').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.dataset.op != null) opShowDetail(OPS[Number(b.dataset.op)]);
    else if (b.dataset.line) opStart(op.opening.lines.find((l) => l.id === b.dataset.line), b.dataset.mode);
    else if (b.dataset.mode && b.closest('#op-mode')) { if (op.line && b.dataset.mode !== op.mode) opStart(op.line, b.dataset.mode); }
    else if (b.dataset.act) opAct(b.dataset.act);
  });

  // ======================================================================
  // ACTIVITY: what you practiced each day (for the coach's daily plan and your streak)
  // ======================================================================
  const dayKey = (d) => { d = d || new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const activity = (() => { try { return JSON.parse(localStorage.getItem('bb.activity') || '{}'); } catch (e) { return {}; } })();
  function bump(kind, n) {
    const k = dayKey();
    const a = activity[k] || (activity[k] = {});
    a[kind] = (a[kind] || 0) + (n || 1);
    const keys = Object.keys(activity).sort();
    while (keys.length > 150) delete activity[keys.shift()];
    localStorage.setItem('bb.activity', JSON.stringify(activity));
  }
  const todayAct = () => activity[dayKey()] || {};
  function streak() {
    let n = 0;
    const d = new Date();
    if (!activity[dayKey(d)]) d.setDate(d.getDate() - 1);
    while (activity[dayKey(d)]) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  const rnd = (n) => Math.floor(Math.random() * n);
  const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
  const plural = (n, w, ws) => `${n} ${n === 1 ? w : ws || w + 's'}`;

  // ======================================================================
  // PUZZLE SETS: classic, fresh ones made by the engine, and your own mistakes
  // ======================================================================
  const CLASSIC = window.PUZZLES;
  const pzSets = { classic: CLASSIC, fresh: [], mistakes: [] };
  try { pzSets.fresh = JSON.parse(localStorage.getItem('bb.genPuzzles') || '[]'); } catch (e) { pzSets.fresh = []; }
  pzSets.fresh.forEach((p, i) => { p.num = i + 1; });
  const saveFresh = () => localStorage.setItem('bb.genPuzzles', JSON.stringify(pzSets.fresh.slice(-150)));
  state.pSet = 'classic';
  const pzIndexKey = () => (state.pSet !== 'classic' ? 'bb.puzzleIndex.' + state.pSet : 'bb.puzzleIndex');
  const pzUnsolved = (set) => pzSets[set].filter((p) => puzzleProgress[p.id] !== 'solved').length;
  const BOOK_SANS = (window.BOOK_LINES || []).map((x) => x[1].split(' '));
  function playSans(sans, upto) {
    const p = new Position(Position.START);
    for (let i = 0; i < upto && i < sans.length; i++) {
      const legal = p.legalMoves();
      const m = legal.find((x) => p.san(x, legal) === sans[i]);
      if (!m) break;
      p.make(m);
    }
    return p;
  }

  function pzEnter(setName, index) {
    pzSets.mistakes = buildMistakePuzzles();
    let set = setName || state.pSet || 'classic';
    if (!pzSets[set] || !pzSets[set].length) set = 'classic';
    state.pSet = set;
    window.PUZZLES = pzSets[set];
    let i = index != null ? index : Number(localStorage.getItem(pzIndexKey()) || 0);
    if (index == null && puzzleProgress[(window.PUZZLES[i] || {}).id] === 'solved') {
      const next = window.PUZZLES.findIndex((p) => puzzleProgress[p.id] !== 'solved');
      if (next >= 0) i = next;
    }
    loadPuzzle(Math.max(0, Math.min(i, window.PUZZLES.length - 1)));
    renderPzSets();
    if (set === 'fresh' && pzUnsolved('fresh') < 3) genPuzzles(5);
  }
  function renderPzSets() {
    const sets = [['classic', '🧩 Classic'], ['fresh', '🎲 Fresh'], ['mistakes', '🪞 Mistakes']];
    $('#pz-sets').innerHTML = sets.map(([k, label]) => {
      const n = pzSets[k].length, left = pzUnsolved(k);
      const sub = n ? (left ? `${left} to solve` : 'all solved!') : k === 'fresh' ? (pzGen.busy ? 'making…' : 'tap to make') : 'none yet';
      return `<button class="pz-set${state.pSet === k ? ' active' : ''}" data-set="${k}"><span>${label}</span><small>${sub}</small></button>`;
    }).join('');
    const extra = $('#pz-extra');
    if (state.pSet === 'fresh' || pzGen.wanted === 'fresh') {
      extra.innerHTML = `<div class="pz-gen"><button class="btn tiny" id="pz-gen-btn" ${pzGen.busy ? 'disabled' : ''}>🎲 Make 5 new puzzles</button>
        <span class="small muted">${pzGen.busy ? `Thinking up puzzles… ${pzGen.made} of ${pzGen.want} ready` : 'Made by the engine from real-looking games. Each one has one clear winning move.'}</span></div>`;
    } else if (state.pSet === 'mistakes') {
      extra.innerHTML = '<div class="small muted pz-gen">Positions from your reviewed games where you went wrong. Find the move you missed: fixing your own mistakes is the fastest way to improve.</div>';
    } else extra.innerHTML = '';
  }
  $('#pz-sets').addEventListener('click', (e) => {
    const b = e.target.closest('[data-set]');
    if (!b) return;
    const set = b.dataset.set;
    if (set === 'mistakes' && !pzSets.mistakes.length) { toast('Review a game in Analyze first. Your mistakes become puzzles here.', 2600); return; }
    if (set === 'fresh' && !pzSets.fresh.length) {
      pzGen.wanted = 'fresh';
      toast('Making your first fresh puzzles. This takes a few seconds…', 2400);
      genPuzzles(5);
      renderPzSets();
      return;
    }
    pzEnter(set);
  });
  $('#pz-extra').addEventListener('click', (e) => { if (e.target.closest('#pz-gen-btn')) genPuzzles(5); });

  // Your own mistakes from reviewed games, as puzzles.
  function buildMistakePuzzles() {
    const out = [];
    for (const g of loadGames()) {
      if (!g.analysis || g.player == null || !g.analysis.evals) continue;
      const ev = g.analysis.evals;
      const p = new Position(g.startFen || Position.START);
      const opp = (g.player === WHITE ? g.black : g.white) || { name: 'the bot' };
      for (let i = 0; i < g.moves.length; i++) {
        const E = ev[i], F = ev[i + 1];
        if (p.turn === g.player && E && F && E.uci && E.uci !== g.moves[i] && !F.over) {
          const loss = winPct(toCp(E.score)) - winPct(toCp(-F.score));
          const played = p.moveFromUci(g.moves[i]);
          if (loss >= 12 && played && p.moveFromUci(E.uci) && !BOOK.move(p, g.moves[i])) {
            const mate = E.score > MATE - 1000 ? Math.ceil((MATE - E.score) / 2) : 0;
            const isMate = mate && mate <= 3 && E.pv && E.pv.length >= mate * 2 - 1;
            out.push({
              id: `m${g.id}-${i}`, title: `Your game vs ${opp.name}`, theme: loss >= 22 ? 'Your blunder' : 'Your mistake',
              fen: p.fen(), goal: isMate ? 'mate' : 'win', n: isMate ? mate : 1,
              solution: isMate ? E.pv.slice(0, mate * 2 - 1) : [E.uci], accept: [E.uci], best: E.score, loose: !isMate,
              intro: `In your game vs ${esc(opp.name)} you played <b>${esc(p.san(played))}</b> here. There was something better. Can you find it?`,
            });
          }
        }
        const m = p.moveFromUci(g.moves[i]);
        if (!m) break;
        p.make(m);
      }
    }
    out.forEach((pz, i) => { pz.num = i + 1; });
    return out.slice(0, 80);
  }

  // ---- the puzzle generator: semi-random games until someone slips, then check the win is clear and unique
  const pzGen = { busy: false, want: 0, made: 0, workers: [], wanted: null };
  function genWorker() {
    const w = new Worker('engine.js');
    w.cb = new Map(); w.n = 0;
    w.onmessage = (e) => { const f = w.cb.get(e.data.id); w.cb.delete(e.data.id); if (f) f(e.data.res && e.data.res.error ? null : e.data.res); };
    w.onerror = () => { for (const f of w.cb.values()) f(null); w.cb.clear(); };
    w.ask = (fen, opts) => new Promise((res) => { const id = ++w.n; w.cb.set(id, res); w.postMessage({ id, type: 'think', fen, moves: [], opts }); });
    return w;
  }
  const PZ_TITLES = {
    Fork: ['Double Trouble', 'Two Birds, One Stone', 'The Fork in the Road', 'Split Decision'],
    Pin: ['Pinned Down', 'Stuck in Place', 'No Way Out'],
    'Hanging piece': ['Free Lunch', 'Left Alone', 'Up for Grabs', 'Unguarded'],
    'Win material': ['Find the Win', 'Material Matters', 'The Clever Capture', 'Count the Attackers'],
    'Mate in 1': ['One and Done', 'Checkmate Now', 'The Final Blow'],
    'Mate in 2': ['Two-Step Mate', 'Set Up the Mate', 'Checkmate Combo'],
    'Mate in 3': ['Three-Move Hunt', 'King Hunt', 'The Long Mate'],
    Check: ['Check First', 'With Tempo'],
  };
  function pzTheme(pos, uci, mateN) {
    if (mateN) return `Mate in ${mateN}`;
    const m = pos.moveFromUci(uci);
    const d = describeMove(pos, uci, {});
    const t = (d.reasons || []).join(' ').toLowerCase();
    if (/fork|two pieces|both/.test(t)) return 'Fork';
    if (/\bpin/.test(t)) return 'Pin';
    if (m && pos.board[mTo(m)] && !pos.attackers(mTo(m), pos.turn ^ 8).length) return 'Hanging piece';
    if (m && pos.board[mTo(m)] && PV[pos.board[mTo(m)] & 7] > PV[pos.board[mFrom(m)] & 7] + 60) return 'Win material';
    const test = pos.clone(); if (m) test.make(m);
    if (m && test.inCheck()) return 'Check';
    return 'Win material';
  }
  function makeGenPuzzle(p, deep, mateN) {
    const theme = pzTheme(p, deep.uci, mateN);
    const titles = PZ_TITLES[theme] || PZ_TITLES['Win material'];
    return {
      id: 'g' + Date.now().toString(36) + rnd(1e5).toString(36), title: titles[rnd(titles.length)], theme, fen: p.fen(),
      goal: mateN ? 'mate' : 'win', n: mateN || 1,
      solution: mateN ? (deep.pv && deep.pv.length >= mateN * 2 - 1 ? deep.pv.slice(0, mateN * 2 - 1) : [deep.uci]) : [deep.uci],
      accept: [deep.uci], best: deep.score, loose: !mateN, made: Date.now(),
    };
  }
  const mateIn = (s) => (s > MATE - 1000 ? Math.ceil((MATE - s) / 2) : 0);
  async function genOneGame(w) {
    const sans = BOOK_SANS.length ? BOOK_SANS[rnd(BOOK_SANS.length)] : [];
    const p = playSans(sans, 4 + rnd(Math.max(1, sans.length - 3)));
    let prev = null, lastTo = -1, lastCap = false;
    for (let ply = 0; ply < 50 && pzGen.busy; ply++) {
      if (p.gameOver()) return null;
      const fen = p.fen();
      const q = await w.ask(fen, { timeMs: 70 });
      if (!q || !q.uci) return null;
      const s = q.score, before = prev == null ? null : -prev;
      const candidate = before != null && before <= 150 && (mateIn(s) ? mateIn(s) <= 3 : s >= 230 && s - before >= 200);
      if (candidate) {
        const deep = await w.ask(fen, { timeMs: 700 });
        const dm = deep && mateIn(deep.score);
        if (deep && deep.uci && (dm ? dm <= 3 : deep.score >= 220)) {
          const alt = await w.ask(fen, { timeMs: 450, exclude: [deep.uci] });
          const altS = alt ? alt.score : -MATE;
          const unique = dm ? !(mateIn(altS) && mateIn(altS) <= dm) && altS < 350 : deep.score - altS >= 170 && altS < 170;
          const m = p.moveFromUci(deep.uci);
          const recapture = m && lastCap && mTo(m) === lastTo && !dm;
          if (unique && m && !recapture) return makeGenPuzzle(p, deep, dm);
        }
      }
      // keep the game going: usually the engine's move, sometimes a slip (that's where puzzles come from)
      const legal = p.legalMoves();
      const mv = Math.random() < 0.28 ? legal[rnd(legal.length)] : p.moveFromUci(q.uci);
      lastCap = !!p.board[mTo(mv)]; lastTo = mTo(mv);
      prev = s;
      p.make(mv);
    }
    return null;
  }
  async function genPuzzles(count) {
    if (pzGen.busy) return;
    pzGen.busy = true; pzGen.want = count; pzGen.made = 0;
    pzGen.workers = [genWorker(), genWorker()];
    if (state.view === 'puzzles') renderPzSets();
    const loop = async (w) => {
      for (let tries = 0; pzGen.busy && pzGen.made < pzGen.want && tries < 40; tries++) {
        let pz = null;
        try { pz = await genOneGame(w); } catch (e) { pz = null; }
        if (!pz || !pzGen.busy || pzGen.made >= pzGen.want || pzSets.fresh.some((x) => x.fen === pz.fen)) continue;
        pz.num = pzSets.fresh.length + 1;
        pzSets.fresh.push(pz); saveFresh(); pzGen.made++;
        if (state.view !== 'puzzles') continue;
        if (pzGen.wanted === 'fresh' && state.pSet !== 'fresh') { pzGen.wanted = null; pzEnter('fresh', pzSets.fresh.length - 1); }
        else { renderPzSets(); if (state.pSet === 'fresh') renderPuzzleGrid(); }
      }
    };
    await Promise.all(pzGen.workers.map(loop));
    pzGen.workers.forEach((w) => w.terminate());
    pzGen.workers = [];
    pzGen.busy = false;
    if (state.view === 'puzzles') { renderPzSets(); if (state.pSet === 'fresh') renderPuzzleGrid(); }
    if (pzGen.made) toast(`🎲 ${plural(pzGen.made, 'fresh puzzle')} ready`, 1800);
  }

  // ======================================================================
  // TRAIN: board-vision drills
  // ======================================================================
  const DRILLS = [
    { id: 'cct', emoji: '⚡', name: 'Checks & captures', kind: 'moves', rounds: 5,
      blurb: 'Find every check and capture you have. Strong players scan these first, before every move.',
      how: 'Play every check and every capture you can find (drag or click, like a normal move). Nothing actually moves. Press “I’m done” when you think you have them all.' },
    { id: 'threats', emoji: '🛡️', name: 'Their threats', kind: 'moves', rounds: 5,
      blurb: 'Imagine it’s your opponent’s turn. Find every check and capture THEY could play against you.',
      how: 'Move your opponent’s pieces to show each of their checks and captures. Seeing these in time is how you stop blundering.' },
    { id: 'hanging', emoji: '🎯', name: 'Hanging pieces', kind: 'tap', rounds: 5,
      blurb: 'Spot every piece that can be taken for free, or by a cheaper piece. Yours and theirs.',
      how: 'Tap every piece that’s hanging (attacked and not defended, or attacked by something worth less). Then press Check. Sometimes nothing is hanging!' },
    { id: 'reach', emoji: '🐴', name: 'Where can it go?', kind: 'tap', rounds: 6,
      blurb: 'See exactly where a piece can move: every square, in a busy position.',
      how: 'Tap every square the glowing piece can legally move to, then press Check.' },
    { id: 'coords', emoji: '🗺️', name: 'Coordinates', kind: 'coords',
      blurb: 'Know the board by heart. Tap the square I name, as fast as you can, for 30 seconds.',
      how: 'Tap the square shown in the big label. Coordinates are hidden, so no peeking!' },
  ];
  const trBest = (() => { try { return JSON.parse(localStorage.getItem('bb.train') || '{}'); } catch (e) { return {}; } })();
  const tr = { screen: 'home', drill: null };
  const swapTurn = (fen) => { const f = fen.split(' '); f[1] = f[1] === 'w' ? 'b' : 'w'; f[3] = '-'; return f.join(' '); };
  function trPositions() {
    const fens = [];
    for (const g of loadGames().slice(0, 12)) {
      const p = new Position(g.startFen || Position.START);
      for (let i = 0; i < g.moves.length; i++) {
        const m = p.moveFromUci(g.moves[i]);
        if (!m) break;
        p.make(m);
        if (i >= 12 && i % 4 === 0) fens.push(p.fen());
      }
    }
    for (const sans of BOOK_SANS) fens.push(playSans(sans, sans.length).fen());
    for (const pz of pzSets.fresh) fens.push(pz.fen);
    for (const pz of CLASSIC) fens.push(pz.fen);
    return fens;
  }
  function moveTargets(p) {
    const out = new Map(), legal = p.legalMoves();
    for (const m of legal) {
      const cap = !!p.board[mTo(m)] || !!(mFlags(m) & F_EP);
      p.make(m); const chk = p.inCheck(); p.unmake();
      const k = p.uci(m).slice(0, 4);
      if ((cap || chk) && !out.has(k)) out.set(k, { uci: k, san: p.san(m, legal), cap, chk });
    }
    return out;
  }
  function hangingSquares(p) {
    const out = new Set();
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) continue;
      const pc = p.board[sq];
      if (!pc || (pc & 7) === K) continue;
      const col = pc & 8;
      const att = p.attackers(sq, col ^ 8);
      if (!att.length) continue;
      const def = p.attackers(sq, col);
      const nonKing = att.filter((a) => (p.board[a] & 7) !== K);
      const cheaper = nonKing.some((a) => PV[p.board[a] & 7] + 60 < PV[pc & 7]);
      if ((!def.length) || cheaper) out.add(sq);
    }
    return out;
  }
  function trStart(id) {
    const d = DRILLS.find((x) => x.id === id);
    if (!d) return;
    if (state.view !== 'train') switchView('train');
    trStop();
    tr.drill = d; tr.screen = 'session'; tr.round = 0; tr.total = { found: 0, of: 0, wrong: 0 }; tr.t0 = Date.now(); tr.done = false;
    if (d.kind === 'coords') { tr.flash = null; tr.coordEnd = 0; tr.score = 0; tr.miss = 0; trSetBoard(new Position('8/8/8/8/8/8/8/8 w - - 0 1'), WHITE); trRender(); return; }
    trNextRound();
  }
  function trSetBoard(p, player) {
    state.pos = p; state.startFen = p.fen(); state.moves = []; state.lastMove = null; state.selected = -1;
    state.player = player; state.manualFlip = false; state.drawings = { arrows: [], circles: [] };
    renderAll();
  }
  function trNextRound() {
    const d = tr.drill;
    tr.round++; tr.checked = false; tr.wrong = 0; tr.found = new Set(); tr.picks = new Set(); tr.focus = -1; tr.flash = null; tr.targets = new Set();
    const pool = trPositions();
    let picked = null;
    for (let tries = 0; tries < 200 && !picked; tries++) {
      const fen = pool[rnd(pool.length)];
      let p = new Position(fen);
      if (p.gameOver() || p.inCheck()) continue;
      const me = p.turn;
      if (d.id === 'cct' || d.id === 'threats') {
        if (d.id === 'threats') { p = new Position(swapTurn(fen)); if (p.inCheck(p.turn ^ 8)) continue; }
        const t = moveTargets(p);
        if (t.size < 2 || t.size > 12) continue;
        picked = { p, me, targets: t };
      } else if (d.id === 'hanging') {
        const h = hangingSquares(p);
        if ((!h.size && Math.random() < 0.85) || h.size > 5) continue;
        picked = { p, me, targets: h };
      } else if (d.id === 'reach') {
        if (Math.random() < 0.35) { p = new Position(swapTurn(fen)); if (p.inCheck(p.turn ^ 8)) continue; }
        const legal = p.legalMoves();
        const pieces = [...new Set(legal.map((m) => mFrom(m)))].filter((s) => (p.board[s] & 7) !== P || Math.random() < 0.15);
        if (!pieces.length) continue;
        const from = pieces[rnd(pieces.length)];
        const sqs = new Set(legal.filter((m) => mFrom(m) === from).map((m) => mTo(m)));
        if (sqs.size < 3 && Math.random() < 0.7) continue;
        picked = { p, me, targets: sqs, focus: from };
      }
    }
    if (!picked) { toast('I couldn’t find a good position. Try again!'); tr.screen = 'home'; trRender(); return; }
    tr.pos = picked.p; tr.targets = picked.targets; tr.focus = picked.focus != null ? picked.focus : -1;
    trSetBoard(picked.p, picked.me);
    trRender();
  }
  function trCanMove() { return state.view === 'train' && tr.screen === 'session' && tr.drill && tr.drill.kind === 'moves' && !tr.checked; }
  function trUserMove(m) {
    const k = tr.pos.uci(m).slice(0, 4), t = tr.targets.get(k);
    state.selected = -1;
    let bad = false;
    if (t && !tr.found.has(k)) {
      tr.found.add(k);
      tone(620 + tr.found.size * 45, 0.08, 'sine', 0.08);
      tr.flash = `✓ <b>${esc(t.san)}</b> ${t.chk && t.cap ? 'captures with check' : t.chk ? 'is a check' : 'is a capture'}.`;
    } else if (t) tr.flash = `You already found <b>${esc(t.san)}</b>.`;
    else { tr.wrong++; bad = true; sfx.bad(); tr.flash = `✗ <b>${esc(tr.pos.san(m))}</b> isn’t a check or a capture.`; }
    if (tr.found.size === tr.targets.size) { trCheck(); return; }
    renderBoard();
    if (bad) flashSquare(mTo(m), 'flash-bad');
    trRender();
  }
  function trSquareClick(sq) {
    if (state.view !== 'train' || tr.screen !== 'session' || !tr.drill) return false;
    const d = tr.drill;
    if (d.kind === 'coords') { trCoordTap(sq); return true; }
    if (d.kind !== 'tap') return false;
    if (tr.checked) return true;
    if (d.id === 'hanging' && (!tr.pos.board[sq] || (tr.pos.board[sq] & 7) === K)) return true;
    if (d.id === 'reach' && sq === tr.focus) return true;
    if (tr.picks.has(sq)) tr.picks.delete(sq); else tr.picks.add(sq);
    tone(520, 0.05, 'sine', 0.05);
    renderBoard(); trRender();
    return true;
  }
  function trCheck() {
    if (tr.checked) return;
    tr.checked = true;
    const d = tr.drill;
    let found, of, wrong;
    if (d.kind === 'moves') { found = tr.found.size; of = tr.targets.size; wrong = tr.wrong; }
    else { found = [...tr.picks].filter((s) => tr.targets.has(s)).length; of = tr.targets.size; wrong = [...tr.picks].filter((s) => !tr.targets.has(s)).length; }
    tr.total.found += found; tr.total.of += of; tr.total.wrong += wrong;
    const perfect = found === of && !wrong;
    if (perfect) tr.flash = of ? `🎉 Perfect! You found all ${of}.` : '🎉 Right: nothing is hanging here.';
    else tr.flash = `You found ${found} of ${of}${wrong ? `, plus ${plural(wrong, 'wrong guess', 'wrong guesses')}` : ''}.${of - found ? ' The ones you missed are shown in red.' : ''}`;
    if (d.kind === 'moves' && of - found) {
      const missed = [...tr.targets.values()].filter((t) => !tr.found.has(t.uci)).map((t) => t.san);
      tr.flash += ` Missed: <b>${missed.map(esc).join(', ')}</b>.`;
    }
    if (perfect) sfx.good(); else sfx.bad();
    renderBoard(); trRender();
  }
  function trFinish() {
    const d = tr.drill, t = tr.total;
    const pct = Math.round((100 * t.found) / Math.max(1, t.of + t.wrong));
    const secs = Math.round((Date.now() - tr.t0) / 1000);
    const old = trBest[d.id];
    const better = !old || pct > old.pct || (pct === old.pct && secs < old.secs);
    if (better) trBest[d.id] = { pct, secs };
    trBest.runs = (trBest.runs || 0) + 1;
    localStorage.setItem('bb.train', JSON.stringify(trBest));
    bump('vision');
    tr.done = true;
    tr.flash = `<b>${pct}%</b> in ${secs}s: found ${t.found} of ${t.of}${t.wrong ? `, ${plural(t.wrong, 'wrong guess', 'wrong guesses')}` : ''}. ${better && old ? '🏆 New best!' : old ? `Your best: ${old.pct}%.` : ''}
      <div class="tr-tip">${pct >= 90 ? 'Sharp eyes! Try doing the same scan in your next game, before every move.' : pct >= 70 ? 'Good. Go piece by piece: every check, then every capture. Don’t skip the quiet pieces.' : 'Take your time: look at every piece one by one, and every square it touches. Speed comes later.'}</div>`;
    setTimeout(checkAchievements, 600);
    trRender();
  }
  // ---- coordinates
  function trCoordsGo() {
    tr.score = 0; tr.miss = 0; tr.done = false; tr.flash = null; tr.coordFlash = null;
    tr.coordEnd = Date.now() + 30000;
    trSetBoard(new Position('8/8/8/8/8/8/8/8 w - - 0 1'), Math.random() < 0.5 ? WHITE : BLACK);
    boardEl.classList.add('no-coords');
    trNewCoord();
    clearInterval(tr.timer);
    tr.timer = setInterval(() => { if (Date.now() >= tr.coordEnd) trCoordsEnd(); else trRenderTimer(); }, 200);
    trRender();
  }
  function trNewCoord() { let s; do { s = rnd(8) * 16 + rnd(8); } while (s === tr.coord); tr.coord = s; }
  function trCoordTap(sq) {
    if (!tr.coordEnd || Date.now() >= tr.coordEnd) return;
    const ok = sq === tr.coord;
    if (ok) { tr.score++; tone(720, 0.05, 'sine', 0.07); trNewCoord(); } else { tr.miss++; tone(240, 0.08, 'sine', 0.07); }
    tr.coordFlash = { sq, cls: ok ? 'tr-ok' : 'tr-wrong' };
    renderBoard(); trRender();
  }
  function trCoordsEnd() {
    clearInterval(tr.timer); tr.timer = null; tr.coordEnd = 0; tr.coordFlash = null;
    boardEl.classList.remove('no-coords');
    const best = trBest.coords || 0;
    if (tr.score > best) trBest.coords = tr.score;
    trBest.runs = (trBest.runs || 0) + 1;
    localStorage.setItem('bb.train', JSON.stringify(trBest));
    bump('vision');
    tr.done = true;
    tr.flash = `⏱ Time! You found <b>${plural(tr.score, 'square')}</b>${tr.miss ? ` (${plural(tr.miss, 'miss', 'misses')})` : ''}. ${tr.score > best && best ? '🏆 New best!' : best ? `Your best: ${best}.` : ''}`;
    setTimeout(checkAchievements, 600);
    renderAll(); trRender();
  }
  function trStop() { clearInterval(tr.timer); tr.timer = null; tr.coordEnd = 0; boardEl.classList.remove('no-coords'); }
  function trEnter() { trStop(); tr.screen = 'home'; tr.drill = null; trSetBoard(new Position(), WHITE); trRender(); }
  function trLeave() { trStop(); }
  function trMarks() {
    const out = new Map(), d = tr.drill;
    if (!d || tr.screen !== 'session') return out;
    if (tr.focus >= 0) out.set(tr.focus, 'tr-focus');
    if (d.kind === 'tap') {
      for (const s of tr.picks) out.set(s, tr.checked ? (tr.targets.has(s) ? 'tr-ok' : 'tr-wrong') : 'tr-pick');
      if (tr.checked) for (const s of tr.targets) if (!tr.picks.has(s)) out.set(s, 'tr-miss');
    }
    if (d.kind === 'coords' && tr.coordFlash) out.set(tr.coordFlash.sq, tr.coordFlash.cls);
    return out;
  }
  function trArrows() {
    const d = tr.drill;
    if (!d || d.kind !== 'moves' || tr.screen !== 'session') return [];
    const out = [...tr.found].map((k) => ({ uci: k, color: '#3fae7a' }));
    if (tr.checked) for (const k of tr.targets.keys()) if (!tr.found.has(k)) out.push({ uci: k, color: '#e06b6b' });
    return out;
  }
  function trStrips() {
    const d = tr.drill;
    if (!d || tr.screen !== 'session') return ['<div class="avatar">🧠</div><span class="pname">Train</span><span class="prating">board vision</span>', meHtml()];
    const theirs = d.id === 'threats' || (d.id === 'reach' && tr.pos && tr.pos.turn !== state.player);
    const top = `<div class="avatar">${d.emoji}</div><span class="pname">${esc(d.name)}</span><span class="prating">${d.kind === 'coords' ? (tr.coordEnd ? 'go!' : '30 seconds') : `position ${tr.round} of ${d.rounds}`}</span>`;
    return [top, meHtml(`<span class="prating">${d.kind === 'coords' ? `${sideName(state.player)} at the bottom` : `playing ${sideName(state.player)}${theirs ? ' · their move in your head' : ''}`}</span>`)];
  }
  function trRenderTimer() {
    const el = $('#tr-timer');
    if (el) el.textContent = Math.max(0, (tr.coordEnd - Date.now()) / 1000).toFixed(1) + 's';
  }
  function trRender() {
    const el = $('#train-card');
    if (tr.screen === 'home' || !tr.drill) {
      el.innerHTML = `<h2>🧠 Train your board vision</h2>
        <p class="muted small">Most blunders happen because a check, capture or threat went unseen. These short drills train your eyes to spot them, so you see the whole board before it’s too late. A drill a day makes a real difference.</p>
        <div class="tr-list">${DRILLS.map((d) => {
          const b = trBest[d.id], best = d.id === 'coords' ? (trBest.coords ? `Best: ${trBest.coords} squares` : 'Not tried yet') : b ? `Best: ${b.pct}% in ${b.secs}s` : 'Not tried yet';
          return `<button class="tr-drill" data-drill="${d.id}"><span class="tr-emoji">${d.emoji}</span><span class="tr-main"><b>${esc(d.name)}</b><span class="small muted">${esc(d.blurb)}</span><span class="tr-best">${best}</span></span><span class="tr-go">Start ›</span></button>`;
        }).join('')}</div>
        <div class="tr-foot small muted">💡 In a real game, do the same scan every move: <b>checks, captures, threats</b>, for you and for them.</div>`;
      renderStrips();
      return;
    }
    const d = tr.drill;
    let body = '', ctl = '';
    if (d.kind === 'coords') {
      if (tr.coordEnd) {
        body = `<div class="tr-coord"><span class="tr-coord-name">${C.sqName(tr.coord)}</span><span class="tr-coord-meta"><span id="tr-timer">${Math.max(0, (tr.coordEnd - Date.now()) / 1000).toFixed(1)}s</span> · ${tr.score} found</span></div>`;
        ctl = '<button class="btn ghost" data-act="tr-stop">Stop</button>';
      } else {
        body = tr.done ? '' : `<p class="tr-how">${esc(d.how)}</p>`;
        ctl = `<button class="btn primary" data-act="tr-go">${tr.done ? '↺ Go again' : '▶ Start'}</button>`;
      }
    } else if (tr.done) {
      ctl = `<button class="btn primary" data-act="tr-again">↺ Go again</button><button class="btn" data-act="tr-home">Other drills</button>`;
    } else {
      const counter = d.kind === 'moves' ? `<div class="tr-count">Found <b>${tr.found.size}</b> of <b>${tr.targets.size}</b></div>` : '';
      body = `<p class="tr-how">${esc(d.how)}</p>${counter}`;
      if (!tr.checked) ctl = d.kind === 'moves' ? '<button class="btn primary" data-act="tr-check">I’m done</button>' : '<button class="btn primary" data-act="tr-check">Check</button>';
      else ctl = tr.round < d.rounds ? '<button class="btn primary" data-act="tr-next">Next position ›</button>' : '<button class="btn primary" data-act="tr-finish">See my score</button>';
      ctl += '<button class="btn ghost" data-act="tr-home">Quit</button>';
    }
    el.innerHTML = `<div class="rv-top"><button class="btn tiny ghost" data-act="tr-home">‹ Drills</button>
        <div class="rv-title"><b>${d.emoji} ${esc(d.name)}</b><span class="small muted">${d.kind === 'coords' ? '30-second sprint' : `Position ${tr.round} of ${d.rounds}`}</span></div></div>
      ${d.kind !== 'coords' ? `<div class="op-bar"><i style="width:${(100 * (tr.round - (tr.checked || tr.done ? 0 : 1))) / d.rounds}%"></i></div>` : ''}
      ${body}
      ${tr.flash ? `<div class="tr-flash">${tr.flash}</div>` : ''}
      <div class="row gap wrap tr-controls">${ctl}</div>`;
    renderStrips();
  }
  $('#train-card').addEventListener('click', (e) => {
    const dr = e.target.closest('[data-drill]');
    if (dr) { trStart(dr.dataset.drill); return; }
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const a = b.dataset.act;
    if (a === 'tr-home') { trEnter(); }
    else if (a === 'tr-check') trCheck();
    else if (a === 'tr-next') trNextRound();
    else if (a === 'tr-finish') trFinish();
    else if (a === 'tr-again') trStart(tr.drill.id);
    else if (a === 'tr-go') trCoordsGo();
    else if (a === 'tr-stop') trCoordsEnd();
  });

  // ======================================================================
  // OPENINGS: spaced review, and better help when you go wrong
  // ======================================================================
  function dueLines() {
    const now = Date.now(), out = [];
    for (const o of OPS) for (const l of o.lines) {
      const p = opProg[l.id];
      if (p && (p.learned || p.runs) && (p.due || 0) <= now) out.push({ o, l });
    }
    return out;
  }
  function opStartDue() {
    const d = dueLines()[0];
    if (!d) { toast('Nothing to review right now. 🎉'); return; }
    if (state.view !== 'openings') switchView('openings');
    op.opening = d.o;
    opStart(d.l, 'practice');
  }
  // Why is your move not the book move? A quick engine look.
  function opWhyNot(m, wantUci) {
    try {
      const a = state.pos.clone(); a.make(m);
      const b = state.pos.clone(); const bm = b.moveFromUci(wantUci); if (!bm) return '';
      b.make(bm);
      const ra = localSearcher.think(a, { timeMs: 110 }), rb = localSearcher.think(b, { timeMs: 110 });
      if (!ra || !rb) return '';
      const mine = -ra.score, book = -rb.score;
      if (mine >= book - 45) return ' It’s a reasonable move, but it isn’t this opening’s plan.';
      if (ra.uci) {
        const d = describeMove(a, ra.uci, {});
        const why = d.reasons && d.reasons[0];
        return ` It would let your opponent play <b>${esc(d.san)}</b>${why ? `, which ${esc(why.charAt(0).toLowerCase() + why.slice(1).replace(/\.$/, ''))}` : ''}.`;
      }
    } catch (e) { /* the hint is optional */ }
    return '';
  }

  // ======================================================================
  // COACH: your home screen, with a daily plan, notes on your play and your progress
  // ======================================================================
  const TIPS = [
    'Before every move, ask: what does my opponent want to do next?',
    'Checks, captures, threats: scan them in that order, for both sides, every move.',
    'If you see a good move, look for a better one. Then look once more for their reply.',
    'Develop knights before bishops, and castle early. Your king is safest behind its pawns.',
    'Don’t move the same piece twice in the opening unless you have to.',
    'A knight on the rim is dim: knights love the center.',
    'When you’re ahead, trade pieces (not pawns). When you’re behind, keep pieces on.',
    'Rooks belong on open files and on the 7th rank.',
    'In the endgame, your king is a strong piece. Walk it to the middle.',
    'Passed pawns must be pushed!',
    'Every time a piece moves, it stops guarding something. Ask what it left behind.',
    'Loose pieces drop off: keep your pieces protected.',
    'If you don’t know what to do, find your worst piece and improve it.',
    'Two bishops are a great pair in open positions.',
    'Use your clock: spend time on the critical moments, move fast when it’s obvious.',
    'After a capture, check whether you can capture back before anything else.',
    'Watch out for back-rank mates. Give your king a little window (luft) when you have time.',
    'Knight forks hit squares of the same color twice: look for kings and queens on those squares.',
    'A pinned piece can’t really defend. Pile up on it.',
    'Review your losses. The game that hurts teaches the most.',
    'Don’t rush to grab pawns in the opening if it costs you development.',
    'Before you resign a bad position, look for checks. Swindles happen!',
    'Doubled pawns aren’t always bad: they can open files for your rooks.',
    'Think in plans, not single moves: where do your pieces belong in 3 moves?',
  ];
  function coachBot() { return BOTS.find((b) => !(stats[b.id] && stats[b.id].w)) || BOTS[BOTS.length - 1]; }
  function dailyPuzzleIndex() { const d = new Date(); return (d.getFullYear() * 372 + d.getMonth() * 31 + d.getDate()) % CLASSIC.length; }
  function coachEnter() {
    pzSets.mistakes = buildMistakePuzzles();
    const pz = CLASSIC[dailyPuzzleIndex()];
    state.pos = new Position(pz.fen); state.startFen = pz.fen; state.moves = []; state.lastMove = null; state.selected = -1;
    state.player = state.pos.turn; state.manualFlip = false; state.evalWhite = 0;
    renderAll();
    coachRender();
  }
  function coachStrips() {
    const pz = CLASSIC[dailyPuzzleIndex()];
    return [`<div class="avatar">🌅</div><span class="pname">Daily puzzle</span><span class="prating">${esc(puzzleLabel(pz))} · ${sideName(state.player)} to move</span>`, meHtml()];
  }
  function coachInsights() {
    const rev = loadGames().filter((g) => g.analysis && g.player != null).slice(0, 8);
    const out = [];
    const mistakesLeft = pzSets.mistakes.filter((p) => puzzleProgress[p.id] !== 'solved').length;
    if (!rev.length) {
      out.push({ icon: '📊', text: 'Play a game against a bot, or bring in your chess.com or lichess games in <b>Analyze</b>, then run a <b>Game Review</b>. After a few reviewed games I’ll spot patterns in your play and tell you exactly what to work on.', go: 'import', btn: 'Bring in my games' });
      out.push({ icon: '👀', text: 'Meanwhile, the <b>Checks & captures</b> drill is the best habit to build: it’s how strong players avoid missing things.', go: 'train:cct', btn: 'Try it' });
      return out;
    }
    const accs = rev.map((g) => Number(g.analysis.acc)).filter((a) => !isNaN(a));
    if (accs.length) {
      const recent = avg(accs.slice(0, 3)), older = accs.length > 3 ? avg(accs.slice(3)) : null;
      let t = `Average accuracy over your last ${plural(accs.length, 'reviewed game')}: <b>${avg(accs).toFixed(1)}%</b>.`;
      if (older != null) t += recent > older + 2 ? ` It’s going up lately (+${(recent - older).toFixed(1)}). Keep it going! 📈` : recent < older - 2 ? ` A bit lower lately (${(recent - older).toFixed(1)}). Slow down and check every move for blunders.` : ' Nice and steady.';
      out.push({ icon: '🎯', text: t });
    }
    const sums = rev.map((g) => g.analysis.sum).filter(Boolean);
    if (sums.length) {
      const hung = sums.reduce((a, s) => a + (s.hung || 0), 0), missed = sums.reduce((a, s) => a + (s.missed || 0), 0);
      if (hung >= 2) out.push({ icon: '🎯', text: `You left something hanging <b>${plural(hung, 'time')}</b> in your last ${plural(sums.length, 'game')}. Before you move, ask: <i>after this, what can they capture or check?</i>`, go: 'train:hanging', btn: 'Hanging pieces drill' });
      if (missed >= 2) out.push({ icon: '⚡', text: `You missed <b>${plural(missed, 'winning shot')}</b> (a check or capture that won). Scan every check and capture first.`, go: 'train:cct', btn: 'Checks & captures drill' });
      const ph = { open: [], mid: [], end: [] };
      for (const s of sums) for (const k of Object.keys(ph)) if (s.phases && s.phases[k] != null) ph[k].push(s.phases[k]);
      const phAvg = Object.entries(ph).filter(([, v]) => v.length).map(([k, v]) => [k, avg(v)]);
      if (phAvg.length >= 2) {
        phAvg.sort((a, b) => a[1] - b[1]);
        const [weak, wa] = phAvg[0], best = phAvg[phAvg.length - 1];
        if (best[1] - wa >= 6) {
          const name = { open: 'opening', mid: 'middlegame', end: 'endgame' }[weak];
          const fix = { open: ['openings', 'Study an opening'], mid: ['puzzles:fresh', 'Tactics puzzles'], end: ['puzzles:classic', 'Mating puzzles'] }[weak];
          out.push({ icon: '🧭', text: `Your <b>${name}</b> is your weakest phase (${wa.toFixed(0)}% accuracy, vs ${best[1].toFixed(0)}% in the ${{ open: 'opening', mid: 'middlegame', end: 'endgame' }[best[0]]}).`, go: fix[0], btn: fix[1] });
        }
      }
      const good = sums.reduce((a, s) => a + ((s.counts && (s.counts.great || 0) + (s.counts.brilliant || 0)) || 0), 0);
      if (good) out.push({ icon: '💎', text: `You found <b>${plural(good, 'Great or Brilliant move')}</b> recently. Your eye for tactics is growing!` });
    }
    if (mistakesLeft) out.push({ icon: '🪞', text: `<b>${plural(mistakesLeft, 'position')}</b> from your own games ${mistakesLeft === 1 ? 'is waiting as a puzzle' : 'are waiting as puzzles'}. Solving your own mistakes is the fastest way to stop repeating them.`, go: 'puzzles:mistakes', btn: 'Solve them' });
    return out.slice(0, 4);
  }
  function coachSkills() {
    const vals = Object.values(puzzleProgress), solved = vals.filter((v) => v === 'solved').length;
    const tactics = vals.length ? Math.round((100 * solved) / vals.length) : null;
    const vis = ['cct', 'threats', 'hanging', 'reach'].map((k) => trBest[k] && trBest[k].pct).filter((x) => x != null);
    if (trBest.coords) vis.push(Math.min(100, trBest.coords * 4));
    const vision = vis.length ? Math.round(avg(vis)) : null;
    const total = OPS.reduce((n, o) => n + o.lines.length, 0), mastered = OPS.reduce((n, o) => n + o.lines.filter((l) => lineStatus(l) === 'mastered').length, 0);
    const openings = mastered || Object.keys(opProg).length ? Math.round((100 * mastered) / total) : null;
    const accs = loadGames().filter((g) => g.analysis && g.player != null).slice(0, 5).map((g) => Number(g.analysis.acc)).filter((a) => !isNaN(a));
    const play = accs.length ? Math.round(avg(accs)) : null;
    return [
      ['🧩', 'Tactics', tactics, vals.length ? `${solved} of ${vals.length} puzzles solved` : 'solve some puzzles'],
      ['👀', 'Board vision', vision, vis.length ? 'from your best drill scores' : 'try a drill'],
      ['📚', 'Openings', openings, `${mastered} of ${total} lines mastered`],
      ['⚔️', 'Game accuracy', play, accs.length ? `last ${plural(accs.length, 'reviewed game')}` : 'review a game'],
    ];
  }
  function coachTrend() {
    const accs = loadGames().filter((g) => g.analysis && g.player != null && g.analysis.acc != null).slice(0, 12).reverse().map((g) => Number(g.analysis.acc));
    if (accs.length < 2) return '';
    const W = 300, H = 56, lo = Math.max(0, Math.min(...accs) - 5), hi = Math.min(100, Math.max(...accs) + 5);
    const pts = accs.map((a, i) => [(i * W) / (accs.length - 1), H - 4 - ((a - lo) / Math.max(1, hi - lo)) * (H - 8)]);
    return `<div class="field-label">Your accuracy, game by game</div>
      <svg class="co-trend" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><polyline points="${pts.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="#4aa3e2" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
      ${pts.map((p, i) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.2" fill="#fff" stroke="#4aa3e2" stroke-width="2" vector-effect="non-scaling-stroke"><title>${accs[i].toFixed(1)}%</title></circle>`).join('')}</svg>`;
  }
  function coachRender() {
    const el = $('#coach-card');
    if (!el || state.view !== 'coach') return;
    const t = todayAct(), st = streak();
    const h = new Date().getHours();
    const hello = h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
    const games = loadGames();
    const unreviewed = games.find((g) => !g.analysis);
    const due = dueLines(), bot = coachBot();
    const anyLearned = Object.values(opProg).some((p) => p && (p.learned || p.runs));
    const mistakesLeft = pzSets.mistakes.filter((p) => puzzleProgress[p.id] !== 'solved').length;
    const dp = CLASSIC[dailyPuzzleIndex()];
    const plan = [
      { icon: '🌅', title: 'Daily puzzle', sub: `${puzzleLabel(dp)} · on the board now`, done: puzzleProgress[dp.id] === 'solved', go: 'daily' },
      { icon: '👀', title: 'Warm up your eyes', sub: 'One board-vision drill (2 minutes)', done: (t.vision || 0) >= 1, go: 'train' },
      { icon: '🧩', title: 'Solve 3 puzzles', sub: mistakesLeft ? `${mistakesLeft} waiting from your own games` : 'Fresh ones, made just for you', done: (t.puzzles || 0) >= 3, prog: `${Math.min(3, t.puzzles || 0)}/3`, go: mistakesLeft ? 'puzzles:mistakes' : 'puzzles:fresh' },
      { icon: '📚', title: due.length ? `Review ${plural(due.length, 'opening line')}` : anyLearned ? 'Practice an opening' : 'Learn your first opening line', sub: due.length ? 'Due today: keep them fresh in your memory' : 'Short and sweet: one line is enough', done: (t.openings || 0) >= 1, go: due.length ? 'openings:due' : 'openings' },
      { icon: '⚔️', title: `Play ${bot.emoji} ${bot.name}`, sub: `${bot.level} · ${bot.rating}${stats[bot.id] && stats[bot.id].w ? '' : ' · not beaten yet'}`, done: (t.games || 0) >= 1, go: 'play' },
    ];
    if (unreviewed || t.reviews) plan.push({ icon: '📊', title: 'Review your last game', sub: 'See every move rated and learn from it', done: (t.reviews || 0) >= 1, go: 'review' });
    const doneN = plan.filter((p) => p.done).length;
    if (doneN === plan.length && !t.plan) { bump('plan'); setTimeout(checkAchievements, 400); }
    const week = [];
    for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); week.push([d.toLocaleDateString(undefined, { weekday: 'narrow' }), !!activity[dayKey(d)], i === 0]); }
    const tip = TIPS[(new Date().getDate() + new Date().getMonth() * 7) % TIPS.length];
    el.innerHTML = `
      <div class="co-head">
        <div class="co-avatar">${myAvatar()}</div>
        <div class="co-hello"><b>${hello}${profile.name ? ', ' + esc(profile.name.trim()) : ''}!</b>
          <span class="small muted">${doneN === plan.length ? 'Today’s plan is done. Wonderful work! 🎉' : doneN ? `${doneN} of ${plan.length} done today. Keep going!` : `Here’s your plan for today, from ${esc(world().coach.name)} ${world().coach.emoji}`}</span></div>
        <div class="co-streak" title="Days in a row you practiced"><b>🔥 ${st}</b><span>day${st === 1 ? '' : 's'}</span></div>
      </div>
      <div class="co-week">${week.map(([l, on, now]) => `<span class="${on ? 'on' : ''}${now ? ' now' : ''}">${l}</span>`).join('')}</div>
      <div class="field-label">Today’s plan</div>
      <div class="co-plan">${plan.map((p) => `<button class="co-task${p.done ? ' done' : ''}" data-go="${p.go}"><span class="co-check">${p.done ? '✓' : p.icon}</span>
        <span class="co-task-main"><b>${esc(p.title)}</b><span class="small muted">${esc(p.sub)}</span></span>${p.prog && !p.done ? `<span class="pill">${p.prog}</span>` : ''}<span class="co-arrow">›</span></button>`).join('')}</div>
      <div class="field-label">Coach’s notes</div>
      <div class="co-notes">${coachInsights().map((n) => `<div class="co-note"><span class="co-note-icon">${n.icon}</span><span class="co-note-text">${n.text}${n.go ? ` <button class="link-btn" data-go="${n.go}">${esc(n.btn)} ›</button>` : ''}</span></div>`).join('')}</div>
      <div class="field-label">Your skills</div>
      <div class="co-skills">${coachSkills().map(([ic, name, v, sub]) => `<div class="co-skill"><span class="co-skill-top"><span>${ic} ${name}</span><b>${v == null ? '–' : v}</b></span><span class="co-meter"><i style="width:${v || 0}%"></i></span><span class="small muted">${esc(sub)}</span></div>`).join('')}</div>
      ${coachTrend()}
      <div class="co-tip"><b>💡 Tip of the day</b><span>${esc(tip)}</span></div>`;
    renderStrips();
  }
  function coachGo(target) {
    const [where, what] = target.split(':');
    if (where === 'daily') { state.pSet = 'classic'; switchView('puzzles'); pzEnter('classic', dailyPuzzleIndex()); return; }
    if (where === 'train') { switchView('train'); if (what) trStart(what); return; }
    if (where === 'puzzles') { state.pSet = what || state.pSet; if (what === 'fresh' && !pzSets.fresh.length) pzGen.wanted = 'fresh'; switchView('puzzles'); if (pzGen.wanted === 'fresh' && !pzSets.fresh.length) genPuzzles(5); return; }
    if (where === 'openings') { switchView('openings'); if (what === 'due') opStartDue(); return; }
    if (where === 'play') {
      const b = coachBot();
      if (!state.savedGame) { state.bot = b; localStorage.setItem('bb.botIndex', BOTS.indexOf(b)); }
      switchView('play'); return;
    }
    if (where === 'import') { switchView('review'); rvShowHome(); $('#rv-import').scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    if (where === 'review') { const g = loadGames().find((x) => !x.analysis); switchView('review'); if (g) openReview(g); }
  }
  $('#coach-card').addEventListener('click', (e) => {
    const b = e.target.closest('[data-go]');
    if (b) coachGo(b.dataset.go);
  });

  // ---------------------------------------------------------------- badges (achievements)
  const ACH = [
    { id: 'first-win', emoji: '🐣', name: 'First win', how: 'Beat any bot.' },
    { id: 'draw', emoji: '🤝', name: 'Peacemaker', how: 'Draw a game against a bot.' },
    { id: 'beat-1500', emoji: '💪', name: 'Getting strong', how: 'Beat a bot rated 1500 or more.' },
    { id: 'beat-top', emoji: '👑', name: 'Top of the world', how: 'Beat the strongest bot.' },
    { id: 'beat-all', emoji: '🏆', name: 'Clean sweep', how: 'Beat every bot at least once.' },
    { id: 'speed', emoji: '⚡', name: 'Speedy', how: 'Win a game of 3 minutes or less.' },
    { id: 'puzzle-1', emoji: '🧩', name: 'Puzzle solver', how: 'Solve a puzzle without help.' },
    { id: 'puzzle-10', emoji: '🧠', name: 'Puzzle fan', how: 'Solve 10 puzzles.' },
    { id: 'puzzle-all', emoji: '🎓', name: 'Puzzle master', how: 'Solve every puzzle.' },
    { id: 'opening-1', emoji: '📖', name: 'Opening student', how: 'Practice an opening line with no mistakes.' },
    { id: 'opening-full', emoji: '📚', name: 'Repertoire', how: 'Master every line of one opening.' },
    { id: 'review', emoji: '📊', name: 'Look back', how: 'Run a Game Review on one of your games.' },
    { id: 'acc-90', emoji: '🎯', name: 'Sharpshooter', how: 'Play with 90% accuracy or more (in Game Review).' },
    { id: 'brilliant', emoji: '💎', name: 'Brilliant!', how: 'Play a Brilliant move (found in Game Review).' },
    { id: 'eagle', emoji: '🦅', name: 'Eagle eyes', how: 'Score 100% in a board-vision drill.' },
    { id: 'coords', emoji: '🗺️', name: 'Map reader', how: 'Find 20 squares in the Coordinates drill.' },
    { id: 'own-mistake', emoji: '🪞', name: 'Learn from it', how: 'Solve a puzzle made from your own mistake.' },
    { id: 'plan', emoji: '✅', name: 'Plan complete', how: 'Finish everything in the coach’s daily plan.' },
    { id: 'streak-3', emoji: '🔥', name: 'On a roll', how: 'Practice 3 days in a row.' },
    { id: 'streak-7', emoji: '🌟', name: 'Week of chess', how: 'Practice 7 days in a row.' },
  ];
  const achGot = (() => { try { return JSON.parse(localStorage.getItem('bb.ach') || '{}'); } catch (e) { return {}; } })();
  function achEarned() {
    const got = new Set();
    const won = BOTS.filter((b) => stats[b.id] && stats[b.id].w > 0);
    if (won.length) got.add('first-win');
    if (BOTS.some((b) => stats[b.id] && stats[b.id].d > 0)) got.add('draw');
    if (won.some((b) => b.rating >= 1500)) got.add('beat-1500');
    if (won.includes(BOTS[BOTS.length - 1])) got.add('beat-top');
    if (won.length === BOTS.length) got.add('beat-all');
    const games = loadGames();
    if (games.some((g) => !g.source && g.tc && g.tc[0] > 0 && g.tc[0] <= 180 && g.result !== '1/2-1/2' && (g.result === '1-0') === (g.player === WHITE))) got.add('speed');
    const solved = Object.values(puzzleProgress).filter((v) => v === 'solved').length;
    if (solved >= 1) got.add('puzzle-1');
    if (solved >= 10) got.add('puzzle-10');
    if (CLASSIC.every((p) => puzzleProgress[p.id] === 'solved')) got.add('puzzle-all');
    if (['cct', 'threats', 'hanging', 'reach'].some((k) => trBest[k] && trBest[k].pct === 100)) got.add('eagle');
    if ((trBest.coords || 0) >= 20) got.add('coords');
    if (streak() >= 3) got.add('streak-3');
    if (streak() >= 7) got.add('streak-7');
    if (Object.keys(puzzleProgress).some((id) => /^m/.test(id) && puzzleProgress[id] === 'solved')) got.add('own-mistake');
    if (Object.values(activity).some((a) => a.plan)) got.add('plan');
    const prog = (() => { try { return JSON.parse(localStorage.getItem('bb.openings') || '{}'); } catch (e) { return {}; } })();
    if (Object.values(prog).some((p) => p && p.clean)) got.add('opening-1');
    if ((window.OPENINGS || []).some((o) => o.lines.every((l) => prog[l.id] && prog[l.id].clean))) got.add('opening-full');
    const reviewed = games.filter((g) => g.analysis);
    if (reviewed.length) got.add('review');
    if (reviewed.some((g) => Number(g.analysis.acc) >= 90)) got.add('acc-90');
    if (reviewed.some((g) => g.analysis.brilliant > 0)) got.add('brilliant');
    return got;
  }
  // quiet: just record what's already earned (first start after an update)
  function checkAchievements(quiet) {
    const fresh = [...achEarned()].filter((id) => !achGot[id]);
    if (!fresh.length) return;
    for (const id of fresh) achGot[id] = Date.now();
    localStorage.setItem('bb.ach', JSON.stringify(achGot));
    if (quiet) return;
    const a = ACH.find((x) => x.id === fresh[0]);
    toast(`🏅 New badge: ${a.emoji} ${a.name}${fresh.length > 1 ? ` (+${fresh.length - 1} more)` : ''}. See it in your profile.`, 3600);
    sfx.badge();
    $('#profile-btn').classList.add('glow');
  }
  function renderBadges() {
    const n = ACH.filter((a) => achGot[a.id]).length;
    $('#ach-count').textContent = `${n} / ${ACH.length}`;
    $('#ach-grid').innerHTML = ACH.map((a) => {
      const has = achGot[a.id];
      const when = has ? new Date(has).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '';
      return `<div class="ach${has ? ' got' : ''}" title="${esc(a.how)}${has ? ' · earned ' + when : ''}"><span class="ach-emoji">${has ? a.emoji : '🔒'}</span><b>${esc(a.name)}</b><small>${esc(a.how)}</small></div>`;
    }).join('');
  }

  // ---------------------------------------------------------------- profile dialog
  const PROFILE_EMOJI = ['🙂', '😎', '🤓', '🥳', '😴', '🤠', '🧐', '😺', '🐶', '🦊', '🐼', '🐨', '🐸', '🐵', '🦁', '🐯',
    '🐰', '🦄', '🐲', '🐙', '🐬', '🦈', '🐢', '🦀', '🐳', '🦜', '🦉', '🐧', '🦩', '🐝', '🦋', '👽',
    '🤖', '👻', '🎃', '🌵', '🍄', '🌻', '🍕', '🍩', '🧋', '⚡', '🔥', '🌈', '⭐', '🌙', '👑', '💎',
    '🎮', '🎸', '⚽', '🏀', '🚀', '🧙', '🥷', '🧑‍🚀', '♟️', '🏆'];
  const firstGrapheme = (t) => {
    t = String(t || '').trim();
    if (!t) return '';
    if (window.Intl && Intl.Segmenter) { for (const g of new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(t)) return g.segment; }
    return Array.from(t)[0];
  };
  const isEmoji = (g) => /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(g);
  function setProfileEmoji(e) {
    profile.emoji = e; delete profile.img; saveProfile();
    renderProfileBits();
  }
  function renderProfileBits() {
    $('#profile-emoji').innerHTML = myAvatar();
    $('#profile-avatar').innerHTML = myAvatar();
    $('#profile-remove').classList.toggle('hidden', !profile.img);
    $$('#emoji-grid button').forEach((b) => b.classList.toggle('active', !profile.img && b.dataset.emoji === myEmoji()));
    renderStrips();
  }
  function profileStats() {
    let w = 0, l = 0, d = 0, best = null;
    for (const b of BOTS) {
      const st = stats[b.id];
      if (!st) continue;
      w += st.w || 0; l += st.l || 0; d += st.d || 0;
      if (st.w && (!best || b.rating > best.rating)) best = b;
    }
    const games = w + l + d;
    const solved = Object.values(puzzleProgress).filter((v) => v === 'solved').length;
    const classicSolved = CLASSIC.filter((p) => puzzleProgress[p.id] === 'solved').length;
    const lines = (window.OPENINGS || []).reduce((n, o) => n + o.lines.length, 0);
    const prog = (() => { try { return JSON.parse(localStorage.getItem('bb.openings') || '{}'); } catch (e) { return {}; } })();
    const mastered = Object.values(prog).filter((p) => p && p.clean).length;
    const accs = loadGames().map((g) => g.analysis && g.analysis.acc).filter((a) => a != null).map(Number);
    const avgAcc = accs.length ? (accs.reduce((a, b) => a + b, 0) / accs.length).toFixed(1) : null;
    const bestBot = best;
    const tile = (big, label, sub) => `<div class="pstat"><b>${big}</b><span>${label}</span>${sub ? `<small>${sub}</small>` : ''}</div>`;
    return tile(games, 'games vs bots', games ? `${w} won · ${d} drawn · ${l} lost` : 'play your first one!')
      + tile(games ? Math.round((100 * (w + d / 2)) / games) + '%' : '–', 'score', 'wins count 1, draws ½')
      + tile(bestBot ? bestBot.emoji : '–', 'best win', bestBot ? `${esc(bestBot.name)} (${best.rating})` : 'beat a bot to see it here')
      + tile(solved, 'puzzles solved', `${classicSolved} of ${CLASSIC.length} classics`)
      + tile(`${mastered}/${lines}`, 'opening lines mastered', '')
      + tile(avgAcc || '–', 'average accuracy', accs.length ? `over ${accs.length} reviewed game${accs.length === 1 ? '' : 's'}` : 'review a game to see it');
  }
  function openProfile() {
    $('#profile-name').value = profile.name || '';
    $('#profile-custom').value = PROFILE_EMOJI.includes(myEmoji()) ? '' : myEmoji();
    $('#emoji-grid').innerHTML = PROFILE_EMOJI.map((e) => `<button type="button" data-emoji="${e}" aria-label="Use ${e} as your picture">${e}</button>`).join('');
    $('#profile-stats').innerHTML = profileStats();
    renderBadges();
    $('#profile-btn').classList.remove('glow');
    renderProfileBits();
    $('#profile').showModal();
  }
  $('#profile-btn').addEventListener('click', openProfile);
  $('#emoji-grid').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-emoji]');
    if (!b) return;
    $('#profile-custom').value = '';
    setProfileEmoji(b.dataset.emoji);
  });
  // Upload your own picture: cropped to a square and shrunk to 160px so it fits in local storage.
  $('#profile-upload').addEventListener('click', () => $('#profile-file').click());
  $('#profile-file').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\//.test(file.type)) { toast('Please pick an image file', 1800); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const size = 160, c = document.createElement('canvas');
      c.width = c.height = size;
      const side = Math.min(img.naturalWidth, img.naturalHeight);
      c.getContext('2d').drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
      URL.revokeObjectURL(url);
      profile.img = c.toDataURL('image/jpeg', 0.86);
      saveProfile();
      renderProfileBits();
      toast('Looking good! 📷', 1400);
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast('I couldn’t open that image', 1800); };
    img.src = url;
  });
  $('#profile-remove').addEventListener('click', () => { delete profile.img; saveProfile(); renderProfileBits(); });
  $('#profile-custom').addEventListener('input', (e) => {
    const g = firstGrapheme(e.target.value);
    if (g && isEmoji(g)) setProfileEmoji(g);
  });
  $('#profile-name').addEventListener('input', (e) => {
    profile.name = e.target.value.replace(/[<>]/g, '').slice(0, 20); saveProfile();
    renderStrips();
  });

  // ---------------------------------------------------------------- video player (YouTube) in the free spot under the board
  // Closed by default, so that spot stays empty. Opening it puts a YouTube player there.
  const video = Object.assign({ open: false, id: null, list: null, start: 0, recent: [] }, (() => { try { return JSON.parse(localStorage.getItem('bb.video') || '{}'); } catch (e) { return {}; } })());
  const saveVideo = () => localStorage.setItem('bb.video', JSON.stringify({ open: video.open, id: video.id, list: video.list, start: video.start, recent: video.recent }));
  function parseYouTube(text) {
    const t = String(text || '').trim();
    if (/^[\w-]{11}$/.test(t)) return { id: t, list: null, start: 0 };
    let u;
    try { u = new URL(/^https?:\/\//i.test(t) ? t : 'https://' + t); } catch (e) { return null; }
    const host = u.hostname.toLowerCase().replace(/^(www|m|music)\./, '');
    let id = null;
    if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
    else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      id = u.searchParams.get('v');
      const m = u.pathname.match(/^\/(?:embed|shorts|live|v)\/([\w-]{11})/);
      if (!id && m) id = m[1];
    } else return null;
    if (id && !/^[\w-]{11}$/.test(id)) id = null;
    let list = u.searchParams.get('list');
    if (list && !/^[\w-]+$/.test(list)) list = null;
    if (!id && !list) return null;
    const ts = (u.searchParams.get('t') || u.searchParams.get('start') || '').toLowerCase();
    const tm = ts.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
    const start = tm ? (+tm[1] || 0) * 3600 + (+tm[2] || 0) * 60 + (+tm[3] || 0) : 0;
    return { id, list, start };
  }
  function videoSrc(autoplay) {
    const p = new URLSearchParams({ rel: '0', playsinline: '1' });
    if (video.start) p.set('start', String(video.start));
    if (video.list) p.set('list', video.list);
    if (autoplay) p.set('autoplay', '1');
    return `https://www.youtube-nocookie.com/embed/${video.id || 'videoseries'}?${p}`;
  }
  function mountVideo(autoplay) {
    const frame = $('#video-frame');
    if (!video.id && !video.list) {
      frame.innerHTML = `<div class="video-empty"><div class="video-empty-icon">📺</div>
        <b>Watch something while you play</b>
        <span>Paste a YouTube link above: a video, a Short, a stream or a playlist. Close the player with ✕ to keep this spot empty.</span></div>`;
    } else {
      frame.innerHTML = `<iframe src="${esc(videoSrc(autoplay))}" title="YouTube video player" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
    }
    $('#video-recent').innerHTML = video.recent.length > 1 || (video.recent.length === 1 && video.recent[0] !== video.id)
      ? '<span class="small muted">Recent:</span>' + video.recent.map((id) => `<button type="button" class="video-thumb${id === video.id ? ' active' : ''}" data-vid="${id}" title="Play this again"><img src="https://i.ytimg.com/vi/${id}/default.jpg" alt="" loading="lazy"></button>`).join('')
      : '';
  }
  function playVideo(v, autoplay) {
    video.id = v.id || null; video.list = v.list || null; video.start = v.start || 0;
    if (video.id) video.recent = [video.id, ...video.recent.filter((x) => x !== video.id)].slice(0, 6);
    saveVideo();
    mountVideo(autoplay);
  }
  function setVideoOpen(open) {
    video.open = open; saveVideo();
    $('#video-dock').classList.toggle('hidden', !open);
    $('#video-btn').classList.toggle('on', open);
    if (open) mountVideo(false); else $('#video-frame').innerHTML = '';  // closing stops playback
    if (open && !video.id && !video.list) setTimeout(() => $('#video-url').focus(), 30);
  }
  const toggleVideo = () => setVideoOpen(!video.open);
  $('#video-btn').addEventListener('click', toggleVideo);
  $('#video-close').addEventListener('click', () => setVideoOpen(false));
  $('#video-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = parseYouTube($('#video-url').value);
    if (!v) { toast('That doesn’t look like a YouTube link', 1800); return; }
    $('#video-url').value = '';
    $('#video-url').blur();
    playVideo(v, true);
  });
  $('#video-recent').addEventListener('click', (e) => {
    const b = e.target.closest('[data-vid]');
    if (b) playVideo({ id: b.dataset.vid }, true);
  });
  if (video.open) setVideoOpen(true);
  checkAchievements(true);

  // ---------------------------------------------------------------- boot
  startWorker();
  state.pIndex = Number(localStorage.getItem('bb.puzzleIndex') || 0);
  state.hintVisible = settings.autoHint;
  applyWorld(false);
  renderAll();
  window.BBSpotify && window.BBSpotify.init({ toast });
  switchView('coach');
  // On the web (an https site, e.g. on your phone), keep an offline copy so it works like an app.
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  // handy for debugging in the console
  window.bluebird = { state, describeMove, rateMove, rv, op, BOOK, tr, pzSets, pzGen, trUserMove, trSquareClick };
})();
