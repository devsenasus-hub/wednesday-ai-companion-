const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

/**
 * Checks backend health and configured Gemini models.
 */
export async function checkBackendHealth() {
  const response = await fetch(`${API_BASE}/api/health`);
  if (!response.ok) {
    throw new Error('Backend server is unreachable.');
  }
  return response.json();
}

/**
 * Streams a multi-turn (and multimodal) chat response via Server-Sent Events (SSE).
 */
export async function streamChat({ messages, personalization = '', onChunk, onDone, onError, signal }) {
  try {
    const response = await fetch(`${API_BASE}/api/chat/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        personalization,
        messages: messages.map((m) => ({
          role: m.role,
          content: m.content || '',
          attachments: m.attachments?.map((a) => ({
            name: a.name,
            mimeType: a.mimeType,
            data: a.data,
          })),
        })),
      }),
      signal,
    });

    if (!response.ok) {
      let errorMsg = `Request failed (${response.status}).`;
      try {
        const data = await response.json();
        if (data?.error) errorMsg = data.error;
      } catch {
        // Fallback
      }
      onError(errorMsg);
      return;
    }

    if (!response.body) {
      onError('Streaming is not supported by this browser.');
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;

        const jsonStr = trimmed.slice(5).trim();
        if (!jsonStr) continue;

        try {
          const event = JSON.parse(jsonStr);
          if (event.type === 'chunk' && event.text) {
            onChunk(event.text);
          } else if (event.type === 'error') {
            onError(event.error || 'An error occurred while generating the response.');
            return;
          } else if (event.type === 'done') {
            onDone();
            return;
          }
        } catch {
          // Ignore malformed SSE chunks
        }
      }
    }

    onDone();
  } catch (err) {
    if (err?.name === 'AbortError') {
      onDone();
      return;
    }
    onError(
      err?.message === 'Failed to fetch'
        ? 'Cannot connect to WEDNESDAY backend. Make sure the backend server is running on port 5000.'
        : err?.message || 'Network error occurred.'
    );
  }
}

/**
 * Generates an image from a text prompt (and optional referenceImage for follow-up edits).
 */
export async function generateImage(prompt, signal, referenceImage = null) {
  const response = await fetch(`${API_BASE}/api/image/generate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ prompt, referenceImage }),
    signal,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.error || `Image generation failed (${response.status}).`);
  }
  return data;
}
