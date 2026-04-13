
/* -------------------------------------------------
   Flappy Bird Clone – Plain JavaScript (ES Modules)
   ------------------------------------------------- */

/* ------------------- Definitions ------------------- */
const CANVAS_WIDTH = 400;
const CANVAS_HEIGHT = 600;

const GRAVITY = 0.5; // px per ms² (scaled by delta)
const FLAP_STRENGTH = -8; // initial velocity when flapping

const PIPE_WIDTH = 60;
const PIPE_GAP = 150; // vertical gap between top & bottom pipe
const PIPE_SPEED = 2; // px per frame
const PIPE_SPAWN_INTERVAL = 1500; // ms

/** Game states */
const GameState = {
  IDLE: "idle",
  RUNNING: "running",
  OVER: "over",
};

/* -------------------- Utils -------------------- */
function randomBetween(min, max) {
  return Math.random() * (max - min) + min;
}

/* ------------------- Persistence ------------------- */
const persistence = {
  async setItem(key, value) {
    return window.persistentStorage.setItem(key, value);
  },
  async getItem(key) {
    return window.persistentStorage.getItem(key);
  },
  async removeItem(key) {
    return window.persistentStorage.removeItem(key);
  },
  async clear() {
    return window.persistentStorage.clear();
  },
};

/* ------------------- Entities ------------------- */
class Bird {
  constructor() {
    this.x = CANVAS_WIDTH * 0.2;
    this.y = CANVAS_HEIGHT / 2;
    this.radius = 12;
    this.velocityY = 0;
  }

  /** Update bird physics */
  update(delta) {
    this.velocityY += GRAVITY * (delta / 16); // normalize to ~60fps
    this.y += this.velocityY;
  }

  /** Make the bird flap */
  flap() {
    this.velocityY = FLAP_STRENGTH;
  }

  /** Render the bird */
  draw(ctx) {
    ctx.fillStyle = "#FFC600"; // bright bird colour
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fill();

    // simple eye
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.arc(this.x + this.radius / 3, this.y - this.radius / 3, this.radius / 5, 0, Math.PI * 2);
    ctx.fill();
  }

  /** Simple AABB check for ground / ceiling */
  hitsBounds() {
    return this.y - this.radius <= 0 || this.y + this.radius >= CANVAS_HEIGHT;
  }
}

/** Pipe pair (top + bottom) */
class Pipe {
  constructor() {
    this.x = CANVAS_WIDTH;
    const gapY = randomBetween(80, CANVAS_HEIGHT - 80 - PIPE_GAP);
    this.topHeight = gapY;
    this.bottomY = gapY + PIPE_GAP;
    this.width = PIPE_WIDTH;
    this.passed = false; // for scoring
  }

  /** Move pipe leftwards */
  update(delta) {
    this.x -= PIPE_SPEED * (delta / 16);
  }

  /** Render pipe */
  draw(ctx) {
    ctx.fillStyle = "#00C851"; // pipe colour
    // top pipe
    ctx.fillRect(this.x, 0, this.width, this.topHeight);
    // bottom pipe
    ctx.fillRect(this.x, this.bottomY, this.width, CANVAS_HEIGHT - this.bottomY);
  }

  /** Off-screen check */
  isOffScreen() {
    return this.x + this.width < 0;
  }

  /** Collision with bird (circle-rectangle) */
  collidesWith(bird) {
    // Top pipe rectangle
    if (circleRectCollision(bird, this.x, 0, this.width, this.topHeight)) return true;
    // Bottom pipe rectangle
    if (
      circleRectCollision(
        bird,
        this.x,
        this.bottomY,
        this.width,
        CANVAS_HEIGHT - this.bottomY
      )
    )
      return true;
    return false;
  }
}

/** Helper: circle‑rectangle collision detection */
function circleRectCollision(bird, rectX, rectY, rectW, rectH) {
  const distX = Math.abs(bird.x - rectX - rectW / 2);
  const distY = Math.abs(bird.y - rectY - rectH / 2);

  if (distX > rectW / 2 + bird.radius) return false;
  if (distY > rectH / 2 + bird.radius) return false;

  if (distX <= rectW / 2) return true;
  if (distY <= rectH / 2) return true;

  const dx = distX - rectW / 2;
  const dy = distY - rectH / 2;
  return dx * dx + dy * dy <= bird.radius * bird.radius;
}

