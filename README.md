# X投稿スケジューラー

勉強法・中高生向け情報をAIが自動生成し、Xにスケジュール投稿するアプリです。

## 必要なもの

- Node.js 18以上
- Anthropic APIキー（https://console.anthropic.com）
- （任意）X Developer APIキー（実際の自動投稿に必要）

## セットアップ手順

### 1. 依存パッケージをインストール

```bash
npm install
```

### 2. 環境変数ファイルを作成

```bash
cp .env.example .env
```

`.env` ファイルを開いて、APIキーを設定してください：

```
ANTHROPIC_API_KEY=sk-ant-xxxxxx   ← ここに自分のAPIキーを貼る
```

### 3. サーバーを起動

```bash
npm start
```

または開発モード（ファイル変更を自動検知）：

```bash
npm run dev
```

### 4. ブラウザで開く

```
http://localhost:3000
```

## X APIの設定（実際の自動投稿）

1. https://developer.twitter.com にアクセス
2. アプリを作成してAPIキーを取得
3. `.env` に以下を追記：

```
X_API_KEY=xxxx
X_API_SECRET=xxxx
X_ACCESS_TOKEN=xxxx
X_ACCESS_TOKEN_SECRET=xxxx
```

4. `src/server.js` の `postToX` 関数のコメントを外す：

```bash
npm install twitter-api-v2
```

```js
const { TwitterApi } = require('twitter-api-v2');
const client = new TwitterApi({
  appKey: process.env.X_API_KEY,
  appSecret: process.env.X_API_SECRET,
  accessToken: process.env.X_ACCESS_TOKEN,
  accessSecret: process.env.X_ACCESS_TOKEN_SECRET,
});
await client.v2.tweet(fullText);
```

## ファイル構成

```
x-post-scheduler/
├── src/
│   └── server.js        ← Express サーバー・API・cronジョブ
├── public/
│   └── index.html       ← フロントエンド（UI）
├── .env.example         ← 環境変数のテンプレート
├── .env                 ← 自分のAPIキーを設定（Gitに含めない！）
├── package.json
└── README.md
```

## 注意事項

- `.env` ファイルは絶対にGitにコミットしないでください
- スケジュールはサーバー再起動でリセットされます（本番運用時はDBへの保存を推奨）
- X APIの無料プランでは月1,500ツイートまで投稿可能です
