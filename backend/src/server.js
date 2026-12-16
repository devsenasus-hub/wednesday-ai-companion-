import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { config, validateEnv } from './config/env.js';
import chatRoutes from './routes/chatRoutes.js';
import ttsRoutes from './routes/ttsRoutes.js';

validateEnv();

const app = express();
app.set('trust proxy', 1);

app.use(
  cors({
    origin: config.clientOrigin,
    methods: ['GET', 'POST'],
    allowedHeaders: ['Content-Type'],
  })
);

// 20mb limit to support base64 image & PDF attachments
app.use(express.json({ limit: '20mb' }));

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many requests. Please wait a minute before sending more messages.',
  },
});

app.use('/api', apiLimiter);
app.use('/api', chatRoutes);
app.use('/api', ttsRoutes);

app.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint not found.' });
});

app.use((err, _req, res, _next) => {
  console.error('[WEDNESDAY] Unhandled server error:', err?.message || err);
  res.status(err?.status || 500).json({
    error: 'An unexpected server error occurred.',
  });
});

if (!process.env.VERCEL) {
  app.listen(config.port, () => {
    console.log(`WEDNESDAY backend running on http://localhost:${config.port}`);
    console.log(`Chat model: ${config.geminiModel} | Image model: ${config.geminiImageModel}`);
  });
}

export default app;
