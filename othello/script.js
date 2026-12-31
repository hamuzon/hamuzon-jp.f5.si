(function () {
  "use strict";
  var BLACK = 1, WHITE = -1, EMPTY = 0;
  var DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];

  var W = [
    120, -20, 20, 5, 5, 20, -20, 120,
    -20, -40, -5, -5, -5, -5, -40, -20,
    20, -5, 15, 3, 3, 15, -5, 20,
    5, -5, 3, 3, 3, 3, -5, 5,
    5, -5, 3, 3, 3, 3, -5, 5,
    20, -5, 15, 3, 3, 15, -5, 20,
    -20, -40, -5, -5, -5, -5, -40, -20,
    120, -20, 20, 5, 5, 20, -20, 120
  ];
  var CORNERS = [0, 7, 56, 63];
  var ADJ = { 1: [0], 8: [0], 9: [0], 6: [7], 14: [7], 15: [7], 48: [56], 49: [56], 57: [56], 54: [63], 55: [63], 62: [63] };

  var settings = { mode: "cpu", color: "black", first: "user", level: "normal" };
  var opts = { showCpuMoves: false, showRecommend: false };
  var OPTS_KEY = "othello.opts.v1";
  var SETTINGS_KEY = "othello.settings.v1";
  var game = null;
  var showHints = true;
  var cpuTimer = null, toastTimer = null;
  var recCache = {}, recCacheSize = 0;

  var boardEl = document.getElementById("board");
  var statusEl = document.getElementById("status");
  var toastEl = document.getElementById("toast");
  var cells = [];

  for (var i = 0; i < 64; i++) {
    (function (idx) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "cell";
      b.setAttribute("role", "gridcell");
      b.addEventListener("click", function () { onCell(idx); });
      boardEl.appendChild(b);
      cells.push(b);
    })(i);
  }

  function coord(idx) { return "ABCDEFGH"[idx % 8] + (Math.floor(idx / 8) + 1); }
  function colorName(c) { return c === BLACK ? "黒" : "白"; }
  function other(c) { return -c; }
  function rand() {
    if (typeof crypto !== "undefined" && crypto && typeof crypto.getRandomValues === "function") {
      var a = new Uint32Array(1);
      crypto.getRandomValues(a);
      return a[0] / 4294967296;
    }
    return Math.random();
  }

  function flipsFor(board, idx, color) {
    if (board[idx] !== EMPTY) return null;
    var r = Math.floor(idx / 8), c = idx % 8, all = [];
    for (var d = 0; d < 8; d++) {
      var dr = DIRS[d][0], dc = DIRS[d][1], line = [];
      var nr = r + dr, nc = c + dc;
      while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && board[nr * 8 + nc] === -color) {
        line.push(nr * 8 + nc); nr += dr; nc += dc;
      }
      if (line.length && nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && board[nr * 8 + nc] === color) {
        all = all.concat(line);
      }
    }
    return all.length ? all : null;
  }
  function legalMoves(board, color) {
    var res = [];
    for (var i = 0; i < 64; i++) {
      var f = flipsFor(board, i, color);
      if (f) res.push({ idx: i, flips: f });
    }
    return res;
  }
  function applyMove(board, move, color) {
    var b = board.slice();
    b[move.idx] = color;
    for (var i = 0; i < move.flips.length; i++) b[move.flips[i]] = color;
    return b;
  }
  function counts(board) {
    var black = 0, white = 0;
    for (var i = 0; i < 64; i++) {
      if (board[i] === BLACK) black++;
      else if (board[i] === WHITE) white++;
    }
    return { black: black, white: white, empty: 64 - black - white };
  }

  function evaluate(board, color) {
    var opp = -color, score = 0, my = 0, op = 0, empty = 0;
    for (var i = 0; i < 64; i++) {
      var v = board[i];
      if (v === EMPTY) { empty++; continue; }
      var w = W[i];

      if (ADJ[i] && board[ADJ[i][0]] !== EMPTY) w = Math.abs(w) * 0.4;
      if (v === color) { score += w; my++; }
      else { score -= w; op++; }
    }
    var myMob = legalMoves(board, color).length;
    var opMob = legalMoves(board, opp).length;
    if (myMob + opMob > 0) score += 12 * (myMob - opMob);

    var phase = empty > 24 ? 0 : (empty > 12 ? 1.5 : 8);
    score += phase * (my - op);
    return score;
  }
  function search(board, color, depth, alpha, beta, rootColor) {
    var moves = legalMoves(board, color);
    if (depth === 0 || (moves.length === 0 && legalMoves(board, -color).length === 0)) {
      var c = counts(board);
      var mine = rootColor === BLACK ? c.black : c.white;
      var theirs = rootColor === BLACK ? c.white : c.black;
      if (c.empty === 0 || moves.length === 0 && legalMoves(board, -color).length === 0) {
        return (mine - theirs) * 1000;
      }
      return evaluate(board, rootColor);
    }
    if (moves.length === 0) {
      return search(board, -color, depth - 1, alpha, beta, rootColor);
    }
    moves.sort(function (a, b) { return W[b.idx] - W[a.idx]; });
    var i, val;
    if (color === rootColor) {
      var best = -Infinity;
      for (i = 0; i < moves.length; i++) {
        val = search(applyMove(board, moves[i], color), -color, depth - 1, alpha, beta, rootColor);
        if (val > best) best = val;
        if (best > alpha) alpha = best;
        if (alpha >= beta) break;
      }
      return best;
    } else {
      var worst = Infinity;
      for (i = 0; i < moves.length; i++) {
        val = search(applyMove(board, moves[i], color), -color, depth - 1, alpha, beta, rootColor);
        if (val < worst) worst = val;
        if (worst < beta) beta = worst;
        if (alpha >= beta) break;
      }
      return worst;
    }
  }
  function cpuChoose(board, color, level) {
    var moves = legalMoves(board, color);
    if (!moves.length) return null;
    if (moves.length === 1) return moves[0];
    var empty = counts(board).empty;

    if (level === "easy") {

      if (rand() < 0.45) return moves[Math.floor(rand() * moves.length)];
      var scored = moves.map(function (m) {
        var s = m.flips.length + rand() * 4;
        if (CORNERS.indexOf(m.idx) >= 0 && rand() < 0.7) s -= 30;
        return { m: m, s: s };
      }).sort(function (a, b) { return b.s - a.s; });
      return scored[0].m;
    }

    var depth;
    if (level === "normal") depth = empty <= 10 ? empty : 3;
    else depth = empty <= 12 ? empty : 6;

    var best = -Infinity, bestMoves = [];
    moves.sort(function (a, b) { return W[b.idx] - W[a.idx]; });
    for (var i = 0; i < moves.length; i++) {
      var val = search(applyMove(board, moves[i], color), -color, depth - 1, -Infinity, Infinity, color);
      if (level === "normal") val += rand() * 14;
      if (val > best + 0.001) { best = val; bestMoves = [moves[i]]; }
      else if (Math.abs(val - best) <= 0.001) bestMoves.push(moves[i]);
    }
    return bestMoves[Math.floor(rand() * bestMoves.length)];
  }

  // ===== おすすめ手用の強めのエンジン（反復深化＋置換表＋評価改善） =====
  var S_CORNERS = [0, 7, 56, 63];
  var S_RAYS = [], S_NEI = [];
  (function () {
    for (var i = 0; i < 64; i++) {
      var r = Math.floor(i / 8), c = i % 8, rays = [], nb = [];
      for (var d = 0; d < 8; d++) {
        var arr = [], nr = r + DIRS[d][0], nc = c + DIRS[d][1];
        while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
          arr.push(nr * 8 + nc); nr += DIRS[d][0]; nc += DIRS[d][1];
        }
        rays.push(arr);
      }
      for (var dr = -1; dr <= 1; dr++) for (var dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        var rr = r + dr, cc = c + dc;
        if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) nb.push(rr * 8 + cc);
      }
      S_RAYS.push(rays);
      S_NEI.push(nb);
    }
  })();

  // Zobristハッシュ（毎回同じ値になるよう決定的に生成）
  var sSeed = 0x9e3779b9;
  function sRnd() {
    sSeed ^= sSeed << 13; sSeed ^= sSeed >>> 17; sSeed ^= sSeed << 5;
    return sSeed | 0;
  }
  var S_Z1 = [], S_Z2 = [];
  for (var szi = 0; szi < 64; szi++) {
    S_Z1.push([sRnd(), sRnd()]);
    S_Z2.push([sRnd(), sRnd()]);
  }
  var S_SIDE1 = sRnd(), S_SIDE2 = sRnd();

  var S_CB = new Array(64).fill(0);
  S_CB[0] = S_CB[7] = S_CB[56] = S_CB[63] = 10000;

  var sTT = new Map();
  function sTTGet(h1, h2) {
    var m = sTT.get(h1 >>> 0);
    return m ? m.get(h2 >>> 0) : undefined;
  }
  function sTTSet(h1, h2, entry) {
    var k1 = h1 >>> 0, m = sTT.get(k1);
    if (!m) { m = new Map(); sTT.set(k1, m); }
    m.set(h2 >>> 0, entry);
  }
  var sNodes = 0, sDeadline = 0, sAborted = false;
  // 序盤は軽め、中盤以降はしっかり読む（ミリ秒）
  function recBudgetMs(empty) { return empty > 48 ? 350 : 800; }

  function sGenMoves(b, color) {
    var opp = -color, res = [];
    for (var i = 0; i < 64; i++) {
      if (b[i] !== EMPTY) continue;
      var flips = null;
      for (var d = 0; d < 8; d++) {
        var ray = S_RAYS[i][d], k = 0;
        while (k < ray.length && b[ray[k]] === opp) k++;
        if (k > 0 && k < ray.length && b[ray[k]] === color) {
          if (!flips) flips = [];
          for (var j = 0; j < k; j++) flips.push(ray[j]);
        }
      }
      if (flips) res.push({ idx: i, flips: flips });
    }
    return res;
  }

  function sCountMoves(b, color) {
    var opp = -color, count = 0;
    for (var i = 0; i < 64; i++) {
      if (b[i] !== EMPTY) continue;
      for (var d = 0; d < 8; d++) {
        var ray = S_RAYS[i][d], k = 0;
        while (k < ray.length && b[ray[k]] === opp) k++;
        if (k > 0 && k < ray.length && b[ray[k]] === color) { count++; break; }
      }
    }
    return count;
  }

  var S_EDGES = [
    [0, 1, 2, 3, 4, 5, 6, 7],
    [0, 8, 16, 24, 32, 40, 48, 56],
    [7, 15, 23, 31, 39, 47, 55, 63],
    [56, 57, 58, 59, 60, 61, 62, 63]
  ];
  function sEdgeStable(b, color) {
    var st = 0;
    for (var e = 0; e < 4; e++) {
      var ed = S_EDGES[e], k;
      if (b[ed[0]] === color) { k = 0; while (k < 8 && b[ed[k]] === color) { st++; k++; } }
      if (b[ed[7]] === color) { k = 7; while (k >= 0 && b[ed[k]] === color) { st++; k--; } }
    }
    return st;
  }

  var sMobW = [30, 20, 10, 2];
  function sEvalPos(b, color, empty) {
    // 合法手生成をせずに手数だけ数える（評価の高速化）
    var myMob = sCountMoves(b, color), opMob = sCountMoves(b, -color);
    var my = 0, op = 0, pos = 0, myFront = 0, opFront = 0;
    for (var i = 0; i < 64; i++) {
      var v = b[i];
      if (v === EMPTY) continue;
      if (v === color) { pos += W[i]; my++; } else { pos -= W[i]; op++; }
      if (empty > 12) {
        var nb = S_NEI[i], fr = false;
        for (var j = 0; j < nb.length; j++) if (b[nb[j]] === EMPTY) { fr = true; break; }
        if (fr) { if (v === color) myFront++; else opFront++; }
      }
    }
    if (myMob === 0 && opMob === 0) return (my - op) * 10000;
    var score = pos;
    var mobW = empty > 44 ? sMobW[0] : (empty > 24 ? sMobW[1] : (empty > 12 ? sMobW[2] : sMobW[3]));
    score += mobW * (myMob - opMob);
    if (empty > 12) {
      var frontW = empty > 40 ? 8 : (empty > 24 ? 5 : 2);
      score += frontW * (opFront - myFront);
    }
    var phase = empty > 24 ? 0 : (empty > 12 ? 1.5 : 8);
    score += phase * (my - op);
    for (var k = 0; k < 4; k++) {
      var cv = b[S_CORNERS[k]];
      if (cv === color) score += 150;
      else if (cv === -color) score -= 150;
    }
    if (empty > 12) score += 15 * (sEdgeStable(b, color) - sEdgeStable(b, -color));
    return score;
  }

  function sNegamax(b, color, depth, alpha, beta, h1, h2, passed, empty) {
    sNodes++;
    if ((sNodes & 1023) === 0 && Date.now() >= sDeadline) { sAborted = true; return 0; }
    if (depth <= 0) return sEvalPos(b, color, empty);

    var alphaOrig = alpha;
    var entry = sTTGet(h1, h2), ttMove = -1;
    if (entry) {
      ttMove = entry.move;
      if (entry.depth >= depth) {
        if (entry.flag === 0) return entry.value;
        if (entry.flag === 1) { if (entry.value >= beta) return entry.value; }
        else if (entry.value <= alpha) return entry.value;
      }
    }

    var moves = sGenMoves(b, color);
    if (moves.length === 0) {
      if (passed) {
        var diff = 0;
        for (var t = 0; t < 64; t++) diff += b[t] * color;
        return diff * 10000;
      }
      return sNegamax(b, -color, depth, -beta, -alpha, h1 ^ S_SIDE1, h2 ^ S_SIDE2, true, empty);
    }

    if (moves.length > 1) {
      moves.sort(function (m1, m2) {
        var s1 = (m1.idx === ttMove ? 100000 : 0) + S_CB[m1.idx] + W[m1.idx] - m1.flips.length * 0.1;
        var s2 = (m2.idx === ttMove ? 100000 : 0) + S_CB[m2.idx] + W[m2.idx] - m2.flips.length * 0.1;
        return s2 - s1;
      });
    }

    var cIdx = color === BLACK ? 0 : 1, oIdx = 1 - cIdx;
    var curH1 = h1 >>> 0, curH2 = h2 >>> 0;
    var best = -Infinity, bestMove = moves[0].idx;
    for (var i = 0; i < moves.length; i++) {
      var m = moves[i], fl = m.flips;
      // ハッシュはムーブごとにローカル変数へ計算する（親の値を壊さない）
      var mh1 = (curH1 ^ S_Z1[m.idx][cIdx]) >>> 0, mh2 = (curH2 ^ S_Z2[m.idx][cIdx]) >>> 0;
      b[m.idx] = color;
      for (var j = 0; j < fl.length; j++) {
        var f = fl[j];
        b[f] = color;
        mh1 = (mh1 ^ S_Z1[f][cIdx] ^ S_Z1[f][oIdx]) >>> 0;
        mh2 = (mh2 ^ S_Z2[f][cIdx] ^ S_Z2[f][oIdx]) >>> 0;
      }
      mh1 = (mh1 ^ S_SIDE1) >>> 0; mh2 = (mh2 ^ S_SIDE2) >>> 0;
      var val;
      if (i === 0) {
        val = -sNegamax(b, -color, depth - 1, -beta, -alpha, mh1, mh2, false, empty - 1);
      } else {
        // PVS: まずNULLウィンドウで探索し、改善したときだけ通常ウィンドウで再探索
        val = -sNegamax(b, -color, depth - 1, -alpha - 1, -alpha, mh1, mh2, false, empty - 1);
        if (!sAborted && val > alpha && val < beta) {
          val = -sNegamax(b, -color, depth - 1, -beta, -alpha, mh1, mh2, false, empty - 1);
        }
      }
      b[m.idx] = EMPTY;
      for (var j2 = 0; j2 < fl.length; j2++) b[fl[j2]] = -color;
      if (sAborted) return 0;
      if (val > best) { best = val; bestMove = m.idx; }
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }

    var flag;
    if (best <= alphaOrig) flag = 2;
    else if (best >= beta) flag = 1;
    else flag = 0;
    var old = sTTGet(curH1, curH2);
    if (!old || depth >= old.depth) sTTSet(curH1, curH2, { depth: depth, flag: flag, value: best, move: bestMove });
    return best;
  }

  function sChoose(board, color, isFirst) {
    var b = board.slice();
    var h1 = 0, h2 = 0, empty = 0;
    for (var i = 0; i < 64; i++) {
      if (b[i] === EMPTY) { empty++; continue; }
      var ci = b[i] === BLACK ? 0 : 1;
      h1 ^= S_Z1[i][ci]; h2 ^= S_Z2[i][ci];
    }
    h1 = h1 >>> 0; h2 = h2 >>> 0;
    var root = sGenMoves(b, color);
    if (!root.length) return null;
    if (root.length === 1) return root[0];
    sMobW = isFirst === false ? [36, 24, 12, 2] : [30, 20, 10, 2];

    sTT.clear();
    sNodes = 0; sAborted = false;
    sDeadline = Date.now() + recBudgetMs(empty);
    var order = root.slice(), bestMove = root[0];
    var maxD = Math.min(empty, 7);

    for (var depth = 1; depth <= maxD; depth++) {
      var alpha = -Infinity, iterVal = -Infinity, scored = [];
      for (var r = 0; r < order.length; r++) {
        var m = order[r], fl = m.flips;
        var cIdx = color === BLACK ? 0 : 1, oIdx = 1 - cIdx;
        var mh1 = (h1 ^ S_Z1[m.idx][cIdx]) >>> 0, mh2 = (h2 ^ S_Z2[m.idx][cIdx]) >>> 0;
        b[m.idx] = color;
        for (var j = 0; j < fl.length; j++) {
          var f = fl[j];
          b[f] = color;
          mh1 = (mh1 ^ S_Z1[f][cIdx] ^ S_Z1[f][oIdx]) >>> 0;
          mh2 = (mh2 ^ S_Z2[f][cIdx] ^ S_Z2[f][oIdx]) >>> 0;
        }
        var val = -sNegamax(b, -color, depth - 1, -Infinity, -alpha,
          (mh1 ^ S_SIDE1) >>> 0, (mh2 ^ S_SIDE2) >>> 0, false, empty - 1);
        b[m.idx] = EMPTY;
        for (var j2 = 0; j2 < fl.length; j2++) b[fl[j2]] = -color;
        if (sAborted) break;
        scored.push({ m: m, val: val });
        if (val > alpha) { alpha = val; iterVal = val; }
        if (iterVal >= 9000) break;
      }
      if (sAborted) break;
      scored.sort(function (a, b2) { return b2.val - a.val; });
      order = scored.map(function (s) { return s.m; });
      bestMove = scored[0].m;
      if (Math.abs(scored[0].val) >= 9000) break;
      if (Date.now() >= sDeadline) break;
    }
    return bestMove;
  }

  function recommendMove(board, color, isFirst) {
    var moves = legalMoves(board, color);
    if (!moves.length) return -1;
    if (moves.length === 1) return moves[0].idx;
    var key = board.join("") + "|" + color + "|" + (isFirst ? 1 : 0);
    if (recCache[key] !== undefined) return recCache[key];

    var chosen = sChoose(board, color, isFirst);
    var idx = chosen ? chosen.idx : -1;
    if (recCacheSize > 200) { recCache = {}; recCacheSize = 0; }
    recCache[key] = idx;
    recCacheSize++;
    return idx;
  }

  function newGame() {
    if (cpuTimer) { clearTimeout(cpuTimer); cpuTimer = null; }
    var human = settings.mode === "human";
    // ユーザー同士では「ユーザーの色」が先手の色（後手は逆の色）になる
    var userColor = settings.color === "white" ? WHITE : BLACK;
    var first = human ? "user" : settings.first;
    var board = new Array(64).fill(EMPTY);
    board[27] = WHITE; board[28] = BLACK; board[35] = BLACK; board[36] = WHITE;
    game = {
      board: board,
      mode: human ? "human" : "cpu",
      userColor: userColor,
      cpuColor: -userColor,
      first: first,
      level: settings.level,
      turn: first === "user" ? userColor : -userColor,
      history: [],
      snapshots: [],
      last: -1,
      lastFlips: [],
      over: false,
      busy: false
    };
    document.getElementById("result").classList.remove("show");
    render();
    maybeCpu();
  }

  function whoOf(color) { return color === game.userColor ? "user" : "cpu"; }
  function playerName(color) {
    if (game && game.mode === "human") return color === game.userColor ? "プレイヤー1" : "プレイヤー2";
    return color === game.userColor ? "ユーザー" : "CPU";
  }
  function historyName(color) {
    if (game && game.mode === "human") return color === game.userColor ? "先手" : "後手";
    return playerName(color);
  }

  function doMove(move, color) {
    game.snapshots.push({ board: game.board.slice(), turn: game.turn, last: game.last });
    game.board = applyMove(game.board, move, color);
    game.history.push({ idx: move.idx, color: color, who: whoOf(color) });
    game.last = move.idx;
    game.lastFlips = move.flips.slice();
    game.turn = -color;
    render();
    advance();
  }

  function advance() {
    var moves = legalMoves(game.board, game.turn);
    if (moves.length === 0) {
      if (legalMoves(game.board, -game.turn).length === 0) { endGame(); return; }
      toast(playerName(game.turn) + "は置ける場所がないのでパス");
      game.turn = -game.turn;
      game.busy = true;
      render();
      cpuTimer = setTimeout(function () {
        game.busy = false;
        render();
        maybeCpu();
      }, 1100);
      return;
    }
    maybeCpu();
  }

  function maybeCpu() {
    if (game.over || game.busy) return;
    if (game.mode === "human") return;
    if (whoOf(game.turn) !== "cpu") return;
    game.busy = true;
    render();
    var flipMs = 0;
    if (game.last >= 0 && game.lastFlips.length) {
      var lr = Math.floor(game.last / 8), lc = game.last % 8;
      for (var k = 0; k < game.lastFlips.length; k++) {
        var j = game.lastFlips[k];
        var d = Math.max(Math.abs(Math.floor(j / 8) - lr), Math.abs((j % 8) - lc));
        if (d * 70 + 420 > flipMs) flipMs = d * 70 + 420;
      }
    }
    var wait = flipMs + 380 + rand() * 260;
    if (wait < 650) wait = 650;
    cpuTimer = setTimeout(function () {
      var move = cpuChoose(game.board, game.turn, game.level);
      game.busy = false;
      if (move) doMove(move, game.turn);
    }, wait);
  }

  function onCell(idx) {
    if (!game || game.over || game.busy) return;
    if (game.mode !== "human" && whoOf(game.turn) !== "user") return;
    var flips = flipsFor(game.board, idx, game.turn);
    if (!flips) return;
    doMove({ idx: idx, flips: flips }, game.turn);
  }

  function endGame() {
    game.over = true;
    game.busy = false;
    render();
    var c = counts(game.board);
    var user = game.userColor === BLACK ? c.black : c.white;
    var cpu = game.cpuColor === BLACK ? c.black : c.white;
    var uName = playerName(game.userColor), cName = playerName(game.cpuColor);
    var title, sub;
    if (user > cpu) { title = uName + "の勝ち！"; }
    else if (cpu > user) { title = cName + "の勝ち"; }
    else { title = "引き分け"; }
    sub = uName + " " + user + " ー " + cpu + " " + cName + "（黒 " + c.black + " / 白 " + c.white + "）";
    document.getElementById("resultTitle").textContent = title;
    document.getElementById("resultSub").textContent = sub;
    document.getElementById("result").classList.add("show");
  }

  function undo() {
    if (!game || game.busy || game.history.length === 0) return;
    if (cpuTimer) { clearTimeout(cpuTimer); cpuTimer = null; }

    var steps = 0;
    do {
      var snap = game.snapshots.pop();
      if (!snap) break;
      game.board = snap.board;
      game.turn = snap.turn;
      game.last = snap.last;
      game.history.pop();
      steps++;
    } while (game.mode !== "human" && whoOf(game.turn) !== "user" && game.snapshots.length > 0);
    game.lastFlips = [];
    game.over = false;
    document.getElementById("result").classList.remove("show");
    render();
    if (game.mode !== "human" && whoOf(game.turn) === "cpu") maybeCpu();
  }

  function render() {
    var c = counts(game.board);
    var userCount = game.userColor === BLACK ? c.black : c.white;
    var cpuCount = game.cpuColor === BLACK ? c.black : c.white;
    document.getElementById("countUser").textContent = userCount;
    document.getElementById("countCpu").textContent = cpuCount;

    var dU = document.getElementById("discUser"), dC = document.getElementById("discCpu");
    dU.className = "disc-mini " + (game.userColor === BLACK ? "black" : "white");
    dC.className = "disc-mini " + (game.cpuColor === BLACK ? "black" : "white");
    document.getElementById("metaUser").textContent =
      colorName(game.userColor) + "・" + (game.first === "user" ? "先手" : "後手");
    document.getElementById("metaCpu").textContent =
      colorName(game.cpuColor) + "・" + (game.first === "cpu" ? "先手" : "後手");
    document.getElementById("nameUser").textContent = playerName(game.userColor);
    document.getElementById("nameCpu").textContent = playerName(game.cpuColor);

    var turnWho = whoOf(game.turn);
    var humanMode = game.mode === "human";
    var humanSelected = settings.mode === "human";
    document.getElementById("cardUser").classList.toggle("active", !game.over && turnWho === "user");
    document.getElementById("cardCpu").classList.toggle("active", !game.over && turnWho === "cpu");

    if (game.over) {
      statusEl.innerHTML = "対局終了";
    } else if (humanMode) {
      statusEl.innerHTML = '<span class="dot ' + (game.turn === BLACK ? "black" : "white") + '"></span>' +
        playerName(game.turn) + '（' + colorName(game.turn) + '）— 置く場所を選んでください';
    } else if (turnWho === "cpu") {
      statusEl.innerHTML = '<span class="dot ' + (game.turn === BLACK ? "black" : "white") + '"></span>' +
        'CPUの番（' + colorName(game.turn) + '）<span class="thinking"><i></i><i></i><i></i></span>';
    } else {
      statusEl.innerHTML = '<span class="dot ' + (game.turn === BLACK ? "black" : "white") + '"></span>' +
        'ユーザーの番（' + colorName(game.turn) + '）— 置く場所を選んでください';
    }

    var playable = {};
    var userTurn = !game.over && !game.busy && (humanMode || turnWho === "user");
    if (userTurn) {
      legalMoves(game.board, game.turn).forEach(function (m) { playable[m.idx] = true; });
    }
    var cpuPlayable = {};
    if (!humanMode && !humanSelected && showHints && !game.over && turnWho === "cpu" && opts.showCpuMoves) {
      legalMoves(game.board, game.turn).forEach(function (m) { cpuPlayable[m.idx] = true; });
    }
    var recommended = -1;
    if (!humanMode && !humanSelected && userTurn && opts.showRecommend) {
      var firstColor = game.first === "user" ? game.userColor : game.cpuColor;
      recommended = recommendMove(game.board, game.turn, game.turn === firstColor);
      // おすすめは手番のプレイヤーの空きマスだけ。CPUの番や石を置いたマスには残さない
      if (!playable[recommended] || game.board[recommended] !== EMPTY) recommended = -1;
    }

    for (var i = 0; i < 64; i++) {
      var cell = cells[i], v = game.board[i];
      cell.className = "cell" + (playable[i] ? " playable" : "") +
        (cpuPlayable[i] ? " cpu-playable" : "") +
        (i === recommended ? " recommended" : "") +
        (i === game.last ? " last" : "");
      var label = coord(i);
      if (v === BLACK) label += " 黒";
      else if (v === WHITE) label += " 白";
      else if (playable[i]) label += " 置けます";
      if (cpuPlayable[i]) label += " CPUも置けます";
      if (i === recommended) label += " おすすめ";
      cell.setAttribute("aria-label", label);
      cell.disabled = !playable[i];

      var html = "";
      if (v !== EMPTY) {
        var cls = "disc " + (v === BLACK ? "black" : "white");
        var style = "";
        if (i === game.last) cls += " placed";
        else if (game.lastFlips.indexOf(i) >= 0) {
          cls += " flipped";
          var dist = Math.max(Math.abs((i % 8) - (game.last % 8)), Math.abs(Math.floor(i / 8) - Math.floor(game.last / 8)));
          style = ' style="animation-delay:' + (dist * 70) + 'ms"';
        }
        html = '<span class="' + cls + '"' + style + '></span>';
      } else {
        if (playable[i]) {
          // ユーザー同士では手番の石の色（黒／白）のポツで置ける場所を示す
          var hintClass = humanMode ? "hint " + (game.turn === BLACK ? "black" : "white") : "hint";
          html += '<span class="ghost ' + (game.turn === BLACK ? "black" : "white") + '"></span>' +
            (showHints ? '<span class="' + hintClass + '"></span>' : '');
        }
        if (cpuPlayable[i]) html += '<span class="cpu-hint" aria-hidden="true">CPU</span>';
        if (i === recommended) html += '<span class="rec-glow"></span>';
      }
      if (cell.innerHTML !== html) cell.innerHTML = html;
    }

    var movesEl = document.getElementById("moves");
    if (!game.history.length) {
      movesEl.innerHTML = '<span class="empty">まだ手がありません</span>';
    } else {
      movesEl.innerHTML = game.history.map(function (h, n) {
        return "<span>" + (n + 1) + ". " + historyName(h.color) +
          " " + colorName(h.color) + coord(h.idx) + "</span>";
      }).join("");
      movesEl.scrollTop = movesEl.scrollHeight;
    }
    document.getElementById("undoBtn").disabled = game.history.length === 0 || game.busy;
    syncOptionAvailability();
  }

  var toastHide = null;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    if (toastHide) clearTimeout(toastHide);
    toastHide = setTimeout(function () { toastEl.classList.remove("show"); }, 1900);
  }

  function bindSeg(id, key) {
    var seg = document.getElementById(id);
    seg.addEventListener("click", function (e) {
      var btn = e.target.closest("button[data-value]");
      if (!btn || btn.disabled) return;
      settings[key] = btn.getAttribute("data-value");
      syncSeg(id, key);
      saveSettings();
      if (key === "mode") {
        syncModeFields();
        if (game) render();
      }
    });
  }
  function syncSeg(id, key) {
    var seg = document.getElementById(id);
    Array.prototype.forEach.call(seg.querySelectorAll("button"), function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-value") === settings[key] ? "true" : "false");
    });
  }
  function syncSegs() {
    syncSeg("segMode", "mode");
    syncSeg("segColor", "color");
    syncSeg("segFirst", "first");
    syncSeg("segLevel", "level");
  }
  function loadSettings() {
    // 対戦モードなどの設定を再読み込み後も保持する
    try {
      var raw = window.localStorage.getItem(SETTINGS_KEY);
      if (!raw) return;
      var s = JSON.parse(raw);
      if (!s || typeof s !== "object") return;
      if (s.mode === "cpu" || s.mode === "human") settings.mode = s.mode;
      if (s.color === "black" || s.color === "white") settings.color = s.color;
      if (s.first === "user" || s.first === "cpu") settings.first = s.first;
      if (s.level === "easy" || s.level === "normal" || s.level === "hard") settings.level = s.level;
    } catch (e) { /* 保存データが読めない場合は初期設定のまま */ }
  }
  function saveSettings() {
    try {
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch (e) { /* localStorageが使えない環境では保存しない */ }
  }
  function setSegDisabled(segId, disabled) {
    var seg = document.getElementById(segId);
    Array.prototype.forEach.call(seg.querySelectorAll("button"), function (b) { b.disabled = disabled; });
    var field = seg.closest ? seg.closest(".field") : null;
    if (field) field.classList.toggle("is-disabled", disabled);
  }
  function syncModeFields() {
    // ユーザー同士では「先手（ユーザー/CPU）」と「CPUの強さ」は使わない。
    // 色は「ユーザーの色」で先手の色（後手は逆の色）を選ぶ。
    var human = settings.mode === "human";
    setSegDisabled("segFirst", human);
    setSegDisabled("segLevel", human);
    var lbl = document.getElementById("lblColor");
    if (lbl) lbl.textContent = human ? "先手の色（後手は逆の色）" : "ユーザーの色";
  }
  bindSeg("segMode", "mode");
  bindSeg("segColor", "color");
  bindSeg("segFirst", "first");
  bindSeg("segLevel", "level");
  loadSettings();
  syncSegs();
  syncModeFields();

  document.getElementById("startBtn").addEventListener("click", function () {
    newGame();
    toast("新しい対局を開始しました");
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  document.getElementById("againBtn").addEventListener("click", function () {
    newGame();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  function loadOpts() {
    try {
      var raw = window.localStorage.getItem(OPTS_KEY);
      if (!raw) return;
      var saved = JSON.parse(raw);
      if (saved && typeof saved === "object") {
        opts.showCpuMoves = saved.showCpuMoves === true;
        opts.showRecommend = saved.showRecommend === true;
      }
    } catch (e) { /* 保存データが読めない場合は初期値OFFのまま */ }
  }
  function saveOpts() {
    try {
      window.localStorage.setItem(OPTS_KEY, JSON.stringify(opts));
    } catch (e) { /* localStorageが使えない環境では保存しない */ }
  }
  function syncOptionBtn(id, key, forceOff) {
    var btn = document.getElementById(id);
    var on = !forceOff && opts[key];
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.querySelector(".opt-state").textContent = on ? "ON" : "OFF";
  }
  function bindOption(id, key) {
    var btn = document.getElementById(id);
    btn.addEventListener("click", function () {
      if (btn.disabled) return;
      opts[key] = !opts[key];
      syncOptionBtn(id, key);
      saveOpts();
      if (game) render();
    });
  }
  function syncOptionAvailability() {
    // CPUが置ける場所：置ける場所：表示がONかつCPU対戦のときだけ有効
    // おすすめの場所：CPU対戦のときだけ有効（ユーザー同士ではOFF表示・押せない。保存値は残す）
    // 判定は選択中の対戦モードに従うので、モードを戻すと保存しておいたON/OFFがすぐ復活する
    var human = settings.mode === "human";
    var cpuBtn = document.getElementById("optCpuBtn");
    cpuBtn.disabled = !showHints || human;
    document.getElementById("optRecBtn").disabled = human;
    syncOptionBtn("optCpuBtn", "showCpuMoves", human);
    syncOptionBtn("optRecBtn", "showRecommend", human);
  }
  loadOpts();
  bindOption("optCpuBtn", "showCpuMoves");
  bindOption("optRecBtn", "showRecommend");
  syncOptionBtn("optCpuBtn", "showCpuMoves");
  syncOptionBtn("optRecBtn", "showRecommend");
  syncOptionAvailability();

  document.getElementById("undoBtn").addEventListener("click", undo);
  document.getElementById("hintBtn").addEventListener("click", function () {
    showHints = !showHints;
    this.textContent = "置ける場所：" + (showHints ? "表示" : "非表示");
    this.setAttribute("aria-pressed", showHints ? "true" : "false");
    syncOptionAvailability();
    render();
  });

  function renderFooter() {
    // 配信ホストごとにフッターのリンク先を切り替える
    var footerEl = document.getElementById("footer-copy");
    if (!footerEl) return;
    var baseYear = 2026;
    var currentYear = new Date().getFullYear();
    var yearDisplay = currentYear > baseYear ? baseYear + "~" + currentYear : String(baseYear);
    var hostname = window.location.hostname.toLowerCase();
    function isDomain(domain) {
      return hostname === domain || hostname.slice(-(domain.length + 1)) === "." + domain;
    }
    var linkUrl = "";
    var linkLabel = "";
    if (hostname === "hamuzon.github.io") {
      linkUrl = "https://hamuzon.github.io";
      linkLabel = "@hamuzon";
    } else if (isDomain("hamusata.f5.si")) {
      linkUrl = "https://hamusata.f5.si";
      linkLabel = "@hamusata";
    } else if (isDomain("hamuzon-jp.f5.si")) {
      linkUrl = "https://hamuzon-jp.f5.si";
      linkLabel = "@hamuzon";
    }
    var content = "&copy; " + yearDisplay;
    if (linkUrl) {
      content += ' <a href="' + linkUrl + '" target="_blank" rel="noopener noreferrer">' + linkLabel + "</a>";
    }
    content += " Othello";
    footerEl.innerHTML = content;
  }
  renderFooter();

  newGame();
})();
