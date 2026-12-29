(() => {
  "use strict";

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  // UI elements
  const hud = document.getElementById("hud");
  const hudScore = document.getElementById("hud-score");
  const hudCombo = document.getElementById("hud-combo");
  const hudHullBar = document.getElementById("hud-hull-bar");
  const hudPulseBar = document.getElementById("hud-pulse-bar");
  const overlayMenu = document.getElementById("overlay-menu");
  const overlayPause = document.getElementById("overlay-pause");
  const overlayGameOver = document.getElementById("overlay-gameover");
  const finalScore = document.getElementById("final-score");
  const finalBest = document.getElementById("final-best");

  const btnStart = document.getElementById("btn-start");
  const btnPause = document.getElementById("btn-pause");
  const btnResume = document.getElementById("btn-resume");
  const btnRestartPause = document.getElementById("btn-restart-pause");
  const btnRestart = document.getElementById("btn-restart");

  const BEST_KEY = "coral_gyroscope_best_v1";

  const state = {
    mode: "menu", // menu | playing | paused | gameover
    width: 1280,
    height: 720,
    time: 0,
    score: 0,
    best: Number(localStorage.getItem(BEST_KEY) || 0),
    combo: 1,
    comboTimer: 0,
    shake: 0,
    pearlTimer: 0,
    mineTimer: 0,
  };

  const keys = Object.create(null);

  const player = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    radius: 26,
    heading: -Math.PI / 2,
    outerAngle: 0,
    innerAngle: 0,
    hull: 100,
    maxHull: 100,
    pulseCharge: 100,
    pulseCooldown: 0,
    pulseActive: 0,
    invuln: 0,
  };

  let pearls = [];
  let mines = [];
  let particles = [];
  let bubbles = [];
  let corals = [];
  let shockwaves = [];

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.width = window.innerWidth;
    state.height = window.innerHeight;
    canvas.width = Math.floor(state.width * dpr);
    canvas.height = Math.floor(state.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildReefSilhouettes();
  }

  function buildReefSilhouettes() {
    corals = [];
    const count = Math.ceil(state.width / 110) + 2;
    for (let i = 0; i < count; i++) {
      corals.push({
        x: i * 110 + (Math.random() * 40 - 20),
        height: 70 + Math.random() * 140,
        width: 36 + Math.random() * 54,
        hue: i % 2 === 0 ? "#0a364a" : "#0d4257",
        swayOffset: Math.random() * Math.PI * 2,
      });
    }
  }

  function seedBubbles() {
    bubbles = [];
    for (let i = 0; i < 42; i++) {
      bubbles.push({
        x: Math.random() * state.width,
        y: Math.random() * state.height,
        r: 1.5 + Math.random() * 4.5,
        speed: 18 + Math.random() * 42,
        wobble: Math.random() * Math.PI * 2,
        alpha: 0.14 + Math.random() * 0.34,
      });
    }
  }

  function resetGame() {
    state.score = 0;
    state.combo = 1;
    state.comboTimer = 0;
    state.shake = 0;
    state.pearlTimer = 0.6;
    state.mineTimer = 1.4;

    player.x = state.width * 0.5;
    player.y = state.height * 0.55;
    player.vx = 0;
    player.vy = 0;
    player.heading = -Math.PI / 2;
    player.outerAngle = 0;
    player.innerAngle = 0;
    player.hull = player.maxHull;
    player.pulseCharge = 100;
    player.pulseCooldown = 0;
    player.pulseActive = 0;
    player.invuln = 0;

    pearls = [];
    mines = [];
    particles = [];
    shockwaves = [];

    for (let i = 0; i < 4; i++) {
      spawnPearl();
    }
    updateHud();
  }

  function setMode(mode) {
    state.mode = mode;
    overlayMenu.classList.toggle("hidden", mode !== "menu");
    overlayPause.classList.toggle("hidden", mode !== "paused");
    overlayGameOver.classList.toggle("hidden", mode !== "gameover");
    hud.classList.toggle("hidden", mode === "menu");
  }

  function startGame() {
    resetGame();
    setMode("playing");
  }

  function togglePause() {
    if (state.mode === "playing") {
      setMode("paused");
    } else if (state.mode === "paused") {
      setMode("playing");
    }
  }

  function triggerGameOver() {
    if (state.score > state.best) {
      state.best = state.score;
      localStorage.setItem(BEST_KEY, String(state.best));
    }
    finalScore.textContent = String(state.score);
    finalBest.textContent = String(state.best);
    setMode("gameover");
  }

  function spawnPearl() {
    const pad = 56;
    let x = pad + Math.random() * Math.max(10, state.width - pad * 2);
    let y = pad + 40 + Math.random() * Math.max(10, state.height - pad * 2 - 40);
    // Keep away from immediate player overlap
    if (Math.hypot(x - player.x, y - player.y) < 110) {
      x = (player.x + state.width * 0.4) % (state.width - pad * 2) + pad;
    }
    pearls.push({
      x,
      y,
      r: 12,
      life: 11,
      phase: Math.random() * Math.PI * 2,
      driftX: (Math.random() - 0.5) * 18,
      driftY: (Math.random() - 0.5) * 14,
    });
  }

  function spawnMine() {
    const edge = Math.floor(Math.random() * 4);
    const margin = 40;
    let x = 0;
    let y = 0;
    if (edge === 0) {
      x = -margin;
      y = Math.random() * state.height;
    } else if (edge === 1) {
      x = state.width + margin;
      y = Math.random() * state.height;
    } else if (edge === 2) {
      x = Math.random() * state.width;
      y = -margin;
    } else {
      x = Math.random() * state.width;
      y = state.height + margin;
    }

    const angle = Math.atan2(player.y - y, player.x - x) + (Math.random() - 0.5) * 0.45;
    const speed = 78 + Math.random() * 58 + Math.min(state.score * 0.12, 85);

    mines.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r: 16 + Math.random() * 6,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 2.4,
    });
  }

  function emitParticles(x, y, color, count, speed = 140) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random() * 0.8);
      particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        r: 2 + Math.random() * 3.5,
        life: 0.45 + Math.random() * 0.45,
        maxLife: 0.9,
        color,
      });
    }
  }

  function triggerPulse() {
    if (state.mode !== "playing") return;
    if (player.pulseCharge < 100 || player.pulseCooldown > 0) return;

    player.pulseCharge = 0;
    player.pulseCooldown = 0.35;
    player.pulseActive = 0.35;
    state.shake = Math.max(state.shake, 7);

    const pulseRadius = 190;
    shockwaves.push({
      x: player.x,
      y: player.y,
      r: 24,
      maxR: pulseRadius,
      alpha: 0.95,
    });

    emitParticles(player.x, player.y, "#38e4c8", 22, 220);

    // Repel or shatter nearby mines
    for (let i = mines.length - 1; i >= 0; i--) {
      const m = mines[i];
      const dx = m.x - player.x;
      const dy = m.y - player.y;
      const dist = Math.hypot(dx, dy);
      if (dist < pulseRadius) {
        emitParticles(m.x, m.y, "#ff7b6b", 12, 160);
        mines.splice(i, 1);
        state.score += 15;
      }
    }
  }

  function updateHud() {
    hudScore.textContent = String(state.score);
    hudCombo.textContent = `x${state.combo}`;
    hudHullBar.style.width = `${Math.max(0, (player.hull / player.maxHull) * 100)}%`;
    hudPulseBar.style.width = `${Math.min(100, player.pulseCharge)}%`;
  }

  function update(dt) {
    state.time += dt;

    // Ambient bubbles always animate
    for (const b of bubbles) {
      b.y -= b.speed * dt;
      b.x += Math.sin(state.time * 1.4 + b.wobble) * 14 * dt;
      if (b.y < -12) {
        b.y = state.height + 12;
        b.x = Math.random() * state.width;
      }
    }

    if (state.mode === "menu") {
      player.x = state.width * 0.5;
      player.y = state.height * 0.52 + Math.sin(state.time * 1.6) * 12;
      player.outerAngle += dt * 1.1;
      player.innerAngle -= dt * 1.9;
      return;
    }

    if (state.mode !== "playing") return;

    // Player movement
    let ax = 0;
    let ay = 0;
    if (keys.ArrowLeft || keys.KeyA) ax -= 1;
    if (keys.ArrowRight || keys.KeyD) ax += 1;
    if (keys.ArrowUp || keys.KeyW) ay -= 1;
    if (keys.ArrowDown || keys.KeyS) ay += 1;

    if (ax !== 0 || ay !== 0) {
      const len = Math.hypot(ax, ay);
      ax /= len;
      ay /= len;
      const accel = 980;
      player.vx += ax * accel * dt;
      player.vy += ay * accel * dt;
      player.heading = Math.atan2(ay, ax);
    }

    // Water drag
    const drag = Math.pow(0.08, dt);
    player.vx *= drag;
    player.vy *= drag;

    player.x += player.vx * dt;
    player.y += player.vy * dt;

    // Keep inside viewport bounds with soft bounce
    const margin = player.radius + 10;
    if (player.x < margin) {
      player.x = margin;
      player.vx = Math.abs(player.vx) * 0.5;
    } else if (player.x > state.width - margin) {
      player.x = state.width - margin;
      player.vx = -Math.abs(player.vx) * 0.5;
    }
    if (player.y < margin) {
      player.y = margin;
      player.vy = Math.abs(player.vy) * 0.5;
    } else if (player.y > state.height - margin) {
      player.y = state.height - margin;
      player.vy = -Math.abs(player.vy) * 0.5;
    }

    const speed = Math.hypot(player.vx, player.vy);
    player.outerAngle += (1.3 + speed * 0.009) * dt;
    player.innerAngle -= (2.4 + speed * 0.014) * dt;

    if (player.invuln > 0) player.invuln = Math.max(0, player.invuln - dt);
    if (player.pulseCooldown > 0) player.pulseCooldown = Math.max(0, player.pulseCooldown - dt);
    if (player.pulseActive > 0) player.pulseActive = Math.max(0, player.pulseActive - dt);
    if (player.pulseCharge < 100) {
      player.pulseCharge = Math.min(100, player.pulseCharge + 18 * dt);
    }

    // Combo decay
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        state.combo = 1;
      }
    }

    // Spawners
    state.pearlTimer -= dt;
    if (state.pearlTimer <= 0) {
      if (pearls.length < 6) spawnPearl();
      state.pearlTimer = 1.65;
    }

    state.mineTimer -= dt;
    if (state.mineTimer <= 0) {
      spawnMine();
      state.mineTimer = Math.max(0.55, 1.5 - state.score * 0.0012);
    }

    // Pearls update & pickup
    for (let i = pearls.length - 1; i >= 0; i--) {
      const p = pearls[i];
      p.phase += dt * 3;
      p.x += p.driftX * dt;
      p.y += p.driftY * dt;
      p.life -= dt;
      if (p.life <= 0) {
        pearls.splice(i, 1);
        continue;
      }
      if (Math.hypot(p.x - player.x, p.y - player.y) < player.radius + p.r + 4) {
        pearls.splice(i, 1);
        state.score += 10 * state.combo;
        state.combo = Math.min(8, state.combo + 1);
        state.comboTimer = 3.2;
        player.pulseCharge = Math.min(100, player.pulseCharge + 16);
        emitParticles(p.x, p.y, "#ffd166", 14, 150);
      }
    }

    // Mines update & collision
    for (let i = mines.length - 1; i >= 0; i--) {
      const m = mines[i];
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.rot += m.rotSpeed * dt;

      if (
        m.x < -120 ||
        m.x > state.width + 120 ||
        m.y < -120 ||
        m.y > state.height + 120
      ) {
        mines.splice(i, 1);
        continue;
      }

      if (
        player.invuln <= 0 &&
        Math.hypot(m.x - player.x, m.y - player.y) < player.radius + m.r - 4
      ) {
        mines.splice(i, 1);
        player.hull -= 25;
        player.invuln = 0.85;
        state.combo = 1;
        state.comboTimer = 0;
        state.shake = 12;
        emitParticles(player.x, player.y, "#ff5d6c", 20, 200);
        if (player.hull <= 0) {
          player.hull = 0;
          updateHud();
          triggerGameOver();
          return;
        }
      }
    }

    // Shockwaves
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const s = shockwaves[i];
      s.r += 560 * dt;
      s.alpha = Math.max(0, 1 - s.r / s.maxR);
      if (s.r >= s.maxR) shockwaves.splice(i, 1);
    }

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.pow(0.25, dt);
      pt.vy *= Math.pow(0.25, dt);
      pt.life -= dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }

    if (state.shake > 0) state.shake = Math.max(0, state.shake - 32 * dt);

    updateHud();
  }

  function drawBackground() {
    const grad = ctx.createLinearGradient(0, 0, 0, state.height);
    grad.addColorStop(0, "#0e4661");
    grad.addColorStop(0.55, "#072638");
    grad.addColorStop(1, "#03121d");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, state.width, state.height);

    // Sunlit caustic shafts
    ctx.save();
    for (let i = 0; i < 5; i++) {
      const x = ((i + 0.5) / 5) * state.width + Math.sin(state.time * 0.4 + i) * 35;
      const rayGrad = ctx.createLinearGradient(x, 0, x + 80, state.height * 0.78);
      rayGrad.addColorStop(0, "rgba(126, 232, 240, 0.10)");
      rayGrad.addColorStop(1, "rgba(126, 232, 240, 0)");
      ctx.fillStyle = rayGrad;
      ctx.beginPath();
      ctx.moveTo(x - 45, 0);
      ctx.lineTo(x + 55, 0);
      ctx.lineTo(x + 170, state.height * 0.85);
      ctx.lineTo(x - 20, state.height * 0.85);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Parallax coral silhouettes along seabed
    for (const c of corals) {
      const sway = Math.sin(state.time * 0.9 + c.swayOffset) * 7;
      ctx.fillStyle = c.hue;
      ctx.beginPath();
      ctx.moveTo(c.x - c.width * 0.6, state.height);
      ctx.quadraticCurveTo(
        c.x - c.width * 0.2 + sway,
        state.height - c.height * 0.7,
        c.x + sway,
        state.height - c.height
      );
      ctx.quadraticCurveTo(
        c.x + c.width * 0.45 + sway * 0.6,
        state.height - c.height * 0.55,
        c.x + c.width * 0.7,
        state.height
      );
      ctx.closePath();
      ctx.fill();
    }

    // Rising bubbles
    for (const b of bubbles) {
      ctx.strokeStyle = `rgba(180, 245, 255, ${b.alpha})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawGyroscope() {
    ctx.save();
    ctx.translate(player.x, player.y);

    if (player.invuln > 0 && Math.floor(state.time * 18) % 2 === 0) {
      ctx.globalAlpha = 0.5;
    }

    // Soft aura
    const aura = ctx.createRadialGradient(0, 0, 8, 0, 0, 46);
    aura.addColorStop(0, "rgba(255, 123, 107, 0.42)");
    aura.addColorStop(0.55, "rgba(56, 228, 200, 0.16)");
    aura.addColorStop(1, "rgba(56, 228, 200, 0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, 46, 0, Math.PI * 2);
    ctx.fill();

    // Directional rudder indicator
    ctx.save();
    ctx.rotate(player.heading);
    ctx.fillStyle = "rgba(56, 228, 200, 0.85)";
    ctx.beginPath();
    ctx.moveTo(player.radius + 11, 0);
    ctx.lineTo(player.radius + 2, -6);
    ctx.lineTo(player.radius + 2, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Outer brass gimbal ring
    ctx.save();
    ctx.rotate(player.outerAngle);
    ctx.strokeStyle = "#ffd166";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, player.radius, 0, Math.PI * 2);
    ctx.stroke();

    // Outer ring spokes
    ctx.strokeStyle = "rgba(255, 209, 102, 0.7)";
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (player.radius - 7), Math.sin(a) * (player.radius - 7));
      ctx.lineTo(Math.cos(a) * (player.radius + 4), Math.sin(a) * (player.radius + 4));
      ctx.stroke();
    }
    ctx.restore();

    // Inner counter-rotating teal ring
    ctx.save();
    ctx.rotate(player.innerAngle);
    ctx.strokeStyle = "#38e4c8";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, player.radius - 8, player.radius - 13, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Glowing coral core
    const coreGrad = ctx.createRadialGradient(-3, -3, 2, 0, 0, 11);
    coreGrad.addColorStop(0, "#fff0ea");
    coreGrad.addColorStop(0.5, "#ff7b6b");
    coreGrad.addColorStop(1, "#c83e4d");
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawPearls() {
    for (const p of pearls) {
      const pulse = 1 + Math.sin(p.phase) * 0.14;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(pulse, pulse);

      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, p.r * 2.1);
      g.addColorStop(0, "rgba(255, 232, 163, 0.85)");
      g.addColorStop(1, "rgba(255, 209, 102, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, p.r * 2.1, 0, Math.PI * 2);
      ctx.fill();

      const core = ctx.createRadialGradient(-3, -3, 1, 0, 0, p.r);
      core.addColorStop(0, "#ffffff");
      core.addColorStop(0.55, "#ffe49e");
      core.addColorStop(1, "#ffb703");
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(0, 0, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawMines() {
    for (const m of mines) {
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(m.rot);

      // Spikes
      ctx.strokeStyle = "#8a2b46";
      ctx.lineWidth = 3.5;
      const spikes = 8;
      for (let i = 0; i < spikes; i++) {
        const a = (i / spikes) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (m.r - 4), Math.sin(a) * (m.r - 4));
        ctx.lineTo(Math.cos(a) * (m.r + 7), Math.sin(a) * (m.r + 7));
        ctx.stroke();
      }

      // Body
      const bodyGrad = ctx.createRadialGradient(-4, -4, 2, 0, 0, m.r);
      bodyGrad.addColorStop(0, "#5e1c36");
      bodyGrad.addColorStop(1, "#240a16");
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.arc(0, 0, m.r, 0, Math.PI * 2);
      ctx.fill();

      // Warning eye
      ctx.fillStyle = "#ff4d6d";
      ctx.beginPath();
      ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  function drawShockwaves() {
    for (const s of shockwaves) {
      ctx.save();
      ctx.strokeStyle = `rgba(56, 228, 200, ${s.alpha})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawParticles() {
    for (const pt of particles) {
      const a = Math.max(0, pt.life / pt.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function render() {
    ctx.save();
    if (state.shake > 0) {
      const sx = (Math.random() - 0.5) * state.shake * 2;
      const sy = (Math.random() - 0.5) * state.shake * 2;
      ctx.translate(sx, sy);
    }

    drawBackground();
    drawShockwaves();
    drawPearls();
    drawMines();
    drawGyroscope();
    drawParticles();

    ctx.restore();
  }

  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // Events
  window.addEventListener("resize", resize);
  window.addEventListener("keydown", (e) => {
    keys[e.code] = true;
    if (e.code === "Space") {
      e.preventDefault();
      if (state.mode === "playing") {
        triggerPulse();
      } else if (state.mode === "menu" || state.mode === "gameover") {
        startGame();
      }
    } else if (e.code === "KeyP" || e.code === "Escape") {
      togglePause();
    }
  });
  window.addEventListener("keyup", (e) => {
    keys[e.code] = false;
  });

  btnStart.addEventListener("click", startGame);
  btnPause.addEventListener("click", togglePause);
  btnResume.addEventListener("click", togglePause);
  btnRestartPause.addEventListener("click", startGame);
  btnRestart.addEventListener("click", startGame);

  // Boot
  resize();
  seedBubbles();
  setMode("menu");
  requestAnimationFrame(loop);
})();
