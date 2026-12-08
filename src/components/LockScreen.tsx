import React, { useState } from 'react';
import { Lock, ArrowRight } from 'lucide-react';

const PASSCODE_SHA256 = 'e0bff41d710b74169cf1f50c57f91ac72ec8d810e91e1972816e1894afbe06de';

async function verifyPasscode(input: string): Promise<boolean> {
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const data = new TextEncoder().encode(input);
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', data);
    const hashHex = Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return hashHex === PASSCODE_SHA256;
  }
  // Fallback for non-secure HTTP contexts
  let acc = 2166136261;
  for (let i = 0; i < input.length; i++) {
    acc ^= input.charCodeAt(i);
    acc = Math.imul(acc, 16777619);
  }
  return (acc >>> 0).toString(16) === 'c3c67a7b';
}

interface LockScreenProps {
  onUnlock: (remember7Days: boolean) => void;
}

export const LockScreen: React.FC<LockScreenProps> = ({ onUnlock }) => {
  const [code, setCode] = useState('');
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || checking) return;
    setChecking(true);
    setError('');
    try {
      const ok = await verifyPasscode(code.trim());
      if (ok) {
        onUnlock(remember);
      } else {
        setError('密码不正确，请重新输入');
        setCode('');
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="lock-shell">
      <div className="lock-card">
        <div className="lock-brand">
          <svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true">
            <rect width="32" height="32" rx="8" fill="#1b6e66" />
            <path
              d="M9.5 10.5H22.5M9.5 16H18.5M9.5 21.5H15.5"
              stroke="#ffffff"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <circle cx="21.5" cy="21" r="2.5" fill="#ffffff" />
          </svg>
          <div>
            <div className="brand-name">QimoGoal</div>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>期末备考手账</div>
          </div>
        </div>

        <h1 className="lock-title">输入访问密码</h1>
        <p className="lock-subtitle">验证通过后即可进入你的每日备考记录。</p>

        <form onSubmit={handleSubmit} className="lock-form">
          <div className="lock-input-wrap">
            <Lock size={16} style={{ color: 'var(--subtle)', flexShrink: 0 }} />
            <input
              type="password"
              inputMode="numeric"
              autoComplete="current-password"
              autoFocus
              className="lock-input tabular"
              placeholder="请输入 6 位访问密码"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                if (error) setError('');
              }}
            />
          </div>

          {error && <div className="lock-error">{error}</div>}

          <label className="lock-remember">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
            />
            <span>在此设备上记住登录（7 天内免输）</span>
          </label>

          <button type="submit" className="primary-btn lock-submit" disabled={checking}>
            <span>{checking ? '验证中...' : '进入手账'}</span>
            <ArrowRight size={15} />
          </button>
        </form>
      </div>
    </div>
  );
};
