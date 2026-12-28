import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileJson,
  FileSpreadsheet,
  FileUp,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { DailyMetrics, HeartRateProfile, ParsedImportRow, TrainingSession } from '../types';
import {
  decodeFileBuffer,
  downloadBackupJson,
  downloadDailyMetricsCsv,
  downloadSessionsCsv,
  downloadTemplateCsv,
  parseImportText,
} from '../lib/csv';
import { calcSessionSrpe } from '../lib/metrics';

interface ImportExportViewProps {
  sessions: TrainingSession[];
  series: DailyMetrics[];
  hrProfile: HeartRateProfile;
  onImportSessions: (
    rows: Array<Omit<TrainingSession, 'id' | 'createdAt'>>,
    mode: 'append' | 'replace',
  ) => void;
  onLoadSampleData: () => void;
  onClearAllData: () => void;
  onGoToDashboard: () => void;
}

export function ImportExportView({
  sessions,
  series,
  hrProfile,
  onImportSessions,
  onLoadSampleData,
  onClearAllData,
  onGoToDashboard,
}: ImportExportViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsedRows, setParsedRows] = useState<ParsedImportRow[]>([]);
  const [importMode, setImportMode] = useState<'append' | 'replace'>('append');
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const validRows = parsedRows.filter((r) => r.session !== null);
  const nonDuplicateValidRows = validRows.filter((r) => !r.isDuplicate);
  const duplicateRows = validRows.filter((r) => r.isDuplicate);
  const errorRows = parsedRows.filter((r) => r.error);

  const rowsToImport =
    importMode === 'replace' ? validRows : nonDuplicateValidRows;

  const processFile = async (file: File) => {
    setImportSuccess(null);
    setFileName(file.name);
    const buffer = await file.arrayBuffer();
    const text = decodeFileBuffer(buffer);
    const parsed = parseImportText(text, file.name, sessions, hrProfile);
    setParsedRows(parsed);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handleConfirmImport = () => {
    const sessionsToAdd = rowsToImport
      .map((r) => r.session)
      .filter((s): s is Omit<TrainingSession, 'id' | 'createdAt'> => s !== null);

    if (sessionsToAdd.length === 0) return;

    onImportSessions(sessionsToAdd, importMode);
    setImportSuccess(
      `${sessionsToAdd.length} 件のトレーニング記録を${
        importMode === 'replace' ? '置き換えて' : '追加して'
      }取り込みました。`,
    );
    setParsedRows([]);
    setFileName(null);
  };

  return (
    <div className="space-y-6">
      {/* File Upload Section */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              過去データのファイルアップロード（CSV / JSON）
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              初回利用時に1か月（28日）分以上のトレーニング記録をまとめて取り込むことで、初日から正確なACWRを算出できます。
              UTF-8 および Excel保存の Shift-JIS CSV に対応しています。
            </p>
          </div>
          <button
            type="button"
            onClick={downloadTemplateCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <Download className="h-4 w-4 text-emerald-600" />
            <span>CSVテンプレートを取得</span>
          </button>
        </div>

        {/* Supported format helper */}
        <div className="mt-4 rounded-xl bg-slate-50 p-4 text-xs text-slate-600">
          <div className="font-semibold text-slate-800">対応CSVフォーマット例：</div>
          <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-slate-100">
{`日時,強度(RPE),時間(分),距離(km),メモ
2026-12-01 07:00,4,45,8.5,イージージョグ
2026-12-02 17:30,7,60,12.0,ペース走 10km`}
          </pre>
          <p className="mt-2 text-[11px] text-slate-500">
            ※ 「日付」と「時刻」が別列のCSV（例: <code>日付,時刻,RPE,時間,距離</code>）や英語ヘッダー（<code>date,rpe,duration,distance</code>）も自動認識します。
          </p>
        </div>

        {/* Drag & Drop Zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`mt-4 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition ${
            isDragging
              ? 'border-slate-900 bg-slate-100'
              : 'border-slate-300 bg-slate-50/50 hover:border-slate-400 hover:bg-slate-50'
          }`}
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white shadow-xs">
            <FileUp className="h-6 w-6 text-slate-700" />
          </div>
          <p className="mt-3 text-sm font-bold text-slate-800">
            CSV または JSON ファイルをドラッグ＆ドロップ
          </p>
          <p className="mt-1 text-xs text-slate-500">
            またはクリックしてファイルを選択してください
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.json,.txt,text/csv,application/json"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        {importSuccess && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{importSuccess}</span>
            </div>
            <button
              type="button"
              onClick={onGoToDashboard}
              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              確認画面・グラフを見る
            </button>
          </div>
        )}

        {/* Import Preview */}
        {parsedRows.length > 0 && (
          <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-slate-900">
                  取込プレビュー: {fileName}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-3 text-xs">
                  <span className="font-semibold text-emerald-700">
                    有効: {validRows.length} 件
                  </span>
                  {duplicateRows.length > 0 && (
                    <span className="font-semibold text-amber-700">
                      既存と重複: {duplicateRows.length} 件
                    </span>
                  )}
                  {errorRows.length > 0 && (
                    <span className="font-semibold text-rose-700">
                      エラー: {errorRows.length} 件
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={importMode}
                  onChange={(e) => setImportMode(e.target.value as 'append' | 'replace')}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800"
                >
                  <option value="append">既存データに追加（重複スキップ）</option>
                  <option value="replace">既存データをすべて置換</option>
                </select>
                <button
                  type="button"
                  onClick={handleConfirmImport}
                  disabled={rowsToImport.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Upload className="h-4 w-4" />
                  <span>{rowsToImport.length} 件を取り込む</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setParsedRows([]);
                    setFileName(null);
                  }}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  キャンセル
                </button>
              </div>
            </div>

            <div className="mt-3 max-h-64 overflow-auto">
              <table className="w-full min-w-[580px] text-left text-xs">
                <thead className="sticky top-0 bg-slate-50">
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="px-2 py-2 font-semibold">行</th>
                    <th className="px-2 py-2 font-semibold">状態</th>
                    <th className="px-2 py-2 font-semibold">日時</th>
                    <th className="px-2 py-2 text-right font-semibold">RPE</th>
                    <th className="px-2 py-2 text-right font-semibold">時間</th>
                    <th className="px-2 py-2 text-right font-semibold">距離</th>
                    <th className="px-2 py-2 text-right font-semibold">sRPE</th>
                    <th className="px-2 py-2 font-semibold">メモ / エラー詳細</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {parsedRows.slice(0, 100).map((row) => (
                    <tr key={row.rowNumber}>
                      <td className="px-2 py-2 font-mono-num text-slate-400">
                        {row.rowNumber}
                      </td>
                      <td className="px-2 py-2">
                        {row.error ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                            <AlertCircle className="h-3 w-3" />
                            エラー
                          </span>
                        ) : row.isDuplicate && importMode === 'append' ? (
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                            重複スキップ
                          </span>
                        ) : (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                            取込対象
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-2 font-mono-num text-slate-800">
                        {row.session ? `${row.session.date} ${row.session.time}` : '—'}
                      </td>
                      <td className="px-2 py-2 text-right font-mono-num">
                        {row.session ? row.session.rpe : '—'}
                      </td>
                      <td className="px-2 py-2 text-right font-mono-num">
                        {row.session ? `${row.session.durationMin}分` : '—'}
                      </td>
                      <td className="px-2 py-2 text-right font-mono-num">
                        {row.session ? `${row.session.distanceKm}km` : '—'}
                      </td>
                      <td className="px-2 py-2 text-right font-mono-num font-semibold">
                        {row.session
                          ? calcSessionSrpe(row.session.rpe, row.session.durationMin)
                          : '—'}
                      </td>
                      <td className="px-2 py-2 text-slate-600">
                        {row.error ? (
                          <span className="text-rose-600">{row.error}</span>
                        ) : (
                          row.session?.memo || '—'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {parsedRows.length > 100 && (
                <p className="mt-2 text-center text-[11px] text-slate-400">
                  ※ 最初の100行を表示しています（全 {parsedRows.length} 行を取り込みます）
                </p>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Export & Backup Section */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="text-base font-bold text-slate-900">データ出力・バックアップ</h3>
          <p className="mt-1 text-xs text-slate-500">
            記録データはブラウザに自動保存されます。Excelでの分析や端末移行用にいつでも出力できます。
          </p>

          <div className="mt-4 space-y-2.5">
            <button
              type="button"
              onClick={() => downloadDailyMetricsCsv(series)}
              disabled={series.length === 0}
              className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-left transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <div className="flex items-center gap-3">
                <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    日別 ACWR・sRPE 経過をCSV出力
                  </div>
                  <div className="text-[11px] text-slate-500">
                    急性負荷・慢性負荷・RA/EWMAのACWR推移一覧
                  </div>
                </div>
              </div>
              <Download className="h-4 w-4 text-slate-400" />
            </button>

            <button
              type="button"
              onClick={() => downloadSessionsCsv(sessions)}
              disabled={sessions.length === 0}
              className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-left transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <div className="flex items-center gap-3">
                <FileSpreadsheet className="h-5 w-5 text-blue-600" />
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    全トレーニング記録をCSV出力
                  </div>
                  <div className="text-[11px] text-slate-500">
                    全 {sessions.length} セッションの元データ（再アップロード可能）
                  </div>
                </div>
              </div>
              <Download className="h-4 w-4 text-slate-400" />
            </button>

            <button
              type="button"
              onClick={() => downloadBackupJson(sessions)}
              disabled={sessions.length === 0}
              className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-left transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <div className="flex items-center gap-3">
                <FileJson className="h-5 w-5 text-slate-700" />
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    JSONバックアップを保存
                  </div>
                  <div className="text-[11px] text-slate-500">
                    全データの完全バックアップファイル
                  </div>
                </div>
              </div>
              <Download className="h-4 w-4 text-slate-400" />
            </button>
          </div>
        </section>

        {/* Sample Data & Reset */}
        <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div>
            <h3 className="text-base font-bold text-slate-900">テストデータ・初期化</h3>
            <p className="mt-1 text-xs text-slate-500">
              アプリの動作確認用に35日分のサンプル記録を読み込んだり、すべての記録をリセットできます。
            </p>

            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-emerald-950">
                    サンプルデータ（35日分）を読み込む
                  </div>
                  <div className="mt-0.5 text-[11px] text-emerald-800">
                    1か月以上のランナー記録を生成し、ACWRグラフをすぐ確認できます。
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onLoadSampleData}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  <Sparkles className="h-4 w-4" />
                  読込
                </button>
              </div>
            </div>
          </div>

          <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-rose-900">全データを削除</div>
                <div className="mt-0.5 text-[11px] text-rose-700">
                  現在保存されている {sessions.length} 件の記録をすべて消去します。
                </div>
              </div>
              {!confirmClear ? (
                <button
                  type="button"
                  disabled={sessions.length === 0}
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-white px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Trash2 className="h-4 w-4" />
                  リセット
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClearAllData();
                      setConfirmClear(false);
                    }}
                    className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
                  >
                    本当に削除する
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600"
                  >
                    中止
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
