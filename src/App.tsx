import { useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import type { AcwrMethod, AppTab, LoadMetric, TrainingSession } from './types';
import { computeDailySeries, getTodayDateString } from './lib/metrics';
import { downloadDailyMetricsCsv } from './lib/csv';
import { generateSampleSessions } from './lib/sampleData';
import { generateId, loadSessions, saveSessions } from './lib/storage';
import { Header } from './components/Header';
import { DashboardView } from './components/DashboardView';
import { InputView } from './components/InputView';
import { ImportExportView } from './components/ImportExportView';
import { SeoGuideSection } from './components/SeoGuideSection';

export function App() {
  const [sessions, setSessions] = useState<TrainingSession[]>(() => loadSessions());
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayDateString());
  const [method, setMethod] = useState<AcwrMethod>('ra');
  const [metric, setMetric] = useState<LoadMetric>('srpe');
  const [editingSession, setEditingSession] = useState<TrainingSession | null>(null);
  const [undoToast, setUndoToast] = useState<{
    message: string;
    previousSessions: TrainingSession[];
  } | null>(null);

  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    saveSessions(sessions);
  }, [sessions]);

  const series = useMemo(
    () => computeDailySeries(sessions, selectedDate),
    [sessions, selectedDate],
  );

  const totalHistoryDays = series.length > 0 ? series[series.length - 1].historyDays : 0;

  const showUndoToast = (message: string, previousSessions: TrainingSession[]) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setUndoToast({ message, previousSessions });
    toastTimerRef.current = window.setTimeout(() => {
      setUndoToast(null);
      toastTimerRef.current = null;
    }, 6500);
  };

  const handleUndo = () => {
    if (!undoToast) return;
    setSessions(undoToast.previousSessions);
    setUndoToast(null);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
  };

  const handleSaveSession = (
    data: Omit<TrainingSession, 'id' | 'createdAt'>,
    editingId?: string,
  ) => {
    if (editingId) {
      setSessions((prev) =>
        prev.map((s) => (s.id === editingId ? { ...s, ...data } : s)),
      );
      setEditingSession(null);
    } else {
      const next: TrainingSession = {
        ...data,
        id: generateId(),
        createdAt: new Date().toISOString(),
      };
      setSessions((prev) => [...prev, next]);
    }
    setSelectedDate(data.date);
  };

  const handleDeleteSession = (id: string) => {
    const target = sessions.find((s) => s.id === id);
    if (!target) return;
    const prevSnapshot = sessions;
    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (editingSession?.id === id) {
      setEditingSession(null);
    }
    showUndoToast(`${target.date} ${target.time} の記録を削除しました`, prevSnapshot);
  };

  const handleEditSession = (session: TrainingSession) => {
    setEditingSession(session);
    setActiveTab('input');
  };

  const handleImportSessions = (
    rows: Array<Omit<TrainingSession, 'id' | 'createdAt'>>,
    mode: 'append' | 'replace',
  ) => {
    const createdAt = new Date().toISOString();
    const created: TrainingSession[] = rows.map((r) => ({
      ...r,
      id: generateId(),
      createdAt,
    }));

    const prevSnapshot = sessions;
    if (mode === 'replace') {
      setSessions(created);
    } else {
      setSessions((prev) => [...prev, ...created]);
    }

    if (created.length > 0) {
      const latest = created.reduce(
        (max, s) => (s.date > max ? s.date : max),
        created[0].date,
      );
      setSelectedDate(latest);
    }

    showToastWithUndo(`${created.length} 件の記録を取り込みました`, prevSnapshot);
  };

  const showToastWithUndo = (message: string, previousSessions: TrainingSession[]) => {
    showUndoToast(message, previousSessions);
  };

  const handleLoadSampleData = () => {
    const prevSnapshot = sessions;
    const sample = generateSampleSessions();
    setSessions(sample);
    setSelectedDate(getTodayDateString());
    setActiveTab('dashboard');
    showUndoToast('35日分のサンプルデータを読み込みました', prevSnapshot);
  };

  const handleClearAllData = () => {
    const prevSnapshot = sessions;
    setSessions([]);
    setEditingSession(null);
    showUndoToast('すべてのトレーニング記録を削除しました', prevSnapshot);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Header
        activeTab={activeTab}
        onTabChange={(tab) => {
          if (tab !== 'input') setEditingSession(null);
          setActiveTab(tab);
        }}
        historyDays={totalHistoryDays}
        sessionCount={sessions.length}
      />

      <main className="mx-auto max-w-6xl px-3.5 pt-4 pb-24 sm:px-6 sm:py-8 md:pb-8">
        {activeTab === 'dashboard' && (
          <DashboardView
            sessions={sessions}
            series={series}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            method={method}
            onMethodChange={setMethod}
            metric={metric}
            onMetricChange={setMetric}
            onEditSession={handleEditSession}
            onDeleteSession={handleDeleteSession}
            onGoToInput={() => setActiveTab('input')}
            onGoToImport={() => setActiveTab('data')}
            onLoadSampleData={handleLoadSampleData}
            onExportDailyCsv={() => downloadDailyMetricsCsv(series)}
          />
        )}

        {activeTab === 'input' && (
          <InputView
            sessions={sessions}
            editingSession={editingSession}
            method={method}
            onSaveSession={handleSaveSession}
            onCancelEdit={() => setEditingSession(null)}
            onDeleteSession={handleDeleteSession}
            onGoToDashboard={(date) => {
              setSelectedDate(date);
              setActiveTab('dashboard');
            }}
            onGoToImport={() => setActiveTab('data')}
          />
        )}

        {activeTab === 'data' && (
          <ImportExportView
            sessions={sessions}
            series={series}
            onImportSessions={handleImportSessions}
            onLoadSampleData={handleLoadSampleData}
            onClearAllData={handleClearAllData}
            onGoToDashboard={() => setActiveTab('dashboard')}
          />
        )}
      </main>

      <SeoGuideSection />

      {undoToast && (
        <div className="fixed right-4 bottom-20 z-50 flex items-center gap-3 rounded-2xl bg-slate-900 px-4 py-3 text-xs font-medium text-white shadow-lg sm:right-6 md:bottom-5">
          <span>{undoToast.message}</span>
          <button
            type="button"
            onClick={handleUndo}
            className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 font-bold text-emerald-300 transition hover:bg-white/25"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            元に戻す
          </button>
          <button
            type="button"
            onClick={() => setUndoToast(null)}
            className="text-slate-400 hover:text-white"
            aria-label="閉じる"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}

export default App;
