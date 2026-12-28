import { Activity, BarChart3, CheckCircle2, Clock, PlusCircle, Upload } from 'lucide-react';
import type { AppTab } from '../types';

interface HeaderProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  historyDays: number;
  sessionCount: number;
}

const TABS: Array<{ id: AppTab; label: string; shortLabel: string; icon: typeof BarChart3 }> = [
  { id: 'dashboard', label: '確認・グラフ', shortLabel: '確認', icon: BarChart3 },
  { id: 'input', label: 'トレーニング入力', shortLabel: '入力', icon: PlusCircle },
  { id: 'data', label: 'ファイル取込・管理', shortLabel: '取込・管理', icon: Upload },
];

export function Header({
  activeTab,
  onTabChange,
  historyDays,
  sessionCount,
}: HeaderProps) {
  const isSufficient = historyDays >= 28;

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-emerald-400 shadow-sm sm:h-10 sm:w-10">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <h1 className="whitespace-nowrap text-sm font-bold tracking-tight text-slate-900 sm:text-lg">
                ACWR &amp; sRPE Tracker
              </h1>
              <p className="hidden text-xs text-slate-500 sm:block">
                トレーニング負荷・障害予防モニタリング
              </p>
            </div>
          </div>

          {/* Desktop Navigation */}
          <nav className="hidden items-center gap-1 rounded-xl bg-slate-100 p-1 md:flex">
            {TABS.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onTabChange(id)}
                  className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition lg:text-sm ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="whitespace-nowrap">{label}</span>
                </button>
              );
            })}
          </nav>

          {/* Status Pill */}
          <div className="flex shrink-0 items-center gap-2">
            {sessionCount === 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-600">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                記録なし
              </span>
            ) : isSufficient ? (
              <span
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700"
                title="28日分以上のデータがあるため正確なACWRを算出できます"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span className="tabular-nums">{historyDays}日分蓄積済</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onTabChange('data')}
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 transition hover:bg-amber-100"
                title="正確なACWR算出には28日分のデータが必要です"
              >
                <Clock className="h-3.5 w-3.5" />
                <span className="tabular-nums">蓄積 {historyDays}/28日</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="モバイルナビゲーション"
        className="fixed right-0 bottom-0 left-0 z-40 border-t border-slate-200 bg-white/95 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-3 gap-1">
          {TABS.map(({ id, shortLabel, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onTabChange(id)}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold transition ${
                  active
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-500 active:bg-slate-100'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
