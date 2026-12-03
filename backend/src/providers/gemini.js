'use strict';

/**
 * Google Gemini image generation/editing (REST, generateContent). The model is configurable because
 * Google renames image models often: set GEMINI_IMAGE_MODEL to the one your key can use.
 * The API key stays on this server; the app never sees it.
 */
const DEFAULT_MODEL = 'gemini-2.5-flash-image';

function gemini({ key, model = DEFAULT_MODEL, fetchImpl = fetch, timeoutMs = 90000 } = {}) {
  return {
    id: 'gemini',
    configured: !!key,
    model,
    /**
     * @param {{ prompt: string, images: { mimeType: string, data: string }[], aspectRatio?: string }} req
     * @returns {Promise<{ mimeType: string, data: string }>}
     */
    async generate({ prompt, images, aspectRatio }) {
      if (!key) throw Object.assign(new Error('Gemini is not configured on the server'), { status: 503 });
      const body = {
        contents: [
          {
            role: 'user',
            parts: [{ text: prompt }, ...images.map((im) => ({ inline_data: { mime_type: im.mimeType, data: im.data } }))],
          },
        ],
        generationConfig: {
          responseModalities: ['IMAGE'],
          ...(aspectRatio ? { imageConfig: { aspectRatio } } : {}),
        },
      };
      const res = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = (json && json.error && json.error.message) || `HTTP ${res.status}`;
        throw Object.assign(new Error(`Gemini: ${msg}`), { status: 502 });
      }
      const parts = (((json.candidates || [])[0] || {}).content || {}).parts || [];
      for (const p of parts) {
        const d = p.inlineData || p.inline_data;
        if (d && d.data) return { mimeType: d.mimeType || d.mime_type || 'image/png', data: d.data };
      }
      const reason = ((json.candidates || [])[0] || {}).finishReason || (json.promptFeedback && json.promptFeedback.blockReason);
      throw Object.assign(new Error(`Gemini returned no image${reason ? ` (${reason})` : ''}`), { status: 502 });
    },
  };
}

module.exports = { gemini, DEFAULT_MODEL };
