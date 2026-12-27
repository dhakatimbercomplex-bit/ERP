import express from 'express';
import dotenv from 'dotenv';
import path from 'path';

import app from './app';

dotenv.config();

const PORT = process.env.PORT || 5000;
const isProduction = process.env.NODE_ENV === 'production';

// Serve React frontend build in production (Render / local prod mode).
// On Vercel the frontend is served by Vercel's static CDN, so we skip this here.
const FRONTEND_SERVE = process.env.FRONTEND_SERVE === 'true';
if (isProduction && FRONTEND_SERVE) {
  const frontendBuild = path.join(__dirname, '../../frontend/build');
  app.use(express.static(frontendBuild));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(frontendBuild, 'index.html'));
  });
}

if (process.env.VERCEL === '1') {
  console.log('Vercel serverless environment - no listening required');
} else {
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}