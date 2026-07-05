import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import routes from './routes.js';
import { UPLOADS_DIR } from './db.js';
import { mockMode } from './claude.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.use(express.json({ limit: '2mb' }));
app.use('/api', routes);
app.use('/uploads', express.static(UPLOADS_DIR));

// Serve the built web app when available (production mode).
const webDist = path.join(here, '..', '..', 'web', 'dist');
if (fs.existsSync(webDist)) {
  app.use(express.static(webDist));
  app.get(/^\/(?!api|uploads).*/, (req, res) => res.sendFile(path.join(webDist, 'index.html')));
}

// Central error handler — keep API errors as JSON.
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'internal error' });
});

const port = Number(process.env.PORT) || 3001;
app.listen(port, () => {
  console.log(`Foody server listening on http://localhost:${port}${mockMode() ? ' (mock AI mode — set ANTHROPIC_API_KEY for real analysis)' : ''}`);
});
