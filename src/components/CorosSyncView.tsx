import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardCopy,
  HeartPulse,
  Info,
  RefreshCw,
  Terminal,
  Upload,
} from 'lucide-react';
import type { CorosSyncFile, HeartRateProfile, TrainingSession } from '../types';
import {
  convertCorosActivityToSession,
  estimateRpeFromAvgHr,
  parseFlexibleCorosJson,
} from '../lib/heartRate';

interface CorosSyncViewProps {
  hrProfile: HeartRateProfile;
  onUpdateHrProfile: (next: HeartRateProfile, recalculateExisting: boolean) => void;
  sessions: TrainingSession[];
  corosSyncStatus: {
    loading: boolean;
    lastCheckedAt: string | null;
    fileSyncedAt: string | null;
    availableCount: number;
    importedCount: number;
    autoPoll: boolean;
    error: string | null;
  };
  onToggleAutoPoll: (enabled: boolean) => void;
  onSyncFromBridge: () => Promise<void>;
  onImportCorosPayload: (payload: CorosSyncFile) => number;
  onGoToDashboard: () => void;
}

const ANTIGRAVITY_MCP_SNIPPET = `{
  "mcpServers": {
    "coros": {
      "url": "https://mcp.coros.com/mcp"
    }
  }
}`;

const SYNC_COMMAND = 'npm run coros:sync -- --days 35';

const AGENT_PROMPT_EXAMPLE =
  'COROS MCPから直近35日分のアクティビティ（日時・時間・距離・平均心拍・最大心拍・心拍ゾーン）と安静時心拍数を取得して、C:\\Users\\itsuk\\.gemini\\antigravity\\scratch\\acwr-srpe-app\\data\\coros-activities.json に保存して。';

