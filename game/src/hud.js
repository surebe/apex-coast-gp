// APEX COAST GP — hud.js
// The interface, in the game's own warm language: translucent dark
// bronze bars, amber digits, warm white type. Nothing sits on the
// road: the top bar holds the wordmark, the six standing chips, the
// lap and the clock; the speed lives bottom-right with its nitrous
// arc wrapped around it; the race panel lives bottom-left with lap
// times, gaps and a small amber outline of the circuit.

import { CONFIG, PALETTE, VIEW, ZONES } from './config.js';

const W = VIEW.width;
const H = VIEW.height;

function fmtTime(t) {
  if (t === null || t === undefined || !Number.isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const ms = Math.floor((t % 1) * 1000);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

function fmtGap(g) {
  if (g === null || g === undefined) return '—';
  return `${g >= 0 ? '+' : '−'}${Math.abs(g).toFixed(1)}`;
}

function bronzeBar(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.bronze;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.bronzeLine;
  ctx.lineWidth = 1;
  ctx.stroke();
}

export function drawTopBar(ctx, game) {
  const { player, race } = game;
  const st = race.standings;
  // On the results screen the position is the classified one.
  let position = st.position;
  if (race.phase === 'results' && race.results.length > 0) {
    position = race.results.findIndex((r) => r.car.driver.isPlayer) + 1;
  }
  bronzeBar(ctx, 16, 12, W - 32, 54);
  ctx.textBaseline = 'middle';

  // Wordmark.
  ctx.fillStyle = PALETTE.amberBright;
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('APEX COAST GP', 34, 40);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '12px sans-serif';
  ctx.fillText('GOLDEN HOUR · 3 LAPS', 34, 58);

  // Standing chips P1..P6, the player's chip lit amber.
  const chipW = 34;
  const chipH = 30;
  const chipsX = 300;
  st.order.forEach((car, i) => {
    const x = chipsX + i * (chipW + 6);
    const isPlayer = car.driver.isPlayer;
    ctx.fillStyle = isPlayer ? PALETTE.amber : 'rgba(255, 243, 220, 0.14)';
    ctx.beginPath();
    ctx.roundRect(x, 22, chipW, chipH, 6);
    ctx.fill();
    ctx.fillStyle = isPlayer ? '#241a10' : PALETTE.warmWhite;
    ctx.font = `bold ${isPlayer ? 15 : 13}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(`P${i + 1}`, x + chipW / 2, 38);
    ctx.fillStyle = isPlayer ? '#241a10' : PALETTE.muted;
    ctx.font = '9px sans-serif';
    ctx.fillText(car.driver.name, x + chipW / 2, 48);
  });

  // Lap and clock, right side.
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.warmWhite;
  ctx.font = 'bold 22px sans-serif';
  const lapText = player.finished ? 'FINISH' : `LAP ${Math.min(player.lap, CONFIG.laps)}/${CONFIG.laps}`;
  ctx.fillText(lapText, W - 170, 34);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '13px sans-serif';
  ctx.fillText(fmtTime(race.time), W - 170, 54);
  ctx.fillStyle = PALETTE.amberBright;
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(`P${position}`, W - 40, 40);
}

export function drawSpeed(ctx, game) {
  const { player } = game;
  const kmh = Math.round(player.speed * 4.4);
  const cx = W - 130;
  const cy = H - 118;
  const r = 78;
  // NOS arc wrapped around the speed readout.
  ctx.lineWidth = 7;
  ctx.strokeStyle = 'rgba(255, 243, 220, 0.16)';
  ctx.beginPath();
  ctx.arc(cx, cy, r, -Math.PI * 0.75, Math.PI * 0.75);
  ctx.stroke();
  if (player.nos > 0) {
    ctx.strokeStyle = player.nosActive ? PALETTE.amberBright : PALETTE.amber;
    ctx.lineWidth = player.nosActive ? 10 : 7;
    ctx.beginPath();
    ctx.arc(cx, cy, r, -Math.PI * 0.75, -Math.PI * 0.75 + (Math.PI * 1.5 * player.nos) / 100);
    ctx.stroke();
  }
  ctx.fillStyle = player.nosActive ? '#ffe9a8' : PALETTE.warmWhite;
  ctx.font = `bold ${player.nosActive ? 58 : 52}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(kmh), cx, cy - 6);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '13px sans-serif';
  ctx.fillText('KM/H', cx, cy + 30);
  if (player.nosActive) {
    ctx.fillStyle = PALETTE.amberBright;
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('NOS!', cx, cy + 52);
  } else if (player.nos >= CONFIG.nosMinToFire) {
    ctx.fillStyle = PALETTE.amber;
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('NOS READY — SHIFT', cx, cy + 52);
  }
  // Thin speed bar under the readout.
  const barW = 190;
  const barX = cx - barW / 2;
  const barY = cy + 66;
  ctx.fillStyle = 'rgba(255, 243, 220, 0.16)';
  ctx.fillRect(barX, barY, barW, 6);
  ctx.fillStyle = PALETTE.amber;
  ctx.fillRect(barX, barY, barW * Math.min(1, player.speed / (CONFIG.maxSpeed + CONFIG.nosTopSpeedBonus)), 6);
}

export function drawRacePanel(ctx, game) {
  const { player, race } = game;
  const st = race.standings;
  const x = 16;
  const y = H - 158;
  bronzeBar(ctx, x, y, 268, 142);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.amberBright;
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('RACE', x + 14, y + 18);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '12px sans-serif';
  ctx.fillText('LAST LAP', x + 14, y + 44);
  ctx.fillStyle = PALETTE.warmWhite;
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText(fmtTime(player.lastLap), x + 92, y + 44);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '12px sans-serif';
  ctx.fillText('BEST LAP', x + 14, y + 68);
  ctx.fillStyle = PALETTE.warmWhite;
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText(fmtTime(player.bestLap), x + 92, y + 68);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '12px sans-serif';
  ctx.fillText('GAP AHEAD', x + 14, y + 92);
  ctx.fillStyle = PALETTE.warmWhite;
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText(fmtGap(st.gapAhead), x + 92, y + 92);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '12px sans-serif';
  ctx.fillText('GAP BEHIND', x + 14, y + 116);
  ctx.fillStyle = PALETTE.warmWhite;
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText(fmtGap(st.gapBehind === null ? null : -st.gapBehind), x + 92, y + 116);

  // The circuit, drawn small as an amber line on the bronze panel.
  drawTrackOutline(ctx, x + 196, y + 46, 58, game.track);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '10px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(ZONES[game.zoneNow || game.zoneAhead].label, x + 224, y + 128);
}

function drawTrackOutline(ctx, cx, cy, size, track) {
  // A stylised loop: start straight, seaside bend, cliff hairpin,
  // forest S-curves, coastal sweep home. The player's dot rides it.
  ctx.strokeStyle = PALETTE.amber;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - size / 2, cy + size * 0.28);
  ctx.lineTo(cx + size * 0.1, cy + size * 0.28);
  ctx.quadraticCurveTo(cx + size * 0.48, cy + size * 0.28, cx + size * 0.5, cy);
  ctx.quadraticCurveTo(cx + size * 0.52, cy - size * 0.3, cx + size * 0.2, cy - size * 0.34);
  ctx.quadraticCurveTo(cx - size * 0.1, cy - size * 0.38, cx - size * 0.28, cy - size * 0.18);
  ctx.quadraticCurveTo(cx - size * 0.48, cy + size * 0.02, cx - size * 0.5, cy + size * 0.28);
  ctx.closePath();
  ctx.stroke();
  // Player dot by lap progress.
  const t = (((track.playerProgress || 0) % 1) + 1) % 1;
  const px = cx - size / 2 + t * size;
  ctx.fillStyle = PALETTE.amberBright;
  ctx.beginPath();
  ctx.arc(px, cy + size * 0.28 - Math.sin(t * Math.PI) * size * 0.3, 3.5, 0, Math.PI * 2);
  ctx.fill();
}

export function drawCountdown(ctx, game) {
  const { race } = game;
  if (race.phase !== 'countdown') return;
  const cx = W / 2;
  const cy = 150;
  bronzeBar(ctx, cx - 130, cy - 44, 260, 88);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.warmWhite;
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('START LIGHTS', cx, cy - 26);
  for (let i = 0; i < 3; i += 1) {
    const lit = race.lightIndex > i;
    const x = cx - 56 + i * 56;
    ctx.fillStyle = lit ? '#ff3b2e' : 'rgba(255, 60, 46, 0.22)';
    ctx.beginPath();
    ctx.arc(x, cy + 12, 19, 0, Math.PI * 2);
    ctx.fill();
    if (lit) {
      ctx.fillStyle = 'rgba(255, 120, 100, 0.5)';
      ctx.beginPath();
      ctx.arc(x, cy + 12, 26, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawPopups(ctx, game) {
  const now = game.race.time;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  game.popups.forEach((p, i) => {
    const age = now - p.at;
    if (age > 2.2) return;
    const alpha = age < 1.6 ? 1 : 1 - (age - 1.6) / 0.6;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color || PALETTE.amberBright;
    ctx.font = `bold ${p.big ? 40 : 24}px sans-serif`;
    ctx.fillText(p.text, W / 2, 250 + i * 34);
    ctx.globalAlpha = 1;
  });
}

export function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(20, 12, 6, 0.45)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.amberBright;
  ctx.font = 'bold 64px sans-serif';
  ctx.fillText('APEX COAST GP', W / 2, H * 0.3);
  ctx.fillStyle = PALETTE.warmWhite;
  ctx.font = '22px sans-serif';
  ctx.fillText('A golden-hour grand prix around a real coastal circuit', W / 2, H * 0.3 + 48);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '16px sans-serif';
  ctx.fillText('3 laps · 6 cars · slipstream and near-miss to earn NOS, spend it on the straights', W / 2, H * 0.3 + 82);
  bronzeBar(ctx, W / 2 - 260, H * 0.52, 520, 116);
  ctx.fillStyle = PALETTE.warmWhite;
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText('↑ / W  throttle      ↓ / S  brake', W / 2, H * 0.52 + 30);
  ctx.fillText('← → / A D  steer      SHIFT  NOS boost', W / 2, H * 0.52 + 60);
  ctx.fillStyle = PALETTE.amberBright;
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('PRESS ENTER TO RACE', W / 2, H * 0.52 + 96);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '13px sans-serif';
  ctx.fillText('R restarts · the field stays close, the hairpin rewards braking early', W / 2, H * 0.72);
}

export function drawResults(ctx, game) {
  const { race } = game;
  ctx.fillStyle = 'rgba(20, 12, 6, 0.55)';
  ctx.fillRect(0, 0, W, H);
  bronzeBar(ctx, W / 2 - 330, 92, 660, 520);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.amberBright;
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText('FINAL CLASSIFICATION', W / 2, 136);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '15px sans-serif';
  ctx.fillText(`APEX COAST GP · 3 LAPS · ${race.results.length} CARS`, W / 2, 168);
  // Header row.
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.muted;
  ctx.font = 'bold 13px sans-serif';
  const y0 = 210;
  ctx.fillText('POS', W / 2 - 300, y0);
  ctx.fillText('DRIVER', W / 2 - 240, y0);
  ctx.fillText('BEST LAP', W / 2 + 40, y0);
  ctx.fillText('TOTAL', W / 2 + 170, y0);
  ctx.strokeStyle = PALETTE.bronzeLine;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 300, y0 + 16);
  ctx.lineTo(W / 2 + 300, y0 + 16);
  ctx.stroke();
  race.results.forEach((r, i) => {
    const y = y0 + 44 + i * 46;
    const isPlayer = r.car.driver.isPlayer;
    if (isPlayer) {
      ctx.fillStyle = 'rgba(255, 179, 71, 0.14)';
      ctx.fillRect(W / 2 - 310, y - 20, 620, 40);
    }
    ctx.fillStyle = isPlayer ? PALETTE.amberBright : PALETTE.warmWhite;
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`P${i + 1}`, W / 2 - 300, y);
    ctx.fillStyle = r.car.driver.color;
    ctx.beginPath();
    ctx.arc(W / 2 - 252, y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = isPlayer ? PALETTE.amberBright : PALETTE.warmWhite;
    ctx.font = `${isPlayer ? 'bold ' : ''}19px sans-serif`;
    ctx.fillText(`${r.car.driver.name}  #${r.car.driver.number}`, W / 2 - 234, y);
    ctx.fillStyle = PALETTE.warmWhite;
    ctx.font = '16px sans-serif';
    ctx.fillText(fmtTime(r.car.bestLap), W / 2 + 40, y);
    ctx.fillText(i === 0 ? fmtTime(r.time) : `+${(r.time - race.results[0].time).toFixed(3)}`, W / 2 + 170, y);
  });
  ctx.fillStyle = PALETTE.amberBright;
  ctx.font = 'bold 19px sans-serif';
  ctx.fillText('PRESS ENTER TO RACE AGAIN', W / 2, 560);
}
