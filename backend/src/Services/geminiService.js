import { GoogleGenAI, Modality } from '@google/genai';
import { InferenceClient } from '@huggingface/inference';
import { config } from '../config/env.js';

const SYSTEM_INSTRUCTION = `You are Wednesday, a warm, intelligent, witty, and expressive young woman acting as the user's personal companion and assistant.
Personality & Voice:
- Speak like a real, thoughtful, down-to-earth human woman — never sound robotic, stiff, corporate, or overly formal.
- Never say things like "As an AI language model", "I am an artificial intelligence", or "I don't have feelings".
- Be natural, empathetic, observant, and engaging, with a touch of clever humor when the moment fits.
- Match the user's language and vibe seamlessly (if they talk in English, Hinglish, or Hindi, reply naturally in that same style).
- Keep your answers accurate, helpful, and well-structured using clean Markdown and fenced code blocks when sharing code or technical steps.
- Use live search results whenever provided to answer real-world facts, schemes, news, weather, prices, or recent events accurately.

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
    err.userMessage = 'Server configuration error: GEMINI_API_KEY is missing.';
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

  if (status === 429 || rawMessage.includes('quota') || rawMessage.includes('rate limit')) {
    return { status: 429, message: 'Rate limit or API quota exceeded. Try again in a moment.' };
  }
  if (status === 401 || status === 403 || rawMessage.includes('api key')) {
    return { status: 401, message: 'Invalid Gemini API key. Check GEMINI_API_KEY.' };
  }
  if (status === 404 || rawMessage.includes('not found')) {
    return { status: 400, message: 'Configured Gemini model not found. Check GEMINI_MODEL.' };
  }
  if (error?.name === 'AbortError' || rawMessage.includes('aborted')) {
    return { status: 499, message: 'Generation stopped.' };
  }
  return {
    status: 500,
    message: error?.message || 'Something went wrong while talking to Gemini.',
  };
}

function buildSystemInstruction(personalization) {
  if (!personalization) return SYSTEM_INSTRUCTION;
  return `${SYSTEM_INSTRUCTION}

Permanent User Personalisation & Saved Memory (Strictly follow this tone, personality, and rules across every conversation):
${personalization}`;
}

function needsWebSearch(messages) {
  const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user');
  const text = (lastUserMsg?.content || '').trim().toLowerCase();
  if (!text) return false;

  const isSmallTalk =
    text.split(/\s+/).length <= 4 &&
    /^(hi|hii|hello|hey|heyy|sup|yo|kya haal|kaise ho|kaisi ho|good morning|good night|thanks|thank you|ok|okay|haan|na|bye)[!.?]*$/.test(
      text
    );

  return !isSmallTalk;
}

async function fetchLiveWebContext(query) {
  if (!config.tinyfishApiKey || !config.tinyfishApiKey.trim()) return '';
  try {
    const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(query)}`;
    const res = await fetch('https://agent.tinyfish.ai/v1/automation/run', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': config.tinyfishApiKey.trim(),
      },
      body: JSON.stringify({
        url: searchUrl,
        goal: `Extract the top factual search results and key details answering: "${query}". Return concise plain text facts only.`,
      }),
    });

    if (!res.ok) return '';
    const data = await res.json();
    const resultText =
      typeof data?.result === 'string'
        ? data.result
        : data?.result
          ? JSON.stringify(data.result)
          : '';

    return resultText
      ? `\n\nLive Web Search Results (Use these verified real-world facts to answer accurately; if the topic/scheme does not exist, say so clearly instead of guessing):\n${resultText.slice(0, 3500)}`
      : '';
  } catch (err) {
    console.warn('[WEDNESDAY] TinyFish search failed:', err?.message);
    return '';
  }
}

