// =========================================================================
// CONFIGURACIÓN DEL ESTUDIANTE (Reemplazar con tu nombre completo)
// =========================================================================
const STUDENT_NAME = "Christopher Culqui";
const STUDENT_COURSE = "3.° Bachillerato Técnico";

document.querySelectorAll(".hud-student-display").forEach((el) => {
  el.textContent = `${STUDENT_NAME} — ${STUDENT_COURSE}`;
});

// =========================================================================
// REFERENCIAS AL DOM Y CANVAS
// =========================================================================
const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
const startBtn = document.getElementById("start-btn");
const restartBtn = document.getElementById("restart-btn");

const hudEl = document.getElementById("hud");
const hudLives = document.getElementById("hud-lives");
const hudScore = document.getElementById("hud-score");
const hudTime = document.getElementById("hud-time");
const hudHandState = document.getElementById("hud-hand-state");
const cooldownFill = document.getElementById("cooldown-fill");

const hudLeftGroup = document.querySelector("#hud .hud-group");
const levelCard = document.createElement("div");
levelCard.className = "hud-card";
levelCard.innerHTML = `<span class="hud-label">Nivel</span><span id="hud-level" class="hud-value purple">1</span>`;
hudLeftGroup.appendChild(levelCard);
const hudLevel = document.getElementById("hud-level");

const startScreen = document.getElementById("start-screen");
const endScreen = document.getElementById("end-screen");
const endTitle = document.getElementById("end-title");
const endSubtitle = document.getElementById("end-subtitle");
const finalScoreEl = document.getElementById("final-score");
const finalTimeEl = document.getElementById("final-time");
const finalRankEl = document.getElementById("final-rank");

// =========================================================================
// FONDO ESTRELLADO
// =========================================================================
const STAR_COUNT = 150;
let stars = [];

function initStars() {
  stars = Array.from({ length: STAR_COUNT }, () => {
    const layer = Math.random() < 0.25 ? 2 : Math.random() < 0.6 ? 1 : 0.5;
    return {
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      size: 0.7 + layer * 1.1,
      speed: 18 + layer * 38,
      alpha: 0.35 + Math.random() * 0.65,
      twinkleSpeed: 1.5 + Math.random() * 3.5,
      twinklePhase: Math.random() * Math.PI * 2,
      tint: Math.random() < 0.2 ? "#00f0ff" : Math.random() < 0.12 ? "#b026ff" : "#ffffff"
    };
  });
}

function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  initStars();
}
window.addEventListener("resize", resizeCanvas);
resizeCanvas();

// =========================================================================
// PARÁMETROS Y ESTADO DEL JUEGO
// =========================================================================
const MATCH_DURATION = 60;
const WIN_SCORE = 1800;
const SHIELD_DURATION = 2.5;
const SHIELD_COOLDOWN = 6.5;
const MAX_HEARTS = 5;

const game = {
  phase: "start",
  score: 0,
  lives: 3,
  elapsed: 0,
  remaining: MATCH_DURATION,
  level: 1,
  shieldTimer: 0,
  cooldownTimer: 0,
  spawnHazardTimer: 0,
  spawnPickupTimer: 0,
  hazards: [],
  pickups: [],
  particles: [],
  player: {
    x: canvas.width * 0.5,
    y: canvas.height * 0.65,
    radius: 22
  }
};

function renderHearts(lives) {
  const full = Math.max(0, Math.min(MAX_HEARTS, lives));
  const empty = Math.max(0, MAX_HEARTS - full);
  hudLives.textContent = "♥".repeat(full) + "♡".repeat(empty);
  hudLives.className = lives <= 1 ? "hud-value rose" : "hud-value emerald";
}

function getDifficultyProfile(elapsed) {
  const level = Math.min(6, 1 + Math.floor(elapsed / 15));
  const speedMultiplier = 1 + elapsed * 0.034 + (level - 1) * 0.15;
  const spawnInterval = Math.max(0.18, (0.95 - elapsed * 0.011) / (1 + (level - 1) * 0.15));
  const burstCount = level >= 4 && Math.random() < 0.35 ? 2 : 1;
  return { level, speedMultiplier, spawnInterval, burstCount };
}

