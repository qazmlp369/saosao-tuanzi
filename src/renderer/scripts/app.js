import { MascotPlayer, STATE_META } from './mascotPlayer.js';
import { ChibiSpriteRig } from './chibiSpriteRig.js';
import { SoundEffects } from './soundEffects.js';
import { initExtraTools } from './extraTools.js';

const api = window.tuanziApi;

// ---------- 工具函数 ----------
function formatBytes(bytes) {
  const num = Number(bytes) || 0;
  if (num < 1024) return `${num} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let val = num / 1024;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val >= 100 ? val.toFixed(0) : val >= 10 ? val.toFixed(1) : val.toFixed(2)} ${units[idx]}`;
}

function formatShortDate(msOrIso) {
  if (!msOrIso) return '—';
  const d = new Date(msOrIso);
  if (Number.isNaN(d.getTime())) return '—';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getCategoryIconSvg(ruleId) {
  switch (ruleId) {
    case 'browser_cache':
      return '<svg class="icon-svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><line x1="3" y1="12" x2="21" y2="12"/><path d="M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>';
    case 'explorer_cache':
      return '<svg class="icon-svg" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 15l-5-5L5 20"/></svg>';
    case 'user_temp':
      return '<svg class="icon-svg" viewBox="0 0 24 24"><path d="M6 3h12M6 21h12M8 3v4l4 5-4 5v4M16 3v4l-4 5 4 5v4"/></svg>';
    case 'crash_reports':
      return '<svg class="icon-svg" viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="14" x2="15" y2="14"/></svg>';
    case 'graphics_updater_cache':
      return '<svg class="icon-svg" viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="2"/><rect x="9" y="9" width="6" height="6"/><line x1="9" y1="2" x2="9" y2="5"/><line x1="15" y1="2" x2="15" y2="5"/><line x1="9" y1="19" x2="9" y2="22"/><line x1="15" y1="19" x2="15" y2="22"/></svg>';
    case 'dev_cache':
      return '<svg class="icon-svg" viewBox="0 0 24 24"><path d="M21 8l-9-5-9 5v8l9 5 9-5V8z"/><polyline points="3.3 7 12 12 20.7 7"/><line x1="12" y1="22" x2="12" y2="12"/></svg>';
    default:
      return '<svg class="icon-svg" viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
  }
}

// ---------- 应用状态 ----------
const state = {
  phase: 'idle', // idle | scanning | confirm | cleaning | report
  homeTab: 'whitelist', // whitelist | protected
  settings: {
    characterId: 'mochi',
    palette: 'cream',
    motionLevel: 'standard',
    soundEnabled: false,
    explorerOverlayEnabled: true,
    dancerModel: 'michelle',
    danceStageTheme: 'studio'
  },
  danceSpeed: 1.0,
  isDancePreviewOnly: false,
  themes: [],
  drives: [],
  activeHeroDriveIndex: 0,
  rules: [],
  protectedZones: [],
  customSandboxDir: null,
  scanItems: [],
  expandedGroups: new Set(),
  groupVisibleLimits: new Map(),
  searchQuery: '',
  sortBy: 'size-desc',
  deleteMode: 'trash', // trash | permanent
  lastReport: null,
  reportFilter: 'issues',
  history: []
};

// ---------- DOM 引用 ----------
const els = {
  sandboxModePill: document.getElementById('sandboxModePill'),
  sandboxBanner: document.getElementById('sandboxBanner'),
  sandboxPathText: document.getElementById('sandboxPathText'),
  btnClearSandbox: document.getElementById('btnClearSandbox'),

  btnQuickDarkToggle: document.getElementById('btnQuickDarkToggle'),
  themeToggleIcon: document.getElementById('themeToggleIcon'),
  btnHistory: document.getElementById('btnHistory'),
  historyBadge: document.getElementById('historyBadge'),
  btnStorageSettings: document.getElementById('btnStorageSettings'),
  btnThemeSettings: document.getElementById('btnThemeSettings'),

  heroDonutArc: document.getElementById('heroDonutArc'),
  heroRingFreeVal: document.getElementById('heroRingFreeVal'),
  heroRingSub: document.getElementById('heroRingSub'),
  heroDrivePills: document.getElementById('heroDrivePills'),
  heroHeadline: document.getElementById('heroHeadline'),
  btnHeroRefreshDrives: document.getElementById('btnHeroRefreshDrives'),

  mascotName: document.getElementById('mascotName'),
  stateChip: document.getElementById('stateChip'),
  mascotSpeech: document.getElementById('mascotSpeech'),
  mascotStage: document.getElementById('mascotStage'),
  mascotActor: document.getElementById('mascotActor'),

  btnPrimaryAction: document.getElementById('btnPrimaryAction'),
  btnPickSandbox: document.getElementById('btnPickSandbox'),
  btnOpenRecycleBinSide: document.getElementById('btnOpenRecycleBinSide'),
  quickCharGroup: document.getElementById('quickCharGroup'),
  quickMotionGroup: document.getElementById('quickMotionGroup'),

  drivesSection: document.getElementById('drivesSection'),
  drivesGrid: document.getElementById('drivesGrid'),
  btnRefreshDrives: document.getElementById('btnRefreshDrives'),
  homeTabGroup: document.getElementById('homeTabGroup'),
  rulesList: document.getElementById('rulesList'),
  protectedZonesList: document.getElementById('protectedZonesList'),

  viewHome: document.getElementById('viewHome'),
  viewScanning: document.getElementById('viewScanning'),
  viewPreview: document.getElementById('viewPreview'),
  viewCleaning: document.getElementById('viewCleaning'),
  viewReport: document.getElementById('viewReport'),
  viewLargeFiles: document.getElementById('viewLargeFiles'),
  viewEmptyFolders: document.getElementById('viewEmptyFolders'),

  scanProgressCategory: document.getElementById('scanProgressCategory'),
  scanCheckedCount: document.getElementById('scanCheckedCount'),
  scanMatchedCount: document.getElementById('scanMatchedCount'),
  scanMatchedBytes: document.getElementById('scanMatchedBytes'),
  btnCancelScanInline: document.getElementById('btnCancelScanInline'),

  heroTotalSize: document.getElementById('heroTotalSize'),
  heroTotalMeta: document.getElementById('heroTotalMeta'),
  heroSafePill: document.getElementById('heroSafePill'),
  heroCautiousPill: document.getElementById('heroCautiousPill'),
  searchInput: document.getElementById('searchInput'),
  sortSelect: document.getElementById('sortSelect'),
  btnSelectSafeOnly: document.getElementById('btnSelectSafeOnly'),
  btnSelectAllItems: document.getElementById('btnSelectAllItems'),
  btnClearAllItems: document.getElementById('btnClearAllItems'),
  categoryGroupsList: document.getElementById('categoryGroupsList'),
  confirmSummaryMain: document.getElementById('confirmSummaryMain'),
  btnRescan: document.getElementById('btnRescan'),
  btnOpenConfirmModal: document.getElementById('btnOpenConfirmModal'),

  cleanProgressTitle: document.getElementById('cleanProgressTitle'),
  cleanProgressCurrent: document.getElementById('cleanProgressCurrent'),
  cleanProgressFill: document.getElementById('cleanProgressFill'),
  cleanProgressText: document.getElementById('cleanProgressText'),
  cleanProgressPctBig: document.getElementById('cleanProgressPctBig'),
  cleanSpeedMetric: document.getElementById('cleanSpeedMetric'),
  cleanEtaMetric: document.getElementById('cleanEtaMetric'),
  cleanBytesMetric: document.getElementById('cleanBytesMetric'),
  cleanFeedOverlay: document.getElementById('cleanFeedOverlay'),
  cleanLiveTrashed: document.getElementById('cleanLiveTrashed'),
  cleanLiveSkipped: document.getElementById('cleanLiveSkipped'),
  cleanLiveFailed: document.getElementById('cleanLiveFailed'),
  btnCancelCleanInline: document.getElementById('btnCancelCleanInline'),
  cleanProgressDock: document.getElementById('cleanProgressDock'),
  danceStageCard: document.getElementById('danceStageCard'),
  danceCanvasMount: document.getElementById('danceCanvasMount'),
  danceModelLabel: document.getElementById('danceModelLabel'),
  danceClipTag: document.getElementById('danceClipTag'),
  danceSourceText: document.getElementById('danceSourceText'),
  dancerSwitchGroup: document.getElementById('dancerSwitchGroup'),
  btnNextDanceMove: document.getElementById('btnNextDanceMove'),
  btnDanceMedley: document.getElementById('btnDanceMedley'),
  btnDanceCamera: document.getElementById('btnDanceCamera'),
  btnDanceStageTheme: document.getElementById('btnDanceStageTheme'),
  btnDanceSpeed: document.getElementById('btnDanceSpeed'),
  btnImportDancer: document.getElementById('btnImportDancer'),
  btnCloseDancePreview: document.getElementById('btnCloseDancePreview'),
  btnPreviewDanceStage: document.getElementById('btnPreviewDanceStage'),

  reportHeadline: document.getElementById('reportHeadline'),
  reportNote: document.getElementById('reportNote'),
  repTrashedCount: document.getElementById('repTrashedCount'),
  repTrashedLabel: document.getElementById('repTrashedLabel'),
  repSkippedCount: document.getElementById('repSkippedCount'),
  repFailedCount: document.getElementById('repFailedCount'),
  repCancelledCount: document.getElementById('repCancelledCount'),
  reportFilterGroup: document.getElementById('reportFilterGroup'),
  reportListWrap: document.getElementById('reportListWrap'),
  btnReportRecycleBin: document.getElementById('btnReportRecycleBin'),
  btnReportStorage: document.getElementById('btnReportStorage'),
  btnReportRescan: document.getElementById('btnReportRescan'),

  confirmModal: document.getElementById('confirmModal'),
  confirmModalSummary: document.getElementById('confirmModalSummary'),
  confirmCategoryBreakdown: document.getElementById('confirmCategoryBreakdown'),
  cleanModeGroup: document.getElementById('cleanModeGroup'),
  confirmModeSafetyBanner: document.getElementById('confirmModeSafetyBanner'),
  confirmModeSafetyText: document.getElementById('confirmModeSafetyText'),
  btnConfirmCleanExecute: document.getElementById('btnConfirmCleanExecute'),

  settingsModal: document.getElementById('settingsModal'),
  characterChoices: document.getElementById('characterChoices'),
  paletteChoices: document.getElementById('paletteChoices'),
  motionChoices: document.getElementById('motionChoices'),
  systemMotionHint: document.getElementById('systemMotionHint'),
  explorerOverlayToggle: document.getElementById('explorerOverlayToggle'),
  btnDemoOverlay: document.getElementById('btnDemoOverlay'),
  soundToggle: document.getElementById('soundToggle'),
  btnTestSound: document.getElementById('btnTestSound'),
  statePreviewBtns: document.getElementById('statePreviewBtns'),

  historyModal: document.getElementById('historyModal'),
  historyList: document.getElementById('historyList'),
  btnClearHistory: document.getElementById('btnClearHistory')
};

const mascot = new MascotPlayer({
  stageEl: els.mascotStage,
  actorEl: els.mascotActor,
  speechEl: els.mascotSpeech,
  chipEl: els.stateChip,
  nameEl: els.mascotName
});

const sound = new SoundEffects();

// 按需懒加载 Three.js 3D 舞台：首页首屏 0 字节 3D 引擎解析，显著加速启动
let danceStage = null;
let danceStageLoadingPromise = null;

async function ensureDanceStage() {
  if (danceStage) return danceStage;
  if (!danceStageLoadingPromise) {
    danceStageLoadingPromise = import('./danceStage3d.js').then(({ DanceStage3D }) => {
      const stage = new DanceStage3D(els.danceCanvasMount, {
        onStatusChange: (info) => {
          if (!info) return;
          if (info.state === 'loading') {
            els.danceModelLabel.textContent = info.name || '加载中…';
            els.danceClipTag.textContent = '加载模型中…';
            els.danceSourceText.textContent = `${info.source || ''} · 正在加载 3D 骨骼动作…`;
          } else if (info.state === 'ready') {
            els.danceModelLabel.textContent = info.name || '3D 开源舞者';
            els.danceClipTag.textContent = info.clipName || 'Dance';
            els.danceSourceText.textContent = `${info.source || ''} · 鼠标左右拖动可 360° 观赏热舞`;
          } else if (info.state === 'error' || info.state === 'fallback') {
            els.danceClipTag.textContent = '静态降级';
            els.danceSourceText.textContent = info.message || '当前环境不支持 WebGL，核心清理仍正常运行';
          }
        }
      });
      const stageTheme = state.settings.danceStageTheme === 'midnight' ? 'midnight' : 'studio';
      stage.setStageTheme(stageTheme);
      stage.setStaticMode(mascot.getEffectiveMotionLevel() === 'static');
      stage.setSpeed(state.danceSpeed);
      danceStage = stage;
      return stage;
    });
  }
  return danceStageLoadingPromise;
}

// ---------- 视图切换（同步智能折叠磁盘条 + 3D 舞台按需加载与 GPU 节电控制） ----------
function switchView(viewId) {
  for (const el of [
    els.viewHome,
    els.viewScanning,
    els.viewPreview,
    els.viewCleaning,
    els.viewReport,
    els.viewLargeFiles,
    els.viewEmptyFolders
  ]) {
    if (el) el.classList.toggle('active', el.id === viewId);
  }
  const showMiniDrives =
    viewId === 'viewPreview' || viewId === 'viewCleaning' || viewId === 'viewReport';
  if (els.drivesSection) {
    els.drivesSection.classList.toggle('hidden', !showMiniDrives);
    els.drivesSection.classList.add('compact');
  }

  if (viewId === 'viewCleaning') {
    ensureDanceStage().then((stage) => {
      if (!els.viewCleaning.classList.contains('active')) return;
      stage.setStaticMode(mascot.getEffectiveMotionLevel() === 'static');
      stage.start();
      if (!stage.currentModel) {
        stage.loadBuiltin(state.settings.dancerModel || 'michelle');
      }
    });
  } else {
    state.isDancePreviewOnly = false;
    if (danceStage) {
      danceStage.pause();
    }
  }
}

function updatePrimaryActionButton() {
  const btn = els.btnPrimaryAction;
  btn.classList.remove('btn-danger', 'btn-primary');
  if (state.phase === 'scanning') {
    btn.textContent = '取消扫描';
    btn.classList.add('btn-danger');
  } else if (state.phase === 'cleaning') {
    btn.textContent = '取消清理';
    btn.classList.add('btn-danger');
  } else if (state.phase === 'confirm') {
    btn.textContent = '重新扫描';
    btn.classList.add('btn-primary');
  } else {
    btn.textContent = state.customSandboxDir ? '扫描测试目录' : '开始扫描';
    btn.classList.add('btn-primary');
  }
}

function updateSandboxBanner() {
  const active = Boolean(state.customSandboxDir);
  els.sandboxModePill.classList.toggle('hidden', !active);
  els.sandboxBanner.classList.toggle('hidden', !active);
  els.sandboxPathText.textContent = state.customSandboxDir || '';
  updatePrimaryActionButton();
}

function renderHeroStorageRing(index = state.activeHeroDriveIndex) {
  if (!state.drives.length) return;
  const safeIdx = Math.max(0, Math.min(index, state.drives.length - 1));
  state.activeHeroDriveIndex = safeIdx;
  const d = state.drives[safeIdx];

  const circumference = 2 * Math.PI * 64; // 402.12
  const pct = Math.max(2, Math.min(100, Number(d.usedPercent) || 0));
  const offset = circumference * (1 - pct / 100);

  if (els.heroDonutArc) {
    els.heroDonutArc.style.strokeDasharray = `${circumference.toFixed(2)}`;
    els.heroDonutArc.style.strokeDashoffset = `${offset.toFixed(2)}`;
    els.heroDonutArc.classList.toggle('is-warn', Boolean(d.isLowSpace || pct >= 82));
  }
  if (els.heroRingFreeVal) {
    els.heroRingFreeVal.textContent = formatBytes(d.freeBytes);
  }
  if (els.heroRingSub) {
    els.heroRingSub.textContent = `${d.letter} 可用 · 已用 ${pct}%`;
  }
  if (els.heroHeadline) {
    els.heroHeadline.textContent =
      d.isLowSpace || pct >= 82
        ? `${d.letter} 盘空间偏紧（已用 ${pct}%），建议立即瘦身`
        : `${d.letter} 盘状态健康，随时可一键释放冗余缓存`;
  }
  if (els.heroDrivePills) {
    els.heroDrivePills.innerHTML = state.drives
      .map(
        (drv, i) => `
      <button type="button" class="hero-drive-pill ${i === safeIdx ? 'active' : ''}" data-hero-drive-idx="${i}">
        <strong>${escapeHtml(drv.letter)}</strong>
        <span>${drv.usedPercent}%</span>
      </button>
    `
      )
      .join('');
  }
}

// ---------- 渲染：磁盘概览 ----------
async function refreshDrives() {
  try {
    state.drives = await api.listDrives();
  } catch {
    state.drives = [];
  }

  if (!state.drives.length) {
    els.drivesGrid.innerHTML = '<div class="empty-placeholder">未能读取本地磁盘列表</div>';
    return;
  }

  renderHeroStorageRing(state.activeHeroDriveIndex);

  els.drivesGrid.innerHTML = state.drives
    .map((d) => {
      const lowClass = d.isLowSpace ? ' low-space' : '';
      const lowTag = d.isLowSpace ? '<span class="drive-low-tag">偏紧</span>' : '';
      return `
        <div class="drive-card${lowClass}" title="${escapeHtml(d.letter)} ${escapeHtml(d.label)} · 可用 ${formatBytes(d.freeBytes)} / 共 ${formatBytes(d.totalBytes)}">
          <div class="drive-top">
            <span class="drive-name">${escapeHtml(d.letter)} ${escapeHtml(d.label)}</span>
            ${lowTag}
          </div>
          <div class="drive-bar-track">
            <div class="drive-bar-fill" style="width:${Math.min(100, d.usedPercent)}%"></div>
          </div>
          <div class="drive-meta">
            <span>可用 <strong>${formatBytes(d.freeBytes)}</strong></span>
            <span class="drive-total">共 ${formatBytes(d.totalBytes)} (${d.usedPercent}%)</span>
          </div>
        </div>
      `;
    })
    .join('');
}

// ---------- 渲染：首页双页签（白名单 vs 全盘绝对保护禁区） ----------
function applyHomeTab() {
  for (const btn of els.homeTabGroup.querySelectorAll('[data-home-tab]')) {
    btn.classList.toggle('active', btn.dataset.homeTab === state.homeTab);
  }
  els.rulesList.classList.toggle('hidden', state.homeTab !== 'whitelist');
  els.protectedZonesList.classList.toggle('hidden', state.homeTab !== 'protected');
}

function renderRules() {
  if (!state.rules.length) {
    els.rulesList.innerHTML = '<div class="empty-placeholder">暂无可用扫描规则</div>';
  } else {
    els.rulesList.innerHTML = state.rules
      .map((r) => {
        const lvl = r.safetyLevel === 'cautious' ? 'cautious' : 'safe';
        const lbl = r.safetyLabel || (lvl === 'cautious' ? '谨慎可选' : '安全推荐');
        return `
      <div class="rule-card v2-rule-card" title="${escapeHtml(r.reason)}">
        <div class="v2-rule-icon ${lvl}">${getCategoryIconSvg(r.id)}</div>
        <div class="v2-rule-body">
          <div class="rule-card-head">
            <span class="rule-cat">${escapeHtml(r.category)}</span>
            <span class="safety-pill ${lvl}">${escapeHtml(lbl)}</span>
          </div>
          <div class="v2-rule-sub">${escapeHtml(r.title)}</div>
        </div>
      </div>
    `;
      })
      .join('');
  }

  els.protectedZonesList.innerHTML = (state.protectedZones || [])
    .map(
      (z) => `
      <div class="protected-card" title="${escapeHtml(z.reason)}">
        <div class="protected-title">
          <svg class="icon-svg" viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
          ${escapeHtml(z.title)}
        </div>
        <div class="protected-examples">${escapeHtml(z.examples)}</div>
      </div>
    `
    )
    .join('');

  const whitelistTabBtn = els.homeTabGroup.querySelector('[data-home-tab="whitelist"]');
  if (whitelistTabBtn) {
    whitelistTabBtn.textContent = `安全扫描白名单（${state.rules.length} 类）`;
  }
  const protectedTabBtn = els.homeTabGroup.querySelector('[data-home-tab="protected"]');
  if (protectedTabBtn) {
    protectedTabBtn.textContent = `全盘绝对保护禁区（${(state.protectedZones || []).length} 类）`;
  }

  applyHomeTab();
}

// ---------- 渲染：全新按类汇总卡片 + 按需展开 44px 单行明细 ----------
function sortItems(items) {
  const list = [...items];
  if (state.sortBy === 'size-desc') list.sort((a, b) => b.size - a.size);
  else if (state.sortBy === 'size-asc') list.sort((a, b) => a.size - b.size);
  else if (state.sortBy === 'time-asc') list.sort((a, b) => a.mtimeMs - b.mtimeMs);
  else if (state.sortBy === 'time-desc') list.sort((a, b) => b.mtimeMs - a.mtimeMs);
  else if (state.sortBy === 'name-asc') list.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
  return list;
}

function buildCategoryGroups() {
  const q = state.searchQuery.trim().toLowerCase();
  const map = new Map();

  for (const item of state.scanItems) {
    if (q) {
      const hit =
        item.name.toLowerCase().includes(q) ||
        item.fullPath.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      if (!hit) continue;
    }

    const key = item.category;
    let group = map.get(key);
    if (!group) {
      group = {
        key,
        ruleId: item.ruleId,
        category: item.category,
        safetyLevel: item.safetyLevel === 'cautious' ? 'cautious' : 'safe',
        safetyLabel: item.safetyLabel || (item.safetyLevel === 'cautious' ? '谨慎可选' : '安全推荐'),
        reason: item.reason,
        totalBytes: 0,
        checkedBytes: 0,
        checkedCount: 0,
        items: []
      };
      map.set(key, group);
    }
    group.items.push(item);
    group.totalBytes += item.size;
    if (item.checked) {
      group.checkedCount += 1;
      group.checkedBytes += item.size;
    }
  }

  const groups = Array.from(map.values());
  // 安全推荐排前面，谨慎可选排下面；同级按总体积降序
  groups.sort((a, b) => {
    const rankA = a.safetyLevel === 'cautious' ? 1 : 0;
    const rankB = b.safetyLevel === 'cautious' ? 1 : 0;
    if (rankA !== rankB) return rankA - rankB;
    return b.totalBytes - a.totalBytes;
  });

  return groups;
}

function updatePreviewHeroAndSummary() {
  let totalBytes = 0;
  let safeBytes = 0;
  let safeCount = 0;
  let cautiousBytes = 0;
  let cautiousCount = 0;
  let selectedBytes = 0;
  let selectedCount = 0;

  for (const item of state.scanItems) {
    totalBytes += item.size;
    if (item.safetyLevel === 'cautious') {
      cautiousBytes += item.size;
      cautiousCount += 1;
    } else {
      safeBytes += item.size;
      safeCount += 1;
    }
    if (item.checked) {
      selectedBytes += item.size;
      selectedCount += 1;
    }
  }

  els.heroTotalSize.textContent = formatBytes(totalBytes);
  els.heroTotalMeta.textContent = `共发现 ${state.scanItems.length.toLocaleString('zh-CN')} 项候选文件`;
  els.heroSafePill.textContent = `安全推荐 ${formatBytes(safeBytes)} · ${safeCount.toLocaleString('zh-CN')} 项`;
  els.heroCautiousPill.textContent = `谨慎可选 ${formatBytes(cautiousBytes)} · ${cautiousCount.toLocaleString('zh-CN')} 项`;
  els.heroCautiousPill.classList.toggle('hidden', cautiousCount === 0);

  els.confirmSummaryMain.textContent = `已勾选 ${selectedCount.toLocaleString('zh-CN')} 项 · 预计移入回收站 ${formatBytes(selectedBytes)}`;
  els.btnOpenConfirmModal.disabled = selectedCount === 0;
  els.btnOpenConfirmModal.textContent =
    selectedCount > 0 ? `移入回收站（${selectedCount.toLocaleString('zh-CN')} 项）` : '移入回收站';
}

function renderCategoryGroups() {
  updatePreviewHeroAndSummary();
  const groups = buildCategoryGroups();
  const hasSearch = Boolean(state.searchQuery.trim());

  if (!groups.length) {
    els.categoryGroupsList.innerHTML =
      '<div class="empty-placeholder">当前搜索条件下没有匹配的文件</div>';
    return;
  }

  els.categoryGroupsList.innerHTML = groups
    .map((g) => {
      const isExpanded = hasSearch || state.expandedGroups.has(g.key);
      const isAllChecked = g.items.length > 0 && g.checkedCount === g.items.length;
      const isPartial = g.checkedCount > 0 && g.checkedCount < g.items.length;

      let bodyHtml = '';
      if (isExpanded) {
        const sorted = sortItems(g.items);
        const limit = state.groupVisibleLimits.get(g.key) || 80;
        const slice = sorted.slice(0, limit);
        const rows = slice
          .map((item) => {
            const parentRel = item.relativePath || item.fullPath;
            return `
              <div class="compact-item-row">
                <input class="group-check" type="checkbox" data-item-id="${escapeHtml(item.id)}" ${item.checked ? 'checked' : ''} />
                <div class="compact-item-main" title="${escapeHtml(item.fullPath)}">
                  <div class="compact-item-name">${escapeHtml(item.name)}</div>
                  <div class="compact-item-path">${escapeHtml(parentRel)}</div>
                </div>
                <div class="compact-item-size">${formatBytes(item.size)}</div>
                <div class="compact-item-time">${formatShortDate(item.mtimeMs)}</div>
                <button class="btn btn-xs btn-soft" data-reveal-path="${escapeHtml(item.fullPath)}" type="button" title="在资源管理器中定位该文件">
                  定位
                </button>
              </div>
            `;
          })
          .join('');

        const moreHtml =
          sorted.length > limit
            ? `<div class="group-more-bar">
                 <button class="btn btn-xs btn-soft" data-load-more-group="${escapeHtml(g.key)}" type="button">
                   展开更多（已显示 ${limit} / 共 ${sorted.length.toLocaleString('zh-CN')} 项，勾选分类将作用于全部项）
                 </button>
               </div>`
            : '';

        bodyHtml = `<div class="group-body">${rows}${moreHtml}</div>`;
      }

      return `
        <div class="group-card${isExpanded ? ' expanded' : ''}" data-group-key="${escapeHtml(g.key)}">
          <div class="group-header" data-toggle-group="${escapeHtml(g.key)}">
            <input
              class="group-check"
              type="checkbox"
              data-group-check="${escapeHtml(g.key)}"
              ${isAllChecked ? 'checked' : ''}
              data-indeterminate="${isPartial ? '1' : '0'}"
            />
            <div class="group-icon ${g.safetyLevel}">${getCategoryIconSvg(g.ruleId)}</div>
            <div class="group-info">
              <div class="group-title-row">
                <span class="group-name">${escapeHtml(g.category)}</span>
                <span class="safety-pill ${g.safetyLevel}">${escapeHtml(g.safetyLabel)}</span>
              </div>
              <div class="group-reason" title="${escapeHtml(g.reason)}">${escapeHtml(g.reason)}</div>
            </div>
            <div class="group-right">
              <div class="group-size-box">
                <div class="group-size">${formatBytes(g.totalBytes)}</div>
                <div class="group-count">${g.items.length.toLocaleString('zh-CN')} 项 · 已选 ${g.checkedCount.toLocaleString('zh-CN')}</div>
              </div>
              <button class="group-toggle-btn" data-toggle-group="${escapeHtml(g.key)}" type="button">
                ${isExpanded ? '收起 ▴' : '明细 ▾'}
              </button>
            </div>
          </div>
          ${bodyHtml}
        </div>
      `;
    })
    .join('');

  // 同步三态复选框的 indeterminate 属性
  for (const cb of els.categoryGroupsList.querySelectorAll('input[data-indeterminate="1"]')) {
    cb.indeterminate = true;
  }
}

// ---------- 渲染：清理报告 ----------
function renderReport(report) {
  state.lastReport = report;
  const trashedBytesText = formatBytes(report.trashedBytes);
  const isPermanent = report.deleteMode === 'permanent';
  const actionVerb = isPermanent ? '彻底删除并释放' : '移入回收站';

  if (report.status === 'empty') {
    els.reportHeadline.textContent = '没有发现需要清理的项目';
    els.reportNote.textContent = '当前白名单目录亮晶晶的，无需任何操作。';
  } else if (report.status === 'cancelled') {
    els.reportHeadline.textContent = `已取消清理 · 取消前已${actionVerb} ${trashedBytesText}`;
    els.reportNote.textContent = `本次取消前实际${actionVerb} ${report.trashedCount} 项，剩余 ${report.cancelledCount} 项保持原样未改动。`;
  } else if (report.status === 'partial_fail') {
    els.reportHeadline.textContent = `已${actionVerb} ${trashedBytesText}（含部分跳过或失败）`;
    els.reportNote.textContent = isPermanent
      ? '已彻底删除的文件已立刻释放磁盘空间（无法恢复）；未成功项已保留原位并在下方注明原因。'
      : '已移入的文件安全保存在 Windows 回收站中，可随时还原；未成功项已保留原位并在下方注明原因。';
  } else {
    els.reportHeadline.textContent = `已${actionVerb} ${trashedBytesText}`;
    els.reportNote.textContent = isPermanent
      ? '已彻底从磁盘永久删除并立刻释放对应可用空间（顶部磁盘容量已同步刷新）。'
      : '文件目前仍在 Windows 回收站中，可随时还原；如需立刻腾出空间，请清空回收站或前往 Windows 存储设置。';
  }

  els.repTrashedCount.textContent = String(report.trashedCount);
  els.repTrashedLabel.textContent = `${isPermanent ? '已彻底删除' : '已移入回收站'}（${trashedBytesText}）`;
  els.repSkippedCount.textContent = String(report.skippedCount);
  els.repFailedCount.textContent = String(report.failedCount);
  els.repCancelledCount.textContent = String(report.cancelledCount);

  renderReportRows();
}

function renderReportRows() {
  const report = state.lastReport;
  if (!report || !report.results || !report.results.length) {
    els.reportListWrap.innerHTML =
      '<div class="empty-placeholder">本次没有可展示的处理明细</div>';
    return;
  }

  const issues = report.results.filter((r) => r.status !== 'trashed');
  let list = state.reportFilter === 'issues' && issues.length > 0 ? issues : report.results;

  const order = { failed: 0, skipped: 1, cancelled: 2, trashed: 3 };
  list = [...list].sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9));

  const isPermanent = report.deleteMode === 'permanent';
  const labelMap = {
    trashed: isPermanent ? '已彻底删除' : '已移入回收站',
    skipped: '已跳过',
    failed: '失败',
    cancelled: '已取消'
  };

  els.reportListWrap.innerHTML = list
    .slice(0, 300)
    .map(
      (r) => `
      <div class="report-row">
        <span class="status-tag ${escapeHtml(r.status)}">${labelMap[r.status] || r.status}</span>
        <div class="compact-item-main" title="${escapeHtml(r.fullPath)}">
          <div class="compact-item-name">${escapeHtml(r.name)}</div>
          <div class="compact-item-path">${escapeHtml(r.fullPath)}</div>
        </div>
        <div class="compact-item-size">${formatBytes(r.size)}</div>
        <div style="font-size:12px; color:var(--text-secondary);">${escapeHtml(r.reason)}</div>
      </div>
    `
    )
    .join('');
}

