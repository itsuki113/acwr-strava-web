import { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Link2,
  Play,
  RefreshCw,
  Settings2,
  Sparkles,
  Unlink,
} from 'lucide-react';
import type {
  StravaStatusResponse,
  StravaSyncSettings,
  TrainingSession,
} from '../types';
import { PendingRpeCard } from './PendingRpeCard';

interface StravaViewProps {
  sessions: TrainingSession[];
  status: StravaStatusResponse | null;
  statusLoading: boolean;
  settings: StravaSyncSettings;
  syncing: boolean;
  syncError: string | null;
  dismissedCount: number;
  onUpdateSettings: (patch: Partial<StravaSyncSettings>) => void;
  onSyncNow: () => void;
  onDisconnect: () => void;
  onEnableDemoMode: () => void;
  onDisableDemoMode: () => void;
  onSimulateNewActivity: () => void;
  onResetDismissed: () => void;
  onConfirmRpe: (sessionId: string, rpe: number) => void;
  onConfirmAllEstimated: () => void;
  onGoToDashboard: () => void;
}

function formatSyncTime(iso: string | null): string {
  if (!iso) return '未同期';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '未同期';
  return dt.toLocaleString('ja-JP', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function StravaView({
  sessions,
  status,
  statusLoading,
  settings,
  syncing,
  syncError,
  dismissedCount,
  onUpdateSettings,
  onSyncNow,
  onDisconnect,
  onEnableDemoMode,
  onDisableDemoMode,
  onSimulateNewActivity,
  onResetDismissed,
  onConfirmRpe,
  onConfirmAllEstimated,
  onGoToDashboard,
}: StravaViewProps) {
  const isRealConnected = Boolean(status?.connected);
  const isDemoConnected = settings.demoMode && !isRealConnected;
  const isAnyConnected = isRealConnected || isDemoConnected;

  const [guideOpen, setGuideOpen] = useState(!status?.configured);
  const [copiedText, setCopiedText] = useState<string | null>(null);

  const stravaSessionsCount = sessions.filter(
    (s) => s.source === 'strava' || s.source === 'strava_demo',
  ).length;

  const callbackUrl =
    status?.callbackUrl ||
    `${typeof window !== 'undefined' ? window.location.origin : 'https://your-app.vercel.app'}/api/strava/callback`;
  const callbackDomain = (() => {
    try {
      return new URL(callbackUrl).hostname;
    } catch {
      return 'your-app.vercel.app';
    }
  })();

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedText(label);
      setTimeout(() => setCopiedText(null), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <div className="space-y-6">
      {/* Main Strava Connection Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FC4C02] text-white shadow-sm">
              <svg
                viewBox="0 0 24 24"
                fill="currentColor"
                className="h-6 w-6"
                aria-hidden="true"
              >
                <path d="M15.387 17.944l-2.089-4.116h-3.065L15.387 24l5.15-10.172h-3.066m-7.008-5.599l2.836 5.598h4.172L10.463 0l-7 13.828h4.169" />
              </svg>
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900">
                  Strava 自動アクティビティ連携
                </h2>
                {isRealConnected && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    連携中
                  </span>
                )}
                {isDemoConnected && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-2.5 py-0.5 text-xs font-bold text-orange-700">
                    <Sparkles className="h-3.5 w-3.5" />
                    デモ同期モード稼働中
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                Stravaと接続すると、初回に過去1か月以上のアクティビティを一括取得し、以降はアプリ起動時・タブ復帰時・定期バックグラウンドで最新トレーニングを自動更新します。
              </p>
            </div>
          </div>

          {isAnyConnected && (
            <button
              type="button"
              onClick={onGoToDashboard}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              確認画面・グラフを見る →
            </button>
          )}
        </div>

        {syncError && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{syncError}</span>
          </div>
        )}

        {/* Connected State */}
        {isAnyConnected ? (
          <div className="mt-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="space-y-1">
                <div className="text-xs font-medium text-slate-500">
                  接続アカウント
                </div>
                <div className="text-base font-bold text-slate-900">
                  {isRealConnected && status?.athlete
                    ? `${status.athlete.firstname} ${status.athlete.lastname}`.trim()
                    : 'Demo Runner（テスト用仮想アカウント）'}
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                  <span>
                    最終同期:{' '}
                    <strong className="font-mono-num text-slate-700">
                      {formatSyncTime(settings.lastSyncedAt)}
                    </strong>
                  </span>
                  <span>
                    Strava同期済:{' '}
                    <strong className="font-mono-num text-slate-700">
                      {stravaSessionsCount} 件
                    </strong>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onSyncNow}
                  disabled={syncing}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#FC4C02] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#e54502] disabled:opacity-60"
                >
                  <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
                  <span>{syncing ? '同期中...' : '今すぐ同期'}</span>
                </button>

                {isDemoConnected && (
                  <button
                    type="button"
                    onClick={onSimulateNewActivity}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-orange-300 bg-orange-50 px-3.5 py-2.5 text-xs font-bold text-orange-800 transition hover:bg-orange-100"
                  >
                    <Play className="h-3.5 w-3.5 fill-orange-600" />
                    <span>新規アクティビティ到着テスト</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={isRealConnected ? onDisconnect : onDisableDemoMode}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                >
                  <Unlink className="h-3.5 w-3.5" />
                  <span>{isRealConnected ? '連携解除' : 'デモ終了'}</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Disconnected State */
          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Real Strava OAuth Box */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">
                    Strava アカウントで接続（本番OAuth）
                  </h3>
                  {!statusLoading && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        status?.configured
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {status?.configured ? 'API設定済' : '環境変数未設定'}
                    </span>
                  )}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  Strava公式OAuth 2.0で安全に接続します。認証トークンはサーバー側で暗号化Cookieに保存され、ブラウザのJavaScriptから秘密鍵は一切見えません。
                </p>
              </div>

              <div className="mt-4">
                {status?.configured ? (
                  <a
                    href="/api/strava/auth"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#FC4C02] px-4 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-[#e54502]"
                  >
                    <Link2 className="h-4 w-4" />
                    <span>Stravaと連携する</span>
                  </a>
                ) : (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    現在サーバーに <code className="font-mono font-semibold">STRAVA_CLIENT_ID</code> /{' '}
                    <code className="font-mono font-semibold">STRAVA_CLIENT_SECRET</code> が未設定です。
                    下の「設定・Vercel公開ガイド」に従って設定すると、このボタンから本番Stravaと連携できます。
                  </div>
                )}
              </div>
            </div>

            {/* Demo Sync Mode Box */}
            <div className="flex flex-col justify-between rounded-2xl border border-orange-200 bg-orange-50/50 p-5">
              <div>
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-orange-600" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Strava デモ同期モード（APIキー不要）
                  </h3>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  Strava APIキーを取得する前でも、過去35日分の自動取得・心拍数からのRPE仮推定・ワンタップ確定・新規アクティビティ自動反映の一連の体験を今すぐ試せます。
                </p>
              </div>

              <button
                type="button"
                onClick={onEnableDemoMode}
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-slate-800"
              >
                <Play className="h-4 w-4 text-orange-400" />
                <span>デモ同期モードを開始する</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Pending RPE One-Tap Confirmation */}
      <PendingRpeCard
        sessions={sessions}
        onConfirmRpe={onConfirmRpe}
        onConfirmAll={onConfirmAllEstimated}
      />

      {/* Auto-Sync & RPE Estimation Settings */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-4">
          <Settings2 className="h-4 w-4 text-slate-500" />
          <h3 className="text-base font-bold text-slate-900">
            自動更新・RPE仮推定の設定
          </h3>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <label className="flex items-center justify-between text-xs font-semibold text-slate-700">
              <span>バックグラウンド自動同期</span>
              <input
                type="checkbox"
                checked={settings.autoSyncEnabled}
                onChange={(e) =>
                  onUpdateSettings({ autoSyncEnabled: e.target.checked })
                }
                className="h-4 w-4 accent-[#FC4C02]"
              />
            </label>
            <p className="mt-1 text-[11px] text-slate-500">
              アプリ起動時・タブ復帰時・指定間隔ごとにStravaの新しい活動を自動取得します。
            </p>
            <select
              value={settings.intervalMinutes}
              disabled={!settings.autoSyncEnabled}
              onChange={(e) =>
                onUpdateSettings({
                  intervalMinutes: Number(e.target.value) as StravaSyncSettings['intervalMinutes'],
                })
              }
              className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 disabled:opacity-50"
            >
              <option value={5}>5分ごとに自動更新</option>
              <option value={15}>15分ごとに自動更新（推奨）</option>
              <option value={30}>30分ごとに自動更新</option>
              <option value={0}>アプリ起動・復帰時のみ自動更新</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              取得対象期間（初回・再同期時）
            </label>
            <p className="mt-1 text-[11px] text-slate-500">
              正確なACWR算出には28日分以上が必要です（35日以上推奨）。
            </p>
            <select
              value={settings.lookbackDays}
              onChange={(e) =>
                onUpdateSettings({
                  lookbackDays: Number(e.target.value) as StravaSyncSettings['lookbackDays'],
                })
              }
              className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800"
            >
              <option value={35}>過去 35 日間（約1か月・推奨）</option>
              <option value={60}>過去 60 日間（2か月）</option>
              <option value={90}>過去 90 日間（3か月）</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              RPE仮推定に使う最大心拍数（bpm）
            </label>
            <p className="mt-1 text-[11px] text-slate-500">
              StravaにRPE記録がない場合、平均心拍 ÷ 最大心拍（%HRmax）からRPEを仮推定します。
            </p>
            <div className="mt-2 flex items-center gap-2">
              <input
                type="number"
                min={140}
                max={225}
                value={settings.maxHeartRate}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v) && v >= 120 && v <= 230) {
                    onUpdateSettings({ maxHeartRate: v });
                  }
                }}
                className="w-28 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono-num text-xs font-bold text-slate-900"
              />
              <span className="text-xs text-slate-500">bpm（目安: 220 − 年齢）</span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              取り込むスポーツ種目
            </label>
            <p className="mt-1 text-[11px] text-slate-500">
              通勤ウォーク等を除外したい場合はランニング系のみに設定できます。
            </p>
            <select
              value={settings.sportFilter}
              onChange={(e) =>
                onUpdateSettings({
                  sportFilter: e.target.value as StravaSyncSettings['sportFilter'],
                })
              }
              className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800"
            >
              <option value="all">すべてのアクティビティ</option>
              <option value="run">ランニング系のみ（Run / Trail / VirtualRun）</option>
              <option value="endurance">持久系全般（ラン・バイク・スイム・ウォーク等）</option>
            </select>
          </div>
        </div>

        {dismissedCount > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
            <span>
              手動削除したStrava活動 <strong>{dismissedCount} 件</strong> は自動同期で再取得されないよう除外中です。
            </span>
            <button
              type="button"
              onClick={onResetDismissed}
              className="font-semibold text-slate-800 underline hover:text-slate-950"
            >
              除外リストをリセット
            </button>
          </div>
        )}
      </section>

      {/* Strava API & Vercel Setup Guide */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-xs">
        <button
          type="button"
          onClick={() => setGuideOpen((v) => !v)}
          className="flex w-full items-center justify-between px-5 py-4 text-left sm:px-6"
        >
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Strava API 取得 &amp; Vercel で一般公開する手順ガイド
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              誰でもURLからアクセスして自分のStravaと連携できるようにする3ステップ
            </p>
          </div>
          {guideOpen ? (
            <ChevronUp className="h-5 w-5 text-slate-400" />
          ) : (
            <ChevronDown className="h-5 w-5 text-slate-400" />
          )}
        </button>

        {guideOpen && (
          <div className="space-y-4 border-t border-slate-100 px-5 py-5 text-xs leading-relaxed text-slate-700 sm:px-6">
            <div className="rounded-xl bg-slate-50 p-4">
              <div className="font-bold text-slate-900">
                ステップ 1：Vercel にデプロイして公開URLを取得
              </div>
              <ol className="mt-2 list-decimal space-y-1 pl-4">
                <li>このプロジェクトを GitHub リポジトリにプッシュします。</li>
                <li>
                  <a
                    href="https://vercel.com/new"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline"
                  >
                    Vercel (vercel.com/new)
                    <ExternalLink className="h-3 w-3" />
                  </a>{' '}
                  でリポジトリを選択し、フレームワーク <strong>Vite</strong> のまま Deploy します（<code>api/strava/*</code> が自動でサーバーレスAPIになります）。
                </li>
                <li>公開URL（例: <code>https://acwr-srpe-app.vercel.app</code>）が発行されます。</li>
              </ol>
            </div>

            <div className="rounded-xl bg-slate-50 p-4">
              <div className="font-bold text-slate-900">
                ステップ 2：Strava API アプリを作成
              </div>
              <ol className="mt-2 list-decimal space-y-1.5 pl-4">
                <li>
                  <a
                    href="https://www.strava.com/settings/api"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#FC4C02] hover:underline"
                  >
                    Strava API Settings (strava.com/settings/api)
                    <ExternalLink className="h-3 w-3" />
                  </a>{' '}
                  を開き、アプリを作成します。
                </li>
                <li>
                  <strong>Authorization Callback Domain</strong> に公開ドメイン（ローカルテスト時は <code>localhost</code>、Vercel公開時は <code>your-app.vercel.app</code>）を入力します。
                </li>
                <li>発行された <strong>Client ID</strong> と <strong>Client Secret</strong> を控えます。</li>
              </ol>

              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
                <span className="text-[11px] font-semibold text-slate-500">
                  現在のコールバックドメイン:
                </span>
                <code className="font-mono text-xs font-bold text-slate-900">
                  {callbackDomain}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopy(callbackDomain, 'domain')}
                  className="ml-auto inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                >
                  {copiedText === 'domain' ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-600" />
                      コピー済
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      コピー
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 p-4">
              <div className="font-bold text-slate-900">
                ステップ 3：Vercel の環境変数を設定して再デプロイ
              </div>
              <p className="mt-1.5">
                Vercel プロジェクトの <strong>Settings → Environment Variables</strong> に以下3つを追加して Redeploy します（ローカルでは <code>.env.local</code> に記載）。
              </p>
              <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-[11px] text-slate-100">
{`STRAVA_CLIENT_ID=あなたのClient_ID
STRAVA_CLIENT_SECRET=あなたのClient_Secret
SESSION_SECRET=ランダムな32文字以上の文字列`}
              </pre>
              <p className="mt-2 text-[11px] text-slate-500">
                ※ Strava API の初期上限は1アカウント（開発者本人のみ）ですが、複数ユーザーに公開したい場合は Strava API 画面から「Quota Increase（利用枠拡大申請）」を行うことで誰でも連携可能になります。
              </p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
