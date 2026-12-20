import dotenv from 'dotenv';

dotenv.config();

export const config = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  geminiImageModel: process.env.GEMINI_IMAGE_MODEL || 'gemini-2.5-flash-image',
  hfApiKey: process.env.HF_API_KEY || '',
    tinyfishApiKey: process.env.TINYFISH_API_KEY || '',
  hfImageModel: process.env.HF_IMAGE_MODEL || 'black-forest-labs/FLUX.1-schnell',
  cfAccountId: process.env.CF_ACCOUNT_ID || '',
  cfApiToken: process.env.CF_API_TOKEN || '',
};

export function validateEnv() {
  if (!config.geminiApiKey || config.geminiApiKey === 'your_gemini_api_key_here') {
    console.warn(
      '[WEDNESDAY] Warning: GEMINI_API_KEY is not configured in backend/.env. AI requests will fail until a valid key is added.'
    );
  }
}