// ---------- 核心流程：扫描 & 清理 ----------
async function runScan() {
  if (state.phase === 'scanning' || state.phase === 'cleaning') return;
  state.phase = 'scanning';
  state.scanItems = [];
  state.expandedGroups.clear();
  state.groupVisibleLimits.clear();
  state.searchQuery = '';
  els.searchInput.value = '';

  els.scanCheckedCount.textContent = '0';
  els.scanMatchedCount.textContent = '0';
  els.scanMatchedBytes.textContent = '0 B';
  els.scanProgressCategory.textContent = state.customSandboxDir
    ? `正在只读检查测试目录：${state.customSandboxDir}`
    : '正在按白名单规则逐项只读检查…';

  switchView('viewScanning');
  mascot.setState('scanning');
  updatePrimaryActionButton();

  try {
    const res = await api.startScan({ customSandboxDir: state.customSandboxDir });

    if (res.status === 'cancelled') {
      state.phase = 'idle';
      switchView('viewHome');
      mascot.setState(
        'cancelled',
        `扫描已取消，刚刚已只读检查 ${res.scannedCount} 项，所有文件均保持原样。`
      );
      sound.play('cancel');
      updatePrimaryActionButton();
      return;
    }

    state.scanItems = res.items || [];
    if (!state.scanItems.length) {
      state.phase = 'report';
      renderReport({
        status: 'empty',
        requestedCount: 0,
        trashedCount: 0,
        trashedBytes: 0,
        skippedCount: 0,
        failedCount: 0,
        cancelledCount: 0,
        results: []
      });
      switchView('viewReport');
      mascot.setState('empty');
      sound.play('scanDone');
      updatePrimaryActionButton();
      return;
    }

    // 若只有 1 个类别（比如测试目录演练），自动展开该类别让用户直接看到明细
    const uniqueCats = new Set(state.scanItems.map((i) => i.category));
    if (uniqueCats.size === 1) {
      state.expandedGroups.add(state.scanItems[0].category);
    }

    state.phase = 'confirm';
    renderCategoryGroups();
    switchView('viewPreview');
    mascot.setState(
      'confirm',
      `扫描完成！共找到 ${state.scanItems.length.toLocaleString('zh-CN')} 项（${formatBytes(res.matchedBytes)}），已按类别汇总，核对后点「移入回收站」即可～`
    );
    sound.play('scanDone');
    updatePrimaryActionButton();
  } catch (err) {
    state.phase = 'idle';
    switchView('viewHome');
    mascot.setState('partial_fail', `扫描过程遇到问题：${err?.message || '未知错误'}`);
    updatePrimaryActionButton();
  }
}

