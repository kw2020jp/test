// ============================================================
//  Tetris – 7-bag randomizer + Super Rotation System (SRS)
// ============================================================

const COLS = 10;
const ROWS = 20;
const BLOCK = 30; // px per cell

// ---- Piece definitions (offsets from pivot, rotation states 0-3) ----
// Using SRS spawn positions (row 0-1 visible area = rows 19-20 of 20-row board)
const PIECES = {
  I: {
    color: '#00f0f0',
    states: [
      [[0,1],[1,1],[2,1],[3,1]],
      [[2,0],[2,1],[2,2],[2,3]],
      [[0,2],[1,2],[2,2],[3,2]],
      [[1,0],[1,1],[1,2],[1,3]],
    ],
  },
  O: {
    color: '#f0f000',
    states: [
      [[1,0],[2,0],[1,1],[2,1]],
      [[1,0],[2,0],[1,1],[2,1]],
      [[1,0],[2,0],[1,1],[2,1]],
      [[1,0],[2,0],[1,1],[2,1]],
    ],
  },
  T: {
    color: '#a000f0',
    states: [
      [[1,0],[0,1],[1,1],[2,1]],
      [[1,0],[1,1],[2,1],[1,2]],
      [[0,1],[1,1],[2,1],[1,2]],
      [[1,0],[0,1],[1,1],[1,2]],
    ],
  },
  S: {
    color: '#00f000',
    states: [
      [[1,0],[2,0],[0,1],[1,1]],
      [[1,0],[1,1],[2,1],[2,2]],
      [[1,1],[2,1],[0,2],[1,2]],
      [[0,0],[0,1],[1,1],[1,2]],
    ],
  },
  Z: {
    color: '#f00000',
    states: [
      [[0,0],[1,0],[1,1],[2,1]],
      [[2,0],[1,1],[2,1],[1,2]],
      [[0,1],[1,1],[1,2],[2,2]],
      [[1,0],[0,1],[1,1],[0,2]],
    ],
  },
  J: {
    color: '#0000f0',
    states: [
      [[0,0],[0,1],[1,1],[2,1]],
      [[1,0],[2,0],[1,1],[1,2]],
      [[0,1],[1,1],[2,1],[2,2]],
      [[1,0],[1,1],[0,2],[1,2]],
    ],
  },
  L: {
    color: '#f0a000',
    states: [
      [[2,0],[0,1],[1,1],[2,1]],
      [[1,0],[1,1],[1,2],[2,2]],
      [[0,1],[1,1],[2,1],[0,2]],
      [[0,0],[1,0],[1,1],[1,2]],
    ],
  },
};

const PIECE_KEYS = Object.keys(PIECES);

// ---- SRS wall-kick data ----
// For J, L, S, T, Z pieces
const KICKS_JLSTZ = [
  // 0->1
  [[0,0],[-1,0],[-1,1],[0,-2],[-1,-2]],
  // 1->2
  [[0,0],[1,0],[1,-1],[0,2],[1,2]],
  // 2->3
  [[0,0],[1,0],[1,1],[0,-2],[1,-2]],
  // 3->0
  [[0,0],[-1,0],[-1,-1],[0,2],[-1,2]],
];

// For I piece
const KICKS_I = [
  // 0->1
  [[0,0],[-2,0],[1,0],[-2,-1],[1,2]],
  // 1->2
  [[0,0],[-1,0],[2,0],[-1,2],[2,-1]],
  // 2->3
  [[0,0],[2,0],[-1,0],[2,1],[-1,-2]],
  // 3->0
  [[0,0],[1,0],[-2,0],[1,-2],[-2,1]],
];

// Scoring table (Guideline)
const LINE_SCORES = [0, 100, 300, 500, 800];

// ============================================================
//  7-bag randomizer
// ============================================================
class BagRandomizer {
  constructor() {
    this.bag = [];
  }
  next() {
    if (this.bag.length === 0) {
      this.bag = [...PIECE_KEYS];
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
    }
    return this.bag.pop();
  }
}

