/**
 * GitHub 高星 Dashboard 架构（shadcn/ui + Tremor KPI & BarList + Bento 目录卡片）
 * 负责「C 盘瘦身 & 转存 D 盘」与「空文件夹清理」两大模块，并与左侧搭档舱唯一主按钮智能联动。
 */
export function initExtraTools({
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
}) {
  const navEl = document.getElementById('workspaceModeNav');
  const cDriveWarnBadge = document.getElementById('cDriveWarnBadge');

  // ---------- 大文件 Dashboard DOM ----------
  const kpiCDriveCard = document.getElementById('kpiCDriveCard');
  const kpiCDriveBadge = document.getElementById('kpiCDriveBadge');
  const kpiCDriveMetric = document.getElementById('kpiCDriveMetric');
  const kpiCDriveBar = document.getElementById('kpiCDriveBar');
  const kpiCDriveSub = document.getElementById('kpiCDriveSub');
  const kpiTargetDriveMetric = document.getElementById('kpiTargetDriveMetric');
  const transferTargetPathText = document.getElementById('transferTargetPathText');
  const btnPickTransferTarget = document.getElementById('btnPickTransferTarget');
  const kpiAppsMetric = document.getElementById('kpiAppsMetric');
  const btnOpenWinApps = document.getElementById('btnOpenWinApps');

  const largePreScanGrid = document.getElementById('largePreScanGrid');
  const largeResultsPanel = document.getElementById('largeResultsPanel');
  const largeThresholdSeg = document.getElementById('largeThresholdSeg');
  const largeThresholdSegInline = document.getElementById('largeThresholdSegInline');
  const btnBackLargeSetup = document.getElementById('btnBackLargeSetup');
  const largeSubTabGroup = document.getElementById('largeSubTabGroup');
  const largeFilesCountBadge = document.getElementById('largeFilesCountBadge');
  const largeAppsCountBadge = document.getElementById('largeAppsCountBadge');
  const largeScanStatusText = document.getElementById('largeScanStatusText');
  const largeTransferProgressBox = document.getElementById('largeTransferProgressBox');
  const largeTransferProgressText = document.getElementById('largeTransferProgressText');
  const largeTransferProgressFill = document.getElementById('largeTransferProgressFill');
  const btnCancelTransfer = document.getElementById('btnCancelTransfer');
  const largeFilesPane = document.getElementById('largeFilesPane');
  const largeAppsPane = document.getElementById('largeAppsPane');
  const largeTransferBar = document.getElementById('largeTransferBar');
  const largeSelectedSummary = document.getElementById('largeSelectedSummary');
  const btnSelectAllLarge = document.getElementById('btnSelectAllLarge');
  const btnClearAllLarge = document.getElementById('btnClearAllLarge');
  const btnTrashLarge = document.getElementById('btnTrashLarge');
  const btnExecuteTransfer = document.getElementById('btnExecuteTransfer');

  // ---------- 空文件夹 Dashboard DOM ----------
  const kpiEmptyRootsMetric = document.getElementById('kpiEmptyRootsMetric');
  const kpiEmptyFoundMetric = document.getElementById('kpiEmptyFoundMetric');
  const kpiEmptyFoundBadge = document.getElementById('kpiEmptyFoundBadge');
  const kpiEmptyFoundSub = document.getElementById('kpiEmptyFoundSub');
  const emptyScanStatusText = document.getElementById('emptyScanStatusText');
  const emptySetupStage = document.getElementById('emptySetupStage');
  const emptyResultsStage = document.getElementById('emptyResultsStage');
  const emptyRootsGrid = document.getElementById('emptyRootsGrid');
  const btnShowEmptyResults = document.getElementById('btnShowEmptyResults');
  const btnBackEmptySetup = document.getElementById('btnBackEmptySetup');
  const emptyResultsHeadline = document.getElementById('emptyResultsHeadline');
  const emptyFoldersList = document.getElementById('emptyFoldersList');
  const emptySelectedSummary = document.getElementById('emptySelectedSummary');
  const btnSelectAllEmpty = document.getElementById('btnSelectAllEmpty');
  const btnClearAllEmpty = document.getElementById('btnClearAllEmpty');
  const btnExecuteEmptyClean = document.getElementById('btnExecuteEmptyClean');

  const localState = {
    mode: 'cache', // cache | large | empty
    thresholdMB: 100,
    largeSubTab: 'files', // files | apps
    targetDir: 'D:\\扫扫团子_C盘转存',
    hasLargeScanned: false,
    largeFiles: [],
    largeApps: [],
    largeBusy: false,
    emptyRoots: [],
    hasEmptyScanned: false,
    emptyFolders: [],
    emptyBusy: false
  };

  function getMode() {
    return localState.mode;
  }

  function setStatusBanner(el, text, tone = 'info') {
    if (!el) return;
    if (!text) {
      el.classList.add('hidden');
      return;
    }
    el.textContent = text;
    el.classList.remove('hidden', 'success', 'warn');
    if (tone === 'success' || tone === 'warn') {
      el.classList.add(tone);
    }
  }

  function syncPrimaryButton() {
    const btn = els.btnPrimaryAction;
    if (!btn) return;
    if (localState.mode === 'cache') {
      updatePrimaryActionButton();
      return;
    }
    btn.classList.remove('btn-danger', 'btn-primary');
    if (localState.mode === 'large') {
      if (localState.largeBusy) {
        btn.textContent = '取消操作';
        btn.classList.add('btn-danger');
      } else {
        btn.textContent = localState.hasLargeScanned ? '重新扫描 C 盘' : '扫描 C 盘大文件';
        btn.classList.add('btn-primary');
      }
    } else if (localState.mode === 'empty') {
      if (localState.emptyBusy) {
        btn.textContent = '取消扫描';
        btn.classList.add('btn-danger');
      } else {
        btn.textContent = localState.hasEmptyScanned ? '重新扫描空目录' : '扫描空文件夹';
        btn.classList.add('btn-primary');
      }
    }
  }

  function handlePrimaryAction() {
    if (localState.mode === 'cache') return false;
    if (localState.mode === 'large') {
      if (localState.largeBusy) api.cancelLargeFiles();
      else runLargeScan();
      return true;
    }
    if (localState.mode === 'empty') {
      if (localState.emptyBusy) api.cancelEmptyFolders();
      else runEmptyScan();
      return true;
    }
    return false;
  }

  function refreshDriveHint() {
    const drives = state.drives || [];
    const cDrive = drives.find((d) => String(d.letter || '').toUpperCase().startsWith('C'));
    const dDrive = drives.find((d) => String(d.letter || '').toUpperCase().startsWith('D'));
    const otherDrives = drives
      .filter((d) => !String(d.letter || '').toUpperCase().startsWith('C'))
      .sort((a, b) => (b.freeBytes || 0) - (a.freeBytes || 0));

    const bestTargetDrive = dDrive || otherDrives[0] || null;
    if (bestTargetDrive && bestTargetDrive.letter && localState.targetDir === 'D:\\扫扫团子_C盘转存') {
      localState.targetDir = `${bestTargetDrive.letter}\\扫扫团子_C盘转存`;
    }

    if (transferTargetPathText) {
      transferTargetPathText.textContent = localState.targetDir;
      transferTargetPathText.title = localState.targetDir;
    }

    const targetLetter = localState.targetDir.slice(0, 2).toUpperCase();
    const matchedTargetDrive = drives.find((d) => String(d.letter || '').toUpperCase() === targetLetter) || bestTargetDrive;
    if (kpiTargetDriveMetric) {
      kpiTargetDriveMetric.textContent = matchedTargetDrive
        ? `${matchedTargetDrive.letter} ${formatBytes(matchedTargetDrive.freeBytes)} 可用`
        : '自定义目录';
    }

    if (cDrive) {
      const freeStr = formatBytes(cDrive.freeBytes);
      const totalStr = formatBytes(cDrive.totalBytes);
      const isTight = cDrive.isLowSpace || cDrive.usedPercent >= 78;
      if (cDriveWarnBadge) cDriveWarnBadge.classList.toggle('hidden', !isTight);
      if (kpiCDriveCard) kpiCDriveCard.classList.toggle('is-warn', isTight);
      if (kpiCDriveBadge) {
        kpiCDriveBadge.textContent = isTight ? '空间偏紧' : '状态良好';
        kpiCDriveBadge.className = `kpi-pill ${isTight ? 'warn' : 'safe'}`;
      }
      if (kpiCDriveMetric) kpiCDriveMetric.textContent = `${freeStr} 可用`;
      if (kpiCDriveBar) kpiCDriveBar.style.width = `${Math.min(100, cDrive.usedPercent)}%`;
      if (kpiCDriveSub) kpiCDriveSub.textContent = `已用 ${cDrive.usedPercent}% · 总容量 ${totalStr}`;
    }
  }

  function setMode(nextMode) {
    if (state.phase === 'scanning' || state.phase === 'cleaning') return;
    localState.mode = nextMode;
    for (const btn of navEl.querySelectorAll('[data-mode]')) {
      btn.classList.toggle('active', btn.dataset.mode === nextMode);
    }

    // 仅在临时缓存模式显示顶部磁盘条；C 盘瘦身与空文件夹自带 3 列 KPI Dashboard
    if (els.drivesSection) {
      els.drivesSection.classList.toggle('hidden', nextMode !== 'cache');
    }

    if (nextMode === 'cache') {
      const cacheView =
        state.phase === 'confirm'
          ? 'viewPreview'
          : state.phase === 'report'
            ? 'viewReport'
            : 'viewHome';
      switchView(cacheView);
      mascot.setState(state.phase === 'confirm' ? 'confirm' : 'idle');
    } else if (nextMode === 'large') {
      refreshDriveHint();
      switchView('viewLargeFiles');
      mascot.setState(
        localState.hasLargeScanned && localState.largeFiles.length > 0 ? 'confirm' : 'idle',
        '点左下角「扫描 C 盘大文件」，我帮您把占地方的大文件安全搬到 D 盘，并统计 C 盘大软件排行！'
      );
    } else if (nextMode === 'empty') {
      switchView('viewEmptyFolders');
      mascot.setState(
        localState.hasEmptyScanned && localState.emptyFolders.length > 0 ? 'confirm' : 'idle',
        '勾选下方目录卡片，点左下角「扫描空文件夹」，绝不碰系统目录且全部进回收站可还原。'
      );
    }
    syncPrimaryButton();
  }

  function setThresholdMB(mb, autoRescan = false) {
    localState.thresholdMB = mb;
    for (const grp of [largeThresholdSeg, largeThresholdSegInline]) {
      if (!grp) continue;
      for (const b of grp.querySelectorAll('[data-mb]')) {
        b.classList.toggle('active', Number(b.dataset.mb) === mb);
      }
    }
    if (autoRescan && localState.hasLargeScanned && !localState.largeBusy) {
      runLargeScan();
    }
  }

  function getTypeBadgeGlyph(typeLabel) {
    switch (typeLabel) {
      case '压缩包': return 'ZIP';
      case '视频文件': return 'MP4';
      case '安装包': return 'EXE';
      case '镜像文件': return 'ISO';
      case '设计/工程': return 'PRO';
      case '文档/数据': return 'DOC';
      case '音频文件': return 'AUD';
      default: return 'FILE';
    }
  }

  // ---------- 大文件 & BarList 软件排行渲染 ----------
  function updateLargeSelectionSummary() {
    const selected = localState.largeFiles.filter((it) => it.checked);
    const totalBytes = selected.reduce((s, it) => s + (it.size || 0), 0);
    largeSelectedSummary.textContent = `已勾选 ${selected.length} 个大文件（共 ${formatBytes(totalBytes)}）`;
    const disabled = localState.largeBusy || selected.length === 0;
    btnExecuteTransfer.disabled = disabled;
    if (btnTrashLarge) btnTrashLarge.disabled = disabled;
  }

  function renderLargeFilesList() {
    largeFilesCountBadge.textContent = String(localState.largeFiles.length);
    if (!localState.largeFiles.length) {
      largeFilesPane.innerHTML =
        `<div class="empty-placeholder">C 盘个人目录很清爽，未发现 ≥ ${localState.thresholdMB} MB 的大文件。可切低阈值（如 50M）或查看右侧「C 盘高占用软件」。</div>`;
      updateLargeSelectionSummary();
      return;
    }

    const header = `
      <div class="data-table-head">
        <span>勾选 / 文件名称与所在路径</span>
        <span>体积与操作</span>
      </div>
    `;

    largeFilesPane.innerHTML =
      header +
      localState.largeFiles
        .map(
          (item) => `
      <div class="dt-row ${item.checked ? 'is-checked' : ''}">
        <input type="checkbox" data-large-id="${escapeHtml(item.id)}" ${item.checked ? 'checked' : ''} />
        <div class="dt-icon" aria-hidden="true">${getTypeBadgeGlyph(item.typeLabel)}</div>
        <div class="dt-main">
          <div class="dt-title-row">
            <span class="dt-name" title="${escapeHtml(item.fullPath)}">${escapeHtml(item.name)}</span>
            <span class="type-pill">${escapeHtml(item.rootLabel)} · ${escapeHtml(item.typeLabel)}</span>
          </div>
          <div class="dt-meta">
            <span class="dt-path" title="${escapeHtml(item.fullPath)}">${escapeHtml(item.fullPath)}</span>
            <span style="flex-shrink:0;">· ${formatShortDate(item.mtimeMs)}</span>
          </div>
          ${item.lastNote ? `<div class="dt-note">${escapeHtml(item.lastNote)}</div>` : ''}
        </div>
        <div class="dt-right">
          <strong class="dt-size">${formatBytes(item.size)}</strong>
          <button class="btn btn-xs" data-reveal-any="${escapeHtml(item.fullPath)}" type="button">定位</button>
        </div>
      </div>
    `
        )
        .join('');
    updateLargeSelectionSummary();
  }

  function renderLargeAppsList() {
    largeAppsCountBadge.textContent = String(localState.largeApps.length);
    if (kpiAppsMetric) {
      kpiAppsMetric.textContent = localState.hasLargeScanned ? `${localState.largeApps.length} 款` : 'Top 15';
    }
    if (!localState.largeApps.length) {
      largeAppsPane.innerHTML =
        '<div class="empty-placeholder">未在 C 盘常见安装目录检测到超过 150 MB 的第三方大体积软件。</div>';
      return;
    }

    const maxBytes = Math.max(1, localState.largeApps[0]?.size || 1);
    const intro = `
      <div class="app-tip-strip">
        <strong>安全迁移提示：</strong>已安装软件绑定了系统注册表与服务路径，切勿直接剪切目录。请点右上角「应用管理 ↗」正常卸载，重新安装时改选 <code>D:\\Software\\</code> 即可。
      </div>
    `;

    largeAppsPane.innerHTML =
      intro +
      localState.largeApps
        .map((app, idx) => {
          const pct = Math.max(8, Math.min(100, Math.round((app.size / maxBytes) * 100)));
          const isTop = idx < 3;
          return `
        <div class="barlist-row ${isTop ? 'is-top' : ''}">
          <div class="barlist-fill" style="width:${pct}%"></div>
          <div class="barlist-content">
            <span class="barlist-rank">${idx + 1}</span>
            <div class="dt-main">
              <div class="dt-title-row">
                <span class="dt-name">${escapeHtml(app.name)}</span>
                <span class="type-pill ${isTop ? 'warn' : ''}">${escapeHtml(app.sourceLabel)}</span>
              </div>
              <div class="dt-meta">
                <span class="dt-path" title="${escapeHtml(app.fullPath)}">${escapeHtml(app.fullPath)}</span>
              </div>
            </div>
          </div>
          <div class="barlist-right">
            <strong class="dt-size">${app.isEstimated ? '≥ ' : ''}${formatBytes(app.size)}</strong>
            <button class="btn btn-xs" data-reveal-any="${escapeHtml(app.fullPath)}" type="button">打开目录</button>
          </div>
        </div>
      `;
        })
        .join('');
  }

  function applyLargeSubTab(tab) {
    localState.largeSubTab = tab;
    for (const b of largeSubTabGroup.querySelectorAll('[data-large-tab]')) {
      b.classList.toggle('active', b.dataset.largeTab === tab);
    }
    largeFilesPane.classList.toggle('hidden', tab !== 'files');
    largeAppsPane.classList.toggle('hidden', tab !== 'apps');
    largeTransferBar.classList.toggle('hidden', tab !== 'files');
  }

  async function runLargeScan() {
    if (localState.largeBusy) return;
    localState.largeBusy = true;
    largePreScanGrid.classList.add('hidden');
    largeResultsPanel.classList.remove('hidden');
    btnExecuteTransfer.disabled = true;
    syncPrimaryButton();
    setStatusBanner(largeScanStatusText, `正在只读排查 C 盘 ≥ ${localState.thresholdMB} MB 大文件与高占用软件…`, 'info');
    mascot.setState('scanning', '正在仔细排查 C 盘个人目录里的大文件和占空间的软件，绝不修改任何数据！');

    try {
      const res = await api.scanLargeFiles({ minMB: localState.thresholdMB, includeApps: true });
      if (res.status === 'cancelled') {
        setStatusBanner(largeScanStatusText, '已取消扫描', 'warn');
        mascot.setState('cancelled', '已停止扫描。');
        return;
      }
      localState.hasLargeScanned = true;
      localState.largeFiles = (res.items || []).map((it) => ({ ...it, checked: false, lastNote: '' }));
      localState.largeApps = res.largeApps || [];
      renderLargeFilesList();
      renderLargeAppsList();

      const totalLargeStr = formatBytes(res.totalBytes || 0);
      setStatusBanner(
        largeScanStatusText,
        `扫描完成：发现 ${localState.largeFiles.length} 个个人大文件（共 ${totalLargeStr}），以及 ${localState.largeApps.length} 款 C 盘高占用软件`,
        'success'
      );
      if (localState.largeFiles.length === 0 && localState.largeApps.length > 0) {
        applyLargeSubTab('apps');
      } else {
        applyLargeSubTab('files');
      }
      mascot.setState(
        localState.largeFiles.length > 0 ? 'confirm' : 'empty',
        localState.largeFiles.length > 0
          ? `找到 ${localState.largeFiles.length} 个大文件（共 ${totalLargeStr}）！勾选后即可安全搬家到目标盘。`
          : `个人目录没有 ≥ ${localState.thresholdMB} MB 的大文件，已为您切到 C 盘高占用软件排行。`
      );
    } catch (err) {
      setStatusBanner(largeScanStatusText, `扫描失败：${err?.message || '未知错误'}`, 'warn');
    } finally {
      localState.largeBusy = false;
      syncPrimaryButton();
      updateLargeSelectionSummary();
    }
  }

  async function runLargeTransfer() {
    const selected = localState.largeFiles.filter((it) => it.checked);
    if (!selected.length || localState.largeBusy) return;

    localState.largeBusy = true;
    btnExecuteTransfer.disabled = true;
    syncPrimaryButton();
    largeTransferProgressBox.classList.remove('hidden');
    largeTransferProgressFill.style.width = '0%';
    largeTransferProgressText.textContent = `正在安全转存 ${selected.length} 个文件至 ${localState.targetDir}…`;
    mascot.setState('cleaning', '正在流式复制并逐项校验字节数，确认分毫不差后才会把 C 盘原文件移入回收站！');

    try {
      const report = await api.transferLargeFiles({
        itemIds: selected.map((it) => it.id),
        targetRootDir: localState.targetDir
      });

      const doneIds = new Set(
        (report.results || []).filter((r) => r.status === 'transferred').map((r) => r.id)
      );
      const noteMap = new Map(
        (report.results || [])
          .filter((r) => r.status !== 'transferred' && r.reason)
          .map((r) => [r.id, r.reason])
      );
      localState.largeFiles = localState.largeFiles
        .filter((it) => !doneIds.has(it.id))
        .map((it) => (noteMap.has(it.id) ? { ...it, lastNote: noteMap.get(it.id) } : it));
      renderLargeFilesList();

      const msg =
        `转存完成：成功 ${report.transferredCount} 个（${formatBytes(report.transferredBytes)}）已移至 ${report.targetRootDir}，原文件已安全移入回收站` +
        (report.failedCount > 0 ? `；失败 ${report.failedCount} 个` : '') +
        (report.skippedCount > 0 ? `；跳过 ${report.skippedCount} 个（原因见下方卡片）` : '');
      setStatusBanner(largeScanStatusText, msg, report.failedCount > 0 || report.skippedCount > 0 ? 'warn' : 'success');
      mascot.setState(report.failedCount > 0 || report.skippedCount > 0 ? 'partial_fail' : 'success', msg);
      await refreshDrives();
      refreshDriveHint();
    } catch (err) {
      setStatusBanner(largeScanStatusText, `转存失败：${err?.message || '未知错误'}`, 'warn');
      mascot.setState('partial_fail', `转存遇到异常：${err?.message || '未知错误'}，原文件完好保留。`);
    } finally {
      localState.largeBusy = false;
      largeTransferProgressBox.classList.add('hidden');
      syncPrimaryButton();
      updateLargeSelectionSummary();
    }
  }

  async function runLargeTrash() {
    const selected = localState.largeFiles.filter((it) => it.checked);
    if (!selected.length || localState.largeBusy || !api.trashLargeFiles) return;

    localState.largeBusy = true;
    updateLargeSelectionSummary();
    syncPrimaryButton();
    mascot.setState('cleaning', '正在把您确认不需要的大文件安全送入 Windows 回收站…');

    try {
      const report = await api.trashLargeFiles({ itemIds: selected.map((it) => it.id) });
      if (report.status === 'cancelled') {
        mascot.setState('idle', '已取消删除，所有大文件均保留原样。');
        return;
      }

      const doneIds = new Set(
        (report.results || []).filter((r) => r.status === 'trashed').map((r) => r.id)
      );
      const noteMap = new Map(
        (report.results || [])
          .filter((r) => r.status !== 'trashed' && r.reason)
          .map((r) => [r.id, r.reason])
      );
      localState.largeFiles = localState.largeFiles
        .filter((it) => !doneIds.has(it.id))
        .map((it) => (noteMap.has(it.id) ? { ...it, lastNote: noteMap.get(it.id) } : it));
      renderLargeFilesList();

      const msg =
        `已将 ${report.trashedCount} 个大文件（${formatBytes(report.trashedBytes)}）安全移入 Windows 回收站` +
        (report.failedCount > 0 ? `；失败 ${report.failedCount} 个（原因见下方卡片）` : '，可随时还原');
      setStatusBanner(largeScanStatusText, msg, report.failedCount > 0 ? 'warn' : 'success');
      mascot.setState(report.failedCount > 0 ? 'partial_fail' : 'success', msg);
      await refreshDrives();
      refreshDriveHint();
    } catch (err) {
      setStatusBanner(largeScanStatusText, `移入回收站失败：${err?.message || '未知错误'}`, 'warn');
      mascot.setState('partial_fail', `移入回收站遇到异常：${err?.message || '未知错误'}`);
    } finally {
      localState.largeBusy = false;
      syncPrimaryButton();
      updateLargeSelectionSummary();
    }
  }

  // ---------- 空文件夹：3 列 Bento 目录卡片 & 结果清单 ----------
  function renderEmptyRootCards() {
    const selectedCount = localState.emptyRoots.filter((r) => r.checked).length;
    if (kpiEmptyRootsMetric) kpiEmptyRootsMetric.textContent = `${selectedCount} 个`;

    const folderSvg =
      '<svg class="icon-svg" viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
    const checkSvg =
      '<svg class="icon-svg" style="width:12px;height:12px;stroke-width:3;" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>';

    const cardsHtml = localState.emptyRoots
      .map(
        (r, idx) => `
      <button type="button" class="folder-select-card ${r.checked ? 'selected' : ''}" data-empty-root-idx="${idx}">
        <div class="folder-card-top">
          <span class="folder-card-icon" aria-hidden="true">${folderSvg}</span>
          <span class="folder-check-ring" aria-hidden="true">${r.checked ? checkSvg : ''}</span>
        </div>
        <div class="folder-card-name">${escapeHtml(r.label)}</div>
        <div class="folder-card-path" title="${escapeHtml(r.path)}">${escapeHtml(r.path)}</div>
      </button>
    `
      )
      .join('');

    const addCardHtml = `
      <button type="button" id="btnPickEmptyCustomDir" class="folder-add-card">
        <svg class="icon-svg" style="width:20px;height:20px;" viewBox="0 0 24 24">
          <line x1="12" y1="5" x2="12" y2="19"/>
          <line x1="5" y1="12" x2="19" y2="12"/>
        </svg>
        <span>添加自定义目录</span>
      </button>
    `;

    emptyRootsGrid.innerHTML = cardsHtml + addCardHtml;
  }

  function updateEmptySelectionSummary() {
    const selected = localState.emptyFolders.filter((it) => it.checked);
    emptySelectedSummary.textContent = `已勾选 ${selected.length} 个空文件夹`;
    btnExecuteEmptyClean.disabled = localState.emptyBusy || selected.length === 0;
  }

  function renderEmptyFoldersList() {
    const count = localState.emptyFolders.length;
    const totalNested = localState.emptyFolders.reduce((s, it) => s + (it.nestedEmptyCount || 0), 0);
    if (kpiEmptyFoundMetric) kpiEmptyFoundMetric.textContent = `${count} 个`;
    if (kpiEmptyFoundBadge) {
      kpiEmptyFoundBadge.textContent = count > 0 ? '可清理' : '已清爽';
      kpiEmptyFoundBadge.className = `kpi-pill ${count > 0 ? 'warn' : 'safe'}`;
    }
    if (kpiEmptyFoundSub) {
      kpiEmptyFoundSub.textContent =
        totalNested > 0 ? `共折叠包含 ${totalNested} 个套娃空子目录` : '套娃空目录树自动折叠为顶层一项';
    }
    if (emptyResultsHeadline) {
      emptyResultsHeadline.textContent = `已发现 ${count} 个可安全清理的空文件夹`;
    }
    if (btnShowEmptyResults) {
      btnShowEmptyResults.classList.toggle('hidden', !localState.hasEmptyScanned);
    }

    if (!count) {
      emptyFoldersList.innerHTML =
        '<div class="empty-placeholder">所选目录干干净净，没有发现多余的空白文件夹！</div>';
      updateEmptySelectionSummary();
      return;
    }

    const header = `
      <div class="data-table-head">
        <span>勾选 / 空文件夹名称与路径</span>
        <span>操作</span>
      </div>
    `;

    emptyFoldersList.innerHTML =
      header +
      localState.emptyFolders
        .map(
          (item) => `
      <div class="dt-row ${item.checked ? 'is-checked' : ''}">
        <input type="checkbox" data-empty-id="${escapeHtml(item.id)}" ${item.checked ? 'checked' : ''} />
        <div class="dt-icon" aria-hidden="true">DIR</div>
        <div class="dt-main">
          <div class="dt-title-row">
            <span class="dt-name" title="${escapeHtml(item.fullPath)}">${escapeHtml(item.name)}</span>
            <span class="type-pill">${escapeHtml(item.rootLabel)}</span>
            ${
              item.nestedEmptyCount > 0
                ? `<span class="type-pill warn">内含 ${item.nestedEmptyCount} 个空子目录</span>`
                : ''
            }
          </div>
          <div class="dt-meta">
            <span class="dt-path" title="${escapeHtml(item.fullPath)}">${escapeHtml(item.fullPath)}</span>
          </div>
        </div>
        <div class="dt-right">
          <button class="btn btn-xs" data-reveal-any="${escapeHtml(item.fullPath)}" type="button">定位</button>
        </div>
      </div>
    `
        )
        .join('');
    updateEmptySelectionSummary();
  }

  async function runEmptyScan() {
    const checkedRoots = localState.emptyRoots.filter((r) => r.checked);
    if (!checkedRoots.length) {
      setStatusBanner(emptyScanStatusText, '请至少点选一个目录卡片，或点击「+ 添加自定义目录」', 'warn');
      return;
    }
    if (localState.emptyBusy) return;
    localState.emptyBusy = true;
    btnExecuteEmptyClean.disabled = true;
    syncPrimaryButton();
    setStatusBanner(emptyScanStatusText, '正在只读递归排查多余的空文件夹…', 'info');
    mascot.setState('scanning', '正在排查所选目录里的空文件夹，自动跳过 .git、node_modules 与系统区！');

    try {
      const res = await api.scanEmptyFolders({
        roots: checkedRoots.map((r) => ({ key: r.key, label: r.label, path: r.path }))
      });
      if (res.status === 'cancelled') {
        setStatusBanner(emptyScanStatusText, '已取消空文件夹扫描', 'warn');
        mascot.setState('cancelled', '已停止扫描。');
        return;
      }
      localState.hasEmptyScanned = true;
      localState.emptyFolders = (res.items || []).map((it) => ({ ...it, checked: true }));
      emptySetupStage.classList.add('hidden');
      emptyResultsStage.classList.remove('hidden');
      renderEmptyFoldersList();
      setStatusBanner(
        emptyScanStatusText,
        `扫描完成：共检查 ${res.checkedDirs || 0} 个目录，发现 ${localState.emptyFolders.length} 个可安全清理的空文件夹`,
        'success'
      );
      mascot.setState(
        localState.emptyFolders.length > 0 ? 'confirm' : 'empty',
        localState.emptyFolders.length > 0
          ? `共找到 ${localState.emptyFolders.length} 个多余空文件夹，核对后点「移入回收站」即可一键清爽！`
          : '太整洁了，所选目录里一个多余的空文件夹都没有！'
      );
    } catch (err) {
      setStatusBanner(emptyScanStatusText, `扫描失败：${err?.message || '未知错误'}`, 'warn');
    } finally {
      localState.emptyBusy = false;
      syncPrimaryButton();
      updateEmptySelectionSummary();
    }
  }

  async function runEmptyClean() {
    const selected = localState.emptyFolders.filter((it) => it.checked);
    if (!selected.length || localState.emptyBusy) return;

    localState.emptyBusy = true;
    btnExecuteEmptyClean.disabled = true;
    syncPrimaryButton();
    setStatusBanner(emptyScanStatusText, `正在实时复核并将 ${selected.length} 个空文件夹移入 Windows 回收站…`, 'info');
    mascot.setState('cleaning', '正在逐个复核确认依然为空，然后安全送进回收站！');

    try {
      const report = await api.cleanEmptyFolders({
        itemIds: selected.map((it) => it.id)
      });
      const trashedIds = new Set(
        (report.results || []).filter((r) => r.status === 'trashed').map((r) => r.id)
      );
      localState.emptyFolders = localState.emptyFolders.filter((it) => !trashedIds.has(it.id));
      renderEmptyFoldersList();

      const msg =
        `空文件夹清理完成：已移入回收站 ${report.trashedCount} 个` +
        (report.skippedCount > 0 ? `，安全跳过 ${report.skippedCount} 个` : '') +
        (report.failedCount > 0 ? `，失败 ${report.failedCount} 个` : '');
      setStatusBanner(emptyScanStatusText, msg, report.failedCount > 0 ? 'warn' : 'success');
      mascot.setState(report.failedCount > 0 ? 'partial_fail' : 'success', msg);
    } catch (err) {
      setStatusBanner(emptyScanStatusText, `清理失败：${err?.message || '未知错误'}`, 'warn');
    } finally {
      localState.emptyBusy = false;
      syncPrimaryButton();
      updateEmptySelectionSummary();
    }
  }

  // ---------- 事件绑定 ----------
  navEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-mode]');
    if (btn) setMode(btn.dataset.mode);
  });

  btnOpenWinApps.addEventListener('click', () => api.openWindowsAppsSettings());
  btnCancelTransfer.addEventListener('click', () => api.cancelLargeFiles());
  btnExecuteTransfer.addEventListener('click', () => runLargeTransfer());
  if (btnTrashLarge) btnTrashLarge.addEventListener('click', () => runLargeTrash());

  btnBackLargeSetup.addEventListener('click', () => {
    largeResultsPanel.classList.add('hidden');
    largePreScanGrid.classList.remove('hidden');
  });

  largeThresholdSeg.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-mb]');
    if (btn) setThresholdMB(Number(btn.dataset.mb), false);
  });

  largeThresholdSegInline.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-mb]');
    if (btn) setThresholdMB(Number(btn.dataset.mb), true);
  });

  btnPickTransferTarget.addEventListener('click', async () => {
    const res = await api.pickTransferTargetDir();
    if (!res.canceled && res.path) {
      localState.targetDir = res.path;
      refreshDriveHint();
    }
  });

  largeSubTabGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-large-tab]');
    if (btn) applyLargeSubTab(btn.dataset.largeTab);
  });

  btnSelectAllLarge.addEventListener('click', () => {
    for (const it of localState.largeFiles) it.checked = true;
    renderLargeFilesList();
  });

  btnClearAllLarge.addEventListener('click', () => {
    for (const it of localState.largeFiles) it.checked = false;
    renderLargeFilesList();
  });

  largeFilesPane.addEventListener('change', (e) => {
    const cb = e.target.closest('input[data-large-id]');
    if (!cb) return;
    const item = localState.largeFiles.find((it) => it.id === cb.dataset.largeId);
    if (item) {
      item.checked = cb.checked;
      cb.closest('.dt-row')?.classList.toggle('is-checked', cb.checked);
      updateLargeSelectionSummary();
    }
  });

  const handleRevealClick = (e) => {
    const btn = e.target.closest('[data-reveal-any]');
    if (btn) api.revealInFolder(btn.dataset.revealAny);
  };
  largeFilesPane.addEventListener('click', handleRevealClick);
  largeAppsPane.addEventListener('click', handleRevealClick);
  emptyFoldersList.addEventListener('click', handleRevealClick);

  // Bento 可点击目录卡片网格（点击卡片切换选中态 + 点击虚线卡添加目录）
  emptyRootsGrid.addEventListener('click', async (e) => {
    if (e.target.closest('#btnPickEmptyCustomDir')) {
      const res = await api.pickEmptyFolderDir();
      if (res.error) {
        setStatusBanner(emptyScanStatusText, res.error, 'warn');
        return;
      }
      if (!res.canceled && res.path) {
        const exists = localState.emptyRoots.some((r) => r.path.toLowerCase() === res.path.toLowerCase());
        if (!exists) {
          const label = res.path.split(/[\\/]/).filter(Boolean).pop() || res.path;
          localState.emptyRoots.push({
            key: `custom_${Date.now()}`,
            label,
            path: res.path,
            checked: true
          });
        }
        renderEmptyRootCards();
      }
      return;
    }

    const card = e.target.closest('[data-empty-root-idx]');
    if (!card) return;
    const idx = Number(card.dataset.emptyRootIdx);
    if (localState.emptyRoots[idx]) {
      localState.emptyRoots[idx].checked = !localState.emptyRoots[idx].checked;
      renderEmptyRootCards();
    }
  });

  btnBackEmptySetup.addEventListener('click', () => {
    emptyResultsStage.classList.add('hidden');
    emptySetupStage.classList.remove('hidden');
  });

  btnShowEmptyResults.addEventListener('click', () => {
    emptySetupStage.classList.add('hidden');
    emptyResultsStage.classList.remove('hidden');
  });

  btnExecuteEmptyClean.addEventListener('click', () => runEmptyClean());

  btnSelectAllEmpty.addEventListener('click', () => {
    for (const it of localState.emptyFolders) it.checked = true;
    renderEmptyFoldersList();
  });

  btnClearAllEmpty.addEventListener('click', () => {
    for (const it of localState.emptyFolders) it.checked = false;
    renderEmptyFoldersList();
  });

  emptyFoldersList.addEventListener('change', (e) => {
    const cb = e.target.closest('input[data-empty-id]');
    if (!cb) return;
    const item = localState.emptyFolders.find((it) => it.id === cb.dataset.emptyId);
    if (item) {
      item.checked = cb.checked;
      cb.closest('.dt-row')?.classList.toggle('is-checked', cb.checked);
      updateEmptySelectionSummary();
    }
  });

  // 实时进度监听
  api.onLargeFilesProgress((p) => {
    setStatusBanner(largeScanStatusText, `正在排查… 已检查 ${p.checkedCount || 0} 个文件，发现 ${p.matchedCount || 0} 个大文件`, 'info');
  });

  api.onLargeTransferProgress((p) => {
    const pct = p.totalBytes > 0 ? Math.min(100, Math.round((p.transferredBytes / p.totalBytes) * 100)) : 0;
    largeTransferProgressFill.style.width = `${pct}%`;
    largeTransferProgressText.textContent = `正在安全转存 (${p.currentIndex}/${p.totalCount})：${p.currentName} · ${pct}%`;
  });

  api.onEmptyFoldersProgress((p) => {
    setStatusBanner(emptyScanStatusText, `正在排查… 已检查 ${p.checkedDirs || 0} 个目录，发现 ${p.matchedCount || 0} 个空文件夹`, 'info');
  });

  // 初始化默认空文件夹根目录与 KPI
  (async () => {
    try {
      const defs = await api.getEmptyFolderDefaultRoots();
      localState.emptyRoots = (defs || []).map((r) => ({ ...r, checked: true }));
      renderEmptyRootCards();
    } catch {}
    refreshDriveHint();
  })();

  return {
    getMode,
    setMode,
    refreshDriveHint,
    handlePrimaryAction,
    syncPrimaryButton,
    runLargeScan,
    runEmptyScan
  };
}
