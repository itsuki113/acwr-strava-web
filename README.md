# ACWR & sRPE Tracker（Strava自動連携対応 Webアプリ）

トレーニングの日時・強度（RPE）・時間（分）・距離（km）から **sRPE** と **ACWR（急性:慢性負荷比）** を自動計算・グラフ化・PNG/CSV出力できる公開用Webアプリです。**Strava OAuth 2.0 自動同期**と **Vercel Serverless Functions** に対応しており、GitHub連携でそのまま誰でも使えるWebアプリとして公開できます。

## 主な機能
- **Strava 自動連携（OAuth 2.0 + 暗号化HttpOnly Cookie）**
  - 初回接続時に過去35〜90日分のアクティビティを一括取得（初日から正確なACWRを算出）
  - アプリ起動時・タブ復帰時・設定間隔（5/15/30分）で自動更新
  - Stravaに主観的運動強度（RPE）が未入力の活動は、平均心拍数（%HRmax）・Relative Effort・ペース等から仮推定し、ワンタップで確定可能
  - APIキー取得前でも動作を試せる「デモ同期モード」搭載
- **トレーニング手入力（過去日遡り・連続入力対応）**
  - リアルタイムsRPE・予想ACWRプレビュー付き
- **確認画面 & 経過グラフ**
  - 当日のACWR・sRPE・距離/時間・直近7日間合計
  - ローリング平均（7/28日）と EWMA の切替、sRPE基準 / 距離基準の切替
  - 高解像度 **PNGグラフ出力**・**経過CSV出力**
  - 誤入力の削除（「元に戻す」対応）・編集
- **CSV / JSON ファイルアップロード & バックアップ**
  - UTF-8 / Excel（Shift-JIS）自動判別、テンプレートCSVダウンロード対応

## ローカル起動方法
```bash
npm install
npm run dev
```
ローカルで本番Strava連携をテストする場合は `.env.example` を `.env.local` にコピーして環境変数を設定してください。

## Vercel での一般公開 & Strava API 連携手順

1. **GitHub にリポジトリをプッシュ**
2. **Vercel でデプロイ**
   - [Vercel New Project](https://vercel.com/new) からリポジトリをインポートし、そのまま Deploy します（`api/strava/*` が自動でサーバーレスAPIとしてデプロイされます）。
   - 発行された公開URL（例: `https://acwr-srpe-app.vercel.app`）を控えます。
3. **Strava API アプリを作成**
   - [Strava API Settings](https://www.strava.com/settings/api) を開き、アプリケーションを作成します。
   - **Authorization Callback Domain** に Vercel の公開ドメイン（例: `acwr-srpe-app.vercel.app`）を設定します。
   - 発行された `Client ID` と `Client Secret` を控えます。
4. **Vercel の Environment Variables を設定して Redeploy**
   - `STRAVA_CLIENT_ID`: Strava の Client ID
   - `STRAVA_CLIENT_SECRET`: Strava の Client Secret
   - `SESSION_SECRET`: 32文字以上のランダム文字列（Cookie暗号化用）
5. 公開URLにアクセスし、「Strava連携」タブから接続すれば自動更新が始まります。

> ※ Strava APIは作成直後は1アカウント制限となっています。不特定多数のユーザーにStrava連携を開放する場合は、Strava API設定画面から利用枠拡大（Quota Increase）を申請してください。

## テスト & ビルド
```bash
npm test
npm run build
```
