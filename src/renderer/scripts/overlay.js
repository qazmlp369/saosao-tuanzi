/**
 * 透明悬浮盲盒萌宠 4 大组丝滑连贯演出剧场：
 * 1. 跃入立体文件夹探险（助跑跃入 → 文件夹晃动冒灰尘 → 探出毛茸茸小脑袋眨眼张望 → 抱文件跳出落地）
 * 2. 放大镜寻宝 + 拔萝卜式用力拽出
 * 3. 三种可爱扔桶花样自动轮换（抛物线空心投篮 / 抱运哒哒倒进桶 / 迷你扫帚旋风挥进桶）
 * 4. 遇到重要受保护目录（Program Files / DockerData / 文档等）摆手贴上绿色保护盾跳过
 */

import { ChibiSpriteRig } from './chibiSpriteRig.js';

const api = window.overlayApi;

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

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function shortLabel(str, max = 16) {
  const s = String(str || '');
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

const stageEl = document.getElementById('overlayStage');
const portalFolderBackEl = document.getElementById('portalFolderBack');
const portalFolderEl = document.getElementById('portalFolder');
const portalFolderLabelEl = document.getElementById('portalFolderLabel');
const folderCardEl = document.getElementById('folderCard');
const folderNameEl = document.getElementById('folderName');
const folderSizeEl = document.getElementById('folderSize');
const shieldCardEl = document.getElementById('shieldCard');
const shieldNameEl = document.getElementById('shieldName');
const windFxEl = document.getElementById('windFx');
const petRigEl = document.getElementById('petRig');
const petMountEl = document.getElementById('petMount');
const petBubbleEl = document.getElementById('petBubble');
const trashBinEl = document.getElementById('trashBin');
const binCounterEl = document.getElementById('binCounter');
const hudTextEl = document.getElementById('hudText');
const hudDockEl = document.getElementById('hudDock');
const btnHudOpenMain = document.getElementById('btnHudOpenMain');
const btnHudStop = document.getElementById('btnHudStop');

const rig = new ChibiSpriteRig(petMountEl, { characterId: 'mochi', motion: 'standard' });

const PROTECTED_SAMPLES = [
  'Program Files',
  'DockerData',
  '.pnpm-store',
  'JianyingPro Drafts',
  '文档 / 下载'
];

const runtime = {
  appState: 'idle',
  motionLevel: 'standard',
  systemReduced: false,
  queue: [],
  tossedCount: 0,
  totalFoundCount: 0,
  totalFoundBytes: 0,
  loopActive: false,
  loopToken: 0,
  roundIndex: 0
};

function getEffectiveMotion() {
  return runtime.systemReduced ? 'static' : runtime.motionLevel;
}

function applyMotionAttr() {
  const eff = getEffectiveMotion();
  document.documentElement.setAttribute('data-motion', eff);
  rig.setMotion(eff);
}

let lastPetLeftNum = 56;

function placePet({ left = '56%', bottom = 48, scale = 1, opacity = 1, insideFolder = false } = {}) {
  const nextNum = Number.parseFloat(String(left));
  if (!Number.isNaN(nextNum) && Math.abs(nextNum - lastPetLeftNum) >= 2 && !insideFolder) {
    rig.triggerWalkBurst(640, nextNum > lastPetLeftNum ? 1 : -1);
  }
  if (!Number.isNaN(nextNum)) {
    lastPetLeftNum = nextNum;
  }
  petRigEl.style.left = left;
  petRigEl.style.bottom = `${bottom}px`;
  petRigEl.style.transform = `translateX(-50%) scale(${scale})`;
  petRigEl.style.opacity = String(opacity);
  petRigEl.classList.toggle('inside-folder', insideFolder);
}

function setBubble(text) {
  if (text) {
    petBubbleEl.textContent = text;
    petBubbleEl.style.opacity = '1';
  } else {
    petBubbleEl.style.opacity = '0';
  }
}

function setPortalClasses({ show = false, open = false, rummage = false } = {}) {
  for (const el of [portalFolderBackEl, portalFolderEl]) {
    el.classList.toggle('show', show);
    el.classList.toggle('open', open);
    el.classList.toggle('rummage', rummage);
  }
}

function clearProps() {
  setPortalClasses({ show: false, open: false, rummage: false });
  folderCardEl.className = 'folder-card';
  folderCardEl.style.transform = '';
  shieldCardEl.classList.remove('show');
  windFxEl.classList.remove('play');
  trashBinEl.classList.remove('lid-open');
}

function syncThrowTrajectory(startX = 116, startY = -10) {
  const stageRect = stageEl.getBoundingClientRect();
  const binRect = trashBinEl.getBoundingClientRect();
  const cardOriginX = 26 + 80;
  const cardOriginY = 122 + 24;
  const targetX = binRect.left - stageRect.left + binRect.width / 2;
  const targetY = binRect.top - stageRect.top + 16;
  const dx = Math.round(targetX - cardOriginX);
  const dy = Math.round(targetY - cardOriginY);
  const midX = Math.round(startX + (dx - startX) * 0.5);
  const midY = Math.round(Math.min(-86, dy - 116));

  folderCardEl.style.setProperty('--throw-start-x', `${startX}px`);
  folderCardEl.style.setProperty('--throw-start-y', `${startY}px`);
  folderCardEl.style.setProperty('--throw-dx', `${dx}px`);
  folderCardEl.style.setProperty('--throw-dy', `${dy}px`);
  folderCardEl.style.setProperty('--throw-mid-x', `${midX}px`);
  folderCardEl.style.setProperty('--throw-mid-y', `${midY}px`);
  return { dx, dy, targetX, stageW: stageRect.width };
}

function triggerBinCatch() {
  trashBinEl.classList.remove('catch-bounce');
  void trashBinEl.offsetWidth;
  trashBinEl.classList.add('catch-bounce');
  setTimeout(() => {
    trashBinEl.classList.remove('lid-open');
  }, 260);
}

function updateCounters() {
  const shown = Math.max(runtime.tossedCount, runtime.totalFoundCount);
  binCounterEl.textContent = `${shown} 项`;
  if (runtime.appState === 'scanning') {
    hudTextEl.textContent =
      runtime.totalFoundCount > 0
        ? `翻找中 · 已发现 ${runtime.totalFoundCount} 项（${formatBytes(runtime.totalFoundBytes)}）`
        : '正在翻找可清理的临时文件夹…';
  } else if (runtime.appState === 'confirm') {
    hudTextEl.textContent = `挑出 ${runtime.totalFoundCount} 项（${formatBytes(runtime.totalFoundBytes)}）待您确认`;
  } else if (runtime.appState === 'cleaning') {
    hudTextEl.textContent = '正在移入 Windows 回收站…';
  } else if (runtime.appState === 'success') {
    hudTextEl.textContent = '已安全移入 Windows 回收站';
  } else if (runtime.appState === 'empty') {
    hudTextEl.textContent = '干干净净，暂无待清理项';
  } else if (runtime.appState === 'partial_fail') {
    hudTextEl.textContent = '有部分项跳过，点查看清单看原因';
  } else if (runtime.appState === 'cancelled') {
    hudTextEl.textContent = '已停手，剩余文件保持原样';
  } else {
    hudTextEl.textContent = '萌宠清洁员已就位';
  }
}

// ---------- 动作组 1：跃入立体大文件夹内部探险 + 探头眨眼 + 抱文件跳出 ----------
async function playDiveIntoFolder(item, token) {
  const folderLabel = item.folderName || 'Temp';
  portalFolderLabelEl.textContent = shortLabel(folderLabel, 14);
  setPortalClasses({ show: true, open: true, rummage: false });

  // 1. 看到子文件夹，助跑蓄力准备跃入
  rig.setPose('spotted');
  placePet({ left: '44%', bottom: 50, scale: 1 });
  setBubble(`发现「${shortLabel(folderLabel, 12)}」文件夹，我跳进去翻翻看！`);
  await sleep(460);
  if (token !== runtime.loopToken) return false;

  // 2. 纵身跃起，划弧跳进文件夹夹层里！
  rig.setPose('dive');
  placePet({ left: '26%', bottom: 138, scale: 0.94 });
  setBubble('咻——跳进去啦！');
  await sleep(340);
  if (token !== runtime.loopToken) return false;

  // 真正落进文件夹背板(z=4)与前盖(z=9)之间，立体文件夹鼓包晃动冒灰尘！
  placePet({ left: '18%', bottom: 48, scale: 0.64, opacity: 0.95, insideFolder: true });
  setBubble('');
  await sleep(200);
  if (token !== runtime.loopToken) return false;

  setPortalClasses({ show: true, open: true, rummage: true });
  rig.setPose('digging');
  placePet({ left: '18%', bottom: 26, scale: 0.56, opacity: 0.08, insideFolder: true });
  await sleep(660);
  if (token !== runtime.loopToken) return false;

  // 3. 悄悄从文件夹口探出半个毛茸茸小脑袋和耳朵（下半身藏在文件夹前盖后），眨眼张望！
  setPortalClasses({ show: true, open: true, rummage: false });
  rig.setPose('peek');
  placePet({ left: '18%', bottom: 64, scale: 0.78, opacity: 1, insideFolder: true });
  setBubble('探头看看…哇，里面藏着旧缓存！');
  await sleep(680);
  if (token !== runtime.loopToken) return false;

  // 4. 抱着翻出来的文件“噗”地跳出文件夹稳稳落地！
  rig.setPose('resume');
  placePet({ left: '42%', bottom: 120, scale: 1, opacity: 1, insideFolder: false });
  await sleep(260);
  if (token !== runtime.loopToken) return false;

  placePet({ left: '46%', bottom: 48, scale: 1, opacity: 1, insideFolder: false });
  setPortalClasses({ show: true, open: false, rummage: false });
  await sleep(180);
  setPortalClasses({ show: false, open: false, rummage: false });
  return token === runtime.loopToken;
}

// ---------- 动作组 2：放大镜寻宝 + 拔萝卜式用力拽出 ----------
async function playMagnifierAndTug(item, token) {
  rig.setPose('digging');
  placePet({ left: '34%', bottom: 48, scale: 1 });
  setBubble('拿着放大镜仔细翻翻看…');
  await sleep(760);
  if (token !== runtime.loopToken) return false;

  const displayName = item.displayName || item.name || 'cache.tmp';
  folderNameEl.textContent = displayName;
  folderSizeEl.textContent = `${formatBytes(item.size)} · ${item.safetyLabel || '安全推荐'}`;
  folderCardEl.className = 'folder-card mode-spotted';

  rig.setPose('spotted');
  placePet({ left: '40%', bottom: 52, scale: 1 });
  setBubble(`抓到啦！「${shortLabel(item.name || displayName, 14)}」`);
  await sleep(420);
  if (token !== runtime.loopToken) return false;

  rig.setPose('pulling');
  placePet({ left: '48%', bottom: 48, scale: 1 });
  folderCardEl.className = 'folder-card mode-pulling';
  setBubble('嘿咻嘿咻——用力拔出来！');
  await sleep(780);
  return token === runtime.loopToken;
}

// ---------- 动作组 3：三种花样可爱扔进垃圾桶（轮换演出） ----------
async function playDisposeStyle(item, styleIndex, token) {
  const displayName = item.displayName || item.name || 'cache.tmp';
  folderNameEl.textContent = displayName;
  folderSizeEl.textContent = `${formatBytes(item.size)} · ${item.safetyLabel || '安全推荐'}`;

  if (styleIndex === 0) {
    // 花样 A：优雅高抛空心投篮！
    syncThrowTrajectory(116, -10);
    rig.setPose('throwing');
    placePet({ left: '54%', bottom: 52, scale: 1 });
    rig.setFacing(1);
    folderCardEl.className = 'folder-card mode-throw-arc';
    setBubble('咻——高抛空心进桶！(待确认)');
    setTimeout(() => {
      if (token === runtime.loopToken) trashBinEl.classList.add('lid-open');
    }, 240);
    await sleep(600);
    if (token !== runtime.loopToken) return false;
  } else if (styleIndex === 1) {
    // 花样 B：高高抱起文件摇摇晃晃哒哒跑去桶边倒进去！
    const { dx, dy } = syncThrowTrajectory(96, -12);
    rig.setPose('carry');
    placePet({ left: '46%', bottom: 48, scale: 1 });
    rig.setFacing(1);
    folderCardEl.className = 'folder-card mode-carry';
    folderCardEl.style.transform = 'translate(132px, -36px) scale(0.86) rotate(-4deg)';
    setBubble('抱起来哒哒跑去倒进桶里～');
    await sleep(220);
    if (token !== runtime.loopToken) return false;

    placePet({ left: '72%', bottom: 48, scale: 1 });
    folderCardEl.style.transform = `translate(${dx - 54}px, -42px) scale(0.82) rotate(5deg)`;
    trashBinEl.classList.add('lid-open');
    await sleep(680);
    if (token !== runtime.loopToken) return false;

    rig.setPose('throwing');
    folderCardEl.className = 'folder-card mode-drop-in';
    folderCardEl.style.transform = `translate(${dx}px, ${dy + 22}px) scale(0.18) rotate(35deg)`;
    setBubble('哗啦——稳稳倒进去啦！');
    await sleep(320);
    if (token !== runtime.loopToken) return false;
  } else {
    // 花样 C：掏出迷你扫帚旋风全垒打！
    syncThrowTrajectory(92, 0);
    rig.setPose('broom_sweep');
    placePet({ left: '46%', bottom: 48, scale: 1 });
    rig.setFacing(1);
    folderCardEl.className = 'folder-card mode-spotted';
    setBubble('看我的迷你小扫帚——唰！');
    await sleep(260);
    if (token !== runtime.loopToken) return false;

    windFxEl.classList.remove('play');
    void windFxEl.offsetWidth;
    windFxEl.classList.add('play');
    folderCardEl.className = 'folder-card mode-broom-hit';
    trashBinEl.classList.add('lid-open');
    await sleep(500);
    if (token !== runtime.loopToken) return false;
  }

  runtime.tossedCount += 1;
  triggerBinCatch();
  updateCounters();
  await sleep(260);
  folderCardEl.className = 'folder-card';
  folderCardEl.style.transform = '';
  return token === runtime.loopToken;
}

// ---------- 动作组 4：路过受保护重要目录，摆手贴绿盾跳过！ ----------
async function playProtectedShieldCheck(token) {
  const sample = PROTECTED_SAMPLES[runtime.roundIndex % PROTECTED_SAMPLES.length];
  shieldNameEl.textContent = sample;
  shieldCardEl.classList.add('show');

  rig.setPose('protect');
  placePet({ left: '46%', bottom: 48, scale: 1 });
  setBubble(`「${sample}」是受保护重要目录，绝对不碰哦！`);
  await sleep(1150);
  shieldCardEl.classList.remove('show');
  return token === runtime.loopToken;
}

/**
 * 60fps 流畅多组连贯总剧本循环
 */
async function runTheaterLoop(token) {
  runtime.loopActive = true;

  while (token === runtime.loopToken) {
    if (getEffectiveMotion() === 'static') {
      clearProps();
      rig.setPose(runtime.appState === 'scanning' ? 'scanning' : runtime.appState);
      placePet({ left: '56%', bottom: 48, scale: 1 });
      setBubble(
        runtime.appState === 'scanning'
          ? `静态模式：只读检查中，已发现 ${runtime.totalFoundCount} 项…`
          : petBubbleEl.textContent
      );
      await sleep(360);
      if (runtime.appState !== 'scanning') break;
      continue;
    }

    const nextItem = runtime.queue.shift();
    if (!nextItem) {
      if (runtime.appState === 'scanning') {
        rig.setPose('digging');
        const patrolLeft = lastPetLeftNum < 40 ? '48%' : '32%';
        placePet({ left: patrolLeft, bottom: 48, scale: 1 });
        setBubble('正在迈步巡检各白名单目录…');
        await sleep(620);
        continue;
      }
      break;
    }

    clearProps();
    const round = runtime.roundIndex++;
    // 奇数轮演「跃入立体文件夹内部翻找」，偶数轮演「放大镜寻宝 + 拔萝卜拽出」
    const shouldDive = round % 2 === 0 || Boolean(nextItem.isSubFolder);
    let ok = true;

    if (shouldDive) {
      ok = await playDiveIntoFolder(nextItem, token);
    } else {
      ok = await playMagnifierAndTug(nextItem, token);
    }
    if (!ok || token !== runtime.loopToken) return;

    // 每次轮换 3 种可爱扔桶花样（高抛投篮 / 抱运哒哒倒 / 扫帚全垒打）
    ok = await playDisposeStyle(nextItem, round % 3, token);
    if (!ok || token !== runtime.loopToken) return;

    // 第 2 轮结束穿插展示一次「遇到重要目录贴绿盾安全跳过」
    if (round === 1) {
      ok = await playProtectedShieldCheck(token);
      if (!ok || token !== runtime.loopToken) return;
    }

    // 欢快小蹦一下，准备继续下一轮埋头查找！
    rig.setPose('resume');
    placePet({ left: '50%', bottom: 48, scale: 1 });
    setBubble('继续去翻找下一个文件夹咯～');
    await sleep(380);

    // 若扫描早已结束，流畅演完最多 3 个代表性镜头后进入确认提示态
    if (runtime.appState !== 'scanning' && runtime.tossedCount >= Math.min(3, Math.max(1, runtime.totalFoundCount))) {
      break;
    }
  }

  runtime.loopActive = false;
  if (token === runtime.loopToken && runtime.appState !== 'scanning') {
    applyTerminalState(runtime.appState);
  }
}

function applyTerminalState(appState, customSpeech = null) {
  clearProps();
  placePet({ left: '56%', bottom: 48, scale: 1 });

  if (appState === 'confirm') {
    rig.setPose('confirm');
    setBubble(
      customSpeech ||
        `翻完啦！挑出 ${runtime.totalFoundCount} 项（${formatBytes(runtime.totalFoundBytes)}），点「查看清单」确认后再真送进回收站～`
    );
  } else if (appState === 'cleaning') {
    rig.setPose('cleaning');
    setBubble(customSpeech || '收到确认！正在逐项核对并送进 Windows 回收站…');
  } else if (appState === 'success') {
    rig.setPose('success');
    setBubble(customSpeech || '耶！大扫除圆满完成，选中文件都安全进回收站啦 ✨');
  } else if (appState === 'empty') {
    rig.setPose('empty');
    setBubble(customSpeech || '亮晶晶的！没有找到需要清理的临时文件呢～');
  } else if (appState === 'partial_fail') {
    rig.setPose('partial_fail');
    setBubble(customSpeech || '有几项因占用或已变更安全跳过啦，点「查看清单」看明细！');
  } else if (appState === 'cancelled') {
    rig.setPose('cancelled');
    setBubble(customSpeech || '好的先停手啦，没处理的文件都原封不动留着哦～');
  } else {
    rig.setPose('idle');
    setBubble(customSpeech || '萌宠清洁员已就位，点「开始扫描」一起整理吧～');
  }
  updateCounters();
}

function handlePayload(msg) {
  if (!msg || typeof msg !== 'object') return;

  if (msg.type === 'settings') {
    if (msg.characterId) rig.setCharacter(msg.characterId);
    if (msg.palette) document.documentElement.setAttribute('data-palette', msg.palette);
    if (msg.motionLevel) {
      runtime.motionLevel = msg.motionLevel;
      applyMotionAttr();
    }
    return;
  }

  if (msg.type === 'scan-start') {
    runtime.appState = 'scanning';
    runtime.queue = [];
    runtime.tossedCount = 0;
    runtime.totalFoundCount = 0;
    runtime.totalFoundBytes = 0;
    runtime.roundIndex = 0;
    updateCounters();

    runtime.loopToken += 1;
    runTheaterLoop(runtime.loopToken);
    return;
  }

  if (msg.type === 'item-found' && msg.item) {
    runtime.totalFoundCount = Math.max(runtime.totalFoundCount + 1, msg.totalMatchedCount || 0);
    runtime.totalFoundBytes = Math.max(runtime.totalFoundBytes, msg.totalMatchedBytes || 0);
    if (runtime.queue.length < 18) {
      runtime.queue.push(msg.item);
    }
    updateCounters();
    return;
  }

  if (msg.type === 'scan-progress') {
    runtime.totalFoundCount = msg.matchedCount ?? runtime.totalFoundCount;
    runtime.totalFoundBytes = msg.matchedBytes ?? runtime.totalFoundBytes;
    updateCounters();
    return;
  }

  if (msg.type === 'state') {
    runtime.appState = msg.state || 'idle';
    if (typeof msg.totalFoundCount === 'number') runtime.totalFoundCount = msg.totalFoundCount;
    if (typeof msg.totalFoundBytes === 'number') runtime.totalFoundBytes = msg.totalFoundBytes;

    if (runtime.appState === 'confirm' && runtime.loopActive && runtime.queue.length > 0 && runtime.tossedCount < 2) {
      updateCounters();
      return;
    }

    runtime.loopToken += 1;
    runtime.loopActive = false;
    applyTerminalState(runtime.appState, msg.speech || null);
  }
}

// 监听系统无障碍关闭动画偏好
if (window.matchMedia) {
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  runtime.systemReduced = mq.matches;
  applyMotionAttr();
  const onChange = (e) => {
    runtime.systemReduced = e.matches;
    applyMotionAttr();
  };
  if (mq.addEventListener) mq.addEventListener('change', onChange);
}

hudDockEl.addEventListener('mouseenter', () => api?.setInteractive(true));
hudDockEl.addEventListener('mouseleave', () => api?.setInteractive(false));
btnHudOpenMain.addEventListener('click', () => api?.focusMainWindow());
btnHudStop.addEventListener('click', () => api?.hideOverlay());

if (api?.onOverlayEvent) {
  api.onOverlayEvent((msg) => handlePayload(msg));
}

// 暴露给端到端视觉验收脚本的纯净只读钩子（不影响正常逻辑）
window.__overlayDebug = {
  rig,
  placePet,
  setBubble,
  clearProps,
  setPortalClasses,
  syncThrowTrajectory,
  triggerBinCatch,
  els: { portalFolderBackEl, portalFolderEl, portalFolderLabelEl, folderCardEl, folderNameEl, folderSizeEl, shieldCardEl, shieldNameEl, windFxEl, trashBinEl, binCounterEl, hudTextEl }
};

updateCounters();
