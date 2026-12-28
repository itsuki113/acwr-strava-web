import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Flame,
  HeartPulse,
  Plus,
  Route,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { AcwrMethod, HeartRateProfile, TrainingSession } from '../types';
import {
  calcBanisterTrimp,
  estimateRpeFromHeartRate,
} from '../lib/heartRate';
import {
  addDays,
  calcSessionSrpe,
  computeDailySeries,
  formatJapaneseDate,
  getAcwrValue,
  getAcwrZoneMeta,
  getCurrentTimeString,
  getRpeInfo,
  getTodayDateString,
  RPE_SCALE,
} from '../lib/metrics';

interface InputViewProps {
  sessions: TrainingSession[];
  hrProfile: HeartRateProfile;
  editingSession: TrainingSession | null;
  method: AcwrMethod;
  onSaveSession: (
    data: Omit<TrainingSession, 'id' | 'createdAt'>,
    editingId?: string,
  ) => void;
  onCancelEdit: () => void;
  onDeleteSession: (id: string) => void;
  onGoToDashboard: (date: string) => void;
  onGoToImport: () => void;
}

type PostSubmitDateMode = 'stay' | 'prev' | 'next';

const DURATION_PRESETS = [20, 30, 45, 60, 75, 90, 120];
const DISTANCE_PRESETS = [0, 5, 8, 10, 12, 15, 20];
const MEMO_PRESETS = [
  'イージージョグ',
  'リカバリージョグ',
  'ペース走',
  'インターバル',
  'ロング走',
  '補強・ウエイト',
  '試合・TT',
];

