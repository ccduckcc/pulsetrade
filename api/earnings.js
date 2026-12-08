import { getEarningsSummary } from './_lib/market.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, s-maxage=180, stale-while-revalidate=600');

  const symbol = String(req.query?.symbol || '').trim();
  const name = String(req.query?.name || '').trim();

  if (!symbol) {
    return res.status(400).json({ error: 'Missing symbol parameter' });
  }

  try {
    const data = await getEarningsSummary(symbol, name);
    return res.status(200).json(data);
  } catch (err) {
    return res.status(500).json({
      error: err.message || 'Failed to fetch earnings summary',
      symbol,
      grouped: [],
      briefings: [],
      timestamp: Date.now(),
    });
  }
}