function syncConfirmDeleteModeUI() {
  const mode = state.deleteMode === 'permanent' ? 'permanent' : 'trash';
  if (els.cleanModeGroup) {
    for (const card of els.cleanModeGroup.querySelectorAll('[data-delete-mode]')) {
      card.classList.toggle('active', card.dataset.deleteMode === mode);
    }
  }
  if (els.confirmModeSafetyBanner) {
    els.confirmModeSafetyBanner.classList.toggle('danger', mode === 'permanent');
  }
  if (els.confirmModeSafetyText) {
    els.confirmModeSafetyText.innerHTML =
      mode === 'permanent'
        ? '<strong>⚠️ 不可恢复风险提示：</strong>勾选的文件将 <strong>直接永久删除（不经过回收站）</strong>，无法还原！软件仍会先执行 4 重红线与身份复核，确保只删除白名单内的临时缓存并立刻释放磁盘空间。'
        : '<strong>可恢复保障：</strong>这些文件将通过高速微批引擎移入 <strong>Windows 回收站</strong> 而非永久删除，随时可还原。';
  }
  if (els.btnConfirmCleanExecute) {
    els.btnConfirmCleanExecute.classList.toggle('btn-danger', mode === 'permanent');
    els.btnConfirmCleanExecute.classList.toggle('btn-primary', mode !== 'permanent');
    els.btnConfirmCleanExecute.textContent =
      mode === 'permanent' ? '确认彻底永久删除（极速）' : '确认移入回收站';
  }
}

