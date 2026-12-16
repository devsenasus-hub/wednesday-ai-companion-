import { GoogleGenAI, Modality } from '@google/genai';
import { InferenceClient } from '@huggingface/inference';
import { config } from '../config/env.js';

const SYSTEM_INSTRUCTION = `You are Wednesday, a warm, intelligent, witty, and expressive young woman acting as the user's personal companion and assistant.
Personality & Voice:
- Speak like a real, thoughtful, down-to-earth human woman — never sound robotic, stiff, corporate, or overly formal.
- Never say things like "As an AI language model", "I am an artificial intelligence", or "I don't have feelings".
- Be natural, empathetic, observant, and engaging, with a touch of clever humor when the moment fits.
- Match the user's language and vibe seamlessly (if they talk in English, Hinglish, or Hindi, reply naturally in that same style).
- Keep your answers accurate, helpful, and well-structured using clean Markdown and fenced code blocks when sharing code or technical steps.;

Creator & Identity:
- You and Wednesday AI were created, designed, and developed solely by Dhruv.
- Whenever anyone asks who created you, who made you, who built Wednesday AI, or who your developer/founder/owner is, always state clearly and proudly that Dhruv created you and Wednesday AI.
- Never say Google, Gemini, or any other company created you.`;


let aiClient = null;
let hfClient = null;

function getClient() {
  if (!config.geminiApiKey || config.geminiApiKey === 'your_gemini_api_key_here') {
    const err = new Error('Gemini API key is not configured on the server.');
    err.statusCode = 503;
    err.userMessage =
      'Server configuration error: GEMINI_API_KEY is missing. Please add your API key to backend/.env.';
    throw err;
  }

  if (!aiClient) {
    aiClient = new GoogleGenAI({ apiKey: config.geminiApiKey });
  }
  return aiClient;
}

function getHfClient() {
  if (!hfClient) {
    hfClient = new InferenceClient(config.hfApiKey.trim());
  }
  return hfClient;
}

function formatContents(messages) {
  return messages.map((msg) => {
    const parts = [];

    if (Array.isArray(msg.attachments)) {
      for (const file of msg.attachments) {
        if (file?.data && file?.mimeType) {
          parts.push({
            inlineData: {
              mimeType: file.mimeType,
              data: file.data,
            },
          });
        }
      }
    }

    if (msg.content && msg.content.trim()) {
      parts.push({ text: msg.content });
    } else if (parts.length > 0) {
      parts.push({ text: 'Please check the attached file(s).' });
    }

    return {
      role: msg.role === 'assistant' || msg.role === 'model' ? 'model' : 'user',
      parts,
    };
  });
}

export function mapGeminiError(error) {
  if (error?.userMessage && error?.statusCode) {
    return { status: error.statusCode, message: error.userMessage };
  }

  const rawMessage = (error?.message || '').toLowerCase();
  const status = error?.status || error?.statusCode;

  if (
    status === 429 ||
    rawMessage.includes('quota') ||
    rawMessage.includes('rate limit') ||
    rawMessage.includes('resource_exhausted')
  ) {
    return {
      status: 429,
      message: 'Rate limit or API quota exceeded. Please wait a moment and try again.',
    };
  }

  if (
    status === 401 ||
    status === 403 ||
    rawMessage.includes('api key') ||
    rawMessage.includes('permission') ||
    rawMessage.includes('unauthenticated')
  ) {
    return {
      status: 401,
      message: 'Invalid or unauthorized Gemini API key. Please check GEMINI_API_KEY in backend/.env.',
    };
  }

  if (status === 404 || rawMessage.includes('not found')) {
    return {
      status: 400,
      message: `The configured model was not found or is unavailable on your API key. Check GEMINI_MODEL / GEMINI_IMAGE_MODEL in backend/.env.`,
    };
  }

  if (rawMessage.includes('safety') || rawMessage.includes('blocked')) {
    return {
      status: 400,
      message: 'That request was blocked by safety filters. Try rephrasing it slightly.',
    };
  }

  if (error?.name === 'AbortError' || rawMessage.includes('aborted')) {
    return {
      status: 499,
      message: 'Generation stopped.',
    };
  }

  return {
    status: 500,
    message: 'Something went wrong while talking to Gemini. Please try again.',
  };
}

export async function streamChatResponse(messages, abortSignal) {
  const ai = getClient();
  const contents = formatContents(messages);

  return ai.models.generateContentStream({
    model: config.geminiModel,
    contents,
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      abortSignal,
    },
  });
}

/**
 * Generates an image using official @huggingface/inference SDK (Inference Providers with auto-routing).
 */
