import { getHistory } from './_lib/market.js';

const ALLOWED_INTERVALS = new Set(['1m', '5m', '15m', '30m', '60m', '1d', '1wk', '1mo']);

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');

  const symbol = String(req.query?.symbol || '').trim();
  const interval = String(req.query?.interval || '15m').trim();
  const range = req.query?.range ? String(req.query.range).trim() : undefined;

  if (!symbol) {
    return res.status(400).json({ error: 'Missing symbol parameter' });
  }
  if (!ALLOWED_INTERVALS.has(interval)) {
    return res.status(400).json({ error: `Unsupported interval: ${interval}` });
  }

  try {
    const data = await getHistory(symbol, interval, range);
    return res.status(200).json({
      ...data,
      timestamp: Date.now(),
    });
  } catch (err) {
    return res.status(500).json({
      error: err.message || 'Failed to fetch history',
      symbol,
      interval,
      bars: [],
      timestamp: Date.now(),
    });
  }
}
