import { PITCHES } from './data.js';

export const STAGE = {
  W: 560,
  H: 430,
  MOUND_X: 280,
  MOUND_Y: 196,
  ZONE_LEFT: 205,
  ZONE_RIGHT: 355,
  ZONE_TOP: 244,
  ZONE_BOTTOM: 354
};

export class DerbyEngine {
  constructor(stadium, bat, callbacks = {}) {
    this.stadium = stadium;
    this.bat = bat;
    this.cb = callbacks;

    this.mode = 'derby'; // derby | vs | practice
    this.practicePitchId = 'random';
    this.autoTrack = true;

    // Session stats
    this.pitchesTotal = 10;
    this.pitchesLeft = 10;
    this.activePlayer = 1; // 1 or 2 in vs mode
    this.scores = { 1: 0, 2: 0 };
    this.hrs = { 1: 0, 2: 0 };
    this.streak = 0;
    this.maxDistM = 0;
    this.windMs = 0;

    // Aim reticle (PCI) inside strike zone
    this.aimX = 280;
    this.aimY = 298;

    // Phase: IDLE | WINDUP | PITCHING | HITSTOP | BALL_FLIGHT | RESULT | FINISHED
    this.phase = 'IDLE';
    this.phaseTimer = 0;
    this.swingAnim = 0; // 0..1 swing arc animation
    this.hasSwung = false;

    // Pitch state
    this.currentPitch = null;
    this.pitchSpeedKmh = 148;
    this.pitchT = 0;
    this.pitchStartX = STAGE.MOUND_X;
    this.pitchStartY = STAGE.MOUND_Y - 14;
    this.pitchTargetX = 280;
    this.pitchTargetY = 298;
    this.ballX = STAGE.MOUND_X;
    this.ballY = STAGE.MOUND_Y;
    this.ballScale = 0.25;
    this.ballTrail = [];

    // Batted ball 3D flight
    this.flight = null;
    this.lastResult = null;
    this.fireworks = [];
    this.bannerText = '';
    this.bannerSub = '';
    this.bannerColor = '#fde047';
    this.bannerLife = 0;

    this.rollWind();
  }

  setStadium(st) {
    this.stadium = st;
    this.rollWind();
  }

  setBat(bat) {
    this.bat = bat;
  }

  rollWind() {
    const [mn, mx] = this.stadium.windRange;
    if (mn === 0 && mx === 0) {
      this.windMs = 0;
    } else {
      this.windMs = Math.round((mn + Math.random() * (mx - mn)) * 10) / 10;
    }
  }

  startSession(mode = this.mode) {
    this.mode = mode;
    this.scores = { 1: 0, 2: 0 };
    this.hrs = { 1: 0, 2: 0 };
    this.streak = 0;
    this.maxDistM = 0;
    this.activePlayer = 1;
    this.pitchesTotal = mode === 'derby' ? 10 : mode === 'vs' ? 10 : 999; // vs: 5 each
    this.pitchesLeft = this.pitchesTotal;
    this.lastResult = null;
    this.fireworks = [];
    this.rollWind();
    this.beginWindup();
  }

  beginWindup() {
    if (this.mode !== 'practice' && this.pitchesLeft <= 0) {
      this.phase = 'FINISHED';
      this.cb.onSessionFinish?.({
        mode: this.mode,
        scores: { ...this.scores },
        hrs: { ...this.hrs },
        maxDistM: this.maxDistM
      });
      return;
    }

    if (this.mode === 'vs') {
      // First 5 pitches = 1P, next 5 pitches = 2P
      const nextP = this.pitchesLeft > 5 ? 1 : 2;
      if (nextP !== this.activePlayer) {
        this.activePlayer = nextP;
        this.streak = 0;
        this.showBanner('🔄 換 2P 上場打擊！', '準備挑戰 1P 的紀錄！', '#38bdf8', 1.6);
      }
    }

    this.phase = 'WINDUP';
    this.phaseTimer = 0;
    this.hasSwung = false;
    this.swingAnim = 0;
    this.ballTrail = [];
    this.flight = null;

    // Pick pitch
    if (this.mode === 'practice' && this.practicePitchId !== 'random') {
      this.currentPitch = PITCHES.find((p) => p.id === this.practicePitchId) || PITCHES[0];
    } else {
      this.currentPitch = PITCHES[Math.floor(Math.random() * PITCHES.length)];
    }

    const p = this.currentPitch;
    this.pitchSpeedKmh = Math.round(p.minKmh + Math.random() * (p.maxKmh - p.minKmh));
    this.pitchTargetX = STAGE.ZONE_LEFT + 22 + Math.random() * (STAGE.ZONE_RIGHT - STAGE.ZONE_LEFT - 44);
    this.pitchTargetY = STAGE.ZONE_TOP + 18 + Math.random() * (STAGE.ZONE_BOTTOM - STAGE.ZONE_TOP - 36);
    this.pitchT = 0;
    this.ballX = STAGE.MOUND_X;
    this.ballY = STAGE.MOUND_Y - 14;
    this.ballScale = 0.24;
    this.cb.onPitchAnnounced?.(p, this.pitchSpeedKmh);
  }

