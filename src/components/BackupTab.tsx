import React, { useRef, useState } from 'react';
import { Download, Upload, RotateCcw } from 'lucide-react';
import type { QimoGoalStore } from '../types';
import { formatDateKey } from '../storage';

interface BackupTabProps {
  store: QimoGoalStore;
  onImportStore: (next: QimoGoalStore) => void;
  onClearAll: () => void;
  onResetDemo: () => void;
}

export const BackupTab: React.FC<BackupTabProps> = ({
  store,
  onImportStore,
  onClearAll,
  onResetDemo,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleExport = () => {
    const payload = JSON.stringify(store, null, 2);
    const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `qimogoal-backup-${formatDateKey(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMessage({ type: 'ok', text: '已导出当前全部备考数据为 JSON 文件。' });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as QimoGoalStore;
        if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.goals)) {
          throw new Error('Invalid format');
        }
        onImportStore({ ...parsed, isDemoData: false });
        setMessage({ type: 'ok', text: '数据导入成功，已恢复你的备考记录。' });
      } catch {
        setMessage({ type: 'err', text: '导入失败：文件格式不是有效的 QimoGoal 备份 JSON。' });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div style={{ maxWidth: 960, margin: '0 auto' }}>
      <div className="greeting-block" style={{ marginBottom: 12 }}>
        <h1 className="greeting-title">数据备份与静态部署</h1>
        <div className="greeting-meta">
          <span>所有记录保存在本地浏览器（localStorage），无需服务器即可在 Vercel 稳定运行</span>
        </div>
      </div>

      {message && (
        <div
          className="demo-strip"
          style={{
            borderColor: message.type === 'ok' ? 'var(--accent)' : 'var(--negative)',
            color: message.type === 'ok' ? 'var(--accent-ink)' : 'var(--pill-negative-ink)',
            background: message.type === 'ok' ? 'var(--accent-soft)' : 'var(--pill-negative-bg)',
          }}
        >
          <span>{message.text}</span>
          <button type="button" className="demo-strip-btn" onClick={() => setMessage(null)}>
            关闭
          </button>
        </div>
      )}

      <section className="settings-section">
        <div className="settings-label">
          <h3>导出与恢复备份</h3>
          <p>
            由于网站纯前端托管在 Vercel（无后端数据库），更换设备或清理浏览器缓存前，建议导出一份 JSON
            备份文件。
          </p>
        </div>
        <div className="settings-panel">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
            <button type="button" className="primary-btn" onClick={handleExport}>
              <Download size={14} /> 导出 JSON 备份
            </button>
            <button
              type="button"
              className="ghost-btn"
              style={{ height: 36, padding: '0 14px' }}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={14} /> 从 JSON 文件恢复
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              style={{ display: 'none' }}
              onChange={handleFileChange}
            />
          </div>
          <div className="tabular" style={{ fontSize: 13, color: 'var(--muted)' }}>
            当前本地存储：{store.exams.length} 门考试 · {store.goals.length} 条目标 · {store.logs.length} 条学习记录 ·{' '}
            {store.unfinished.length} 条结转项
          </div>
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-label">
          <h3>重置或清空数据</h3>
          <p>如果你准备开始自己的真实期末备考，可以一键清空示例数据，从空白手账开始。</p>
        </div>
        <div className="settings-panel" style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <button
            type="button"
            className="ghost-btn"
            style={{ height: 36, padding: '0 14px', color: 'var(--negative)' }}
            onClick={() => {
              onClearAll();
              setMessage({ type: 'ok', text: '已清空所有数据，现在可以开始记录你的真实备考计划。' });
            }}
          >
            清空全部数据（从零开始）
          </button>
          <button
            type="button"
            className="ghost-btn"
            style={{ height: 36, padding: '0 14px' }}
            onClick={() => {
              onResetDemo();
              setMessage({ type: 'ok', text: '已恢复示例数据。' });
            }}
          >
            <RotateCcw size={14} /> 恢复示例数据
          </button>
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-label">
          <h3>GitHub + Vercel + 阿里云域名</h3>
          <p>后续上线只需三步即可完成，无需购买云服务器。</p>
        </div>
        <div className="settings-panel" style={{ fontSize: 13, lineHeight: 1.75, color: 'var(--text)' }}>
          <div>1. 将本地 <code>E:\MYproject\qimogoal</code> 代码推送到 GitHub 仓库。</div>
          <div>2. 在 Vercel 导入该 GitHub 仓库（框架自动识别为 Vite，直接 Deploy）。</div>
          <div>
            3. 在 Vercel 项目 Settings → Domains 绑定你的阿里云域名，并在阿里云 DNS 解析控制台按提示添加 CNAME 或 A 记录即可。
          </div>
        </div>
      </section>
    </div>
  );
};
