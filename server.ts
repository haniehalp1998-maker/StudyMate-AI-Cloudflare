import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {
  TUTOR_MODEL,
  generateGeminiTutorAnswer,
  isGeminiConfigured,
  validateTutorRequest,
} from './server/geminiTutor.ts';
import type {TutorApiError} from './server/geminiTutor.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({limit: '100kb'}));

  // Health endpoint — reports availability without ever exposing secrets
  app.get('/api/tutor/health', (_req, res) => {
    res.json({
      configured: isGeminiConfigured(process.env.GEMINI_API_KEY),
      model: TUTOR_MODEL,
      tier: 'free',
    });
  });

  // Main Gemini-powered AI Tutor endpoint
  app.post('/api/tutor', async (req, res) => {
    try {
      const validated = validateTutorRequest(req.body);
      const result = await generateGeminiTutorAnswer(validated, process.env.GEMINI_API_KEY ?? '');
      res.json(result);
    } catch (err) {
      const apiError = err as TutorApiError;
      const status =
        typeof apiError?.status === 'number' && apiError.status >= 400
          ? apiError.status
          : 500;
      if (apiError?.retryAfterSeconds) {
        res.setHeader('Retry-After', String(apiError.retryAfterSeconds));
      }
      res.status(status).json({
        error: {
          code: apiError?.code ?? 'MODEL_ERROR',
          message:
            apiError?.message ??
            'Unable to generate an answer right now. Please try again.',
          retryAfterSeconds: apiError?.retryAfterSeconds ?? null,
          retryDelayLabel: apiError?.retryDelayLabel ?? null,
        },
      });
    }
  });

  // Catch unknown API routes cleanly as JSON
  app.use('/api', (_req, res) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'API endpoint not found.',
      },
    });
  });

  if (!isProduction) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `StudyMate AI server listening on http://localhost:${PORT} (Gemini free model: ${TUTOR_MODEL}, key configured: ${isGeminiConfigured()})`,
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start StudyMate AI server:', err);
  process.exit(1);
});