  setAim(x, y) {
    this.aimX = Math.max(STAGE.ZONE_LEFT - 14, Math.min(STAGE.ZONE_RIGHT + 14, x));
    this.aimY = Math.max(STAGE.ZONE_TOP - 14, Math.min(STAGE.ZONE_BOTTOM + 14, y));
  }

  showBanner(text, sub = '', color = '#fde047', dur = 1.6) {
    this.bannerText = text;
    this.bannerSub = sub;
    this.bannerColor = color;
    this.bannerLife = dur;
  }

  spawnFireworks(count = 2) {
    const colors = ['#fde047', '#ff4f8b', '#38bdf8', '#4ade80', '#f97316'];
    for (let f = 0; f < count; f++) {
      const fx = 90 + Math.random() * (STAGE.W - 180);
      const fy = 55 + Math.random() * 95;
      const col = colors[Math.floor(Math.random() * colors.length)];
      for (let i = 0; i < 18; i++) {
        const a = (Math.PI * 2 * i) / 18 + Math.random() * 0.2;
        const spd = 45 + Math.random() * 115;
        this.fireworks.push({
          x: fx,
          y: fy,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          color: col,
          life: 0.75 + Math.random() * 0.45,
          maxLife: 1.2
        });
      }
    }
    this.cb.onFirework?.();
  }

