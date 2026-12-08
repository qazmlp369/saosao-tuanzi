'use strict';

const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');

const MAX_HISTORY_RECORDS = 50;

class HistoryStore {
  constructor(storageDir) {
    this.storageDir = storageDir;
    this.filePath = path.join(storageDir, 'clean-history.json');
  }

  async loadAll() {
    try {
      const raw = await fsp.readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  async append(report) {
    await fsp.mkdir(this.storageDir, { recursive: true });
    const records = await this.loadAll();

    // 持久化完整摘要，且限制单次详细结果条数防止历史文件无限膨胀
    const compactRecord = {
      id: report.id,
      startedAt: report.startedAt,
      finishedAt: report.finishedAt,
      status: report.status,
      requestedCount: report.requestedCount,
      trashedCount: report.trashedCount,
      trashedBytes: report.trashedBytes,
      skippedCount: report.skippedCount,
      failedCount: report.failedCount,
      cancelledCount: report.cancelledCount,
      // 保留所有失败/跳过/取消项（便于溯源），以及最多前 120 条已移入项
      results: [
        ...(report.results || []).filter((r) => r.status !== 'trashed'),
        ...(report.results || []).filter((r) => r.status === 'trashed').slice(0, 120)
      ]
    };

    const next = [compactRecord, ...records].slice(0, MAX_HISTORY_RECORDS);
    const tmpPath = `${this.filePath}.tmp`;
    await fsp.writeFile(tmpPath, JSON.stringify(next, null, 2), 'utf8');
    await fsp.rename(tmpPath, this.filePath);
    return compactRecord;
  }

  async clear() {
    try {
      await fsp.unlink(this.filePath);
    } catch {
      // 文件不存在则忽略
    }
  }
}

module.exports = {
  HistoryStore,
  MAX_HISTORY_RECORDS
};