// ============================================================
//  Game state
// ============================================================
class Tetris {
  constructor() {
    this.gameCanvas = document.getElementById('game-canvas');
    this.ctx = this.gameCanvas.getContext('2d');
    this.holdCanvas = document.getElementById('hold-canvas');
    this.holdCtx = this.holdCanvas.getContext('2d');
    this.nextCanvas = document.getElementById('next-canvas');
    this.nextCtx = this.nextCanvas.getContext('2d');

    this.scoreEl = document.getElementById('score');
    this.levelEl = document.getElementById('level');
    this.linesEl = document.getElementById('lines');

    this.overlay = document.getElementById('overlay');
    this.overlayTitle = document.getElementById('overlay-title');
    this.overlayMessage = document.getElementById('overlay-message');
    this.overlayBtn = document.getElementById('overlay-btn');

    this.overlayBtn.addEventListener('click', () => this.startGame());
    document.addEventListener('keydown', (e) => this.handleKey(e));

    this.showOverlay('TETRIS', '', 'スタート');
  }

  showOverlay(title, message, btnText) {
    this.overlayTitle.textContent = title;
    this.overlayMessage.textContent = message;
    this.overlayBtn.textContent = btnText;
    this.overlay.classList.remove('hidden');
  }

  hideOverlay() {
    this.overlay.classList.add('hidden');
  }

  startGame() {
    this.board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    this.bag = new BagRandomizer();
    this.score = 0;
    this.level = 1;
    this.lines = 0;
    this.holdPiece = null;
    this.holdUsed = false;
    this.gameOver = false;
    this.paused = false;

    // Pre-fill next queue (5 pieces)
    this.nextQueue = [];
    for (let i = 0; i < 5; i++) this.nextQueue.push(this.bag.next());

    this.spawnPiece();
    this.hideOverlay();
    this.updateUI();

    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.lastTime = null;
    this.dropAccum = 0;
    this.rafId = requestAnimationFrame((t) => this.loop(t));
  }

  spawnPiece() {
    const key = this.nextQueue.shift();
    this.nextQueue.push(this.bag.next());

    this.current = {
      key,
      rotation: 0,
      x: 3, // spawn column offset
      y: -1, // spawn row offset (above visible area)
    };

    // If spawned position is already blocked → game over
    if (!this.isValid(this.current)) {
      this.endGame();
    }
    this.lockDelay = 0;
    this.lockMoves = 0;
  }

  // Get absolute cell positions of current piece
  getCells(piece) {
    const def = PIECES[piece.key];
    return def.states[piece.rotation].map(([dx, dy]) => [
      piece.x + dx,
      piece.y + dy,
    ]);
  }

  isValid(piece) {
    for (const [cx, cy] of this.getCells(piece)) {
      if (cx < 0 || cx >= COLS || cy >= ROWS) return false;
      if (cy >= 0 && this.board[cy][cx]) return false;
    }
    return true;
  }

  tryRotate(dir) {
    const next = {
      ...this.current,
      rotation: (this.current.rotation + (dir === 1 ? 1 : 3)) % 4,
    };
    const fromRot = this.current.rotation;
    const toRot = next.rotation;

    // Determine kick table index (0-3 for clockwise transitions)
    const kickIdx = dir === 1 ? fromRot : toRot;
    const kicks = this.current.key === 'I' ? KICKS_I : KICKS_JLSTZ;
    const tests = dir === 1 ? kicks[kickIdx] : kicks[kickIdx].map(([kx, ky]) => [-kx, -ky]);

    for (const [kx, ky] of tests) {
      const candidate = { ...next, x: next.x + kx, y: next.y + ky };
      if (this.isValid(candidate)) {
        this.current = candidate;
        this.resetLockDelay();
        return;
      }
    }
  }

  resetLockDelay() {
    this.lockDelay = 0;
    this.lockMoves = Math.min(this.lockMoves + 1, 15);
  }

  moveLeft() {
    const next = { ...this.current, x: this.current.x - 1 };
    if (this.isValid(next)) { this.current = next; this.resetLockDelay(); }
  }

  moveRight() {
    const next = { ...this.current, x: this.current.x + 1 };
    if (this.isValid(next)) { this.current = next; this.resetLockDelay(); }
  }

  softDrop() {
    const next = { ...this.current, y: this.current.y + 1 };
    if (this.isValid(next)) {
      this.current = next;
      this.score += 1;
      this.dropAccum = 0;
    } else {
      this.lockPiece();
    }
  }

  hardDrop() {
    let dropped = 0;
    while (true) {
      const next = { ...this.current, y: this.current.y + 1 };
      if (this.isValid(next)) { this.current = next; dropped++; }
      else break;
    }
    this.score += dropped * 2;
    this.lockPiece();
  }

