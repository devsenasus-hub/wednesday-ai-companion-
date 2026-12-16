import { Router } from 'express';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

const router = Router();

const ALLOWED_VOICES = new Set([
  'en-IN-NeerjaNeural',
  'hi-IN-SwaraNeural',
  'en-US-JennyNeural',
  'en-GB-SoniaNeural',
]);

router.post('/tts', async (req, res) => {
  try {
    const rawText = String(req.body?.text || '').trim();
    const requestedVoice = String(req.body?.voice || 'en-IN-NeerjaNeural').trim();

    if (!rawText) {
      return res.status(400).json({ error: 'Text is required for TTS.' });
    }

    // Auto-pick Hindi voice if text is predominantly Devanagari and user left default
    const hasDevanagari = /[\u0900-\u097F]/.test(rawText);
    let voice = ALLOWED_VOICES.has(requestedVoice)
      ? requestedVoice
      : 'en-IN-NeerjaNeural';

    if (hasDevanagari && requestedVoice === 'en-IN-NeerjaNeural') {
      voice = 'hi-IN-SwaraNeural';
    }

    // Keep latency low on serverless functions
    const clippedText = rawText.slice(0, 900);

    const tts = new MsEdgeTTS();
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);

    const { audioStream } = tts.toStream(clippedText);

    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'no-store');

    audioStream.on('data', (chunk) => {
      res.write(chunk);
    });

    audioStream.on('end', () => {
      res.end();
    });

    audioStream.on('error', (err) => {
      console.error('[WEDNESDAY TTS] Stream error:', err?.message || err);
      if (!res.headersSent) {
        res.status(502).json({ error: 'TTS stream failed.' });
      } else {
        res.end();
      }
    });
  } catch (err) {
    console.error('[WEDNESDAY TTS] Error:', err?.message || err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Neural TTS generation failed.' });
    }
  }
});

export default router;
