import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  Flame,
  HeartPulse,
  Info,
  Link2,
  PlusCircle,
  Route,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
  Upload,
} from 'lucide-react';
import type {
  AcwrMethod,
  DailyMetrics,
  HeartRateProfile,
  LoadMetric,
  TrainingSession,
} from '../types';
import { calcSessionTrimp } from '../lib/heartRate';
import {
  addDays,
  calcSessionSrpe,
  formatJapaneseDate,
  getAcwrValue,
  getAcwrZoneMeta,
  getAcuteChronic,
  getRpeInfo,
  getTodayDateString,
} from '../lib/metrics';
import { AcwrChart } from './AcwrChart';
import { PendingRpeCard } from './PendingRpeCard';

interface DashboardViewProps {
  sessions: TrainingSession[];
  series: DailyMetrics[];
  hrProfile: HeartRateProfile;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  method: AcwrMethod;
  onMethodChange: (m: AcwrMethod) => void;
  metric: LoadMetric;
  onMetricChange: (m: LoadMetric) => void;
  onEditSession: (session: TrainingSession) => void;
  onDeleteSession: (id: string) => void;
  onConfirmRpe: (sessionId: string, rpe: number) => void;
  onConfirmAllEstimated: () => void;
  onGoToInput: () => void;
  onGoToStrava: () => void;
  onGoToCoros: () => void;
  onGoToImport: () => void;
  onLoadSampleData: () => void;
  onExportDailyCsv: () => void;
}

