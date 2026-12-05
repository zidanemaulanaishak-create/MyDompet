const ALLOWED_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'application/pdf',
]);

const OPENROUTER_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const ALLOWED_CATEGORIES = [
  'food',
  'shopping',
  'transport',
  'bills',
  'health',
  'entertainment',
  'education',
  'personal',
  'gift',
  'other',
];

const DEFAULT_GEMINI_MODELS = [
  'gemini-3.6-flash',
  'gemini-3.8-flash',
  'gemini-3.5-flash',
  'gemini-2.5-flash',
];

const DEFAULT_OPENROUTER_MODEL = 'nvidia/nemotron-3.5-super-vl:free';
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const MAX_BASE64_LENGTH = 7_000_000;
const REQUEST_TIMEOUT_MS = 30_000;
const TOTAL_TIMEOUT_MS = 90_000;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type ErrorCode = 'BAD_INPUT' | 'NO_KEY' | 'RATE_LIMIT' | 'API' | 'NOT_RECEIPT';
type Provider = 'gemini' | 'openrouter';

interface OcrResult {
  isReceipt: true;
  amount: number;
  merchant: string;
  date: string;
  categoryId: string;
  confidence: number;
}

interface ProviderSuccess {
  ok: true;
  raw: Record<string, unknown>;
  provider: Provider;
  model: string;
}

interface ProviderFailure {
  ok: false;
  code: ErrorCode;
  message: string;
  retryable: boolean;
  rateLimited: boolean;
}

type ProviderAttempt = ProviderSuccess | ProviderFailure;

const GEMINI_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    isReceipt: {
      type: 'BOOLEAN',
      description: 'True only when the image is a purchase receipt or invoice.',
    },
    amount: {
      type: 'INTEGER',
      description: 'Final total amount actually paid, in whole rupiah. Never subtotal, cash tendered, or change.',
    },
    merchant: {
      type: 'STRING',
      description: 'Store or merchant name from the receipt header. Empty string when unreadable.',
    },
    date: {
      type: 'STRING',
      description: 'Transaction date formatted as YYYY-MM-DD. Empty string when unreadable.',
    },
    categoryId: {
      type: 'STRING',
      enum: ALLOWED_CATEGORIES,
      description: 'Best matching expense category id.',
    },
    confidence: {
      type: 'NUMBER',
      description: 'Confidence from 0 to 1 that the extracted fields are correct.',
    },
  },
  required: ['isReceipt', 'amount', 'merchant', 'date', 'categoryId', 'confidence'],
  propertyOrdering: ['isReceipt', 'amount', 'merchant', 'date', 'categoryId', 'confidence'],
};

const OPENROUTER_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    isReceipt: {
      type: 'boolean',
      description: 'True only when the image is a purchase receipt or invoice.',
    },
    amount: {
      type: 'integer',
      description: 'Final total amount actually paid, in whole rupiah. Never subtotal, cash tendered, or change.',
    },
    merchant: {
      type: 'string',
      description: 'Store or merchant name from the receipt header. Empty string when unreadable.',
    },
    date: {
      type: 'string',
      description: 'Transaction date formatted as YYYY-MM-DD. Empty string when unreadable.',
    },
    categoryId: {
      type: 'string',
      enum: ALLOWED_CATEGORIES,
      description: 'Best matching expense category id.',
    },
    confidence: {
      type: 'number',
      description: 'Confidence from 0 to 1 that the extracted fields are correct.',
    },
  },
  required: ['isReceipt', 'amount', 'merchant', 'date', 'categoryId', 'confidence'],
  additionalProperties: false,
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function fail(error: ErrorCode, message: string, status: number): Response {
  return json({ ok: false, error, message }, status);
}

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}

function splitList(value: string | undefined): string[] {
  return unique(
    (value ?? '')
      .split(/[\s,]+/)
      .map((item) => item.trim())
      .filter(Boolean)
  );
}