function openConfirmModal() {
  const selected = state.scanItems.filter((i) => i.checked);
  if (!selected.length) return;

  // 每次打开默认回到最安全的“移入回收站”，彻底删除需用户主动点选，防误操作
  state.deleteMode = 'trash';
  syncConfirmDeleteModeUI();

  const totalBytes = selected.reduce((s, i) => s + i.size, 0);
  els.confirmModalSummary.textContent = `已勾选 ${selected.length.toLocaleString('zh-CN')} 项缓存文件（共 ${formatBytes(totalBytes)}），请选择清理方式：`;

  const byCat = new Map();
  for (const item of selected) {
    const entry = byCat.get(item.category) || { count: 0, bytes: 0 };
    entry.count += 1;
    entry.bytes += item.size;
    byCat.set(item.category, entry);
  }

  els.confirmCategoryBreakdown.innerHTML = Array.from(byCat.entries())
    .map(
      ([cat, info]) => `
      <div style="display:flex; justify-content:space-between; padding:8px 12px; border-radius:10px; background:var(--bg-surface-soft); font-size:13px;">
        <span>${escapeHtml(cat)}</span>
        <strong>${info.count.toLocaleString('zh-CN')} 项 · ${formatBytes(info.bytes)}</strong>
      </div>
    `
    )
    .join('');

  els.confirmModal.classList.add('open');
}

