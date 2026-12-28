import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  Filler,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
  type ChartConfiguration,
  type Plugin,
} from 'chart.js';
import { Download, FileSpreadsheet, Image as ImageIcon } from 'lucide-react';
import type { AcwrMethod, ChartRange, DailyMetrics, LoadMetric } from '../types';
import {
  formatShortDate,
  getAcwrValue,
  getAcwrZoneMeta,
} from '../lib/metrics';

Chart.register(
  BarController,
  LineController,
  BarElement,
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
  Filler,
);

interface AcwrChartProps {
  series: DailyMetrics[];
  selectedDate: string;
  onSelectDate: (date: string) => void;
  method: AcwrMethod;
  onMethodChange: (m: AcwrMethod) => void;
  metric: LoadMetric;
  onMetricChange: (m: LoadMetric) => void;
  onExportCsv: () => void;
}

const RANGES: Array<{ value: ChartRange; label: string }> = [
  { value: 14, label: '14日' },
  { value: 30, label: '30日' },
  { value: 60, label: '60日' },
  { value: 90, label: '90日' },
  { value: 'all', label: '全期間' },
];

function getMetricMeta(metric: LoadMetric): { barLabel: string; axisTitle: string; exportLabel: string } {
  if (metric === 'srpe') {
    return { barLabel: '日別 sRPE (AU)', axisTitle: '日別 sRPE (AU)', exportLabel: 'sRPE (AU)' };
  }
  if (metric === 'trimp') {
    return { barLabel: '日別 TRIMP (心拍負荷)', axisTitle: '日別 TRIMP', exportLabel: 'TRIMP (心拍負荷)' };
  }
  return { barLabel: '日別 距離 (km)', axisTitle: '日別 距離 (km)', exportLabel: '走行距離 (km)' };
}

