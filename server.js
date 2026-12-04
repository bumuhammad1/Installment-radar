import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.get('/api/health', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true });
});

app.get('/api/firebase-config', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const appletConfigPath = path.join(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(appletConfigPath)) {
    try {
      const raw = fs.readFileSync(appletConfigPath, 'utf-8');
      return res.json(JSON.parse(raw));
    } catch (error) {
      console.warn('Failed to parse firebase-applet-config.json:', error);
    }
  }

  res.json({
    apiKey: process.env.FIREBASE_API_KEY || '',
    authDomain: process.env.FIREBASE_AUTH_DOMAIN || '',
    projectId: process.env.FIREBASE_PROJECT_ID || '',
    storageBucket: process.env.FIREBASE_STORAGE_BUCKET || '',
    messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID || '',
    appId: process.env.FIREBASE_APP_ID || '',
    measurementId: process.env.FIREBASE_MEASUREMENT_ID || '',
  });
});

app.use((req, res, next) => {
  const blocked = ['/server.js', '/package.json', '/package-lock.json', '/metadata.json', '/firebase-applet-config.json'];
  if (req.path.startsWith('/.') || blocked.includes(req.path) || req.path.startsWith('/node_modules')) {
    return res.status(404).end();
  }
  if (req.path === '/sw.js' || req.path === '/' || req.path === '/index.html') {
    res.setHeader('Cache-Control', 'no-cache');
  }
  next();
});

app.use(express.static(__dirname, { extensions: ['html'] }));

app.get('*', (req, res) => {
  if (req.path.startsWith('/api/') || path.extname(req.path)) {
    return res.status(404).end();
  }
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server listening on http://0.0.0.0:${PORT}`);
});
