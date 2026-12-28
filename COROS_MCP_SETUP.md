# COROS 公式MCP 連携・自動更新ガイド

本アプリ（ACWR & sRPE Tracker）は、**COROS公式のセルフサービスMCPエンドポイント（OAuth 2.0/2.1認証・申請不要）**からアクティビティと心拍データを取得し、RPEの代わりに**心拍数（%HRR・心拍ゾーン）から推定RPE・sRPE・Banister TRIMPを自動算出してACWRを更新**できます。

---

## 仕組みの全体像

```text
[COROS アプリ / ウォッチ]
         │ (自動同期)
         ▼
[COROS 公式 MCP サーバー]  (https://mcp.coros.com/mcp)
         │
         ├── 方法1: 付属スクリプト `npm run coros:sync` (OAuth 2.1 PKCE)
         └── 方法2: Antigravity に COROS MCP を登録して取得
         │
         ▼
[data/coros-activities.json]  ← ローカル保存（Git管理外）
         │
         ▼ (Vite APIブリッジ /api/coros-activities が15秒ごとに自動検知)
[ACWR & sRPE Tracker Webアプリ]
   ・心拍ゾーン / %HRR → 推定RPE (0〜10) に自動換算
   ・sRPE (AU) & Banister TRIMP を算出
   ・重複スキップで ACWR・経過グラフを自動更新
```

---

## 方法 1：付属の自動同期スクリプトを使う（おすすめ）

### 1. 初回同期（過去35日分を一括取得）
ターミナルでプロジェクトフォルダへ移動し、以下を実行します。

```powershell
cd C:\Users\itsuk\.gemini\antigravity\scratch\acwr-srpe-app
npm run coros:sync -- --days 35
```

1. 初回のみブラウザが開き、**COROSアカウントのログイン・認可画面**が表示されます。
2. 認可が完了すると、トークンがローカルの `.coros-token.json`（`.gitignore` 除外済）に保存されます。
3. 過去35日分のアクティビティと安静時心拍数が `data/coros-activities.json` に保存されます。
4. `npm run dev` でWebアプリを開いておけば、**15秒以内に自動反映**（または「COROS連携・心拍」タブの **今すぐCOROSデータを反映** ボタンで即時反映）されます。

### 2. リージョン別エンドポイントの指定
アカウントの登録地域によっては、リージョン別URLを指定する必要があります。

```powershell
# 米国アカウント
npm run coros:sync -- --endpoint https://mcpus.coros.com/mcp --days 35

# 欧州アカウント
npm run coros:sync -- --endpoint https://mcpeu.coros.com/mcp --days 35

# 中国アカウント
npm run coros:sync -- --endpoint https://mcpcn.coros.com/mcp --days 35
```

### 3. ツール一覧の確認・トラブルシューティング
COROS側のMCPツール仕様が変わった場合は、以下で提供ツール名と引数スキーマを確認できます。

```powershell
# 提供されている全MCPツールを表示
npm run coros:sync -- --list-tools

# 特定のツール名と引数を手動指定して実行
npm run coros:sync -- --tool <ツール名> --args '{"startDate":"2026-11-24","endDate":"2026-12-28"}'

# OAuthトークンをリセットして再ログイン
npm run coros:sync -- --reauth
```

### 4. Windowsタスクスケジューラで毎日自動同期する（任意）
毎日決まった時刻（例：夜22:00）に自動同期したい場合、PowerShellで以下を1回実行してタスクを登録できます。

```powershell
$action = New-ScheduledTaskAction -Execute "node.exe" `
  -Argument "C:\Users\itsuk\.gemini\antigravity\scratch\acwr-srpe-app\scripts\coros-mcp-sync.mjs --days 14" `
  -WorkingDirectory "C:\Users\itsuk\.gemini\antigravity\scratch\acwr-srpe-app"
$trigger = New-ScheduledTaskTrigger -Daily -At 22:00
Register-ScheduledTask -TaskName "ACWR_COROS_MCP_Sync" -Action $action -Trigger $trigger -Description "COROS MCPから直近アクティビティを自動同期"
```

---

## 方法 2：Antigravity から COROS 公式MCP に直接接続する

### 1. `mcp_config.json` に COROS MCP を追加
`C:\Users\itsuk\.gemini\config\mcp_config.json` を開き、`mcpServers` に `coros` を追記します。

```json
{
  "mcpServers": {
    "coros": {
      "url": "https://mcp.coros.com/mcp"
    }
  }
}
```

### 2. Antigravity で接続・同期を実行
Antigravity の **Additional Options (...) > MCP Servers** から `coros` を確認し、初回呼び出し時のブラウザOAuthでCOROSへサインインします。

その後、チャットで次のように依頼するだけでアプリが自動更新されます：

> COROS MCPから直近35日分のアクティビティ（日時・時間・距離・平均心拍・最大心拍・心拍ゾーン）と安静時心拍数を取得して、`C:\Users\itsuk\.gemini\antigravity\scratch\acwr-srpe-app\data\coros-activities.json` に保存して。

また、チャットで取得したJSONをそのままアプリの **「COROS連携・心拍」タブ内の貼り付け欄** へペーストして取り込むことも可能です。

---

## 心拍数からの推定RPE・TRIMP 計算仕様

アプリの **「COROS連携・心拍」タブ** で、ご自身の **最大心拍数（HRmax）**・**安静時心拍数（HRrest）**・**性別** を設定してください。

1. **心拍ゾーン滞在時間（Z1〜Z5）がある場合（優先）**
   - Z1（2.5）・Z2（4.0）・Z3（5.5）・Z4（7.5）・Z5（9.2）の重み付け平均から推定RPE（0.5刻み）を算出します。
   - インターバル走のようにレストで平均心拍が下がる練習でも、高強度ゾーン滞在時間を正確に反映できます。
2. **平均心拍数のみの場合（カルボーネン法 %HRR）**
   - `%HRR = (平均心拍 - 安静時心拍) / (最大心拍 - 安静時心拍)` をBorg CR-10（0〜10、0.5刻み）へ対応づけて推定RPEを算出します。
3. **Banister TRIMP**
   - `TRIMP = 時間(分) × %HRR × a × exp(b × %HRR)`（男性: `a=0.64, b=1.92` / 女性: `a=0.86, b=1.67`）を同時計算します。
   - 確認画面および経過グラフの上部切替から **「sRPE基準」「TRIMP基準(心拍)」「距離基準(km)」** をいつでも切り替えられます。
4. **主観RPEでの上書き**
   - 心拍から自動推定された記録には `心拍推定`（`HR`）バッジが付きます。体調や体感に合わせて編集画面から主観RPEに上書きすることも可能です。
