import React, { useMemo, useRef, useState } from 'react';
import { Download, Upload, RotateCcw } from 'lucide-react';
import type { PhotoRecord, PlanStore } from '../types';
import { FIXED_EXAMS, formatChineseDate, formatDateKey } from '../storage';

interface BackupTabProps {
  store: PlanStore;
  photos: PhotoRecord[];
  photosError?: string | null;
  onOpenPhoto: (url: string) => void;
  onImportStore: (next: PlanStore) => void;
  onClearAll: () => void;
  onResetDemo: () => void;
}

export const BackupTab: React.FC<BackupTabProps> = ({
  store,
  photos,
  photosError,
  onOpenPhoto,
  onImportStore,
  onClearAll,
  onResetDemo,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmAction, setConfirmAction] = useState<'clear' | 'reset' | null>(null);

  // 照片按日期归档：最新一天在最上面，同张图只出现一次
  const photosByDate = useMemo(() => {
    const seen = new Set<string>();
    const groups = new Map<string, PhotoRecord[]>();
    const sorted = [...photos].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    for (const p of sorted) {
      if (!p.url || seen.has(p.url)) continue;
      seen.add(p.url);
      const key = p.date || '未标注日期';
      const list = groups.get(key) || [];
      list.push(p);
      groups.set(key, list);
    }
    return [...groups.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [photos]);

  const handleExport = () => {
    const payload = JSON.stringify(store, null, 2);
    const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `plan-backup-${formatDateKey(new Date())}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 100);
    setMessage({ type: 'ok', text: '已导出当前全部备考数据为 JSON 文件。' });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as PlanStore;
        if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.goals)) {
          throw new Error('Invalid format');
        }
        // 和 loadStore 同一套归一化：缺 exams 就用默认三门，脏目标直接丢掉，不让白屏
        const exams =
          Array.isArray(parsed.exams) && parsed.exams.length > 0 ? parsed.exams : FIXED_EXAMS;
        const goals = (parsed.goals as unknown[]).filter(
          (g): g is PlanStore['goals'][number] =>
            !!g && typeof g === 'object' && typeof (g as { id?: unknown }).id === 'string' && typeof (g as { date?: unknown }).date === 'string'
        );
        onImportStore({ ...parsed, exams, goals, isDemoData: false });
        setMessage({ type: 'ok', text: '数据导入成功，已恢复你的备考记录。' });
      } catch {
        setMessage({ type: 'err', text: '导入失败：文件格式不是有效的 Plan 备份 JSON。' });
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
            更换设备或清理浏览器缓存前，建议导出一份 JSON
            备份文件。照片文件存在 Vercel Blob，不在 JSON 里；但 JSON 会带上照片链接，导入后照样能看。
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
            当前本地存储：{store.exams.length} 门考试 · {store.goals.length} 条目标
          </div>
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-label">
          <h3>照片记录</h3>
          <p>每天上传的任务照片都在这里，按日期归档；照片文件存在 Vercel Blob，点开看大图。</p>
        </div>
        <div className="settings-panel">
          {photosError ? (
            <div style={{ fontSize: 13, color: 'var(--negative)' }}>{photosError}</div>
          ) : photosByDate.length === 0 ? (
            <div style={{ fontSize: 13, color: 'var(--subtle)' }}>还没有上传过照片。</div>
          ) : (
            photosByDate.map(([date, list]) => (
              <div key={date} style={{ marginBottom: 14 }}>
                <div className="tabular" style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>
                  {date === '未标注日期'
                    ? '未标注日期'
                    : `${formatChineseDate(date).full}（${formatChineseDate(date).weekday}）`}{' '}
                  · {list.length} 张
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {list.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onOpenPhoto(p.url)}
                      title={`${p.title} · ${p.subject}`}
                      style={{ padding: 0, border: 'none', background: 'none', cursor: 'pointer' }}
                    >
                      <img
                        src={p.url}
                        alt={`${p.title}的记录照片`}
                        loading="lazy"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).style.display = 'none';
                        }}
                        style={{
                          width: 84,
                          height: 84,
                          objectFit: 'cover',
                          borderRadius: 8,
                          display: 'block',
                          border: '1px solid var(--rule)',
                        }}
                      />
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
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
            onClick={() => setConfirmAction('clear')}
          >
            清空全部数据（从零开始）
          </button>
          <button
            type="button"
            className="ghost-btn"
            style={{ height: 36, padding: '0 14px' }}
            onClick={() => setConfirmAction('reset')}
          >
            <RotateCcw size={14} /> 恢复示例数据
          </button>
        </div>
        {confirmAction && (
          <div
            className="demo-strip"
            style={{
              marginTop: 12,
              borderColor: 'var(--negative)',
              color: 'var(--pill-negative-ink)',
              background: 'var(--pill-negative-bg)',
            }}
          >
            <span>
              {confirmAction === 'clear'
                ? '确定要清空全部数据吗？所有目标和打勾都会消失，无法恢复。'
                : '确定要恢复示例数据吗？现在的全部数据会被示例覆盖。'}
            </span>
            <button
              type="button"
              className="demo-strip-btn"
              onClick={() => {
                if (confirmAction === 'clear') {
                  onClearAll();
                  setMessage({ type: 'ok', text: '已清空所有数据，现在可以开始记录你的真实备考计划。' });
                } else {
                  onResetDemo();
                  setMessage({ type: 'ok', text: '已恢复示例数据。' });
                }
                setConfirmAction(null);
              }}
            >
              确定
            </button>
            <button
              type="button"
              className="demo-strip-btn"
              onClick={() => setConfirmAction(null)}
            >
              取消
            </button>
          </div>
        )}
      </section>

      <section className="settings-section">
        <div className="settings-label">
          <h3>GitHub + Vercel + 阿里云域名</h3>
          <p>后续上线只需三步即可完成，无需购买云服务器。</p>
        </div>
        <div className="settings-panel" style={{ fontSize: 13, lineHeight: 1.75, color: 'var(--text)' }}>
          <div>1. 将本地 <code>E:\MYproject\plan</code> 代码推送到 GitHub 仓库。</div>
          <div>2. 在 Vercel 导入该 GitHub 仓库（框架自动识别为 Vite，直接 Deploy）。</div>
          <div>
            3. 在 Vercel 项目 Settings → Domains 绑定你的阿里云域名，并在阿里云 DNS 解析控制台按提示添加 CNAME 或 A 记录即可。
          </div>
        </div>
      </section>
    </div>
  );
};