function geminiApiKeys(): string[] {
  const keys = splitList(Deno.env.get('GEMINI_API_KEYS'));
  if (keys.length > 0) return keys;
  const key = Deno.env.get('GEMINI_API_KEY')?.trim();
  return key ? [key] : [];
}

function geminiModels(): string[] {
  const configured = splitList(Deno.env.get('GEMINI_OCR_MODELS'));
  if (configured.length > 0) return configured;
  const primary = Deno.env.get('GEMINI_OCR_MODEL')?.trim() ?? '';
  return unique([primary, ...DEFAULT_GEMINI_MODELS].filter(Boolean));
}

function openRouterModel(): string {
  return Deno.env.get('OPENROUTER_OCR_MODEL')?.trim() || DEFAULT_OPENROUTER_MODEL;
}

function providerOrder(): Provider[] {
  const configured = splitList(Deno.env.get('OCR_PROVIDER_ORDER')).filter(
    (value): value is Provider => value === 'gemini' || value === 'openrouter'
  );
  return configured.length > 0 ? unique(configured) : ['gemini', 'openrouter'];
}

function buildPrompt(locale: string, todayIso: string): string {
  if (locale === 'en') {
    return `You extract structured data from a purchase receipt photo.
Read the receipt carefully. Return the FINAL total actually paid by the customer.
Never return the subtotal, tax line, cash tendered, or change amount as the total.
Use the transaction date printed on the receipt. Today is ${todayIso}; if the date is unreadable use today's date.
Pick the single best category id from the allowed list.
If the image is not a receipt or invoice, set isReceipt to false and use 0 for amount.
Do not invent values. Leave merchant as an empty string when unreadable.`;
  }
  return `Kamu mengekstrak data terstruktur dari foto struk belanja.
Baca struk dengan teliti. Kembalikan TOTAL akhir yang benar-benar dibayar pelanggan.
Jangan pernah memakai subtotal, baris pajak, uang tunai, atau kembalian sebagai total.
Gunakan tanggal transaksi yang tercetak di struk. Hari ini ${todayIso}; jika tanggal tidak terbaca pakai tanggal hari ini.
Pilih satu id kategori yang paling cocok dari daftar yang diizinkan.
Jika gambar bukan struk atau invoice, set isReceipt menjadi false dan amount 0.
Jangan mengarang nilai. Kosongkan merchant jika tidak terbaca.`;
}

function parseJsonObject(text: string): Record<string, unknown> | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  const candidates = [trimmed];
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) candidates.push(fenced[1].trim());

  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    candidates.push(trimmed.slice(firstBrace, lastBrace + 1));
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      continue;
    }
  }

  return null;
}

function normalize(raw: Record<string, unknown> | null, todayIso: string): OcrResult | null {
  if (!raw || raw.isReceipt !== true) return null;

  const rawAmount = typeof raw.amount === 'number' ? raw.amount : Number(raw.amount);
  const amount = Number.isFinite(rawAmount) ? Math.max(0, Math.round(rawAmount)) : 0;

  const merchant =
    typeof raw.merchant === 'string' ? raw.merchant.trim().slice(0, 120) : '';

  const date =
    typeof raw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date.trim())
      ? raw.date.trim()
      : todayIso;

  const categoryId =
    typeof raw.categoryId === 'string' && ALLOWED_CATEGORIES.includes(raw.categoryId)
      ? raw.categoryId
      : 'other';

  const rawConfidence = typeof raw.confidence === 'number' ? raw.confidence : Number(raw.confidence);
  const confidence = Number.isFinite(rawConfidence)
    ? Math.min(1, Math.max(0, rawConfidence))
    : 0.5;

  return { isReceipt: true, amount, merchant, date, categoryId, confidence };
}

