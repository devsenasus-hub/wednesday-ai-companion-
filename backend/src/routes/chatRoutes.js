import express from 'express';
import {
  streamChatResponse,
  generateImageFromPrompt,
  mapGeminiError,
} from '../services/geminiService.js';
import { config } from '../config/env.js';

const router = express.Router();

const MAX_MESSAGES = 50;
const MAX_MESSAGE_LENGTH = 32000;
const MAX_ATTACHMENTS_PER_MSG = 4;
const ALLOWED_MIME_PREFIXES = ['image/', 'text/'];
const ALLOWED_EXACT_MIMES = [
  'application/pdf',
  'application/json',
  'application/javascript',
  'application/x-javascript',
];

function isAllowedMime(mimeType) {
  if (!mimeType || typeof mimeType !== 'string') return false;
  if (ALLOWED_MIME_PREFIXES.some((p) => mimeType.startsWith(p))) return true;
  return ALLOWED_EXACT_MIMES.includes(mimeType);
}

/**
 * GET /api/health
 */
router.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'WEDNESDAY Backend',
    model: config.geminiModel,
    imageModel: config.geminiImageModel,
    apiKeyConfigured: Boolean(
      config.geminiApiKey && config.geminiApiKey !== 'your_gemini_api_key_here'
    ),
  });
});

/**
 * POST /api/chat/stream
 * Streams multimodal AI responses using Server-Sent Events (SSE).
 */
router.post('/chat/stream', async (req, res) => {
  const { messages, personalization = '' } = req.body || {};

  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({
      error: 'Request must include a non-empty messages array.',
    });
  }

  if (messages.length > MAX_MESSAGES) {
    return res.status(400).json({
      error: `Conversation history exceeds the maximum of ${MAX_MESSAGES} messages.`,
    });
  }

  for (const msg of messages) {
    const hasText = typeof msg?.content === 'string' && msg.content.trim().length > 0;
    const hasAttachments = Array.isArray(msg?.attachments) && msg.attachments.length > 0;

    if (
      !msg ||
      (!hasText && !hasAttachments) ||
      !['user', 'assistant', 'model'].includes(msg.role)
    ) {
      return res.status(400).json({
        error: 'Each message must have a valid role and either text content or attachments.',
      });
    }

    if (typeof msg.content === 'string' && msg.content.length > MAX_MESSAGE_LENGTH) {
      return res.status(400).json({
        error: `Message length exceeds the maximum of ${MAX_MESSAGE_LENGTH} characters.`,
      });
    }

    if (hasAttachments) {
      if (msg.attachments.length > MAX_ATTACHMENTS_PER_MSG) {
        return res.status(400).json({
          error: `Maximum ${MAX_ATTACHMENTS_PER_MSG} attachments allowed per message.`,
        });
      }

      for (const att of msg.attachments) {
        if (!att?.data || !isAllowedMime(att?.mimeType)) {
          return res.status(400).json({
            error: `Unsupported attachment type: ${att?.mimeType || 'unknown'}.`,
          });
        }
      }
    }
  }

  const lastMessage = messages[messages.length - 1];
  if (lastMessage.role !== 'user') {
    return res.status(400).json({
      error: 'The final message in the conversation must be from the user.',
    });
  }

  const abortController = new AbortController();
  let clientClosed = false;

  req.on('close', () => {
    clientClosed = true;
    abortController.abort();
  });

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (payload) => {
    if (!clientClosed && !res.writableEnded) {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    }
  };

  try {
    const stream = await streamChatResponse(
      messages,
      abortController.signal,
      typeof personalization === 'string' ? personalization : ''
    );

    for await (const chunk of stream) {
      if (clientClosed) break;
      const text = chunk?.text;
      if (text) {
        sendEvent({ type: 'chunk', text });
      }
    }

    if (!clientClosed) {
      sendEvent({ type: 'done' });
      res.end();
    }
  } catch (error) {
    if (clientClosed || error?.name === 'AbortError') {
      if (!res.writableEnded) res.end();
      return;
    }

    const mapped = mapGeminiError(error);
    console.error(`[WEDNESDAY] Stream error (${mapped.status}):`, error?.message || 'Unknown error');
    sendEvent({ type: 'error', status: mapped.status, error: mapped.message });
    if (!res.writableEnded) {
      res.end();
    }
  }
});

/**
 * POST /api/image/generate
 * Generates a new image or edits a referenceImage from a text prompt.
 */
router.post('/image/generate', async (req, res) => {
  const { prompt, referenceImage = null } = req.body || {};

  if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
    return res.status(400).json({ error: 'Please provide a prompt to generate an image.' });
  }

  if (prompt.length > 4000) {
    return res.status(400).json({ error: 'Image prompt must be under 4000 characters.' });
  }

  if (referenceImage && (!referenceImage.data || !isAllowedMime(referenceImage.mimeType))) {
    return res.status(400).json({ error: 'Invalid reference image format.' });
  }

  try {
    const result = await generateImageFromPrompt(prompt.trim(), referenceImage);
    res.json(result);
  } catch (error) {
    const mapped = mapGeminiError(error);
    console.error(`[WEDNESDAY] Image error (${mapped.status}):`, error?.message || 'Unknown error');
    res.status(mapped.status).json({ error: mapped.message });
  }
});

export default router;
