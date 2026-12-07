import { getBrokerFlow } from './_lib/market.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');

  const symbol = String(req.query?.symbol || '').trim();
  const period = String(req.query?.period || '1').trim();

  if (!symbol) {
    return res.status(400).json({ error: 'Missing symbol parameter' });
  }

  try {
    const data = await getBrokerFlow(symbol, period);
    return res.status(200).json(data);
  } catch (err) {
    return res.status(500).json({
      error: err.message || 'Failed to fetch broker flow',
      symbol,
      supported: true,
      buyers: [],
      sellers: [],
      summary: null,
      timestamp: Date.now(),
    });
  }
}