async function executeClean() {
  closeModal('confirmModal');
  const selected = state.scanItems.filter((i) => i.checked);
  if (!selected.length) return;

  const mode = state.deleteMode === 'permanent' ? 'permanent' : 'trash';
  const isPermanent = mode === 'permanent';

  state.phase = 'cleaning';
  state.isDancePreviewOnly = false;
  els.cleanProgressDock.classList.remove('hidden');
  els.btnCloseDancePreview.classList.add('hidden');
  els.cleanProgressFill.style.width = '0%';
  els.cleanProgressText.textContent = `0 / ${selected.length} 项`;
  if (els.cleanProgressTitle) {
    els.cleanProgressTitle.textContent = isPermanent
      ? '正在 24 路并发安全复核并彻底永久删除'
      : '正在 120 项微批复核并高速移入 Windows 回收站';
  }
  if (els.cleanProgressPctBig) els.cleanProgressPctBig.textContent = '0%';
  if (els.cleanSpeedMetric) els.cleanSpeedMetric.textContent = isPermanent ? '极速直删启动…' : '高速微批启动…';
  if (els.cleanEtaMetric) els.cleanEtaMetric.textContent = '预计计算中';
  if (els.cleanBytesMetric) els.cleanBytesMetric.textContent = '0 B';
  if (els.cleanFeedOverlay) els.cleanFeedOverlay.innerHTML = '';
  els.cleanLiveTrashed.textContent = '0';
  els.cleanLiveSkipped.textContent = '0';
  els.cleanLiveFailed.textContent = '0';
  els.cleanProgressCurrent.textContent = '正在执行清理前身份校验与批量云属性核查…';

  switchView('viewCleaning');
  mascot.setState(
    'cleaning',
    isPermanent
      ? '极速直删通道全开！3D 舞团正在台上串烧热舞，后台正秒清缓存释放空间～'
      : '高速批量回收站引擎全开！3D 舞团正在台上串烧热舞，点「换动作」还能随时切舞步哦～'
  );
  updatePrimaryActionButton();

  try {
    // 纵深安全边界：只向主进程发送勾选的 ID 与用户确认的 deleteMode
    const report = await api.startClean({ itemIds: selected.map((i) => i.id), deleteMode: mode });
    state.phase = 'report';
    renderReport(report);
    switchView('viewReport');

    const verb = report.deleteMode === 'permanent' ? '彻底删除并释放' : '移入回收站';
    if (report.status === 'cancelled') {
      mascot.setState(
        'cancelled',
        `已停止清理。取消前共${verb} ${report.trashedCount} 项（${formatBytes(report.trashedBytes)}），其余 ${report.cancelledCount} 项未改动。`
      );
      sound.play('cancel');
    } else if (report.status === 'partial_fail') {
      mascot.setState(
        'partial_fail',
        `已${verb} ${report.trashedCount} 项（${formatBytes(report.trashedBytes)}），另有 ${report.skippedCount} 项跳过、${report.failedCount} 项失败，原因都写在明细里啦。`
      );
      sound.play('warn');
    } else if (report.status === 'empty') {
      mascot.setState('empty');
    } else {
      mascot.setState(
        'success',
        report.deleteMode === 'permanent'
          ? `极速清空完毕！已彻底释放 ${formatBytes(report.trashedBytes)}（共 ${report.trashedCount} 项），磁盘立刻宽敞啦 ✨`
          : `全部搞定！已把 ${report.trashedCount} 项（${formatBytes(report.trashedBytes)}）安全送进回收站，随时可还原 ✨`
      );
      sound.play('success');
    }

    updatePrimaryActionButton();
    await Promise.all([refreshDrives(), refreshHistory()]);
  } catch (err) {
    state.phase = 'idle';
    switchView('viewHome');
    mascot.setState('partial_fail', `执行清理时发生异常：${err?.message || '未知错误'}`);
    updatePrimaryActionButton();
  }
}