async function readFailureMessage(res: Response, fallback: string): Promise<string> {
  try {
    const raw = await res.text();
    if (!raw) return fallback;
    try {
      const parsed = JSON.parse(raw);
      const message = parsed?.error?.message ?? parsed?.message;
      if (typeof message === 'string' && message.trim()) {
        return message.trim().slice(0, 240);
      }
    } catch {
      return raw.trim().slice(0, 240) || fallback;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

function geminiText(data: any): string {
  return (
    data?.candidates?.[0]?.content?.parts
      ?.map((part: any) => (typeof part?.text === 'string' ? part.text : ''))
      .join('')
      .trim() ?? ''
  );
}

function openRouterText(data: any): string {
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content.trim();
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (typeof part?.text === 'string') return part.text;
        return '';
      })
      .join('')
      .trim();
  }
  return '';
}

async function attemptGemini(opts: {
  apiKey: string;
  model: string;
  imageBase64: string;
  mimeType: string;
  locale: string;
  todayIso: string;
}): Promise<ProviderAttempt> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${opts.model}:generateContent`;

  const body = {
    systemInstruction: { parts: [{ text: buildPrompt(opts.locale, opts.todayIso) }] },
    contents: [
      {
        role: 'user',
        parts: [
          { inline_data: { mime_type: opts.mimeType, data: opts.imageBase64 } },
          {
            text:
              opts.locale === 'en'
                ? 'Extract the receipt data as JSON.'
                : 'Ekstrak data struk dalam format JSON.',
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.1,
      maxOutputTokens: 512,
      responseMimeType: 'application/json',
      responseSchema: GEMINI_RESPONSE_SCHEMA,
      thinkingConfig: { thinkingBudget: 0 },
    },
  };

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': opts.apiKey,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    const aborted =
      error instanceof Error &&
      (error.name === 'AbortError' || error.name === 'TimeoutError');
    return {
      ok: false,
      code: 'API',
      message: aborted ? 'Gemini request timed out.' : 'Could not reach Gemini.',
      retryable: true,
      rateLimited: false,
    };
  }

  if (res.status === 429) {
    return {
      ok: false,
      code: 'RATE_LIMIT',
      message: 'Gemini quota is temporarily exhausted.',
      retryable: true,
      rateLimited: true,
    };
  }

  if (!res.ok) {
    const message = await readFailureMessage(res, `Gemini failed (HTTP ${res.status}).`);
    const authError = res.status === 401 || res.status === 403;
    return {
      ok: false,
      code: authError ? 'NO_KEY' : 'API',
      message,
      retryable:
        authError ||
        res.status === 400 ||
        res.status === 404 ||
        res.status === 408 ||
        res.status >= 500,
      rateLimited: false,
    };
  }

  let data: any;
  try {
    data = await res.json();
  } catch {
    return {
      ok: false,
      code: 'API',
      message: 'Gemini returned an invalid response.',
      retryable: true,
      rateLimited: false,
    };
  }

  if (data?.promptFeedback?.blockReason) {
    return {
      ok: false,
      code: 'API',
      message: 'Request was blocked by the content filter.',
      retryable: false,
      rateLimited: false,
    };
  }

  const text = geminiText(data);
  if (!text) {
    return {
      ok: false,
      code: 'API',
      message: 'Gemini returned no text.',
      retryable: true,
      rateLimited: false,
    };
  }

  const raw = parseJsonObject(text);
  if (!raw) {
    return {
      ok: false,
      code: 'API',
      message: 'Gemini returned invalid JSON.',
      retryable: true,
      rateLimited: false,
    };
  }

  return { ok: true, raw, provider: 'gemini', model: opts.model };
}

async function sendOpenRouter(
  body: Record<string, unknown>,
  apiKey: string
): Promise<Response> {
  return fetch(OPENROUTER_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      'HTTP-Referer': 'https://mydompet.app',
      'X-Title': 'MyDompet',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
}

async function attemptOpenRouter(opts: {
  apiKey: string;
  model: string;
  imageBase64: string;
  mimeType: string;
  locale: string;
  todayIso: string;
}): Promise<ProviderAttempt> {
  if (opts.mimeType !== 'application/pdf' && !OPENROUTER_IMAGE_MIME.has(opts.mimeType)) {
    return {
      ok: false,
      code: 'API',
      message: 'OpenRouter does not support this image format.',
      retryable: false,
      rateLimited: false,
    };
  }

  const dataUrl = `data:${opts.mimeType};base64,${opts.imageBase64}`;
  const mediaPart =
    opts.mimeType === 'application/pdf'
      ? { type: 'file', file: { filename: 'receipt.pdf', file_data: dataUrl } }
      : { type: 'image_url', image_url: { url: dataUrl } };

  const body: Record<string, unknown> = {
    model: opts.model,
    messages: [
      { role: 'system', content: buildPrompt(opts.locale, opts.todayIso) },
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text:
              opts.locale === 'en'
                ? 'Extract the receipt data as JSON.'
                : 'Ekstrak data struk dalam format JSON.',
          },
          mediaPart,
        ],
      },
    ],
    temperature: 0.1,
    max_tokens: 1024,
    stream: false,
    reasoning: { enabled: false },
    response_format: {
      type: 'json_schema',
      json_schema: {
        name: 'receipt_extraction',
        strict: true,
        schema: OPENROUTER_RESPONSE_SCHEMA,
      },
    },
  };

  let res: Response;
  try {
    res = await sendOpenRouter(body, opts.apiKey);
  } catch (error) {
    const aborted =
      error instanceof Error &&
      (error.name === 'AbortError' || error.name === 'TimeoutError');
    return {
      ok: false,
      code: 'API',
      message: aborted ? 'OpenRouter request timed out.' : 'Could not reach OpenRouter.',
      retryable: true,
      rateLimited: false,
    };
  }

  if (res.status === 400) {
    await readFailureMessage(res, 'OpenRouter rejected the request.');
    const retryBody = { ...body };
    delete retryBody.response_format;
    delete retryBody.reasoning;
    try {
      res = await sendOpenRouter(retryBody, opts.apiKey);
    } catch (error) {
      const aborted =
        error instanceof Error &&
        (error.name === 'AbortError' || error.name === 'TimeoutError');
      return {
        ok: false,
        code: 'API',
        message: aborted ? 'OpenRouter request timed out.' : 'Could not reach OpenRouter.',
        retryable: true,
        rateLimited: false,
      };
    }
  }

  if (res.status === 429) {
    return {
      ok: false,
      code: 'RATE_LIMIT',
      message: 'OpenRouter quota is temporarily exhausted.',
      retryable: true,
      rateLimited: true,
    };
  }

  if (res.status === 401 || res.status === 402 || res.status === 403) {
    const message = await readFailureMessage(res, 'OpenRouter authentication or billing failed.');
    return {
      ok: false,
      code: 'NO_KEY',
      message,
      retryable: false,
      rateLimited: false,
    };
  }

  if (!res.ok) {
    const message = await readFailureMessage(res, `OpenRouter failed (HTTP ${res.status}).`);
    return {
      ok: false,
      code: 'API',
      message,
      retryable: res.status === 408 || res.status === 404 || res.status >= 500,
      rateLimited: false,
    };
  }

  let data: any;
  try {
    data = await res.json();
  } catch {
    return {
      ok: false,
      code: 'API',
      message: 'OpenRouter returned an invalid response.',
      retryable: true,
      rateLimited: false,
    };
  }

  const text = openRouterText(data);
  if (!text) {
    return {
      ok: false,
      code: 'API',
      message: 'OpenRouter returned no text.',
      retryable: true,
      rateLimited: false,
    };
  }

  const raw = parseJsonObject(text);
  if (!raw) {
    return {
      ok: false,
      code: 'API',
      message: 'OpenRouter returned invalid JSON.',
      retryable: true,
      rateLimited: false,
    };
  }

  return { ok: true, raw, provider: 'openrouter', model: opts.model };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return fail('BAD_INPUT', 'Method not allowed.', 405);
  }

  let payload: { imageBase64?: unknown; mimeType?: unknown; locale?: unknown };
  try {
    payload = await req.json();
  } catch {
    return fail('BAD_INPUT', 'Invalid JSON body.', 400);
  }

  const mimeType = typeof payload.mimeType === 'string' ? payload.mimeType.toLowerCase() : '';
  const rawBase64 = typeof payload.imageBase64 === 'string' ? payload.imageBase64 : '';
  const locale = payload.locale === 'en' ? 'en' : 'id';

  if (!rawBase64) {
    return fail('BAD_INPUT', 'imageBase64 is required.', 400);
  }
  if (!ALLOWED_MIME.has(mimeType)) {
    return fail('BAD_INPUT', `Unsupported mimeType: ${mimeType || '(empty)'}.`, 400);
  }

  const imageBase64 = rawBase64.includes(',')
    ? rawBase64.slice(rawBase64.indexOf(',') + 1)
    : rawBase64;

  if (imageBase64.length > MAX_BASE64_LENGTH) {
    return fail('BAD_INPUT', 'Image is too large after encoding.', 413);
  }

  const keys = geminiApiKeys();
  const models = geminiModels();
  const openRouterKey = Deno.env.get('OPENROUTER_API_KEY')?.trim() ?? '';
  const order = providerOrder();

  if (keys.length === 0 && !openRouterKey) {
    return fail('NO_KEY', 'No OCR provider key is configured.', 500);
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  const startedAt = Date.now();
  let sawRateLimit = false;
  let lastCode: ErrorCode = 'API';
  let lastMessage = 'OCR service failed.';

  const canContinue = () => Date.now() - startedAt < TOTAL_TIMEOUT_MS;

  for (const provider of order) {
    if (!canContinue()) break;

    if (provider === 'gemini') {
      if (keys.length === 0) continue;

      for (const model of models) {
        if (!canContinue()) break;

        for (const apiKey of keys) {
          if (!canContinue()) break;

          const attempt = await attemptGemini({
            apiKey,
            model,
            imageBase64,
            mimeType,
            locale,
            todayIso,
          });

          console.log(
            JSON.stringify({
              event: 'ocr_attempt',
              provider: 'gemini',
              model,
              ok: attempt.ok,
              code: attempt.ok ? null : attempt.code,
            })
          );

          if (attempt.ok) {
            const result = normalize(attempt.raw, todayIso);
            if (!result) {
              return fail('NOT_RECEIPT', 'The image does not look like a receipt.', 422);
            }
            return json({
              ok: true,
              result,
              provider: attempt.provider,
              model: attempt.model,
            });
          }

          lastCode = attempt.code;
          lastMessage = attempt.message;
          if (attempt.rateLimited) sawRateLimit = true;
          if (!attempt.retryable) break;
        }
      }
    }

    if (provider === 'openrouter') {
      if (!openRouterKey) continue;

      const model = openRouterModel();
      const attempt = await attemptOpenRouter({
        apiKey: openRouterKey,
        model,
        imageBase64,
        mimeType,
        locale,
        todayIso,
      });

      console.log(
        JSON.stringify({
          event: 'ocr_attempt',
          provider: 'openrouter',
          model,
          ok: attempt.ok,
          code: attempt.ok ? null : attempt.code,
        })
      );

      if (attempt.ok) {
        const result = normalize(attempt.raw, todayIso);
        if (!result) {
          return fail('NOT_RECEIPT', 'The image does not look like a receipt.', 422);
        }
        return json({
          ok: true,
          result,
          provider: attempt.provider,
          model: attempt.model,
        });
      }

      lastCode = attempt.code;
      lastMessage = attempt.message;
      if (attempt.rateLimited) sawRateLimit = true;
    }
  }

  if (lastCode === 'NO_KEY') {
    return fail('NO_KEY', lastMessage, 500);
  }

  if (sawRateLimit) {
    return fail('RATE_LIMIT', 'OCR quota is temporarily exhausted.', 429);
  }

  if (!canContinue()) {
    return fail('API', 'OCR request timed out.', 504);
  }

  return fail('API', lastMessage, 502);
});