/* ------------------- UI ------------------- */
function drawScore(ctx, current, high) {
  ctx.fillStyle = "#fff";
  ctx.font = "24px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`Score: ${current}`, 10, 30);

  ctx.textAlign = "right";
  ctx.fillText(`Best: ${high}`, ctx.canvas.width - 10, 30);
}

function drawMessage(ctx, message, subMessage) {
  ctx.fillStyle = "#fff";
  ctx.font = "36px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(message, ctx.canvas.width / 2, ctx.canvas.height / 2);

  if (subMessage) {
    ctx.font = "20px sans-serif";
    ctx.fillText(subMessage, ctx.canvas.width / 2, ctx.canvas.height / 2 + 40);
  }
}

/** Render UI based on game state */
function renderUI(ctx, state, score, highScore) {
  drawScore(ctx, score, highScore);

  if (state === GameState.IDLE) {
    drawMessage(ctx, "Flappy Bird", "Press Space or Click to Start");
  } else if (state === GameState.OVER) {
    drawMessage(ctx, "Game Over", "Press Space or Click to Retry");
  }
}

/* ------------------- Core Game Engine ------------------- */
class Game {
  constructor() {
    this.state = GameState.IDLE;
    this.bird = new Bird();
    this.pipes = [];
    this.score = 0;
    this.highScore = 0;
    this.lastPipeTimestamp = 0;
    this.lastUpdateTime = 0;
  }

  /** Initialise persistent data (high score) */
  async init() {
    const stored = await persistence.getItem("flappy-highscore");
    this.highScore = stored ? parseInt(stored, 10) : 0;
  }

  /** Start a new round */
  start() {
    this.state = GameState.RUNNING;
    this.score = 0;
    this.bird = new Bird();
    this.pipes = [];
    this.lastPipeTimestamp = performance.now();
    this.lastUpdateTime = performance.now();
  }

  /** Main update loop – called from requestAnimationFrame */
  update(now) {
    const delta = now - this.lastUpdateTime;
    this.lastUpdateTime = now;

    if (this.state !== GameState.RUNNING) return;

    // Bird physics
    this.bird.update(delta);

    // Pipe handling
    if (now - this.lastPipeTimestamp > PIPE_SPAWN_INTERVAL) {
      this.pipes.push(new Pipe());
      this.lastPipeTimestamp = now;
    }

    // Move pipes
    for (const pipe of this.pipes) {
      pipe.update(delta);
    }

    // Remove off‑screen pipes
    this.pipes = this.pipes.filter((p) => !p.isOffScreen());

    // Scoring – count pipes passed
    for (const pipe of this.pipes) {
      if (!pipe.passed && pipe.x + pipe.width < this.bird.x) {
        pipe.passed = true;
        this.score += 1;
        if (this.score > this.highScore) {
          this.highScore = this.score;
          persistence.setItem("flappy-highscore", String(this.highScore));
        }
      }
    }

    // Collision detection
    if (this.bird.hitsBounds() || this.pipes.some((p) => p.collidesWith(this.bird))) {
      this.state = GameState.OVER;
    }
  }

  /** Render everything */
  render(ctx) {
    // Clear frame – sky colour
    ctx.fillStyle = "#70c5ce";
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);

    // Draw pipes
    for (const pipe of this.pipes) {
      pipe.draw(ctx);
    }

    // Draw bird
    this.bird.draw(ctx);

    // UI overlay
    renderUI(ctx, this.state, this.score, this.highScore);
  }

  /** Handle user input – space or click */
  handleInput() {
    if (this.state === GameState.IDLE) {
      this.start();
    } else if (this.state === GameState.RUNNING) {
      this.bird.flap();
    } else if (this.state === GameState.OVER) {
      this.start();
    }
  }
}

/* ------------------- Bootstrap ------------------- */
async function bootstrap() {
  const canvas = document.getElementById("gameCanvas");
  if (!canvas) throw new Error("Canvas element not found");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Unable to get 2D context");

  const game = new Game();
  await game.init();

  // Input – space bar, mouse click, or touch
  function onInput() {
    game.handleInput();
  }

  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") {
      e.preventDefault();
      onInput();
    }
  });
  window.addEventListener("mousedown", onInput);
  window.addEventListener("touchstart", onInput);

  // Game loop
  function loop(timestamp) {
    game.update(timestamp);
    game.render(ctx);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}

// Kick‑off
bootstrap().catch((err) => console.error(err));
