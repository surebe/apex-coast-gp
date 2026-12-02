// APEX COAST GP — the race simulation.
//
// Six cars run a real simulation behind the painted sectors: distance,
// lane and pace per car on a 4-sector circuit, 3 laps, start lights,
// slipstream-charged NOS, live standings and a classification screen.
// The renderer (window.APEX) owns all drawing; this file owns state,
// physics, rivals, input, the HUD values and the shot setups.
(function () {
  var Q = new URLSearchParams(location.search);
  var SHOT = Q.get('shot');
  var GAME_SHOTS = ['start', 'race', 'forest', 'results'];
  var ACTIVE = GAME_SHOTS.indexOf(SHOT) >= 0 || Q.get('mode') === 'play' ||
    (!SHOT && !Q.get('sector') && !Q.has('pack'));
  if (!ACTIVE) return; // legacy staging modes belong to the renderer
  window.__APEX_GAME = true;
  var A = window.APEX;
  var FAST = Math.max(1, Math.min(10, parseFloat(Q.get('fast') || '1') || 1));

  // ---- circuit data -------------------------------------------------
  var SECTOR_LEN = 1150, LAPS = 3, LAP_LEN = SECTOR_LEN * 4, TOTAL = LAP_LEN * LAPS;
  // road anchors per sector: [fraction, centreX, bottom, carWidth, halfRoad]
  var ANCH = {
    start:   [[0, 622, 300, 40, 55], [0.35, 625, 448, 105, 120], [0.65, 630, 545, 185, 185], [0.85, 632, 640, 280, 240], [1, 628, 706, 445, 285]],
    seaside: [[0, 640, 292, 36, 45], [0.3, 610, 345, 62, 85], [0.55, 615, 430, 120, 150], [0.8, 665, 560, 225, 225], [1, 628, 706, 445, 290]],
    forest:  [[0, 738, 300, 44, 40], [0.3, 722, 345, 66, 70], [0.55, 700, 425, 120, 115], [0.8, 668, 560, 225, 200], [1, 628, 706, 445, 270]],
    hairpin: [[0, 548, 282, 40, 34], [0.3, 520, 345, 62, 55], [0.55, 452, 452, 105, 85], [0.8, 520, 590, 210, 150], [1, 628, 706, 445, 230]]
  };
  // corner zones: [from, to, speed factor] per sector
  var CORNERS = {
    forest: [[0.30, 0.80, 0.80]], hairpin: [[0.22, 0.90, 0.76]],
    seaside: [[0.55, 0.85, 0.90]], start: [[0.82, 1.0, 0.93]]
  };
  function cornerAt(secId, f) {
    var list = CORNERS[secId] || [], m = 1;
    for (var i = 0; i < list.length; i++) if (f >= list[i][0] && f <= list[i][1]) m = Math.min(m, list[i][2]);
    return m;
  }
  function interp(anch, t) {
    t = Math.max(0, Math.min(1, t));
    for (var i = 1; i < anch.length; i++) {
      if (t <= anch[i][0]) {
        var a = anch[i - 1], b = anch[i], k = (t - a[0]) / (b[0] - a[0]);
        return { cx: a[1] + (b[1] - a[1]) * k, bottom: a[2] + (b[2] - a[2]) * k, w: a[3] + (b[3] - a[3]) * k, half: a[4] + (b[4] - a[4]) * k };
      }
    }
    var l = anch[anch.length - 1];
    return { cx: l[1], bottom: l[2], w: l[3], half: l[4] };
  }
  // where a distance falls: sector index, fraction inside it, lap index
  function fracOf(d) {
    var s = ((d % LAP_LEN) + LAP_LEN) % LAP_LEN;
    var sector = Math.floor(s / SECTOR_LEN);
    return { sector: sector, f: (s - sector * SECTOR_LEN) / SECTOR_LEN, lap: Math.floor(Math.max(0, d) / LAP_LEN) };
  }
  // seeded RNG so rival lane wander is reproducible
  var seed = 987123;
  function rng() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }

  // ---- cars -----------------------------------------------------------
  function mkRival(key, name, topF, off, lane) {
    return { key: key, name: name, topF: topF, dist: off, lane: lane, laneT: lane, speed: 0, fin: 0, wander: 1 + rng() * 3, you: false };
  }
  var player, rivals, cars;
  function resetCars() {
    player = { key: 'you', name: 'KAMU', dist: 0, lane: 0, speed: 0, charge: 35, you: true, fin: 0 };
    rivals = [
      mkRival('black', 'NOIR', 0.995, 22, 0.35), mkRival('green', 'VERDE', 0.985, -4, -0.40),
      mkRival('yellow', 'SOL', 0.972, -26, 0.30), mkRival('white', 'ALBA', 0.960, -30, -0.35),
      mkRival('blue', 'AZUL', 0.948, -52, 0.0)
    ];
    cars = [player].concat(rivals);
  }

  // ---- HUD handles ----------------------------------------------------
  var $ = function (s) { return document.querySelector(s); };
  var chips = document.querySelectorAll('#chips .chip');
  var lapEl = $('#lap'), clockEl = $('#clock'), speedEl = $('#speednum');
  var panelVals = document.querySelectorAll('#panel .row .v');
  var segs = document.querySelectorAll('#speedbar i');
  var ringLit = document.querySelector('#gauge .ring.lit');
  var titleEl = $('#title'), lightsEl = $('#lights'), lightDots = lightsEl.querySelectorAll('i');
  var bannerEl = $('#banner'), resultsEl = $('#results'), sectorChip = $('#sectorchip');
  var trackPath = $('#trackpath'), trackDot = $('#trackdot');
  var trackLen = trackPath ? trackPath.getTotalLength() : 0;
  function fmt(t, dec) {
    if (!isFinite(t) || t <= 0) return dec === 2 ? '00:00.00' : '--:--.---';
    var m = Math.floor(t / 60), s = t - m * 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s.toFixed(dec);
  }
  var bannerT = 0;
  function banner(text, secs) { bannerEl.textContent = text; bannerEl.style.display = 'block'; bannerT = secs || 1.6; }

  // ---- input ----------------------------------------------------------
  var keys = {};
  var botOn = GAME_SHOTS.indexOf(SHOT) >= 0;
  addEventListener('keydown', function (e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(e.code) >= 0) e.preventDefault();
    keys[e.code] = true;
    if ((e.code === 'Enter' || e.code === 'Space') && state === 'title') startRace();
    if (e.code === 'KeyR' && (state === 'race' || state === 'finish')) startRace();
  });
  addEventListener('keyup', function (e) { keys[e.code] = false; });
  document.addEventListener('click', function () { if (state === 'title') startRace(); });
  function humanInput() {
    return {
      up: !!(keys.ArrowUp || keys.KeyW), down: !!(keys.ArrowDown || keys.KeyS),
      left: !!(keys.ArrowLeft || keys.KeyA), right: !!(keys.ArrowRight || keys.KeyD),
      nos: !!(keys.ShiftLeft || keys.ShiftRight)
    };
  }
  // the shot driver: chases the car ahead for slipstream, spends NOS
  // when the charge is fat, holds the middle of the road otherwise
  function botInput() {
    var target = 0, ahead = nearestAhead(300);
    if (ahead) target = ahead.lane;
    var steer = player.lane < target - 0.04 ? 1 : (player.lane > target + 0.04 ? -1 : 0);
    return { up: true, down: false, left: steer < 0, right: steer > 0, nos: player.charge > 55 };
  }
  function nearestAhead(maxD) {
    var best = null, bd = maxD;
    for (var i = 0; i < rivals.length; i++) {
      var d = rivals[i].dist - player.dist;
      if (d > 0 && d < bd) { bd = d; best = rivals[i]; }
    }
    return best;
  }

  // ---- race state -----------------------------------------------------
  var state = 'title', raceTime = 0, lightsT = 0, lastLap = 0, lapStart = 0;
  var lapTimes = [], posNow = 2, shake = 0, nosOn = false, steerVis = 0;
  function resetWorld() {
    resetCars();
    raceTime = 0; lastLap = 0; lapStart = 0; lapTimes = [];
    posNow = 2; shake = 0; nosOn = false; steerVis = 0; bannerT = 0;
  }
  function startRace() {
    resetWorld();
    state = 'lights'; lightsT = 0;
    titleEl.style.display = 'none'; resultsEl.style.display = 'none';
    lightsEl.style.display = 'flex';
    for (var i = 0; i < 3; i++) lightDots[i].className = '';
  }
  function buildResults() {
    var sorted = cars.slice().sort(function (a, b) { return b.dist - a.dist; });
    var html = '';
    for (var i = 0; i < sorted.length; i++) {
      var c = sorted[i];
      var t = c.you ? fmt(raceTime, 3) : (c.fin ? fmt(c.fin, 3) : '+' + ((TOTAL - c.dist) / Math.max(c.speed * 0.334, 6)).toFixed(1) + ' dtk');
      html += '<tr' + (c.you ? ' class="you"' : '') + '><td>' + (i + 1) + '</td><td>' + c.name + '</td><td class="n">' + t + '</td></tr>';
    }
    $('#restable').innerHTML = html;
    $('#respos').textContent = 'KAMU FINISH POSISI ' + posNow + ' DARI 6';
    resultsEl.style.display = 'flex';
  }

  // ---- one simulation step ---------------------------------------------
  function step(dt, input) {
    if (state === 'lights') {
      lightsT += dt;
      var lit = lightsT < 0.7 ? 1 : (lightsT < 1.4 ? 2 : 3);
      for (var i = 0; i < 3; i++) lightDots[i].className = i < lit ? 'red' : '';
      if (lightsT >= 2.3) {
        for (var j = 0; j < 3; j++) lightDots[j].className = 'green';
        state = 'race'; banner('GO!', 0.9);
        setTimeout(function () { lightsEl.style.display = 'none'; }, 650);
      }
      return;
    }
    if (state !== 'race') return;
    raceTime += dt;
    var pf = fracOf(player.dist);
    var corner = cornerAt(A.SECTORS[pf.sector].id, pf.f);

    // player physics
    var acc = 0;
    if (input.up) acc += 58;
    if (input.down) acc -= 95;
    nosOn = input.nos && player.charge > 0 && player.speed > 60;
    if (nosOn) { acc += 36; player.charge = Math.max(0, player.charge - 42 * dt); }
    var top = nosOn ? 292 : 262;
    if (acc > 0) acc *= Math.max(0, 1 - player.speed / (top * 1.07)); // thrust fades near the top
    player.speed += acc * dt;
    player.speed -= player.speed * 0.045 * dt * (acc > 0 ? 0.4 : 1.6);
    if (player.speed > top) player.speed = Math.max(top, player.speed - 160 * dt);
    if (corner < 1 && player.speed > 235 && !input.down) { player.speed -= 24 * dt; shake = Math.max(shake, 0.35); }
    var steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    steerVis += (steer - steerVis) * Math.min(1, dt * 8);
    var grip = corner < 1 && player.speed > 232 ? 0.55 : 1;
    player.lane += steer * (0.35 + player.speed / 240) * grip * dt * 1.35;
    player.lane = Math.max(-1, Math.min(1, player.lane));
    if (Math.abs(player.lane) > 0.92 && player.speed > 40) { player.speed -= 30 * dt; shake = Math.max(shake, 0.5); }
    player.speed = Math.max(0, player.speed);
    player.dist += player.speed * 0.334 * dt;

    // slipstream charges NOS; contact caps speed and shoves the player wide
    var ahead = nearestAhead(90);
    if (ahead && Math.abs(ahead.lane - player.lane) < 0.30) player.charge = Math.min(100, player.charge + 20 * dt);
    var hit = nearestAhead(40);
    if (hit && Math.abs(hit.lane - player.lane) < 0.30) {
      player.speed = Math.min(player.speed, hit.speed * 0.98);
      player.lane += (player.lane < hit.lane ? -1 : 1) * dt * 0.9;
      shake = 0.6;
    }

    // rivals: pace with corner discipline and rubber-banding
    for (var i = 0; i < rivals.length; i++) {
      var r = rivals[i];
      var rf = fracOf(r.dist);
      var band = 1 + Math.max(-0.035, Math.min(0.045, (player.dist - r.dist) / 2600));
      var target = 262 * r.topF * cornerAt(A.SECTORS[rf.sector].id, rf.f) * band;
      r.speed += Math.max(-42 * dt, Math.min(27 * dt, target - r.speed));
      for (var q = 0; q < cars.length; q++) { // never drive through the car ahead
        var oc = cars[q], od = oc.dist - r.dist;
        if (oc !== r && od > 0 && od < 40) r.speed = Math.min(r.speed, oc.speed);
      }
      r.dist += Math.max(0, r.speed) * 0.334 * dt;
      r.wander -= dt;
      if (r.wander <= 0) { r.wander = 1.5 + rng() * 3.5; r.laneT = rng() * 1.2 - 0.6; }
      r.lane += (r.laneT - r.lane) * Math.min(1, dt * 0.8);
      if (r.dist >= TOTAL && !r.fin) r.fin = raceTime;
    }
    // pack discipline: close rivals spread across the road, never merge
    for (var a = 0; a < rivals.length; a++) for (var b = a + 1; b < rivals.length; b++) {
      var ra = rivals[a], rb = rivals[b];
      if (Math.abs(ra.dist - rb.dist) < 100 && Math.abs(ra.lane - rb.lane) < 0.38) {
        var behind = ra.dist < rb.dist ? ra : rb, front = behind === ra ? rb : ra;
        behind.laneT = Math.max(-0.8, Math.min(0.8, front.lane + (behind.lane < front.lane ? -0.42 : 0.42)));
      }
    }

    // standings, laps, finish
    var sorted = cars.slice().sort(function (x, y) { return y.dist - x.dist; });
    posNow = sorted.indexOf(player) + 1;
    if (pf.lap > lastLap) {
      lapTimes.push(raceTime - lapStart); lapStart = raceTime; lastLap = pf.lap;
      if (pf.lap === LAPS - 1) banner('LAP TERAKHIR', 1.8); else banner('LAP ' + (pf.lap + 1), 1.6);
    }
    if (player.dist >= TOTAL) { state = 'finish'; buildResults(); }
    if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) bannerEl.style.display = 'none'; }
    if (shake > 0) shake = Math.max(0, shake - dt * 1.4);
  }

  // ---- rendering --------------------------------------------------------
  function heroRect(w) {
    var h = w * A.heroImg.naturalHeight / A.heroImg.naturalWidth;
    return { x: 640 + player.lane * 126 - w / 2, y: 706 - h, w: w, h: h };
  }
  function drawRivalsIn(sectorIdx, playerF) {
    var list = [];
    for (var i = 0; i < rivals.length; i++) if (fracOf(rivals[i].dist).sector === sectorIdx) list.push(rivals[i]);
    list.sort(function (a, b) { return fracOf(a.dist).f - fracOf(b.dist).f; }); // far to near
    for (var j = 0; j < list.length; j++) {
      var r = list[j], rf = fracOf(r.dist);
      var p = interp(ANCH[A.SECTORS[sectorIdx].id], rf.f);
      var dd = r.dist - player.dist;
      // a close car ahead is lifted and shrunk so it never swallows the hero
      if (sectorIdx === playerF.sector && dd > 0 && dd < 60) { p.bottom -= (60 - dd) * 1.15; p.w *= 0.70 + 0.30 * (dd / 60); }
      var cxr = p.cx + r.lane * p.half - player.lane * p.half * 0.55;
      cxr = Math.max(p.cx - p.half * 0.92, Math.min(p.cx + p.half * 0.92, cxr));
      A.drawCar(A.rivals[r.key], cxr, p.bottom, p.w);
    }
  }
  function render(now) {
    if (state === 'title') { A.drawCombined(now); return; }
    if (state === 'lights') {
      A.drawScene(0, 1.03, 1); A.setChip(0); A.drawPackCars(0);
      updateHud(); return;
    }
    var pf = fracOf(player.dist);
    var zoom = 1.02 + (player.speed / 292) * 0.045 + (nosOn ? 0.02 : 0);
    window.__sceneShift = -player.lane * 30 - steerVis * 9 + (shake > 0 ? Math.sin(now * 0.09) * shake * 7 : 0);
    var fade = pf.f > 0.955 ? (pf.f - 0.955) / 0.045 : 0;
    A.drawScene(pf.sector, zoom, 1);
    if (fade > 0) A.drawScene((pf.sector + 1) % 4, 1.02, fade);
    if (nosOn) A.drawStreaks();
    drawRivalsIn(pf.sector, pf);
    if (fade > 0) drawRivalsIn((pf.sector + 1) % 4, pf);
    var hw = 445 + (nosOn ? 6 : 0);
    var heroCx = 640 + player.lane * 126;
    window.__heroPose = { cx: heroCx, bottom: 706, w: hw };
    if (nosOn) A.drawGlowPool(heroCx, 702, 320);
    A.drawHero();
    if (nosOn && state === 'race') A.carFlames(heroRect(hw), 135, 1.7, now, 12, false);
    sectorChip.style.display = nosOn ? 'none' : ''; // no chip over the NOS fire
    A.setChip(pf.sector);
    updateHud();
  }
  function updateHud() {
    for (var i = 0; i < 6; i++) chips[i].className = 'chip' + (i === posNow - 1 ? ' on' : '');
    var pf = fracOf(player.dist);
    lapEl.textContent = 'LAP ' + Math.min(pf.lap + 1, LAPS) + '/' + LAPS;
    clockEl.textContent = fmt(raceTime, 2);
    panelVals[0].textContent = lapTimes.length ? fmt(lapTimes[lapTimes.length - 1], 3) : '--:--.---';
    panelVals[1].textContent = lapTimes.length ? fmt(Math.min.apply(null, lapTimes), 3) : '--:--.---';
    var ahead = nearestAhead(1e9), behind = null, bd = 1e9;
    for (var j = 0; j < rivals.length; j++) { var d = player.dist - rivals[j].dist; if (d > 0 && d < bd) { bd = d; behind = rivals[j]; } }
    var rate = Math.max(player.speed * 0.334, 6);
    panelVals[2].textContent = state === 'lights' ? '— / —' :
      (ahead ? '+' + ((ahead.dist - player.dist) / rate).toFixed(1) : '—') + ' / ' + (behind ? '-' + (bd / rate).toFixed(1) : '—');
    speedEl.innerHTML = Math.round(player.speed) + ' <small>km/h</small>';
    var lit = Math.round(player.speed / 292 * 14);
    for (var k = 0; k < segs.length; k++) segs[k].className = k < lit ? 'on' : '';
    ringLit.style.clipPath = 'inset(0 ' + (100 - player.charge) + '% 0 0)';
    if (trackPath && trackDot) {
      var pt = trackPath.getPointAtLength((((player.dist % LAP_LEN) + LAP_LEN) % LAP_LEN) / LAP_LEN * trackLen);
      trackDot.setAttribute('cx', pt.x); trackDot.setAttribute('cy', pt.y);
    }
  }

  // ---- shot setups: the bot drives the real sim into the frame ---------
  function preSim(until, maxSteps) {
    var n = 0;
    while (!until() && n < maxSteps) { step(1 / 30, botInput()); n++; }
    return until();
  }
  function setupShot() {
    startRace();
    if (SHOT === 'start') { // frozen on the grid with exactly 2 red dots
      lightsT = 1.2;
      for (var i = 0; i < 3; i++) lightDots[i].className = i < 2 ? 'red' : '';
      return;
    }
    state = 'race'; lightsEl.style.display = 'none'; // skip the lights, drive
    if (SHOT === 'race') {
      preSim(function () { var p = fracOf(player.dist); return p.sector === 1 && p.f > 0.38 && !!nearestAhead(130); }, 9000);
      player.charge = 85;
    } else if (SHOT === 'forest') {
      var inForest = function (minF, aheadD) {
        var p = fracOf(player.dist);
        var a = nearestAhead(aheadD);
        return state === 'race' && p.sector === 2 && p.f >= minF && !!a && (a.dist - player.dist) >= 25;
      };
      preSim(function () { return inForest(0.45, 260) || state === 'finish'; }, 12000);
      if (state === 'finish') { // field had spread too far: run it again, looser
        resetWorld(); state = 'race';
        preSim(function () { return inForest(0.30, 380) || state === 'finish'; }, 12000);
      }
    } else if (SHOT === 'results') {
      preSim(function () { return state === 'finish'; }, 30000);
    }
  }

  // ---- main loop ---------------------------------------------------------
  resetWorld();
  if (botOn) setupShot();
  var last = 0, loopStart = 0, nosSince = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    if (!loopStart) loopStart = now;
    // the 25s force-ready is checked before the assets gate on purpose:
    // a shot must never hang, even if a texture fails to load
    if (botOn && !window.__stageReady && now - loopStart > 25000) window.__stageReady = true;
    if (!A.ready()) return;
    var dt = Math.min(0.05, (now - last) / 1000 || 0.016) * FAST;
    last = now;
    if (state === 'lights' && !botOn) step(dt, humanInput());
    else if (state === 'race') step(dt, botOn ? botInput() : humanInput());
    render(now);
    if (botOn && !window.__stageReady) {
      var ok = false;
      if (SHOT === 'start' || SHOT === 'results') ok = true;
      else if (SHOT === 'forest') ok = fracOf(player.dist).sector === 2;
      else if (SHOT === 'race') {
        if (nosOn) { if (!nosSince) nosSince = now; ok = now - nosSince > 350; }
        else nosSince = 0;
      }
      if (ok || now - loopStart > 25000) window.__stageReady = true; // never hang a shot
    }
  }
  requestAnimationFrame(loop);
  window.__game = { state: function () { return state; }, pos: function () { return posNow; },
    laps: function () { return lapTimes; }, player: function () { return player; } };
})();
