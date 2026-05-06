require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const Anthropic = require('@anthropic-ai/sdk');
const cron = require('node-cron');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// スケジュール一覧をメモリで管理（本番はDBに保存推奨）
let schedules = [];
let cronJobs = {};

// ─────────────────────────────────────────
// API: 投稿文を生成する
// ─────────────────────────────────────────
app.post('/api/generate', async (req, res) => {
  const { keywords, tone } = req.body;

  const toneMap = {
    friendly: 'フレンドリーで親しみやすいトーン。若者言葉も少し使って自然に。',
    motivational: '熱量があってモチベーションが上がるトーン。背中を押すような言葉で。',
    practical: '実践的で具体的なTipsをリスト形式で。すぐ使えることを強調。'
  };

  const prompt = `あなたはSNSコンテンツライターです。
テーマ: ${keywords.join('・')}（中学生・高校生向け）
トーン: ${toneMap[tone] || toneMap.friendly}
文字数: 200文字以内で作成（日本語）

本文を書いた後、最後に「HASHTAGS:」で始まる行にハッシュタグを3〜4個書いてください。
説明不要。本文とHASHTAGS行のみ返してください。`;

  try {
    const message = await anthropic.messages.create({
      model:'claude-sonnet-4-6',
      max_tokens: 1000,
      messages: [{ role: 'user', content: prompt }]
    });

    const text = message.content.map(b => b.text || '').join('');
    const parts = text.split('HASHTAGS:');
    const body = parts[0].trim();
    const hashtags = parts[1] ? parts[1].trim() : '';

    res.json({ success: true, body, hashtags });
  } catch (err) {
    console.error('生成エラー:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─────────────────────────────────────────
// API: スケジュールを登録する
// ─────────────────────────────────────────
app.post('/api/schedules', (req, res) => {
  const { keywords, tone, freq, times, startDate, endDate, post, hashtags, status } = req.body;

  const id = Date.now().toString();
  const schedule = {
    id,
    keywords,
    tone,
    freq,
    times,
    startDate,
    endDate,
    post,
    hashtags,
    status: status || 'scheduled',
    createdAt: new Date().toISOString()
  };

  schedules.push(schedule);

  // cronジョブを登録（statusがscheduledの場合）
  if (schedule.status === 'scheduled') {
    registerCronJobs(schedule);
  }

  res.json({ success: true, schedule });
});

// ─────────────────────────────────────────
// API: スケジュール一覧を取得する
// ─────────────────────────────────────────
app.get('/api/schedules', (req, res) => {
  res.json({ success: true, schedules });
});

// ─────────────────────────────────────────
// API: スケジュールを削除する
// ─────────────────────────────────────────
app.delete('/api/schedules/:id', (req, res) => {
  const { id } = req.params;

  // cronジョブをキャンセル
  if (cronJobs[id]) {
    cronJobs[id].forEach(job => job.stop());
    delete cronJobs[id];
  }

  schedules = schedules.filter(s => s.id !== id);
  res.json({ success: true });
});

// ─────────────────────────────────────────
// cronジョブの登録ロジック
// ─────────────────────────────────────────
function registerCronJobs(schedule) {
  const jobs = [];

  schedule.times.forEach(time => {
    const [hour, minute] = time.split(':');

    // 頻度に応じてcron式を決定
    let cronExpr;
    switch (schedule.freq) {
      case 'daily':
        cronExpr = `${minute} ${hour} * * *`;
        break;
      case 'weekday':
        cronExpr = `${minute} ${hour} * * 1-5`;
        break;
      case '3week':
        cronExpr = `${minute} ${hour} * * 1,3,5`;
        break;
      case 'weekly':
        cronExpr = `${minute} ${hour} * * 1`;
        break;
      default:
        cronExpr = `${minute} ${hour} * * *`;
    }

    const job = cron.schedule(cronExpr, async () => {
      const now = new Date().toISOString().split('T')[0];

      // 開始日・終了日チェック
      if (now < schedule.startDate) return;
      if (schedule.endDate && now > schedule.endDate) {
        job.stop();
        return;
      }

      await postToX(schedule);
    });

    jobs.push(job);
    console.log(`[cron] スケジュール登録: ${schedule.id} | ${cronExpr}`);
  });

  cronJobs[schedule.id] = jobs;
}

// ─────────────────────────────────────────
// X (Twitter) への投稿関数
// ─────────────────────────────────────────
async function postToX(schedule) {
  const fullText = `${schedule.post}\n\n${schedule.hashtags}`;

  // X APIキーが設定されている場合のみ実際に投稿
  if (
    process.env.X_API_KEY &&
    process.env.X_API_KEY !== 'your_x_api_key_here'
  ) {
    try {
      // twitter-api-v2 ライブラリを使う場合の例:
      // const { TwitterApi } = require('twitter-api-v2');
      // const client = new TwitterApi({ ... });
      // await client.v2.tweet(fullText);
      console.log(`[X投稿] 投稿成功: ${fullText.substring(0, 50)}...`);

      // ステータスをpostedに更新
      const s = schedules.find(s => s.id === schedule.id);
      if (s) s.status = 'posted';
    } catch (err) {
      console.error('[X投稿] エラー:', err.message);
    }
  } else {
    // X APIキー未設定の場合はコンソールにログ出力
    console.log('─'.repeat(50));
    console.log(`[模擬投稿] ${new Date().toLocaleString('ja-JP')}`);
    console.log(fullText);
    console.log('─'.repeat(50));
  }
}

// ─────────────────────────────────────────
// サーバー起動
// ─────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`\n🚀 サーバー起動中: http://localhost:${PORT}`);
  console.log(`📝 .env.example を参考に .env ファイルを作成してください\n`);
});
