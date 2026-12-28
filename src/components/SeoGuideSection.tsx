import { BookOpen, HelpCircle, ShieldCheck } from 'lucide-react';

export function SeoGuideSection() {
  return (
    <footer className="mt-12 border-t border-slate-200 bg-white/80">
      <div className="mx-auto max-w-6xl px-4 py-10 pb-28 sm:px-6 md:pb-12">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <article className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <BookOpen className="h-4 w-4 text-emerald-600" />
              <h2>sRPE（セッションRPE）の計算式</h2>
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
              <strong>sRPE = 強度（RPE: 0〜10）× トレーニング時間（分）</strong>
              で算出される内部負荷（単位: AU）です。1日に複数回（朝練・本練など）実施した場合は合算して日別sRPEとし、休息日は 0 AU として計算します。
            </p>
          </article>

          <article className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <ShieldCheck className="h-4 w-4 text-blue-600" />
              <h2>ACWR（急性:慢性負荷比）と安全ゾーン</h2>
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
              直近7日間の<strong>急性負荷</strong>と過去28日間の<strong>慢性負荷</strong>の比率（ローリング平均・EWMA両対応）です。
              <strong>0.80〜1.30</strong> が最適ゾーン（スイートスポット）、<strong>1.31〜1.50</strong> が注意ゾーン、<strong>1.50超</strong> は障害リスクが高まる危険ゾーンの目安とされます。
            </p>
          </article>

          <article className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <HelpCircle className="h-4 w-4 text-amber-600" />
              <h2>初回1か月分の入力・プライバシー</h2>
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
              正確なACWRには28日分のベースラインが必要です。過去日への遡り入力やテンプレートCSVによる一括アップロードをご活用ください。データはすべてお使いのブラウザ（localStorage）に保存され、外部サーバーへ送信されません。
            </p>
          </article>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-5 text-xs text-slate-400">
          <p>
            ACWR &amp; sRPE Tracker — 陸上・ランニング・各種スポーツ向け 無料トレーニング負荷管理Webアプリ
          </p>
          <p>登録不要・無料・ブラウザ完結（PNGグラフ出力 / CSV入出力対応）</p>
        </div>
      </div>
    </footer>
  );
}
