/* ============================================================
   VIKING RAID — render.js
   Canvas renderer: animated scenes, raid target, HP rings,
   damage floaters, particles, screen shake, ability FX.
   Also implements the G.fx API used by systems.js.
   New Era Studios LLC
   ============================================================ */
(function (global) {
  "use strict";

  const Render = (global.Render = {});
  let cv, ctx, W = 0, H = 0, dpr = 1;
  let images = {};
  let imgReady = {};
  let time = 0;
  let mist = [];
  let sparks = [];
  let debris = []; // spinning emblem shards on village clear
  let rings = [];
  let floaters = [];
  let shakeMag = 0;
  let auraState = { berserk: 0, valkyrie: 0, shield: 0 };
  let weather = [];
  let weatherRegion = -1;
  let lightning = 0;
  let lightningTimer = 2 + Math.random() * 4;
  let shockwaves = [];
  // Battle scene state: visible combatants and attack animations.
  let combat = { playerSwing: 0, enemySwing: 0, crewTimer: 0, enemyTimer: 0 };

  function loadImage(name, src) {
    const im = new Image();
    im.onload = function () { imgReady[name] = true; };
    im.onerror = function () { imgReady[name] = false; };
    im.src = src;
    images[name] = im;
  }

  Render.init = function (canvas) {
    cv = canvas;
    ctx = canvas.getContext("2d");
    loadImage("scene_village", "assets/scene_village.webp");
    loadImage("scene_forest", "assets/scene_forest.webp");
    loadImage("scene_fortress", "assets/scene_fortress.webp");
    loadImage("scene_frozen_shore", "assets/scene_frozen_shore.webp");
    loadImage("scene_fjords", "assets/scene_fjords.webp");
    loadImage("scene_marches", "assets/scene_marches.webp");
    loadImage("scene_cliffs", "assets/scene_cliffs.webp");
    loadImage("scene_bosslair", "assets/scene_bosslair.webp");
    loadImage("hero", "assets/hero_chieftain.webp");
    loadImage("logo", "assets/logo.webp");
    for (let i = 0; i < 26; i++) {
      mist.push({
        x: Math.random(), y: Math.random(), r: 30 + Math.random() * 80,
        s: 0.01 + Math.random() * 0.03, a: 0.04 + Math.random() * 0.08,
      });
    }
    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("orientationchange", resize);
  };

  function resize() {
    const batt = G.state && G.state.settings && G.state.settings.batterySaver;
    dpr = batt ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    const rect = cv.getBoundingClientRect();
    W = rect.width;
    H = rect.height;
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  Render.resize = resize;

  // ---- FX API (called by systems) ---------------------------------
  function spawnFloater(x, y, text, color, big) {
    if (floaters.length > CONFIG.MAX_FLOATERS) floaters.shift();
    floaters.push({ x: x, y: y, vy: -0.05 - Math.random() * 0.03, vx: (Math.random() - 0.5) * 0.04, life: 1, text: text, color: color, big: !!big });
  }
  function burst(x, y, color, count) {
    if (G.state && G.state.settings.reducedFx) count = Math.min(count, 4);
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const sp = 0.05 + Math.random() * 0.18;
      sparks.push({ x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 0.05, life: 1, color: color, size: 1.5 + Math.random() * 2.5 });
    }
  }
  function ring(x, y, color) {
    rings.push({ x: x, y: y, r: 6, life: 1, color: color });
  }
  function shake(m) { shakeMag = Math.min(18, shakeMag + m); }

  global.G.fx = {
    tapImpact: function (px, py, dmg, crit, combo) {
      const tx = px != null ? px : W / 2;
      const ty = py != null ? py : H * 0.42;
      spawnFloater(tx, ty - (combo ? Math.min(40, combo * 0.4) : 0), formatNum(dmg) + (crit ? "!" : ""), crit ? "#ffd54a" : "#ffffff", crit);
      burst(tx, ty, crit ? "#ffd54a" : "#ffb3a0", crit ? 16 : 7);
      ring(tx, ty, crit ? "rgba(255,213,74,0.9)" : "rgba(255,180,160,0.7)");
      if (crit) shake(6); else shake(2);
    },
    spawnFloater: spawnFloater,
    burst: burst,
    shake: shake,
    comboBurst: function (combo) {
      const cx = W / 2, cy = H * 0.42;
      burst(cx, cy, "#ffd54a", 26);
      ring(cx, cy, "rgba(255,213,74,0.8)");
      spawnFloater(cx, cy - 50, "COMBO x" + combo + "!", "#ffd54a", true);
      shake(5);
    },
    frenzyUp: function (stacks) {
      const cx = W / 2, cy = H * 0.42;
      const max = stacks >= CONFIG.FRENZY_MAX_STACKS;
      burst(cx, cy, max ? "#ffd870" : "#ff7a3c", 18 + stacks * 6);
      ring(cx, cy, max ? "rgba(255,216,112,0.9)" : "rgba(255,122,60,0.8)");
      spawnFloater(cx, cy - 70, max ? "MAX FRENZY!" : "FRENZY x" + stacks + "!", max ? "#ffd870" : "#ff9a5c", true);
      shake(3 + stacks);
    },
    ragnarok: function () {
      const cx = W / 2, cy = H * 0.42;
      shockwaves.push({ x: cx, y: cy, r: 10, life: 1.3, color: "#ffd870" });
      shockwaves.push({ x: cx, y: cy, r: 14, life: 1.6, color: "#ff5a3c" });
      burst(cx, cy, "#ffd870", 80);
      burst(cx, cy, "#ff5a3c", 60);
      spawnFloater(cx, cy - 70, "RAGNAROK!", "#ff8a3c", true);
      shake(16);
    },
    levelUp: function () {
      const cx = W / 2, cy = H * 0.42;
      shockwaves.push({ x: cx, y: cy, r: 10, life: 1, color: "#ffd870" });
      burst(cx, cy, "#ffd870", 50);
      spawnFloater(cx, cy - 70, "LEVEL UP!", "#ffd870", true);
      shake(8);
    },
    abilityAura: function (id) {
      if (id === "berserk") auraState.berserk = 1;
      if (id === "valkyrie") auraState.valkyrie = 1;
      shake(8);
      burst(W / 2, H * 0.42, id === "berserk" ? "#ff5a3c" : "#7fd4ff", 40);
    },
    abilityBurst: function (v) {
      burst(W / 2, H * 0.42, "#ffd54a", 50);
      shake(10);
      spawnFloater(W / 2, H * 0.42, "RAID HORN!", "#ffd54a", true);
    },
    clearBurst: function (boss) {
      const c = boss ? "#ffd54a" : "#9fe8ff";
      for (let i = 0; i < (boss ? 60 : 30); i++) burst(W / 2 + (Math.random() - 0.5) * W * 0.5, H * 0.42 + (Math.random() - 0.5) * 80, c, 1);
      // coins / shards arc upward with gravity
      const coins = boss ? 26 : 12;
      for (let i = 0; i < coins; i++) {
        sparks.push({
          x: W / 2 + (Math.random() - 0.5) * 60, y: H * 0.42,
          vx: (Math.random() - 0.5) * 0.5, vy: -0.4 - Math.random() * 0.4,
          life: 1.4, color: boss ? "#ffd54a" : "#ffe08a", size: 2.5 + Math.random() * 2, coin: true,
        });
      }
      // emblem shatter: spinning stone shards blasted outward
      const R = Math.min(W, H) * (boss ? 0.26 : 0.2);
      const n = boss ? 14 : 9;
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * Math.PI * 2 + Math.random() * 0.5;
        const sp = 2.2 + Math.random() * 3.4;
        debris.push({
          x: W / 2 + Math.cos(ang) * R * 0.4, y: H * 0.42 + Math.sin(ang) * R * 0.4,
          vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 2.6,
          rot: Math.random() * Math.PI * 2, vr: (Math.random() - 0.5) * 0.4,
          size: R * (0.10 + Math.random() * 0.14), life: 1,
          color: boss ? "#6a4a30" : "#5a5347", edge: boss ? "#ffb060" : "#9a917e",
        });
      }
      shake(boss ? 14 : 6);
    },
    retreatFx: function () {
      shake(12);
      burst(W / 2, H * 0.8, "#ff5a3c", 30);
    },
  };

  function formatNum(n) {
    n = Math.floor(n);
    if (n < 1000) return "" + n;
    const units = ["K", "M", "B", "T", "aa", "ab", "ac"];
    let u = -1;
    while (n >= 1000 && u < units.length - 1) { n /= 1000; u++; }
    return n.toFixed(n < 10 ? 1 : 0) + units[u];
  }
  Render.formatNum = formatNum;

  // Trigger a visible player strike (tap / ability burst).
  Render.swingPlayer = function () { combat.playerSwing = Math.max(combat.playerSwing, 0.22); };
  Render.swingEnemy = function () { combat.enemySwing = Math.max(combat.enemySwing, 0.22); };
  // Reset battle-scene state on village/region change or new run.
  Render.resetCombat = function () {
    combat.playerSwing = 0;
    combat.enemySwing = 0;
    combat.crewTimer = 0;
    combat.enemyTimer = 0;
  };

  // ---- Main frame --------------------------------------------------
  Render.frame = function (dtMs) {
    const dt = Math.min(0.05, dtMs / 1000);
    time += dt;
    if (!ctx) return;
    const s = G.state;
    const v = G.village;
    const reduced = s && (s.settings.reducedFx || s.settings.batterySaver);
    const reducedMotion = s && s.settings.reducedFx;

    // decay shake (off in Reduce Motion and Battery Saver)
    const sx = reduced ? 0 : (Math.random() - 0.5) * shakeMag;
    const sy = reduced ? 0 : (Math.random() - 0.5) * shakeMag;
    shakeMag *= CONFIG.SCREEN_SHAKE_DECAY;
    if (shakeMag < 0.2 || reduced) shakeMag = 0;

    ctx.save();
    ctx.translate(sx, sy);

    drawBackground();
    drawMist(dt, reduced);
    rebuildWeather(v ? v.region : 0);
    drawWeather(dt, reduced);
    drawTarget(v, dt);
    drawShip(dt);
    updateCombat(v, dt);
    drawCombatants(v);
    drawAuras(dt);

    // particles (reduced motion skips the heavy burst trails, keeps damage numbers)
    if (!reducedMotion) {
      updateSparks(dt);
      drawSparks();
      updateDebris(dt, reduced);
      drawDebris();
      updateRings(dt);
      drawRings();
      updateShockwaves(dt);
      drawShockwaves();
    }
    updateFloaters(dt);
    drawFloaters();

    // full-screen overlays (on top)
    drawOverlays(dt, reducedMotion);

    ctx.restore();

    // aura decay (for visual lerp)
    if (s) {
      auraState.berserk *= 0.96;
      auraState.valkyrie *= 0.96;
      if (s.abilities.shield.activeLeft > 0) auraState.shield = Math.min(1, auraState.shield + dt * 4);
      else auraState.shield *= 0.9;
    }
  };

  function regionArtName(region) {
    const art = DATA.regionArt(region).art;
    return images[art] ? art : "scene_village";
  }
  function artKey() {
    const v = G.village;
    if (v && v.isBoss && images["scene_bosslair"]) return "scene_bosslair";
    return regionArtName(v ? v.region : 0);
  }

  function drawBackground() {
    const v = G.village;
    const tint = DATA.regionArt(v.region).tint || "#10131f";
    // base gradient fallback
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, tint);
    g.addColorStop(1, "#05070c");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    const key = artKey();
    const im = images[key];
    if (im && imgReady[key]) {
      // cover-fit with subtle bob
      const bob = Math.sin(time * 0.6) * 4;
      const iw = im.naturalWidth, ih = im.naturalHeight;
      const scale = Math.max(W / iw, H / ih);
      const dw = iw * scale, dh = ih * scale;
      ctx.globalAlpha = 0.92;
      ctx.drawImage(im, (W - dw) / 2, (H - dh) / 2 + bob, dw, dh);
      ctx.globalAlpha = 1;
    }

    // readability gradient
    const top = ctx.createLinearGradient(0, 0, 0, H * 0.3);
    top.addColorStop(0, "rgba(5,7,12,0.75)");
    top.addColorStop(1, "rgba(5,7,12,0)");
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, W, H * 0.3);

    const bot = ctx.createLinearGradient(0, H * 0.55, 0, H);
    bot.addColorStop(0, "rgba(5,7,12,0)");
    bot.addColorStop(1, "rgba(5,7,12,0.9)");
    ctx.fillStyle = bot;
    ctx.fillRect(0, H * 0.55, W, H * 0.45);
  }

  function drawMist(dt, reduced) {
    const n = reduced ? 8 : mist.length;
    ctx.save();
    for (let i = 0; i < n; i++) {
      const m = mist[i];
      m.x += m.s * dt * 6;
      if (m.x > 1.2) m.x = -0.2;
      ctx.globalAlpha = m.a;
      ctx.fillStyle = "#cfe0ee";
      ctx.beginPath();
      ctx.arc(m.x * W, H * 0.5 + m.y * H * 0.5, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // ---- Weather (per region) ---------------------------------------
  function rebuildWeather(region) {
    if (region === weatherRegion) return;
    weatherRegion = region;
    const cfg = DATA.weatherFor(region);
    weather = [];
    if (!cfg || cfg.count <= 0) return;
    for (let i = 0; i < cfg.count; i++) {
      weather.push({ x: Math.random(), y: Math.random(), v: 0.4 + Math.random() * 0.8, s: 1 + Math.random() * 1.5 });
    }
  }
  function drawWeather(dt, reduced) {
    if (weatherRegion < 0) return;
    const cfg = DATA.weatherFor(weatherRegion);
    if (!cfg || cfg.count <= 0) return;
    const batt = G.state && G.state.settings && G.state.settings.batterySaver;
    const factor = batt ? 0.15 : (reduced ? 0.4 : 1);
    const count = Math.floor(weather.length * factor);
    ctx.save();
    ctx.strokeStyle = cfg.color;
    ctx.fillStyle = cfg.color;
    ctx.lineWidth = reduced ? 1 : 1.4;
    for (let i = 0; i < count; i++) {
      const p = weather[i];
      p.y += cfg.speed * p.v * dt * 0.9;
      p.x += cfg.wind * p.v * dt * 0.5;
      if (p.y > 1.05) { p.y = -0.05; p.x = Math.random(); }
      if (p.x > 1.05) p.x = -0.05;
      if (p.x < -0.05) p.x = 1.05;
      const x = p.x * W, y = p.y * H;
      if (cfg.len > 0) {
        ctx.globalAlpha = 0.5;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - cfg.wind * cfg.len, y + cfg.len);
        ctx.stroke();
      } else {
        ctx.globalAlpha = (cfg.glow ? 0.8 : 0.5) * p.s;
        ctx.beginPath();
        ctx.arc(x, y, (cfg.glow ? 1.6 : 1.2) * p.s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    if (cfg.lightning && !reduced) {
      lightningTimer -= dt;
      if (lightningTimer <= 0) { lightning = 0.5; lightningTimer = 3 + Math.random() * 6; }
      if (lightning > 0) {
        lightning -= dt * 1.5;
        ctx.fillStyle = "rgba(200,225,255," + Math.max(0, lightning) * 0.5 + ")";
        ctx.fillRect(0, 0, W, H);
      }
    }
  }

  // ---- Shockwaves (level-up etc.) ---------------------------------
  function updateShockwaves(dt) {
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const w = shockwaves[i];
      w.r += dt * 900;
      w.life -= dt * 1.4;
      if (w.life <= 0) shockwaves.splice(i, 1);
    }
  }
  function drawShockwaves() {
    for (let i = 0; i < shockwaves.length; i++) {
      const w = shockwaves[i];
      ctx.globalAlpha = Math.max(0, w.life);
      ctx.strokeStyle = w.color;
      ctx.lineWidth = 6 * w.life;
      ctx.beginPath(); ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // ---- Full-screen overlays (flash, region wipe, boss banner, combo) ----
  function drawOverlays(dt, reducedMotion) {
    const rt = G.runtime;
    const v = G.village;
    if (!rt) return;
    // Plunder Frenzy: burning ember vignette that intensifies with stacks
    if (rt.frenzy > 0) {
      const f = rt.frenzy / CONFIG.FRENZY_MAX_STACKS;
      const urgency = Math.max(0, 1 - rt.frenzyTimer / CONFIG.FRENZY_WINDOW_S);
      const flick = 0.85 + Math.sin(time * 11) * 0.08 + Math.sin(time * 23.7) * 0.07;
      const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * (0.44 - f * 0.06), W / 2, H / 2, Math.max(W, H) * 0.78);
      vg.addColorStop(0, "rgba(255,90,40,0)");
      vg.addColorStop(1, "rgba(255," + Math.floor(120 - f * 60) + ",30," + (0.10 + f * 0.22) * flick + ")");
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);
            // rising embers, denser at higher stacks (skipped in Reduce Motion / Battery Saver)
      if (!reducedMotion) {
      if (!drawOverlays._embers) drawOverlays._embers = [];
      const em = drawOverlays._embers;
      const want = Math.floor(6 + f * 26);
      while (em.length < want) em.push({ x: Math.random(), y: 1 + Math.random() * 0.2, s: 1 + Math.random() * 2, vx: (Math.random() - 0.5) * 0.04, vy: 0.06 + Math.random() * 0.12 });

      ctx.save();
      for (let i = em.length - 1; i >= 0; i--) {
        const p = em[i];
        p.y -= p.vy * dt; p.x += p.vx * dt + Math.sin(time * 3 + i) * 0.0004;
        if (p.y < -0.05) { if (em.length > want) { em.splice(i, 1); continue; } p.y = 1.02; p.x = Math.random(); }
        ctx.globalAlpha = Math.min(0.8, 0.25 + f * 0.5) * Math.min(1, p.y * 3);
        ctx.fillStyle = i % 3 ? "#ff9a3c" : "#ffd54a";
        ctx.beginPath(); ctx.arc(p.x * W, p.y * H, p.s * (1 + f * 0.6), 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
      }
      // frenzy banner: stacks + draining window bar
      const bx = W / 2, by = H * 0.132;
      const pulse = rt.frenzy >= CONFIG.FRENZY_MAX_STACKS ? 1 + Math.sin(time * 8) * 0.05 : 1;
      ctx.save();
      ctx.translate(bx, by); ctx.scale(pulse, pulse);
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      const label = "🔥 PLUNDER FRENZY x" + rt.frenzy;
      ctx.font = "bold " + Math.max(13, Math.floor(W * 0.042)) + "px 'Cinzel', serif";
      const tw = ctx.measureText(label).width + 34;
      ctx.fillStyle = "rgba(40,8,0," + (0.55 + urgency * 0.25) + ")";
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-tw / 2, -19, tw, 38, 19) : ctx.rect(-tw / 2, -19, tw, 38);
      ctx.fill();
      ctx.strokeStyle = rt.frenzy >= CONFIG.FRENZY_MAX_STACKS ? "#ffd870" : "#ff7a3c";
      ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = rt.frenzy >= CONFIG.FRENZY_MAX_STACKS ? "#ffd870" : "#ffb480";
      ctx.fillText(label, 0, 0);
      // draining time bar under the banner
      const bw2 = tw - 20, frac = Math.max(0, rt.frenzyTimer / CONFIG.FRENZY_WINDOW_S);
      ctx.fillStyle = "rgba(255,255,255,0.18)";
      ctx.fillRect(-bw2 / 2, 22, bw2, 4);
      ctx.fillStyle = frac < 0.3 ? "#ff5a3c" : "#ffd870";
      ctx.fillRect(-bw2 / 2, 22, bw2 * frac, 4);
      ctx.restore();
    }
    if (rt.flash > 0 && !reducedMotion) {
      ctx.fillStyle = "rgba(255,240,200," + Math.min(0.5, rt.flash * 0.6) + ")";
      ctx.fillRect(0, 0, W, H);
    }
    if (rt.regionWipe > 0) {
      const a = rt.regionWipe / 0.7;
      const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.1, W / 2, H / 2, H * 0.8);
      g.addColorStop(0, "rgba(255,240,200,0)");
      g.addColorStop(1, "rgba(255,240,200," + a * 0.5 + ")");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    if (rt.bossBanner > 0 && v && v.isBoss) {
      const t = 1.5 - rt.bossBanner;
      const inP = Math.min(1, t / 0.35);
      const outP = rt.bossBanner < 0.4 ? rt.bossBanner / 0.4 : 1;
      const a = Math.min(inP, outP);
      const slide = (1 - inP) * 60;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = "rgba(120,10,10," + 0.55 * a + ")";
      ctx.fillRect(0, H * 0.3 + slide, W, 70);
      ctx.fillStyle = "#ff5a3c";
      ctx.fillRect(0, H * 0.3 + slide, W, 3);
      ctx.fillRect(0, H * 0.3 + 67 + slide, W, 3);
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillStyle = "#ffe9c7";
      ctx.font = "bold " + Math.max(18, Math.floor(W * 0.06)) + "px 'Cinzel', serif";
      ctx.fillText("☠  BOSS LAIR  ☠", W / 2, H * 0.3 + 26 + slide);
      ctx.font = Math.max(11, Math.floor(W * 0.035)) + "px sans-serif";
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.fillText(v.name, W / 2, H * 0.3 + 50 + slide);
      ctx.restore();
    }
    if (rt.combo > 1) {
      const mult = Math.min(CONFIG.COMBO_MULT_CAP, 1 + rt.combo * CONFIG.COMBO_MULT_PER_HIT);
      const cx = W / 2, cy = H * 0.42 + Math.min(W, H) * 0.3;
      const heat = Math.min(1, rt.combo / 100);
      ctx.save();
      ctx.globalAlpha = Math.min(1, rt.combo / 5);
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.font = "bold " + (16 + heat * 10) + "px sans-serif";
      ctx.fillStyle = heat > 0.6 ? "#ff5a3c" : "#ffd54a";
      ctx.fillText(rt.combo + " HITS  ·  " + mult.toFixed(2) + "x", cx, cy);
      const bw = 120, bf = Math.max(0, rt.comboTimer / (CONFIG.COMBO_WINDOW_MS / 1000));
      ctx.fillStyle = "rgba(255,255,255,0.15)";
      ctx.fillRect(cx - bw / 2, cy + 14, bw, 4);
      ctx.fillStyle = heat > 0.6 ? "#ff5a3c" : "#ffd54a";
      ctx.fillRect(cx - bw / 2, cy + 14, bw * bf, 4);
      ctx.restore();
    }
  }

  // ---- Emblem cracks at low HP ------------------------------------
  function drawCracks(cx, cy, R, frac) {
    if (frac > 0.66) return;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = "rgba(0,0,0,0.55)";
    ctx.lineWidth = Math.max(1, R * 0.02);
    const cracks = frac < 0.25 ? 5 : frac < 0.5 ? 3 : 1;
    for (let i = 0; i < cracks; i++) {
      const a = (i / cracks) * Math.PI * 2 + 0.3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      for (let s = 1; s <= 3; s++) {
        const rr = R * 0.92 * (s / 3);
        const aa = a + Math.sin(i * 7 + s * 3) * 0.3;
        ctx.lineTo(Math.cos(aa) * rr, Math.sin(aa) * rr);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function hpColor(frac) {
    if (frac > 0.5) return "#5fd17a";
    if (frac > 0.25) return "#e0c14a";
    return "#e0533d";
  }

  // --- Battle scene: visible combatants & attack animations ---------
  function updateCombat(v, dt) {
    const s = G.state;
    const d = G.derived;
    // decay swings
    if (combat.playerSwing > 0) combat.playerSwing = Math.max(0, combat.playerSwing - dt * 2.2);
    if (combat.enemySwing > 0) combat.enemySwing = Math.max(0, combat.enemySwing - dt * 2.2);
    // crew attack rhythm: a visible strike on each crew interval
    if (d && s) {
      combat.crewTimer += dt;
      const iv = Math.max(0.35, d.crewInterval || 1);
      if (combat.crewTimer >= iv) {
        combat.crewTimer = 0;
        combat.playerSwing = Math.max(combat.playerSwing, 0.2);
        const cx = W / 2, cy = H * 0.42;
        const reducedFx = !!(s.settings && (s.settings.reducedFx || s.settings.batterySaver));
        if (G.fx && !reducedFx) G.fx.burst(cx, cy, "#9fe8ff", 6);
      }
    }
    // enemy attack rhythm: a visible swing on a steady cadence
    combat.enemyTimer += dt;
    if (combat.enemyTimer >= 1.1) {
      combat.enemyTimer = 0;
      Render.swingEnemy();
    }
  }

  function drawCombatants(v) {
    if (!v) return;
    const cx = W / 2, cy = H * 0.42;
    const baseR = Math.min(W, H) * (v.isBoss ? 0.26 : 0.2);
    const reduced = G.state && G.state.settings && (G.state.settings.reducedFx || G.state.settings.batterySaver);

    // Viking warrior on the left
    const vx = W * 0.16;
    const vy = cy + baseR * 0.9;
    const bob = reduced ? 0 : Math.sin(time * 3) * 3;
    const swing = combat.playerSwing;
    // body
    ctx.save();
    ctx.translate(vx, vy + bob);
    // shadow
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath(); ctx.ellipse(0, baseR * 0.55, baseR * 0.45, baseR * 0.12, 0, 0, Math.PI * 2); ctx.fill();
    // legs
    ctx.fillStyle = "#3a2a1a";
    ctx.fillRect(-baseR * 0.18, baseR * 0.05, baseR * 0.12, baseR * 0.5);
    ctx.fillRect(baseR * 0.06, baseR * 0.05, baseR * 0.12, baseR * 0.5);
    // torso (hero image if available)
    const himg = images.hero;
    if (himg && imgReady.hero) {
      const iw = baseR * 1.1, ih = baseR * 1.5;
      ctx.drawImage(himg, -iw / 2, -ih * 0.85, iw, ih);
    } else {
      ctx.fillStyle = "#5a7a9a";
      ctx.fillRect(-baseR * 0.35, -baseR * 0.7, baseR * 0.7, baseR * 0.8);
    }
    // sword arm swing
    ctx.save();
    const ang = swing > 0 ? -0.9 + (1 - swing / 0.22) * 1.6 : -0.4;
    ctx.translate(baseR * 0.35, -baseR * 0.25);
    ctx.rotate(ang);
    ctx.strokeStyle = "#cfd8e3";
    ctx.lineWidth = Math.max(2, baseR * 0.06);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(baseR * 0.9, 0); ctx.stroke();
    // blade edge
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = Math.max(1, baseR * 0.02);
    ctx.beginPath(); ctx.moveTo(baseR * 0.1, -baseR * 0.04); ctx.lineTo(baseR * 0.9, -baseR * 0.04); ctx.stroke();
    ctx.restore();
    ctx.restore();

    // attack slash from viking to target when swinging
    if (swing > 0.02 && !reduced) {
      const a = 1 - swing / 0.22;
      ctx.globalAlpha = Math.max(0, 0.9 - a * 0.9);
      ctx.strokeStyle = "#9fe8ff";
      ctx.lineWidth = Math.max(2, baseR * 0.08);
      ctx.beginPath();
      ctx.moveTo(vx + baseR * 0.6, vy - baseR * 0.2);
      ctx.quadraticCurveTo(cx - baseR * 0.6, cy - baseR * 0.6, cx - baseR * 0.2, cy);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Enemy raider on the right (boss = larger, redder)
    const ex = W * 0.84;
    const ey = cy + baseR * 0.9;
    const ebob = reduced ? 0 : Math.sin(time * 2.6 + 1) * 3;
    const eswing = combat.enemySwing;
    ctx.save();
    ctx.translate(ex, ey + ebob);
    // shadow
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath(); ctx.ellipse(0, baseR * 0.55, baseR * 0.45, baseR * 0.12, 0, 0, Math.PI * 2); ctx.fill();
    // body silhouette
    ctx.fillStyle = v.isBoss ? "#5a1a1a" : "#3a3a3a";
    ctx.beginPath(); ctx.arc(0, -baseR * 0.85, baseR * 0.32, 0, Math.PI * 2); ctx.fill(); // head
    ctx.fillRect(-baseR * 0.32, -baseR * 0.55, baseR * 0.64, baseR * 0.85); // body
    // weapon arm swing toward player/ship
    ctx.save();
    const eang = eswing > 0 ? 0.9 - (1 - eswing / 0.22) * 1.6 : 0.4;
    ctx.translate(-baseR * 0.3, -baseR * 0.2);
    ctx.rotate(eang);
    ctx.strokeStyle = v.isBoss ? "#ff6a4a" : "#caa24a";
    ctx.lineWidth = Math.max(2, baseR * 0.06);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-baseR * 0.9, 0); ctx.stroke();
    ctx.restore();
    ctx.restore();
  }

  function drawTarget(v, dt) {
    if (!v) return;
    const cx = W / 2;
    const cy = H * 0.42;
    const baseR = Math.min(W, H) * (v.isBoss ? 0.26 : 0.2);
    // wobble decay
    v.wobble *= 0.86;
    v.hitFlash *= 0.86;
    const pulse = 1 + Math.sin(time * 2.2) * 0.02 + v.wobble * 0.12;
    const R = baseR * pulse;

    // outer glow
    const glow = ctx.createRadialGradient(cx, cy, R * 0.4, cx, cy, R * 1.8);
    const gc = v.isBoss ? "rgba(255,90,60," : "rgba(120,180,255,";
    glow.addColorStop(0, gc + (0.35 + v.hitFlash * 0.4) + ")");
    glow.addColorStop(1, gc + "0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx, cy, R * 1.8, 0, Math.PI * 2); ctx.fill();

    // emblem disc
    ctx.save();
    ctx.translate(cx, cy);
    const squash = 1 - v.wobble * 0.08;
    ctx.scale(pulse, pulse * squash);
    // disc
    const dg = ctx.createRadialGradient(0, -R * 0.3, R * 0.2, 0, 0, R);
    dg.addColorStop(0, "#2a2118");
    dg.addColorStop(1, "#120d09");
    ctx.fillStyle = dg;
    ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill();
    // hit flash overlay
    if (v.hitFlash > 0.02) {
      ctx.fillStyle = "rgba(255,240,200," + (v.hitFlash * 0.6) + ")";
      ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill();
    }
    // runic border
    ctx.lineWidth = R * 0.06;
    ctx.strokeStyle = v.isBoss ? "#ff6a4a" : "#caa24a";
    ctx.beginPath(); ctx.arc(0, 0, R * 0.92, 0, Math.PI * 2); ctx.stroke();
    // inner ring
    ctx.lineWidth = R * 0.02;
    ctx.strokeStyle = "rgba(255,255,255,0.15)";
    ctx.beginPath(); ctx.arc(0, 0, R * 0.74, 0, Math.PI * 2); ctx.stroke();

    // glyph (rotating rune marks)
    ctx.save();
    ctx.rotate(time * 0.3);
    ctx.strokeStyle = "rgba(202,162,74,0.5)";
    ctx.lineWidth = R * 0.03;
    const marks = v.isBoss ? 8 : 6;
    for (let i = 0; i < marks; i++) {
      const a = (i / marks) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * R * 0.82, Math.sin(a) * R * 0.82);
      ctx.lineTo(Math.cos(a) * R * 0.92, Math.sin(a) * R * 0.92);
      ctx.stroke();
    }
    ctx.restore();

    // center icon
    ctx.font = "" + Math.floor(R * 0.7) + "px serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(v.isBoss ? "☠" : "⚔", 0, R * 0.04);
    ctx.restore();

    // HP ring arc around emblem
    const frac = Math.max(0, v.hp / v.maxHp);
    ctx.lineWidth = Math.max(6, R * 0.12);
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.beginPath(); ctx.arc(cx, cy, R * 1.18, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = hpColor(frac);
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.18, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    ctx.stroke();
    drawCracks(cx, cy, R, frac);

    // name plate
    ctx.textAlign = "center";
    ctx.fillStyle = v.isBoss ? "#ff8a6a" : "#ffe9c7";
    ctx.font = "bold " + Math.max(13, Math.floor(W * 0.045)) + "px 'Cinzel', serif";
    ctx.fillText(v.name, cx, cy - R * 1.55);
    // boss state indicator above the name
    if (v.isBoss) {
      if (v.stagger > 0) {
        ctx.fillStyle = "rgba(120,210,255," + (0.65 + Math.sin(time * 10) * 0.3) + ")";
        ctx.font = "bold " + Math.max(11, Math.floor(W * 0.03)) + "px sans-serif";
        ctx.fillText("STAGGERED — BURST NOW!", cx, cy - R * 1.55 - 16);
      } else if (v.fury) {
        ctx.fillStyle = "rgba(255,70,40," + (0.65 + Math.sin(time * 10) * 0.3) + ")";
        ctx.font = "bold " + Math.max(11, Math.floor(W * 0.03)) + "px sans-serif";
        ctx.fillText("ENRAGED — defenses furious!", cx, cy - R * 1.55 - 16);
      }
    }
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.font = "" + Math.max(10, Math.floor(W * 0.03)) + "px sans-serif";
    ctx.fillText(
      (v.isBoss ? "BOSS LAIR · " : "") + formatNum(Math.max(0, v.hp)) + " / " + formatNum(v.maxHp),
      cx, cy + R * 1.55
    );
    // treasure-cache marker (bobbing coin bag above the target)
    if (window.Sys && Sys.isCacheVillage && Sys.isCacheVillage(v.region, v.index) && !v.isBoss) {
      const bob = Math.sin(time * 3) * 5;
      ctx.font = "" + Math.max(18, Math.floor(W * 0.055)) + "px serif";
      ctx.fillText("💰", cx + R * 0.98, cy - R * 0.98 + bob);
    }
    // modifier badge
    if (v.mod && v.mod.id && v.mod.id !== "none") {
      const my = cy + R * 1.55 + 20;
      ctx.font = "" + Math.max(11, Math.floor(W * 0.03)) + "px sans-serif";
      const label = v.mod.icon + " " + v.mod.name;
      const tw = ctx.measureText(label).width + 24;
      ctx.fillStyle = "rgba(0,0,0,0.5)";
      roundRect(ctx, cx - tw / 2, my - 12, tw, 24, 12); ctx.fill();
      ctx.fillStyle = v.fury ? "#ff8a6a" : "#ffd870";
      ctx.textBaseline = "middle";
      ctx.fillText(label, cx, my);
      ctx.textBaseline = "alphabetic";
    }
  }

  function drawShip(dt) {
    const s = G.state;
    const d = G.derived;
    if (!s || !d) return;
    // ship hp bar
    const frac = Math.max(0, s.shipHp / d.shipMaxHp);
    const bw = W * 0.78, bh = 16, bx = (W - bw) / 2, by = H - 34;
    ctx.fillStyle = "rgba(0,0,0,0.5)";
    roundRect(bx - 2, by - 2, bw + 4, bh + 4, 8); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    roundRect(bx, by, bw, bh, 6); ctx.fill();
    ctx.fillStyle = hpColor(frac);
    roundRect(bx, by, bw * frac, bh, 6); ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = "bold 11px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("LONGSHIP  " + Math.ceil(s.shipHp) + " / " + Math.ceil(d.shipMaxHp), W / 2, by + bh / 2);

    // shield wall indicator
    if (s.abilities.shield.activeLeft > 0) {
      ctx.strokeStyle = "rgba(120,210,255," + (0.5 + Math.sin(time * 8) * 0.2) + ")";
      ctx.lineWidth = 3;
      roundRect(bx - 6, by - 6, bw + 12, bh + 12, 10);
      ctx.stroke();
    }
  }

  function drawAuras(dt) {
    // berserk red vignette
    if (auraState.berserk > 0.02) {
      const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, H * 0.75);
      g.addColorStop(0, "rgba(255,60,30,0)");
      g.addColorStop(1, "rgba(255,40,20," + (0.4 * auraState.berserk) + ")");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    if (auraState.valkyrie > 0.02) {
      const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, H * 0.75);
      g.addColorStop(0, "rgba(120,210,255,0)");
      g.addColorStop(1, "rgba(80,170,255," + (0.4 * auraState.valkyrie) + ")");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
  }

  function updateSparks(dt) {
    const reduced = G.state && G.state.settings.reducedFx;
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.x += p.vx; p.y += p.vy;
      p.vy += p.coin ? 0.02 : 0.004;
      p.life -= dt * (reduced ? 3 : p.coin ? 1.1 : 1.6);
      if (p.life <= 0) sparks.splice(i, 1);
    }
  }
  function drawSparks() {
    for (let i = 0; i < sparks.length; i++) {
      const p = sparks[i];
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function updateDebris(dt, reduced) {
    for (let i = debris.length - 1; i >= 0; i--) {
      const p = debris[i];
      p.x += p.vx; p.y += p.vy;
      p.vy += 0.14;          // heavy gravity — chunks feel weighty
      p.vx *= 0.995;
      p.rot += p.vr;
      p.life -= dt * (reduced ? 2.4 : 0.8);
      if (p.life <= 0 || p.y > H + 60) debris.splice(i, 1);
    }
  }
  function drawDebris() {
    for (let i = 0; i < debris.length; i++) {
      const p = debris[i];
      const a = Math.max(0, Math.min(1, p.life * 1.4));
      ctx.save();
      ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.globalAlpha = a;
      const s = p.size;
      ctx.fillStyle = p.color;
      ctx.strokeStyle = p.edge; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-s * 0.6, -s * 0.4);
      ctx.lineTo(s * 0.55, -s * 0.55);
      ctx.lineTo(s * 0.4, s * 0.5);
      ctx.lineTo(-s * 0.35, s * 0.6);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
  function updateRings(dt) {
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.r += dt * 260; r.life -= dt * 2.2;
      if (r.life <= 0) rings.splice(i, 1);
    }
  }
  function drawRings() {
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      ctx.globalAlpha = Math.max(0, r.life);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 3 * r.life;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  function updateFloaters(dt) {
    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i];
      f.x += f.vx; f.y += f.vy;
      f.life -= dt / (CONFIG.FLOATER_LIFE_MS / 1000);
      if (f.life <= 0) floaters.splice(i, 1);
    }
  }
  function drawFloaters() {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < floaters.length; i++) {
      const f = floaters[i];
      const a = Math.max(0, f.life);
      ctx.globalAlpha = a;
      const size = f.big ? 26 : 18;
      ctx.font = "bold " + size + "px sans-serif";
      ctx.fillStyle = "rgba(0,0,0," + (0.5 * a) + ")";
      ctx.fillText(f.text, f.x + 1, f.y + 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  function roundRect(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
})(typeof window !== "undefined" ? window : this);
