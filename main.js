const { Engine, World, Bodies, Events, Composite } = Matter;

const GAME_STATE = {
  PLAYING: "playing",
  PAUSED: "paused",
  GAMEOVER: "gameover",
};

const GAME_CONFIG = {
  BOARD: {
    WIDTH: 420,
    HEIGHT: 680,
    WALL_THICKNESS: 30,
    WALL_INSET: 12,
    RED_LINE_OFFSET: 136,
  },
  PHYSICS: {
    GRAVITY_Y: 1.07,
    FRUIT_RADIUS_SCALE: 1.06,
    RESTITUTION: 0.14,
    FRICTION: 0.03,
    FRICTION_AIR: 0.013,
    DENSITY: 0.002,
  },
  DROP: {
    SPAWN_Y: 72,
    DROP_INTERVAL: 260,
    MAX_SPAWN_X_PADDING: 24,
  },
  GAME_OVER: {
    GAME_OVER_GRACE_MS: 1600,
  },
  RENDER: {
    USE_HIGH_DPI: true,
    MAX_DPR: 2,
    MAX_TEXTURE_SCALE: 1.22,
    SPRITE_PADDING: 0.16,
    SPRITE_SHADOW: 0.2,
    SPRITE_OUTLINE_WIDTH: 1.4,
  },
};

// 这里按 image 文件夹中的真实文件名填写；顺序即 FRUIT_ORDER 合成顺序（小到大）
const FRUIT_ORDER = [
  { file: "小年年", radius: 20, score: 8 },
  { file: "调皮年", radius: 24, score: 16 },
  { file: "夕夕吓", radius: 28, score: 28 },
  { file: "三军听令", radius: 31, score: 44 },
  { file: "来晨练", radius: 36, score: 64 },
  { file: "来吃饭", radius: 40, score: 92 },
  { file: "大哥泡", radius: 44, score: 128 },
  { file: "黍黍", radius: 50, score: 176 },
  { file: "微笑黍", radius: 56, score: 240 },
  { file: "不夕夕", radius: 64, score: 320 },
  { file: "大夕瓜", radius: 74, score: 440 },
];

const SPAWN_POOL_LEVEL = 5;
const STORAGE_KEY = "xigua_best_score";

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const scoreEl = document.getElementById("score");
const bestEl = document.getElementById("best");
const nextPreviewEl = document.getElementById("nextPreview");
const nextNameEl = document.getElementById("nextName");
const restartBtn = document.getElementById("restartBtn");
const overlayEl = document.getElementById("gameOverOverlay");
const finalScoreEl = document.getElementById("finalScore");
const finalBestEl = document.getElementById("finalBest");
const playAgainBtn = document.getElementById("playAgainBtn");
const mergeOrderEl = document.getElementById("mergeOrder");
const pauseBtn = document.getElementById("pauseBtn");
const pauseOverlayEl = document.getElementById("pauseOverlay");

let engine;
let score = 0;
let bestScore = Number(localStorage.getItem(STORAGE_KEY) || 0);
let pointerX = GAME_CONFIG.BOARD.WIDTH / 2;
let currentLevel = null;
let nextLevel = null;
let gameState = GAME_STATE.PLAYING;
let dangerStartAt = null;
let nextDropAllowedAt = 0;
let animationFrameId = 0;
let gameClockMs = 0;
let lastFrameNow = 0;

const fruitByLevel = FRUIT_ORDER.map((item, level) => {
  const radius = Math.round(item.radius * GAME_CONFIG.PHYSICS.FRUIT_RADIUS_SCALE);
  return {
    ...item,
    radius,
    level,
    name: item.file,
    src: `./image/${item.file}.png`,
  };
});

const loadedImages = new Map();
const effects = [];

function getNow() {
  return gameClockMs;
}

function canDropFruit() {
  return gameState === GAME_STATE.PLAYING && getNow() >= nextDropAllowedAt;
}

