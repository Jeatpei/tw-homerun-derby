import { STADIUMS, PITCHES, BATS } from './data.js';
import { audio } from './audio.js';
import { DerbyEngine, STAGE } from './engine.js';
import { DerbyRenderer } from './renderer.js';

const STORAGE_KEY = 'tw_homerun_derby_v1';

function loadState() {
  const def = {
    stadiumId: 'dome',
    batId: 'maple',
    careerHR: 0,
    careerMaxDist: 0,
    bestDerbyScore: 0,
    autoTrack: true,
    muted: false
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...def, ...JSON.parse(raw) } : def;
  } catch (_) {
    return def;
  }
}

const state = loadState();
const saveState = () => {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) {}
};

// DOM
const canvas = document.getElementById('derby-canvas');
const careerHrEl = document.getElementById('career-hr');
const careerMaxEl = document.getElementById('career-max');
const btnAutoTrack = document.getElementById('btn-autotrack');
const btnMute = document.getElementById('btn-mute');
const stadiumTabsEl = document.getElementById('stadium-tabs');
const sbTurnLabel = document.getElementById('sb-turn-label');
const sbScore = document.getElementById('sb-score');
const sbHr = document.getElementById('sb-hr');
const sbLeft = document.getElementById('sb-left');
const sbPitch = document.getElementById('sb-pitch');
const practiceBar = document.getElementById('practice-bar');
const practiceSelect = document.getElementById('practice-pitch-select');
const btnSwing = document.getElementById('btn-swing');
const swingBtnLabel = document.getElementById('swing-btn-label');
const swingBtnSub = document.getElementById('swing-btn-sub');
const btnRestart = document.getElementById('btn-restart');
const statcastBar = document.getElementById('statcast-bar');
const batRackEl = document.getElementById('bat-rack');
const pitchListEl = document.getElementById('pitch-list');
const btnCardExport = document.getElementById('btn-card-export');

const finishModal = document.getElementById('finish-modal');
const finishBadge = document.getElementById('finish-badge');
const finishTitle = document.getElementById('finish-title');
const finishDesc = document.getElementById('finish-desc');
const finishMetrics = document.getElementById('finish-metrics');
const btnFinishExport = document.getElementById('btn-finish-export');
const btnFinishAgain = document.getElementById('btn-finish-again');
const toastEl = document.getElementById('toast');

let toastT = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => (toastEl.hidden = true), 2500);
}

const getStadium = () => STADIUMS.find((s) => s.id === state.stadiumId) || STADIUMS[0];
const getBat = () => BATS.find((b) => b.id === state.batId) || BATS[0];

audio.setMuted(state.muted);
const renderer = new DerbyRenderer(canvas);
const engine = new DerbyEngine(getStadium(), getBat(), {
  onPitchThrow: () => audio.pitchThrow(),
  onSwingMiss: () => audio.swingMiss(),
  onCatcherPop: () => audio.catcherPop(),
  onBatCrack: (soundType, isHR) => audio.batCrack(soundType, isHR),
  onFirework: () => audio.firework(),
  onPitchAnnounced: (p, kmh) => {
    sbPitch.textContent = `${p.emoji} ${p.name} ${kmh}km`;
  },
  onPitchComplete: (res) => {
    if (res && res.isHR) {
      const prevUnlocked = BATS.filter((b) => state.careerHR >= b.unlockHR).length;
      state.careerHR += 1;
      if (res.distM > state.careerMaxDist) state.careerMaxDist = res.distM;
      const nowUnlocked = BATS.filter((b) => state.careerHR >= b.unlockHR).length;
      if (nowUnlocked > prevUnlocked) {
        const nb = BATS[nowUnlocked - 1];
        audio.unlock();
        showToast(`🔓 解鎖新球棒「${nb.emoji} ${nb.name}」！快到右側球棒架裝備！`);
      }
      saveState();
      renderBatRack();
    }
    if (res) {
      statcastBar.innerHTML = res.distM > 0
        ? `📊 <strong>${res.label}</strong> • 球種 ${res.pitchName} (${res.pitchSpeedKmh}km/h) → 飛行 <strong>${res.distM}m</strong> • 初速 <strong>${res.exitKmh}km/h</strong> • 仰角 ${res.angleDeg}° (+${res.points}分)`
        : `📊 <strong>${res.label}</strong> • ${res.reason || '再盯緊下一顆球的黃色時機圈！'}`;
    }
    updateHUD();
  },
  onSessionFinish: (summary) => {
    if (summary.mode === 'derby' && summary.scores[1] > state.bestDerbyScore) {
      state.bestDerbyScore = summary.scores[1];
      saveState();
    }
    openFinishModal(summary);
  }
});
engine.autoTrack = state.autoTrack;
window.__DERBY_APP__ = { engine, state };