  swing() {
    if (this.phase === 'IDLE' || this.phase === 'FINISHED') {
      this.startSession(this.mode);
      return 'STARTED';
    }
    if (this.phase !== 'PITCHING' || this.hasSwung) return 'IGNORED';

    this.hasSwung = true;
    this.swingAnim = 0.001;

    // Ideal contact is pitchT around 0.96 (window 0.74 .. 1.15)
    const timingErr = this.pitchT - 0.96; // negative = early, positive = late
    const absTime = Math.abs(timingErr);

    const sweetRadius = 46 * this.bat.sweetBonus;
    const distAim = Math.hypot(this.ballX - this.aimX, this.ballY - this.aimY);

    // Missed completely?
    if (absTime > 0.22 || distAim > sweetRadius * 1.65) {
      this.cb.onSwingMiss?.();
      this.streak = 0;
      const reason = timingErr < -0.22 ? '太早揮棒！' : timingErr > 0.22 ? '太晚出棒！' : '球路偏掉揮空！';
      this.lastResult = { type: 'MISS', label: '揮棒落空', reason, distM: 0, exitKmh: 0, angleDeg: 0, points: 0 };
      this.showBanner('💨 揮棒落空！', reason, '#94a3b8', 1.2);
      return 'MISS';
    }

    // Contact! Calculate quality (0..1)
    const timeScore = Math.max(0, 1 - absTime / 0.22);
    const aimScore = Math.max(0, 1 - distAim / (sweetRadius * 1.65));
    const quality = timeScore * 0.65 + aimScore * 0.35;
    const isFever = this.streak >= 2;
    const feverMult = isFever ? 1.12 : 1.0;

    // Launch parameters
    const exitKmh = Math.round((112 + quality * 68) * this.bat.powerBonus * feverMult);
    // Launch angle ideal 26-34 deg when quality high
    const dyFactor = (this.aimY - this.ballY) / 45; // hitting slightly under ball lifts it!
    const angleDeg = Math.round(Math.max(6, Math.min(54, 16 + quality * 18 + dyFactor * 10)));
    // Spray angle (-38 left field .. +38 right field) driven by timing!
    const sprayDeg = Math.max(-42, Math.min(42, timingErr * 175));

    // Distance calculation with stadium wind!
    const rad = (angleDeg * Math.PI) / 180;
    const vMs = exitKmh / 3.6;
    const rawDistM = (vMs * vMs * Math.sin(2 * rad)) / 9.81;
    // Scale to realistic baseball aerodynamics (drag + carry) + wind
    const distM = Math.round(Math.max(24, rawDistM * 0.73 + this.windMs * 2.4));

    const isFoul = Math.abs(sprayDeg) > 36;
    const isHR = !isFoul && distM >= this.stadium.wallDistM && angleDeg >= 16;
    const isMonsterHR = isHR && distM >= 136;

    let type = 'HIT';
    let label = '強勁安打！';
    let points = 30;
    let color = '#38bdf8';

    if (isFoul) {
      type = 'FOUL';
      label = '界外飛球';
      points = 0;
      color = '#cbd5e1';
      this.streak = 0;
    } else if (isMonsterHR) {
      type = 'MONSTER_HR';
      label = '🔥 特大號全壘打！';
      this.streak += 1;
      points = (150 + (distM - 120) * 4) * (isFever ? 2 : 1);
      color = '#fde047';
    } else if (isHR) {
      type = 'HR';
      label = '⚾ HOME RUN！全壘打！';
      this.streak += 1;
      points = (100 + (distM - 115) * 3) * (isFever ? 2 : 1);
      color = '#fbbf24';
    } else if (distM >= 88) {
      type = 'DOUBLE';
      label = '💥 警戒區深遠長打！';
      points = 45;
      color = '#4ade80';
      this.streak = 0;
    } else {
      type = 'GROUND';
      label = '安打穿越內野';
      points = 20;
      color = '#60a5fa';
      this.streak = 0;
    }

    if (isHR) {
      this.hrs[this.activePlayer] += 1;
      if (distM > this.maxDistM) this.maxDistM = distM;
    }
    this.scores[this.activePlayer] += points;

    this.lastResult = {
      type,
      label,
      distM,
      exitKmh,
      angleDeg,
      sprayDeg,
      points,
      isHR,
      isFever,
      streak: this.streak,
      pitchName: this.currentPitch.name,
      pitchSpeedKmh: this.pitchSpeedKmh
    };

    // Launch animated flight arc on canvas
    const sprayRad = (sprayDeg * Math.PI) / 180;
    this.flight = {
      t: 0,
      dur: isHR ? 2.1 : 1.35,
      startX: this.ballX,
      startY: this.ballY,
      endX: STAGE.W / 2 + Math.sin(sprayRad) * (isHR ? 225 : 160),
      endY: isHR ? 68 - Math.min(35, (distM - 120) * 0.9) : 148 + (120 - distM) * 0.7,
      peakLift: isHR ? 165 : 75,
      isHR,
      trail: []
    };

    this.phase = 'HITSTOP';
    this.phaseTimer = 0;
    this.cb.onBatCrack?.(this.bat.soundType, isHR);
    this.showBanner(
      label,
      isFoul ? '差一點就界內啦！' : `飛行 ${distM}m • 初速 ${exitKmh}km/h • 仰角 ${angleDeg}°`,
      color,
      isHR ? 2.2 : 1.4
    );
    return type;
  }

  consumePitchAndAdvance() {
    if (this.mode !== 'practice') {
      this.pitchesLeft = Math.max(0, this.pitchesLeft - 1);
    }
    this.cb.onPitchComplete?.(this.lastResult);
    this.phase = 'RESULT';
    this.phaseTimer = 0;
  }