function setupCanvasResolution() {
  const useDpr = GAME_CONFIG.RENDER.USE_HIGH_DPI;
  const rawDpr = window.devicePixelRatio || 1;
  const dpr = useDpr ? Math.min(rawDpr, GAME_CONFIG.RENDER.MAX_DPR) : 1;

  canvas.width = Math.round(GAME_CONFIG.BOARD.WIDTH * dpr);
  canvas.height = Math.round(GAME_CONFIG.BOARD.HEIGHT * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
}

function randomLevel() {
  return Math.floor(Math.random() * SPAWN_POOL_LEVEL);
}

function updateBest(scoreValue) {
  if (scoreValue <= bestScore) {
    return;
  }
  bestScore = scoreValue;
  localStorage.setItem(STORAGE_KEY, String(bestScore));
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function screenToCanvasX(clientX) {
  const rect = canvas.getBoundingClientRect();
  return ((clientX - rect.left) / rect.width) * GAME_CONFIG.BOARD.WIDTH;
}

function getFruitMeta(level) {
  return fruitByLevel[level];
}

function createFruitBody(level, x, y) {
  const fruit = getFruitMeta(level);
  const body = Bodies.circle(x, y, fruit.radius, {
    restitution: GAME_CONFIG.PHYSICS.RESTITUTION,
    friction: GAME_CONFIG.PHYSICS.FRICTION,
    frictionAir: GAME_CONFIG.PHYSICS.FRICTION_AIR,
    density: GAME_CONFIG.PHYSICS.DENSITY,
    slop: 0.02,
    label: "fruit",
  });
  body.plugin.fruitLevel = level;
  body.plugin.radius = fruit.radius;
  return body;
}

function createBoundaries() {
  const t = GAME_CONFIG.BOARD.WALL_THICKNESS;
  const inset = GAME_CONFIG.BOARD.WALL_INSET;
  const w = GAME_CONFIG.BOARD.WIDTH;
  const h = GAME_CONFIG.BOARD.HEIGHT;
  return [
    Bodies.rectangle(inset - t / 2, h / 2, t, h, { isStatic: true, label: "wall" }),
    Bodies.rectangle(w - inset + t / 2, h / 2, t, h, { isStatic: true, label: "wall" }),
    Bodies.rectangle(w / 2, h + t / 2, w + t * 2, t, { isStatic: true, label: "floor" }),
  ];
}

function updateMergeOrderUI() {
  mergeOrderEl.innerHTML = "";
  for (let i = 0; i < fruitByLevel.length; i += 1) {
    const fruit = fruitByLevel[i];
    const item = document.createElement("div");
    item.className = "order-item";
    if (i === currentLevel) {
      item.classList.add("current");
    }
    if (i === fruitByLevel.length - 1) {
      item.classList.add("target");
    }

    const img = document.createElement("img");
    img.src = fruit.src;
    img.alt = fruit.name;
    img.title = fruit.name;
    item.appendChild(img);
    mergeOrderEl.appendChild(item);

    if (i < fruitByLevel.length - 1) {
      const arrow = document.createElement("span");
      arrow.className = "order-arrow";
      arrow.textContent = "->";
      mergeOrderEl.appendChild(arrow);
    }
  }
}

function setNextPreview(level) {
  const fruit = getFruitMeta(level);
  nextPreviewEl.innerHTML = "";
  const img = document.createElement("img");
  img.src = fruit.src;
  img.alt = fruit.name;
  nextPreviewEl.appendChild(img);
  nextNameEl.textContent = fruit.name;
}

function updateScoreUI() {
  scoreEl.textContent = String(score);
  bestEl.textContent = String(bestScore);
}

function allocateSpawnLevels() {
  if (currentLevel == null) {
    currentLevel = randomLevel();
  }
  if (nextLevel == null) {
    nextLevel = randomLevel();
  }
  setNextPreview(nextLevel);
  updateMergeOrderUI();
}

function rotateSpawnLevels() {
  currentLevel = nextLevel;
  nextLevel = randomLevel();
  setNextPreview(nextLevel);
  updateMergeOrderUI();
}

function addMergeEffect(x, y, radius) {
  effects.push({
    type: "pulse",
    x,
    y,
    radius,
    age: 0,
    life: 18,
  });
  for (let i = 0; i < 12; i += 1) {
    const angle = (Math.PI * 2 * i) / 12;
    const speed = 1.6 + Math.random() * 1.8;
    effects.push({
      type: "spark",
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      age: 0,
      life: 22,
      size: 2 + Math.random() * 2,
    });
  }
}

function spawnDroppedFruit() {
  if (!canDropFruit()) {
    return;
  }
  allocateSpawnLevels();
  const fruit = getFruitMeta(currentLevel);
  const minX = fruit.radius + GAME_CONFIG.DROP.MAX_SPAWN_X_PADDING + GAME_CONFIG.BOARD.WALL_INSET;
  const maxX =
    GAME_CONFIG.BOARD.WIDTH -
    fruit.radius -
    GAME_CONFIG.DROP.MAX_SPAWN_X_PADDING -
    GAME_CONFIG.BOARD.WALL_INSET;
  const dropX = clamp(pointerX, minX, maxX);
  const body = createFruitBody(currentLevel, dropX, GAME_CONFIG.DROP.SPAWN_Y);
  World.add(engine.world, body);
  nextDropAllowedAt = getNow() + GAME_CONFIG.DROP.DROP_INTERVAL;
  rotateSpawnLevels();
}

function handleCollision(event) {
  const mergedInStep = new Set();
  for (const pair of event.pairs) {
    const { bodyA, bodyB } = pair;
    if (bodyA.label !== "fruit" || bodyB.label !== "fruit") {
      continue;
    }

    const levelA = bodyA.plugin.fruitLevel;
    const levelB = bodyB.plugin.fruitLevel;
    if (levelA !== levelB || levelA >= fruitByLevel.length - 1) {
      continue;
    }
    if (mergedInStep.has(bodyA.id) || mergedInStep.has(bodyB.id)) {
      continue;
    }

    mergedInStep.add(bodyA.id);
    mergedInStep.add(bodyB.id);

    const next = getFruitMeta(levelA + 1);
    const x = (bodyA.position.x + bodyB.position.x) / 2;
    const y = (bodyA.position.y + bodyB.position.y) / 2;

    World.remove(engine.world, bodyA);
    World.remove(engine.world, bodyB);

    const mergedBody = createFruitBody(levelA + 1, x, y - 2);
    mergedBody.velocity.x = (bodyA.velocity.x + bodyB.velocity.x) * 0.2;
    mergedBody.velocity.y = (bodyA.velocity.y + bodyB.velocity.y) * 0.2;
    World.add(engine.world, mergedBody);

    score += next.score;
    updateBest(score);
    updateScoreUI();
    addMergeEffect(x, y, next.radius);
  }
}

function checkGameOver() {
  if (gameState !== GAME_STATE.PLAYING) {
    return;
  }
  const fruits = Composite.allBodies(engine.world).filter((body) => body.label === "fruit");
  const redLineY = GAME_CONFIG.BOARD.RED_LINE_OFFSET;
  const crossed = fruits.some((body) => body.position.y - body.plugin.radius < redLineY);

  if (!crossed) {
    dangerStartAt = null;
    return;
  }
  if (dangerStartAt == null) {
    dangerStartAt = getNow();
    return;
  }
  if (getNow() - dangerStartAt >= GAME_CONFIG.GAME_OVER.GAME_OVER_GRACE_MS) {
    endGame();
  }
}

function setState(nextState) {
  gameState = nextState;
  pauseBtn.textContent = nextState === GAME_STATE.PAUSED ? "继续" : "暂停";
  if (nextState === GAME_STATE.PAUSED) {
    pauseOverlayEl.classList.remove("hidden");
  } else {
    pauseOverlayEl.classList.add("hidden");
  }
}

function togglePause() {
  if (gameState === GAME_STATE.GAMEOVER) {
    return;
  }
  if (gameState === GAME_STATE.PAUSED) {
    setState(GAME_STATE.PLAYING);
    return;
  }
  setState(GAME_STATE.PAUSED);
}

function endGame() {
  setState(GAME_STATE.GAMEOVER);
  finalScoreEl.textContent = String(score);
  finalBestEl.textContent = String(bestScore);
  overlayEl.classList.remove("hidden");
}

function drawBackground() {
  const boardWidth = GAME_CONFIG.BOARD.WIDTH;
  const boardHeight = GAME_CONFIG.BOARD.HEIGHT;
  const g = ctx.createLinearGradient(0, 0, 0, boardHeight);
  g.addColorStop(0, "#f9fbff");
  g.addColorStop(1, "#eaf1f8");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, boardWidth, boardHeight);

  ctx.strokeStyle = "rgba(85, 110, 140, 0.1)";
  ctx.lineWidth = 1;
  for (let y = 48; y < boardHeight; y += 56) {
    ctx.beginPath();
    ctx.moveTo(14, y);
    ctx.lineTo(boardWidth - 14, y);
    ctx.stroke();
  }

  const dangerElapsed = dangerStartAt ? getNow() - dangerStartAt : 0;
  const alphaBoost = dangerStartAt
    ? Math.min(0.28, dangerElapsed / GAME_CONFIG.GAME_OVER.GAME_OVER_GRACE_MS / 2)
    : 0;
  ctx.strokeStyle = `rgba(249, 115, 115, ${0.42 + alphaBoost})`;
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(10, GAME_CONFIG.BOARD.RED_LINE_OFFSET);
  ctx.lineTo(boardWidth - 10, GAME_CONFIG.BOARD.RED_LINE_OFFSET);
  ctx.stroke();
  ctx.setLineDash([]);
}

function getSpriteDrawSize(fruit, image) {
  const textureCap = Math.min(image.width, image.height) * GAME_CONFIG.RENDER.MAX_TEXTURE_SCALE;
  const bodyDiameter = fruit.radius * 2;
  const desired = bodyDiameter * (1 - GAME_CONFIG.RENDER.SPRITE_PADDING);
  return Math.max(18, Math.min(textureCap, desired));
}

function drawFruits() {
  const bodies = Composite.allBodies(engine.world);
  for (const body of bodies) {
    if (body.label !== "fruit") {
      continue;
    }
    const level = body.plugin.fruitLevel;
    const fruit = getFruitMeta(level);
    const image = loadedImages.get(fruit.src);
    const drawSize = getSpriteDrawSize(fruit, image);

    ctx.save();
    ctx.translate(body.position.x, body.position.y);
    ctx.rotate(body.angle);

    ctx.fillStyle = "#f3f8fd";
    ctx.strokeStyle = "rgba(167, 191, 218, 0.75)";
    ctx.lineWidth = GAME_CONFIG.RENDER.SPRITE_OUTLINE_WIDTH;
    ctx.beginPath();
    ctx.arc(0, 0, fruit.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.clip();
    ctx.drawImage(image, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = GAME_CONFIG.RENDER.SPRITE_SHADOW;
    ctx.fillStyle = "#2f4054";
    ctx.beginPath();
    ctx.ellipse(body.position.x, body.position.y + fruit.radius * 0.92, fruit.radius * 0.74, fruit.radius * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawGuideFruit() {
  if (!canDropFruit() || currentLevel == null) {
    return;
  }
  const fruit = getFruitMeta(currentLevel);
  const image = loadedImages.get(fruit.src);
  const drawSize = getSpriteDrawSize(fruit, image);
  const minX = fruit.radius + GAME_CONFIG.DROP.MAX_SPAWN_X_PADDING + GAME_CONFIG.BOARD.WALL_INSET;
  const maxX =
    GAME_CONFIG.BOARD.WIDTH -
    fruit.radius -
    GAME_CONFIG.DROP.MAX_SPAWN_X_PADDING -
    GAME_CONFIG.BOARD.WALL_INSET;
  const x = clamp(pointerX, minX, maxX);

  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.strokeStyle = "rgba(100, 124, 151, 0.7)";
  ctx.setLineDash([5, 7]);
  ctx.beginPath();
  ctx.moveTo(x, 12);
  ctx.lineTo(x, GAME_CONFIG.DROP.SPAWN_Y - fruit.radius - 6);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = 0.74;
  ctx.translate(x, GAME_CONFIG.DROP.SPAWN_Y);

  ctx.fillStyle = "#f3f8fd";
  ctx.strokeStyle = "rgba(167, 191, 218, 0.72)";
  ctx.lineWidth = GAME_CONFIG.RENDER.SPRITE_OUTLINE_WIDTH;
  ctx.beginPath();
  ctx.arc(0, 0, fruit.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.clip();
  ctx.drawImage(image, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
  ctx.restore();
}

function drawEffects() {
  for (let i = effects.length - 1; i >= 0; i -= 1) {
    const fx = effects[i];
    fx.age += 1;
    const p = fx.age / fx.life;

    if (fx.type === "pulse") {
      ctx.save();
      ctx.globalAlpha = (1 - p) * 0.42;
      ctx.strokeStyle = "#9bc2ee";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, fx.radius * (0.56 + p), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else {
      fx.x += fx.vx;
      fx.y += fx.vy;
      fx.vy += 0.03;
      ctx.save();
      ctx.globalAlpha = 1 - p;
      ctx.fillStyle = "#9dc5ef";
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, fx.size * (1 - p * 0.4), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (fx.age >= fx.life) {
      effects.splice(i, 1);
    }
  }
}

function render() {
  drawBackground();
  drawGuideFruit();
  drawFruits();
  drawEffects();
}

function tick() {
  const now = performance.now();
  if (!lastFrameNow) {
    lastFrameNow = now;
  }
  const delta = Math.min(34, now - lastFrameNow);
  lastFrameNow = now;

  if (gameState === GAME_STATE.PLAYING) {
    gameClockMs += delta;
    Engine.update(engine, 1000 / 60);
    checkGameOver();
  }
  render();
  animationFrameId = requestAnimationFrame(tick);
}

function preloadImages() {
  const tasks = fruitByLevel.map((fruit) =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        loadedImages.set(fruit.src, img);
        resolve();
      };
      img.onerror = () => reject(new Error(`图片加载失败: ${fruit.src}`));
      img.src = fruit.src;
    })
  );
  return Promise.all(tasks);
}

function buildEngine() {
  engine = Engine.create({
    gravity: { x: 0, y: GAME_CONFIG.PHYSICS.GRAVITY_Y },
    enableSleeping: true,
  });
  World.add(engine.world, createBoundaries());
  Events.on(engine, "collisionStart", handleCollision);
}

function clearEngine() {
  if (!engine) {
    return;
  }
  Events.off(engine, "collisionStart", handleCollision);
  World.clear(engine.world, false);
  Engine.clear(engine);
}

function resetGameState() {
  score = 0;
  pointerX = GAME_CONFIG.BOARD.WIDTH / 2;
  currentLevel = null;
  nextLevel = null;
  setState(GAME_STATE.PLAYING);
  dangerStartAt = null;
  nextDropAllowedAt = 0;
  effects.length = 0;
  gameClockMs = 0;
  lastFrameNow = 0;
  overlayEl.classList.add("hidden");
  updateScoreUI();
  allocateSpawnLevels();
}

function startGame() {
  cancelAnimationFrame(animationFrameId);
  clearEngine();
  buildEngine();
  resetGameState();
  tick();
}

function bindEvents() {
  canvas.addEventListener("mousemove", (event) => {
    pointerX = screenToCanvasX(event.clientX);
  });

  canvas.addEventListener("click", () => {
    spawnDroppedFruit();
  });

  restartBtn.addEventListener("click", startGame);
  playAgainBtn.addEventListener("click", startGame);
  pauseBtn.addEventListener("click", togglePause);

  window.addEventListener("keydown", (event) => {
    if (event.code === "Space") {
      event.preventDefault();
      togglePause();
    }
  });

  window.addEventListener("resize", setupCanvasResolution);
}

async function bootstrap() {
  bestEl.textContent = String(bestScore);
  updateScoreUI();
  bindEvents();
  setupCanvasResolution();
  try {
    await preloadImages();
    updateMergeOrderUI();
    startGame();
  } catch (error) {
    console.error(error);
    nextNameEl.textContent = "图片加载失败";
  }
}

bootstrap();
