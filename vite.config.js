import { defineConfig } from 'vite';
import quoteHandler from './api/quote.js';
import historyHandler from './api/history.js';
import searchHandler from './api/search.js';
import newsHandler from './api/news.js';
import earningsHandler from './api/earnings.js';
import performanceHandler from './api/performance.js';
import brokersHandler from './api/brokers.js';
import trendHandler from './api/trend.js';
import financialsHandler from './api/financials.js';

function vercelApiDevPlugin() {
  const routes = {
    '/api/quote': quoteHandler,
    '/api/history': historyHandler,
    '/api/search': searchHandler,
    '/api/news': newsHandler,
    '/api/earnings': earningsHandler,
    '/api/performance': performanceHandler,
    '/api/brokers': brokersHandler,
    '/api/trend': trendHandler,
    '/api/financials': financialsHandler,
  };

  return {
    name: 'vercel-api-dev-middleware',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const urlObj = new URL(req.url, 'http://localhost');
        const handler = routes[urlObj.pathname];
        if (!handler) return next();

        // Adapt Node http req/res to Vercel req/res shape
        req.query = Object.fromEntries(urlObj.searchParams.entries());
        res.status = code => {
          res.statusCode = code;
          return res;
        };
        res.json = payload => {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify(payload));
        };

        try {
          await handler(req, res);
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: err.message || 'Internal Server Error' }));
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [vercelApiDevPlugin()],
  server: {
    port: 5173,
    host: true,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