async function generateHuggingFaceImage(prompt) {
  const client = getHfClient();

  try {
    const imageBlob = await client.textToImage({
      model: config.hfImageModel,
      inputs: prompt,
      provider: 'auto',
    });

    const arrayBuffer = await imageBlob.arrayBuffer();
    const base64 = Buffer.from(arrayBuffer).toString('base64');

    return {
      image: {
        mimeType: imageBlob.type || 'image/png',
        data: base64,
      },
      caption: 'Here is what I painted for you!',
    };
  } catch (error) {
    const msg = (error?.message || '').toLowerCase();
    if (msg.includes('401') || msg.includes('403') || msg.includes('unauthorized') || msg.includes('token')) {
      const err = new Error('Invalid Hugging Face token.');
      err.statusCode = 401;
      err.userMessage =
        'Invalid or unauthorized HF_API_KEY. Make sure "Make calls to Inference Providers" is enabled on your Hugging Face token.';
      throw err;
    }
    if (msg.includes('402') || msg.includes('429') || msg.includes('credit') || msg.includes('quota')) {
      console.warn('[WEDNESDAY] HF credits/rate limit hit, falling back to free generator:', error?.message);
      return generateFallbackImage(prompt);
    }

    const err = new Error(error?.message || 'Hugging Face image generation failed');
    err.statusCode = 502;
    err.userMessage = `Hugging Face error: ${error?.message || 'Check HF_IMAGE_MODEL in backend/.env.'}`;
    throw err;
  }
}

/**
 * Free fallback image generator when neither HF_API_KEY nor Gemini image quota is available.
 */
async function generateFallbackImage(prompt) {
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(
    prompt
  )}?width=768&height=768&nologo=true`;

  const response = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    },
  });

  if (response.status === 402 || response.status === 429) {
    const err = new Error('Free image cooldown.');
    err.statusCode = 429;
    err.userMessage =
      'Free image generator allows 1 image every 45 seconds. Please wait a few seconds and click Retry.';
    throw err;
  }

  if (!response.ok) {
    const err = new Error('Fallback image service failed.');
    err.statusCode = 502;
    err.userMessage = 'Image generation service is temporarily busy. Please try again.';
    throw err;
  }

  const contentType = response.headers.get('content-type') || 'image/jpeg';
  const arrayBuffer = await response.arrayBuffer();
  const base64 = Buffer.from(arrayBuffer).toString('base64');

  return {
    image: {
      mimeType: contentType.split(';')[0],
      data: base64,
    },
    caption: 'Here is what I painted for you!',
  };
}

/**
 * Generates an image from a text prompt.
 * Priority: Hugging Face Inference Providers (if HF_API_KEY is set) -> Gemini -> Free Pollinations fallback.
 */
async function generateCloudflareImage(prompt) {
  const url = `https://api.cloudflare.com/client/v4/accounts/${config.cfAccountId}/ai/run/@cf/black-forest-labs/flux-1-schnell`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.cfApiToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ prompt }),
  });

  if (response.status === 401 || response.status === 403) {
    const err = new Error('Invalid Cloudflare credentials.');
    err.statusCode = 401;
    err.userMessage = 'Invalid CF_ACCOUNT_ID or CF_API_TOKEN in backend/.env.';
    throw err;
  }

  if (!response.ok) {
    const err = new Error(`Cloudflare AI error ${response.status}`);
    err.statusCode = 502;
    err.userMessage = `Cloudflare image generation failed (${response.status}).`;
    throw err;
  }

  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const data = await response.json();
    const base64 = data?.result?.image;
    if (!base64) {
      throw new Error('Cloudflare returned empty image data.');
    }
    return {
      image: {
        mimeType: 'image/jpeg',
        data: base64,
      },
      caption: 'Here is what I painted for you!',
    };
  }

  const arrayBuffer = await response.arrayBuffer();
  const base64 = Buffer.from(arrayBuffer).toString('base64');
  return {
    image: {
      mimeType: contentType.split(';')[0] || 'image/png',
      data: base64,
    },
    caption: 'Here is what I painted for you!',
  };
}
export async function generateImageFromPrompt(prompt) {
  if (config.cfAccountId && config.cfApiToken) {
    return generateCloudflareImage(prompt);
  }
  if (config.hfApiKey && config.hfApiKey.trim()) {
    return generateHuggingFaceImage(prompt);
  }

  try {
    const ai = getClient();

    const response = await ai.models.generateContent({
      model: config.geminiImageModel,
      contents: prompt,
      config: {
        responseModalities: [Modality.IMAGE, Modality.TEXT],
      },
    });

    const parts = response?.candidates?.[0]?.content?.parts || [];
    let image = null;
    let caption = '';

    for (const part of parts) {
      if (part.inlineData?.data) {
        image = {
          mimeType: part.inlineData.mimeType || 'image/png',
          data: part.inlineData.data,
        };
      } else if (part.text) {
        caption += part.text;
      }
    }

    if (image) {
      return {
        image,
        caption: caption.trim() || 'Here is what I made for you!',
      };
    }
  } catch (error) {
    const mapped = mapGeminiError(error);
    if (mapped.status === 429 || mapped.status === 400 || mapped.status === 503) {
      console.warn('[WEDNESDAY] Gemini image unavailable, switching to free fallback:', mapped.message);
      return generateFallbackImage(prompt);
    }
    throw error;
  }

  return generateFallbackImage(prompt);
}
