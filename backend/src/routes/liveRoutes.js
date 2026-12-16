import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { GoogleGenAI } from '@google/genai';
import { config } from '../config/env.js';

const router = Router();

const liveLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 5,
  message: { error: 'Too many voice sessions. Wait a minute and try again.' },
});

router.post('/live-token', liveLimiter, async (_req, res) => {
  try {
    if (!config.geminiApiKey) {
      return res.status(500).json({ error: 'GEMINI_API_KEY is not configured.' });
    }

    const ai = new GoogleGenAI({
      apiKey: config.geminiApiKey,
      httpOptions: { apiVersion: 'v1alpha' },
    });

    const expireTime = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    const newSessionExpireTime = new Date(Date.now() + 2 * 60 * 1000).toISOString();

    const token = await ai.authTokens.create({
      config: {
        uses: 1,
        expireTime,
        newSessionExpireTime,
        httpOptions: { apiVersion: 'v1alpha' },
      },
    });

    res.json({
      token: token.name,
      model:
        process.env.GEMINI_LIVE_MODEL ||
        'gemini-2.5-flash-native-audio-preview-12-2025',
    });
  } catch (err) {
    console.error('[WEDNESDAY LIVE] Ephemeral token error:', err?.message || err);
    res.status(500).json({
      error: err?.message || 'Failed to create Gemini Live session token.',
    });
  }
});

export default router;
