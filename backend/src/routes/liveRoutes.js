import { Router } from 'express';
import { GoogleGenAI } from '@google/genai';
import { config } from '../config/env.js';

const router = Router();

router.post('/live-token', async (req, res) => {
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
      model: process.env.GEMINI_LIVE_MODEL || 'gemini-4-live',
    });
  } catch (err) {
    console.error('[WEDNESDAY LIVE] Ephemeral token error:', err?.message || err);
    res.status(500).json({
      error: err?.message || 'Failed to create Gemini Live session token.',
    });
  }
});

export default router;
