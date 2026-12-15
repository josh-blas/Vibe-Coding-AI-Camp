import express from 'express';
import cors from 'cors';

const app = express();
app.use(express.json({ limit: '10mb' }));  // 10mb for vision uploads
app.use(cors());

// In-memory rate limit per camper per day
const usage = new Map();
const DAILY_LIMIT = 50;

app.post('/api/claude', async (req, res) => {
  const camperId = req.headers['x-camper-id'];
  if (!camperId) return res.status(400).json({ error: 'Missing camper ID' });

  const today = new Date().toDateString();
  const key = `${camperId}-${today}`;
  const count = usage.get(key) || 0;
  if (count >= DAILY_LIMIT) {
    return res.status(429).json({ error: 'Daily limit hit. Talk to a counselor.' });
  }
  usage.set(key, count + 1);

  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 1024,
        messages: req.body.messages,
        system: req.body.system,
      }),
    });
    res.json(await r.json());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(process.env.PORT || 3000);
