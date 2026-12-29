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

  const finalScoreEl = document.getElementById("final-score");
  const finalBestEl = document.getElementById("final-best");

  const startBtn = document.getElementById("start-btn");
  const resumeBtn = document.getElementById("resume-btn");
  const restartPauseBtn = document.getElementById("restart-pause-btn");
  const restartBtn = document.getElementById("restart-btn");
  const pauseBtn = document.getElementById("pause-btn");
  const muteBtn = document.getElementById("mute-btn");

  const STORAGE_KEY = "coral_gyroscope_best_v1";
  const MAX_STABILITY = 4;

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
  let spawnTimer = 0;
  let shakeTime = 0;
  let shakeMagnitude = 0;
  let muted = false;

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
    radius: 105,
    thickness: 14,
    // 2 opposite glowing open gates (in radians)
    gateHalfWidth: 0.42, // ~48 deg total per gate
    pulse: 0,
  };

  // Entities
  let orbs = [];
  let particles = [];
  let bubbles = [];

  function initBubbles() {
    bubbles = [];
    const count = 36;
    for (let i = 0; i < count; i++) {
      bubbles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 1.5 + Math.random() * 4.5,
        speed: 14 + Math.random() * 28,
        drift: Math.random() * Math.PI * 2,
        alpha: 0.1 + Math.random() * 0.28,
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

    if (bubbles.length === 0) {
      initBubbles();
    }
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
    spawnTimer = 0.6;
    orbs = [];
    particles = [];
    gyro.angle = -Math.PI / 2;
    gyro.angularVel = 0;
    gyro.pulse = 0;
    updateHUD();
  }

  function setMode(nextMode) {
    mode = nextMode;
    menuOverlay.classList.toggle("hidden", mode !== "menu");
    pauseOverlay.classList.toggle("hidden", mode !== "paused");
    gameoverOverlay.classList.toggle("hidden", mode !== "gameover");
    hud.classList.toggle("hidden", mode === "menu");
    pauseBtn.textContent = mode === "paused" ? "▶" : "⏸";
  }

  function startGame() {
    ensureAudio();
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

    // Idle spin on menu
    if (mode === "menu") {
      gyro.angle += dt * 0.45;
      gyro.innerAngle -= dt * 0.8;
      return;
    }

    if (mode !== "playing") return;

    elapsed += dt;
    gyro.innerAngle -= dt * (1.2 + combo * 0.08);
    gyro.pulse = Math.max(0, gyro.pulse - dt * 2.5);

    if (shakeTime > 0) {
      shakeTime = Math.max(0, shakeTime - dt);
    }

    // Rotation controls
    const accel = 16;
    if (keys.left) gyro.angularVel -= accel * dt;
    if (keys.right) gyro.angularVel += accel * dt;

    if (pointerActive && !keys.left && !keys.right) {
      const diff = normalizeAngle(pointerAngle - gyro.angle);
      gyro.angle += diff * Math.min(1, dt * 11);
      gyro.angularVel *= 0.8;
    } else {
      gyro.angularVel *= Math.pow(0.08, dt);
      gyro.angle = normalizeAngle(gyro.angle + gyro.angularVel * dt);
    }

    // Spawn orbs
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnEntity();
      const interval = Math.max(0.42, 1.15 - elapsed * 0.012);
      spawnTimer = interval;
    }

    // Update orbs & check collision with coral ring
    for (let i = orbs.length - 1; i >= 0; i--) {
      const orb = orbs[i];
      orb.dist -= orb.speed * dt;
      orb.wobble += dt * 4;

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
  }

  // Render helpers
  function drawBackground() {
    const grad = ctx.createRadialGradient(centerX, centerY * 0.45, 20, centerX, centerY, Math.max(width, height) * 0.78);
    grad.addColorStop(0, "#0d4a63");
    grad.addColorStop(0.55, "#062738");
    grad.addColorStop(1, "#03131e");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle caustic light shafts
    ctx.save();
    ctx.globalAlpha = 0.06;
    for (let i = 0; i < 4; i++) {
      const sway = Math.sin(performance.now() * 0.0004 + i * 1.6) * 40;
      const x = width * (0.2 + i * 0.22) + sway;
      const rayGrad = ctx.createLinearGradient(x, 0, x + 80, height);
      rayGrad.addColorStop(0, "#7df9e5");
      rayGrad.addColorStop(1, "transparent");
      ctx.fillStyle = rayGrad;
      ctx.beginPath();
      ctx.moveTo(x - 45, 0);
      ctx.lineTo(x + 45, 0);
      ctx.lineTo(x + 150, height);
      ctx.lineTo(x - 10, height);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Rising ambient bubbles
    for (const b of bubbles) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(190, 250, 248, ${b.alpha})`;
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

    // Inner counter-rotating gyroscope ring
    ctx.save();
    ctx.rotate(gyro.innerAngle);
    ctx.strokeStyle = "rgba(120, 232, 224, 0.35)";
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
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

  function render() {
    ctx.save();
    if (shakeTime > 0) {
      const ox = (Math.random() - 0.5) * shakeMagnitude * 2;
      const oy = (Math.random() - 0.5) * shakeMagnitude * 2;
      ctx.translate(ox, oy);
    }

    drawBackground();
    drawOrbs();
    drawGyroscope();
    drawParticles();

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
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.left = true;
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.right = true;
    if (e.key === "p" || e.key === "P" || e.key === "Escape") {
      if (mode === "playing" || mode === "paused") togglePause();
    }
    if (e.key === " " && mode === "menu") startGame();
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

  startBtn.addEventListener("click", startGame);
  resumeBtn.addEventListener("click", () => setMode("playing"));
  restartPauseBtn.addEventListener("click", startGame);
  restartBtn.addEventListener("click", startGame);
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