  holdAction() {
    if (this.holdUsed) return;
    this.holdUsed = true;
    if (this.holdPiece === null) {
      this.holdPiece = this.current.key;
      this.spawnPiece();
    } else {
      const prev = this.holdPiece;
      this.holdPiece = this.current.key;
      this.current = { key: prev, rotation: 0, x: 3, y: -1 };
      if (!this.isValid(this.current)) this.endGame();
      this.lockDelay = 0;
      this.lockMoves = 0;
    }
  }

  lockPiece() {
    if (this.gameOver) return;
    for (const [cx, cy] of this.getCells(this.current)) {
      if (cy < 0) { this.endGame(); return; }
      this.board[cy][cx] = PIECES[this.current.key].color;
    }
    this.clearLines();
    this.holdUsed = false;
    this.spawnPiece();
  }

  clearLines() {
    let cleared = 0;
    for (let r = ROWS - 1; r >= 0; r--) {
      if (this.board[r].every((c) => c !== null)) {
        this.board.splice(r, 1);
        this.board.unshift(Array(COLS).fill(null));
        cleared++;
        r++; // re-check same row index
      }
    }
    if (cleared > 0) {
      this.score += LINE_SCORES[cleared] * this.level;
      this.lines += cleared;
      const newLevel = Math.floor(this.lines / 10) + 1;
      if (newLevel > this.level) this.level = newLevel;
      this.updateUI();
    }
  }

  endGame() {
    this.gameOver = true;
    cancelAnimationFrame(this.rafId);
    this.render();
    this.showOverlay('GAME OVER', `スコア: ${this.score}`, 'もう一度');
  }

  getDropInterval() {
    // Level-based gravity (ms per row), loosely following Guideline
    const intervals = [800, 717, 633, 550, 467, 383, 300, 217, 133, 100, 83, 83, 83, 67, 67, 67, 50, 50, 50, 33];
    const idx = Math.min(this.level - 1, intervals.length - 1);
    return intervals[idx];
  }

  // ---- Ghost piece ----
  getGhost() {
    let ghost = { ...this.current };
    while (true) {
      const next = { ...ghost, y: ghost.y + 1 };
      if (this.isValid(next)) ghost = next;
      else break;
    }
    return ghost;
  }

  // ---- Main loop ----
  loop(timestamp) {
    if (this.gameOver) return;
    if (this.paused) {
      this.rafId = requestAnimationFrame((t) => this.loop(t));
      return;
    }

    const dt = this.lastTime === null ? 0 : timestamp - this.lastTime;
    this.lastTime = timestamp;

    this.dropAccum += dt;
    const interval = this.getDropInterval();

    // Auto gravity
    if (this.dropAccum >= interval) {
      this.dropAccum -= interval;
      const next = { ...this.current, y: this.current.y + 1 };
      if (this.isValid(next)) {
        this.current = next;
        this.lockDelay = 0;
      } else {
        // Piece is on ground — count lock delay
        this.lockDelay += dt;
        if (this.lockDelay >= 500 || this.lockMoves >= 15) {
          this.lockPiece();
        }
      }
    } else {
      // If resting but gravity hasn't triggered, still count lock delay
      const next = { ...this.current, y: this.current.y + 1 };
      if (!this.isValid(next)) {
        this.lockDelay += dt;
        if (this.lockDelay >= 500 || this.lockMoves >= 15) {
          this.lockPiece();
        }
      }
    }

    this.render();
    this.rafId = requestAnimationFrame((t) => this.loop(t));
  }

  // ---- Keyboard handling ----
  handleKey(e) {
    if (this.gameOver) return;

    // Allow pause toggle even during pause
    if (e.code === 'KeyP') {
      this.paused = !this.paused;
      if (this.paused) {
        this.showOverlay('PAUSE', '', '再開');
        this.overlayBtn.onclick = () => {
          this.paused = false;
          this.hideOverlay();
          this.lastTime = null;
          this.overlayBtn.onclick = () => this.startGame();
        };
      }
      return;
    }

    if (this.paused) return;

    switch (e.code) {
      case 'ArrowLeft':  e.preventDefault(); this.moveLeft(); break;
      case 'ArrowRight': e.preventDefault(); this.moveRight(); break;
      case 'ArrowDown':  e.preventDefault(); this.softDrop(); break;
      case 'ArrowUp':    e.preventDefault(); this.tryRotate(1); break;
      case 'KeyZ':       this.tryRotate(-1); break;
      case 'Space':      e.preventDefault(); this.hardDrop(); break;
      case 'KeyC':
      case 'ShiftLeft':
      case 'ShiftRight': this.holdAction(); break;
    }
    this.render();
  }

