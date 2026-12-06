import { searchSymbols } from './_lib/market.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=60');

  const q = String(req.query?.q || '').trim();
  const category = String(req.query?.category || 'ALL').trim().toUpperCase();
  try {
    const results = await searchSymbols(q, category);
    return res.status(200).json({ results });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Search failed', results: [] });
  }
}