function createAsteroidShape(radius, isMagma) {
  const vertices = [];
  const points = 11;
  for (let i = 0; i < points; i++) {
    const angle = (Math.PI * 2 * i) / points;
    const factor = 0.78 + Math.random() * 0.34;
    vertices.push({
      x: Math.cos(angle) * radius * factor,
      y: Math.sin(angle) * radius * factor
    });
  }

  const craters = [];
  const craterCount = 2 + Math.floor(Math.random() * 3);
  for (let c = 0; c < craterCount; c++) {
    const dist = radius * (0.2 + Math.random() * 0.35);
    const ang = Math.random() * Math.PI * 2;
    craters.push({
      x: Math.cos(ang) * dist,
      y: Math.sin(ang) * dist,
      r: radius * (0.12 + Math.random() * 0.12)
    });
  }

  return {
    vertices,
    craters,
    rotation: Math.random() * Math.PI * 2,
    rotSpeed: (Math.random() - 0.5) * 3.4,
    fillColor: isMagma ? "#4a1c14" : "#3a232b",
    strokeColor: isMagma ? "#ffb800" : "#ff2a6d",
    craterColor: isMagma ? "#290e09" : "#211117"
  };
}

function spawnParticles(x, y, color, count = 12) {
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
    const speed = 70 + Math.random() * 210;
    game.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.45 + Math.random() * 0.25,
      maxLife: 0.7,
      color,
      size: 2.5 + Math.random() * 3
    });
  }
}

function activateShield() {
  if (game.phase !== "playing" || game.cooldownTimer > 0) return;

  game.shieldTimer = SHIELD_DURATION;
  game.cooldownTimer = SHIELD_COOLDOWN;
  spawnParticles(game.player.x, game.player.y, "#00f0ff", 24);

  const blastRadius = game.player.radius + 95;
  game.hazards = game.hazards.filter((h) => {
    const dist = Math.hypot(h.x - game.player.x, h.y - game.player.y);
    if (dist <= blastRadius) {
      spawnParticles(h.x, h.y, h.strokeColor || "#ffb800", 12);
      game.score += 30;
      return false;
    }
    return true;
  });
}

function spawnHazard(profile) {
  const isMagma = profile.level >= 3 && Math.random() < 0.35;
  const fromTop = isMagma ? false : Math.random() < 0.72;
  const radius = isMagma ? 15 + Math.random() * 6 : 17 + Math.random() * 11;
  const baseSpeed = (isMagma ? 235 : 160 + Math.random() * 115) * profile.speedMultiplier;

  let x, y, vx, vy;
  if (fromTop) {
    x = 40 + Math.random() * (canvas.width - 80);
    y = -radius;
    const spread = 0.45 + profile.level * 0.08;
    const angle = Math.PI / 2 + (Math.random() - 0.5) * spread;
    vx = Math.cos(angle) * baseSpeed;
    vy = Math.sin(angle) * baseSpeed;
  } else {
    const fromLeft = Math.random() < 0.5;
    x = fromLeft ? -radius : canvas.width + radius;
    y = 30 + Math.random() * (canvas.height * 0.75);
    const aimJitter = isMagma ? 0.14 : 0.35;
    const targetAngle =
      Math.atan2(game.player.y - y, game.player.x - x) + (Math.random() - 0.5) * aimJitter;
    vx = Math.cos(targetAngle) * baseSpeed * 0.95;
    vy = Math.sin(targetAngle) * baseSpeed * 0.95;
  }

  game.hazards.push({
    x,
    y,
    vx,
    vy,
    radius,
    ...createAsteroidShape(radius, isMagma)
  });
}

function spawnPickup() {
  const radius = 13;
  const x = 50 + Math.random() * (canvas.width - 100);
  const y = -radius;
  const vy = 125 + Math.random() * 70;
  const isEnergy = Math.random() < 0.22 && game.lives < MAX_HEARTS;
  game.pickups.push({ x, y, vy, radius, isEnergy, pulse: Math.random() * Math.PI * 2 });
}

function resetGame() {
  game.score = 0;
  game.lives = 3;
  game.elapsed = 0;
  game.remaining = MATCH_DURATION;
  game.level = 1;
  game.shieldTimer = 0;
  game.cooldownTimer = 0;
  game.spawnHazardTimer = 0.35;
  game.spawnPickupTimer = 1.2;
  game.hazards = [];
  game.pickups = [];
  game.particles = [];
  game.player.x = canvas.width * 0.5;
  game.player.y = canvas.height * 0.65;
  game.phase = "playing";

  renderHearts(game.lives);
  startScreen.classList.remove("active");
  endScreen.classList.remove("active");
  hudEl.classList.add("active");
}

