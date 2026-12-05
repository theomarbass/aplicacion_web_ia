import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ConfigurationError,
  DEFAULT_MODEL,
  QuotaError,
  ValidationError,
  extractInteractionData,
  generateProgrammingReply,
  resolveModel,
  validateMessage,
} from '../lib/gemini.js';
import { createChatHandler } from '../api/chat.js';

function createMockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(name, value) {
      this.headers[name] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

test('validateMessage rechaza mensajes vacíos y recorta espacios', () => {
  assert.throws(() => validateMessage('   '), ValidationError);
  assert.throws(() => validateMessage(null), ValidationError);
  assert.equal(validateMessage('  ¿Qué es un closure?  '), '¿Qué es un closure?');
});

test('resolveModel reemplaza modelos retirados por DEFAULT_MODEL', () => {
  assert.equal(resolveModel('gemini-2.5-flash'), DEFAULT_MODEL);
  assert.equal(resolveModel('models/gemini-2.5-flash'), DEFAULT_MODEL);
  assert.equal(resolveModel('gemini-4-hydrogen'), 'gemini-4-hydrogen');
});

test('extractInteractionData extrae texto, consultas y citas únicas', () => {
  const result = extractInteractionData({
    output_text: 'Node.js 24 es la versión LTS actual.',
    steps: [
      {
        type: 'google_search_call',
        arguments: { queries: ['nodejs lts version'] },
      },
      {
        type: 'model_output',
        content: [
          {
            type: 'text',
            text: 'Node.js 24 es la versión LTS actual.',
            annotations: [
              {
                type: 'url_citation',
                title: 'Node.js Releases',
                url: 'https://nodejs.org/en/about/previous-releases',
              },
              {
                type: 'url_citation',
                title: 'Duplicado',
                url: 'https://nodejs.org/en/about/previous-releases',
              },
              {
                type: 'url_citation',
                title: 'Vercel Docs',
                url: 'https://vercel.com/docs',
              },
            ],
          },
        ],
      },
    ],
  });

  assert.equal(result.reply, 'Node.js 24 es la versión LTS actual.');
  assert.deepEqual(result.searchQueries, ['nodejs lts version']);
  assert.equal(result.sources.length, 2);
  assert.equal(result.sources[0].title, 'Node.js Releases');
});

test('generateProgrammingReply usa interactions.create con google_search y previous_interaction_id', async () => {
  let capturedCall = null;
  const mockClient = {
    interactions: {
      async create(args) {
        capturedCall = args;
        return {
          id: 'int_123',
          output_text: 'Una promesa representa una operación asíncrona.',
          steps: [
            {
              type: 'google_search_call',
              arguments: { queries: ['javascript promises mdn'] },
            },
            {
              type: 'model_output',
              content: [
                {
                  type: 'text',
                  text: 'Una promesa representa una operación asíncrona.',
                  annotations: [
                    {
                      type: 'url_citation',
                      title: 'MDN Promises',
                      url: 'https://developer.mozilla.org/',
                    },
                  ],
                },
              ],
            },
          ],
        };
      },
    },
  };

  const result = await generateProgrammingReply({
    message: 'Explica las promesas en JS',
    previousInteractionId: 'int_prev',
    useWebSearch: true,
    aiClient: mockClient,
  });

  assert.equal(capturedCall.model, DEFAULT_MODEL);
  assert.equal(capturedCall.previous_interaction_id, 'int_prev');
  assert.deepEqual(capturedCall.tools, [{ type: 'google_search' }]);
  assert.equal(result.interactionId, 'int_123');
  assert.equal(result.reply, 'Una promesa representa una operación asíncrona.');
  assert.equal(result.sources.length, 1);
});

test('generateProgrammingReply falla con ConfigurationError si no hay API key', async () => {
  const originalKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  try {
    await assert.rejects(
      () => generateProgrammingReply({ message: 'Hola', apiKey: '' }),
      ConfigurationError
    );
  } finally {
    if (originalKey !== undefined) {
      process.env.GEMINI_API_KEY = originalKey;
    }
  }
});

test('api/chat rechaza métodos distintos de POST con 405', async () => {
  const handler = createChatHandler();
  const res = createMockRes();
  await handler({ method: 'GET' }, res);
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.Allow, 'POST');
});

test('api/chat devuelve 400 si el mensaje está vacío y 200 si es válido', async () => {
  const handler = createChatHandler(async ({ message }) => {
    if (!message || !message.trim()) {
      throw new ValidationError('El mensaje no puede estar vacío.');
    }
    return {
      reply: 'Respuesta OK',
      sources: [],
      searchQueries: [],
      model: DEFAULT_MODEL,
      interactionId: 'int_ok',
    };
  });

  const badRes = createMockRes();
  await handler({ method: 'POST', body: { message: '   ' } }, badRes);
  assert.equal(badRes.statusCode, 400);

  const okRes = createMockRes();
  await handler({ method: 'POST', body: { message: '¿Qué es REST?' } }, okRes);
  assert.equal(okRes.statusCode, 200);
  assert.equal(okRes.body.reply, 'Respuesta OK');
  assert.equal(okRes.body.interactionId, 'int_ok');
});

test('generateProgrammingReply lanza QuotaError "Versión disponible de pago." si internet falla con 429', async () => {
  const mockClient = {
    interactions: {
      async create() {
        const err = new Error('429 You exceeded your current quota');
        err.status = 429;
        throw err;
      },
    },
  };

  await assert.rejects(
    () =>
      generateProgrammingReply({
        message: 'Últimas noticias de JS',
        useWebSearch: true,
        aiClient: mockClient,
      }),
    (err) => err instanceof QuotaError && err.message === 'Versión disponible de pago.'
  );
});

test('api/chat devuelve 429 con mensaje claro cuando ocurre QuotaError', async () => {
  const handler = createChatHandler(async () => {
    throw new QuotaError('Versión disponible de pago.');
  });

  const res = createMockRes();
  await handler({ method: 'POST', body: { message: 'Hola', useWebSearch: true } }, res);
  assert.equal(res.statusCode, 429);
  assert.equal(res.body.error, 'Versión disponible de pago.');
});
