import {
  ConfigurationError,
  QuotaError,
  ValidationError,
  generateProgrammingReply,
} from '../lib/gemini.js';

function parseRequestBody(body) {
  if (!body) {
    return {};
  }
  if (typeof body === 'string') {
    try {
      return JSON.parse(body);
    } catch {
      throw new ValidationError('El cuerpo de la petición no es un JSON válido.');
    }
  }
  if (typeof body === 'object') {
    return body;
  }
  throw new ValidationError('Formato de petición no soportado.');
}

/**
 * Creates a Vercel-compatible (req, res) handler with injectable reply generator for testing.
 */
export function createChatHandler(replyGenerator = generateProgrammingReply) {
  return async function handler(req, res) {
    if (req.method !== 'POST') {
      res.setHeader?.('Allow', 'POST');
      return res.status(405).json({ error: 'Método no permitido. Usa POST.' });
    }

    try {
      const payload = parseRequestBody(req.body);
      const { message, previousInteractionId = null, useWebSearch = false } = payload;

      const result = await replyGenerator({
        message,
        previousInteractionId,
        useWebSearch: Boolean(useWebSearch),
      });

      return res.status(200).json(result);
    } catch (error) {
      if (error instanceof ValidationError) {
        return res.status(400).json({ error: error.message });
      }
      if (error instanceof ConfigurationError) {
        return res.status(500).json({ error: error.message });
      }
      if (error instanceof QuotaError) {
        return res.status(429).json({ error: error.message });
      }

      console.error('Error en /api/chat:', error?.message || error);
      return res.status(502).json({
        error: 'No se pudo obtener respuesta de Gemini API. Verifica tu clave o intenta nuevamente.',
      });
    }
  };
}

export default createChatHandler();