// ---------- 设置与主题同步 ----------
function applySettingsToUI() {
  document.documentElement.setAttribute('data-palette', state.settings.palette);
  if (els.themeToggleIcon) {
    const isDark = state.settings.palette === 'night';
    els.themeToggleIcon.innerHTML = isDark
      ? '<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>'
      : '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>';
  }
  mascot.setCharacter(state.settings.characterId);
  mascot.setMotionLevel(state.settings.motionLevel);
  sound.setEnabled(state.settings.soundEnabled);

  for (const btn of els.quickCharGroup.querySelectorAll('[data-quick-char]')) {
    btn.classList.toggle('active', btn.dataset.quickChar === state.settings.characterId);
  }
  for (const btn of els.quickMotionGroup.querySelectorAll('[data-quick-motion]')) {
    btn.classList.toggle('active', btn.dataset.quickMotion === state.settings.motionLevel);
  }
  for (const card of els.characterChoices.querySelectorAll('[data-char-opt]')) {
    card.classList.toggle('selected', card.dataset.charOpt === state.settings.characterId);
  }
  for (const card of els.paletteChoices.querySelectorAll('[data-palette-opt]')) {
    card.classList.toggle('selected', card.dataset.paletteOpt === state.settings.palette);
  }
  for (const btn of els.motionChoices.querySelectorAll('[data-motion-opt]')) {
    btn.classList.toggle('active', btn.dataset.motionOpt === state.settings.motionLevel);
  }
  for (const btn of els.dancerSwitchGroup.querySelectorAll('[data-dancer]')) {
    btn.classList.toggle('active', btn.dataset.dancer === (state.settings.dancerModel || 'michelle'));
  }
  const stageTheme = state.settings.danceStageTheme === 'midnight' ? 'midnight' : 'studio';
  if (els.danceStageCard) {
    els.danceStageCard.setAttribute('data-stage-theme', stageTheme);
  }
  if (els.btnDanceStageTheme) {
    els.btnDanceStageTheme.textContent = stageTheme === 'midnight' ? '午夜剧场' : '柔光棚拍';
  }
  if (danceStage) {
    danceStage.setStageTheme(stageTheme);
    danceStage.setStaticMode(mascot.getEffectiveMotionLevel() === 'static');
  }

  els.soundToggle.checked = Boolean(state.settings.soundEnabled);
  if (els.explorerOverlayToggle) {
    els.explorerOverlayToggle.checked = state.settings.explorerOverlayEnabled !== false;
  }

  els.systemMotionHint.textContent = mascot.systemReducedMotion
    ? '已检测到 Windows 关闭动画效果，自动切换静态姿势'
    : '可随时切换标准动效、轻动效或纯静态姿势';
}

async function updateSettings(partial) {
  state.settings = await api.saveSettings(partial);
  applySettingsToUI();
}

function renderSettingsChoices() {
  els.characterChoices.innerHTML = state.themes
    .map(
      (t) => `
        <button class="choice-card" data-char-opt="${escapeHtml(t.id)}" type="button">
          <div class="choice-thumb-rig" data-thumb-char="${escapeHtml(t.id)}"></div>
          <div>
            <div style="font-weight:700;">${escapeHtml(t.name)}</div>
            <div style="font-size:12px; color:var(--text-secondary); margin-top:2px;">${escapeHtml(t.tagline || '')}</div>
          </div>
        </button>
      `
    )
    .join('');

  for (const mount of els.characterChoices.querySelectorAll('[data-thumb-char]')) {
    new ChibiSpriteRig(mount, {
      characterId: mount.dataset.thumbChar,
      motion: 'static'
    });
  }

  els.statePreviewBtns.innerHTML = Object.entries(STATE_META)
    .map(
      ([key, meta]) =>
        `<button class="btn btn-xs btn-soft" data-preview-state="${key}" type="button">${meta.label}</button>`
    )
    .join('');
}

// ---------- 本地历史记录 ----------
async function refreshHistory() {
  try {
    state.history = await api.listHistory();
  } catch {
    state.history = [];
  }
  els.historyBadge.textContent = String(state.history.length);
  renderHistoryModal();
}

function renderHistoryModal() {
  if (!state.history.length) {
    els.historyList.innerHTML =
      '<div class="empty-placeholder">还没有清理记录。完成一次真实清理后，记录会自动保存在本地，重启后也可随时回看。</div>';
    return;
  }

  const statusText = {
    success: '全部移入回收站',
    partial_fail: '部分跳过/失败',
    cancelled: '中途取消',
    empty: '无处理项'
  };

  els.historyList.innerHTML = state.history
    .map((rec) => {
      const issues = (rec.results || []).filter((r) => r.status !== 'trashed');
      const issueHtml = issues.length
        ? `<div style="font-size:12px; color:var(--text-secondary); border-top:1px dashed var(--border-subtle); padding-top:6px;">
            <strong>异常/跳过项（${issues.length} 条）：</strong>
            ${issues
              .slice(0, 5)
              .map((i) => `<div>• ${escapeHtml(i.name)} — ${escapeHtml(i.reason)}</div>`)
              .join('')}
            ${issues.length > 5 ? `<div>… 以及其余 ${issues.length - 5} 条</div>` : ''}
          </div>`
        : '';

      return `
        <div class="history-item">
          <div class="history-head">
            <div>
              <strong>${formatShortDate(rec.finishedAt)}</strong>
              <span class="section-hint" style="margin-left:8px;">已移入回收站 ${formatBytes(rec.trashedBytes)}</span>
            </div>
            <span class="status-tag ${rec.status === 'success' ? 'trashed' : rec.status === 'partial_fail' ? 'skipped' : 'cancelled'}">
              ${statusText[rec.status] || rec.status}
            </span>
          </div>
          <div style="font-size:12px; color:var(--text-secondary); display:flex; gap:14px; flex-wrap:wrap;">
            <span>已移入：<strong>${rec.trashedCount}</strong></span>
            <span>已跳过：<strong>${rec.skippedCount}</strong></span>
            <span>失败：<strong>${rec.failedCount}</strong></span>
            <span>取消未处理：<strong>${rec.cancelledCount}</strong></span>
          </div>
          ${issueHtml}
        </div>
      `;
    })
    .join('');
}

function openModal(id) {
  document.getElementById(id)?.classList.add('open');
}

function closeModal(id) {
  document.getElementById(id)?.classList.remove('open');
}

let extraTools = null;