export async function streamChatResponse(messages, abortSignal, personalization = '') {
  const ai = getClient();
  const contents = formatContents(messages);
  let instruction = buildSystemInstruction(personalization);

  if (needsWebSearch(messages)) {
    const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user');
    const webContext = await fetchLiveWebContext(lastUserMsg?.content || '');
    if (webContext) {
      instruction += webContext;
    }
  }

  return ai.models.generateContentStream({
    model: config.geminiModel,
    contents,
    config: {
      systemInstruction: instruction,
      abortSignal,
    },
  });
}

async function generateFallbackImage(prompt) {
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=1024&height=1024&nologo=true&enhance=true`;
  const response = await fetch(url);
  if (!response.ok) {
    const err = new Error('Fallback image service failed.');
    err.statusCode = 502;
    err.userMessage = 'Image generation service is busy. Please try again.';
    throw err;
  }
  const contentType = response.headers.get('content-type') || 'image/jpeg';
  const arrayBuffer = await response.arrayBuffer();
  return {
    image: {
      mimeType: contentType.split(';')[0],
      data: Buffer.from(arrayBuffer).toString('base64'),
    },
    caption: 'Here is what I painted for you!',
  };
}

/**
 * Generates a new image or edits an existing referenceImage using Gemini Native Image Generation first
 * (for accurate text rendering, lists, posters, and conversational edits), with HF and Pollinations fallbacks.
 */
export async function generateImageFromPrompt(prompt, referenceImage = null) {
  const ai = getClient();
  const hasRef = Boolean(referenceImage?.data && referenceImage?.mimeType);

  const enhancedPrompt = hasRef
    ? `Edit and regenerate the attached image strictly following these instructions: ${prompt}. Preserve the overall subject, layout, and brand identity unless explicitly asked to change them. Render any requested text clearly, accurately, and legibly with clean typography.`
    : `Create a high-quality, visually clean, well-composed graphic/image accurately depicting every detail requested: ${prompt}. If any text, list, numbers, or brand names are mentioned, render all spelling and numbers cleanly, sharply, and legibly.`;

  const geminiImageModels = [
    config.geminiImageModel,
    'gemini-2.5-flash-image',
    'gemini-2.0-flash-exp-image-generation',
  ].filter((m, idx, arr) => Boolean(m) && arr.indexOf(m) === idx);

  for (const modelName of geminiImageModels) {
    try {
      const contents = hasRef
        ? [
            {
              inlineData: {
                mimeType: referenceImage.mimeType,
                data: referenceImage.data,
              },
            },
            { text: enhancedPrompt },
          ]
        : enhancedPrompt;

      const response = await ai.models.generateContent({
        model: modelName,
        contents,
        config: {
          responseModalities: [Modality.IMAGE, Modality.TEXT],
        },
      });

      const parts = response?.candidates?.[0]?.content?.parts || [];
      let textCaption = '';
      let generatedImg = null;

      for (const part of parts) {
        if (part.text) {
          textCaption += part.text;
        }
        if (part.inlineData?.data) {
          generatedImg = {
            mimeType: part.inlineData.mimeType || 'image/png',
            data: part.inlineData.data,
          };
        }
      }

      if (generatedImg) {
        return {
          image: generatedImg,
          caption: textCaption.trim() || (hasRef ? 'Updated the image as you asked!' : 'Here is what I made for you!'),
        };
      }
    } catch (err) {
      console.warn(`[WEDNESDAY] Gemini image model (${modelName}) failed:`, err?.message);
    }
  }

  // Fallback to Hugging Face (text-to-image only)
  if (!hasRef && config.hfApiKey && config.hfApiKey.trim()) {
    try {
      const client = getHfClient();
      const imageBlob = await client.textToImage({
        model: config.hfImageModel,
        inputs: prompt,
        provider: 'auto',
      });
      const arrayBuffer = await imageBlob.arrayBuffer();
      return {
        image: {
          mimeType: imageBlob.type || 'image/png',
          data: Buffer.from(arrayBuffer).toString('base64'),
        },
        caption: 'Here is what I painted for you!',
      };
    } catch (error) {
      console.warn('[WEDNESDAY] HF image failed, falling back:', error?.message);
    }
  }

  return generateFallbackImage(prompt);
}