function finishGame(victory) {
  game.phase = "ended";
  hudEl.classList.remove("active");
  endScreen.classList.add("active");

  endTitle.textContent = victory
    ? "¡Núcleo Protegido — Victoria!"
    : "Núcleo Comprometido — Game Over";
  endSubtitle.textContent = victory
    ? "Completaste la misión con éxito controlando el sistema únicamente mediante visión por computadora."
    : "La energía del núcleo se agotó o el tiempo concluyó. Revisa tu desempeño y vuelve a intentarlo.";

  finalScoreEl.textContent = game.score.toLocaleString("es-EC");
  finalTimeEl.textContent = `${game.elapsed.toFixed(1)}s`;

  let rank = "Básico";
  if (game.score >= 1600 || (victory && game.lives >= 2)) {
    rank = "Sobresaliente";
  } else if (game.score >= 800 || game.elapsed >= 38) {
    rank = "Satisfactorio";
  }
  finalRankEl.textContent = rank;
}

function updateStars(dt, speedBoost = 1) {
  for (const s of stars) {
    s.y += s.speed * speedBoost * dt;
    s.twinklePhase += s.twinkleSpeed * dt;
    if (s.y > canvas.height + 6) {
      s.y = -6;
      s.x = Math.random() * canvas.width;
    }
  }
}

function updateGame(dt) {
  const profile = getDifficultyProfile(game.elapsed);
  updateStars(dt, game.phase === "playing" ? profile.speedMultiplier : 0.6);

  if (game.phase !== "playing") return;

  game.elapsed += dt;
  game.remaining = Math.max(0, MATCH_DURATION - game.elapsed);
  game.level = profile.level;

  if (window.handTracking && window.handTracking.detected) {
    const smoothing = 1 - Math.exp(-16 * dt);
    game.player.x += (window.handTracking.targetX - game.player.x) * smoothing;
    game.player.y += (window.handTracking.targetY - game.player.y) * smoothing;
  }
  game.player.x = Math.max(
    game.player.radius,
    Math.min(canvas.width - game.player.radius, game.player.x)
  );
  game.player.y = Math.max(
    game.player.radius,
    Math.min(canvas.height - game.player.radius, game.player.y)
  );

  if (game.shieldTimer > 0) game.shieldTimer = Math.max(0, game.shieldTimer - dt);
  if (game.cooldownTimer > 0) game.cooldownTimer = Math.max(0, game.cooldownTimer - dt);

  game.spawnHazardTimer -= dt;
  if (game.spawnHazardTimer <= 0) {
    for (let b = 0; b < profile.burstCount; b++) {
      spawnHazard(profile);
    }
    game.spawnHazardTimer = profile.spawnInterval;
  }

  game.spawnPickupTimer -= dt;
  if (game.spawnPickupTimer <= 0) {
    spawnPickup();
    game.spawnPickupTimer = Math.max(1.4, 2.3 - game.elapsed * 0.012);
  }

  for (let i = game.hazards.length - 1; i >= 0; i--) {
    const h = game.hazards[i];
    h.x += h.vx * dt;
    h.y += h.vy * dt;
    h.rotation += h.rotSpeed * dt;

    const dist = Math.hypot(h.x - game.player.x, h.y - game.player.y);
    const shieldActive = game.shieldTimer > 0;
    const hitRadius = shieldActive
      ? game.player.radius + 36 + h.radius
      : game.player.radius + h.radius - 3;

    if (dist < hitRadius) {
      if (shieldActive) {
        spawnParticles(h.x, h.y, h.strokeColor || "#00f0ff", 12);
        game.score += 20;
      } else {
        game.lives -= 1;
        renderHearts(game.lives);
        spawnParticles(h.x, h.y, h.strokeColor || "#ff2a6d", 18);
        if (game.lives <= 0) {
          game.hazards.splice(i, 1);
          finishGame(false);
          return;
        }
      }
      game.hazards.splice(i, 1);
      continue;
    }

    if (h.x < -90 || h.x > canvas.width + 90 || h.y > canvas.height + 90) {
      game.hazards.splice(i, 1);
    }
  }

  for (let i = game.pickups.length - 1; i >= 0; i--) {
    const p = game.pickups[i];
    p.y += p.vy * dt;
    p.pulse += 5 * dt;

    const dist = Math.hypot(p.x - game.player.x, p.y - game.player.y);
    if (dist < p.radius + game.player.radius + 6) {
      if (p.isEnergy) {
        game.lives = Math.min(MAX_HEARTS, game.lives + 1);
        renderHearts(game.lives);
        game.score += 150;
        spawnParticles(p.x, p.y, "#00ff9d", 14);
      } else {
        game.score += 100;
        spawnParticles(p.x, p.y, "#00f0ff", 12);
      }
      game.pickups.splice(i, 1);
      continue;
    }

    if (p.y > canvas.height + 50) {
      game.pickups.splice(i, 1);
    }
  }

  for (let i = game.particles.length - 1; i >= 0; i--) {
    const pt = game.particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
    if (pt.life <= 0) game.particles.splice(i, 1);
  }

  if (game.score >= WIN_SCORE || game.remaining <= 0) {
    finishGame(true);
    return;
  }

  renderHearts(game.lives);
  hudScore.textContent = game.score.toLocaleString("es-EC");
  hudTime.textContent = `${game.remaining.toFixed(1)}s`;
  hudLevel.textContent = `${game.level} (${profile.speedMultiplier.toFixed(1)}x)`;

  if (game.shieldTimer > 0) {
    hudHandState.textContent = `ESCUDO ACTIVO (${game.shieldTimer.toFixed(1)}s)`;
    hudHandState.className = "hud-value emerald";
  } else if (game.cooldownTimer > 0) {
    hudHandState.textContent = `Recargando (${game.cooldownTimer.toFixed(1)}s)`;
    hudHandState.className = "hud-value amber";
  } else {
    hudHandState.textContent =
      window.handTracking && window.handTracking.detected
        ? "Escudo LISTO (Cierra mano)"
        : "Sin mano";
    hudHandState.className = "hud-value cyan";
  }

  const readyRatio = 1 - game.cooldownTimer / SHIELD_COOLDOWN;
  cooldownFill.style.width = `${Math.max(0, Math.min(100, readyRatio * 100))}%`;
}