function renderStadiumTabs() {
  stadiumTabsEl.innerHTML = '';
  for (const s of STADIUMS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `seg-btn${s.id === state.stadiumId ? ' active' : ''}`;
    b.textContent = `🏟️ ${s.short}`;
    b.addEventListener('click', () => {
      state.stadiumId = s.id;
      engine.setStadium(s);
      saveState();
      renderStadiumTabs();
      showToast(`🏟️ 切換至「${s.name}」— ${s.badge}`);
    });
    stadiumTabsEl.appendChild(b);
  }
}

function renderBatRack() {
  batRackEl.innerHTML = '';
  for (const b of BATS) {
    const unlocked = state.careerHR >= b.unlockHR;
    const eq = state.batId === b.id;
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `bat-card${eq ? ' equipped' : ''}${!unlocked ? ' locked' : ''}`;
    card.innerHTML = `
      <div class="bat-top">
        <span>${b.emoji} ${b.name}</span>
        <span>${eq ? '★裝備中' : unlocked ? '可裝備' : `🔒${b.unlockHR}轟`}</span>
      </div>
      <div class="bat-meta">威力 ×${b.powerBonus.toFixed(2)} • ${b.soundType === 'metal' ? '爆音金屬' : '紮實木棒'}</div>
    `;
    card.addEventListener('click', () => {
      if (!unlocked) {
        showToast(`🔒 累積擊出 ${b.unlockHR} 支全壘打即可解鎖「${b.name}」！`);
        return;
      }
      state.batId = b.id;
      engine.setBat(b);
      saveState();
      renderBatRack();
      audio.batCrack(b.soundType, false);
      showToast(`🏏 已裝備「${b.emoji} ${b.name}」！`);
    });
    batRackEl.appendChild(card);
  }
}

function renderPitchGuide() {
  pitchListEl.innerHTML = '';
  practiceSelect.innerHTML = '<option value="random">🎲 全 6 種隨機配球</option>';
  for (const p of PITCHES) {
    const div = document.createElement('div');
    div.className = 'pitch-item';
    div.innerHTML = `<strong style="color:${p.color}">${p.emoji} ${p.name} (${p.minKmh}-${p.maxKmh}km)</strong><span>${p.tip}</span>`;
    pitchListEl.appendChild(div);

    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = `${p.emoji} 狂練 ${p.name}`;
    practiceSelect.appendChild(opt);
  }
}

