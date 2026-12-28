import { useState, type FormEvent } from 'react';
import { Cloud, KeyRound, Lock, RefreshCw, Unlock } from 'lucide-react';

interface CloudUnlockBannerProps {
  syncedAt: string;
  count: number;
  unlocked: boolean;
  loading: boolean;
  error: string | null;
  onUnlock: (passcode: string, remember: boolean) => Promise<void>;
  onRefresh: () => Promise<void>;
  onForgetPasscode: () => void;
}

export function CloudUnlockBanner({
  syncedAt,
  count,
  unlocked,
  loading,
  error,
  onUnlock,
  onRefresh,
  onForgetPasscode,
}: CloudUnlockBannerProps) {
  const [passcode, setPasscode] = useState('');
  const [remember, setRemember] = useState(true);

  const formattedTime = syncedAt
    ? new Date(syncedAt).toLocaleString('ja-JP', {
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!passcode.trim()) return;
    void onUnlock(passcode.trim(), remember);
  };

  if (unlocked) {
    return (
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs text-emerald-900">
        <div className="flex items-center gap-2">
          <Cloud className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>
            クラウド暗号化データ同期済（<strong>{count}件</strong>
            {formattedTime ? ` / 更新 ${formattedTime}` : ''}）
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void onRefresh()}
            disabled={loading}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            最新確認
          </button>
          <button
            type="button"
            onClick={onForgetPasscode}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100"
            title="保存した合言葉を消去"
          >
            <Lock className="h-3 w-3" />
            ロック
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mb-5 rounded-2xl border border-slate-300 bg-white p-5 shadow-sm"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-emerald-400">
          <KeyRound className="h-5 w-5" />
        </div>
        <div className="flex-1">
          <h2 className="text-sm font-bold text-slate-900 sm:text-base">
            クラウド同期データを復号（{count} 件の最新COROS記録）
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            プライバシー保護のためAES-256-GCMで暗号化されています。設定した合言葉を入力するとスマホで復号して表示します（{formattedTime} 時点のデータ）。
          </p>

          <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <input
              type="password"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="合言葉（パスコード）を入力"
              autoComplete="current-password"
              className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !passcode.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-slate-800 disabled:opacity-40 sm:text-sm"
            >
              <Unlock className="h-4 w-4" />
              <span>{loading ? '復号中...' : '復号して表示'}</span>
            </button>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-slate-900"
              />
              <span>この端末に記憶する（次回から自動表示）</span>
            </label>
            {error && <span className="text-xs font-semibold text-rose-600">{error}</span>}
          </div>
        </div>
      </div>
    </form>
  );
}
