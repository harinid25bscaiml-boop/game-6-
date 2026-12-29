// Coral Gyroscope - Phase 1 Game Setup
// Pure HTML5 Canvas, CSS, and vanilla JavaScript

(() => {
  "use strict";

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  // UI elements
  const hud = document.getElementById("hud");
  const scoreEl = document.getElementById("score-value");
  const bestEl = document.getElementById("best-value");
  const comboEl = document.getElementById("combo-value");
  const stabilityPipsEl = document.getElementById("stability-pips");

  const menuOverlay = document.getElementById("menu-overlay");
  const pauseOverlay = document.getElementById("pause-overlay");
  const gameoverOverlay = document.getElementById("gameover-overlay");
  const victoryOverlay = document.getElementById("victory-overlay");

  const finalScoreEl = document.getElementById("final-score");
  const finalBestEl = document.getElementById("final-best");
  const victoryScoreEl = document.getElementById("victory-score");
  const victoryBestEl = document.getElementById("victory-best");

  const startBtn = document.getElementById("start-btn");
  const resumeBtn = document.getElementById("resume-btn");
  const restartPauseBtn = document.getElementById("restart-pause-btn");
  const restartBtn = document.getElementById("restart-btn");
  const menuGameoverBtn = document.getElementById("menu-gameover-btn");
  const restartVictoryBtn = document.getElementById("restart-victory-btn");
  const menuVictoryBtn = document.getElementById("menu-victory-btn");
  const pauseBtn = document.getElementById("pause-btn");
  const muteBtn = document.getElementById("mute-btn");

  const STORAGE_KEY = "coral_gyroscope_best_v1";
  const MAX_STABILITY = 4;

  // Level definitions (Phase 17 & 19)
  const LEVELS = {
    1: {
      id: 1,
      name: "Level 1",
      nodeCount: 2,
      railCount: 1,
      tideBarriersEnabled: false,
      joltIntervalScale: 1.35,
      swayScale: 1.0,
    },
    2: {
      id: 2,
      name: "Level 2",
      nodeCount: 4,
      railCount: 2,
      tideBarriersEnabled: true,
      joltIntervalScale: 0.72,
      swayScale: 1.8,
    },
  };
  let currentLevel = 1;

  // Game state
  let width = 0;
  let height = 0;
  let dpr = 1;
  let centerX = 0;
  let centerY = 0;

  let mode = "menu"; // "menu" | "playing" | "paused" | "gameover"
  let score = 0;
  let bestScore = Number(localStorage.getItem(STORAGE_KEY)) || 0;
  let combo = 1;
  let stability = MAX_STABILITY;
  let elapsed = 0;
  let timeRemaining = 90;
  let spawnTimer = 0;
  let shakeTime = 0;
  let shakeMagnitude = 0;
  let muted = false;
  let floatingTexts = [];

  // Input state
  const keys = { left: false, right: false };
  let pointerActive = false;
  let pointerAngle = 0;

  // Audio (lightweight Web Audio synth)
  let audioCtx = null;

  function ensureAudio() {
    if (!audioCtx && (window.AudioContext || window.webkitAudioContext)) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
  }

  function playTone(freq, duration, type = "sine", volume = 0.08, slideTo = null) {
    if (muted || !audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo !== null) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  // Player gyroscope
  const gyro = {
    angle: -Math.PI / 2,
    angularVel: 0,
    innerAngle: 0,
    innerAngularVel: 0,
    radius: 105,
    thickness: 14,
    // 2 opposite glowing open gates (in radians)
    gateHalfWidth: 0.42, // ~48 deg total per gate
    pulse: 0,
  };

  // Tilting balance platform (Phase 11, 12 & 13)
  const platform = {
    tilt: 0,
    angularVel: 0,
    xOffset: 0,
    joltTimer: 4.5,
    joltForce: 0,
    joltFlash: 0,
    stabilizeCharge: 0,
    stabilizedFlash: 0,
  };

  // Energy node rail system (Phase 14)
  const railNodes = [
    { angle: 0, vel: 0, color: "#4ef2d2", core: "#e8fffb", symbol: "+" },
    { angle: Math.PI, vel: 0, color: "#ff6b8b", core: "#ffe4ec", symbol: "−" },
  ];

  // Level 1 practice objective (Phase 18)
  const level1Objective = {
    totalRotation: 0,
    rotationGoal: 3.0,
    stabilizations: 0,
    stabilizeGoal: 3,
    completed: false,
    completeFlash: 0,
  };

  // Level 2 challenge state (Phase 20)
  const level2Challenge = {
    violationFlash: 0,
    violations: 0,
  };

  // Entities
  let orbs = [];
  let particles = [];
  let tideBarriers = [];
  let tideTimer = 3.5;
  let bubbles = [];
  let seaPlants = [];
  let corals = [];
  let motes = [];

  function initBubbles() {
    bubbles = [];
    const count = 42;
    for (let i = 0; i < count; i++) {
      bubbles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 1.5 + Math.random() * 4.5,
        speed: 14 + Math.random() * 30,
        drift: Math.random() * Math.PI * 2,
        alpha: 0.1 + Math.random() * 0.28,
      });
    }
  }

  function initReefScenery() {
    // Sea plants (kelp & sea grass)
    seaPlants = [];
    const plantCount = Math.max(14, Math.floor(width / 80));
    for (let i = 0; i < plantCount; i++) {
      const x = (i / plantCount) * width + (Math.random() - 0.5) * 40;
      const isBack = Math.random() < 0.5;
      seaPlants.push({
        x,
        height: (isBack ? 110 : 165) + Math.random() * 90,
        segments: 6 + Math.floor(Math.random() * 4),
        phase: Math.random() * Math.PI * 2,
        speed: 1.1 + Math.random() * 0.9,
        sway: 14 + Math.random() * 18,
        color: isBack ? "#0e6b6b" : "#149c88",
        tipColor: Math.random() < 0.5 ? "#5ef2d6" : "#80ffd4",
        isBack,
        width: isBack ? 5 : 7,
      });
    }

    // Glowing corals along the seabed
    corals = [];
    const coralPalette = [
      { base: "#ff6b6b", glow: "rgba(255, 107, 107, 0.45)", tip: "#ffd0c2" },
      { base: "#ff9f68", glow: "rgba(255, 159, 104, 0.42)", tip: "#ffe5c2" },
      { base: "#e066ff", glow: "rgba(224, 102, 255, 0.38)", tip: "#f4ccff" },
      { base: "#4ef2d2", glow: "rgba(78, 242, 210, 0.42)", tip: "#d6fff6" },
      { base: "#ff5c8a", glow: "rgba(255, 92, 138, 0.42)", tip: "#ffc7d8" },
    ];
    const coralCount = Math.max(10, Math.floor(width / 110));
    for (let i = 0; i < coralCount; i++) {
      const palette = coralPalette[i % coralPalette.length];
      corals.push({
        x: (i + 0.5) * (width / coralCount) + (Math.random() - 0.5) * 45,
        kind: ["branch", "fan", "tube"][i % 3],
        scale: 0.75 + Math.random() * 0.6,
        phase: Math.random() * Math.PI * 2,
        palette,
        isBack: Math.random() < 0.4,
      });
    }

    // Floating bioluminescent plankton motes
    motes = [];
    const moteCount = 30;
    for (let i = 0; i < moteCount; i++) {
      motes.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 1 + Math.random() * 2.2,
        vx: (Math.random() - 0.5) * 10,
        vy: (Math.random() - 0.5) * 8,
        phase: Math.random() * Math.PI * 2,
        color: Math.random() < 0.65 ? "#7df9e5" : "#ffd166",
      });
    }
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    centerX = width / 2;
    centerY = height / 2;
    gyro.radius = Math.max(76, Math.min(118, Math.min(width, height) * 0.17));

    initBubbles();
    initReefScenery();
  }

  function normalizeAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function isInsideGate(hitAngle) {
    const rel = normalizeAngle(hitAngle - gyro.angle);
    const distGate1 = Math.abs(rel);
    const distGate2 = Math.abs(normalizeAngle(rel - Math.PI));
    return distGate1 <= gyro.gateHalfWidth || distGate2 <= gyro.gateHalfWidth;
  }

  function spawnBurst(x, y, color, count = 12, speed = 130) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = (0.3 + Math.random() * 0.9) * speed;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        r: 2 + Math.random() * 3.5,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
        color,
      });
    }
  }

  function triggerShake(mag, duration) {
    shakeMagnitude = mag;
    shakeTime = duration;
  }

  function updateStabilityUI() {
    stabilityPipsEl.innerHTML = "";
    for (let i = 0; i < MAX_STABILITY; i++) {
      const pip = document.createElement("span");
      pip.className = i < stability ? "pip" : "pip lost";
      stabilityPipsEl.appendChild(pip);
    }
  }

  function updateHUD() {
    scoreEl.textContent = String(score);
    bestEl.textContent = String(bestScore);
    comboEl.textContent = `x${combo}`;
    updateStabilityUI();
  }

  function spawnEntity() {
    const angle = Math.random() * Math.PI * 2;
    const spawnDist = Math.hypot(width, height) * 0.55 + 40;
    const isPearl = Math.random() < Math.max(0.54, 0.72 - elapsed * 0.002);
    const baseSpeed = 95 + Math.min(130, elapsed * 2.2);
    const speed = baseSpeed * (0.9 + Math.random() * 0.25);

    orbs.push({
      type: isPearl ? "pearl" : "urchin",
      angle,
      dist: spawnDist,
      speed,
      radius: isPearl ? 10 : 12,
      wobble: Math.random() * Math.PI * 2,
    });
  }

  function resetGame() {
    score = 0;
    combo = 1;
    stability = MAX_STABILITY;
    elapsed = 0;
    timeRemaining = 90;
    spawnTimer = 0.6;
    orbs = [];
    particles = [];
    floatingTexts = [];
    tideBarriers = [];
    tideTimer = 3.5;
    const levelCfg = LEVELS[currentLevel] || LEVELS[1];
    railNodes.length = 0;
    for (let i = 0; i < levelCfg.nodeCount; i++) {
      const isPos = i % 2 === 0;
      const railIndex = levelCfg.railCount > 1 ? Math.floor(i / 2) % levelCfg.railCount : 0;
      railNodes.push({
        angle: (i / levelCfg.nodeCount) * Math.PI * 2,
        vel: 0,
        railIndex,
        color: isPos ? "#4ef2d2" : "#ff6b8b",
        core: isPos ? "#e8fffb" : "#ffe4ec",
        symbol: isPos ? "+" : "−",
        repelFlash: 0,
      });
    }
    gyro.angle = -Math.PI / 2;
    gyro.angularVel = 0;
    gyro.innerAngularVel = 0;
    gyro.pulse = 0;
    platform.tilt = 0;
    platform.angularVel = 0;
    platform.xOffset = 0;
    platform.joltTimer = 4.5;
    platform.joltForce = 0;
    platform.joltFlash = 0;
    platform.stabilizeCharge = 0;
    platform.stabilizedFlash = 0;
    level1Objective.totalRotation = 0;
    level1Objective.stabilizations = 0;
    level1Objective.completed = false;
    level1Objective.completeFlash = 0;
    level2Challenge.violationFlash = 0;
    level2Challenge.violations = 0;
    railNodes[0].angle = 0;
    railNodes[0].vel = 0;
    railNodes[1].angle = Math.PI;
    railNodes[1].vel = 0;
    updateHUD();
  }

  function setMode(nextMode) {
    mode = nextMode;
    menuOverlay.classList.toggle("hidden", mode !== "menu");
    pauseOverlay.classList.toggle("hidden", mode !== "paused");
    gameoverOverlay.classList.toggle("hidden", mode !== "gameover");
    victoryOverlay.classList.toggle("hidden", mode !== "victory");
    hud.classList.toggle("hidden", mode === "menu");
    pauseBtn.textContent = mode === "paused" ? "▶" : "⏸";
  }

  function goToMenu() {
    currentLevel = 1;
    resetGame();
    setMode("menu");
  }

  function startGame() {
    ensureAudio();
    currentLevel = 1;
    resetGame();
    setMode("playing");
    playTone(320, 0.25, "sine", 0.07, 520);
  }

  function togglePause() {
    if (mode === "playing") {
      setMode("paused");
    } else if (mode === "paused") {
      setMode("playing");
    }
  }

  function gameOver() {
    if (score > bestScore) {
      bestScore = score;
      localStorage.setItem(STORAGE_KEY, String(bestScore));
    }
    finalScoreEl.textContent = String(score);
    finalBestEl.textContent = String(bestScore);
    playTone(220, 0.45, "triangle", 0.09, 70);
    setMode("gameover");
  }

  function victory() {
    if (score > bestScore) {
      bestScore = score;
      localStorage.setItem(STORAGE_KEY, String(bestScore));
    }
    victoryScoreEl.textContent = String(score);
    victoryBestEl.textContent = String(bestScore);
    playTone(523, 0.18, "sine", 0.09, 659);
    setTimeout(() => playTone(659, 0.22, "sine", 0.09, 784), 140);
    setTimeout(() => playTone(784, 0.35, "sine", 0.09, 1046), 280);
    setMode("victory");
  }

  // Update loop
  function update(dt) {
    // Background bubbles always drift gently
    for (const b of bubbles) {
      b.y -= b.speed * dt;
      b.drift += dt * 1.1;
      b.x += Math.sin(b.drift) * 8 * dt;
      if (b.y < -12) {
        b.y = height + 12;
        b.x = Math.random() * width;
      }
    }

    // Floating plankton motes
    for (const m of motes) {
      m.phase += dt * 1.8;
      m.x += m.vx * dt;
      m.y += m.vy * dt + Math.sin(m.phase) * 4 * dt;
      if (m.x < -10) m.x = width + 10;
      if (m.x > width + 10) m.x = -10;
      if (m.y < -10) m.y = height + 10;
      if (m.y > height + 10) m.y = -10;
    }

    // Idle spin on menu
    if (mode === "menu") {
      gyro.angle += dt * 0.45;
      gyro.innerAngle -= dt * 0.8;
      return;
    }

    if (mode !== "playing") return;
    if (level2Challenge.violationFlash > 0) {
      level2Challenge.violationFlash = Math.max(0, level2Challenge.violationFlash - dt);
    }

    elapsed += dt;
    timeRemaining = Math.max(0, timeRemaining - dt);
    if (timeRemaining <= 0) {
      updateHUD();
      if (stability > 0) victory();
      else gameOver();
      return;
    }
    gyro.pulse = Math.max(0, gyro.pulse - dt * 2.5);

    if (shakeTime > 0) {
      shakeTime = Math.max(0, shakeTime - dt);
    }

    // Smooth rotation mechanics (Phase 10)
    const accel = 22;
    const maxAngularVel = 7.0;
    const keyInput = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);

    if (keyInput !== 0) {
      pointerActive = false;
      gyro.angularVel += keyInput * accel * dt;
    } else if (pointerActive) {
      const diff = normalizeAngle(pointerAngle - gyro.angle);
      const targetVel = Math.max(-maxAngularVel, Math.min(maxAngularVel, diff * 10));
      gyro.angularVel += (targetVel - gyro.angularVel) * Math.min(1, dt * 12);
    } else {
      gyro.angularVel *= Math.pow(0.05, dt);
      if (Math.abs(gyro.angularVel) < 0.005) gyro.angularVel = 0;
    }

    gyro.angularVel = Math.max(-maxAngularVel, Math.min(maxAngularVel, gyro.angularVel));
    gyro.angle = normalizeAngle(gyro.angle + gyro.angularVel * dt);

    // Track Level 1 rotation practice (Phase 18)
    if (currentLevel === 1 && !level1Objective.completed) {
      level1Objective.totalRotation += Math.abs(gyro.angularVel) * dt;
      level1Objective.completeFlash = Math.max(0, level1Objective.completeFlash - dt);
    } else if (level1Objective.completeFlash > 0) {
      level1Objective.completeFlash = Math.max(0, level1Objective.completeFlash - dt);
    }

    // Inner ring smoothly eases into counter-rotation with player spin
    const targetInnerVel = -(1.2 + combo * 0.08) - gyro.angularVel * 0.65;
    gyro.innerAngularVel += (targetInnerVel - gyro.innerAngularVel) * Math.min(1, dt * 8);
    gyro.innerAngle = normalizeAngle(gyro.innerAngle + gyro.innerAngularVel * dt);

    // Rail system: energy nodes glide along the inner circular rail when the gyroscope rotates (Phase 14)
    for (let i = 0; i < railNodes.length; i++) {
      const node = railNodes[i];
      const drive = gyro.angularVel * (i === 0 ? 1.15 : -0.95) - gyro.innerAngularVel * 0.35;
      node.vel += (drive - node.vel) * Math.min(1, dt * 6);
      node.vel *= Math.pow(0.25, dt);
      node.angle = normalizeAngle(node.angle + node.vel * dt);
      if (node.repelFlash > 0) node.repelFlash = Math.max(0, node.repelFlash - dt * 3);
    }

    // Collision detection: prevent identically charged nodes from touching on the same rail (Phase 15)
    const minSameChargeSep = 0.44;
    for (let i = 0; i < railNodes.length; i++) {
      for (let j = i + 1; j < railNodes.length; j++) {
        const a = railNodes[i];
        const b = railNodes[j];
        if (a.symbol !== b.symbol || a.railIndex !== b.railIndex) continue;
        const diff = normalizeAngle(b.angle - a.angle);
        const absDiff = Math.abs(diff);
        if (absDiff < minSameChargeSep) {
          const dir = diff >= 0 ? 1 : -1;
          const overlap = (minSameChargeSep - absDiff) * 0.52;
          a.angle = normalizeAngle(a.angle - dir * overlap);
          b.angle = normalizeAngle(b.angle + dir * overlap);

          const repelImpulse = 2.4;
          a.vel = -dir * Math.max(Math.abs(a.vel) * 0.6, repelImpulse);
          b.vel = dir * Math.max(Math.abs(b.vel) * 0.6, repelImpulse);
          a.repelFlash = 1;
          b.repelFlash = 1;
          if (currentLevel === 2) {
            level2Challenge.violationFlash = 1.2;
            level2Challenge.violations += 1;
          }

          const midAngle = normalizeAngle(a.angle + diff * 0.5 + gyro.innerAngle);
          const railR = gyro.radius * 0.62 * 0.68;
          spawnBurst(
            centerX + Math.cos(midAngle) * railR,
            centerY + Math.sin(midAngle) * railR,
            a.color,
            6,
            85
          );
          playTone(380, 0.08, "triangle", 0.04, 520);
        }
      }
    }

    // Platform movement & balance connected to gyroscope (Phase 11 & 19)
    const lvl = LEVELS[currentLevel] || LEVELS[1];
    const platSway = Math.sin(elapsed * (1.8 * lvl.swayScale)) * (0.025 * lvl.swayScale);
    const targetTilt = Math.max(
      -0.48,
      Math.min(0.48, Math.sin(gyro.angle) * 0.34 + gyro.angularVel * 0.04 + platSway + platform.joltForce)
    );
    const springK = 36;
    const damping = 9;
    const tiltAcc = (targetTilt - platform.tilt) * springK - platform.angularVel * damping;
    platform.angularVel += tiltAcc * dt;
    platform.tilt = Math.max(-0.52, Math.min(0.52, platform.tilt + platform.angularVel * dt));

    const targetXOffset = Math.max(-28, Math.min(28, Math.sin(platform.tilt) * 42));
    platform.xOffset += (targetXOffset - platform.xOffset) * Math.min(1, dt * 8);

    // External jolts that tilt the platform unexpectedly (Phase 12)
    platform.joltForce *= Math.pow(0.08, dt);
    if (Math.abs(platform.joltForce) < 0.002) platform.joltForce = 0;
    platform.joltFlash = Math.max(0, platform.joltFlash - dt * 2.4);

    platform.joltTimer -= dt;
    if (platform.joltTimer <= 0) {
      const dir = Math.random() < 0.5 ? -1 : 1;
      const intensity = 0.24 + Math.min(0.2, elapsed * 0.003);
      platform.joltForce = dir * intensity;
      platform.angularVel += dir * (2.6 + Math.random() * 1.4);
      platform.xOffset = Math.max(-32, Math.min(32, platform.xOffset + dir * 12));
      platform.joltFlash = 1;

      const platW = Math.min(340, width * 0.44);
      const platY = Math.min(height - 74, centerY + gyro.radius + 78);
      spawnBurst(centerX + platform.xOffset + dir * (platW * 0.42), platY, "#ff9f68", 10, 120);
      triggerShake(5, 0.18);
      playTone(115, 0.22, "triangle", 0.07, 58);

      const minInterval = Math.max(2.4, 3.8 - elapsed * 0.015) * lvl.joltIntervalScale;
      platform.joltTimer = minInterval + Math.random() * 2.5 * lvl.joltIntervalScale;
    }

    // Stabilization system: correct gyroscope adjustments steady the platform (Phase 13)
    platform.stabilizedFlash = Math.max(0, platform.stabilizedFlash - dt * 2.0);
    const counteringTilt = Math.abs(platform.tilt) > 0.06 && platform.tilt * gyro.angularVel < -0.04;
    if (counteringTilt) {
      // Counter-steering actively cancels jolt force and steadies angular velocity
      platform.joltForce *= Math.pow(0.02, dt);
      platform.angularVel *= Math.pow(0.15, dt);
      platform.stabilizeCharge = Math.min(1, platform.stabilizeCharge + dt * 0.55);
    } else if (Math.abs(platform.tilt) < 0.09) {
      // Holding the platform level charges stabilization
      platform.stabilizeCharge = Math.min(1, platform.stabilizeCharge + dt * 0.35);
    } else {
      platform.stabilizeCharge = Math.max(0, platform.stabilizeCharge - dt * 0.25);
    }

    if (platform.stabilizeCharge >= 1) {
      platform.stabilizeCharge = 0;
      platform.stabilizedFlash = 1;
      platform.joltForce = 0;
      const bonusPts = 25 * combo;
      score += bonusPts;
      timeRemaining = Math.min(120, timeRemaining + 5);
      if (score > bestScore) bestScore = score;
      if (stability < MAX_STABILITY) stability += 1;

      const platY = Math.min(height - 74, centerY + gyro.radius + 78);
      spawnBurst(centerX + platform.xOffset, platY - 6, "#4ef2d2", 16, 140);
      floatingTexts.push({
        x: centerX + platform.xOffset,
        y: platY - 26,
        text: `STABILIZED! +${bonusPts}  +5s`,
        life: 1.25,
        maxLife: 1.25,
        color: "#4ef2d2",
      });
      playTone(540, 0.2, "sine", 0.08, 860);

      // Progress Level 1 stabilization objective (Phase 18)
      if (currentLevel === 1 && !level1Objective.completed) {
        level1Objective.stabilizations += 1;
        if (
          level1Objective.totalRotation >= level1Objective.rotationGoal &&
          level1Objective.stabilizations >= level1Objective.stabilizeGoal
        ) {
          level1Objective.completed = true;
          level1Objective.completeFlash = 3.0;
          score += 100;
          if (score > bestScore) bestScore = score;
          spawnBurst(centerX, centerY, "#ffd166", 28, 210);
          playTone(660, 0.35, "sine", 0.09, 990);

          // Advance to Level 2 (Phase 19 & 20)
          currentLevel = 2;
          const nextCfg = LEVELS[2];
          railNodes.length = 0;
          for (let i = 0; i < nextCfg.nodeCount; i++) {
            const isPos = i % 2 === 0;
            const railIndex = Math.floor(i / 2) % nextCfg.railCount;
            railNodes.push({
              angle: (i / nextCfg.nodeCount) * Math.PI * 2,
              vel: 0,
              railIndex,
              color: isPos ? "#4ef2d2" : "#ff6b8b",
              core: isPos ? "#e8fffb" : "#ffe4ec",
              symbol: isPos ? "+" : "−",
              repelFlash: 0,
            });
          }
          tideTimer = 1.5;
        }
      }
      updateHUD();
    }

    // Spawn orbs
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnEntity();
      const interval = Math.max(0.42, 1.15 - elapsed * 0.012);
      spawnTimer = interval;
    }

    // Update tide barriers that appear and disappear (Phase 16 & 17)
    const activeLevel = LEVELS[currentLevel] || LEVELS[1];
    if (activeLevel.tideBarriersEnabled) {
      tideTimer -= dt;
      if (tideTimer <= 0 && tideBarriers.length < 2) {
        const startAngle = Math.random() * Math.PI * 2;
        tideBarriers.push({
          angle: startAngle,
          halfSpan: 0.38 + Math.random() * 0.22,
          radiusOffset: 38 + Math.random() * 18,
          age: 0,
          duration: 5.5 + Math.random() * 2.5,
          alpha: 0,
          phase: Math.random() * Math.PI * 2,
        });
        tideTimer = Math.max(3.2, 6.0 - elapsed * 0.015) + Math.random() * 2.0;
      }
    }

    for (let i = tideBarriers.length - 1; i >= 0; i--) {
      const tb = tideBarriers[i];
      tb.age += dt;
      tb.phase += dt * 4.5;
      const fadeIn = 0.8;
      const fadeOut = 1.0;
      if (tb.age < fadeIn) {
        tb.alpha = tb.age / fadeIn;
      } else if (tb.age > tb.duration - fadeOut) {
        tb.alpha = Math.max(0, (tb.duration - tb.age) / fadeOut);
      } else {
        tb.alpha = 1;
      }
      if (tb.age >= tb.duration) {
        tideBarriers.splice(i, 1);
      }
    }

    // Update orbs & check collision with coral ring
    for (let i = orbs.length - 1; i >= 0; i--) {
      const orb = orbs[i];
      orb.dist -= orb.speed * dt;
      orb.wobble += dt * 4;

      // Check collision with active tide barriers (Phase 16)
      let blockedByTide = false;
      for (const tb of tideBarriers) {
        if (tb.alpha < 0.35) continue;
        const tbRadius = gyro.radius + tb.radiusOffset;
        if (Math.abs(orb.dist - tbRadius) < 12) {
          const angDiff = Math.abs(normalizeAngle(orb.angle - tb.angle));
          if (angDiff <= tb.halfSpan) {
            const hitX = centerX + Math.cos(orb.angle) * tbRadius;
            const hitY = centerY + Math.sin(orb.angle) * tbRadius;
            spawnBurst(hitX, hitY, "#7df9ff", 10, 110);
            playTone(orb.type === "pearl" ? 280 : 340, 0.1, "sine", 0.045, 190);
            orbs.splice(i, 1);
            blockedByTide = true;
            break;
          }
        }
      }
      if (blockedByTide) continue;

      if (orb.dist <= gyro.radius + orb.radius * 0.6) {
        const hitX = centerX + Math.cos(orb.angle) * gyro.radius;
        const hitY = centerY + Math.sin(orb.angle) * gyro.radius;
        const inGate = isInsideGate(orb.angle);

        if (orb.type === "pearl") {
          if (inGate) {
            // Caught a pearl!
            const points = 10 * combo;
            score += points;
            combo = Math.min(8, combo + 1);
            gyro.pulse = 1;
            if (score > bestScore) bestScore = score;
            spawnBurst(hitX, hitY, "#4ef2d2", 14, 150);
            playTone(460 + combo * 55, 0.16, "sine", 0.08, 720 + combo * 60);
          } else {
            // Bounced off coral shell
            combo = 1;
            spawnBurst(hitX, hitY, "#ff9f7f", 8, 90);
            playTone(210, 0.09, "triangle", 0.05, 160);
          }
        } else {
          // Urchin hazard
          if (inGate) {
            // Pierced the gyroscope
            stability -= 1;
            combo = 1;
            triggerShake(8, 0.25);
            spawnBurst(hitX, hitY, "#ff477e", 20, 180);
            playTone(150, 0.24, "sawtooth", 0.08, 65);
            if (stability <= 0) {
              orbs.splice(i, 1);
              updateHUD();
              gameOver();
              return;
            }
          } else {
            // Blocked cleanly with the coral arc!
            score += 5;
            if (score > bestScore) bestScore = score;
            spawnBurst(hitX, hitY, "#ffd166", 10, 115);
            playTone(300, 0.09, "square", 0.04, 420);
          }
        }

        orbs.splice(i, 1);
        updateHUD();
      }
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
    }

    // Update floating feedback texts (Phase 21)
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const ft = floatingTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        floatingTexts.splice(i, 1);
        continue;
      }
      ft.y -= 38 * dt;
    }
  }

  // Render helpers
  function getSeabedY(x, offset = 0) {
    return (
      height -
      34 +
      offset +
      Math.sin(x * 0.008) * 14 +
      Math.sin(x * 0.021 + 1.4) * 6
    );
  }

  function drawSeaPlant(plant, t) {
    const baseY = getSeabedY(plant.x, plant.isBack ? -18 : 8);
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    let prevX = plant.x;
    let prevY = baseY;
    const segLen = plant.height / plant.segments;

    for (let s = 1; s <= plant.segments; s++) {
      const ratio = s / plant.segments;
      const swayOffset = Math.sin(t * plant.speed + plant.phase + ratio * 2.2) * plant.sway * ratio;
      const nx = plant.x + swayOffset;
      const ny = baseY - s * segLen;

      ctx.strokeStyle = ratio > 0.72 ? plant.tipColor : plant.color;
      ctx.globalAlpha = plant.isBack ? 0.45 : 0.78;
      ctx.lineWidth = Math.max(1.5, plant.width * (1 - ratio * 0.65));
      ctx.beginPath();
      ctx.moveTo(prevX, prevY);
      ctx.lineTo(nx, ny);
      ctx.stroke();

      // Side leaf blades on middle segments
      if (s >= 2 && s < plant.segments) {
        const dir = s % 2 === 0 ? 1 : -1;
        ctx.fillStyle = plant.color;
        ctx.beginPath();
        ctx.ellipse(nx + dir * 7, ny, 9 * (1 - ratio * 0.35), 3.2, dir * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }

      prevX = nx;
      prevY = ny;
    }

    // Subtle bioluminescent tip glow
    ctx.globalAlpha = plant.isBack ? 0.25 : 0.55;
    const tipGlow = ctx.createRadialGradient(prevX, prevY, 0, prevX, prevY, 12);
    tipGlow.addColorStop(0, plant.tipColor);
    tipGlow.addColorStop(1, "transparent");
    ctx.fillStyle = tipGlow;
    ctx.beginPath();
    ctx.arc(prevX, prevY, 12, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawCoral(coral, t) {
    const baseY = getSeabedY(coral.x, coral.isBack ? -20 : 12);
    const pulse = 0.75 + Math.sin(t * 1.9 + coral.phase) * 0.25;
    const s = coral.scale;

    ctx.save();
    ctx.translate(coral.x, baseY);
    ctx.scale(s, s);
    ctx.globalAlpha = coral.isBack ? 0.55 : 0.92;

    // Soft glowing aura behind each coral
    const aura = ctx.createRadialGradient(0, -34, 4, 0, -34, 62);
    aura.addColorStop(0, coral.palette.glow);
    aura.addColorStop(1, "transparent");
    ctx.globalAlpha = (coral.isBack ? 0.35 : 0.65) * pulse;
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, -34, 62, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = coral.isBack ? 0.55 : 0.92;
    ctx.lineCap = "round";
    ctx.strokeStyle = coral.palette.base;
    ctx.fillStyle = coral.palette.base;

    if (coral.kind === "branch") {
      // Branching staghorn coral
      const drawBranch = (x1, y1, len, angle, depth, w) => {
        if (depth <= 0) return;
        const x2 = x1 + Math.cos(angle) * len;
        const y2 = y1 + Math.sin(angle) * len;
        ctx.lineWidth = w;
        ctx.strokeStyle = depth === 1 ? coral.palette.tip : coral.palette.base;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        drawBranch(x2, y2, len * 0.72, angle - 0.45, depth - 1, w * 0.68);
        drawBranch(x2, y2, len * 0.72, angle + 0.42, depth - 1, w * 0.68);
      };
      drawBranch(0, 6, 30, -Math.PI / 2, 3, 7);
    } else if (coral.kind === "fan") {
      // Glowing fan coral
      const fronds = 7;
      for (let i = 0; i < fronds; i++) {
        const a = -Math.PI + 0.35 + (i / (fronds - 1)) * (Math.PI - 0.7);
        const len = 36 + Math.sin(i * 1.1) * 14;
        const sway = Math.sin(t * 1.3 + coral.phase + i * 0.3) * 3;
        const ex = Math.cos(a) * len + sway;
        const ey = Math.sin(a) * len;
        ctx.lineWidth = 4.5;
        ctx.strokeStyle = coral.palette.base;
        ctx.beginPath();
        ctx.moveTo(0, 4);
        ctx.quadraticCurveTo(ex * 0.5, ey * 0.55 - 6, ex, ey);
        ctx.stroke();

        ctx.fillStyle = coral.palette.tip;
        ctx.beginPath();
        ctx.arc(ex, ey, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Tube anemone cluster
      const tubes = [
        { x: -16, h: 34, tilt: -0.18 },
        { x: -4, h: 48, tilt: -0.04 },
        { x: 10, h: 40, tilt: 0.1 },
        { x: 22, h: 28, tilt: 0.2 },
      ];
      for (const tb of tubes) {
        ctx.save();
        ctx.translate(tb.x, 6);
        ctx.rotate(tb.tilt + Math.sin(t * 1.6 + coral.phase) * 0.04);
        ctx.fillStyle = coral.palette.base;
        ctx.beginPath();
        ctx.roundRect(-6, -tb.h, 12, tb.h + 6, 6);
        ctx.fill();

        ctx.fillStyle = coral.palette.tip;
        ctx.beginPath();
        ctx.ellipse(0, -tb.h, 6.5, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.restore();
  }

  function drawReefRidge(offsetY, amp, freq, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width + 24; x += 24) {
      const y = height - offsetY + Math.sin(x * freq) * amp + Math.cos(x * freq * 2.1 + 1.2) * (amp * 0.38);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();
  }

  function drawBackground() {
    const t = performance.now() * 0.001;

    // Rich blue underwater ocean gradient
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, "#0b5e8a");
    grad.addColorStop(0.28, "#084469");
    grad.addColorStop(0.68, "#05263d");
    grad.addColorStop(1, "#021320");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Shimmering surface light glow at top center
    const surfaceGlow = ctx.createRadialGradient(width * 0.5, -height * 0.15, 20, width * 0.5, 0, width * 0.65);
    surfaceGlow.addColorStop(0, "rgba(110, 240, 255, 0.32)");
    surfaceGlow.addColorStop(0.45, "rgba(32, 165, 205, 0.12)");
    surfaceGlow.addColorStop(1, "transparent");
    ctx.fillStyle = surfaceGlow;
    ctx.fillRect(0, 0, width, height * 0.6);

    // Animated caustic sunbeams / god rays
    ctx.save();
    for (let i = 0; i < 6; i++) {
      const sway = Math.sin(t * 0.35 + i * 1.35) * 48;
      const x = width * (0.08 + i * 0.17) + sway;
      const rayWidth = 55 + (i % 2) * 35;
      const rayGrad = ctx.createLinearGradient(x, 0, x + 90, height * 0.88);
      rayGrad.addColorStop(0, "rgba(130, 248, 255, 0.11)");
      rayGrad.addColorStop(0.55, "rgba(78, 220, 240, 0.04)");
      rayGrad.addColorStop(1, "transparent");
      ctx.fillStyle = rayGrad;
      ctx.beginPath();
      ctx.moveTo(x - rayWidth * 0.5, 0);
      ctx.lineTo(x + rayWidth * 0.5, 0);
      ctx.lineTo(x + rayWidth * 1.85, height * 0.9);
      ctx.lineTo(x - rayWidth * 0.2, height * 0.9);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Distant reef silhouettes (layered depth)
    drawReefRidge(118, 26, 0.0045, "rgba(6, 46, 68, 0.65)");
    drawReefRidge(76, 20, 0.007, "rgba(5, 36, 54, 0.82)");

    // Back layer sea plants & corals
    for (const plant of seaPlants) {
      if (plant.isBack) drawSeaPlant(plant, t);
    }
    for (const coral of corals) {
      if (coral.isBack) drawCoral(coral, t);
    }

    // Foreground sandy reef floor
    drawReefRidge(36, 12, 0.009, "#09364a");
    drawReefRidge(22, 8, 0.015, "#0d465c");

    // Foreground sea plants & glowing corals
    for (const plant of seaPlants) {
      if (!plant.isBack) drawSeaPlant(plant, t);
    }
    for (const coral of corals) {
      if (!coral.isBack) drawCoral(coral, t);
    }

    // Floating bioluminescent plankton motes
    for (const m of motes) {
      const alpha = 0.25 + (Math.sin(m.phase) * 0.5 + 0.5) * 0.5;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Rising ambient bubbles with subtle specular highlight
    for (const b of bubbles) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(190, 250, 255, ${b.alpha * 0.7})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(220, 255, 255, ${b.alpha * 1.15})`;
      ctx.lineWidth = 0.8;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(b.x - b.r * 0.3, b.y - b.r * 0.3, Math.max(0.6, b.r * 0.24), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${b.alpha * 1.5})`;
      ctx.fill();
    }
  }

  function drawGyroscope() {
    const r = gyro.radius;

    ctx.save();
    ctx.translate(centerX, centerY);

    // Outer ambient glow
    const glow = ctx.createRadialGradient(0, 0, r * 0.25, 0, 0, r * 1.45);
    glow.addColorStop(0, `rgba(78, 242, 210, ${0.14 + gyro.pulse * 0.18})`);
    glow.addColorStop(0.6, "rgba(255, 107, 107, 0.05)");
    glow.addColorStop(1, "transparent");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2);
    ctx.fill();

    // Inner counter-rotating gyroscope ring (Ring 2)
    const innerR = r * 0.62;
    ctx.save();
    ctx.rotate(gyro.innerAngle);
    ctx.strokeStyle = "#4ef2d2";
    ctx.lineWidth = 6;
    ctx.shadowColor = "rgba(78, 242, 210, 0.55)";
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(0, 0, innerR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Fine brass accent ring inside Ring 2
    ctx.strokeStyle = "rgba(255, 209, 102, 0.72)";
    ctx.lineWidth = 2;
    ctx.setLineDash([14, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, innerR - 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Pivot nodes on the inner gimbal ring
    ctx.fillStyle = "#ffd166";
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * innerR, Math.sin(a) * innerR, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Circular rail track(s) inside Ring 2 where energy nodes glide (Phase 14 & 19)
    const activeLvl = LEVELS[currentLevel] || LEVELS[1];
    const railRadii = activeLvl.railCount > 1 ? [innerR * 0.56, innerR * 0.82] : [innerR * 0.68];
    const nodePulse = 1 + Math.sin(performance.now() * 0.006) * 0.14;

    for (const nodeOrbit of railRadii) {
      // Rail groove background
      ctx.strokeStyle = "rgba(8, 41, 59, 0.85)";
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(0, 0, nodeOrbit, 0, Math.PI * 2);
      ctx.stroke();

      // Dual metallic rail edges
      ctx.strokeStyle = "rgba(130, 248, 255, 0.45)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, nodeOrbit - 3.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, nodeOrbit + 3.5, 0, Math.PI * 2);
      ctx.stroke();

      // Small rail tie brackets
      ctx.strokeStyle = "rgba(255, 209, 102, 0.5)";
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 8; i++) {
        const ta = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ta) * (nodeOrbit - 4.5), Math.sin(ta) * (nodeOrbit - 4.5));
        ctx.lineTo(Math.cos(ta) * (nodeOrbit + 4.5), Math.sin(ta) * (nodeOrbit + 4.5));
        ctx.stroke();
      }
    }

    // Glowing energy nodes sliding along their assigned rail
    for (const node of railNodes) {
      const nodeOrbit = railRadii[node.railIndex || 0] || railRadii[0];
      const nx = Math.cos(node.angle) * nodeOrbit;
      const ny = Math.sin(node.angle) * nodeOrbit;

      // Subtle motion trail arc along the rail when moving
      if (Math.abs(node.vel) > 0.15) {
        const trailLen = Math.max(-0.8, Math.min(0.8, -node.vel * 0.18));
        ctx.strokeStyle = node.color;
        ctx.globalAlpha = Math.min(0.6, Math.abs(node.vel) * 0.15);
        ctx.lineWidth = 4;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(0, 0, nodeOrbit, node.angle, node.angle + trailLen, trailLen < 0);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Outer energy halo
      const haloRadius = (node.repelFlash > 0 ? 24 : 18) * nodePulse;
      const nHalo = ctx.createRadialGradient(nx, ny, 2, nx, ny, haloRadius);
      nHalo.addColorStop(0, node.repelFlash > 0.2 ? "#ffffff" : node.color);
      nHalo.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = nHalo;
      ctx.beginPath();
      ctx.arc(nx, ny, haloRadius, 0, Math.PI * 2);
      ctx.fill();

      // Glowing node core
      const nCore = ctx.createRadialGradient(nx - 2, ny - 2, 1, nx, ny, 8.5);
      nCore.addColorStop(0, node.core);
      nCore.addColorStop(0.55, node.color);
      nCore.addColorStop(1, node.color);
      ctx.fillStyle = nCore;
      ctx.beginPath();
      ctx.arc(nx, ny, 8.5, 0, Math.PI * 2);
      ctx.fill();

      // Charge sign indicator
      ctx.fillStyle = "#041926";
      ctx.font = "bold 11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(node.symbol, nx, ny + 0.5);
    }
    ctx.restore();

    // Central rotating mechanism (4-spoke coral-brass hub)
    ctx.save();
    ctx.rotate(-gyro.innerAngle * 1.8);
    ctx.strokeStyle = "rgba(255, 209, 102, 0.85)";
    ctx.lineWidth = 3.5;
    ctx.lineCap = "round";
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 14, Math.sin(a) * 14);
      ctx.lineTo(Math.cos(a) * (innerR - 9), Math.sin(a) * (innerR - 9));
      ctx.stroke();
    }
    // Mechanism rotor ring
    ctx.strokeStyle = "#ff9f7f";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Central bioluminescent core
    const coreR = 16 + gyro.pulse * 6;
    const coreGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, coreR);
    coreGrad.addColorStop(0, "#ffffff");
    coreGrad.addColorStop(0.5, "#4ef2d2");
    coreGrad.addColorStop(1, "rgba(78, 242, 210, 0)");
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(0, 0, coreR, 0, Math.PI * 2);
    ctx.fill();

    // Solid Coral Shield Arcs (leaving 2 opposite open gates)
    ctx.rotate(gyro.angle);
    const g = gyro.gateHalfWidth;

    const arcs = [
      [g, Math.PI - g],
      [Math.PI + g, Math.PI * 2 - g],
    ];

    // Shield glow
    ctx.lineCap = "round";
    ctx.lineWidth = gyro.thickness;
    ctx.shadowColor = "#ff6b6b";
    ctx.shadowBlur = 14;
    ctx.strokeStyle = "#ff6b6b";
    for (const [start, end] of arcs) {
      ctx.beginPath();
      ctx.arc(0, 0, r, start, end);
      ctx.stroke();
    }

    // Inner highlight on coral arcs
    ctx.shadowBlur = 0;
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#ffc2b4";
    for (const [start, end] of arcs) {
      ctx.beginPath();
      ctx.arc(0, 0, r, start + 0.05, end - 0.05);
      ctx.stroke();
    }

    // Open gate indicator arcs
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(78, 242, 210, 0.7)";
    ctx.setLineDash([5, 6]);
    for (const gateCenter of [0, Math.PI]) {
      ctx.beginPath();
      ctx.arc(0, 0, r, gateCenter - g + 0.08, gateCenter + g - 0.08);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    ctx.restore();
  }

  function drawOrbs() {
    for (const orb of orbs) {
      const x = centerX + Math.cos(orb.angle) * orb.dist;
      const y = centerY + Math.sin(orb.angle) * orb.dist;

      ctx.save();
      ctx.translate(x, y);

      if (orb.type === "pearl") {
        const g = ctx.createRadialGradient(-2, -2, 1, 0, 0, orb.radius * 1.4);
        g.addColorStop(0, "#ffffff");
        g.addColorStop(0.55, "#4ef2d2");
        g.addColorStop(1, "rgba(78, 242, 210, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, orb.radius * 1.4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#e8fffb";
        ctx.beginPath();
        ctx.arc(0, 0, orb.radius * 0.65, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Dark Sea Urchin hazard
        ctx.rotate(orb.wobble * 0.4);
        ctx.fillStyle = "#ff477e";
        const spikes = 8;
        ctx.beginPath();
        for (let i = 0; i < spikes * 2; i++) {
          const rad = i % 2 === 0 ? orb.radius * 1.25 : orb.radius * 0.62;
          const a = (i / (spikes * 2)) * Math.PI * 2;
          const sx = Math.cos(a) * rad;
          const sy = Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = "#2b0920";
        ctx.beginPath();
        ctx.arc(0, 0, orb.radius * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  function drawParticles() {
    for (const p of particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawTiltingPlatform() {
    const platW = Math.min(340, width * 0.44);
    const platH = 16;
    const platX = centerX + platform.xOffset;
    const platY = Math.min(height - 74, centerY + gyro.radius + 78);
    const tilt = platform.tilt;

    ctx.save();
    ctx.translate(platX, platY);

    // Fulcrum pedestal connecting down to the reef floor
    const pedGrad = ctx.createLinearGradient(0, 0, 0, height - platY);
    pedGrad.addColorStop(0, "rgba(255, 209, 102, 0.55)");
    pedGrad.addColorStop(1, "rgba(10, 54, 74, 0.2)");
    ctx.strokeStyle = pedGrad;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(0, height - platY);
    ctx.stroke();

    // Rotate the tilting platform itself
    ctx.rotate(tilt);

    // Soft aqua underside glow
    const glow = ctx.createRadialGradient(0, 0, 12, 0, 0, platW * 0.58);
    glow.addColorStop(0, "rgba(78, 242, 210, 0.22)");
    glow.addColorStop(1, "rgba(78, 242, 210, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(0, 0, platW * 0.58, 34, 0, 0, Math.PI * 2);
    ctx.fill();

    // Main coral-slate platform beam
    const beamGrad = ctx.createLinearGradient(0, -platH / 2, 0, platH / 2);
    beamGrad.addColorStop(
      0,
      platform.joltFlash > 0.2 ? "#ff7b6b" : platform.stabilizedFlash > 0.2 ? "#4ef2d2" : "#1d6f8a"
    );
    beamGrad.addColorStop(0.5, "#0f4c66");
    beamGrad.addColorStop(1, "#08293b");
    ctx.fillStyle = beamGrad;
    ctx.strokeStyle = platform.joltFlash > 0.2 ? "#ff9f68" : "#4ef2d2";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-platW / 2, -platH / 2, platW, platH, 8);
    ctx.fill();
    ctx.stroke();

    // Glowing balance strip on top
    ctx.strokeStyle = "rgba(78, 242, 210, 0.9)";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-platW * 0.4, -platH / 2 + 2);
    ctx.lineTo(platW * 0.4, -platH / 2 + 2);
    ctx.stroke();

    // Stabilization charge bar beneath the platform
    if (platform.stabilizeCharge > 0.02) {
      const barW = platW * 0.65;
      ctx.fillStyle = "rgba(8, 41, 59, 0.7)";
      ctx.beginPath();
      ctx.roundRect(-barW / 2, platH / 2 + 6, barW, 5, 3);
      ctx.fill();

      ctx.fillStyle = platform.stabilizedFlash > 0.2 ? "#e8fffb" : "#4ef2d2";
      ctx.beginPath();
      ctx.roundRect(-barW / 2, platH / 2 + 6, barW * platform.stabilizeCharge, 5, 3);
      ctx.fill();
    }

    // Sliding balance indicator node driven by platform tilt
    const indicatorX = Math.max(-platW * 0.36, Math.min(platW * 0.36, Math.sin(tilt) * platW * 0.72));
    const balanced = Math.abs(tilt) < 0.08;
    ctx.fillStyle = balanced ? "#4ef2d2" : "#ffd166";
    ctx.shadowColor = balanced ? "#4ef2d2" : "#ff9f68";
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(indicatorX, -platH / 2 + 2, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Brass end caps
    ctx.fillStyle = "#ffd166";
    ctx.beginPath();
    ctx.arc(-platW / 2 + 8, 0, 5, 0, Math.PI * 2);
    ctx.arc(platW / 2 - 8, 0, 5, 0, Math.PI * 2);
    ctx.fill();

    // Central pivot hinge
    ctx.fillStyle = "#ff9f7f";
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffd166";
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawTideBarriers() {
    for (const tb of tideBarriers) {
      const r = gyro.radius + tb.radiusOffset;
      const start = tb.angle - tb.halfSpan;
      const end = tb.angle + tb.halfSpan;

      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.globalAlpha = tb.alpha;
      ctx.lineCap = "round";

      // Soft outer water-wall glow
      ctx.strokeStyle = "rgba(80, 225, 255, 0.35)";
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(0, 0, r, start, end);
      ctx.stroke();

      // Core shimmering tide barrier arc
      ctx.strokeStyle = "#7df9ff";
      ctx.lineWidth = 5;
      ctx.shadowColor = "rgba(125, 249, 255, 0.85)";
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(0, 0, r, start, end);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Animated dashed foam crest
      ctx.strokeStyle = "rgba(232, 255, 255, 0.85)";
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 10]);
      ctx.lineDashOffset = -tb.phase * 8;
      ctx.beginPath();
      ctx.arc(0, 0, r, start + 0.04, end - 0.04);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.restore();
    }
  }

  function drawLevel1Objective() {
    if (mode !== "playing" || currentLevel !== 1) return;
    if (level1Objective.completed && level1Objective.completeFlash <= 0) return;

    const rotDone = level1Objective.totalRotation >= level1Objective.rotationGoal;
    const stabCount = Math.min(level1Objective.stabilizations, level1Objective.stabilizeGoal);
    const stabDone = stabCount >= level1Objective.stabilizeGoal;

    const boxW = 290;
    const boxH = level1Objective.completed ? 40 : 54;
    const bx = centerX - boxW / 2;
    const by = 78;

    ctx.save();
    ctx.fillStyle = "rgba(4, 25, 38, 0.72)";
    ctx.strokeStyle = level1Objective.completed ? "#ffd166" : "rgba(78, 242, 210, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 10);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (level1Objective.completed) {
      ctx.fillStyle = "#ffd166";
      ctx.font = "bold 13px system-ui, sans-serif";
      ctx.fillText("★ LEVEL 1 COMPLETE! +100", centerX, by + boxH / 2);
    } else {
      ctx.font = "600 12px system-ui, sans-serif";
      ctx.fillStyle = rotDone ? "#4ef2d2" : "#d8f3ff";
      ctx.fillText(
        `${rotDone ? "✓" : "○"} Rotate rings`,
        centerX,
        by + 18
      );
      ctx.fillStyle = stabDone ? "#4ef2d2" : "#d8f3ff";
      ctx.fillText(
        `${stabDone ? "✓" : "○"} Stabilize platform vs jolts (${stabCount}/${level1Objective.stabilizeGoal})`,
        centerX,
        by + 37
      );
    }
    ctx.restore();
  }

  function drawLevel2Challenge() {
    if (mode !== "playing" || currentLevel !== 2) return;
    const boxW = 310;
    const boxH = 52;
    const bx = centerX - boxW / 2;
    const by = 78;
    const warn = level2Challenge.violationFlash > 0;

    ctx.save();
    ctx.fillStyle = warn ? "rgba(85, 18, 36, 0.82)" : "rgba(4, 25, 38, 0.72)";
    ctx.strokeStyle = warn ? "#ff6b8b" : "rgba(125, 249, 255, 0.55)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 10);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "600 12px system-ui, sans-serif";
    ctx.fillStyle = "#7df9ff";
    ctx.fillText("Level 2 · Tide Barriers Active", centerX, by + 17);
    ctx.fillStyle = warn ? "#ffb3c6" : "#d8f3ff";
    ctx.fillText(
      warn ? "⚠ Keep identical charges apart on same rail!" : "Keep identical charges separated on each rail",
      centerX,
      by + 36
    );
    ctx.restore();
  }

  function drawTimerAndFeedback() {
    if (mode !== "playing") return;

    // Countdown timer pill (Phase 21)
    const secs = Math.ceil(timeRemaining);
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    const label = `${m}:${String(s).padStart(2, "0")}`;
    const urgent = timeRemaining <= 15;

    ctx.save();
    ctx.fillStyle = urgent ? "rgba(85, 18, 36, 0.8)" : "rgba(4, 25, 38, 0.72)";
    ctx.strokeStyle = urgent ? "#ff6b8b" : "rgba(78, 242, 210, 0.5)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(centerX - 44, 18, 88, 32, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = urgent ? "#ffb3c6" : "#e8fffb";
    ctx.font = "bold 15px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, centerX, 34);

    // Floating stabilization feedback popups
    for (const ft of floatingTexts) {
      const alpha = Math.max(0, ft.life / ft.maxLife);
      ctx.globalAlpha = alpha;
      ctx.font = "bold 14px system-ui, sans-serif";
      ctx.fillStyle = ft.color;
      ctx.shadowColor = ft.color;
      ctx.shadowBlur = 8;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  }

  function render() {
    ctx.save();
    if (shakeTime > 0) {
      const ox = (Math.random() - 0.5) * shakeMagnitude * 2;
      const oy = (Math.random() - 0.5) * shakeMagnitude * 2;
      ctx.translate(ox, oy);
    }

    drawBackground();
    drawOrbs();
    drawTideBarriers();
    drawTiltingPlatform();
    drawGyroscope();
    drawParticles();
    drawLevel1Objective();
    drawLevel2Challenge();
    drawTimerAndFeedback();

    ctx.restore();
  }

  // Main animation loop
  let lastTime = 0;
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000 || 0);
    lastTime = now;

    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // Event listeners
  window.addEventListener("resize", resize);

  window.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
      if (e.key === "ArrowLeft") e.preventDefault();
      keys.left = true;
    }
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
      if (e.key === "ArrowRight") e.preventDefault();
      keys.right = true;
    }
    if (e.key === "p" || e.key === "P" || e.key === "Escape") {
      if (mode === "playing" || mode === "paused") togglePause();
    }
    if (e.key === " " && mode === "menu") {
      e.preventDefault();
      startGame();
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.left = false;
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.right = false;
  });

  function updatePointer(clientX, clientY) {
    pointerActive = true;
    pointerAngle = Math.atan2(clientY - centerY, clientX - centerX);
  }

  canvas.addEventListener("pointermove", (e) => {
    if (mode === "playing") updatePointer(e.clientX, e.clientY);
  });

  canvas.addEventListener("pointerdown", (e) => {
    if (mode === "playing") updatePointer(e.clientX, e.clientY);
  });

  canvas.addEventListener("pointerleave", () => {
    pointerActive = false;
  });

  // Mouse wheel smoothly imparts angular velocity to the gyroscope rings
  canvas.addEventListener(
    "wheel",
    (e) => {
      if (mode !== "playing") return;
    if (level2Challenge.violationFlash > 0) {
      level2Challenge.violationFlash = Math.max(0, level2Challenge.violationFlash - dt);
    }
      e.preventDefault();
      pointerActive = false;
      const impulse = Math.sign(e.deltaY) * 2.2;
      gyro.angularVel = Math.max(-7.0, Math.min(7.0, gyro.angularVel + impulse));
    },
    { passive: false }
  );

  startBtn.addEventListener("click", startGame);
  resumeBtn.addEventListener("click", () => setMode("playing"));
  restartPauseBtn.addEventListener("click", startGame);
  restartBtn.addEventListener("click", startGame);
  menuGameoverBtn.addEventListener("click", goToMenu);
  restartVictoryBtn.addEventListener("click", startGame);
  menuVictoryBtn.addEventListener("click", goToMenu);
  pauseBtn.addEventListener("click", togglePause);

  muteBtn.addEventListener("click", () => {
    muted = !muted;
    muteBtn.textContent = muted ? "🔇" : "🔊";
  });

  // Boot
  resize();
  updateHUD();
  setMode("menu");
  requestAnimationFrame(loop);
})();
