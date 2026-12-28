import {
  Activity,
  BarChart3,
  CheckCircle2,
  Clock,
  HeartPulse,
  Link2,
  PlusCircle,
  RefreshCw,
  Smartphone,
  Upload,
} from 'lucide-react';
import type { AppTab } from '../types';

interface HeaderProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  historyDays: number;
  sessionCount: number;
  stravaConnected: boolean;
  stravaSyncing: boolean;
  pendingRpeCount: number;
  onQuickStravaSync: () => void;
  onOpenMobileConnect: () => void;
}

const TABS: Array<{ id: AppTab; label: string; shortLabel: string; icon: typeof BarChart3 }> = [
  { id: 'dashboard', label: '確認・グラフ', shortLabel: '確認', icon: BarChart3 },
  { id: 'input', label: '入力', shortLabel: '入力', icon: PlusCircle },
  { id: 'strava', label: 'Strava連携', shortLabel: 'Strava', icon: Link2 },
  { id: 'coros', label: 'COROS・心拍', shortLabel: 'COROS', icon: HeartPulse },
  { id: 'data', label: '取込・管理', shortLabel: '管理', icon: Upload },
];

export function Header({
  activeTab,
  onTabChange,
  historyDays,
  sessionCount,
  stravaConnected,
  stravaSyncing,
  pendingRpeCount,
  onQuickStravaSync,
  onOpenMobileConnect,
}: HeaderProps) {
  const isSufficient = historyDays >= 28;

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3.5 py-2.5 sm:px-6 sm:py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-emerald-400 shadow-sm sm:h-10 sm:w-10">
              <Activity className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="whitespace-nowrap text-sm font-bold tracking-tight text-slate-900 sm:text-base">
                ACWR &amp; sRPE Tracker
              </h1>
              <p className="hidden truncate text-[11px] text-slate-500 2xl:block">
                Strava自動連携・心拍TRIMP・障害予防
              </p>
            </div>
          </div>

          {/* Desktop Tab Bar */}
          <nav className="hidden items-center gap-1 rounded-xl bg-slate-100 p-1 md:flex">
            {TABS.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              const isStravaTab = id === 'strava';
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onTabChange(id)}
                  className={`relative flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition lg:px-3 ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="whitespace-nowrap">{label}</span>
                  {isStravaTab && stravaConnected && (
                    <span
                      className="h-2 w-2 shrink-0 rounded-full bg-[#FC4C02]"
                      title="Strava連携中"
                    />
                  )}
                  {isStravaTab && pendingRpeCount > 0 && (
                    <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-orange-500 px-1 font-mono-num text-[10px] font-bold text-white">
                      {pendingRpeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Status + Strava Sync + Mobile QR Button */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {stravaConnected && (
              <button
                type="button"
                onClick={onQuickStravaSync}
                disabled={stravaSyncing}
                className="inline-flex items-center gap-1 rounded-xl border border-orange-200 bg-orange-50 px-2.5 py-1.5 text-xs font-semibold text-orange-800 transition hover:bg-orange-100 disabled:opacity-60"
                title="Stravaから最新のアクティビティを同期"
              >
                <RefreshCw className={`h-3.5 w-3.5 text-[#FC4C02] ${stravaSyncing ? 'animate-spin' : ''}`} />
                <span className="hidden xl:inline">{stravaSyncing ? '同期中' : '同期'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenMobileConnect}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              title="スマートフォンから開く（QRコード表示）"
            >
              <Smartphone className="h-3.5 w-3.5 text-slate-600" />
              <span className="hidden xl:inline">スマホ</span>
            </button>

            {sessionCount === 0 ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 sm:text-xs">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                記録なし
              </span>
            ) : isSufficient ? (
              <span
                className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 sm:text-xs"
                title="28日分以上のデータがあるため正確なACWRを算出できます"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span className="tabular-nums">{historyDays}日分</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onTabChange('data')}
                className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 transition hover:bg-amber-100 sm:text-xs"
                title="正確なACWR算出には28日分のデータが必要です"
              >
                <Clock className="h-3.5 w-3.5" />
                <span className="tabular-nums">{historyDays}/28日</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Fixed Bottom Navigation Bar */}
      <nav
        aria-label="モバイルナビゲーション"
        className="fixed right-0 bottom-0 left-0 z-40 border-t border-slate-200 bg-white/95 px-1.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 gap-1">
          {TABS.map(({ id, shortLabel, icon: Icon }) => {
            const active = activeTab === id;
            const isStravaTab = id === 'strava';
            return (
              <button
                key={id}
                type="button"
                onClick={() => onTabChange(id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-semibold transition ${
                  active
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-500 active:bg-slate-100'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{shortLabel}</span>
                {isStravaTab && pendingRpeCount > 0 && (
                  <span className="absolute top-1 right-2 inline-flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-orange-500 px-0.5 font-mono-num text-[9px] font-bold text-white">
                    {pendingRpeCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
