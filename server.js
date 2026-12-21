import express from 'express';
import cors from 'cors';

const app = express();
app.use(express.json({ limit: '10mb' }));  // 10mb for vision uploads
app.use(cors());

// In-memory limits (reset if the server restarts)
const usage = new Map();
const DAILY_LIMIT = 50;    // per camper
const CAMP_LIMIT = 1000;   // everyone combined

app.post('/api/claude', async (req, res) => {
  const camperId = req.headers['x-camper-id'];
  if (!camperId) return res.status(400).json({ error: 'Missing camper ID' });

  const today = new Date().toDateString();
  const key = `${camperId}-${today}`;
  const campKey = `camp-${today}`;
  const count = usage.get(key) || 0;
  const campCount = usage.get(campKey) || 0;
  if (count >= DAILY_LIMIT || campCount >= CAMP_LIMIT) {
    return res.status(429).json({ error: 'Daily limit hit. Talk to a counselor.' });
  }
  usage.set(key, count + 1);
  usage.set(campKey, campCount + 1);

  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-haiku-5-5',
        max_tokens: 100000,
        messages: req.body.messages,
        system: req.body.system,
      }),
    });

    const data = await r.json();

    if (!r.ok) {
      console.error(data.error);
    } else {
      // Drop thinking blocks so content[0].text still works
      data.content = data.content.filter(block => block.type === 'text');
    }

    res.status(r.status).json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(process.env.PORT || 3000);
