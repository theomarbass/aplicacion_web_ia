import { GoogleGenAI } from '@google/genai';

export const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const MAX_MESSAGE_LENGTH = 8000;
const DEPRECATED_MODEL_PREFIXES = ['gemini-1.5-', 'gemini-2.0-', 'gemini-2.5-'];

export const PROGRAMMING_SYSTEM_INSTRUCTION = [
  'Eres CodeMentor IA, un asistente experto en programación, desarrollo de software y ciencias de la computación.',
  'Responde siempre en español de forma clara, estructurada y didáctica.',
  'Cuando expliques conceptos o errores, incluye ejemplos de código limpios usando bloques Markdown con el lenguaje especificado.',
  'Si se trata de preguntas sobre versiones recientes, frameworks, APIs o documentación actual, aprovecha la búsqueda web cuando esté disponible y mantén precisión técnica.'
].join(' ');

export class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
  }
}

export class ConfigurationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ConfigurationError';
  }
}

export class QuotaError extends Error {
  constructor(message) {
    super(message);
    this.name = 'QuotaError';
  }
}

function isQuotaOrRateLimitError(error) {
  const status = error?.status ?? error?.statusCode ?? error?.code;
  if (status === 429 || status === '429') return true;
  const msg = String(error?.message || '');
  return (
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.toLowerCase().includes('exceeded your current quota')
  );
}

/**
 * Validates and normalizes the incoming user prompt.
 */
export function validateMessage(message) {
  if (typeof message !== 'string' || message.trim().length === 0) {
    throw new ValidationError('El mensaje no puede estar vacío.');
  }

  const trimmed = message.trim();
  if (trimmed.length > MAX_MESSAGE_LENGTH) {
    throw new ValidationError(`El mensaje supera el límite de ${MAX_MESSAGE_LENGTH} caracteres.`);
  }

  return trimmed;
}

/**
 * Resolves a supported Gemini model name, falling back to DEFAULT_MODEL if deprecated.
 */
export function resolveModel(requestedModel) {
  if (typeof requestedModel !== 'string' || requestedModel.trim().length === 0) {
    return DEFAULT_MODEL;
  }
  const normalized = requestedModel.trim().replace(/^models\//, '');
  if (DEPRECATED_MODEL_PREFIXES.some((prefix) => normalized.startsWith(prefix))) {
    return DEFAULT_MODEL;
  }
  return normalized;
}

/**
 * Extracts reply text, search queries, and deduplicated URL citations from an Interaction.
 */
export function extractInteractionData(interaction) {
  const steps = Array.isArray(interaction?.steps) ? interaction.steps : [];

  let reply = typeof interaction?.output_text === 'string' ? interaction.output_text.trim() : '';
  if (!reply) {
    const textChunks = [];
    for (const step of steps) {
      if (step?.type === 'model_output' && Array.isArray(step.content)) {
        for (const part of step.content) {
          if (part?.type === 'text' && typeof part.text === 'string') {
            textChunks.push(part.text);
          }
        }
      }
    }
    reply = textChunks.join('').trim();
  }

  const searchQueries = [];
  const seenUrls = new Set();
  const sources = [];

  for (const step of steps) {
    if (step?.type === 'google_search_call' && Array.isArray(step.arguments?.queries)) {
      for (const query of step.arguments.queries) {
        if (typeof query === 'string' && query.trim().length > 0) {
          searchQueries.push(query.trim());
        }
      }
    }

    if (step?.type === 'model_output' && Array.isArray(step.content)) {
      for (const part of step.content) {
        if (!Array.isArray(part?.annotations)) continue;
        for (const annotation of part.annotations) {
          const url = annotation?.url;
          if (
            annotation?.type === 'url_citation' &&
            typeof url === 'string' &&
            url.startsWith('http') &&
            !seenUrls.has(url)
          ) {
            seenUrls.add(url);
            sources.push({
              title:
                typeof annotation.title === 'string' && annotation.title.trim()
                  ? annotation.title.trim()
                  : url,
              url,
            });
          }
        }
      }
    }
  }

  return { reply, sources, searchQueries };
}

/**
 * Calls Google Gemini Interactions API for a programming Q&A response.
 */
export async function generateProgrammingReply({
  message,
  previousInteractionId = null,
  useWebSearch = false,
  model = process.env.GEMINI_MODEL || DEFAULT_MODEL,
  apiKey = process.env.GEMINI_API_KEY,
  aiClient = null,
}) {
  const input = validateMessage(message);
  const selectedModel = resolveModel(model);

  let client = aiClient;
  if (!client) {
    if (typeof apiKey !== 'string' || apiKey.trim().length === 0) {
      throw new ConfigurationError(
        'Falta configurar GEMINI_API_KEY en las variables de entorno del servidor.'
      );
    }
    client = new GoogleGenAI({ apiKey: apiKey.trim() });
  }

  const params = {
    model: selectedModel,
    input,
    system_instruction: PROGRAMMING_SYSTEM_INSTRUCTION,
  };

  if (typeof previousInteractionId === 'string' && previousInteractionId.trim().length > 0) {
    params.previous_interaction_id = previousInteractionId.trim();
  }

  if (useWebSearch) {
    params.tools = [{ type: 'google_search' }];
  }

  let interaction;
  try {
    interaction = await client.interactions.create(params);
  } catch (error) {
    if (isQuotaOrRateLimitError(error)) {
      throw new QuotaError(
        useWebSearch
          ? 'Versión disponible de pago.'
          : 'Límite de cuota alcanzado en Gemini API. Espera un momento o revisa tu plan en Google AI Studio.'
      );
    }
    throw error;
  }

  const { reply, sources, searchQueries } = extractInteractionData(interaction);

  if (!reply) {
    throw new Error('El modelo no devolvió contenido en la respuesta.');
  }

  return {
    reply,
    sources,
    searchQueries,
    model: selectedModel,
    interactionId: typeof interaction?.id === 'string' ? interaction.id : null,
  };
}