function drawStars() {
  for (const s of stars) {
    const twinkle = 0.65 + 0.35 * Math.sin(s.twinklePhase);
    ctx.save();
    ctx.globalAlpha = s.alpha * twinkle;
    ctx.fillStyle = s.tint;
    ctx.shadowColor = s.tint;
    ctx.shadowBlur = s.size > 2 ? 8 : 2;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawAsteroid(h) {
  ctx.save();
  ctx.translate(h.x, h.y);
  ctx.rotate(h.rotation);

  ctx.beginPath();
  h.vertices.forEach((v, idx) => {
    if (idx === 0) ctx.moveTo(v.x, v.y);
    else ctx.lineTo(v.x, v.y);
  });
  ctx.closePath();

  ctx.fillStyle = h.fillColor;
  ctx.strokeStyle = h.strokeColor;
  ctx.lineWidth = 2.2;
  ctx.shadowColor = h.strokeColor;
  ctx.shadowBlur = 14;
  ctx.fill();
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.fillStyle = h.craterColor;
  for (const cr of h.craters) {
    ctx.beginPath();
    ctx.arc(cr.x, cr.y, cr.r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawGame() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  drawStars();

  for (const p of game.pickups) {
    const glowScale = 1 + 0.12 * Math.sin(p.pulse);
    const mainColor = p.isEnergy ? "#00ff9d" : "#00f0ff";
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(glowScale, glowScale);
    ctx.beginPath();
    ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
    ctx.fillStyle = mainColor;
    ctx.shadowColor = mainColor;
    ctx.shadowBlur = 16;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, 0, p.radius * 0.45, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.restore();
  }

  for (const h of game.hazards) {
    drawAsteroid(h);
  }

  const { x, y, radius } = game.player;
  ctx.save();
  if (game.shieldTimer > 0) {
    ctx.beginPath();
    ctx.arc(x, y, radius + 36, 0, Math.PI * 2);
    ctx.strokeStyle = "#00f0ff";
    ctx.lineWidth = 3.5;
    ctx.fillStyle = "rgba(0, 240, 255, 0.15)";
    ctx.fill();
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = "#00f0ff";
  ctx.shadowBlur = 22;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(x, y, radius * 0.52, 0, Math.PI * 2);
  ctx.fillStyle = "#0099cc";
  ctx.fill();
  ctx.restore();

  for (const pt of game.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fillStyle = pt.color;
    ctx.fill();
    ctx.restore();
  }
}

let lastTime = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  updateGame(dt);
  drawGame();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

startBtn.addEventListener("click", resetGame);
restartBtn.addEventListener("click", resetGame);

initTensorFlowHandTracking(() => {
  activateShield();
});