  step(dt) {
    const cdt = Math.min(0.033, Math.max(0.001, dt));

    if (this.bannerLife > 0) this.bannerLife = Math.max(0, this.bannerLife - cdt);
    if (this.swingAnim > 0 && this.swingAnim < 1) {
      this.swingAnim = Math.min(1, this.swingAnim + cdt * 5.2);
    }

    // Fireworks update
    for (let i = this.fireworks.length - 1; i >= 0; i--) {
      const p = this.fireworks[i];
      p.vy += 170 * cdt;
      p.x += p.vx * cdt;
      p.y += p.vy * cdt;
      p.life -= cdt;
      if (p.life <= 0) this.fireworks.splice(i, 1);
    }

    if (this.phase === 'WINDUP') {
      this.phaseTimer += cdt;
      if (this.phaseTimer >= 0.65) {
        this.phase = 'PITCHING';
        this.phaseTimer = 0;
        this.cb.onPitchThrow?.();
      }
    } else if (this.phase === 'PITCHING') {
      const p = this.currentPitch;
      this.pitchT += cdt / p.travelSec;

      // Perspective depth curve (ball accelerates visually near home plate)
      const prog = Math.min(1.22, this.pitchT);
      const breakCurve = prog * prog * prog; // sharp late break!
      const flutterX = p.flutter ? Math.sin(prog * Math.PI * 5) * p.flutter * prog : 0;

      const baseX = this.pitchStartX + (this.pitchTargetX - this.pitchStartX) * prog;
      const baseY = this.pitchStartY + (this.pitchTargetY - this.pitchStartY) * prog;
      this.ballX = baseX + p.breakX * breakCurve * 0.55 + flutterX;
      this.ballY = baseY + p.breakY * breakCurve * 0.52 - Math.sin(prog * Math.PI) * 18;
      this.ballScale = 0.24 + Math.pow(Math.max(0, prog), 1.65) * 0.92;

      this.ballTrail.push({ x: this.ballX, y: this.ballY, r: 10 * this.ballScale });
      if (this.ballTrail.length > 12) this.ballTrail.shift();

      // Gentle auto-track assist so mobile & casual players can focus on swing timing!
      if (this.autoTrack && !this.hasSwung) {
        this.aimX += (this.ballX - this.aimX) * Math.min(1, cdt * 7.5);
        this.aimY += (this.ballY - this.aimY) * Math.min(1, cdt * 7.5);
      }

      if (this.pitchT >= 1.18) {
        if (!this.hasSwung) {
          this.cb.onCatcherPop?.();
          this.streak = 0;
          this.lastResult = { type: 'CALLED', label: '好球進壘！', distM: 0, exitKmh: 0, angleDeg: 0, points: 0 };
          this.showBanner('👀 好球沒出棒！', `${p.name} ${this.pitchSpeedKmh} km/h`, '#94a3b8', 1.15);
        }
        this.consumePitchAndAdvance();
      }
    } else if (this.phase === 'HITSTOP') {
      this.phaseTimer += cdt;
      if (this.phaseTimer >= (this.flight?.isHR ? 0.11 : 0.04)) {
        this.phase = 'BALL_FLIGHT';
        this.phaseTimer = 0;
      }
    } else if (this.phase === 'BALL_FLIGHT') {
      const f = this.flight;
      f.t += cdt / f.dur;
      const u = Math.min(1, f.t);
      const x = f.startX + (f.endX - f.startX) * u;
      const linearY = f.startY + (f.endY - f.startY) * u;
      const arc = Math.sin(u * Math.PI) * f.peakLift;
      this.ballX = x;
      this.ballY = linearY - arc;
      this.ballScale = Math.max(0.16, 1.05 * (1 - u * 0.82));
      f.trail.push({ x: this.ballX, y: this.ballY, r: Math.max(2, 9 * this.ballScale) });
      if (f.trail.length > 26) f.trail.shift();

      if (f.isHR && f.t >= 0.48 && !f.fired) {
        f.fired = true;
        this.spawnFireworks(3);
      }
      if (f.t >= 1) {
        this.consumePitchAndAdvance();
      }
    } else if (this.phase === 'RESULT') {
      this.phaseTimer += cdt;
      if (this.phaseTimer >= 1.05) {
        this.beginWindup();
      }
    }
  }
}
