import { useState } from 'react';
import { Check, CheckCheck, Heart, Sparkles } from 'lucide-react';
import type { TrainingSession } from '../types';
import { calcSessionSrpe } from '../lib/metrics';
import { formatSportTypeJa } from '../lib/strava';

interface PendingRpeCardProps {
  sessions: TrainingSession[];
  onConfirmRpe: (sessionId: string, rpe: number) => void;
  onConfirmAll: () => void;
}

export function PendingRpeCard({
  sessions,
  onConfirmRpe,
  onConfirmAll,
}: PendingRpeCardProps) {
  const [expanded, setExpanded] = useState(false);

  const pending = sessions
    .filter((s) => s.rpeNeedsConfirm)
    .sort((a, b) =>
      b.date === a.date ? b.time.localeCompare(a.time) : b.date.localeCompare(a.date),
    );

  if (pending.length === 0) return null;

  const visible = expanded ? pending : pending.slice(0, 4);

  return (
    <section className="rounded-2xl border border-orange-200 bg-gradient-to-br from-orange-50/90 to-amber-50/50 p-4 shadow-xs sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-orange-500 text-white shadow-xs">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Strava同期済・RPE仮推定の確認（{pending.length}件）
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">
              Stravaで強度未入力の活動は心拍数等から仮推定しています。実際の体感強度（1〜10）をワンタップで確定できます。
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onConfirmAll}
          className="inline-flex items-center gap-1.5 rounded-xl border border-orange-300 bg-white px-3 py-1.5 text-xs font-semibold text-orange-900 transition hover:bg-orange-100/70"
        >
          <CheckCheck className="h-3.5 w-3.5 text-orange-600" />
          <span>すべて仮推定値で確定</span>
        </button>
      </div>

      <div className="mt-4 space-y-2.5">
        {visible.map((s) => {
          const currentSrpe = calcSessionSrpe(s.rpe, s.durationMin);
          return (
            <div
              key={s.id}
              className="rounded-xl border border-orange-200/80 bg-white p-3.5 shadow-2xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono-num font-bold text-slate-900">
                    {s.date}
                  </span>
                  <span className="font-mono-num text-slate-400">{s.time}</span>
                  <span className="rounded-md bg-orange-100 px-1.5 py-0.5 text-[11px] font-bold text-orange-800">
                    {formatSportTypeJa(s.sportType)}
                  </span>
                  <span className="font-semibold text-slate-800">
                    {s.memo || 'Strava Activity'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 font-mono-num text-xs text-slate-600">
                  <span>{s.distanceKm.toFixed(1)} km</span>
                  <span>{s.durationMin} 分</span>
                  {s.avgHr && (
                    <span className="inline-flex items-center gap-1 text-rose-600">
                      <Heart className="h-3 w-3 fill-rose-500" />
                      {s.avgHr} bpm
                    </span>
                  )}
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-bold text-slate-800">
                    仮 sRPE {currentSrpe}
                  </span>
                </div>
              </div>

              {s.rpeEstimateReason && (
                <div className="mt-1.5 text-[11px] text-amber-800">
                  仮推定根拠: {s.rpeEstimateReason}（現在 RPE {s.rpe}）
                </div>
              )}

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => {
                    const isEstimated = Math.round(s.rpe) === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => onConfirmRpe(s.id, val)}
                        className={`h-7 w-7 rounded-lg border font-mono-num text-xs font-bold transition ${
                          isEstimated
                            ? 'border-orange-500 bg-orange-500 text-white hover:bg-orange-600'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-900 hover:bg-slate-900 hover:text-white'
                        }`}
                        title={`RPE ${val} で確定`}
                      >
                        {val}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => onConfirmRpe(s.id, s.rpe)}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800"
                >
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span>RPE {s.rpe} で確定</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {pending.length > 4 && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-3 text-xs font-semibold text-orange-800 hover:underline"
        >
          {expanded
            ? '折りたたむ'
            : `残り ${pending.length - 4} 件も表示する`}
        </button>
      )}
    </section>
  );
}