function updateHUD() {
  careerHrEl.textContent = `${state.careerHR} 轟`;
  careerMaxEl.textContent = `${state.careerMaxDist} m`;
  btnAutoTrack.classList.toggle('active', state.autoTrack);
  btnAutoTrack.textContent = state.autoTrack ? '🎯 追球輔助' : '🕹️ 手動瞄準';
  btnMute.textContent = state.muted ? '🔇' : '🔊';

  if (engine.mode === 'vs') {
    sbTurnLabel.textContent = `⚔️ ${engine.activePlayer}P 打擊中`;
    sbScore.textContent = `1P:${engine.scores[1]} / 2P:${engine.scores[2]}`;
    sbHr.textContent = `${engine.hrs[1]}轟 vs ${engine.hrs[2]}轟`;
  } else {
    sbTurnLabel.textContent = engine.mode === 'practice' ? '🎯 特訓打擊' : '🏆 本局積分';
    sbScore.textContent = `${engine.scores[1]} 分`;
    sbHr.textContent = `${engine.hrs[1]} 轟 • 🔥${engine.streak}`;
  }
  sbLeft.textContent = engine.mode === 'practice' ? '無限球' : `${engine.pitchesLeft} 球`;

  if (engine.phase === 'IDLE' || engine.phase === 'FINISHED') {
    swingBtnLabel.textContent = '⚾ 開始全壘打大賽！';
    swingBtnSub.textContent = '點畫面 / 按空白鍵 揮棒 • 黃圈縮到球上就是甜蜜點！';
  } else {
    swingBtnLabel.textContent = engine.streak >= 2 ? '🔥 FEVER 爆轟揮棒！' : '⚾ 用力揮棒！';
    swingBtnSub.textContent = state.autoTrack ? '抓準黃色時機圈縮到球上按下去！' : '滑鼠/手指移動準星並抓準時機揮棒！';
  }
}

function openFinishModal(sum) {
  finishModal.hidden = false;
  if (sum.mode === 'vs') {
    const winner = sum.scores[1] > sum.scores[2] ? '🏆 1P 奪得全壘打王！' : sum.scores[2] > sum.scores[1] ? '🏆 2P 逆轉封王！' : '🤝 雙方平手！勢均力敵！';
    finishBadge.textContent = '⚔️ 雙人全壘打 PK 結算';
    finishTitle.textContent = winner;
    finishDesc.textContent = `1P：${sum.hrs[1]} 轟 (${sum.scores[1]} 分) vs 2P：${sum.hrs[2]} 轟 (${sum.scores[2]} 分)`;
    finishMetrics.innerHTML = `
      <div class="metric-box"><small>1P 積分</small><strong>${sum.scores[1]}</strong></div>
      <div class="metric-box"><small>2P 積分</small><strong>${sum.scores[2]}</strong></div>
      <div class="metric-box"><small>本場最遠</small><strong>${sum.maxDistM}m</strong></div>
    `;
  } else {
    finishBadge.textContent = `🏟️ ${getStadium().name} 結算`;
    finishTitle.textContent = sum.hrs[1] >= 6 ? '🔥 大巨蛋傳說重砲手！' : sum.hrs[1] >= 3 ? '⚾ 強打中心棒次！' : '💪 繼續調整揮棒節奏！';
    finishDesc.textContent = `生涯累計已轟出 ${state.careerHR} 支全壘打，最遠紀錄 ${state.careerMaxDist} 公尺！`;
    finishMetrics.innerHTML = `
      <div class="metric-box"><small>本局積分</small><strong>${sum.scores[1]}</strong></div>
      <div class="metric-box"><small>本局全壘打</small><strong>${sum.hrs[1]} 轟</strong></div>
      <div class="metric-box"><small>本場最遠</small><strong>${sum.maxDistM}m</strong></div>
    `;
  }
}

