/* Bluebird Chess engine: rules, move generation, evaluation and search.
   Works in the page (rules) and as a Web Worker (search), and in Node (tests). */
(function (root) {
  'use strict';

  // ---- Pieces & board (0x88) -------------------------------------------
  const EMPTY = 0, P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
  const WHITE = 0, BLACK = 8;
  const VALUE = [0, 100, 320, 330, 500, 900, 0];
  const NAMES = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
  const LETTER = ['', 'p', 'n', 'b', 'r', 'q', 'k'];

  const F_CAPTURE = 1, F_EP = 2, F_CASTLE = 4, F_DOUBLE = 8, F_PROMO = 16;

  const N_OFF = [33, 31, 18, 14, -33, -31, -18, -14];
  const K_OFF = [1, -1, 16, -16, 15, 17, -15, -17];
  const B_OFF = [15, 17, -15, -17];
  const R_OFF = [1, -1, 16, -16];

  const sqName = (s) => 'abcdefgh'[s & 7] + ((s >> 4) + 1);
  const sqFromName = (n) => (n.charCodeAt(0) - 97) + (parseInt(n[1], 10) - 1) * 16;

  const mFrom = (m) => m & 127;
  const mTo = (m) => (m >> 7) & 127;
  const mPromo = (m) => (m >> 14) & 7;
  const mFlags = (m) => (m >> 17) & 31;
  const mk = (from, to, promo, flags) => from | (to << 7) | (promo << 14) | (flags << 17);

  // ---- Zobrist ------------------------------------------------------------
  let seed = 0x9e3779b9;
  function rnd() { // xorshift32
    seed ^= seed << 13; seed >>>= 0;
    seed ^= seed >>> 17;
    seed ^= seed << 5; seed >>>= 0;
    return seed;
  }
  const ZP1 = new Int32Array(16 * 128), ZP2 = new Int32Array(16 * 128);
  for (let i = 0; i < 16 * 128; i++) { ZP1[i] = rnd() | 0; ZP2[i] = rnd() | 0; }
  const ZC1 = new Int32Array(16), ZC2 = new Int32Array(16);
  for (let i = 0; i < 16; i++) { ZC1[i] = rnd() | 0; ZC2[i] = rnd() | 0; }
  const ZE1 = new Int32Array(8), ZE2 = new Int32Array(8);
  for (let i = 0; i < 8; i++) { ZE1[i] = rnd() | 0; ZE2[i] = rnd() | 0; }
  const ZT1 = rnd() | 0, ZT2 = rnd() | 0;

  // castling rights masks: when a piece moves from/to a square, AND rights with this
  const CASTLE_MASK = new Int32Array(128).fill(15);
  CASTLE_MASK[0x00] = 15 & ~2; // a1 -> lose white Q
  CASTLE_MASK[0x07] = 15 & ~1; // h1 -> lose white K
  CASTLE_MASK[0x04] = 15 & ~3; // e1
  CASTLE_MASK[0x70] = 15 & ~8; // a8
  CASTLE_MASK[0x77] = 15 & ~4; // h8
  CASTLE_MASK[0x74] = 15 & ~12; // e8

  // ---- Position -------------------------------------------------------------
  class Position {
    constructor(fen) {
      this.board = new Int8Array(128);
      this.load(fen || Position.START);
    }

    load(fen) {
      const parts = fen.trim().split(/\s+/);
      this.board.fill(0);
      let rank = 7, file = 0;
      for (const ch of parts[0]) {
        if (ch === '/') { rank--; file = 0; continue; }
        if (ch >= '1' && ch <= '8') { file += +ch; continue; }
        const lower = ch.toLowerCase();
        const type = LETTER.indexOf(lower);
        if (type <= 0) throw new Error('Bad FEN');
        const color = ch === lower ? BLACK : WHITE;
        this.board[rank * 16 + file] = type | color;
        file++;
      }
      this.turn = (parts[1] || 'w') === 'w' ? WHITE : BLACK;
      const c = parts[2] || '-';
      this.castle = (c.includes('K') ? 1 : 0) | (c.includes('Q') ? 2 : 0) | (c.includes('k') ? 4 : 0) | (c.includes('q') ? 8 : 0);
      this.ep = parts[3] && parts[3] !== '-' ? sqFromName(parts[3]) : -1;
      this.halfmove = parseInt(parts[4] || '0', 10) || 0;
      this.fullmove = parseInt(parts[5] || '1', 10) || 1;
      this.kings = [-1, -1];
      for (let s = 0; s < 128; s++) {
        if (s & 0x88) { s += 7; continue; }
        const p = this.board[s];
        if ((p & 7) === K) this.kings[p & 8 ? 1 : 0] = s;
      }
      this.stack = [];
      this.computeHash();
      this.hashHistory = [this.h1];
    }

    computeHash() {
      let h1 = 0, h2 = 0;
      for (let s = 0; s < 128; s++) {
        if (s & 0x88) { s += 7; continue; }
        const p = this.board[s];
        if (p) { h1 ^= ZP1[p * 128 + s]; h2 ^= ZP2[p * 128 + s]; }
      }
      h1 ^= ZC1[this.castle]; h2 ^= ZC2[this.castle];
      if (this.ep >= 0) { h1 ^= ZE1[this.ep & 7]; h2 ^= ZE2[this.ep & 7]; }
      if (this.turn === BLACK) { h1 ^= ZT1; h2 ^= ZT2; }
      this.h1 = h1; this.h2 = h2;
    }

    fen() {
      let out = '';
      for (let r = 7; r >= 0; r--) {
        let empty = 0;
        for (let f = 0; f < 8; f++) {
          const p = this.board[r * 16 + f];
          if (!p) { empty++; continue; }
          if (empty) { out += empty; empty = 0; }
          const l = LETTER[p & 7];
          out += p & 8 ? l : l.toUpperCase();
        }
        if (empty) out += empty;
        if (r) out += '/';
      }
      let c = '';
      if (this.castle & 1) c += 'K';
      if (this.castle & 2) c += 'Q';
      if (this.castle & 4) c += 'k';
      if (this.castle & 8) c += 'q';
      return `${out} ${this.turn === WHITE ? 'w' : 'b'} ${c || '-'} ${this.ep >= 0 ? sqName(this.ep) : '-'} ${this.halfmove} ${this.fullmove}`;
    }

    clone() {
      const p = new Position(this.fen());
      p.hashHistory = this.hashHistory.slice();
      return p;
    }

    // Is square s attacked by side `by` (WHITE or BLACK)?
    attacked(s, by) {
      const b = this.board;
      // pawns
      if (by === WHITE) {
        let t = s - 15; if (!(t & 0x88) && b[t] === (P | WHITE)) return true;
        t = s - 17; if (!(t & 0x88) && b[t] === (P | WHITE)) return true;
      } else {
        let t = s + 15; if (!(t & 0x88) && b[t] === (P | BLACK)) return true;
        t = s + 17; if (!(t & 0x88) && b[t] === (P | BLACK)) return true;
      }
      for (let i = 0; i < 8; i++) {
        const t = s + N_OFF[i];
        if (!(t & 0x88) && b[t] === (N | by)) return true;
      }
      for (let i = 0; i < 8; i++) {
        const t = s + K_OFF[i];
        if (!(t & 0x88) && b[t] === (K | by)) return true;
      }
      for (let i = 0; i < 4; i++) {
        const d = B_OFF[i];
        let t = s + d;
        while (!(t & 0x88)) {
          const p = b[t];
          if (p) { if ((p & 8) === by && ((p & 7) === B || (p & 7) === Q)) return true; break; }
          t += d;
        }
      }
      for (let i = 0; i < 4; i++) {
        const d = R_OFF[i];
        let t = s + d;
        while (!(t & 0x88)) {
          const p = b[t];
          if (p) { if ((p & 8) === by && ((p & 7) === R || (p & 7) === Q)) return true; break; }
          t += d;
        }
      }
      return false;
    }

    // All squares of pieces of side `by` that attack s.
    attackers(s, by) {
      const b = this.board, out = [];
      const pd = by === WHITE ? [-15, -17] : [15, 17];
      for (const d of pd) { const t = s + d; if (!(t & 0x88) && b[t] === (P | by)) out.push(t); }
      for (const d of N_OFF) { const t = s + d; if (!(t & 0x88) && b[t] === (N | by)) out.push(t); }
      for (const d of K_OFF) { const t = s + d; if (!(t & 0x88) && b[t] === (K | by)) out.push(t); }
      for (const d of B_OFF) {
        let t = s + d;
        while (!(t & 0x88)) { const p = b[t]; if (p) { if ((p & 8) === by && ((p & 7) === B || (p & 7) === Q)) out.push(t); break; } t += d; }
      }
      for (const d of R_OFF) {
        let t = s + d;
        while (!(t & 0x88)) { const p = b[t]; if (p) { if ((p & 8) === by && ((p & 7) === R || (p & 7) === Q)) out.push(t); break; } t += d; }
      }
      return out;
    }

    inCheck(side) {
      if (side === undefined) side = this.turn;
      return this.attacked(this.kings[side ? 1 : 0], side ^ 8);
    }

    // Pseudo-legal moves. capturesOnly for quiescence.
    pseudo(capturesOnly) {
      const b = this.board, us = this.turn, them = us ^ 8, moves = [];
      for (let s = 0; s < 128; s++) {
        if (s & 0x88) { s += 7; continue; }
        const p = b[s];
        if (!p || (p & 8) !== us) continue;
        const type = p & 7;
        if (type === P) {
          const fwd = us === WHITE ? 16 : -16;
          const startRank = us === WHITE ? 1 : 6;
          const promoRank = us === WHITE ? 6 : 1;
          const rank = s >> 4;
          const t = s + fwd;
          if (!(t & 0x88) && !b[t]) {
            if (rank === promoRank) {
              moves.push(mk(s, t, Q, F_PROMO));
              if (!capturesOnly) { moves.push(mk(s, t, N, F_PROMO)); moves.push(mk(s, t, R, F_PROMO)); moves.push(mk(s, t, B, F_PROMO)); }
            } else if (!capturesOnly) {
              moves.push(mk(s, t, 0, 0));
              const t2 = t + fwd;
              if (rank === startRank && !b[t2]) moves.push(mk(s, t2, 0, F_DOUBLE));
            }
          }
          for (const d of [fwd - 1, fwd + 1]) {
            const c = s + d;
            if (c & 0x88) continue;
            if (b[c] && (b[c] & 8) === them) {
              if (rank === promoRank) {
                moves.push(mk(s, c, Q, F_PROMO | F_CAPTURE));
                if (!capturesOnly) { moves.push(mk(s, c, N, F_PROMO | F_CAPTURE)); moves.push(mk(s, c, R, F_PROMO | F_CAPTURE)); moves.push(mk(s, c, B, F_PROMO | F_CAPTURE)); }
              } else moves.push(mk(s, c, 0, F_CAPTURE));
            } else if (c === this.ep) {
              moves.push(mk(s, c, 0, F_CAPTURE | F_EP));
            }
          }
        } else if (type === N || type === K) {
          const offs = type === N ? N_OFF : K_OFF;
          for (let i = 0; i < 8; i++) {
            const t = s + offs[i];
            if (t & 0x88) continue;
            const q = b[t];
            if (!q) { if (!capturesOnly) moves.push(mk(s, t, 0, 0)); }
            else if ((q & 8) === them) moves.push(mk(s, t, 0, F_CAPTURE));
          }
          if (type === K && !capturesOnly) {
            if (us === WHITE && s === 0x04) {
              if ((this.castle & 1) && !b[5] && !b[6] && b[7] === (R | WHITE) && !this.attacked(4, BLACK) && !this.attacked(5, BLACK) && !this.attacked(6, BLACK)) moves.push(mk(4, 6, 0, F_CASTLE));
              if ((this.castle & 2) && !b[3] && !b[2] && !b[1] && b[0] === (R | WHITE) && !this.attacked(4, BLACK) && !this.attacked(3, BLACK) && !this.attacked(2, BLACK)) moves.push(mk(4, 2, 0, F_CASTLE));
            } else if (us === BLACK && s === 0x74) {
              if ((this.castle & 4) && !b[0x75] && !b[0x76] && b[0x77] === (R | BLACK) && !this.attacked(0x74, WHITE) && !this.attacked(0x75, WHITE) && !this.attacked(0x76, WHITE)) moves.push(mk(0x74, 0x76, 0, F_CASTLE));
              if ((this.castle & 8) && !b[0x73] && !b[0x72] && !b[0x71] && b[0x70] === (R | BLACK) && !this.attacked(0x74, WHITE) && !this.attacked(0x73, WHITE) && !this.attacked(0x72, WHITE)) moves.push(mk(0x74, 0x72, 0, F_CASTLE));
            }
          }
        } else {
          const offs = type === B ? B_OFF : type === R ? R_OFF : K_OFF;
          for (let i = 0; i < offs.length; i++) {
            const d = offs[i];
            let t = s + d;
            while (!(t & 0x88)) {
              const q = b[t];
              if (!q) { if (!capturesOnly) moves.push(mk(s, t, 0, 0)); }
              else { if ((q & 8) === them) moves.push(mk(s, t, 0, F_CAPTURE)); break; }
              t += d;
            }
          }
        }
      }
      return moves;
    }

    make(m) {
      const b = this.board;
      const from = mFrom(m), to = mTo(m), flags = mFlags(m);
      const piece = b[from], us = this.turn;
      let captured = b[to], capSq = to;
      if (flags & F_EP) { capSq = us === WHITE ? to - 16 : to + 16; captured = b[capSq]; }
      this.stack.push({ m, captured, castle: this.castle, ep: this.ep, halfmove: this.halfmove, h1: this.h1, h2: this.h2 });

      let h1 = this.h1, h2 = this.h2;
      h1 ^= ZC1[this.castle]; h2 ^= ZC2[this.castle];
      if (this.ep >= 0) { h1 ^= ZE1[this.ep & 7]; h2 ^= ZE2[this.ep & 7]; }

      if (captured) { b[capSq] = 0; h1 ^= ZP1[captured * 128 + capSq]; h2 ^= ZP2[captured * 128 + capSq]; }
      b[from] = 0; h1 ^= ZP1[piece * 128 + from]; h2 ^= ZP2[piece * 128 + from];
      const placed = flags & F_PROMO ? (mPromo(m) | us) : piece;
      b[to] = placed; h1 ^= ZP1[placed * 128 + to]; h2 ^= ZP2[placed * 128 + to];

      if (flags & F_CASTLE) {
        let rf, rt;
        if (to === from + 2) { rf = from + 3; rt = from + 1; } else { rf = from - 4; rt = from - 1; }
        const rook = b[rf];
        b[rf] = 0; b[rt] = rook;
        h1 ^= ZP1[rook * 128 + rf] ^ ZP1[rook * 128 + rt];
        h2 ^= ZP2[rook * 128 + rf] ^ ZP2[rook * 128 + rt];
      }
      if ((piece & 7) === K) this.kings[us ? 1 : 0] = to;

      this.castle &= CASTLE_MASK[from] & CASTLE_MASK[to];
      this.ep = flags & F_DOUBLE ? (from + to) >> 1 : -1;
      this.halfmove = (captured || (piece & 7) === P) ? 0 : this.halfmove + 1;
      if (us === BLACK) this.fullmove++;
      this.turn = us ^ 8;

      h1 ^= ZC1[this.castle]; h2 ^= ZC2[this.castle];
      if (this.ep >= 0) { h1 ^= ZE1[this.ep & 7]; h2 ^= ZE2[this.ep & 7]; }
      h1 ^= ZT1; h2 ^= ZT2;
      this.h1 = h1; this.h2 = h2;
      this.hashHistory.push(h1);
    }

    unmake() {
      const st = this.stack.pop();
      const b = this.board, m = st.m;
      const from = mFrom(m), to = mTo(m), flags = mFlags(m);
      this.turn ^= 8;
      const us = this.turn;
      if (us === BLACK) this.fullmove--;
      let piece = b[to];
      if (flags & F_PROMO) piece = P | us;
      b[from] = piece;
      b[to] = 0;
      if (st.captured) {
        const capSq = flags & F_EP ? (us === WHITE ? to - 16 : to + 16) : to;
        b[capSq] = st.captured;
      }
      if (flags & F_CASTLE) {
        let rf, rt;
        if (to === from + 2) { rf = from + 3; rt = from + 1; } else { rf = from - 4; rt = from - 1; }
        b[rf] = b[rt]; b[rt] = 0;
      }
      if ((piece & 7) === K) this.kings[us ? 1 : 0] = from;
      this.castle = st.castle; this.ep = st.ep; this.halfmove = st.halfmove;
      this.h1 = st.h1; this.h2 = st.h2;
      this.hashHistory.pop();
    }

    makeNull() {
      this.stack.push({ m: 0, captured: 0, castle: this.castle, ep: this.ep, halfmove: this.halfmove, h1: this.h1, h2: this.h2, nul: true });
      if (this.ep >= 0) { this.h1 ^= ZE1[this.ep & 7]; this.h2 ^= ZE2[this.ep & 7]; }
      this.ep = -1;
      this.turn ^= 8; this.h1 ^= ZT1; this.h2 ^= ZT2;
      this.hashHistory.push(this.h1);
    }
    unmakeNull() {
      const st = this.stack.pop();
      this.turn ^= 8; this.ep = st.ep; this.h1 = st.h1; this.h2 = st.h2;
      this.hashHistory.pop();
    }

    legalMoves() {
      const out = [], us = this.turn;
      for (const m of this.pseudo(false)) {
        this.make(m);
        if (!this.attacked(this.kings[us ? 1 : 0], us ^ 8)) out.push(m);
        this.unmake();
      }
      return out;
    }

    isRepetition(times) {
      // count earlier occurrences of the current hash within reversible moves
      const hist = this.hashHistory, n = hist.length - 1, cur = hist[n];
      let count = 0;
      for (let i = n - 2; i >= 0 && i >= n - this.halfmove; i -= 2) {
        if (hist[i] === cur) { count++; if (count >= times) return true; }
      }
      return false;
    }

    insufficientMaterial() {
      let minors = 0, bishopsColor = [];
      for (let s = 0; s < 128; s++) {
        if (s & 0x88) { s += 7; continue; }
        const t = this.board[s] & 7;
        if (!t || t === K) continue;
        if (t === P || t === R || t === Q) return false;
        minors++;
        if (t === B) bishopsColor.push(((s >> 4) + (s & 7)) & 1);
      }
      if (minors <= 1) return true;
      if (minors === bishopsColor.length && bishopsColor.every((c) => c === bishopsColor[0])) return true;
      return false;
    }

    // Returns null if game continues, else {result:'1-0'|'0-1'|'1/2-1/2', reason}
    gameOver() {
      const moves = this.legalMoves();
      if (!moves.length) {
        if (this.inCheck()) return { result: this.turn === WHITE ? '0-1' : '1-0', reason: 'checkmate' };
        return { result: '1/2-1/2', reason: 'stalemate' };
      }
      if (this.halfmove >= 100) return { result: '1/2-1/2', reason: '50-move rule' };
      if (this.isRepetition(2)) return { result: '1/2-1/2', reason: 'threefold repetition' };
      if (this.insufficientMaterial()) return { result: '1/2-1/2', reason: 'insufficient material' };
      return null;
    }

    uci(m) {
      return sqName(mFrom(m)) + sqName(mTo(m)) + (mFlags(m) & F_PROMO ? LETTER[mPromo(m)] : '');
    }

    moveFromUci(u) {
      const from = sqFromName(u.slice(0, 2)), to = sqFromName(u.slice(2, 4));
      const promo = u[4] ? LETTER.indexOf(u[4]) : 0;
      for (const m of this.legalMoves()) {
        if (mFrom(m) === from && mTo(m) === to && (!(mFlags(m) & F_PROMO) || mPromo(m) === (promo || Q))) return m;
      }
      return 0;
    }

    san(m, legal) {
      legal = legal || this.legalMoves();
      const from = mFrom(m), to = mTo(m), flags = mFlags(m);
      const piece = this.board[from], type = piece & 7;
      let s;
      if (flags & F_CASTLE) s = to > from ? 'O-O' : 'O-O-O';
      else {
        s = '';
        if (type !== P) {
          s += LETTER[type].toUpperCase();
          const others = legal.filter((o) => o !== m && mTo(o) === to && (this.board[mFrom(o)] & 7) === type && mFrom(o) !== from);
          if (others.length) {
            const sameFile = others.some((o) => (mFrom(o) & 7) === (from & 7));
            const sameRank = others.some((o) => (mFrom(o) >> 4) === (from >> 4));
            if (!sameFile) s += 'abcdefgh'[from & 7];
            else if (!sameRank) s += (from >> 4) + 1;
            else s += sqName(from);
          }
        } else if (flags & F_CAPTURE) s += 'abcdefgh'[from & 7];
        if (flags & F_CAPTURE) s += 'x';
        s += sqName(to);
        if (flags & F_PROMO) s += '=' + LETTER[mPromo(m)].toUpperCase();
      }
      this.make(m);
      if (this.inCheck()) s += this.legalMoves().length ? '+' : '#';
      this.unmake();
      return s;
    }
  }
  Position.START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  // ---- Evaluation (simplified PSTs, tapered king) ----------------------------
  // Tables are from White's view, index [rank7..rank0][file], i.e. row 0 = rank 8.
  const PST_SRC = {
    1: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
    2: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
    3: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
    4: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
    5: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
    6: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
    7: [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50],
  };
  // PST[type][color?1:0][sq0x88]
  const PST = [];
  for (let t = 1; t <= 7; t++) {
    const w = new Int16Array(128), bl = new Int16Array(128);
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
      w[r * 16 + f] = PST_SRC[t][(7 - r) * 8 + f];
      bl[r * 16 + f] = PST_SRC[t][r * 8 + f];
    }
    PST[t] = [w, bl];
  }
  const PHASE_W = [0, 0, 1, 1, 2, 4, 0];

  function evaluate(pos) {
    const b = pos.board;
    let mg = 0, kingMg = 0, kingEg = 0, phase = 0;
    let wb = 0, bb = 0;
    const pawnFiles = [new Int8Array(8), new Int8Array(8)];
    for (let s = 0; s < 128; s++) {
      if (s & 0x88) { s += 7; continue; }
      const p = b[s];
      if (!p) continue;
      const t = p & 7, c = p & 8 ? 1 : 0, sign = c ? -1 : 1;
      phase += PHASE_W[t];
      if (t === K) {
        kingMg += sign * PST[6][c][s];
        kingEg += sign * PST[7][c][s];
        continue;
      }
      mg += sign * (VALUE[t] + PST[t][c][s]);
      if (t === B) { if (c) bb++; else wb++; }
      if (t === P) pawnFiles[c][s & 7]++;
    }
    if (wb >= 2) mg += 30;
    if (bb >= 2) mg -= 30;
    // doubled / isolated pawns
    for (let c = 0; c < 2; c++) {
      const sign = c ? -1 : 1, pf = pawnFiles[c];
      for (let f = 0; f < 8; f++) {
        if (!pf[f]) continue;
        if (pf[f] > 1) mg -= sign * 12 * (pf[f] - 1);
        if ((f === 0 || !pf[f - 1]) && (f === 7 || !pf[f + 1])) mg -= sign * 10 * pf[f];
      }
    }
    if (phase > 24) phase = 24;
    let score = mg + Math.round((kingMg * phase + kingEg * (24 - phase)) / 24);
    // in endgames with a material edge, push enemy king to edge
    if (phase <= 6) {
      const wk = pos.kings[0], bk = pos.kings[1];
      const dist = Math.abs((wk & 7) - (bk & 7)) + Math.abs((wk >> 4) - (bk >> 4));
      if (score > 200) score += (14 - dist) * 4 + centerDist(bk) * 6;
      else if (score < -200) score -= (14 - dist) * 4 + centerDist(wk) * 6;
    }
    return pos.turn === WHITE ? score : -score;
  }
  function centerDist(s) {
    const f = s & 7, r = s >> 4;
    return Math.max(3 - f, f - 4) + Math.max(3 - r, r - 4);
  }

  // ---- Search ----------------------------------------------------------------
  const MATE = 100000, INF = 1000000, MAX_PLY = 64;
  const TT_BITS = 18, TT_SIZE = 1 << TT_BITS, TT_MASK = TT_SIZE - 1;

  class Searcher {
    constructor() {
      this.ttKey = new Int32Array(TT_SIZE);
      this.ttMove = new Int32Array(TT_SIZE);
      this.ttScore = new Int32Array(TT_SIZE);
      this.ttDepth = new Int8Array(TT_SIZE);
      this.ttFlag = new Int8Array(TT_SIZE);
      this.killers = [];
      this.history = new Int32Array(16 * 128);
    }

    clear() {
      this.ttKey.fill(0); this.ttMove.fill(0); this.ttDepth.fill(0); this.ttFlag.fill(0);
    }

    orderMoves(pos, moves, ttMove, ply) {
      const b = pos.board, scores = new Array(moves.length);
      const k = this.killers[ply] || [];
      for (let i = 0; i < moves.length; i++) {
        const m = moves[i];
        let sc;
        if (m === ttMove) sc = 1e9;
        else if (mFlags(m) & F_CAPTURE) {
          const victim = mFlags(m) & F_EP ? P : b[mTo(m)] & 7;
          sc = 1e7 + VALUE[victim] * 10 - VALUE[b[mFrom(m)] & 7] / 10;
        } else if (mFlags(m) & F_PROMO) sc = 9e6;
        else if (m === k[0]) sc = 8e6;
        else if (m === k[1]) sc = 7e6;
        else sc = this.history[b[mFrom(m)] * 128 + mTo(m)];
        scores[i] = sc;
      }
      const idx = moves.map((_, i) => i).sort((a, c) => scores[c] - scores[a]);
      return idx.map((i) => moves[i]);
    }

    quiesce(pos, alpha, beta, ply) {
      if ((++this.nodes & 2047) === 0 && Date.now() > this.deadline) this.stopped = true;
      if (this.stopped) return 0;
      const stand = evaluate(pos);
      if (stand >= beta) return beta;
      if (stand > alpha) alpha = stand;
      if (ply >= MAX_PLY) return stand;
      const us = pos.turn;
      const moves = this.orderMoves(pos, pos.pseudo(true), 0, ply);
      for (const m of moves) {
        // delta pruning
        const victim = mFlags(m) & F_EP ? P : pos.board[mTo(m)] & 7;
        if (stand + VALUE[victim] + 200 < alpha && !(mFlags(m) & F_PROMO)) continue;
        pos.make(m);
        if (pos.attacked(pos.kings[us ? 1 : 0], us ^ 8)) { pos.unmake(); continue; }
        const sc = -this.quiesce(pos, -beta, -alpha, ply + 1);
        pos.unmake();
        if (this.stopped) return 0;
        if (sc >= beta) return beta;
        if (sc > alpha) alpha = sc;
      }
      return alpha;
    }

    search(pos, depth, alpha, beta, ply, allowNull) {
      if ((++this.nodes & 2047) === 0 && Date.now() > this.deadline) this.stopped = true;
      if (this.stopped) return 0;
      if (ply > 0) {
        if (pos.halfmove >= 100 || pos.isRepetition(1) || pos.insufficientMaterial()) return 0;
        // mate distance pruning
        alpha = Math.max(alpha, -MATE + ply);
        beta = Math.min(beta, MATE - ply - 1);
        if (alpha >= beta) return alpha;
      }
      const us = pos.turn;
      const inCheck = pos.inCheck();
      if (inCheck) depth++;
      if (depth <= 0) return this.quiesce(pos, alpha, beta, ply);

      const idx = pos.h1 & TT_MASK;
      let ttMove = 0;
      if (this.ttKey[idx] === pos.h2) {
        ttMove = this.ttMove[idx];
        if (ply > 0 && this.ttDepth[idx] >= depth) {
          let s = this.ttScore[idx];
          if (s > MATE - 1000) s -= ply; else if (s < -MATE + 1000) s += ply;
          const f = this.ttFlag[idx];
          if (f === 1 || (f === 2 && s >= beta) || (f === 3 && s <= alpha)) return s;
        }
      }

      // null move pruning
      if (allowNull && !inCheck && depth >= 3 && ply > 0 && beta < MATE - 1000 && this.hasPieces(pos, us)) {
        pos.makeNull();
        const sc = -this.search(pos, depth - 3, -beta, -beta + 1, ply + 1, false);
        pos.unmakeNull();
        if (this.stopped) return 0;
        if (sc >= beta) return beta;
      }

      const moves = this.orderMoves(pos, pos.pseudo(false), ttMove, ply);
      let best = -INF, bestMove = 0, legal = 0, origAlpha = alpha;
      for (const m of moves) {
        if (ply === 0 && this.exclude && this.exclude.has(m)) continue; // "second best" searches
        pos.make(m);
        if (pos.attacked(pos.kings[us ? 1 : 0], us ^ 8)) { pos.unmake(); continue; }
        legal++;
        let sc;
        const quiet = !(mFlags(m) & (F_CAPTURE | F_PROMO));
        if (legal === 1) sc = -this.search(pos, depth - 1, -beta, -alpha, ply + 1, true);
        else {
          // late move reduction
          let red = 0;
          if (legal > 4 && depth >= 3 && quiet && !inCheck && !pos.inCheck()) red = 1;
          sc = -this.search(pos, depth - 1 - red, -alpha - 1, -alpha, ply + 1, true);
          if (sc > alpha && (red || sc < beta)) sc = -this.search(pos, depth - 1, -beta, -alpha, ply + 1, true);
        }
        pos.unmake();
        if (this.stopped) return 0;
        if (sc > best) {
          best = sc; bestMove = m;
          if (ply === 0) { this.rootBest = m; this.rootScore = sc; }
        }
        if (sc > alpha) alpha = sc;
        if (alpha >= beta) {
          if (quiet) {
            const k = this.killers[ply] || (this.killers[ply] = [0, 0]);
            if (k[0] !== m) { k[1] = k[0]; k[0] = m; }
            this.history[pos.board[mFrom(m)] * 128 + mTo(m)] += depth * depth;
          }
          break;
        }
      }
      if (!legal) return inCheck ? -MATE + ply : 0;

      if (ply === 0 && this.exclude) return best; // don't remember a score that skipped moves
      let store = best;
      if (store > MATE - 1000) store += ply; else if (store < -MATE + 1000) store -= ply;
      this.ttKey[idx] = pos.h2; this.ttMove[idx] = bestMove; this.ttScore[idx] = store;
      this.ttDepth[idx] = depth; this.ttFlag[idx] = best >= beta ? 2 : best <= origAlpha ? 3 : 1;
      return best;
    }

    hasPieces(pos, us) {
      for (let s = 0; s < 128; s++) {
        if (s & 0x88) { s += 7; continue; }
        const p = pos.board[s];
        if (p && (p & 8) === us && (p & 7) !== P && (p & 7) !== K) return true;
      }
      return false;
    }

    pv(pos, first, maxLen) {
      const line = [];
      let m = first, made = 0;
      const seen = new Set();
      while (m && line.length < maxLen) {
        const legal = pos.legalMoves();
        if (!legal.includes(m)) break;
        line.push(pos.uci(m));
        pos.make(m); made++;
        if (seen.has(pos.h1)) break;
        seen.add(pos.h1);
        const idx = pos.h1 & TT_MASK;
        m = this.ttKey[idx] === pos.h2 ? this.ttMove[idx] : 0;
      }
      while (made--) pos.unmake();
      return line;
    }

    // opts: {timeMs, maxDepth, exclude: [uci...] (root moves to skip)}
    think(pos, opts) {
      opts = opts || {};
      const timeMs = opts.timeMs || 1000, maxDepth = opts.maxDepth || 30;
      this.deadline = Date.now() + timeMs;
      this.stopped = false; this.nodes = 0;
      this.killers = [];
      this.history.fill(0);
      this.exclude = opts.exclude && opts.exclude.length ? new Set(opts.exclude.map((u) => pos.moveFromUci(u)).filter(Boolean)) : null;
      const legal = pos.legalMoves().filter((m) => !this.exclude || !this.exclude.has(m));
      if (!legal.length) { this.exclude = null; return null; }
      let result = { move: legal[0], score: 0, depth: 0, pv: [pos.uci(legal[0])] };
      for (let d = 1; d <= maxDepth; d++) {
        this.rootBest = 0;
        const sc = this.search(pos, d, -INF, INF, 0, false);
        if (this.stopped) {
          // partial iteration: keep its best move only if it improved on the full one
          break;
        }
        if (this.rootBest) result = { move: this.rootBest, score: sc, depth: d, pv: this.pv(pos, this.rootBest, 12) };
        if (Math.abs(sc) > MATE - 1000 && d >= (MATE - Math.abs(sc)) + 1) break; // found shortest mate
        if (Date.now() > this.deadline - timeMs * 0.45 && d >= 2) break; // next iteration likely won't finish
      }
      this.exclude = null;
      result.nodes = this.nodes;
      result.uci = pos.uci(result.move);
      return result;
    }

    // Score every root move (used for weaker bots & move ranking)
    rankMoves(pos, depth, timeMs) {
      this.deadline = Date.now() + (timeMs || 2000);
      this.stopped = false; this.nodes = 0;
      const out = [];
      for (const m of pos.legalMoves()) {
        pos.make(m);
        let sc = depth <= 1 ? -this.quiesce(pos, -INF, INF, 1) : -this.search(pos, depth - 1, -INF, INF, 1, true);
        pos.unmake();
        if (this.stopped) sc = -this.quiesceSafe(pos, m);
        out.push({ move: m, uci: pos.uci(m), score: sc });
      }
      out.sort((a, b) => b.score - a.score);
      return out;
    }
    quiesceSafe(pos, m) {
      pos.make(m);
      const e = evaluate(pos);
      pos.unmake();
      return e;
    }

    // Shortest forced mate for side to move within maxN moves; returns N or 0
    mateIn(pos, maxN) {
      for (let n = 1; n <= maxN; n++) {
        if (this.mateSearch(pos, n * 2 - 1)) return n;
      }
      return 0;
    }
    mateSearch(pos, plies) {
      // attacker to move: exists move such that all replies lose within plies-1
      const us = pos.turn;
      for (const m of pos.legalMoves()) {
        pos.make(m);
        const ok = this.defend(pos, plies - 1);
        pos.unmake();
        if (ok) return m;
      }
      return 0;
      void us;
    }
    defend(pos, plies) {
      const replies = pos.legalMoves();
      if (!replies.length) return pos.inCheck(); // mated = success, stalemate = fail
      if (plies <= 0) return false;
      for (const r of replies) {
        pos.make(r);
        const ok = this.mateSearch(pos, plies - 1);
        pos.unmake();
        if (!ok) return false;
      }
      return true;
    }
    // All attacker moves that keep a mate within n moves
    mateMoves(pos, n) {
      const out = [];
      for (const m of pos.legalMoves()) {
        pos.make(m);
        if (this.defend(pos, n * 2 - 2)) out.push(m);
        pos.unmake();
      }
      return out;
    }
  }

  const api = {
    Position, Searcher, evaluate,
    EMPTY, P, N, B, R, Q, K, WHITE, BLACK, VALUE, NAMES, LETTER,
    F_CAPTURE, F_EP, F_CASTLE, F_DOUBLE, F_PROMO, MATE,
    mFrom, mTo, mPromo, mFlags, sqName, sqFromName, N_OFF, K_OFF, B_OFF, R_OFF,
  };

  // ---- Worker mode -------------------------------------------------------------
  const isWorker = typeof self !== 'undefined' && typeof window === 'undefined' && typeof importScripts === 'function';
  if (isWorker) {
    const searcher = new Searcher();
    self.onmessage = (e) => {
      const { id, type, fen, moves, opts } = e.data;
      const pos = new Position(fen);
      for (const u of moves || []) { const m = pos.moveFromUci(u); if (m) pos.make(m); }
      let res;
      try {
        if (type === 'think') {
          const r = searcher.think(pos, opts);
          res = r && { uci: r.uci, score: r.score, depth: r.depth, pv: r.pv, nodes: r.nodes };
        } else if (type === 'rank') {
          res = searcher.rankMoves(pos, opts.depth || 2, opts.timeMs).map((x) => ({ uci: x.uci, score: x.score }));
        } else if (type === 'newgame') {
          searcher.clear(); res = true;
        }
      } catch (err) { res = { error: String(err && err.message || err) }; }
      self.postMessage({ id, res });
    };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Chess = api;
})(typeof self !== 'undefined' ? self : this);