  // ---- Rendering ----
  drawBlock(ctx, x, y, color, alpha = 1) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fillRect(x * BLOCK + 1, y * BLOCK + 1, BLOCK - 2, BLOCK - 2);

    // Highlight (top-left)
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fillRect(x * BLOCK + 1, y * BLOCK + 1, BLOCK - 2, 4);
    ctx.fillRect(x * BLOCK + 1, y * BLOCK + 1, 4, BLOCK - 2);

    // Shadow (bottom-right)
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(x * BLOCK + 1, y * BLOCK + BLOCK - 5, BLOCK - 2, 4);
    ctx.fillRect(x * BLOCK + BLOCK - 5, y * BLOCK + 1, 4, BLOCK - 2);

    ctx.globalAlpha = 1;
  }

  drawGrid() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.gameCanvas.width, this.gameCanvas.height);

    // Grid lines
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        ctx.strokeRect(c * BLOCK, r * BLOCK, BLOCK, BLOCK);
      }
    }

    // Placed blocks
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (this.board[r][c]) this.drawBlock(ctx, c, r, this.board[r][c]);
      }
    }
  }

  render() {
    // Main board
    this.drawGrid();
    const ctx = this.ctx;

    // Ghost
    if (!this.gameOver) {
      const ghost = this.getGhost();
      for (const [cx, cy] of this.getCells(ghost)) {
        if (cy >= 0) {
          ctx.globalAlpha = 0.2;
          ctx.fillStyle = PIECES[this.current.key].color;
          ctx.fillRect(cx * BLOCK + 1, cy * BLOCK + 1, BLOCK - 2, BLOCK - 2);
          ctx.globalAlpha = 1;
          ctx.strokeStyle = PIECES[this.current.key].color;
          ctx.lineWidth = 1;
          ctx.strokeRect(cx * BLOCK + 1, cy * BLOCK + 1, BLOCK - 2, BLOCK - 2);
        }
      }
    }

    // Current piece
    if (!this.gameOver && this.current) {
      for (const [cx, cy] of this.getCells(this.current)) {
        if (cy >= 0) this.drawBlock(ctx, cx, cy, PIECES[this.current.key].color);
      }
    }

    // Hold canvas
    this.holdCtx.clearRect(0, 0, 120, 120);
    if (this.holdPiece) this.drawMiniPiece(this.holdCtx, this.holdPiece, 120, 120, this.holdUsed ? 0.4 : 1);

    // Next canvas
    this.nextCtx.clearRect(0, 0, 120, 480);
    for (let i = 0; i < this.nextQueue.length; i++) {
      this.drawMiniPiece(this.nextCtx, this.nextQueue[i], 120, 96, 1, i * 96);
    }
  }

  drawMiniPiece(ctx, key, canvasW, canvasH, alpha = 1, offsetY = 0) {
    const def = PIECES[key];
    const cells = def.states[0];
    const size = 22;

    // bounding box
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [dx, dy] of cells) {
      minX = Math.min(minX, dx); maxX = Math.max(maxX, dx);
      minY = Math.min(minY, dy); maxY = Math.max(maxY, dy);
    }
    const w = (maxX - minX + 1) * size;
    const h = (maxY - minY + 1) * size;
    const startX = Math.floor((canvasW - w) / 2);
    const startY = Math.floor((canvasH - h) / 2) + offsetY;

    ctx.globalAlpha = alpha;
    for (const [dx, dy] of cells) {
      const px = startX + (dx - minX) * size;
      const py = startY + (dy - minY) * size;
      ctx.fillStyle = def.color;
      ctx.fillRect(px + 1, py + 1, size - 2, size - 2);
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.fillRect(px + 1, py + 1, size - 2, 3);
      ctx.fillRect(px + 1, py + 1, 3, size - 2);
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(px + 1, py + size - 4, size - 2, 3);
      ctx.fillRect(px + size - 4, py + 1, 3, size - 2);
    }
    ctx.globalAlpha = 1;
  }

  updateUI() {
    this.scoreEl.textContent = this.score.toLocaleString();
    this.levelEl.textContent = this.level;
    this.linesEl.textContent = this.lines;
  }
}

// ---- Boot ----
const game = new Tetris();
