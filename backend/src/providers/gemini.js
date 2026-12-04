'use strict';

/**
 * Google Gemini image generation/editing (REST, generateContent). The model is configurable because
 * Google renames image models often: set GEMINI_IMAGE_MODEL to the one your key can use.
 * The API key stays on this server; the app never sees it.
 */
/** Cheapest image model that still makes clean product shots (tested). Override with GEMINI_IMAGE_MODEL. */
const DEFAULT_MODEL = 'gemini-3.1-flash-lite-image';
/** Cheap multimodal text model for detecting and tagging items. Override with GEMINI_TEXT_MODEL. */
const DEFAULT_TEXT_MODEL = 'gemini-3.1-flash-lite';
/** "On me" try-on: the lite model slims people and loses fine patterns; this one keeps body and identity (tested). */
const DEFAULT_IDENTITY_MODEL = 'gemini-3.1-flash-image';

function gemini({ key, model = DEFAULT_MODEL, textModel = DEFAULT_TEXT_MODEL, identityModel = DEFAULT_IDENTITY_MODEL, fetchImpl = fetch, timeoutMs = 90000 } = {}) {
  const call = async (m, body) => {
    const res = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, {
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
    return json;
  };
  return {
    id: 'gemini',
    configured: !!key,
    model,
    textModel,
    /** Structured JSON answer about images (detection + tags). */
    async analyze({ prompt, images, schema }) {
      if (!key) throw Object.assign(new Error('Gemini is not configured on the server'), { status: 503 });
      const json = await call(textModel, {
        contents: [{ role: 'user', parts: [{ text: prompt }, ...images.map((im) => ({ inline_data: { mime_type: im.mimeType, data: im.data } }))] }],
        generationConfig: { responseMimeType: 'application/json', responseSchema: schema, temperature: 0.1 },
      });
      const text = ((((json.candidates || [])[0] || {}).content || {}).parts || []).map((p) => p.text || '').join('');
      try {
        return JSON.parse(text);
      } catch {
        throw Object.assign(new Error('Gemini returned unreadable JSON'), { status: 502 });
      }
    },
    /**
     * @param {{ prompt: string, images: { mimeType: string, data: string }[], aspectRatio?: string }} req
     * @returns {Promise<{ mimeType: string, data: string }>}
     */
    async generate({ prompt, images, aspectRatio, keepIdentity = false }) {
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
      const json = await call(keepIdentity ? identityModel : model, body);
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

module.exports = { gemini, DEFAULT_MODEL, DEFAULT_TEXT_MODEL };
