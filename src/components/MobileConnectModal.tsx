import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, ClipboardCopy, Globe, RefreshCw, Smartphone, Wifi, X } from 'lucide-react';

interface MobileConnectModalProps {
  open: boolean;
  onClose: () => void;
}

interface NetworkInfo {
  port: number;
  ips: string[];
  urls: string[];
}

const FALLBACK_PUBLIC_URL = 'https://itsuki113.github.io/acwr-srpe-app/';

function getPublicUrl(): string {
  if (typeof window !== 'undefined') {
    const { protocol, hostname, origin } = window.location;
    if (protocol === 'https:' && hostname !== 'localhost' && hostname !== '127.0.0.1') {
      return origin;
    }
  }
  return FALLBACK_PUBLIC_URL;
}

export function MobileConnectModal({ open, onClose }: MobileConnectModalProps) {
  const [mode, setMode] = useState<'cloud' | 'lan'>('cloud');
  const [info, setInfo] = useState<NetworkInfo | null>(null);
  const [lanUrl, setLanUrl] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const selectedUrl = mode === 'cloud' ? getPublicUrl() : lanUrl || window.location.origin;

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    fetch('/api/network-info', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: NetworkInfo | null) => {
        if (data && Array.isArray(data.urls) && data.urls.length > 0) {
          setInfo(data);
          setLanUrl(data.urls[0]);
        } else {
          setLanUrl(window.location.origin);
        }
      })
      .catch(() => {
        setLanUrl(window.location.origin);
      })
      .finally(() => setLoading(false));
  }, [open]);

  useEffect(() => {
    if (!open || !selectedUrl) {
      setQrDataUrl(null);
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(selectedUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [open, selectedUrl]);

  if (!open) return null;

  const handleCopy = async () => {
    if (!selectedUrl) return;
    try {
      await navigator.clipboard.writeText(selectedUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-emerald-400">
              <Smartphone className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">スマートフォンで開く</h2>
              <p className="text-xs text-slate-500">
                外出先（4G/5G）でも自宅Wi-Fiでも確認できます
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="閉じる"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setMode('cloud')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
              mode === 'cloud'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Globe className="h-3.5 w-3.5 text-emerald-600" />
            外出先（4G/5G・PC閉OK）
          </button>
          <button
            type="button"
            onClick={() => setMode('lan')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
              mode === 'lan'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Wifi className="h-3.5 w-3.5 text-blue-600" />
            自宅Wi-Fi（ローカル）
          </button>
        </div>

        {/* QR Code Display */}
        <div className="mt-4 flex flex-col items-center rounded-2xl border border-slate-200 bg-slate-50 p-5">
          {loading && mode === 'lan' ? (
            <div className="flex h-52 w-52 items-center justify-center">
              <RefreshCw className="h-6 w-6 animate-spin text-slate-400" />
            </div>
          ) : qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt="スマートフォン接続用QRコード"
              className="h-52 w-52 rounded-xl border border-slate-200 bg-white p-2 shadow-xs"
            />
          ) : (
            <div className="flex h-52 w-52 items-center justify-center text-xs text-slate-400">
              QRコードを生成できませんでした
            </div>
          )}

          {mode === 'lan' && info && info.urls.length > 1 && (
            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              {info.urls.map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => setLanUrl(u)}
                  className={`rounded-lg border px-2 py-1 font-mono text-[11px] font-semibold ${
                    lanUrl === u
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  {u}
                </button>
              ))}
            </div>
          )}

          <div className="mt-3 flex w-full items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
            <code className="flex-1 truncate font-mono text-xs font-semibold text-slate-800">
              {selectedUrl}
            </code>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  コピー済
                </>
              ) : (
                <>
                  <ClipboardCopy className="h-3.5 w-3.5" />
                  コピー
                </>
              )}
            </button>
          </div>
        </div>

        {/* Instructions */}
        <div className="mt-4 space-y-2 rounded-xl bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-600">
          {mode === 'cloud' ? (
            <>
              <div className="flex items-start gap-2">
                <Globe className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div>
                  <strong className="text-slate-800">外出先（4G/5G）・PC電源OFFでも閲覧可能：</strong>
                  初回のみ合言葉（パスコード）を入力すると暗号化データが復号され、以後は自動で最新ACWR・sRPEが表示されます。
                </div>
              </div>
              <div className="pl-6">
                <strong className="text-slate-800">ホーム画面に追加：</strong>
                iPhone（Safari）の共有→「ホーム画面に追加」、Android（Chrome）のメニュー→「ホーム画面に追加」でアプリのように起動できます。
              </div>
            </>
          ) : (
            <>
              <div className="flex items-start gap-2">
                <Wifi className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                <div>
                  <strong className="text-slate-800">同じWi-Fiに接続：</strong>
                  PCと同じWi-Fiに繋いだスマホから開くと、PCと双方向で即座にデータ共有されます。
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
