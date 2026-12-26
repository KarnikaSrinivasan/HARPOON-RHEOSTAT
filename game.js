(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const W = canvas.width;
  const H = canvas.height;

  // UI elements
  const hud = document.getElementById("hud");
  const scoreVal = document.getElementById("scoreVal");
  const dockedVal = document.getElementById("dockedVal");
  const spoolsVal = document.getElementById("spoolsVal");
  const resistanceVal = document.getElementById("resistanceVal");
  const conveyorVal = document.getElementById("conveyorVal");
  const polarityVal = document.getElementById("polarityVal");
  const cableVal = document.getElementById("cableVal");
  const bridgeVal = document.getElementById("bridgeVal");
  const warningVal = document.getElementById("warningVal");
  const objectiveBanner = document.getElementById("objectiveBanner");
  const objectiveVal = document.getElementById("objectiveVal");
  const timeVal = document.getElementById("timeVal");
  const muteBtn = document.getElementById("muteBtn");
  const pauseBtn = document.getElementById("pauseBtn");
  const hudRestartBtn = document.getElementById("hudRestartBtn");
  const hudMenuBtn = document.getElementById("hudMenuBtn");

  const startOverlay = document.getElementById("startOverlay");
  const instructionsOverlay = document.getElementById("instructionsOverlay");
  const levelSelectOverlay = document.getElementById("levelSelectOverlay");
  const pauseOverlay = document.getElementById("pauseOverlay");
  const victoryOverlay = document.getElementById("victoryOverlay");
  const gameOverOverlay = document.getElementById("gameOverOverlay");

  const victoryScoreEl = document.getElementById("victoryScore");
  const victoryDockedEl = document.getElementById("victoryDocked");
  const nextLevelBtn = document.getElementById("nextLevelBtn");
  const victoryRestartBtn = document.getElementById("victoryRestartBtn");
  const victoryMenuBtn = document.getElementById("victoryMenuBtn");
  const victoryLevelSelectBtn = document.getElementById("victoryLevelSelectBtn");

  const startBtn = document.getElementById("startBtn");
  const instructionsBtn = document.getElementById("instructionsBtn");
  const closeInstructionsBtn = document.getElementById("closeInstructionsBtn");
  const instructionsStartBtn = document.getElementById("instructionsStartBtn");
  const levelSelectBtn = document.getElementById("levelSelectBtn");
  const closeLevelSelectBtn = document.getElementById("closeLevelSelectBtn");
  const startSoundBtn = document.getElementById("startSoundBtn");
  const selectedLevelLabel = document.getElementById("selectedLevelLabel");
  const levelCards = document.querySelectorAll(".level-card");
  const resumeBtn = document.getElementById("resumeBtn");
  const restartFromPauseBtn = document.getElementById("restartFromPauseBtn");
  const restartBtn = document.getElementById("restartBtn");

  const finalScoreEl = document.getElementById("finalScore");
  const finalDockedEl = document.getElementById("finalDocked");
  const bestScoreEl = document.getElementById("bestScore");
  const endReasonBadge = document.getElementById("endReasonBadge");
  const endTitle = document.getElementById("endTitle");

  // Web Audio Synthesizer (zero external assets)
  const audio = {
    ctx: null,
    muted: false,
    init() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume();
      }
    },
    playTone(freq, duration, type = "sine", vol = 0.12, slideTo = null) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
      }
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    },
    fire() {
      this.playTone(320, 0.18, "sawtooth", 0.14, 95);
    },
    hit() {
      this.playTone(180, 0.12, "triangle", 0.18, 420);
    },
    dock() {
      this.playTone(440, 0.12, "sine", 0.14);
      setTimeout(() => this.playTone(660, 0.2, "sine", 0.14), 80);
    },
    snap() {
      this.playTone(140, 0.25, "square", 0.16, 45);
    },
    tick() {
      this.playTone(520, 0.04, "sine", 0.05);
    }
  };

  // Game constants
  const DOCK_X = 135;
  const DOCK_Y = H - 95;
  const TURRET_X = DOCK_X + 26;
  const TURRET_Y = DOCK_Y - 22;
  const GRAVITY = 420;

  const LEVELS = [
    { name: "1. Calm Cumulus", duration: 90, spools: 3, speedMult: 1.0, pullMult: 1.0 },
    { name: "2. Tradewind Pier", duration: 75, spools: 3, speedMult: 1.25, pullMult: 1.15 },
    { name: "3. Stormfront Spire", duration: 60, spools: 2, speedMult: 1.45, pullMult: 1.3 }
  ];
  let currentLevelIdx = 0;

  // Game state
  let state = "START"; // START | PLAYING | PAUSED | GAMEOVER
  let score = 0;
  let dockedCount = 0;
  let spools = LEVELS[0].spools;
  let timeLeft = LEVELS[0].duration;
  let bestScore = Number(localStorage.getItem("harpoon_rheostat_best") || 0);

  let mouseX = W * 0.55;
  let mouseY = H * 0.35;
  let isHolding = false;
  let aimAngle = -0.45;

  // Rheostat dial (0.3 to 1.0) controls base launch power & reel torque
  let rheostat = 0.7;
  let lane2Rheostat = 0.7;
  let charge = 0; // 0..1 while holding to fire

  // Harpoon state
  const harpoon = {
    mode: "IDLE", // IDLE | FLYING | TETHERED | RETRACTING
    x: TURRET_X,
    y: TURRET_Y,
    vx: 0,
    vy: 0,
    angle: 0,
    target: null,
    tension: 0 // 0..1
  };

  // Entities
  let whales = [];
  let clouds = [];
  let particles = [];
  let floatingTexts = [];
  let spawnTimer = 0;
  let lastTime = 0;
  let conveyorOffset = 0;
  let smoothConveyorSpeed = 25 + 0.7 * 165;
  let conveyorOffset2 = 0;
  let smoothConveyorSpeed2 = 25 + 0.7 * 165;
  let winchAngle = 0;
  let selectedControlIdx = 0;
  let draggingBlock = null;
  let dragStartX = 0;
  let dragStartY = 0;
  let polarityLinked = false;
  let completedBridges = [false, false];
  let tutorialStep = 0;
  let tutorialMode = false;

  // Selectable interactive controls (winches & polarity blocks)
  const interactables = [
    { id: "main-winch", type: "winch", label: "Main Dock Winch", x: 206, y: DOCK_Y - 16, r: 22, linkedId: "pol-1", pulse: 0, cableStress: 0, snapped: false, repairHits: 0 },
    { id: "mid-winch", type: "winch", label: "Mid-Sky Winch", x: W * 0.52 + 118, y: H - 169, r: 20, linkedId: "pol-2", pulse: 0, cableStress: 0, snapped: false, repairHits: 0 },
    { id: "relay-winch", type: "winch", label: "Relay Pier Winch", x: W - 250 + 148, y: 196, r: 20, linkedId: "pol-1", pulse: 0, cableStress: 0, snapped: false, repairHits: 0 },
    { id: "pol-1", type: "polarity", label: "Polarity Block A", x: 470, y: 245, baseY: 245, r: 22, polarity: 1, offsetDir: 1 },
    { id: "pol-2", type: "polarity", label: "Polarity Block B", x: 740, y: 315, baseY: 315, r: 22, polarity: -1, offsetDir: 1 },
    { id: "pol-3", type: "polarity", label: "Polarity Block C", x: 560, y: 155, baseY: 155, r: 22, polarity: 1, offsetDir: -1, minLevel: 1 },
    { id: "pol-4", type: "polarity", label: "Polarity Block D", x: 860, y: 235, baseY: 235, r: 22, polarity: -1, offsetDir: 1, minLevel: 1 }
  ];

  function initClouds() {
    clouds = [];
    for (let i = 0; i < 14; i++) {
      clouds.push({
        x: Math.random() * W,
        y: 60 + Math.random() * (H - 220),
        scale: 0.6 + Math.random() * 1.1,
        speed: 12 + Math.random() * 24,
        alpha: 0.18 + Math.random() * 0.32
      });
    }
  }

  function spawnWhale() {
    const fromLeft = Math.random() < 0.35;
    const kinds = [
      { name: "Aether-Pod", radius: 22, speed: 95, points: 120, pull: 0.42, color: "#5eead4", belly: "#ccfbf1" },
      { name: "Cloud-Calf", radius: 32, speed: 75, points: 220, pull: 0.62, color: "#7dd3fc", belly: "#e0f2fe" },
      { name: "Elder Sky-Whale", radius: 44, speed: 52, points: 380, pull: 0.85, color: "#c084fc", belly: "#f3e8ff" }
    ];
    const roll = Math.random();
    const kind = roll < 0.45 ? kinds[0] : roll < 0.82 ? kinds[1] : kinds[2];

    const y = 95 + Math.random() * (H - 310);
    const x = fromLeft ? -70 : W + 70;
    const dir = fromLeft ? 1 : -1;

    const lvl = LEVELS[currentLevelIdx];
    whales.push({
      ...kind,
      pull: kind.pull * lvl.pullMult,
      x,
      y,
      baseY: y,
      vx: dir * (kind.speed + Math.random() * 25) * lvl.speedMult,
      dir,
      bobPhase: Math.random() * Math.PI * 2,
      tethered: false
    });
  }

  function addParticles(x, y, color, count = 12) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * 140;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0.5 + Math.random() * 0.4,
        maxLife: 0.9,
        color,
        size: 2 + Math.random() * 3.5
      });
    }
  }

  function addFloatingText(x, y, text, color = "#f6f1e7") {
    floatingTexts.push({ x, y, text, color, life: 1.1 });
  }

  // Moving obstacles for Level 2 & 3 timing challenges
  const movingObstacles = [
    { x: 615, y: 270, baseY: 270, r: 18, speed: 1.9, amp: 75 },
    { x: 805, y: 210, baseY: 210, r: 18, speed: 2.3, amp: 65 }
  ];

  // Solid platforms for accurate block collision detection
  const solidPlatforms = [
    { x: 0, y: DOCK_Y, w: 290, h: 26 },
    { x: W - 250, y: 210, w: 170, h: 20 },
    { x: W * 0.52, y: H - 155, w: 140, h: 20 }
  ];

  let lastWarningTime = 0;
  let activeCollisionMsg = "CLEAR";
  let collisionCount = 0;
  function showCollisionWarning(x, y, msg) {
    activeCollisionMsg = msg;
    syncHud();
    const now = performance.now();
    if (now - lastWarningTime > 450) {
      lastWarningTime = now;
      collisionCount += 1;
      audio.snap();
      addFloatingText(x - 45, y - 28, `${msg} (${collisionCount}/5)`, "#f43f5e");
      if (collisionCount >= 5 && state === "PLAYING") {
        endGame("COLLISION");
      }
    }
  }

  function checkBlockCollision(blockId, nextX, nextY, radius) {
    if (nextX - radius < 20 || nextX + radius > W - 20 || nextY - radius < 50 || nextY + radius > H - 110) {
      return "BOUNDARY BLOCKED!";
    }
    for (const p of solidPlatforms) {
      const closestX = Math.max(p.x, Math.min(nextX, p.x + p.w));
      const closestY = Math.max(p.y, Math.min(nextY, p.y + p.h));
      if (Math.hypot(nextX - closestX, nextY - closestY) < radius + 2) {
        return "PLATFORM COLLISION!";
      }
    }
    for (const other of interactables) {
      if (other.id !== blockId && Math.hypot(other.x - nextX, other.y - nextY) < other.r + radius + 4) {
        return "OBSTACLE COLLISION!";
      }
    }
    if (currentLevelIdx > 0) {
      for (const obs of movingObstacles) {
        if (Math.hypot(obs.x - nextX, obs.y - nextY) < obs.r + radius + 4) {
          return "MOVING OBSTACLE!";
        }
      }
    }
    return null;
  }

  function resetHarpoon() {
    harpoon.mode = "IDLE";
    harpoon.x = TURRET_X;
    harpoon.y = TURRET_Y;
    harpoon.vx = 0;
    harpoon.vy = 0;
    harpoon.target = null;
    harpoon.tension = 0;
    charge = 0;
  }

  function hideAllOverlays() {
    startOverlay.classList.add("hidden");
    instructionsOverlay.classList.add("hidden");
    levelSelectOverlay.classList.add("hidden");
    pauseOverlay.classList.add("hidden");
    victoryOverlay.classList.add("hidden");
    gameOverOverlay.classList.add("hidden");
  }

  function startGame() {
    audio.init();
    const lvl = LEVELS[currentLevelIdx];
    score = 0;
    dockedCount = 0;
    spools = lvl.spools;
    timeLeft = lvl.duration;
    rheostat = 0.7;
    lane2Rheostat = 0.7;
    whales = [];
    particles = [];
    floatingTexts = [];
    spawnTimer = 0.5;
    tutorialStep = 0;
    tutorialMode = currentLevelIdx === 0;
    completedBridges = [false, false];
    polarityLinked = false;
    collisionCount = 0;
    activeCollisionMsg = "CLEAR";
    for (const item of interactables) {
      if (item.type === "winch") {
        item.snapped = false;
        item.cableStress = 0;
        item.repairHits = 0;
        item.pulse = 0;
      }
    }
    resetHarpoon();
    initClouds();

    for (let i = 0; i < 4; i++) spawnWhale();

    state = "PLAYING";
    hideAllOverlays();
    hud.classList.remove("hidden");
    objectiveBanner.classList.remove("hidden");
    syncHud();
  }

  function showVictory() {
    state = "GAMEOVER";
    isHolding = false;
    draggingBlock = null;
    if (score > bestScore) {
      bestScore = score;
      localStorage.setItem("harpoon_rheostat_best", String(bestScore));
    }
    victoryScoreEl.textContent = score;
    victoryDockedEl.textContent = dockedCount;
    audio.dock();
    hideAllOverlays();
    victoryOverlay.classList.remove("hidden");
  }

  function endGame(reason) {
    state = "GAMEOVER";
    isHolding = false;
    draggingBlock = null;
    if (score > bestScore) {
      bestScore = score;
      localStorage.setItem("harpoon_rheostat_best", String(bestScore));
    }
    if (reason === "SPOOLS") {
      endReasonBadge.textContent = "ALL SPOOLS SNAPPED";
      endTitle.textContent = "LINE LOST";
    } else if (reason === "COLLISION") {
      endReasonBadge.textContent = "CRITICAL COLLISION FAILURE";
      endTitle.textContent = "DOCK DAMAGED";
    } else if (reason === "CABLES") {
      endReasonBadge.textContent = "ALL WINCH CABLES SNAPPED";
      endTitle.textContent = "WINCH FAILURE";
    } else {
      endReasonBadge.textContent = "SHIFT TIME EXPIRED";
      endTitle.textContent = "SHIFT FAILED";
    }
    finalScoreEl.textContent = score;
    finalDockedEl.textContent = dockedCount;
    bestScoreEl.textContent = bestScore;
    hideAllOverlays();
    gameOverOverlay.classList.remove("hidden");
  }

  function togglePause() {
    if (state === "PLAYING") {
      state = "PAUSED";
      pauseOverlay.classList.remove("hidden");
    } else if (state === "PAUSED") {
      state = "PLAYING";
      pauseOverlay.classList.add("hidden");
      lastTime = performance.now();
    }
  }

  function syncHud() {
    scoreVal.textContent = score;
    dockedVal.textContent = dockedCount;
    spoolsVal.textContent = spools;
    resistanceVal.textContent =
      currentLevelIdx > 0
        ? `L1:${Math.round(rheostat * 100)}Ω L2:${Math.round(lane2Rheostat * 100)}Ω`
        : `${Math.round(rheostat * 100)}Ω`;
    conveyorVal.textContent =
      currentLevelIdx > 0
        ? `L1:${Math.round(smoothConveyorSpeed)} L2:${Math.round(smoothConveyorSpeed2)}`
        : `${Math.round(smoothConveyorSpeed)} u/s`;

    const polBlocks = interactables.filter((b) => b.type === "polarity");
    const polA = polBlocks[0] ? (polBlocks[0].polarity > 0 ? "+" : "-") : "+";
    const polB = polBlocks[1] ? (polBlocks[1].polarity > 0 ? "+" : "-") : "-";
    polarityVal.textContent = `${polA} / ${polB}`;

    const anySnapped = interactables.some((w) => w.type === "winch" && w.snapped);
    const anyUnstable = interactables.some((w) => w.type === "winch" && !w.snapped && w.cableStress >= 0.7);
    cableVal.textContent = anySnapped ? "SNAPPED" : anyUnstable ? "UNSTABLE" : "OK";
    cableVal.style.color = anySnapped ? "#f43f5e" : anyUnstable ? "#f59e0b" : "#5eead4";

    const totalTargets = currentLevelIdx === 0 ? 1 : 2;
    const doneTargets = completedBridges.slice(0, totalTargets).filter(Boolean).length;
    bridgeVal.textContent = `${doneTargets}/${totalTargets} (${Math.round((doneTargets / totalTargets) * 100)}%)`;
    bridgeVal.style.color = doneTargets === totalTargets ? "#5eead4" : "#d9a441";

    warningVal.textContent = activeCollisionMsg;
    warningVal.style.color = activeCollisionMsg === "CLEAR" ? "#5eead4" : "#f43f5e";

    if (tutorialMode) {
      if (tutorialStep === 0) {
        objectiveVal.textContent = "TUTORIAL 1/4 — Movement: Press [A] / [D] or click a winch/block to select it.";
      } else if (tutorialStep === 1) {
        objectiveVal.textContent = "TUTORIAL 2/4 — Winch: Press [E] to activate the highlighted Main Dock Winch.";
      } else if (tutorialStep === 2) {
        objectiveVal.textContent = "TUTORIAL 3/4 — Resistance: Press [W] / [S] to adjust resistance & conveyor speed.";
      } else {
        objectiveVal.textContent = "TUTORIAL 4/4 — Polarity: Drag + and - blocks together to form a bridge!";
      }
    } else if (anySnapped) {
      objectiveVal.textContent = "Select the snapped winch and press [E] to repair the cable!";
    } else if (!polarityLinked) {
      objectiveVal.textContent = "Drag opposite-polarity blocks (+ & -) together to build a bridge, or harpoon sky-whales!";
    } else {
      objectiveVal.textContent = "Bridge active! Hook & reel sky-whales into the dock before time runs out!";
    }

    timeVal.textContent = Math.ceil(timeLeft);
    timeVal.style.color = timeLeft <= 15 ? "#f43f5e" : "#d9a441";
  }

  function fireHarpoon() {
    if (harpoon.mode !== "IDLE") return;
    const power = 480 + (0.35 + charge * 0.65) * rheostat * 620;
    harpoon.mode = "FLYING";
    harpoon.x = TURRET_X + Math.cos(aimAngle) * 34;
    harpoon.y = TURRET_Y + Math.sin(aimAngle) * 34;
    harpoon.vx = Math.cos(aimAngle) * power;
    harpoon.vy = Math.sin(aimAngle) * power;
    harpoon.angle = aimAngle;
    charge = 0;
    audio.fire();
    addParticles(harpoon.x, harpoon.y, "#f59e0b", 8);
  }

  function update(dt) {
    // Animate clouds, conveyors, and winches on all non-paused screens
    if (state !== "PAUSED") {
      for (const c of clouds) {
        c.x += c.speed * dt;
        if (c.x - 120 > W) c.x = -120;
      }
    const targetConveyorSpeed = 25 + rheostat * 165;
      smoothConveyorSpeed += (targetConveyorSpeed - smoothConveyorSpeed) * Math.min(1, dt * 6);
      conveyorOffset = (conveyorOffset + smoothConveyorSpeed * dt) % 24;

      const targetConveyorSpeed2 = 25 + lane2Rheostat * 165;
      smoothConveyorSpeed2 += (targetConveyorSpeed2 - smoothConveyorSpeed2) * Math.min(1, dt * 6);
      conveyorOffset2 = (conveyorOffset2 + smoothConveyorSpeed2 * dt) % 24;

      if (currentLevelIdx > 0) {
        const t = performance.now() * 0.001;
        for (const obs of movingObstacles) {
          obs.y = obs.baseY + Math.sin(t * obs.speed) * obs.amp;
        }
      }
      const winchSpeed = harpoon.mode === "TETHERED" && isHolding ? 6.5 : 1.2;
      winchAngle += winchSpeed * dt;
      for (const item of interactables) {
        if (item.pulse > 0) item.pulse = Math.max(0, item.pulse - dt * 1.8);
        if (item.type === "winch" && !item.snapped && state === "PLAYING") {
          // High resistance slowly builds cable stress; lower resistance cools it down
          const stressDelta = rheostat > 0.8 ? (rheostat - 0.75) * 0.25 : -0.14;
          item.cableStress = Math.max(0, Math.min(1, item.cableStress + stressDelta * dt));
          if (item.cableStress >= 1) {
            item.snapped = true;
            item.repairHits = 0;
            audio.snap();
            addParticles(item.x, item.y, "#f43f5e", 16);
            addFloatingText(item.x - 36, item.y - 26, "CABLE SNAPPED!", "#f43f5e");
            const activeWinches = getActiveInteractables().filter((w) => w.type === "winch");
            if (activeWinches.length > 0 && activeWinches.every((w) => w.snapped)) {
              endGame("CABLES");
              return;
            }
          }
        }
      }
    }

    if (state !== "PLAYING") return;

    if (!tutorialMode) {
      timeLeft -= dt;
      if (timeLeft <= 0) {
        timeLeft = 0;
        syncHud();
        endGame("TIME");
        return;
      }
    }

    // Aim turret toward mouse (clamped to upper-right / sky arc)
    const dx = mouseX - TURRET_X;
    const dy = mouseY - TURRET_Y;
    aimAngle = Math.atan2(dy, dx);
    if (aimAngle > -0.08) aimAngle = -0.08;
    if (aimAngle < -Math.PI + 0.15) aimAngle = -Math.PI + 0.15;

    // Spawn whales
    spawnTimer -= dt;
    if (spawnTimer <= 0 && whales.length < 7) {
      spawnWhale();
      spawnTimer = 1.6 + Math.random() * 1.4;
    }

    // Update whales
    for (let i = whales.length - 1; i >= 0; i--) {
      const w = whales[i];
      if (!w.tethered) {
        w.x += w.vx * dt;
        w.bobPhase += dt * 2.2;
        w.y = w.baseY + Math.sin(w.bobPhase) * 10;
        if ((w.dir === 1 && w.x > W + 110) || (w.dir === -1 && w.x < -110)) {
          whales.splice(i, 1);
        }
      }
    }

    // Charge rheostat if idle and holding
    if (harpoon.mode === "IDLE" && isHolding) {
      charge = Math.min(1, charge + dt * 1.45);
    }

    // Harpoon physics
    if (harpoon.mode === "FLYING") {
      harpoon.vy += GRAVITY * dt;
      harpoon.x += harpoon.vx * dt;
      harpoon.y += harpoon.vy * dt;
      harpoon.angle = Math.atan2(harpoon.vy, harpoon.vx);

      // Check hit with whales
      for (const w of whales) {
        const dist = Math.hypot(harpoon.x - w.x, harpoon.y - w.y);
        if (dist <= w.radius + 10) {
          harpoon.mode = "TETHERED";
          harpoon.target = w;
          harpoon.tension = 0.25;
          w.tethered = true;
          audio.hit();
          addParticles(w.x, w.y, w.color, 14);
          break;
        }
      }

      // Out of bounds -> retract
      if (harpoon.x < -30 || harpoon.x > W + 30 || harpoon.y > H + 30 || harpoon.y < -180) {
        harpoon.mode = "RETRACTING";
      }
    } else if (harpoon.mode === "TETHERED" && harpoon.target) {
      const w = harpoon.target;
      const toDockX = TURRET_X - w.x;
      const toDockY = TURRET_Y - w.y;
      const dist = Math.hypot(toDockX, toDockY) || 1;
      const nx = toDockX / dist;
      const ny = toDockY / dist;

      if (isHolding) {
        // Reeling in with rheostat power
        const reelSpeed = 140 + rheostat * 210;
        w.x += nx * reelSpeed * dt;
        w.y += ny * reelSpeed * dt;
        harpoon.tension += (0.35 + w.pull * 0.45 * rheostat) * dt;
      } else {
        // Slacken line: whale pulls away slightly, tension drops
        w.x += w.vx * 0.45 * dt;
        w.y += Math.sin(performance.now() * 0.004) * 18 * dt;
        harpoon.tension = Math.max(0.05, harpoon.tension - 0.55 * dt);
      }

      harpoon.x = w.x;
      harpoon.y = w.y;

      // Line snap check
      if (harpoon.tension >= 1) {
        audio.snap();
        addParticles(w.x, w.y, "#f43f5e", 18);
        addFloatingText(w.x, w.y - 20, "LINE SNAPPED!", "#f43f5e");
        w.tethered = false;
        spools -= 1;
        resetHarpoon();
        if (spools <= 0) {
          syncHud();
          endGame("SPOOLS");
          return;
        }
      } else if (dist < 68) {
        // Docked!
        audio.dock();
        score += w.points;
        dockedCount += 1;
        if (currentLevelIdx === 0 && tutorialStep === 2) tutorialStep = 3;
        addParticles(TURRET_X, TURRET_Y - 20, "#5eead4", 22);
        addFloatingText(TURRET_X + 20, TURRET_Y - 55, `+${w.points} ${w.name}`, "#5eead4");
        const idx = whales.indexOf(w);
        if (idx !== -1) whales.splice(idx, 1);
        resetHarpoon();
      }
    } else if (harpoon.mode === "RETRACTING") {
      const dxR = TURRET_X - harpoon.x;
      const dyR = TURRET_Y - harpoon.y;
      const d = Math.hypot(dxR, dyR);
      if (d < 28) {
        resetHarpoon();
      } else {
        const spd = 760;
        harpoon.x += (dxR / d) * spd * dt;
        harpoon.y += (dyR / d) * spd * dt;
      }
    }

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    // Floating texts
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const ft = floatingTexts[i];
      ft.y -= 32 * dt;
      ft.life -= dt;
      if (ft.life <= 0) floatingTexts.splice(i, 1);
    }

    syncHud();
  }

  function drawCloud(x, y, scale, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = `rgba(226, 238, 250, ${alpha})`;
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.arc(28, -10, 34, 0, Math.PI * 2);
    ctx.arc(62, -4, 26, 0, Math.PI * 2);
    ctx.arc(32, 12, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawWhale(w) {
    ctx.save();
    ctx.translate(w.x, w.y);
    ctx.scale(w.dir, 1);

    // Glow aura
    ctx.fillStyle = w.tethered ? "rgba(244, 63, 94, 0.22)" : "rgba(94, 234, 212, 0.12)";
    ctx.beginPath();
    ctx.ellipse(0, 0, w.radius * 1.45, w.radius * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Body
    ctx.fillStyle = w.color;
    ctx.beginPath();
    ctx.ellipse(0, 0, w.radius * 1.25, w.radius * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Belly
    ctx.fillStyle = w.belly;
    ctx.beginPath();
    ctx.ellipse(4, w.radius * 0.22, w.radius * 0.85, w.radius * 0.34, 0, 0, Math.PI);
    ctx.fill();

    // Tail fluke
    ctx.fillStyle = w.color;
    ctx.beginPath();
    ctx.moveTo(-w.radius * 1.1, 0);
    ctx.lineTo(-w.radius * 1.65, -w.radius * 0.45);
    ctx.lineTo(-w.radius * 1.45, 0);
    ctx.lineTo(-w.radius * 1.65, w.radius * 0.45);
    ctx.closePath();
    ctx.fill();

    // Eye
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.arc(w.radius * 0.65, -w.radius * 0.12, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawConveyorLane(x, y, width, offset = conveyorOffset, speed = smoothConveyorSpeed, label = "L1") {
    ctx.save();
    // Interactive lane housing
    ctx.fillStyle = "#1e293b";
    ctx.strokeStyle = "#5eead4";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, width, 14, 6);
    ctx.fill();
    ctx.stroke();

    // Animated directional chevrons
    ctx.strokeStyle = "rgba(94, 234, 212, 0.85)";
    ctx.lineWidth = 2;
    for (let cx = x + 10 + (offset % 24); cx < x + width - 10; cx += 24) {
      ctx.beginPath();
      ctx.moveTo(cx + 5, y + 3);
      ctx.lineTo(cx, y + 7);
      ctx.lineTo(cx + 5, y + 11);
      ctx.stroke();
    }

    // Separate speed indicator & lane status beside conveyor lane
    ctx.fillStyle = "#5eead4";
    ctx.font = "bold 10px Segoe UI";
    ctx.fillText(`${label}: ${Math.round(speed)} u/s`, x + width + 8, y + 11);
    ctx.restore();
  }

  function drawWinchMachine(x, y, radius) {
    ctx.save();
    ctx.translate(x, y);

    // Winch drum
    ctx.fillStyle = "#334155";
    ctx.strokeStyle = "#d9a441";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Rotating spokes
    ctx.rotate(winchAngle);
    ctx.strokeStyle = "#f6f1e7";
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(radius - 3, 0);
      ctx.stroke();
    }

    // Center hub
    ctx.fillStyle = "#d9a441";
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawWinchCables() {
    for (const item of interactables) {
      if (item.type !== "winch" || !item.linkedId) continue;
      const target = interactables.find((b) => b.id === item.linkedId);
      if (!target) continue;

      ctx.save();
      if (item.snapped) {
        // Snapped cable: broken red segments + repair prompt
        ctx.strokeStyle = "rgba(244, 63, 94, 0.55)";
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 8]);
        ctx.beginPath();
        ctx.moveTo(item.x, item.y);
        ctx.lineTo((item.x + target.x) * 0.48, (item.y + target.y) * 0.48);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = "#f43f5e";
        ctx.font = "bold 10px Segoe UI";
        ctx.fillText(`SNAPPED! [E] REPAIR (${item.repairHits}/3)`, item.x - 42, item.y - item.r - 10);
        ctx.restore();
        continue;
      }

      const active = item.pulse > 0;
      const unstable = item.cableStress >= 0.7;
      ctx.strokeStyle = unstable ? "#f43f5e" : active ? "#5eead4" : "rgba(217, 164, 65, 0.45)";
      ctx.lineWidth = unstable || active ? 3 : 1.75;
      ctx.setLineDash(active ? [] : [6, 5]);
      ctx.beginPath();
      ctx.moveTo(item.x, item.y);
      ctx.lineTo(target.x, target.y);
      ctx.stroke();
      ctx.setLineDash([]);

      if (unstable) {
        ctx.fillStyle = "#f59e0b";
        ctx.font = "bold 10px Segoe UI";
        ctx.fillText("UNSTABLE!", (item.x + target.x) / 2 - 26, (item.y + target.y) / 2 - 8);
      }

      // Expanding activation pulse ring on winch
      if (active) {
        ctx.strokeStyle = `rgba(94, 234, 212, ${item.pulse})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(item.x, item.y, item.r + (1 - item.pulse) * 26, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function getActiveInteractables() {
    return interactables.filter((item) => !item.minLevel || currentLevelIdx >= item.minLevel);
  }

  function drawPolarityConnections() {
    const polBlocks = getActiveInteractables().filter((b) => b.type === "polarity");
    const pairs = [];
    for (let i = 0; i + 1 < polBlocks.length; i += 2) {
      pairs.push([polBlocks[i], polBlocks[i + 1]]);
    }
    if (pairs.length === 0) {
      polarityLinked = false;
      return;
    }

    let connectedPairs = 0;
    pairs.forEach(([a, b], idx) => {
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const opposite = a.polarity !== b.polarity;

      if (opposite && dist <= 130) {
        connectedPairs += 1;
        if (!completedBridges[idx]) {
          completedBridges[idx] = true;
          score += 50;
          audio.dock();
          addParticles((a.x + b.x) / 2, (a.y + b.y) / 2, "#5eead4", 16);
          addFloatingText((a.x + b.x) / 2 - 48, (a.y + b.y) / 2 - 22, `BRIDGE ${idx + 1} COMPLETE! +50`, "#5eead4");
          syncHud();
        }
        const angle = Math.atan2(b.y - a.y, b.x - a.x);
        ctx.save();
        ctx.translate(a.x, a.y);
        ctx.rotate(angle);

        ctx.shadowColor = "#5eead4";
        ctx.shadowBlur = 12;
        ctx.fillStyle = "rgba(30, 41, 59, 0.9)";
        ctx.strokeStyle = "#5eead4";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(0, -8, dist, 16, 4);
        ctx.fill();
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.strokeStyle = "#d9a441";
        ctx.lineWidth = 2;
        for (let px = 14; px < dist - 10; px += 18) {
          ctx.beginPath();
          ctx.moveTo(px, -6);
          ctx.lineTo(px, 6);
          ctx.stroke();
        }
        ctx.restore();
      } else {
        if (completedBridges[idx]) {
          completedBridges[idx] = false;
          syncHud();
        }
        if (!opposite && dist <= 130) {
          ctx.save();
          ctx.strokeStyle = "rgba(244, 63, 94, 0.65)";
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 6]);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = "#f43f5e";
          ctx.font = "bold 10px Segoe UI";
          ctx.fillText("INCOMPATIBLE", (a.x + b.x) / 2 - 34, (a.y + b.y) / 2 - 10);
          ctx.restore();
        }
      }
    });

    const allConnected = connectedPairs === pairs.length;
    if (allConnected && !polarityLinked) {
      polarityLinked = true;
      if (tutorialMode && tutorialStep === 3) {
        tutorialMode = false;
        addFloatingText(W / 2 - 90, 90, "TUTORIAL COMPLETE! SHIFT STARTED", "#5eead4");
      }
      syncHud();
      if (!tutorialMode && activeCollisionMsg === "CLEAR" && state === "PLAYING") {
        setTimeout(() => {
          if (state === "PLAYING" && polarityLinked) showVictory();
        }, 600);
      }
    } else if (!allConnected) {
      polarityLinked = false;
    }
  }

  function drawInteractableHighlights() {
    getActiveInteractables().forEach((item, idx) => {
      const isSelected = idx === selectedControlIdx;
      ctx.save();
      if (item.type === "polarity") {
        // Polarity block
        ctx.fillStyle = item.polarity > 0 ? "rgba(94, 234, 212, 0.22)" : "rgba(244, 63, 94, 0.22)";
        ctx.strokeStyle = item.polarity > 0 ? "#5eead4" : "#f43f5e";
        ctx.lineWidth = isSelected ? 3 : 2;
        ctx.beginPath();
        ctx.roundRect(item.x - 18, item.y - 18, 36, 36, 7);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#f6f1e7";
        ctx.font = "bold 18px Segoe UI";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(item.polarity > 0 ? "+" : "-", item.x, item.y + 1);
      }

      if (isSelected && state === "PLAYING") {
        ctx.strokeStyle = "#f59e0b";
        ctx.lineWidth = 2.5;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(item.x, item.y, item.r + 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    });
  }

  function drawFloatingPlatform(x, y, width, hasConveyor = false, hasWinch = false) {
    ctx.save();
    // Soft decorative cloud cushion under platform
    drawCloud(x + 20, y + 26, 0.9, 0.35);
    drawCloud(x + width - 50, y + 26, 0.85, 0.35);

    // Interactive platform deck
    ctx.fillStyle = "#4b3621";
    ctx.strokeStyle = "#d9a441";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, width, 20, 6);
    ctx.fill();
    ctx.stroke();

    // Top trim
    ctx.fillStyle = "#6e4e2e";
    ctx.fillRect(x + 3, y + 2, width - 6, 6);

    if (hasConveyor) {
      drawConveyorLane(x + 14, y - 14, width - 28, conveyorOffset2, smoothConveyorSpeed2, "L2");
    }
    if (hasWinch) {
      drawWinchMachine(x + width - 22, y - 14, 14);
    }
    ctx.restore();
  }

  function drawDock() {
    // Decorative cloud bank beneath main dock
    drawCloud(50, H - 30, 1.8, 0.45);
    drawCloud(150, H - 20, 2.0, 0.5);
    drawCloud(280, H - 25, 1.6, 0.4);

    // Floating interactive platforms in the single-screen sky (Levels 2 & 3)
    if (currentLevelIdx > 0) {
      drawFloatingPlatform(W - 250, 210, 170, true, true);
      drawFloatingPlatform(W * 0.52, H - 155, 140, false, true);
    }

    // Main wooden & brass sky-dock pier
    ctx.fillStyle = "#4b3621";
    ctx.strokeStyle = "#d9a441";
    ctx.lineWidth = 2;
    ctx.fillRect(0, DOCK_Y, 290, 26);
    ctx.strokeRect(0, DOCK_Y, 290, 26);
    ctx.fillStyle = "#6e4e2e";
    ctx.fillRect(0, DOCK_Y + 2, 288, 8);

    // Support struts
    ctx.fillStyle = "#362516";
    ctx.fillRect(45, DOCK_Y + 26, 16, 80);
    ctx.fillRect(215, DOCK_Y + 26, 16, 80);

    // Main dock conveyor lane & winch machine
    drawConveyorLane(16, DOCK_Y - 14, 110);
    drawWinchMachine(206, DOCK_Y - 16, 16);

    // Brass bollard / dock lantern (interactive dock target)
    ctx.fillStyle = "#d9a441";
    ctx.beginPath();
    ctx.arc(262, DOCK_Y - 10, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(94, 234, 212, 0.55)";
    ctx.beginPath();
    ctx.arc(262, DOCK_Y - 10, 16, 0, Math.PI * 2);
    ctx.fill();

    // Turret base
    ctx.fillStyle = "#8c6222";
    ctx.beginPath();
    ctx.arc(TURRET_X, TURRET_Y + 14, 26, Math.PI, 0);
    ctx.fill();

    // Turret barrel
    ctx.save();
    ctx.translate(TURRET_X, TURRET_Y);
    ctx.rotate(aimAngle);
    ctx.fillStyle = "#d9a441";
    ctx.fillRect(0, -7, 38, 14);
    ctx.fillStyle = "#f6f1e7";
    ctx.fillRect(32, -9, 8, 18);
    ctx.restore();
  }

  function drawRheostatGauge() {
    const gx = 28;
    const gy = H - 175;

    // Brass dial housing
    ctx.fillStyle = "rgba(12, 24, 40, 0.85)";
    ctx.strokeStyle = "#d9a441";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(gx - 12, gy - 12, 118, 62, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#b8c7d9";
    ctx.font = "bold 10px Segoe UI";
    ctx.fillText("RHEOSTAT", gx, gy + 4);

    // Power bar
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(gx, gy + 12, 94, 10);
    ctx.fillStyle = "#5eead4";
    ctx.fillRect(gx, gy + 12, 94 * rheostat, 10);

    // Charge or Tension bar
    const subVal = harpoon.mode === "TETHERED" ? harpoon.tension : charge;
    const subLabel = harpoon.mode === "TETHERED" ? "TENSION" : "CHARGE";
    ctx.fillStyle = "#b8c7d9";
    ctx.fillText(subLabel, gx, gy + 34);
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(gx, gy + 38, 94, 8);
    ctx.fillStyle = subVal > 0.78 ? "#f43f5e" : "#f59e0b";
    ctx.fillRect(gx, gy + 38, 94 * Math.min(1, subVal), 8);
  }

  function draw() {
    // Sky gradient
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#0e1b2e");
    grad.addColorStop(0.55, "#1f3f66");
    grad.addColorStop(1, "#35648c");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Distant sun/moon glow
    ctx.fillStyle = "rgba(246, 241, 231, 0.08)";
    ctx.beginPath();
    ctx.arc(W * 0.82, 120, 90, 0, Math.PI * 2);
    ctx.fill();

    // Clouds
    for (const c of clouds) {
      drawCloud(c.x, c.y, c.scale, c.alpha);
    }

    // Whales
    for (const w of whales) {
      drawWhale(w);
    }

    // Harpoon tether line
    if (harpoon.mode !== "IDLE") {
      ctx.strokeStyle =
        harpoon.mode === "TETHERED" && harpoon.tension > 0.75 ? "#f43f5e" : "#f6f1e7";
      ctx.lineWidth = harpoon.mode === "TETHERED" ? 2.5 : 1.8;
      ctx.beginPath();
      ctx.moveTo(TURRET_X, TURRET_Y);
      ctx.lineTo(harpoon.x, harpoon.y);
      ctx.stroke();

      // Harpoon head
      ctx.save();
      ctx.translate(harpoon.x, harpoon.y);
      ctx.rotate(harpoon.angle);
      ctx.fillStyle = "#d9a441";
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(-8, -6);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-8, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Aim trajectory preview when idle
    if (harpoon.mode === "IDLE" && state === "PLAYING") {
      ctx.fillStyle = "rgba(217, 164, 65, 0.45)";
      for (let i = 1; i <= 5; i++) {
        const d = i * 24;
        ctx.beginPath();
        ctx.arc(
          TURRET_X + Math.cos(aimAngle) * d,
          TURRET_Y + Math.sin(aimAngle) * d,
          2.5,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
    }

    drawWinchCables();
    drawPolarityConnections();
    if (currentLevelIdx > 0) {
      for (const obs of movingObstacles) {
        ctx.save();
        ctx.fillStyle = "rgba(244, 63, 94, 0.25)";
        ctx.strokeStyle = "#f43f5e";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(obs.x, obs.y, obs.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#f6f1e7";
        ctx.font = "bold 12px Segoe UI";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("!", obs.x, obs.y + 1);
        ctx.restore();
      }
    }
    drawDock();
    drawInteractableHighlights();
    drawRheostatGauge();

    // Particles
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating texts
    ctx.font = "bold 15px Segoe UI";
    for (const ft of floatingTexts) {
      ctx.globalAlpha = Math.max(0, ft.life);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000 || 0);
    lastTime = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  // Input handlers
  canvas.addEventListener("mousemove", (e) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = ((e.clientX - rect.left) / rect.width) * W;
    mouseY = ((e.clientY - rect.top) / rect.height) * H;

    if (draggingBlock && state === "PLAYING") {
      const collision = checkBlockCollision(draggingBlock.id, mouseX, mouseY, draggingBlock.r);
      if (!collision) {
        draggingBlock.x = mouseX;
        draggingBlock.y = mouseY;
        draggingBlock.baseY = mouseY;
        activeCollisionMsg = "CLEAR";
        syncHud();
      } else {
        showCollisionWarning(draggingBlock.x, draggingBlock.y, collision);
      }
    }
  });

  function activateSelectedControl() {
    const item = interactables[selectedControlIdx];
    if (!item) return;
    if (item.type === "polarity") {
      item.polarity *= -1;
      audio.tick();
      addParticles(item.x, item.y, item.polarity > 0 ? "#5eead4" : "#f43f5e", 10);
      addFloatingText(item.x - 24, item.y - 26, `POLARITY ${item.polarity > 0 ? "+" : "-"}`, "#f6f1e7");
    } else if (item.type === "winch") {
      if (item.snapped) {
        // Recover and reconnect snapped cable (instant if resistance <= 50%, else 3 presses)
        item.repairHits += rheostat <= 0.5 ? 3 : 1;
        audio.tick();
        addParticles(item.x, item.y, "#f59e0b", 8);
        if (item.repairHits >= 3) {
          item.snapped = false;
          item.cableStress = 0;
          item.repairHits = 0;
          score += 25;
          audio.dock();
          addFloatingText(item.x - 36, item.y - 26, "CABLE REPAIRED! +25", "#5eead4");
          syncHud();
        } else {
          addFloatingText(item.x - 28, item.y - 24, `SPLICING ${item.repairHits}/3`, "#f59e0b");
        }
        return;
      }

      audio.hit();
      winchAngle += 1.4;
      item.pulse = 1;
      if (tutorialMode && tutorialStep === 1) {
        tutorialStep = 2;
        syncHud();
      }
      item.cableStress = Math.min(1, item.cableStress + 0.28 * rheostat);
      addParticles(item.x, item.y, "#5eead4", 12);

      // Move linked movable block along its vertical cable track with solid collision checks
      const linkedBlock = interactables.find((b) => b.id === item.linkedId);
      if (linkedBlock) {
        const nextY = linkedBlock.y + 38 * linkedBlock.offsetDir;
        const collision = checkBlockCollision(linkedBlock.id, linkedBlock.x, nextY, linkedBlock.r);

        if (collision || Math.abs(nextY - linkedBlock.baseY) > 65) {
          linkedBlock.offsetDir *= -1;
          if (collision) {
            showCollisionWarning(linkedBlock.x, linkedBlock.y, collision);
          }
        } else {
          linkedBlock.y = nextY;
        }
      }

      if (harpoon.mode === "TETHERED" && harpoon.target) {
        const w = harpoon.target;
        const toDockX = TURRET_X - w.x;
        const toDockY = TURRET_Y - w.y;
        const d = Math.hypot(toDockX, toDockY) || 1;
        w.x += (toDockX / d) * 42;
        w.y += (toDockY / d) * 42;
        harpoon.tension = Math.max(0.05, harpoon.tension - 0.12);
        addFloatingText(item.x - 20, item.y - 24, "WINCH SURGE!", "#5eead4");
      } else {
        rheostat = Math.min(1, rheostat + 0.1);
        addFloatingText(item.x - 20, item.y - 24, "WINCH ACTIVE!", "#5eead4");
      }
    }
  }

  canvas.addEventListener("mousedown", (e) => {
    if (state !== "PLAYING") return;
    audio.init();
    const rect = canvas.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * W;
    const cy = ((e.clientY - rect.top) / rect.height) * H;

    // Check if player clicked a selectable machine or polarity block
    const activeItems = getActiveInteractables();
    for (let i = 0; i < activeItems.length; i++) {
      const item = activeItems[i];
      if (Math.hypot(cx - item.x, cy - item.y) <= item.r + 6) {
        selectedControlIdx = i;
        if (item.type === "polarity") {
          draggingBlock = item;
          dragStartX = cx;
          dragStartY = cy;
          audio.tick();
        } else {
          audio.tick();
        }
        return;
      }
    }

    isHolding = true;
  });

  window.addEventListener("mouseup", (e) => {
    if (state !== "PLAYING") return;
    if (draggingBlock) {
      const rect = canvas.getBoundingClientRect();
      const ux = ((e.clientX - rect.left) / rect.width) * W;
      const uy = ((e.clientY - rect.top) / rect.height) * H;
      // Quick click without dragging toggles polarity
      if (Math.hypot(ux - dragStartX, uy - dragStartY) < 6) {
        activateSelectedControl();
      }
      draggingBlock = null;
      return;
    }
    if (isHolding && harpoon.mode === "IDLE") {
      fireHarpoon();
    }
    isHolding = false;
  });

  canvas.addEventListener(
    "wheel",
    (e) => {
      if (state !== "PLAYING") return;
      e.preventDefault();
      rheostat = Math.max(0.3, Math.min(1, rheostat - Math.sign(e.deltaY) * 0.06));
      audio.tick();
    },
    { passive: false }
  );

  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") {
      if (state === "PLAYING" || state === "PAUSED") {
        e.preventDefault();
        togglePause();
      }
    } else if (e.code === "KeyA" || e.code === "ArrowLeft") {
      if (state === "PLAYING") {
        const len = getActiveInteractables().length;
        selectedControlIdx = (selectedControlIdx - 1 + len) % len;
        if (tutorialMode && tutorialStep === 0) {
          tutorialStep = 1;
          syncHud();
        }
        audio.tick();
      }
    } else if (e.code === "KeyD" || e.code === "ArrowRight") {
      if (state === "PLAYING") {
        const len = getActiveInteractables().length;
        selectedControlIdx = (selectedControlIdx + 1) % len;
        if (tutorialMode && tutorialStep === 0) {
          tutorialStep = 1;
          syncHud();
        }
        audio.tick();
      }
    } else if (e.code === "KeyE") {
      if (state === "PLAYING") {
        activateSelectedControl();
      }
    } else if (e.code === "KeyQ") {
      if (state === "PLAYING" && currentLevelIdx > 0) {
        lane2Rheostat = Math.min(1, lane2Rheostat + 0.05);
        audio.tick();
        syncHud();
      }
    } else if (e.code === "KeyZ") {
      if (state === "PLAYING" && currentLevelIdx > 0) {
        lane2Rheostat = Math.max(0.3, lane2Rheostat - 0.05);
        audio.tick();
        syncHud();
      }
    } else if (e.code === "KeyW" || e.code === "ArrowUp") {
      if (state === "PLAYING") {
        rheostat = Math.min(1, rheostat + 0.05);
        if (tutorialMode && tutorialStep === 2) tutorialStep = 3;
        audio.tick();
        syncHud();
      }
    } else if (e.code === "KeyS" || e.code === "ArrowDown") {
      if (state === "PLAYING") {
        rheostat = Math.max(0.3, rheostat - 0.05);
        if (tutorialMode && tutorialStep === 2) tutorialStep = 3;
        audio.tick();
        syncHud();
      }
    } else if (e.code === "KeyP") {
      if (state === "PLAYING" || state === "PAUSED") togglePause();
    } else if (e.code === "KeyM") {
      toggleMute();
    }
  });

  function toggleMute() {
    audio.muted = !audio.muted;
    muteBtn.textContent = audio.muted ? "SFX: OFF" : "SFX: ON";
    startSoundBtn.textContent = audio.muted ? "SOUND: OFF" : "SOUND: ON";
  }

  muteBtn.addEventListener("click", toggleMute);
  startSoundBtn.addEventListener("click", () => {
    audio.init();
    toggleMute();
    audio.tick();
  });

  instructionsBtn.addEventListener("click", () => {
    startOverlay.classList.add("hidden");
    instructionsOverlay.classList.remove("hidden");
  });

  closeInstructionsBtn.addEventListener("click", () => {
    instructionsOverlay.classList.add("hidden");
    startOverlay.classList.remove("hidden");
  });

  instructionsStartBtn.addEventListener("click", () => {
    instructionsOverlay.classList.add("hidden");
    startGame();
  });

  levelSelectBtn.addEventListener("click", () => {
    startOverlay.classList.add("hidden");
    levelSelectOverlay.classList.remove("hidden");
  });

  closeLevelSelectBtn.addEventListener("click", () => {
    levelSelectOverlay.classList.add("hidden");
    startOverlay.classList.remove("hidden");
  });

  levelCards.forEach((card) => {
    card.addEventListener("click", () => {
      currentLevelIdx = Number(card.dataset.level);
      levelCards.forEach((c) => c.classList.remove("active"));
      card.classList.add("active");
      selectedLevelLabel.textContent = LEVELS[currentLevelIdx].name;
      levelSelectOverlay.classList.add("hidden");
      startOverlay.classList.remove("hidden");
    });
  });

  pauseBtn.addEventListener("click", togglePause);
  hudRestartBtn.addEventListener("click", startGame);
  hudMenuBtn.addEventListener("click", () => {
    hideAllOverlays();
    hud.classList.add("hidden");
    objectiveBanner.classList.add("hidden");
    state = "START";
    startOverlay.classList.remove("hidden");
  });
  startBtn.addEventListener("click", startGame);
  resumeBtn.addEventListener("click", togglePause);
  restartFromPauseBtn.addEventListener("click", startGame);
  restartBtn.addEventListener("click", startGame);

  nextLevelBtn.addEventListener("click", () => {
    currentLevelIdx = (currentLevelIdx + 1) % LEVELS.length;
    selectedLevelLabel.textContent = LEVELS[currentLevelIdx].name;
    levelCards.forEach((c, idx) => c.classList.toggle("active", idx === currentLevelIdx));
    startGame();
  });

  victoryRestartBtn.addEventListener("click", startGame);

  victoryMenuBtn.addEventListener("click", () => {
    hideAllOverlays();
    hud.classList.add("hidden");
    objectiveBanner.classList.add("hidden");
    state = "START";
    startOverlay.classList.remove("hidden");
  });

  victoryLevelSelectBtn.addEventListener("click", () => {
    hideAllOverlays();
    hud.classList.add("hidden");
    objectiveBanner.classList.add("hidden");
    state = "START";
    levelSelectOverlay.classList.remove("hidden");
  });

  // Initial background render
  initClouds();
  lastTime = performance.now();
  requestAnimationFrame(loop);
})();
