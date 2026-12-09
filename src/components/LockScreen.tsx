import React, { useState } from 'react';
import { Lock, ArrowRight } from 'lucide-react';

// 内置密码的 SHA-256：老用户一直在用的那串 6 位密码。
// 设备自己设过密码后就只认自己设的；没设过的设备第一次打开会先让设密码。
export const BUILTIN_PASSCODE_SHA256 =
  'e0bff41d710b74169cf1f50c57f91ac72ec8d810e91e1972816e1894afbe06de';

export async function sha256Hex(input: string): Promise<string | null> {
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const data = new TextEncoder().encode(input);
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return null;
}

async function verifyPasscode(input: string, expectedHash: string): Promise<boolean> {
  const hashHex = await sha256Hex(input);
  if (hashHex) return hashHex === expectedHash;
  // 非 HTTPS 环境没有 subtle crypto：只认内置密码的 FNV 指纹（本站走 HTTPS，基本用不上）
  let acc = 2166136261;
  for (let i = 0; i < input.length; i++) {
    acc ^= input.charCodeAt(i);
    acc = Math.imul(acc, 16777619);
  }
  return expectedHash === BUILTIN_PASSCODE_SHA256 && (acc >>> 0).toString(16) === 'c3c67a7b';
}

interface LockScreenProps {
  initialMode: 'setup' | 'unlock';
  expectedHash: string;
  onUnlock: (remember7Days: boolean) => void;
  onSetup: (hash: string, remember7Days: boolean) => void;
}

export const LockScreen: React.FC<LockScreenProps> = ({
  initialMode,
  expectedHash,
  onUnlock,
  onSetup,
}) => {
  const [mode, setMode] = useState<'setup' | 'unlock'>(initialMode);
  const [code, setCode] = useState('');
  const [codeConfirm, setCodeConfirm] = useState('');
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || checking) return;
    setChecking(true);
    setError('');
    try {
      const ok = await verifyPasscode(code.trim(), expectedHash);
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

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (checking) return;
    if (!/^\d{6}$/.test(code.trim())) {
      setError('密码是 6 位数字');
      return;
    }
    if (code.trim() !== codeConfirm.trim()) {
      setError('两次输入的密码不一样');
      return;
    }
    setChecking(true);
    setError('');
    try {
      const hash = await sha256Hex(code.trim());
      if (!hash) {
        setError('当前浏览器不支持设置密码，请用 HTTPS 打开本站再试');
        return;
      }
      onSetup(hash, remember);
    } finally {
      setChecking(false);
    }
  };

  const switchMode = (next: 'setup' | 'unlock') => {
    setMode(next);
    setCode('');
    setCodeConfirm('');
    setError('');
  };

  return (
    <div className="lock-shell">
      <div className="lock-card">
        <div className="lock-brand">
          <svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true">
            <rect width="32" height="32" rx="8" fill="#111111" />
            <path
              d="M9.5 10.5H22.5M9.5 16H18.5M9.5 21.5H15.5"
              stroke="#ffffff"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <circle cx="21.5" cy="21" r="2.5" fill="#ffffff" />
          </svg>
          <div>
            <div className="brand-name">Plan</div>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>期末备考手账</div>
          </div>
        </div>

        {mode === 'setup' ? (
          <>
            <h1 className="lock-title">设置访问密码</h1>
            <p className="lock-subtitle">第一次使用，先设一个 6 位密码，以后每次打开都要输入。</p>

            <form onSubmit={handleSetup} className="lock-form">
              <div className="lock-input-wrap">
                <Lock size={16} style={{ color: 'var(--subtle)', flexShrink: 0 }} />
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="new-password"
                  autoFocus
                  className="lock-input tabular"
                  placeholder="设置 6 位访问密码"
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value);
                    if (error) setError('');
                  }}
                />
              </div>
              <div className="lock-input-wrap">
                <Lock size={16} style={{ color: 'var(--subtle)', flexShrink: 0 }} />
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="new-password"
                  className="lock-input tabular"
                  placeholder="再输入一次确认"
                  value={codeConfirm}
                  onChange={(e) => {
                    setCodeConfirm(e.target.value);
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
                <span>{checking ? '设置中...' : '设置密码并进入'}</span>
                <ArrowRight size={15} />
              </button>
            </form>

            <button
              type="button"
              className="demo-strip-btn"
              style={{ marginTop: 14, alignSelf: 'center' }}
              onClick={() => switchMode('unlock')}
            >
              我已有密码，直接输入 →
            </button>
          </>
        ) : (
          <>
            <h1 className="lock-title">输入访问密码</h1>
            <p className="lock-subtitle">验证通过后即可进入你的每日备考记录。</p>

            <form onSubmit={handleUnlock} className="lock-form">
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

            {initialMode === 'setup' && (
              <button
                type="button"
                className="demo-strip-btn"
                style={{ marginTop: 14, alignSelf: 'center' }}
                onClick={() => switchMode('setup')}
              >
                ← 还没有密码，先设置一个
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
};