export function InputView({
  sessions,
  hrProfile,
  editingSession,
  method,
  onSaveSession,
  onCancelEdit,
  onDeleteSession,
  onGoToDashboard,
  onGoToImport,
}: InputViewProps) {
  const today = getTodayDateString();

  const [date, setDate] = useState<string>(editingSession?.date ?? today);
  const [time, setTime] = useState<string>(editingSession?.time ?? getCurrentTimeString());
  const [rpe, setRpe] = useState<number>(editingSession?.rpe ?? 5);
  const [rpeSource, setRpeSource] = useState<'manual' | 'hr_estimated'>(
    editingSession?.rpeSource === 'hr_estimated' ? 'hr_estimated' : 'manual',
  );
  const [durationMin, setDurationMin] = useState<string>(
    editingSession ? String(editingSession.durationMin) : '45',
  );
  const [distanceKm, setDistanceKm] = useState<string>(
    editingSession ? String(editingSession.distanceKm) : '8',
  );
  const [avgHr, setAvgHr] = useState<string>(
    editingSession?.avgHr ? String(editingSession.avgHr) : '',
  );
  const [memo, setMemo] = useState<string>(editingSession?.memo ?? '');
  const [postSubmitMode, setPostSubmitMode] = useState<PostSubmitDateMode>('stay');
  const [error, setError] = useState<string | null>(null);
  const [savedFeedback, setSavedFeedback] = useState<{ date: string; srpe: number } | null>(
    null,
  );

  useEffect(() => {
    if (editingSession) {
      setDate(editingSession.date);
      setTime(editingSession.time);
      setRpe(editingSession.rpe);
      setRpeSource(editingSession.rpeSource === 'hr_estimated' ? 'hr_estimated' : 'manual');
      setDurationMin(String(editingSession.durationMin));
      setDistanceKm(String(editingSession.distanceKm));
      setAvgHr(editingSession.avgHr ? String(editingSession.avgHr) : '');
      setMemo(editingSession.memo ?? '');
      setError(null);
    }
  }, [editingSession]);

  const parsedDuration = Number(durationMin);
  const parsedDistance = Number(distanceKm);
  const parsedAvgHr = avgHr.trim() !== '' ? Number(avgHr) : NaN;
  const validAvgHr =
    Number.isFinite(parsedAvgHr) && parsedAvgHr >= 30 && parsedAvgHr <= 230
      ? Math.round(parsedAvgHr)
      : undefined;

  const previewSrpe =
    Number.isFinite(parsedDuration) && parsedDuration >= 0
      ? calcSessionSrpe(rpe, parsedDuration)
      : 0;
  const previewTrimp =
    validAvgHr && Number.isFinite(parsedDuration) && parsedDuration > 0
      ? calcBanisterTrimp(parsedDuration, validAvgHr, hrProfile)
      : 0;
  const hrEstimate = validAvgHr
    ? estimateRpeFromHeartRate({ avgHr: validAvgHr }, hrProfile)
    : null;
  const rpeInfo = getRpeInfo(rpe);

  const simulation = useMemo(() => {
    if (!date || !Number.isFinite(parsedDuration) || parsedDuration < 0) return null;
    const beforeSeries = computeDailySeries(sessions, date, today, hrProfile);
    const beforeDay = beforeSeries.find((d) => d.date === date);
    const beforeAcwr = getAcwrValue(beforeDay, method, 'srpe');

    const draftSession: TrainingSession = {
      id: editingSession?.id ?? '__draft__',
      date,
      time: time || '07:00',
      rpe,
      durationMin: parsedDuration,
      distanceKm: Number.isFinite(parsedDistance) && parsedDistance >= 0 ? parsedDistance : 0,
      avgHr: validAvgHr,
      rpeSource,
      memo: memo.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    const nextSessions = editingSession
      ? sessions.map((s) => (s.id === editingSession.id ? draftSession : s))
      : [...sessions, draftSession];

    const afterSeries = computeDailySeries(nextSessions, date, today, hrProfile);
    const afterDay = afterSeries.find((d) => d.date === date);
    const afterAcwr = getAcwrValue(afterDay, method, 'srpe');

    return {
      beforeAcwr,
      afterAcwr,
      afterDaySrpe: afterDay?.totalSrpe ?? previewSrpe,
      historyDays: afterDay?.historyDays ?? 1,
    };
  }, [
    sessions,
    editingSession,
    date,
    time,
    rpe,
    rpeSource,
    parsedDuration,
    parsedDistance,
    validAvgHr,
    memo,
    method,
    previewSrpe,
    today,
    hrProfile,
  ]);

  const recentSessions = useMemo(() => {
    return [...sessions]
      .sort((a, b) =>
        b.date === a.date
          ? b.time.localeCompare(a.time)
          : b.date.localeCompare(a.date),
      )
      .slice(0, 8);
  }, [sessions]);

  const handleApplyHrEstimate = () => {
    if (!hrEstimate) return;
    setRpe(hrEstimate.rpe);
    setRpeSource('hr_estimated');
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!date) {
      setError('トレーニング日付を入力してください。');
      return;
    }
    if (!Number.isFinite(rpe) || rpe < 0 || rpe > 10) {
      setError('強度(RPE)は 0〜10 の範囲で入力してください。');
      return;
    }
    if (durationMin.trim() === '' || !Number.isFinite(parsedDuration) || parsedDuration < 0) {
      setError('時間(分)は 0 以上の数値で入力してください。');
      return;
    }
    if (distanceKm.trim() === '' || !Number.isFinite(parsedDistance) || parsedDistance < 0) {
      setError('距離(km)は 0 以上の数値で入力してください。');
      return;
    }
    if (avgHr.trim() !== '' && validAvgHr === undefined) {
      setError('平均心拍数は 30〜230 bpm の数値で入力してください。');
      return;
    }

    const savedDate = date;
    const savedSrpe = calcSessionSrpe(rpe, parsedDuration);

    onSaveSession(
      {
        date,
        time: time || '07:00',
        rpe,
        durationMin: parsedDuration,
        distanceKm: parsedDistance,
        avgHr: validAvgHr,
        rpeSource,
        source: editingSession?.source ?? 'manual',
        externalId: editingSession?.externalId,
        hrZoneMinutes: editingSession?.hrZoneMinutes,
        memo: memo.trim() || undefined,
      },
      editingSession?.id,
    );

    setSavedFeedback({ date: savedDate, srpe: savedSrpe });

    if (!editingSession) {
      if (postSubmitMode === 'prev') {
        setDate(addDays(date, -1));
      } else if (postSubmitMode === 'next') {
        setDate(addDays(date, 1));
      }
      setMemo('');
      setAvgHr('');
      setRpeSource('manual');
    }
  };

  const afterZone = getAcwrZoneMeta(simulation?.afterAcwr ?? null);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Main Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 lg:col-span-7"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {editingSession ? 'トレーニング記録を編集' : 'トレーニングを記録する'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              過去の日時に遡って入力できます。平均心拍数からRPEを自動推定することも可能です。
            </p>
          </div>
          {editingSession && (
            <button
              type="button"
              onClick={onCancelEdit}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <X className="h-3.5 w-3.5" />
              編集キャンセル
            </button>
          )}
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        {savedFeedback && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                <strong>{savedFeedback.date}</strong> の記録（sRPE:{' '}
                <strong className="font-mono-num">{savedFeedback.srpe} AU</strong>）を保存しました。
              </span>
            </div>
            <button
              type="button"
              onClick={() => onGoToDashboard(savedFeedback.date)}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              確認画面で見る
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Date & Time */}
        <div className="mt-5 space-y-3">
          <label className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
            <Calendar className="h-4 w-4 text-slate-500" />
            トレーニング日時（過去日入力対応）
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <span className="mb-1 block text-xs font-medium text-slate-500">日付</span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none"
              />
            </div>
            <div>
              <span className="mb-1 block text-xs font-medium text-slate-500">開始時刻</span>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-400">クイック日付:</span>
            {[
              { label: '今日', offset: 0 },
              { label: '昨日', offset: -1 },
              { label: '2日前', offset: -2 },
              { label: '3日前', offset: -3 },
              { label: '1週間前', offset: -7 },
              { label: '1か月前', offset: -28 },
            ].map((chip) => {
              const targetDate = addDays(today, chip.offset);
              const isSelected = date === targetDate;
              return (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => setDate(targetDate)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                    isSelected
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional Avg HR + Auto RPE Estimate */}
        <div className="mt-6 rounded-xl border border-rose-200/70 bg-rose-50/40 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="avghr-input"
              className="flex items-center gap-1.5 text-xs font-bold text-slate-800"
            >
              <HeartPulse className="h-4 w-4 text-rose-500" />
              平均心拍数（任意 — RPE自動推定 &amp; TRIMP算出）
            </label>
            {hrEstimate && (
              <button
                type="button"
                onClick={handleApplyHrEstimate}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-700"
              >
                <Sparkles className="h-3 w-3" />
                心拍から推定RPE ({hrEstimate.rpe}) を適用
              </button>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <div className="relative w-40">
              <input
                id="avghr-input"
                type="number"
                min={30}
                max={230}
                placeholder="例: 158"
                value={avgHr}
                onChange={(e) => setAvgHr(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-12 pl-3 font-mono-num text-sm font-semibold text-slate-900 focus:border-slate-900 focus:outline-none"
              />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[11px] font-semibold text-slate-400">
                bpm
              </span>
            </div>
            {hrEstimate ? (
              <span className="text-[11px] text-slate-600">
                %HRR: <strong className="font-mono-num">{hrEstimate.hrrPercent}%</strong> → 推定RPE{' '}
                <strong className="font-mono-num text-rose-700">{hrEstimate.rpe}</strong>
                {previewTrimp > 0 && (
                  <> / Banister TRIMP: <strong className="font-mono-num text-rose-700">{previewTrimp}</strong></>
                )}
              </span>
            ) : (
              <span className="text-[11px] text-slate-500">
                心拍数を入力するとRPEの目安とTRIMPを自動計算します
              </span>
            )}
          </div>
        </div>

        {/* RPE Selector */}
        <div className="mt-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
              <Flame className="h-4 w-4 text-orange-500" />
              強度 (RPE: 0〜10)
            </label>
            <div className="flex items-center gap-1.5">
              {rpeSource === 'hr_estimated' && (
                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                  心拍推定
                </span>
              )}
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${rpeInfo.badgeClass}`}
              >
                RPE {rpe} — {rpeInfo.shortLabel}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-11">
            {RPE_SCALE.map((level) => {
              const active = rpe === level.value;
              return (
                <button
                  key={level.value}
                  type="button"
                  onClick={() => {
                    setRpe(level.value);
                    setRpeSource('manual');
                  }}
                  className={`flex flex-col items-center justify-center rounded-xl border py-2 text-sm font-bold transition ${
                    active
                      ? 'border-slate-900 bg-slate-900 text-white shadow-xs ring-2 ring-slate-900/15'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                  title={level.label}
                >
                  <span className="font-mono-num">{level.value}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 pt-1">
            <span className="text-[11px] font-medium text-slate-400">0.5刻み微調整:</span>
            <input
              type="range"
              min={0}
              max={10}
              step={0.5}
              value={rpe}
              onChange={(e) => {
                setRpe(Number(e.target.value));
                setRpeSource('manual');
              }}
              className="h-2 flex-1 cursor-pointer accent-slate-900"
            />
            <span className="w-10 text-right font-mono-num text-sm font-bold text-slate-900">
              {rpe.toFixed(1)}
            </span>
          </div>
        </div>

        {/* Duration & Distance */}
        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="duration-input"
              className="flex items-center gap-1.5 text-sm font-semibold text-slate-800"
            >
              <Clock className="h-4 w-4 text-blue-600" />
              時間 (分)
            </label>
            <div className="relative mt-2">
              <input
                id="duration-input"
                type="number"
                min={0}
                max={1440}
                step={1}
                value={durationMin}
                onChange={(e) => setDurationMin(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-12 pl-3.5 font-mono-num text-base font-semibold text-slate-900 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none"
              />
              <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-xs font-semibold text-slate-400">
                分
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {DURATION_PRESETS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setDurationMin(String(m))}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-mono-num text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  {m}分
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="distance-input"
              className="flex items-center gap-1.5 text-sm font-semibold text-slate-800"
            >
              <Route className="h-4 w-4 text-emerald-600" />
              距離 (km)
            </label>
            <div className="relative mt-2">
              <input
                id="distance-input"
                type="number"
                min={0}
                max={300}
                step={0.1}
                value={distanceKm}
                onChange={(e) => setDistanceKm(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-12 pl-3.5 font-mono-num text-base font-semibold text-slate-900 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none"
              />
              <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-xs font-semibold text-slate-400">
                km
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {DISTANCE_PRESETS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDistanceKm(String(d))}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-mono-num text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  {d}km
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Memo */}
        <div className="mt-6">
          <label
            htmlFor="memo-input"
            className="text-sm font-semibold text-slate-800"
          >
            メニュー・メモ（任意）
          </label>
          <input
            id="memo-input"
            type="text"
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            placeholder="例: 1000m×5、ペース走 10km、朝ジョグ"
            className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {MEMO_PRESETS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setMemo(tag)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                + {tag}
              </button>
            ))}
          </div>
        </div>

        {/* Backfill convenience option */}
        {!editingSession && (
          <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="text-xs font-semibold text-slate-700">
              過去データの連続入力オプション
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {[
                { id: 'stay' as const, label: '登録後、日付をそのまま' },
                { id: 'prev' as const, label: '登録後、前日へ移動（遡る）' },
                { id: 'next' as const, label: '登録後、翌日へ移動（過去から順に）' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPostSubmitMode(opt.id)}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                    postSubmitMode === opt.id
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Submit */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={onGoToImport}
            className="text-xs font-semibold text-slate-600 underline decoration-slate-300 underline-offset-4 hover:text-slate-900"
          >
            1か月分をCSVファイルでまとめてアップロードする →
          </button>

          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-slate-800 active:scale-[0.99]"
          >
            {editingSession ? (
              <>
                <Save className="h-4 w-4" />
                変更を保存
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" />
                トレーニングを登録
              </>
            )}
          </button>
        </div>
      </form>

      {/* Live Preview & Recent Entries Sidebar */}
      <div className="space-y-6 lg:col-span-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
            リアルタイム計算プレビュー
          </div>
          <div className="mt-1 text-sm font-bold text-slate-800">
            {date ? formatJapaneseDate(date) : '日付未選択'}
          </div>

          <div className="mt-4 rounded-xl bg-slate-900 p-4 text-white">
            <div className="text-xs font-medium text-slate-300">
              このセッションの sRPE（RPE × 時間）
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono-num text-3xl font-bold tracking-tight">
                {previewSrpe}
              </span>
              <span className="text-sm font-medium text-slate-400">AU</span>
            </div>
            <div className="mt-2 font-mono-num text-xs text-slate-400">
              {rpe} (RPE) × {Number.isFinite(parsedDuration) ? parsedDuration : 0} 分 ={' '}
              {previewSrpe} AU
              {previewTrimp > 0 && (
                <span className="ml-2 text-rose-300">| TRIMP {previewTrimp}</span>
              )}
            </div>
          </div>

          {simulation && (
            <div className="mt-4 space-y-3">
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
                <div>
                  <div className="text-[11px] font-medium text-slate-500">
                    登録後の当日sRPE合計
                  </div>
                  <div className="font-mono-num text-lg font-bold text-slate-900">
                    {simulation.afterDaySrpe} <span className="text-xs font-normal text-slate-500">AU</span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] font-medium text-slate-500">
                    登録後の予想 ACWR
                  </div>
                  <div className="flex items-center justify-end gap-1.5">
                    {simulation.beforeAcwr !== null && (
                      <>
                        <span className="font-mono-num text-xs text-slate-400">
                          {simulation.beforeAcwr.toFixed(2)}
                        </span>
                        <ArrowRight className="h-3 w-3 text-slate-400" />
                      </>
                    )}
                    <span className={`font-mono-num text-lg font-bold ${afterZone.textClass}`}>
                      {simulation.afterAcwr !== null
                        ? simulation.afterAcwr.toFixed(2)
                        : '—'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">判定ゾーン</span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 font-semibold ${afterZone.badgeClass}`}
                >
                  {afterZone.label}
                </span>
              </div>
              {simulation.historyDays < 28 && (
                <p className="text-[11px] leading-relaxed text-amber-700">
                  ※ この時点の記録期間は <strong>{simulation.historyDays}/28日</strong>{' '}
                  のため参考値です。28日分の過去データを入力すると正確なACWRになります。
                </p>
              )}
            </div>
          )}
        </div>

        {/* Recent Entries Quick List */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">最近の登録履歴</h3>
            <span className="text-xs text-slate-400">全 {sessions.length} 件</span>
          </div>

          {recentSessions.length === 0 ? (
            <p className="mt-4 rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">
              まだ登録がありません。左のフォームから最初の記録を入力してください。
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {recentSessions.map((s) => {
                const srpe = calcSessionSrpe(s.rpe, s.durationMin);
                return (
                  <li
                    key={s.id}
                    className="flex items-center justify-between gap-2 py-2.5 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num font-semibold text-slate-800">
                          {s.date}
                        </span>
                        <span className="font-mono-num text-slate-400">{s.time}</span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono-num font-semibold text-slate-700">
                          RPE {s.rpe}
                        </span>
                        {s.avgHr && (
                          <span className="font-mono-num text-[11px] text-rose-600">
                            {s.avgHr}bpm
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 truncate text-slate-500">
                        {s.durationMin}分 / {s.distanceKm}km /{' '}
                        <strong className="font-mono-num text-slate-700">{srpe} AU</strong>
                        {s.memo ? ` — ${s.memo}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteSession(s.id)}
                      className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                      title="この記録を削除"
                      aria-label={`${s.date}の記録を削除`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
