import { getNewsAndEvents } from './_lib/market.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');

  const symbol = String(req.query?.symbol || '').trim();
  const name = String(req.query?.name || '').trim();

  if (!symbol) {
    return res.status(400).json({ error: 'Missing symbol parameter' });
  }

  try {
    const data = await getNewsAndEvents(symbol, name);
    return res.status(200).json(data);
  } catch (err) {
    return res.status(500).json({
      error: err.message || 'Failed to fetch news',
      symbol,
      news: [],
      majorEvents: [],
      timestamp: Date.now(),
    });
  }
}