export function AcwrChart({
  series,
  selectedDate,
  onSelectDate,
  method,
  onMethodChange,
  metric,
  onMetricChange,
  onExportCsv,
}: AcwrChartProps) {
  const [range, setRange] = useState<ChartRange>(30);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  const visibleSeries = useMemo(() => {
    if (series.length === 0) return [];
    if (range === 'all') return series;

    const selIdx = series.findIndex((d) => d.date === selectedDate);
    if (selIdx === -1) {
      return series.slice(-range);
    }
    const endIdx = Math.min(series.length - 1, Math.max(selIdx + 3, series.length - 1));
    const effectiveEnd = selIdx < series.length - range ? selIdx : endIdx;
    const startIdx = Math.max(0, effectiveEnd - range + 1);
    return series.slice(startIdx, effectiveEnd + 1);
  }, [series, range, selectedDate]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (chartRef.current) {
      chartRef.current.destroy();
      chartRef.current = null;
    }

    if (visibleSeries.length === 0) return;

    const metricMeta = getMetricMeta(metric);
    const labels = visibleSeries.map((d) => formatShortDate(d.date));
    const loadData = visibleSeries.map((d) =>
      metric === 'srpe' ? d.totalSrpe : metric === 'trimp' ? d.totalTrimp : d.totalDistanceKm,
    );
    const acwrData = visibleSeries.map((d) => getAcwrValue(d, method, metric));
    const pointColors = acwrData.map((v) => getAcwrZoneMeta(v).pointColor);

    const maxAcwr = acwrData.reduce<number>(
      (acc, v) => (v !== null && v > acc ? v : acc),
      1.8,
    );
    const yAcwrMax = Math.max(2.0, Math.ceil((maxAcwr + 0.2) * 5) / 5);

    const selectedIndex = visibleSeries.findIndex((d) => d.date === selectedDate);

    const acwrBandsPlugin: Plugin = {
      id: 'acwrBands',
      beforeDraw(chart) {
        const { ctx, chartArea, scales } = chart;
        if (!chartArea || !scales.yAcwr) return;
        const yScale = scales.yAcwr;
        const { left, right, top, bottom } = chartArea;

        ctx.save();

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, chart.width, chart.height);

        const y08 = Math.min(bottom, Math.max(top, yScale.getPixelForValue(0.8)));
        const y13 = Math.min(bottom, Math.max(top, yScale.getPixelForValue(1.3)));
        const y15 = Math.min(bottom, Math.max(top, yScale.getPixelForValue(1.5)));

        if (y15 > top) {
          ctx.fillStyle = 'rgba(244, 63, 94, 0.08)';
          ctx.fillRect(left, top, right - left, y15 - top);
        }
        if (y13 > y15) {
          ctx.fillStyle = 'rgba(245, 158, 11, 0.09)';
          ctx.fillRect(left, y15, right - left, y13 - y15);
        }
        if (y08 > y13) {
          ctx.fillStyle = 'rgba(16, 185, 129, 0.09)';
          ctx.fillRect(left, y13, right - left, y08 - y13);
        }

        const drawThreshold = (val: number, color: string) => {
          const y = yScale.getPixelForValue(val);
          if (y < top || y > bottom) return;
          ctx.beginPath();
          ctx.setLineDash([4, 4]);
          ctx.strokeStyle = color;
          ctx.lineWidth = 1;
          ctx.moveTo(left, y);
          ctx.lineTo(right, y);
          ctx.stroke();
          ctx.setLineDash([]);
        };

        drawThreshold(0.8, 'rgba(2, 132, 199, 0.45)');
        drawThreshold(1.3, 'rgba(5, 150, 105, 0.5)');
        drawThreshold(1.5, 'rgba(225, 29, 72, 0.55)');

        if (selectedIndex >= 0 && scales.x) {
          const x = scales.x.getPixelForValue(selectedIndex);
          ctx.beginPath();
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
          ctx.lineWidth = 2;
          ctx.moveTo(x, top);
          ctx.lineTo(x, bottom);
          ctx.stroke();
        }

        ctx.restore();
      },
    };

    const barAccent = metric === 'trimp' ? 'rgba(225, 29, 72, 0.62)' : 'rgba(37, 99, 235, 0.65)';
    const barBorderAccent = metric === 'trimp' ? '#be123c' : '#1d4ed8';

    const config: ChartConfiguration = {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            type: 'line',
            label: `ACWR (${method === 'ra' ? '7/28日平均' : 'EWMA'})`,
            data: acwrData,
            yAxisID: 'yAcwr',
            borderColor: '#0f172a',
            borderWidth: 2.5,
            tension: 0.25,
            spanGaps: true,
            pointRadius: visibleSeries.length > 50 ? 2.5 : 4,
            pointHoverRadius: 6,
            pointBackgroundColor: pointColors,
            pointBorderColor: '#ffffff',
            pointBorderWidth: 1.5,
            order: 1,
          },
          {
            type: 'bar',
            label: metricMeta.barLabel,
            data: loadData,
            yAxisID: 'yLoad',
            backgroundColor: visibleSeries.map((d) =>
              d.date === selectedDate ? barAccent : 'rgba(148, 163, 184, 0.45)',
            ),
            hoverBackgroundColor: barAccent,
            borderColor: visibleSeries.map((d) =>
              d.date === selectedDate ? barBorderAccent : 'rgba(100, 116, 139, 0.55)',
            ),
            borderWidth: 1,
            borderRadius: 4,
            maxBarThickness: 28,
            order: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: {
          mode: 'index',
          intersect: false,
        },
        onClick: (_event, elements) => {
          if (elements.length > 0) {
            const idx = elements[0].index;
            const clicked = visibleSeries[idx];
            if (clicked) {
              onSelectDate(clicked.date);
            }
          }
        },
        plugins: {
          legend: {
            position: 'top',
            align: 'end',
            labels: {
              usePointStyle: true,
              boxWidth: 8,
              color: '#334155',
              font: { size: 12, family: "'Inter', 'Noto Sans JP', sans-serif" },
            },
          },
          tooltip: {
            backgroundColor: 'rgba(15, 23, 42, 0.94)',
            titleColor: '#f8fafc',
            bodyColor: '#e2e8f0',
            padding: 12,
            cornerRadius: 10,
            callbacks: {
              title: (items) => {
                const idx = items[0]?.dataIndex;
                if (idx === undefined) return '';
                const d = visibleSeries[idx];
                return `${d.date}（蓄積 ${d.historyDays}日目${d.isSufficientHistory ? '' : '・参考値'}）`;
              },
              afterBody: (items) => {
                const idx = items[0]?.dataIndex;
                if (idx === undefined) return '';
                const d = visibleSeries[idx];
                const acwr = getAcwrValue(d, method, metric);
                const meta = getAcwrZoneMeta(acwr);
                const lines = [
                  `判定: ${meta.label}`,
                  `sRPE: ${d.totalSrpe} AU / TRIMP: ${d.totalTrimp}`,
                  `距離: ${d.totalDistanceKm} km / 時間: ${d.totalDurationMin} 分`,
                ];
                if (d.avgHr !== null) {
                  lines.push(`平均心拍: ${d.avgHr} bpm`);
                }
                if (d.avgRpe !== null) {
                  lines.push(`平均RPE: ${d.avgRpe}`);
                }
                return lines;
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: {
              color: '#64748b',
              maxRotation: 0,
              autoSkip: true,
              maxTicksLimit: 12,
              font: { size: 11 },
            },
          },
          yLoad: {
            type: 'linear',
            position: 'left',
            beginAtZero: true,
            title: {
              display: true,
              text: metricMeta.axisTitle,
              color: '#475569',
              font: { size: 11, weight: 'bold' },
            },
            grid: {
              color: 'rgba(226, 232, 240, 0.7)',
            },
            ticks: {
              color: '#64748b',
              font: { size: 11 },
            },
          },
          yAcwr: {
            type: 'linear',
            position: 'right',
            min: 0,
            max: yAcwrMax,
            title: {
              display: true,
              text: 'ACWR',
              color: '#0f172a',
              font: { size: 11, weight: 'bold' },
            },
            grid: {
              drawOnChartArea: false,
            },
            ticks: {
              color: '#0f172a',
              stepSize: 0.2,
              font: { size: 11 },
            },
          },
        },
      },
      plugins: [acwrBandsPlugin],
    };

    chartRef.current = new Chart(canvas, config);

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [visibleSeries, method, metric, selectedDate, onSelectDate]);

  const handleExportPng = () => {
    const sourceCanvas = canvasRef.current;
    if (!sourceCanvas || visibleSeries.length === 0) return;

    const padding = 36;
    const headerHeight = 76;
    const footerHeight = 44;
    const width = Math.max(sourceCanvas.width, 1200);
    const scale = width / sourceCanvas.width;
    const chartHeight = Math.round(sourceCanvas.height * scale);

    const out = document.createElement('canvas');
    out.width = width + padding * 2;
    out.height = headerHeight + chartHeight + footerHeight + padding * 2;
    const ctx = out.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, out.width, out.height);

    const firstDate = visibleSeries[0].date;
    const lastDate = visibleSeries[visibleSeries.length - 1].date;
    const methodLabel = method === 'ra' ? 'ローリング平均 (7日/28日)' : 'EWMA (指数加重移動平均)';
    const metricLabel = getMetricMeta(metric).exportLabel;

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 28px "Inter", "Noto Sans JP", sans-serif';
    ctx.fillText('ACWR & sRPE / TRIMP 経過グラフ', padding, padding + 30);

    ctx.fillStyle = '#475569';
    ctx.font = '16px "Inter", "Noto Sans JP", sans-serif';
    ctx.fillText(
      `対象期間: ${firstDate} 〜 ${lastDate}　|　算出方式: ${methodLabel}　|　指標: ${metricLabel}`,
      padding,
      padding + 60,
    );

    ctx.drawImage(sourceCanvas, padding, padding + headerHeight, width, chartHeight);

    const footerY = padding + headerHeight + chartHeight + 30;
    const legends = [
      { color: '#0284c7', text: '< 0.80 低負荷' },
      { color: '#059669', text: '0.80 – 1.30 最適ゾーン' },
      { color: '#d97706', text: '1.31 – 1.50 注意ゾーン' },
      { color: '#e11d48', text: '> 1.50 危険ゾーン' },
    ];
    let x = padding;
    ctx.font = '15px "Inter", "Noto Sans JP", sans-serif';
    for (const item of legends) {
      ctx.fillStyle = item.color;
      ctx.beginPath();
      ctx.arc(x + 6, footerY - 5, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#334155';
      ctx.fillText(item.text, x + 18, footerY);
      x += ctx.measureText(item.text).width + 44;
    }

    const url = out.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `acwr_${metric}_graph_${lastDate}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    setExportMessage(`グラフ画像 (acwr_${metric}_graph_${lastDate}.png) を保存しました`);
    setTimeout(() => setExportMessage(null), 3500);
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 sm:text-lg">
            ACWR・sRPE / TRIMP 経過グラフ
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            グラフ上の日付をクリックすると、その日の詳細を確認できます
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportPng}
            disabled={visibleSeries.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ImageIcon className="h-4 w-4" />
            <span>グラフをPNG出力</span>
          </button>
          <button
            type="button"
            onClick={onExportCsv}
            disabled={series.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            <span>経過CSV出力</span>
          </button>
        </div>
      </div>

      {/* Controls */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
            {RANGES.map((r) => (
              <button
                key={String(r.value)}
                type="button"
                onClick={() => setRange(r.value)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  range === r.value
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => onMethodChange('ra')}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                method === 'ra'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ローリング平均(7/28日)
            </button>
            <button
              type="button"
              onClick={() => onMethodChange('ewma')}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                method === 'ewma'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              EWMA
            </button>
          </div>

          <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => onMetricChange('srpe')}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                metric === 'srpe'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              sRPE基準
            </button>
            <button
              type="button"
              onClick={() => onMetricChange('trimp')}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                metric === 'trimp'
                  ? 'bg-white text-rose-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              TRIMP基準(心拍)
            </button>
            <button
              type="button"
              onClick={() => onMetricChange('distance')}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                metric === 'distance'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              距離基準(km)
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-600">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
            &lt;0.8 低負荷
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            0.8–1.3 最適
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            1.3–1.5 注意
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
            &gt;1.5 危険
          </span>
        </div>
      </div>

      {exportMessage && (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800">
          <Download className="h-4 w-4 shrink-0" />
          <span>{exportMessage}</span>
        </div>
      )}

      <div className="relative mt-4 h-[270px] w-full sm:h-[380px]">
        <canvas ref={canvasRef} />
      </div>
    </section>
  );
}
