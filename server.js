
import express from 'express';
import cors from 'cors';

const app = express();

app.use(express.json({ limit: '10mb' }));
app.use(cors());

// In-memory limits (reset if the server restarts)
const usage = new Map();

const DAILY_LIMIT = 50;    // Per camper
const CAMP_LIMIT = 1000;   // Everyone combined

app.post('/api/claude', async (req, res) => {
  const camperId = req.headers['x-camper-id'];

  if (!camperId) {
    return res.status(400).json({
      error: 'Missing camper ID'
    });
  }

  const today = new Date().toDateString();
  const key = `${camperId}-${today}`;
  const campKey = `camp-${today}`;

  const count = usage.get(key) || 0;
  const campCount = usage.get(campKey) || 0;

  if (count >= DAILY_LIMIT || campCount >= CAMP_LIMIT) {
    return res.status(429).json({
      error: 'Daily limit hit. Talk to a counselor.'
    });
  }

  try {
    const r = await fetch(
      'https://api.anthropic.com/v1/messages',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': process.env.ANTHROPIC_API_KEY,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          // Updated to Claude Sonnet 5.6
          model: 'claude-sonnet-5-6',

          // Maximum generated tokens per request
          max_tokens: 50000,

          messages: req.body.messages,
          system: req.body.system,
        }),
      }
    );

    const data = await r.json();

    if (!r.ok) {
      console.error('Anthropic API error:', data.error);

      return res.status(r.status).json(data);
    }

    // Count successful requests
    usage.set(key, count + 1);
    usage.set(campKey, campCount + 1);

    // Keep text blocks for compatibility with your frontend
    data.content = data.content.filter(
      block => block.type === 'text'
    );

    res.status(200).json(data);

  } catch (err) {
    console.error('Server error:', err);

    res.status(500).json({
      error: err.message
    });
  }
});

app.listen(process.env.PORT || 3000, () => {
  console.log('Claude API server running');
});