// ---------- 事件绑定 ----------
function bindEvents() {
  els.btnPrimaryAction.addEventListener('click', () => {
    if (extraTools && extraTools.handlePrimaryAction()) return;
    if (state.phase === 'scanning') api.cancelScan();
    else if (state.phase === 'cleaning') api.cancelClean();
    else runScan();
  });

  els.btnCancelScanInline.addEventListener('click', () => api.cancelScan());
  els.btnCancelCleanInline.addEventListener('click', () => api.cancelClean());
  els.btnRescan.addEventListener('click', () => runScan());
  els.btnReportRescan.addEventListener('click', () => {
    state.phase = 'idle';
    switchView('viewHome');
    mascot.setState('idle');
    updatePrimaryActionButton();
  });

  els.btnRefreshDrives.addEventListener('click', () => refreshDrives());
  if (els.btnHeroRefreshDrives) {
    els.btnHeroRefreshDrives.addEventListener('click', () => refreshDrives());
  }
  if (els.heroDrivePills) {
    els.heroDrivePills.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-hero-drive-idx]');
      if (btn) renderHeroStorageRing(Number(btn.dataset.heroDriveIdx));
    });
  }
  if (els.btnQuickDarkToggle) {
    els.btnQuickDarkToggle.addEventListener('click', () => {
      const next = state.settings.palette === 'night' ? 'cream' : 'night';
      updateSettings({ palette: next });
    });
  }
  els.btnStorageSettings.addEventListener('click', () => api.openStorageSettings());
  els.btnReportStorage.addEventListener('click', () => api.openStorageSettings());
  els.btnOpenRecycleBinSide.addEventListener('click', () => api.openRecycleBin());
  els.btnReportRecycleBin.addEventListener('click', () => api.openRecycleBin());

  // 首页双页签切换
  els.homeTabGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-home-tab]');
    if (!btn) return;
    state.homeTab = btn.dataset.homeTab;
    const whitelistTabBtn = els.homeTabGroup.querySelector('[data-home-tab="whitelist"]');
  if (whitelistTabBtn) {
    whitelistTabBtn.textContent = `可安全清理白名单（${state.rules.length} 类）`;
  }
  const protectedTabBtn = els.homeTabGroup.querySelector('[data-home-tab="protected"]');
  if (protectedTabBtn) {
    protectedTabBtn.textContent = `全盘绝对保护禁区（${(state.protectedZones || []).length} 类）`;
  }

  applyHomeTab();
  });

  els.btnPickSandbox.addEventListener('click', async () => {
    const res = await api.pickSandboxDir();
    if (!res.canceled && res.path) {
      state.customSandboxDir = res.path;
      updateSandboxBanner();
      state.phase = 'idle';
      switchView('viewHome');
      mascot.setState('idle', '已选定测试演练目录，点「扫描测试目录」就可以安全演练完整流程啦～');
    }
  });

  els.btnClearSandbox.addEventListener('click', () => {
    state.customSandboxDir = null;
    updateSandboxBanner();
    mascot.setState('idle');
  });

  // 预览页搜索、排序与快捷勾选
  els.searchInput.addEventListener('input', (e) => {
    state.searchQuery = e.target.value || '';
    renderCategoryGroups();
  });

  els.sortSelect.addEventListener('change', (e) => {
    state.sortBy = e.target.value;
    renderCategoryGroups();
  });

  els.btnSelectSafeOnly.addEventListener('click', () => {
    for (const item of state.scanItems) {
      item.checked = item.safetyLevel !== 'cautious';
    }
    renderCategoryGroups();
  });

  els.btnSelectAllItems.addEventListener('click', () => {
    for (const item of state.scanItems) item.checked = true;
    renderCategoryGroups();
  });

  els.btnClearAllItems.addEventListener('click', () => {
    for (const item of state.scanItems) item.checked = false;
    renderCategoryGroups();
  });

  // 类别卡片事件委托（整类勾选、展开/收起明细、单文件勾选、定位、加载更多）
  els.categoryGroupsList.addEventListener('change', (e) => {
    const groupCb = e.target.closest('input[data-group-check]');
    if (groupCb) {
      const key = groupCb.dataset.groupCheck;
      const checked = groupCb.checked;
      for (const item of state.scanItems) {
        if (item.category === key) item.checked = checked;
      }
      renderCategoryGroups();
      return;
    }

    const itemCb = e.target.closest('input[data-item-id]');
    if (itemCb) {
      const item = state.scanItems.find((i) => i.id === itemCb.dataset.itemId);
      if (item) {
        item.checked = itemCb.checked;
        renderCategoryGroups();
      }
    }
  });

  els.categoryGroupsList.addEventListener('click', (e) => {
    if (e.target.closest('input[type="checkbox"]')) return;

    const revealBtn = e.target.closest('[data-reveal-path]');
    if (revealBtn) {
      api.revealInFolder(revealBtn.dataset.revealPath);
      return;
    }

    const loadMoreBtn = e.target.closest('[data-load-more-group]');
    if (loadMoreBtn) {
      const key = loadMoreBtn.dataset.loadMoreGroup;
      const cur = state.groupVisibleLimits.get(key) || 80;
      state.groupVisibleLimits.set(key, cur + 120);
      renderCategoryGroups();
      return;
    }

    const toggleTarget = e.target.closest('[data-toggle-group]');
    if (toggleTarget) {
      const key = toggleTarget.dataset.toggleGroup;
      if (state.expandedGroups.has(key)) {
        state.expandedGroups.delete(key);
      } else {
        state.expandedGroups.add(key);
      }
      renderCategoryGroups();
    }
  });

  // 确认清理弹窗与双删除模式选择
  els.btnOpenConfirmModal.addEventListener('click', () => openConfirmModal());
  els.btnConfirmCleanExecute.addEventListener('click', () => executeClean());
  if (els.cleanModeGroup) {
    els.cleanModeGroup.addEventListener('click', (e) => {
      const card = e.target.closest('[data-delete-mode]');
      if (!card) return;
      state.deleteMode = card.dataset.deleteMode === 'permanent' ? 'permanent' : 'trash';
      syncConfirmDeleteModeUI();
    });
  }

  // 报告筛选
  els.reportFilterGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-rep-filter]');
    if (!btn) return;
    state.reportFilter = btn.dataset.repFilter;
    for (const b of els.reportFilterGroup.querySelectorAll('[data-rep-filter]')) {
      b.classList.toggle('active', b === btn);
    }
    renderReportRows();
  });

  // 左侧快捷切换
  els.quickCharGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-quick-char]');
    if (btn) updateSettings({ characterId: btn.dataset.quickChar });
  });

  els.quickMotionGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-quick-motion]');
    if (btn) updateSettings({ motionLevel: btn.dataset.quickMotion });
  });

  // 弹窗开关
  els.btnThemeSettings.addEventListener('click', () => openModal('settingsModal'));
  els.btnHistory.addEventListener('click', async () => {
    await refreshHistory();
    openModal('historyModal');
  });

  els.btnClearHistory.addEventListener('click', async () => {
    await api.clearHistory();
    await refreshHistory();
  });

  document.addEventListener('click', (e) => {
    const closeBtn = e.target.closest('[data-close-modal]');
    if (closeBtn) {
      closeModal(closeBtn.dataset.closeModal);
      return;
    }
    if (e.target.classList.contains('modal-backdrop')) {
      e.target.classList.remove('open');
    }
  });

  // 设置弹窗内部交互
  els.characterChoices.addEventListener('click', (e) => {
    const card = e.target.closest('[data-char-opt]');
    if (card) updateSettings({ characterId: card.dataset.charOpt });
  });

  els.paletteChoices.addEventListener('click', (e) => {
    const card = e.target.closest('[data-palette-opt]');
    if (card) updateSettings({ palette: card.dataset.paletteOpt });
  });

  els.motionChoices.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-motion-opt]');
    if (btn) updateSettings({ motionLevel: btn.dataset.motionOpt });
  });

  els.soundToggle.addEventListener('change', (e) => {
    updateSettings({ soundEnabled: e.target.checked });
  });

  if (els.explorerOverlayToggle) {
    els.explorerOverlayToggle.addEventListener('change', (e) => {
      updateSettings({ explorerOverlayEnabled: e.target.checked });
    });
  }

  if (els.btnDemoOverlay) {
    els.btnDemoOverlay.addEventListener('click', () => {
      api.demoOverlay();
    });
  }

  // 3D 开源舞蹈舞台交互：切换舞者、调速、导入本地 .glb 与设置页试看
  els.dancerSwitchGroup.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-dancer]');
    if (!btn) return;
    const dancerId = btn.dataset.dancer;
    await updateSettings({ dancerModel: dancerId });
    const stage = await ensureDanceStage();
    stage.loadBuiltin(dancerId);
  });

  if (els.btnDanceStageTheme) {
    els.btnDanceStageTheme.addEventListener('click', () => {
      const nextTheme = state.settings.danceStageTheme === 'midnight' ? 'studio' : 'midnight';
      updateSettings({ danceStageTheme: nextTheme });
    });
  }

  if (els.btnNextDanceMove) {
    els.btnNextDanceMove.addEventListener('click', async () => {
      const stage = await ensureDanceStage();
      stage.nextMove();
    });
  }

  if (els.btnDanceMedley) {
    els.btnDanceMedley.addEventListener('click', async () => {
      const stage = await ensureDanceStage();
      const on = stage.toggleAutoMedley();
      els.btnDanceMedley.textContent = on ? '串烧 开' : '串烧 关';
    });
  }

  if (els.btnDanceCamera) {
    els.btnDanceCamera.addEventListener('click', async () => {
      const stage = await ensureDanceStage();
      const on = stage.toggleAutoCamera();
      els.btnDanceCamera.textContent = on ? '运镜 开' : '运镜 关';
    });
  }

  els.btnDanceSpeed.addEventListener('click', () => {
    state.danceSpeed = state.danceSpeed === 1.0 ? 1.35 : state.danceSpeed === 1.35 ? 0.75 : 1.0;
    els.btnDanceSpeed.textContent = `${state.danceSpeed}x`;
    if (danceStage) danceStage.setSpeed(state.danceSpeed);
  });

  els.btnImportDancer.addEventListener('click', async () => {
    if (!api.pickDancerGlb) return;
    try {
      const res = await api.pickDancerGlb();
      if (!res || res.canceled || !res.bytes) return;
      for (const b of els.dancerSwitchGroup.querySelectorAll('[data-dancer]')) {
        b.classList.remove('active');
      }
      const stage = await ensureDanceStage();
      await stage.loadCustomGlb(res.bytes, res.name || '自定义 3D 舞者');
    } catch (err) {
      els.danceSourceText.textContent = `导入失败：${err?.message || '无效模型文件'}`;
    }
  });

  if (els.btnPreviewDanceStage) {
    els.btnPreviewDanceStage.addEventListener('click', () => {
      closeModal('settingsModal');
      state.isDancePreviewOnly = true;
      els.cleanProgressDock.classList.add('hidden');
      els.btnCloseDancePreview.classList.remove('hidden');
      switchView('viewCleaning');
      mascot.setState('cleaning', '这是清理时专属的 GitHub 开源 3D 热舞舞台！拖动可以 360° 旋转观赏，还能一键换舞者哦～');
    });
  }

  els.btnCloseDancePreview.addEventListener('click', () => {
    state.isDancePreviewOnly = false;
    els.cleanProgressDock.classList.remove('hidden');
    els.btnCloseDancePreview.classList.add('hidden');
    switchView(state.phase === 'confirm' ? 'viewPreview' : 'viewHome');
    mascot.setState(state.phase === 'confirm' ? 'confirm' : 'idle');
  });

  els.btnTestSound.addEventListener('click', () => {
    const prev = sound.enabled;
    sound.setEnabled(true);
    sound.play('success');
    sound.setEnabled(prev);
  });

  els.statePreviewBtns.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-preview-state]');
    if (btn) mascot.setState(btn.dataset.previewState);
  });

  // 主进程进度推送
  api.onScanProgress((prog) => {
    els.scanCheckedCount.textContent = String(prog.scannedCount || 0);
    els.scanMatchedCount.textContent = String(prog.matchedCount || 0);
    els.scanMatchedBytes.textContent = formatBytes(prog.matchedBytes || 0);
    if (prog.currentCategory) {
      els.scanProgressCategory.textContent = `正在检查：${prog.currentCategory}（${prog.currentRuleTitle || ''}）`;
    }
  });

  const pushCleanFeedBubbles = (recentList = []) => {
    if (!els.cleanFeedOverlay || !Array.isArray(recentList) || !recentList.length) return;
    for (const entry of recentList.slice(0, 2)) {
      const pill = document.createElement('div');
      pill.className = 'clean-feed-pill';
      pill.innerHTML = `<span class="feed-check">✓</span><span>${escapeHtml(entry.name)} · ${formatBytes(entry.size)}</span>`;
      els.cleanFeedOverlay.appendChild(pill);
      while (els.cleanFeedOverlay.children.length > 3) {
        els.cleanFeedOverlay.removeChild(els.cleanFeedOverlay.firstChild);
      }
      setTimeout(() => pill.remove(), 2200);
    }
  };

  api.onCleanProgress((prog) => {
    const pct = prog.total > 0 ? Math.round((prog.processed / prog.total) * 100) : 0;
    els.cleanProgressFill.style.width = `${pct}%`;
    els.cleanProgressText.textContent = `${prog.processed} / ${prog.total} 项`;
    if (els.cleanProgressPctBig) {
      els.cleanProgressPctBig.textContent = `${pct}%`;
    }
    els.cleanLiveTrashed.textContent = String(prog.trashedCount || 0);
    els.cleanLiveSkipped.textContent = String(prog.skippedCount || 0);
    els.cleanLiveFailed.textContent = String(prog.failedCount || 0);
    if (els.cleanBytesMetric) {
      els.cleanBytesMetric.textContent = formatBytes(prog.trashedBytes || 0);
    }

    const elapsedSec = Math.max(0.25, (prog.elapsedMs || 250) / 1000);
    const rate = Math.round((prog.processed || 0) / elapsedSec);
    if (els.cleanSpeedMetric) {
      els.cleanSpeedMetric.textContent = rate > 0 ? `${rate} 项/秒` : '高速复核中';
    }
    if (els.cleanEtaMetric) {
      const remain = Math.max(0, (prog.total || 0) - (prog.processed || 0));
      if (remain === 0) {
        els.cleanEtaMetric.textContent = '即将完成';
      } else if (rate > 0) {
        const etaSec = Math.max(1, Math.ceil(remain / rate));
        els.cleanEtaMetric.textContent = etaSec >= 60 ? `约 ${Math.ceil(etaSec / 60)} 分钟` : `约 ${etaSec} 秒`;
      } else {
        els.cleanEtaMetric.textContent = '计算中…';
      }
    }

    if (prog.currentItem?.name) {
      els.cleanProgressCurrent.textContent = `正在批量送入回收站：${prog.currentItem.name}`;
    }
    if (prog.recentTrashed && prog.recentTrashed.length) {
      pushCleanFeedBubbles(prog.recentTrashed);
    }
  });
}

// ---------- 初始化启动 ----------
async function bootstrap() {
  bindEvents();

  const [themes, settings, rules, protectedZones] = await Promise.all([
    api.listThemes(),
    api.getSettings(),
    api.listRules(),
    api.listProtectedZones ? api.listProtectedZones() : Promise.resolve([])
  ]);

  state.themes = themes || [];
  state.settings = { ...state.settings, ...(settings || {}) };
  state.rules = rules || [];
  state.protectedZones = protectedZones || [];

  mascot.setThemes(state.themes);
  renderSettingsChoices();
  applySettingsToUI();
  renderRules();
  updateSandboxBanner();
  mascot.setState('idle');

  await Promise.all([refreshDrives(), refreshHistory()]);

  extraTools = initExtraTools({
    api,
    mascot,
    state,
    els,
    formatBytes,
    formatShortDate,
    escapeHtml,
    refreshDrives,
    switchView,
    updatePrimaryActionButton
  });
  extraTools.refreshDriveHint();
  window.__tuanziExtra = extraTools;
}

bootstrap();