export function CorosSyncView({
  hrProfile,
  onUpdateHrProfile,
  sessions,
  corosSyncStatus,
  onToggleAutoPoll,
  onSyncFromBridge,
  onImportCorosPayload,
  onGoToDashboard,
}: CorosSyncViewProps) {
  const [maxHrInput, setMaxHrInput] = useState(String(hrProfile.maxHr));
  const [restingHrInput, setRestingHrInput] = useState(String(hrProfile.restingHr));
  const [sexInput, setSexInput] = useState<'male' | 'female'>(hrProfile.sex);
  const [profileSaved, setProfileSaved] = useState(false);

  useEffect(() => {
    setMaxHrInput(String(hrProfile.maxHr));
    setRestingHrInput(String(hrProfile.restingHr));
    setSexInput(hrProfile.sex);
  }, [hrProfile.maxHr, hrProfile.restingHr, hrProfile.sex]);

  const [pasteJson, setPasteJson] = useState('');
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [pasteSuccess, setPasteSuccess] = useState<string | null>(null);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const hrEstimatedCount = useMemo(
    () => sessions.filter((s) => s.rpeSource === 'hr_estimated').length,
    [sessions],
  );
  const corosSessionCount = useMemo(
    () => sessions.filter((s) => s.source === 'coros_mcp').length,
    [sessions],
  );

  const draftProfile: HeartRateProfile = useMemo(() => {
    const m = Number(maxHrInput);
    const r = Number(restingHrInput);
    return {
      maxHr: Number.isFinite(m) && m >= 120 && m <= 230 ? Math.round(m) : hrProfile.maxHr,
      restingHr: Number.isFinite(r) && r >= 30 && r <= 110 ? Math.round(r) : hrProfile.restingHr,
      sex: sexInput,
    };
  }, [maxHrInput, restingHrInput, sexInput, hrProfile]);

  // Reference table showing how avg HR maps to estimated RPE under current HR profile
  const hrReferenceRows = useMemo(() => {
    const reserve = Math.max(20, draftProfile.maxHr - draftProfile.restingHr);
    const percents = [0.45, 0.58, 0.70, 0.80, 0.88, 0.94];
    const labels = [
      'Z1 リカバリー',
      'Z2 イージージョグ',
      'Z3 ペース走・テンポ',
      'Z4 閾値走 (LT)',
      'Z5 VO2max インターバル',
      '最大付近・スプリント',
    ];
    return percents.map((p, idx) => {
      const bpm = Math.round(draftProfile.restingHr + reserve * p);
      return {
        zone: labels[idx],
        hrrPct: Math.round(p * 100),
        bpm,
        estRpe: estimateRpeFromAvgHr(bpm, draftProfile),
      };
    });
  }, [draftProfile]);

  const handleSaveProfile = (recalculateExisting: boolean) => {
    onUpdateHrProfile(draftProfile, recalculateExisting);
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 3000);
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handlePasteImport = () => {
    setPasteError(null);
    setPasteSuccess(null);
    if (!pasteJson.trim()) {
      setPasteError('COROS MCP から取得したJSONを貼り付けてください。');
      return;
    }
    try {
      const parsed = parseFlexibleCorosJson(pasteJson);
      if (parsed.activities.length === 0) {
        setPasteError('取り込み可能なアクティビティが見つかりませんでした（日時・時間が必要です）。');
        return;
      }
      const added = onImportCorosPayload(parsed);
      setPasteSuccess(
        `${parsed.activities.length} 件を解析し、新規 ${added} 件を取り込みました（心拍数から推定RPE・TRIMPを自動算出）。`,
      );
      setPasteJson('');
    } catch {
      setPasteError('JSON形式の解析に失敗しました。括弧や構文を確認してください。');
    }
  };

  // Preview sample conversion using current profile
  const samplePreview = useMemo(() => {
    const sampleAct = {
      id: 'preview',
      date: '2026-12-28',
      time: '07:00',
      name: '1000m×5 インターバル',
      durationMin: 55,
      distanceKm: 11.5,
      avgHr: Math.round(draftProfile.restingHr + (draftProfile.maxHr - draftProfile.restingHr) * 0.78),
      hrZoneMinutes: [8, 12, 10, 15, 10] as [number, number, number, number, number],
    };
    return convertCorosActivityToSession(sampleAct, draftProfile);
  }, [draftProfile]);

  return (
    <div className="space-y-6">
      {/* Top Row: COROS Live Sync + HR Profile */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* COROS MCP Live Auto-Sync Card */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 lg:col-span-6">
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                <HeartPulse className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  COROS 公式MCP 自動同期ブリッジ
                </h2>
                <p className="text-xs text-slate-500">
                  心拍数から推定RPE・sRPE・TRIMPを自動算出して更新します
                </p>
              </div>
            </div>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono-num text-[11px] font-semibold text-slate-600">
              COROS記録: {corosSessionCount}件
            </span>
          </div>

          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-slate-700">
                同期ファイル（<code>data/coros-activities.json</code>）
              </span>
              <span className="font-mono-num text-[11px] text-slate-500">
                {corosSyncStatus.fileSyncedAt
                  ? `更新: ${new Date(corosSyncStatus.fileSyncedAt).toLocaleString('ja-JP')}`
                  : '未同期（ファイル未検出）'}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
              <span>
                ファイル内アクティビティ: <strong className="font-mono-num text-slate-900">{corosSyncStatus.availableCount} 件</strong>
              </span>
              <span>
                最終自動反映: <strong className="font-mono-num text-emerald-700">{corosSyncStatus.importedCount} 件追加</strong>
              </span>
            </div>
            {corosSyncStatus.error && (
              <p className="mt-2 text-[11px] font-medium text-amber-700">
                ※ {corosSyncStatus.error}
              </p>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={corosSyncStatus.autoPoll}
                onChange={(e) => onToggleAutoPoll(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-slate-900"
              />
              <span>15秒ごとに自動チェックして反映</span>
            </label>

            <button
              type="button"
              onClick={() => void onSyncFromBridge()}
              disabled={corosSyncStatus.loading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-slate-800 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-4 w-4 ${corosSyncStatus.loading ? 'animate-spin' : ''}`}
              />
              <span>{corosSyncStatus.loading ? 'COROSから取得中...' : 'COROSから最新取得して反映'}</span>
            </button>
          </div>

          {/* Direct JSON paste fallback */}
          <div className="mt-5 border-t border-slate-100 pt-4">
            <label className="text-xs font-bold text-slate-800">
              または COROS MCP の出力JSONを貼り付けて直接取込
            </label>
            <textarea
              rows={3}
              value={pasteJson}
              onChange={(e) => setPasteJson(e.target.value)}
              placeholder='例: {"activities": [{"id": "101", "date": "2026-12-27", "durationMin": 50, "distanceKm": 10.2, "avgHr": 162, "name": "ペース走"}]}'
              className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
            />
            {pasteError && (
              <p className="mt-1.5 text-xs font-medium text-rose-600">{pasteError}</p>
            )}
            {pasteSuccess && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  {pasteSuccess}
                </span>
                <button
                  type="button"
                  onClick={onGoToDashboard}
                  className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                >
                  グラフを見る
                </button>
              </div>
            )}
            <div className="mt-2 flex justify-end">
              <button
                type="button"
                onClick={handlePasteImport}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Upload className="h-3.5 w-3.5" />
                心拍数から推定RPEを算出して取込
              </button>
            </div>
          </div>
        </section>

        {/* Heart Rate Profile Settings */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 lg:col-span-6">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-base font-bold text-slate-900">
              心拍プロフィール設定（推定RPE &amp; TRIMP算出用）
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              COROSにRPEがない場合、心拍予備能（%HRR）と心拍ゾーン滞在時間からRPEを自動推定します。
            </p>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="text-xs font-semibold text-slate-700">
                最大心拍数 (HRmax)
              </label>
              <div className="relative mt-1.5">
                <input
                  type="number"
                  min={120}
                  max={230}
                  value={maxHrInput}
                  onChange={(e) => setMaxHrInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 py-2 pr-12 pl-3 font-mono-num text-sm font-bold text-slate-900 focus:border-slate-900 focus:outline-none"
                />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[11px] text-slate-400">
                  bpm
                </span>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700">
                安静時心拍数 (HRrest)
              </label>
              <div className="relative mt-1.5">
                <input
                  type="number"
                  min={30}
                  max={110}
                  value={restingHrInput}
                  onChange={(e) => setRestingHrInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 py-2 pr-12 pl-3 font-mono-num text-sm font-bold text-slate-900 focus:border-slate-900 focus:outline-none"
                />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[11px] text-slate-400">
                  bpm
                </span>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700">
                TRIMP係数（性別）
              </label>
              <select
                value={sexInput}
                onChange={(e) => setSexInput(e.target.value as 'male' | 'female')}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                <option value="male">男性 (1.92)</option>
                <option value="female">女性 (1.67)</option>
              </select>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleSaveProfile(false)}
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
            >
              心拍設定を保存
            </button>
            {hrEstimatedCount > 0 && (
              <button
                type="button"
                onClick={() => handleSaveProfile(true)}
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
              >
                保存して既存の心拍推定 {hrEstimatedCount} 件を再計算
              </button>
            )}
            {profileSaved && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                保存しました
              </span>
            )}
          </div>

          {/* Live HR -> RPE Reference Table */}
          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
              <span>現在の設定での 心拍数 → 推定RPE 換算目安</span>
              <span className="font-mono-num text-slate-500">
                HRrest {draftProfile.restingHr} / HRmax {draftProfile.maxHr}
              </span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {hrReferenceRows.map((row) => (
                <div
                  key={row.zone}
                  className="rounded-lg border border-slate-200/80 bg-white px-2.5 py-1.5 text-[11px]"
                >
                  <div className="truncate font-semibold text-slate-700">{row.zone}</div>
                  <div className="mt-0.5 flex items-baseline justify-between">
                    <span className="font-mono-num text-slate-500">
                      {row.bpm} bpm ({row.hrrPct}%)
                    </span>
                    <span className="font-mono-num font-bold text-rose-600">
                      RPE {row.estRpe}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-slate-500">
              ※ 心拍ゾーン滞在時間（Z1〜Z5）が取得できた場合はゾーン加重平均を優先します（例: インターバル55分 → 推定RPE{' '}
              <strong className="font-mono-num text-slate-700">{samplePreview.rpe}</strong>）。
            </p>
          </div>
        </section>
      </div>

      {/* COROS Official MCP Setup Guide */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex items-start gap-3 border-b border-slate-100 pb-4">
          <Terminal className="mt-0.5 h-5 w-5 shrink-0 text-slate-700" />
          <div>
            <h2 className="text-base font-bold text-slate-900">
              COROS 公式MCP 接続手順・自動同期スクリプトの使い方
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              COROS公式のセルフサービスMCPエンドポイント（審査不要・OAuth 2.0認証）を使って、2通りの方法で自動更新できます。
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Method 1: CLI Script */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-bold text-white">
                方法 1（おすすめ・自動同期スクリプト）
              </span>
            </div>
            <h3 className="mt-2 text-sm font-bold text-slate-900">
              付属の同期スクリプトでCOROSから直接取得
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              プロジェクト内の <code>scripts/coros-mcp-sync.mjs</code> を実行すると、初回のみブラウザでCOROSログイン（OAuth 2.1 PKCE）が開き、直近35日分のアクティビティと心拍データを取得して{' '}
              <code>data/coros-activities.json</code> へ保存します。Webアプリは自動ポーリングで即座にACWR・sRPEを更新します。
            </p>

            <div className="mt-3 flex items-center justify-between rounded-lg bg-slate-900 px-3.5 py-2.5 font-mono text-xs text-emerald-300">
              <code className="overflow-x-auto">{SYNC_COMMAND}</code>
              <button
                type="button"
                onClick={() => void handleCopy('cmd', SYNC_COMMAND)}
                className="ml-2 shrink-0 rounded-md bg-white/10 p-1.5 text-slate-200 hover:bg-white/20"
                title="コマンドをコピー"
              >
                {copiedKey === 'cmd' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <ClipboardCopy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
            <p className="mt-2 text-[11px] text-slate-500">
              ※ リージョンを変更したい場合は <code>--endpoint https://mcpus.coros.com/mcp</code> 等を指定できます。取得したトークンはローカルの <code>.coros-token.json</code>（Git除外済）に保存されます。
            </p>
          </div>

          {/* Method 2: Antigravity MCP Config */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                方法 2（Antigravity MCP 設定）
              </span>
            </div>
            <h3 className="mt-2 text-sm font-bold text-slate-900">
              Antigravity に COROS 公式MCPサーバーを登録
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              <code>~/.gemini/config/mcp_config.json</code> に以下を追記してAntigravityを再読み込みすると、チャットからCOROSアカウントへ直接OAuth接続できます。
            </p>

            <div className="relative mt-2.5">
              <pre className="overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-slate-100">
                {ANTIGRAVITY_MCP_SNIPPET}
              </pre>
              <button
                type="button"
                onClick={() => void handleCopy('mcp', ANTIGRAVITY_MCP_SNIPPET)}
                className="absolute top-2 right-2 rounded-md bg-white/10 p-1.5 text-slate-200 hover:bg-white/20"
                title="JSONをコピー"
              >
                {copiedKey === 'mcp' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <ClipboardCopy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            <div className="mt-2.5 flex items-start justify-between gap-2 rounded-lg border border-slate-200 bg-white p-2.5 text-[11px] text-slate-600">
              <div>
                <div className="font-bold text-slate-800">接続後のチャット指示の例：</div>
                <div className="mt-0.5">{AGENT_PROMPT_EXAMPLE}</div>
              </div>
              <button
                type="button"
                onClick={() => void handleCopy('prompt', AGENT_PROMPT_EXAMPLE)}
                className="shrink-0 rounded-md border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50"
                title="指示文をコピー"
              >
                {copiedKey === 'prompt' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <ClipboardCopy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-xs text-sky-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
          <div>
            詳しいセットアップ手順・トラブルシューティング・Windowsタスクスケジューラでの定期自動実行方法は、プロジェクト直下の{' '}
            <strong><code>COROS_MCP_SETUP.md</code></strong> にもまとめています。
          </div>
        </div>
      </section>
    </div>
  );
}
