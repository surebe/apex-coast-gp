// APEX COAST GP — Stage 2: painting-method scene system.
// The world is a loop of PAINTINGS (one per circuit sector). The copper
// hero sprite + bronze HUD persist across all of them. An auto-demo
// travels the circuit: each sector holds ~6 s with a slow push-in,
// then a warm 600 ms crossfade hands over to the next sector.
// ?sector=start|seaside|forest|hairpin stages one sector statically.
(function () {
  var canvas = document.getElementById('scene');
  var ctx = canvas.getContext('2d');
  var W = 1280, H = 720;

  var COMBINED = new URLSearchParams(location.search).get('shot') === 'combined';

  // pack staging (?sector=<id>&pack=1): a race in progress in every
  // sector — the full field on the road, not just the hero. The seaside
  // pack frame IS the combined NOS staging, HUD treatment included.
  var Q = new URLSearchParams(location.search);
  var PACK = Q.get('pack') === '1';
  var PACK_SEASIDE = PACK && Q.get('sector') === 'seaside';

  // speed bar segments (static staged value: 212 of ~280 -> 11 of 14 lit;
  // combined NOS frame: full bar)
  var bar = document.getElementById('speedbar');
  for (var i = 0; i < 14; i++) {
    var seg = document.createElement('i');
    if (i < 11 || COMBINED || PACK_SEASIDE) seg.className = 'on';
    bar.appendChild(seg);
  }
  var chip = document.getElementById('sectorchip');
  if (COMBINED || PACK_SEASIDE) {
    // HUD as in the NOS concept frame: 268 km/h, gauge arc full, no sector chip
    document.getElementById('speednum').innerHTML = '268 <small>km/h</small>';
    document.querySelector('#gauge .ring.lit').style.clipPath = 'inset(0 0 0 0)';
    chip.style.display = 'none';
    // full-frame warm vignette over the HUD too (combined frame only)
    var vig = document.createElement('div');
    vig.style.cssText = 'position:absolute;inset:0;pointer-events:none;' +
      'background:radial-gradient(ellipse at 50% 44%, rgba(0,0,0,0) 56%, rgba(22,10,2,0.36) 100%);';
    document.getElementById('stage').appendChild(vig);
  }

  var SECTORS = [
    { id: 'start',   name: 'START-FINISH',    src: 'assets/scene-start.webp' },
    { id: 'seaside', name: 'SEASIDE STRAIGHT', src: 'assets/scene.webp' },
    { id: 'forest',  name: 'FOREST S-CURVES',  src: 'assets/scene-forest.webp' },
    { id: 'hairpin', name: 'CLIFF HAIRPIN',    src: 'assets/scene-hairpin.webp' }
  ];
  // painted gantry beam in the start painting, as fractions of the image
  // (measured from the painting: checker band u .424-.595, v .347-.366)
  var GANTRY = { u0: 0.424, v0: 0.347, u1: 0.595, v1: 0.366 };

  var HOLD = 6000, FADE = 600;

  var params = new URLSearchParams(location.search);
  var staticIdx = -1;
  SECTORS.forEach(function (s, i) { if (params.get('sector') === s.id) staticIdx = i; });

  var hero = new Image();
  var images = SECTORS.map(function (s) { var im = new Image(); im.src = s.src; return im; });
  function loadAsset(src) { var im = new Image(); im.src = src; return im; }
  var rivals = {
    yellow: loadAsset('assets/rival-yellow.webp'),
    green: loadAsset('assets/rival-green.webp'),
    white: loadAsset('assets/rival-white.webp'),
    blue: loadAsset('assets/rival-blue.webp'),
    black: loadAsset('assets/rival-black.webp')
  };
  var flameA = loadAsset('assets/flame-a.webp');
  var flameB = loadAsset('assets/flame-b.webp');
  var toLoad = images.concat([hero, rivals.yellow, rivals.green, rivals.white,
    rivals.blue, rivals.black, flameA, flameB]);
  var loaded = 0;
  hero.src = 'assets/hero.webp';

  function coverRect(img, zoom) {
    var s = Math.max(W / img.naturalWidth, H / img.naturalHeight) * zoom;
    var dw = img.naturalWidth * s, dh = img.naturalHeight * s;
    // zoom anchored on the road's vanishing area (centre, 55% height);
    // the game nudges the anchor sideways as the hero steers
    var ax = W * 0.5 + (window.__sceneShift || 0), ay = H * 0.55;
    return { x: ax - dw * 0.5, y: ay - dh * 0.55, w: dw, h: dh };
  }

  function drawFinishPlate(rect, alpha) {
    var bx = rect.x + GANTRY.u0 * rect.w, bw = (GANTRY.u1 - GANTRY.u0) * rect.w;
    var by = rect.y + GANTRY.v0 * rect.h, bh = (GANTRY.v1 - GANTRY.v0) * rect.h;
    var pw = bw * 0.56, ph = bh * 1.7;
    var px = bx + (bw - pw) / 2, py = by + (bh - ph) / 2;
    ctx.save();
    ctx.globalAlpha = alpha;
    var g = ctx.createLinearGradient(0, py, 0, py + ph);
    g.addColorStop(0, '#2c1e0f');
    g.addColorStop(1, '#17100a');
    ctx.fillStyle = g;
    ctx.strokeStyle = 'rgba(255,176,58,0.85)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffb03a';
    ctx.font = '800 ' + Math.max(9, ph * 0.52) + 'px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    try { ctx.letterSpacing = '2px'; } catch (e) {}
    ctx.fillText('FINISH', px + pw / 2, py + ph / 2 + 1);
    ctx.restore();
  }

  function drawScene(idx, zoom, alpha) {
    var img = images[idx];
    var rect = coverRect(img, zoom);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h);
    ctx.restore();
    if (SECTORS[idx].id === 'start' && alpha > 0.01) drawFinishPlate(rect, alpha);
  }

  function drawHero() {
    var pose = window.__heroPose || { cx: 628, bottom: 706, w: 445 };
    var carW = pose.w;
    var carH = carW * hero.naturalHeight / hero.naturalWidth;
    var carX = pose.cx - carW / 2;
    var carBottom = pose.bottom;
    var carY = carBottom - carH;

    // soft dark contact shadow pooled under the car
    ctx.save();
    ctx.translate(pose.cx, carBottom - 6);
    ctx.scale(1, 0.16);
    var g = ctx.createRadialGradient(0, 0, 10, 0, 0, carW * 0.58);
    g.addColorStop(0, 'rgba(8,4,2,0.62)');
    g.addColorStop(0.55, 'rgba(8,4,2,0.38)');
    g.addColorStop(1, 'rgba(8,4,2,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, carW * 0.58, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // faint warm sheen reflection of the car on the sunlit asphalt
    ctx.save();
    ctx.globalAlpha = 0.10;
    ctx.translate(0, carBottom + (carBottom - carY));
    ctx.scale(1, -0.35);
    ctx.drawImage(hero, carX, carY, carW, carH);
    ctx.restore();

    ctx.drawImage(hero, carX, carY, carW, carH);
  }

  // ---- combined staging helpers (?shot=combined) ----
  // exhaust positions shared by the whole car family, as sprite fractions
  var EXH = { uL: 0.39, uR: 0.645, v: 0.71 };

  function drawShadow(cx, bottom, w, strength) {
    ctx.save();
    ctx.translate(cx, bottom - 4);
    ctx.scale(1, 0.16);
    var g = ctx.createRadialGradient(0, 0, 6, 0, 0, w * 0.58);
    g.addColorStop(0, 'rgba(8,4,2,' + (0.62 * strength) + ')');
    g.addColorStop(0.55, 'rgba(8,4,2,' + (0.38 * strength) + ')');
    g.addColorStop(1, 'rgba(8,4,2,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, w * 0.58, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawCar(img, cx, bottom, w) {
    var h = w * img.naturalHeight / img.naturalWidth;
    drawShadow(cx, bottom, w, 1);
    ctx.drawImage(img, cx - w / 2, bottom - h, w, h);
    return { x: cx - w / 2, y: bottom - h, w: w, h: h };
  }

  // one flame tongue: bright base pinned at (ex, ey), jetting away at
  // angleDeg (90 = straight down-screen, toward the camera).
  // NOS LAW (the owner's ruling): the fire must read like the
  // reference frame — a turbulent ORANGE plume, ragged and lit from
  // inside, never a smooth white fireball and never a stiff ribbon.
  // Sprite tongues failed both tests (white core, cut-straight
  // silhouette), so the plume is built from overlapping gradient
  // blobs along a jittered spine: white survives only as a fingertip
  // at the mouth; the body runs yellow -> orange -> deep red and
  // dissolves at the tip.
  // Ragged turbulent plume: the reference fire is a wide, ragged,
  // forked tongue with a bright heart and sparks flying off it — not
  // a smooth teardrop. Each tongue is a filled path whose edges are
  // jittered per segment, so the silhouette stays torn; three
  // nested tongues (deep red outer, orange middle, pale core) give
  // the fire its structure, and sparks break the outline apart.
  function drawFlame(img, ex, ey, len, angleDeg, thick, flick) {
    function hash(n) { var s = Math.sin(n * 127.1 + flick * 13.7) * 43758.5453; return s - Math.floor(s); }
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    // warm light pooled at the exhaust so the flame melts into the scene
    var g = ctx.createRadialGradient(ex, ey, 2, ex, ey, len * 0.55);
    g.addColorStop(0, 'rgba(255,160,50,0.36)');
    g.addColorStop(0.5, 'rgba(255,110,20,0.16)');
    g.addColorStop(1, 'rgba(255,90,10,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(ex, ey, len * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.translate(ex, ey);
    ctx.rotate(angleDeg * Math.PI / 180);
    ctx.globalCompositeOperation = 'source-over';
    // one jagged tongue along +x: length L, base half-width W,
    // mouth/mid/tip colors; edges jittered so no two frames match.
    function tongue(L, W, cols, seed) {
      var segs = 9, left = [], right = [], i, t, wdt, cxp, cyp;
      for (i = 0; i <= segs; i++) {
        t = i / segs;
        wdt = W * Math.pow(Math.sin(Math.PI * (0.10 + 0.90 * t)), 0.7) * (0.55 + 0.9 * hash(seed + i * 3.1));
        cxp = L * t;
        cyp = (hash(seed + i * 7.7) - 0.5) * W * 0.9 * (0.3 + t);
        left.push([cxp, cyp - wdt]);
        right.push([cxp, cyp + wdt]);
      }
      var grad = ctx.createLinearGradient(0, 0, L, 0);
      grad.addColorStop(0, cols[0]);
      grad.addColorStop(0.35, cols[1]);
      grad.addColorStop(1, cols[2]);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      for (i = 0; i <= segs; i++) ctx.lineTo(left[i][0], left[i][1]);
      for (i = segs; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
      ctx.closePath();
      ctx.fill();
    }
    tongue(len, thick * 13, ['rgba(255,190,80,0.95)', 'rgba(250,120,26,0.92)', 'rgba(190,40,6,0.85)'], 11);
    tongue(len * 0.82, thick * 8.5, ['rgba(255,230,160,0.95)', 'rgba(255,170,50,0.9)', 'rgba(230,90,10,0.8)'], 47);
    tongue(len * 0.55, thick * 4.5, ['rgba(255,244,200,0.95)', 'rgba(255,205,90,0.9)', 'rgba(255,140,30,0.75)'], 83);
    // sparks thrown off the plume, brightest near the mouth
    for (var i = 0; i < 10; i++) {
      var st = 0.25 + hash(200 + i * 5.3) * 0.75;
      var sx = len * st + (hash(300 + i * 9.1) - 0.5) * len * 0.22;
      var sy = (hash(400 + i * 3.7) - 0.5) * thick * 34 * st;
      var sr = 1 + hash(500 + i * 2.9) * 2.2;
      ctx.fillStyle = 'rgba(255,' + (190 + Math.floor(hash(600 + i) * 50)) + ',90,' + (0.5 + 0.5 * hash(700 + i * 4.4)).toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // both exhausts of one car; tongues splayed outward by `splay` degrees
  // and flickering against each other (scale phase offset per side).
  // With `fan`, each exhaust also gets a wider-angled side tongue, so
  // the pair reads as one turbulent plume instead of two thin jets.
  function carFlames(rect, len, thick, t, splay, fan) {
    var ey = rect.y + EXH.v * rect.h;
    var fL = 1 + 0.10 * Math.sin(t * 0.055);
    var fR = 1 + 0.10 * Math.sin(t * 0.055 + 2.4);
    var exL = rect.x + EXH.uL * rect.w, exR = rect.x + EXH.uR * rect.w;
    if (fan) {
      drawFlame(flameB, exL, ey, len * 0.82 * fR, 90 + splay + 13, thick * 0.9, fL);
      drawFlame(flameA, exR, ey, len * 0.82 * fL, 90 - splay - 13, thick * 0.9, fR);
    }
    drawFlame(flameA, exL, ey, len * fL, 90 + splay, thick, fR);
    drawFlame(flameB, exR, ey, len * fR, 90 - splay, thick, fL);
  }

  // warm speed streaks radiating from the road's vanishing point,
  // densest along the frame edges and the foreground road. Drawn over
  // the painting but UNDER every car, so no streak crosses a car body.
  function drawStreaks() {
    var seed = 1234567;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    var VP = { x: 700, y: 300 };
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.lineCap = 'round';
    function streak(x, y, len, wdt, alpha) {
      var ang = Math.atan2(y - VP.y, x - VP.x) + (rnd() - 0.5) * 0.05;
      var dx = Math.cos(ang), dy = Math.sin(ang);
      var x0 = x - dx * len / 2, y0 = y - dy * len / 2;
      var x1 = x + dx * len / 2, y1 = y + dy * len / 2;
      var g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, 'rgba(255,196,96,0)');
      g.addColorStop(0.5, 'rgba(255,196,96,' + alpha + ')');
      g.addColorStop(1, 'rgba(255,196,96,0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = wdt;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
    var i;
    // foreground road, left + right of the hero — the densest field
    for (i = 0; i < 26; i++) streak(-60 + rnd() * 500, 465 + rnd() * 260, 100 + rnd() * 280, 1.5 + rnd() * 2.6, 0.12 + rnd() * 0.22);
    for (i = 0; i < 26; i++) streak(840 + rnd() * 500, 465 + rnd() * 260, 100 + rnd() * 280, 1.5 + rnd() * 2.6, 0.12 + rnd() * 0.22);
    // frame edges: cliff band left, sea band right
    for (i = 0; i < 13; i++) streak(-40 + rnd() * 330, 110 + rnd() * 350, 70 + rnd() * 170, 1.2 + rnd() * 2.0, 0.08 + rnd() * 0.16);
    for (i = 0; i < 13; i++) streak(990 + rnd() * 330, 110 + rnd() * 350, 70 + rnd() * 170, 1.2 + rnd() * 2.0, 0.08 + rnd() * 0.16);
    // sparse short streaks on the mid road, behind the field
    for (i = 0; i < 8; i++) streak(380 + rnd() * 520, 320 + rnd() * 140, 40 + rnd() * 90, 1.0 + rnd() * 1.4, 0.07 + rnd() * 0.12);
    ctx.restore();
  }

  // broad warm light pooled on the asphalt under/behind the hero,
  // thrown onto the road by the NOS flames
  function drawGlowPool(cx, cy, r) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.translate(cx, cy);
    ctx.scale(1, 0.38);
    var g = ctx.createRadialGradient(0, 0, 10, 0, 0, r);
    g.addColorStop(0, 'rgba(255,150,45,0.42)');
    g.addColorStop(0.55, 'rgba(255,110,25,0.19)');
    g.addColorStop(1, 'rgba(255,90,10,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // warm grade for the combined frame only: an overlay contrast pass,
  // deepened lower shadows and a vignette, so the fire pops
  function drawGrade() {
    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    ctx.globalAlpha = 0.35;
    var og = ctx.createLinearGradient(0, 0, 0, H);
    og.addColorStop(0, 'rgba(255,176,92,0.55)');
    og.addColorStop(0.5, 'rgba(140,110,90,0.35)');
    og.addColorStop(1, 'rgba(52,26,10,0.60)');
    ctx.fillStyle = og;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    ctx.save();
    var bg = ctx.createLinearGradient(0, H * 0.5, 0, H);
    bg.addColorStop(0, 'rgba(14,6,1,0)');
    bg.addColorStop(1, 'rgba(14,6,1,0.30)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, H * 0.5, W, H * 0.5);
    var vg = ctx.createRadialGradient(W / 2, H * 0.44, H * 0.36, W / 2, H * 0.5, H * 1.02);
    vg.addColorStop(0, 'rgba(20,9,2,0)');
    vg.addColorStop(0.75, 'rgba(20,9,2,0.12)');
    vg.addColorStop(1, 'rgba(16,7,1,0.46)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  function drawCombined(t) {
    drawScene(1, 1.03, 1); // seaside painting
    drawStreaks();
    // field ahead, far to near, following the road as it bends right
    drawCar(rivals.black, 662, 310, 42);
    drawCar(rivals.blue, 543, 338, 60);
    drawCar(rivals.white, 645, 383, 90);
    var gr = drawCar(rivals.green, 428, 468, 142);
    carFlames(gr, 62, 2.2, t, 14); // green on a medium boost
    var yr = drawCar(rivals.yellow, 838, 476, 148);
    carFlames(yr, 100, 2.7, t, 16, true); // yellow boosting hard, like the hero
    drawGlowPool(628, 700, 360);
    drawHero();
    // hero NOS: a fanned plume per exhaust, filling the bottom corners
    var hw = 445, hh = hw * hero.naturalHeight / hero.naturalWidth;
    carFlames({ x: 628 - hw / 2, y: 706 - hh, w: hw, h: hh }, 265, 2.7, t, 17, true);
    drawGrade();
  }

  // ---- pack staging (?sector=<id>&pack=1) ----
  // Every sector shows a race in progress. Cars are placed far-to-near
  // on each painting's road flow, each with its pooled contact shadow
  // (drawCar), scaled by depth. All sprites are rear views travelling
  // the same direction as the hero.
  function drawPackCars(idx) {
    var id = SECTORS[idx].id;
    if (id === 'start') {
      // the full grid: two staggered columns behind/around the
      // checkered line, hero in the second row (P2, right slot row 1
      // is P1). Far rows first.
      drawCar(rivals.white, 545, 448, 105);   // row 1 left  (P3 slot)
      drawCar(rivals.black, 700, 448, 105);   // row 1 right (P1)
      drawCar(hero, 500, 545, 185);           // row 2 left  (P2 — the hero)
      drawCar(rivals.green, 760, 545, 185);   // row 2 right
      drawCar(rivals.blue, 350, 680, 240);    // row 3 left — pulled in + shrunk so it clears the HUD panel
      drawCar(rivals.yellow, 930, 680, 240);  // row 3 right — pulled in + shrunk so it clears the speed readout
    } else if (id === 'forest') {
      // hero chasing green and white up through the S
      drawCar(rivals.white, 745, 322, 58);    // far up the S
      drawCar(rivals.green, 700, 425, 120);   // mid-frame, on the bend
      drawHero();                             // hero foreground
    } else if (id === 'hairpin') {
      // the switchback doubled: cars on both arms
      drawCar(rivals.blue, 548, 296, 46);     // upper arm, far along it
      drawCar(rivals.yellow, 355, 540, 118);  // on the hairpin bend
      drawHero();                             // hero on the lower arm
    }
  }

  var shownName = '';
  function setChip(idx) {
    if (SECTORS[idx].name !== shownName) {
      shownName = SECTORS[idx].name;
      chip.textContent = shownName;
    }
  }

  var startTime = 0;
  function frame(now) {
    // game mode: src/game.js owns the loop and draws through APEX
    if (window.__APEX_GAME) { requestAnimationFrame(frame); return; }
    if (!startTime) startTime = now;
    var t = now - startTime;
    ctx.clearRect(0, 0, W, H);

    if (COMBINED) {
      drawCombined(now);
      window.__stageReady = true;
      requestAnimationFrame(frame);
      return;
    }

    if (PACK && staticIdx >= 0) {
      if (PACK_SEASIDE) {
        drawCombined(now);
      } else {
        drawScene(staticIdx, 1.03, 1);
        setChip(staticIdx);
        drawPackCars(staticIdx);
      }
      window.__stageReady = true;
      requestAnimationFrame(frame);
      return;
    }

    if (staticIdx >= 0) {
      drawScene(staticIdx, 1.03, 1);
      setChip(staticIdx);
    } else {
      var cycle = HOLD + FADE;
      var pos = t % (cycle * SECTORS.length);
      var idx = Math.floor(pos / cycle);
      var within = pos - idx * cycle;
      if (within < HOLD) {
        drawScene(idx, 1 + 0.06 * (within / HOLD), 1);
        setChip(idx);
      } else {
        var ft = (within - HOLD) / FADE;
        var nxt = (idx + 1) % SECTORS.length;
        drawScene(idx, 1.06, 1);
        drawScene(nxt, 1 + 0.06 * ft * 0.15, ft);
        // warm wash peaking mid-fade — the sunset carries us between sectors
        ctx.save();
        ctx.fillStyle = 'rgba(255,166,64,' + (Math.sin(Math.PI * ft) * 0.16).toFixed(3) + ')';
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
        setChip(ft > 0.5 ? nxt : idx);
      }
    }

    drawHero();
    window.__stageReady = true;
    requestAnimationFrame(frame);
  }

  function onLoad() {
    loaded++;
    if (loaded === toLoad.length) { window.__assetsReady = true; requestAnimationFrame(frame); }
  }
  toLoad.forEach(function (im) {
    if (im.complete && im.naturalWidth) onLoad();
    else im.onload = onLoad;
  });

  // the game's handle on the painting renderer (src/game.js)
  window.APEX = {
    SECTORS: SECTORS, rivals: rivals, heroImg: hero,
    drawScene: drawScene, drawCar: drawCar, drawHero: drawHero,
    drawPackCars: drawPackCars, drawCombined: drawCombined,
    carFlames: carFlames, drawGlowPool: drawGlowPool, drawStreaks: drawStreaks,
    setChip: setChip,
    ready: function () { return loaded >= toLoad.length; }
  };
})();