export function DashboardView({
  sessions,
  series,
  hrProfile,
  selectedDate,
  onSelectDate,
  method,
  onMethodChange,
  metric,
  onMetricChange,
  onEditSession,
  onDeleteSession,
  onConfirmRpe,
  onConfirmAllEstimated,
  onGoToInput,
  onGoToStrava,
  onGoToCoros,
  onGoToImport,
  onLoadSampleData,
  onExportDailyCsv,
}: DashboardViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [historyViewMode, setHistoryViewMode] = useState<'sessions' | 'daily'>('sessions');

  const today = getTodayDateString();
  const latestSessionDate = useMemo(() => {
    if (sessions.length === 0) return today;
    return sessions.reduce((max, s) => (s.date > max ? s.date : max), sessions[0].date);
  }, [sessions, today]);

  const selectedDay = useMemo(
    () => series.find((d) => d.date === selectedDate),
    [series, selectedDate],
  );

  const selectedAcwr = getAcwrValue(selectedDay, method, metric);
  const selectedZone = getAcwrZoneMeta(selectedAcwr);
  const { acute, chronic } = getAcuteChronic(selectedDay, method, metric);
  const metricUnit = metric === 'srpe' ? 'AU' : metric === 'trimp' ? 'TRIMP' : 'km';

  const sortedSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...sessions]
      .filter((s) => {
        if (!q) return true;
        return (
          s.date.includes(q) ||
          (s.memo ?? '').toLowerCase().includes(q) ||
          String(s.rpe).includes(q) ||
          (s.avgHr ? String(s.avgHr).includes(q) : false)
        );
      })
      .sort((a, b) =>
        b.date === a.date
          ? b.time.localeCompare(a.time)
          : b.date.localeCompare(a.date),
      );
  }, [sessions, searchQuery]);

  const reversedSeries = useMemo(() => [...series].reverse(), [series]);

  if (sessions.length === 0) {
    return (
      <div className="mx-auto max-w-4xl rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-xs sm:p-10">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900 text-emerald-400">
          <TrendingUp className="h-7 w-7" />
        </div>
        <h2 className="mt-5 text-2xl font-bold tracking-tight text-slate-900">
          ACWR &amp; sRPE の計測を始めましょう
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-600">
          トレーニングの<strong>強度 (RPE)</strong>・<strong>時間 (分)</strong>・
          <strong>距離 (km)</strong>・<strong>心拍数 (bpm)</strong>を記録すると、
          日別負荷 <strong>sRPE / TRIMP</strong> と急性:慢性負荷比 <strong>ACWR</strong> の推移を自動計算・グラフ化します。
        </p>

        <div className="mx-auto mt-5 max-w-2xl rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-left text-xs leading-relaxed text-amber-900">
          <div className="flex items-start gap-2.5">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <strong>初回利用のポイント（1か月分のデータ）：</strong>
              ACWRは過去7日間の急性負荷と過去28日間の慢性負荷の比率です。
              <strong>Stravaと自動連携</strong>すれば過去1か月以上のアクティビティを自動取得して以降は自動更新されます。手入力（過去日対応）、COROS連携、CSVアップロードにも対応しています。
            </div>
          </div>
        </div>

        <div className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <button
            type="button"
            onClick={onGoToStrava}
            className="flex flex-col items-center gap-2 rounded-2xl bg-[#FC4C02] p-4 text-white shadow-xs transition hover:bg-[#e54502]"
          >
            <Link2 className="h-5 w-5" />
            <span className="text-sm font-bold">Strava自動連携</span>
            <span className="text-[11px] text-orange-100">過去1か月を自動同期</span>
          </button>

          <button
            type="button"
            onClick={onGoToInput}
            className="flex flex-col items-center gap-2 rounded-2xl bg-slate-900 p-4 text-white shadow-xs transition hover:bg-slate-800"
          >
            <PlusCircle className="h-5 w-5 text-emerald-400" />
            <span className="text-sm font-bold">記録を手入力</span>
            <span className="text-[11px] text-slate-300">過去日へ遡って入力可</span>
          </button>

          <button
            type="button"
            onClick={onGoToCoros}
            className="flex flex-col items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50/70 p-4 text-rose-950 transition hover:bg-rose-100/70"
          >
            <HeartPulse className="h-5 w-5 text-rose-600" />
            <span className="text-sm font-bold">COROS MCP</span>
            <span className="text-[11px] text-rose-700">心拍数から自動更新</span>
          </button>

          <button
            type="button"
            onClick={onGoToImport}
            className="flex flex-col items-center gap-2 rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 transition hover:bg-slate-50"
          >
            <Upload className="h-5 w-5 text-blue-600" />
            <span className="text-sm font-bold">ファイル取込</span>
            <span className="text-[11px] text-slate-500">CSV/JSON一括取込</span>
          </button>

          <button
            type="button"
            onClick={onLoadSampleData}
            className="flex flex-col items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-emerald-950 transition hover:bg-emerald-100/70"
          >
            <Sparkles className="h-5 w-5 text-emerald-600" />
            <span className="text-sm font-bold">サンプルで試す</span>
            <span className="text-[11px] text-emerald-700">35日分の記録を生成</span>
          </button>
        </div>
      </div>
    );
  }

  const historyDays = selectedDay?.historyDays ?? 0;
  const remainingDays = Math.max(0, 28 - historyDays);

  return (
    <div className="space-y-6">
      {/* 28-day sufficiency warning banner */}
      {selectedDay && !selectedDay.isSufficientHistory && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <div className="text-sm font-bold text-amber-950">
                データ蓄積中（{historyDays} / 28日）— 現在のACWRは参考値です
              </div>
              <p className="mt-0.5 text-xs text-amber-800">
                正確なACWR算出には約1か月（28日）分のベースラインが必要です。あと{' '}
                <strong>{remainingDays}日分</strong> 遡って入力するか、Strava連携・COROS連携・CSVアップロードをご利用ください。
              </p>
              <div className="mt-2 h-1.5 w-56 overflow-hidden rounded-full bg-amber-200">
                <div
                  className="h-full rounded-full bg-amber-600 transition-all"
                  style={{ width: `${Math.min(100, (historyDays / 28) * 100)}%` }}
                />
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onGoToStrava}
              className="rounded-xl bg-[#FC4C02] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#e54502]"
            >
              Strava連携
            </button>
            <button
              type="button"
              onClick={onGoToCoros}
              className="rounded-xl border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
            >
              COROS連携
            </button>
            <button
              type="button"
              onClick={onGoToInput}
              className="rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
            >
              過去データを入力
            </button>
            <button
              type="button"
              onClick={onGoToImport}
              className="rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
            >
              CSV取込
            </button>
          </div>
        </div>
      )}

      {/* Pending Strava Estimated RPE One-Tap Confirmation */}
      <PendingRpeCard
        sessions={sessions}
        onConfirmRpe={onConfirmRpe}
        onConfirmAll={onConfirmAllEstimated}
      />

      {/* Date Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs sm:px-5">
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-slate-400" />
          <span className="text-xs font-semibold text-slate-500">確認日:</span>
          <span className="text-sm font-bold text-slate-900 sm:text-base">
            {formatJapaneseDate(selectedDate)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSelectDate(addDays(selectedDate, -1))}
            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
            title="前日"
            aria-label="前日"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => e.target.value && onSelectDate(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono-num text-xs font-semibold text-slate-800 focus:border-slate-900 focus:bg-white focus:outline-none"
          />
          <button
            type="button"
            onClick={() => onSelectDate(addDays(selectedDate, 1))}
            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
            title="翌日"
            aria-label="翌日"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onSelectDate(today)}
            className="ml-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            今日
          </button>
          {latestSessionDate !== today && (
            <button
              type="button"
              onClick={() => onSelectDate(latestSessionDate)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              最新記録日
            </button>
          )}
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs sm:p-5">
          <div className="flex items-center justify-between gap-1">
            <span className="truncate text-[11px] font-semibold text-slate-500 sm:text-xs">
              当日 ACWR ({metric === 'srpe' ? 'sRPE' : metric === 'trimp' ? 'TRIMP' : '距離'})
            </span>
            <span
              className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] font-bold sm:px-2 sm:text-[11px] ${selectedZone.badgeClass}`}
            >
              {selectedZone.shortLabel}
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5 sm:mt-2 sm:gap-2">
            <span className={`font-mono-num text-2xl font-extrabold tracking-tight sm:text-3xl ${selectedZone.textClass}`}>
              {selectedAcwr !== null ? selectedAcwr.toFixed(2) : '—'}
            </span>
            {selectedDay && !selectedDay.isSufficientHistory && (
              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                参考値
              </span>
            )}
          </div>
          <div className="mt-2.5 flex flex-col gap-0.5 border-t border-slate-100 pt-2 text-[10px] text-slate-500 sm:mt-3 sm:flex-row sm:items-center sm:justify-between sm:pt-2.5 sm:text-[11px]">
            <span>
              急性7日: <strong className="font-mono-num text-slate-700">{acute}</strong> {metricUnit}
            </span>
            <span>
              慢性28日: <strong className="font-mono-num text-slate-700">{chronic}</strong> {metricUnit}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs sm:p-5">
          <div className="flex items-center justify-between gap-1">
            <span className="truncate text-[11px] font-semibold text-slate-500 sm:text-xs">
              {metric === 'trimp' ? '当日 TRIMP' : '当日 sRPE'}
            </span>
            {metric === 'trimp' ? (
              <HeartPulse className="h-4 w-4 shrink-0 text-rose-500" />
            ) : (
              <Flame className="h-4 w-4 shrink-0 text-orange-500" />
            )}
          </div>
          <div className="mt-1.5 flex items-baseline gap-1 sm:mt-2 sm:gap-1.5">
            <span className="font-mono-num text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              {selectedDay
                ? metric === 'trimp'
                  ? selectedDay.totalTrimp
                  : selectedDay.totalSrpe
                : 0}
            </span>
            <span className="text-[11px] font-semibold text-slate-400 sm:text-xs">
              {metric === 'trimp' ? 'TRIMP' : 'AU'}
            </span>
          </div>
          <div className="mt-2.5 flex flex-col gap-0.5 border-t border-slate-100 pt-2 text-[10px] text-slate-500 sm:mt-3 sm:flex-row sm:items-center sm:justify-between sm:pt-2.5 sm:text-[11px]">
            <span>
              {metric === 'trimp' ? (
                <>
                  sRPE: <strong className="font-mono-num text-slate-700">{selectedDay?.totalSrpe ?? 0}</strong> AU
                </>
              ) : (
                <>
                  TRIMP: <strong className="font-mono-num text-slate-700">{selectedDay?.totalTrimp ?? 0}</strong>
                </>
              )}
            </span>
            <span>
              {selectedDay?.avgHr ? (
                <>
                  心拍: <strong className="font-mono-num text-rose-600">{selectedDay.avgHr}</strong> bpm
                </>
              ) : (
                <>
                  平均RPE:{' '}
                  <strong className="font-mono-num text-slate-700">
                    {selectedDay?.avgRpe !== null && selectedDay?.avgRpe !== undefined
                      ? selectedDay.avgRpe
                      : '—'}
                  </strong>
                </>
              )}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs sm:p-5">
          <div className="flex items-center justify-between gap-1">
            <span className="truncate text-[11px] font-semibold text-slate-500 sm:text-xs">当日 距離 / 時間</span>
            <Route className="h-4 w-4 shrink-0 text-emerald-600" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-1 sm:mt-2 sm:gap-1.5">
            <span className="font-mono-num text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              {selectedDay ? selectedDay.totalDistanceKm.toFixed(1) : '0.0'}
            </span>
            <span className="text-[11px] font-semibold text-slate-400 sm:text-xs">km</span>
          </div>
          <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 text-[10px] text-slate-500 sm:mt-3 sm:pt-2.5 sm:text-[11px]">
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3 text-slate-400" />
              時間
            </span>
            <strong className="font-mono-num text-slate-700">
              {selectedDay ? selectedDay.totalDurationMin : 0} 分
            </strong>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs sm:p-5">
          <div className="flex items-center justify-between gap-1">
            <span className="truncate text-[11px] font-semibold text-slate-500 sm:text-xs">直近7日間 合計</span>
            <TrendingUp className="h-4 w-4 shrink-0 text-blue-600" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-1 sm:mt-2 sm:gap-1.5">
            <span className="font-mono-num text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              {selectedDay
                ? metric === 'trimp'
                  ? selectedDay.sum7dTrimp
                  : selectedDay.sum7dSrpe
                : 0}
            </span>
            <span className="text-[11px] font-semibold text-slate-400 sm:text-xs">
              {metric === 'trimp' ? 'TRIMP' : 'AU'}
            </span>
          </div>
          <div className="mt-2.5 flex flex-col gap-0.5 border-t border-slate-100 pt-2 text-[10px] text-slate-500 sm:mt-3 sm:flex-row sm:items-center sm:justify-between sm:pt-2.5 sm:text-[11px]">
            <span>
              距離: <strong className="font-mono-num text-slate-700">{selectedDay ? selectedDay.sum7dDistanceKm.toFixed(1) : '0.0'}</strong> km
            </span>
            <span>
              時間: <strong className="font-mono-num text-slate-700">{selectedDay ? selectedDay.sum7dDurationMin : 0}</strong> 分
            </span>
          </div>
        </div>
      </div>

      {/* Zone Guidance Note */}
      <div className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 bg-white px-4 py-3 text-xs text-slate-600">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
        <div>
          <strong className="text-slate-800">{selectedZone.label}：</strong>
          {selectedZone.description}
        </div>
      </div>

      {/* Main Progression Chart */}
      <AcwrChart
        series={series}
        selectedDate={selectedDate}
        onSelectDate={onSelectDate}
        method={method}
        onMethodChange={onMethodChange}
        metric={metric}
        onMetricChange={onMetricChange}
        onExportCsv={onExportDailyCsv}
      />

      {/* Selected Day Sessions Quick Panel */}
      {selectedDay && selectedDay.sessions.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-slate-900">
              {formatJapaneseDate(selectedDate)} のトレーニング明細（{selectedDay.sessions.length}件）
            </h3>
            <button
              type="button"
              onClick={onGoToInput}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              記録を追加
            </button>
          </div>
          <div className="mt-3 divide-y divide-slate-100">
            {selectedDay.sessions.map((s) => {
              const srpe = calcSessionSrpe(s.rpe, s.durationMin);
              const trimp = calcSessionTrimp(s, hrProfile);
              const rpeMeta = getRpeInfo(s.rpe);
              const isStrava = s.source === 'strava' || s.source === 'strava_demo';
              return (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                >
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono-num text-xs font-semibold text-slate-500">
                      {s.time}
                    </span>
                    {isStrava && (
                      <span className="rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-bold text-[#FC4C02]">
                        Strava
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono-num text-xs font-bold ${rpeMeta.badgeClass}`}
                    >
                      RPE {s.rpe}
                      {s.rpeNeedsConfirm ? (
                        <span className="rounded bg-orange-100 px-1 text-[10px] font-semibold text-orange-700">
                          仮推定
                        </span>
                      ) : s.rpeSource === 'hr_estimated' ? (
                        <span className="rounded bg-rose-100 px-1 text-[10px] font-semibold text-rose-700">
                          心拍推定
                        </span>
                      ) : null}
                    </span>
                    <span className="font-mono-num text-xs font-semibold text-slate-700">
                      {s.durationMin} 分
                    </span>
                    <span className="font-mono-num text-xs font-semibold text-slate-700">
                      {s.distanceKm} km
                    </span>
                    {s.avgHr && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2 py-0.5 font-mono-num text-xs font-semibold text-rose-700">
                        <HeartPulse className="h-3 w-3" />
                        {s.avgHr} bpm
                      </span>
                    )}
                    <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-mono-num text-xs font-bold text-slate-900">
                      sRPE {srpe} AU
                    </span>
                    {trimp > 0 && (
                      <span className="rounded-lg bg-rose-50 px-2 py-0.5 font-mono-num text-xs font-semibold text-rose-800">
                        TRIMP {trimp}
                      </span>
                    )}
                    {s.memo && <span className="text-xs text-slate-600">{s.memo}</span>}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onEditSession(s)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
                      title="編集"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSession(s.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      title="削除"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Full History Table */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold text-slate-900">トレーニング履歴・経過一覧</h3>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => setHistoryViewMode('sessions')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  historyViewMode === 'sessions'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                セッション別 ({sessions.length})
              </button>
              <button
                type="button"
                onClick={() => setHistoryViewMode('daily')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  historyViewMode === 'daily'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                日別ACWR経過 ({series.length}日)
              </button>
            </div>
          </div>

          {historyViewMode === 'sessions' && (
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="日付・心拍・メモで検索..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-9 text-xs text-slate-800 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>
          )}
        </div>

        {historyViewMode === 'sessions' ? (
          <>
            {/* Mobile Card List */}
            <div className="mt-3 space-y-2.5 sm:hidden">
              {sortedSessions.map((s) => {
                const srpe = calcSessionSrpe(s.rpe, s.durationMin);
                const trimp = calcSessionTrimp(s, hrProfile);
                const rpeMeta = getRpeInfo(s.rpe);
                const isSelected = s.date === selectedDate;
                const isStrava = s.source === 'strava' || s.source === 'strava_demo';
                return (
                  <div
                    key={s.id}
                    className={`rounded-xl border p-3 text-xs ${
                      isSelected
                        ? 'border-blue-300 bg-blue-50/40'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectDate(s.date)}
                          className="font-mono-num font-bold text-slate-900"
                        >
                          {s.date} <span className="font-normal text-slate-400">{s.time}</span>
                        </button>
                        {isStrava && (
                          <span className="rounded bg-orange-100 px-1 py-0.5 text-[9px] font-bold text-[#FC4C02]">
                            Strava
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEditSession(s)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
                          aria-label={`${s.date}の記録を編集`}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSession(s.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          aria-label={`${s.date}の記録を削除`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono-num font-semibold ${rpeMeta.badgeClass}`}
                      >
                        RPE {s.rpe}
                        {s.rpeNeedsConfirm ? (
                          <span className="text-[9px] font-bold text-orange-600">仮</span>
                        ) : s.rpeSource === 'hr_estimated' ? (
                          <span className="text-[9px] font-bold text-rose-600">HR</span>
                        ) : null}
                      </span>
                      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono-num font-bold text-slate-900">
                        {srpe} AU
                      </span>
                      {trimp > 0 && (
                        <span className="rounded-md bg-rose-50 px-1.5 py-0.5 font-mono-num font-semibold text-rose-700">
                          TRIMP {trimp}
                        </span>
                      )}
                      {s.avgHr && (
                        <span className="font-mono-num text-rose-600">{s.avgHr} bpm</span>
                      )}
                      <span className="font-mono-num text-slate-600">
                        {s.durationMin}分 / {s.distanceKm.toFixed(1)}km
                      </span>
                    </div>
                    {s.memo && (
                      <div className="mt-1.5 truncate text-[11px] text-slate-500">{s.memo}</div>
                    )}
                  </div>
                );
              })}
              {sortedSessions.length === 0 && (
                <p className="py-8 text-center text-xs text-slate-400">
                  条件に一致する記録がありません
                </p>
              )}
            </div>

            {/* Desktop Table */}
            <div className="mt-3 hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[700px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 pr-3 font-semibold">日時</th>
                    <th className="px-3 py-2.5 font-semibold">強度 (RPE)</th>
                    <th className="px-3 py-2.5 text-right font-semibold">心拍 (bpm)</th>
                    <th className="px-3 py-2.5 text-right font-semibold">時間 (分)</th>
                    <th className="px-3 py-2.5 text-right font-semibold">距離 (km)</th>
                    <th className="px-3 py-2.5 text-right font-semibold">sRPE / TRIMP</th>
                    <th className="px-3 py-2.5 font-semibold">メモ</th>
                    <th className="py-2.5 pl-3 text-right font-semibold">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sortedSessions.map((s) => {
                    const srpe = calcSessionSrpe(s.rpe, s.durationMin);
                    const trimp = calcSessionTrimp(s, hrProfile);
                    const rpeMeta = getRpeInfo(s.rpe);
                    const isSelected = s.date === selectedDate;
                    const isStrava = s.source === 'strava' || s.source === 'strava_demo';
                    return (
                      <tr
                        key={s.id}
                        className={`transition hover:bg-slate-50 ${
                          isSelected ? 'bg-blue-50/40' : ''
                        }`}
                      >
                        <td className="py-2.5 pr-3 font-mono-num whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onSelectDate(s.date)}
                            className="font-semibold text-slate-900 hover:text-blue-600 hover:underline"
                          >
                            {s.date}
                          </button>
                          <span className="ml-1.5 text-slate-400">{s.time}</span>
                          {isStrava && (
                            <span
                              className="ml-1.5 rounded bg-orange-100 px-1 py-0.5 text-[9px] font-bold text-[#FC4C02]"
                              title="Stravaから同期"
                            >
                              ST
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono-num font-semibold ${rpeMeta.badgeClass}`}
                          >
                            {s.rpe}
                            {s.rpeNeedsConfirm ? (
                              <span className="text-[9px] font-bold text-orange-600">仮</span>
                            ) : s.rpeSource === 'hr_estimated' ? (
                              <span className="text-[9px] font-bold text-rose-600">HR</span>
                            ) : null}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num text-rose-700">
                          {s.avgHr ? `${s.avgHr}` : <span className="text-slate-300">—</span>}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num text-slate-700">
                          {s.durationMin}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num text-slate-700">
                          {s.distanceKm.toFixed(1)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num whitespace-nowrap">
                          <span className="font-bold text-slate-900">{srpe}</span>
                          {trimp > 0 && (
                            <span className="ml-1.5 text-[11px] text-rose-600">/ {trimp}</span>
                          )}
                        </td>
                        <td className="max-w-[190px] truncate px-3 py-2.5 text-slate-600">
                          {s.memo || <span className="text-slate-300">—</span>}
                        </td>
                        <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onEditSession(s)}
                              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-800"
                              title="編集"
                              aria-label={`${s.date}の記録を編集`}
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteSession(s.id)}
                              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                              title="誤った入力を削除"
                              aria-label={`${s.date}の記録を削除`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {sortedSessions.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400">
                        条件に一致する記録がありません
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <>
            {/* Mobile Daily ACWR Cards */}
            <div className="mt-3 max-h-[420px] space-y-2 overflow-y-auto sm:hidden">
              {reversedSeries.map((day) => {
                const acwr = getAcwrValue(day, method, metric);
                const zone = getAcwrZoneMeta(acwr);
                const { acute: a, chronic: c } = getAcuteChronic(day, method, metric);
                const isSelected = day.date === selectedDate;
                return (
                  <button
                    key={day.date}
                    type="button"
                    onClick={() => onSelectDate(day.date)}
                    className={`w-full rounded-xl border p-3 text-left text-xs transition ${
                      isSelected
                        ? 'border-blue-300 bg-blue-50/50'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono-num font-bold text-slate-900">{day.date}</span>
                      <div className="flex items-center gap-1.5">
                        <span className={`font-mono-num text-sm font-extrabold ${zone.textClass}`}>
                          {acwr !== null ? acwr.toFixed(2) : '—'}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${zone.badgeClass}`}
                        >
                          {zone.shortLabel}
                        </span>
                      </div>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono-num text-[11px] text-slate-600">
                      <span>sRPE: <strong>{day.totalSrpe}</strong></span>
                      <span>TRIMP: <strong className="text-rose-700">{day.totalTrimp}</strong></span>
                      <span>{day.totalDistanceKm.toFixed(1)}km</span>
                      <span className="text-slate-400">7日 {a} / 28日 {c}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Desktop Daily ACWR Table */}
            <div className="mt-3 hidden max-h-[420px] overflow-auto sm:block">
              <table className="w-full min-w-[700px] text-left text-xs">
                <thead className="sticky top-0 bg-white">
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 pr-3 font-semibold">日付</th>
                    <th className="px-3 py-2.5 text-right font-semibold">日別 sRPE</th>
                    <th className="px-3 py-2.5 text-right font-semibold">日別 TRIMP</th>
                    <th className="px-3 py-2.5 text-right font-semibold">距離 (km)</th>
                    <th className="px-3 py-2.5 text-right font-semibold">急性 (7日)</th>
                    <th className="px-3 py-2.5 text-right font-semibold">慢性 (28日)</th>
                    <th className="px-3 py-2.5 text-right font-semibold">ACWR</th>
                    <th className="py-2.5 pl-3 font-semibold">ゾーン</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reversedSeries.map((day) => {
                    const acwr = getAcwrValue(day, method, metric);
                    const zone = getAcwrZoneMeta(acwr);
                    const { acute: a, chronic: c } = getAcuteChronic(day, method, metric);
                    const isSelected = day.date === selectedDate;
                    return (
                      <tr
                        key={day.date}
                        onClick={() => onSelectDate(day.date)}
                        className={`cursor-pointer transition hover:bg-slate-50 ${
                          isSelected ? 'bg-blue-50/50' : ''
                        }`}
                      >
                        <td className="py-2.5 pr-3 font-mono-num font-semibold text-slate-800">
                          {day.date}
                          {!day.isSufficientHistory && (
                            <span className="ml-1.5 text-[10px] font-normal text-amber-600">
                              ({day.historyDays}日目)
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num font-semibold text-slate-900">
                          {day.totalSrpe} AU
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num font-semibold text-rose-700">
                          {day.totalTrimp}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num text-slate-700">
                          {day.totalDistanceKm.toFixed(1)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num text-slate-600">
                          {a}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num text-slate-600">
                          {c}
                        </td>
                        <td
                          className={`px-3 py-2.5 text-right font-mono-num font-bold ${zone.textClass}`}
                        >
                          {acwr !== null ? acwr.toFixed(2) : '—'}
                        </td>
                        <td className="py-2.5 pl-3">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${zone.badgeClass}`}
                          >
                            {zone.shortLabel}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