function exportScorecard() {
  const c = document.createElement('canvas');
  c.width = 880;
  c.height = 500;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 880, 500);
  g.addColorStop(0, '#0b1838');
  g.addColorStop(1, '#1e3a8a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 880, 500);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 18, 844, 464);

  ctx.fillStyle = '#fde047';
  ctx.font = '900 36px "Noto Sans TC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('⚾ 台灣大巨蛋全壘打大賽 榮譽戰績卡', 440, 88);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 24px "Noto Sans TC", sans-serif';
  ctx.fillText(`🏟️ 主場：${getStadium().name}   •   🏏 裝備：${getBat().emoji} ${getBat().name}`, 440, 152);

  const cards = [
    ['生涯全壘打', `${state.careerHR} 轟`],
    ['最遠特大號', `${state.careerMaxDist} 公尺`],
    ['單局最高分', `${state.bestDerbyScore} 分`]
  ];
  cards.forEach(([k, v], i) => {
    const x = 100 + i * 240;
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fillRect(x, 210, 200, 145);
    ctx.fillStyle = '#93c5fd';
    ctx.font = '700 18px "Noto Sans TC", sans-serif';
    ctx.fillText(k, x + 100, 255);
    ctx.fillStyle = '#fde047';
    ctx.font = '900 34px "Noto Sans TC", sans-serif';
    ctx.fillText(v, x + 100, 316);
  });

  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = '700 16px "Noto Sans TC", sans-serif';
  ctx.fillText('台灣大巨蛋全壘打大賽 PWA • $0 免費離線暢玩', 440, 444);

  const a = document.createElement('a');
  a.download = `tw-homerun-card-${Date.now()}.png`;
  a.href = c.toDataURL('image/png');
  a.click();
  showToast('📸 已下載專屬全壘打戰績卡 PNG！');
}

// Events
document.querySelectorAll('#mode-tabs .seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#mode-tabs .seg-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const mode = btn.dataset.mode;
    practiceBar.hidden = mode !== 'practice';
    finishModal.hidden = true;
    engine.startSession(mode);
    updateHUD();
  });
});

practiceSelect.addEventListener('change', () => {
  engine.practicePitchId = practiceSelect.value;
  showToast(`🎯 特訓球種已切換！`);
});

btnAutoTrack.addEventListener('click', () => {
  state.autoTrack = !state.autoTrack;
  engine.autoTrack = state.autoTrack;
  saveState();
  updateHUD();
  showToast(state.autoTrack ? '🎯 已開啟「智慧追球輔助」— 專注揮棒時機！' : '🕹️ 已切換「手動精準瞄準」— 拖曳或移動準星咬球！');
});

btnMute.addEventListener('click', () => {
  state.muted = !state.muted;
  audio.setMuted(state.muted);
  saveState();
  updateHUD();
});

function updateAimFromEvent(e) {
  const rect = canvas.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / rect.width) * STAGE.W;
  const y = ((e.clientY - rect.top) / rect.height) * STAGE.H;
  engine.setAim(x, y);
}

canvas.addEventListener('pointermove', (e) => {
  if (!state.autoTrack || e.buttons > 0) updateAimFromEvent(e);
});

canvas.addEventListener('pointerdown', (e) => {
  updateAimFromEvent(e);
  engine.swing();
  updateHUD();
});

btnSwing.addEventListener('click', () => {
  engine.swing();
  updateHUD();
});

btnRestart.addEventListener('click', () => {
  finishModal.hidden = true;
  engine.startSession(engine.mode);
  updateHUD();
});

btnFinishAgain.addEventListener('click', () => {
  finishModal.hidden = true;
  engine.startSession(engine.mode);
  updateHUD();
});

btnCardExport.addEventListener('click', exportScorecard);
btnFinishExport.addEventListener('click', exportScorecard);

window.addEventListener('keydown', (e) => {
  if (e.key === ' ' || e.key === 'Enter') {
    e.preventDefault();
    if (!finishModal.hidden) {
      finishModal.hidden = true;
      engine.startSession(engine.mode);
    } else {
      engine.swing();
    }
    updateHUD();
  }
});

// Main 60fps loop
let lastTs = performance.now();
function loop(ts) {
  const dt = Math.min(0.033, (ts - lastTs) / 1000);
  lastTs = ts;
  engine.step(dt);
  renderer.render(engine, dt);
  requestAnimationFrame(loop);
}

renderStadiumTabs();
renderBatRack();
renderPitchGuide();
updateHUD();
requestAnimationFrame(loop);

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
