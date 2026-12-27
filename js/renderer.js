import { STAGE } from './engine.js';

export class DerbyRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.time = 0;
  }

  render(engine, dt) {
    this.time += dt;
    const ctx = this.ctx;
    const W = STAGE.W;
    const H = STAGE.H;
    const st = engine.stadium;

    ctx.save();
    ctx.clearRect(0, 0, W, H);

    // 1. Sky / Dome Ceiling
    const sky = ctx.createLinearGradient(0, 0, 0, 185);
    sky.addColorStop(0, st.skyTop);
    sky.addColorStop(0.55, st.skyMid);
    sky.addColorStop(1, st.skyBot);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, 195);

    if (st.isDome) {
      this.drawDomeRoof(ctx, W);
    } else {
      this.drawOutdoorLights(ctx, W, st);
    }

    // 2. Outfield Grandstands & Glowing LED Jumbotron
    this.drawGrandstands(ctx, W, st, engine);

    // 3. Outfield Wall & Striped Lawn Field
    this.drawField(ctx, W, H, st);

    // 4. Pitcher on the mound
    this.drawPitcher(ctx, engine);

    // 5. Strike Zone & Timing Reticle (PCI)
    if (engine.phase === 'WINDUP' || engine.phase === 'PITCHING') {
      this.drawStrikeZone(ctx, engine);
    }

    // 6. Ball & Flame/Pitch Trail
    if (engine.phase === 'PITCHING' || engine.phase === 'HITSTOP' || engine.phase === 'BALL_FLIGHT') {
      this.drawBallAndTrail(ctx, engine);
    }

    // 7. Batter & Equipped Collectible Bat Foreground
    this.drawBatterAndBat(ctx, engine);

    // 8. Fireworks particles
    for (const p of engine.fireworks) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 9. Dramatic Broadcast Hit Banner
    if (engine.bannerLife > 0 && engine.bannerText) {
      this.drawBanner(ctx, W, engine);
    }

    ctx.restore();
  }

  drawDomeRoof(ctx, W) {
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 197, 255, 0.22)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.ellipse(W / 2, 130, 320 - i * 42, 128 - i * 16, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
    }
    // Bright dome ceiling LED strips
    for (let i = 0; i < 7; i++) {
      const lx = 68 + i * 70;
      ctx.fillStyle = 'rgba(254, 249, 195, 0.85)';
      ctx.fillRect(lx, 24 + Math.abs(3 - i) * 7, 26, 6);
    }
    ctx.restore();
  }

  drawOutdoorLights(ctx, W, st) {
    // Twinkling night stars for Kaohsiung
    if (st.id === 'kaohsiung') {
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      for (let i = 0; i < 24; i++) {
        const sx = (i * 97) % W;
        const sy = 14 + ((i * 43) % 75);
        ctx.fillRect(sx, sy, 2, 2);
      }
    }
    // Stadium light towers
    [76, 484].forEach((tx) => {
      ctx.fillStyle = '#334155';
      ctx.fillRect(tx - 4, 42, 8, 92);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(tx - 24, 30, 48, 18);
      const glow = ctx.createRadialGradient(tx, 39, 4, tx, 39, 58);
      glow.addColorStop(0, 'rgba(254, 249, 195, 0.55)');
      glow.addColorStop(1, 'rgba(254, 249, 195, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(tx, 39, 58, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  drawGrandstands(ctx, W, st, engine) {
    // Crowd bleachers silhouette
    ctx.fillStyle = '#141b34';
    ctx.fillRect(0, 108, W, 54);

    // Animated cheering crowd dots
    const jump = engine.lastResult?.isHR && engine.phase !== 'WINDUP' ? Math.abs(Math.sin(this.time * 16)) * 4 : 0;
    for (let row = 0; row < 3; row++) {
      for (let x = 12; x < W - 12; x += 14) {
        const hue = (x * 7 + row * 50) % 360;
        ctx.fillStyle = `hsla(${hue}, 70%, 62%, 0.55)`;
        ctx.beginPath();
        ctx.arc(x, 122 + row * 12 - (x % 28 === 0 ? jump : 0), 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Center Jumbotron LED Screen
    ctx.fillStyle = '#090d1f';
    ctx.fillRect(194, 72, 172, 48);
    ctx.strokeStyle = st.ribbonColor;
    ctx.lineWidth = 2.4;
    ctx.strokeRect(194, 72, 172, 48);

    ctx.fillStyle = '#fef08a';
    ctx.font = '900 13px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    const isFever = engine.streak >= 2;
    const screenTop = isFever ? `🔥 FEVER 連轟 ×${engine.streak}！` : st.name;
    ctx.fillText(screenTop, W / 2, 92);
    ctx.fillStyle = '#38bdf8';
    ctx.font = '800 11px monospace';
    const windStr = engine.windMs === 0 ? '無風 0m/s' : engine.windMs > 0 ? `順風 +${engine.windMs}m/s` : `逆風 ${engine.windMs}m/s`;
    ctx.fillText(`WALL ${st.wallDistM}M • ${windStr}`, W / 2, 111);
  }

  drawField(ctx, W, H, st) {
    // Outfield wall
    ctx.fillStyle = st.wallColor;
    ctx.fillRect(0, 150, W, 24);
    // Yellow HR top line!
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 150, W, 4);

    // Distance markers
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('100M', 48, 166);
    ctx.fillText(`${st.wallDistM}M`, W / 2, 166);
    ctx.fillText('100M', W - 48, 166);

    // Grass outfield & infield with alternating mowed stripes
    ctx.fillStyle = st.grass1;
    ctx.fillRect(0, 174, W, H - 174);
    ctx.fillStyle = st.grass2;
    for (let i = 0; i < 10; i += 2) {
      ctx.beginPath();
      ctx.moveTo(W / 2, 430);
      ctx.lineTo(i * 68 - 40, 174);
      ctx.lineTo((i + 1) * 68 - 40, 174);
      ctx.closePath();
      ctx.fill();
    }

    // Infield dirt diamond + pitcher's mound + home plate area
    ctx.fillStyle = '#b47443';
    ctx.beginPath();
    ctx.ellipse(W / 2, 212, 44, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    // Pitcher's rubber
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(W / 2 - 12, 208, 24, 4);

    // Foul lines
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(W / 2, 422);
    ctx.lineTo(18, 174);
    ctx.moveTo(W / 2, 422);
    ctx.lineTo(W - 18, 174);
    ctx.stroke();

    // Home plate dirt circle & white pentagon
    ctx.fillStyle = '#a46438';
    ctx.beginPath();
    ctx.ellipse(W / 2, 412, 92, 28, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(W / 2 - 22, 398);
    ctx.lineTo(W / 2 + 22, 398);
    ctx.lineTo(W / 2 + 22, 408);
    ctx.lineTo(W / 2, 418);
    ctx.lineTo(W / 2 - 22, 408);
    ctx.closePath();
    ctx.fill();
  }

  drawPitcher(ctx, engine) {
    const px = STAGE.MOUND_X;
    const py = STAGE.MOUND_Y;
    const wind = engine.phase === 'WINDUP' ? Math.sin(engine.phaseTimer * Math.PI * 2) * 8 : 0;

    ctx.save();
    ctx.translate(px, py);
    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 14, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Legs
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(-6, 13);
    ctx.moveTo(4, 0);
    ctx.lineTo(6 + wind * 0.4, 13 - Math.abs(wind) * 0.4);
    ctx.stroke();
    // Torso jersey
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(-8, -18, 16, 19);
    // Throwing arm
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(8, -14);
    ctx.lineTo(14, -18 - wind);
    ctx.stroke();
    // Head + cap
    ctx.fillStyle = '#fed7aa';
    ctx.beginPath();
    ctx.arc(0, -25, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1d4ed8';
    ctx.beginPath();
    ctx.arc(0, -27, 6.8, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawStrikeZone(ctx, engine) {
    const zl = STAGE.ZONE_LEFT;
    const zt = STAGE.ZONE_TOP;
    const zw = STAGE.ZONE_RIGHT - STAGE.ZONE_LEFT;
    const zh = STAGE.ZONE_BOTTOM - STAGE.ZONE_TOP;

    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
    ctx.fillRect(zl, zt, zw, zh);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(zl, zt, zw, zh);

    // 3x3 inner grid lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(zl + (zw * i) / 3, zt);
      ctx.lineTo(zl + (zw * i) / 3, zt + zh);
      ctx.moveTo(zl, zt + (zh * i) / 3);
      ctx.lineTo(zl + zw, zt + (zh * i) / 3);
      ctx.stroke();
    }

    // Shrinking Timing Ring at target location during PITCHING!
    if (engine.phase === 'PITCHING') {
      const rem = Math.max(0, 1 - engine.pitchT);
      const ringR = 14 + rem * 42;
      const inSweet = Math.abs(engine.pitchT - 0.96) < 0.11;
      ctx.strokeStyle = inSweet ? '#fde047' : engine.currentPitch.color;
      ctx.lineWidth = inSweet ? 3.2 : 2;
      ctx.beginPath();
      ctx.arc(engine.ballX, engine.ballY, ringR, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Batter PCI Aim Reticle
    const ax = engine.aimX;
    const ay = engine.aimY;
    const r = 24 * engine.bat.sweetBonus;
    ctx.strokeStyle = engine.streak >= 2 ? '#fde047' : '#46f0d2';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(ax, ay, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(70, 240, 210, 0.14)';
    ctx.beginPath();
    ctx.arc(ax, ay, r * 0.45, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(ax - 8, ay);
    ctx.lineTo(ax + 8, ay);
    ctx.moveTo(ax, ay - 8);
    ctx.lineTo(ax, ay + 8);
    ctx.stroke();
    ctx.restore();
  }

  drawBallAndTrail(ctx, engine) {
    const isFlight = engine.phase === 'BALL_FLIGHT';
    const trail = isFlight ? engine.flight.trail : engine.ballTrail;
    const trailColor = isFlight && engine.flight.isHR ? engine.bat.trailColor : engine.currentPitch?.color || '#ffffff';

    // Motion trail
    for (let i = 0; i < trail.length; i++) {
      const pt = trail[i];
      const frac = (i + 1) / trail.length;
      ctx.save();
      ctx.globalAlpha = frac * (isFlight && engine.flight.isHR ? 0.65 : 0.35);
      ctx.fillStyle = trailColor;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r * (0.4 + frac * 0.6), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Baseball with red seams
    const r = Math.max(4, 13 * engine.ballScale);
    ctx.save();
    ctx.translate(engine.ballX, engine.ballY);
    if (isFlight && engine.flight.isHR) {
      ctx.shadowColor = '#f59e0b';
      ctx.shadowBlur = 16;
    }
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = Math.max(1, r * 0.13);
    ctx.beginPath();
    ctx.arc(-r * 0.55, 0, r * 0.72, -0.7, 0.7);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(r * 0.55, 0, r * 0.72, Math.PI - 0.7, Math.PI + 0.7);
    ctx.stroke();
    ctx.restore();
  }

  drawBatterAndBat(ctx, engine) {
    const bat = engine.bat;
    const sw = engine.swingAnim;
    // Swing rotation sweeps powerfully across the strike zone!
    const angle = sw <= 0 ? -0.95 + Math.sin(this.time * 4) * 0.05 : -0.95 + Math.sin(Math.min(1, sw) * Math.PI * 0.85) * 2.45;

    ctx.save();
    ctx.translate(148, 344);
    ctx.rotate(angle);

    // Fever flame aura on bat!
    if (engine.streak >= 2) {
      ctx.shadowColor = '#f59e0b';
      ctx.shadowBlur = 18;
    }

    // Handle grip
    ctx.fillStyle = bat.handleColor;
    ctx.beginPath();
    ctx.roundRect(-6, -12, 12, 42, 5);
    ctx.fill();

    // Tapered barrel
    ctx.fillStyle = bat.barrelColor;
    ctx.beginPath();
    ctx.moveTo(-5, -10);
    ctx.lineTo(5, -10);
    ctx.lineTo(10, -108);
    ctx.arc(0, -108, 10, 0, Math.PI, true);
    ctx.closePath();
    ctx.fill();

    // Metallic/wood specular gleam
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fillRect(-3, -102, 3, 86);
    ctx.restore();
  }

  drawBanner(ctx, W, engine) {
    const a = Math.min(1, engine.bannerLife * 1.6);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(9, 13, 31, 0.86)';
    ctx.beginPath();
    ctx.roundRect(W / 2 - 196, 178, 392, 62, 14);
    ctx.fill();
    ctx.strokeStyle = engine.bannerColor;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.fillStyle = engine.bannerColor;
    ctx.font = '900 22px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(engine.bannerText, W / 2, 206);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '800 13px "Noto Sans TC", sans-serif';
    ctx.fillText(engine.bannerSub, W / 2, 228);
    ctx.restore();
  }
}
