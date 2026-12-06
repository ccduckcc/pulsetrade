import { getQuotes } from './_lib/market.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');

  const raw = req.query?.symbols || '';
  const symbols = String(raw)
    .split(',')
    .map(s => s.trim())
    .filter(Boolean)
    .slice(0, 40);

  if (!symbols.length) {
    return res.status(400).json({ error: 'Missing symbols query parameter' });
  }

  try {
    const quotes = await getQuotes(symbols);
    return res.status(200).json({
      quotes,
      timestamp: Date.now(),
    });
  } catch (err) {
    return res.status(500).json({
      error: err.message || 'Failed to fetch quotes',
      quotes: {},
      timestamp: Date.now(),
    });
  }
}
