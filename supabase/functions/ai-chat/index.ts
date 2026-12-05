const DEFAULT_GEMINI_MODELS = [
  'gemini-3.6-flash',
  'gemini-3.5-flash',
  'gemini-2.5-flash',
];

const DEFAULT_OPENROUTER_MODELS = [
  'nvidia/nemotron-3.5-lightning:free',
  'nvidia/nemotron-3-ultra-550b-a55b:free',
  'baidu/ernie-5.5-flash-preview:free',
];

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const REQUEST_TIMEOUT_MS = 25_000;
const TOTAL_TIMEOUT_MS = 70_000;
const MAX_SYSTEM_CHARS = 30_000;
const MAX_HISTORY_TURNS = 20;
const MAX_HISTORY_CHARS = 30_000;
const MAX_TURN_CHARS = 4_000;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type ErrorCode = 'BAD_INPUT' | 'NO_KEY' | 'RATE_LIMIT' | 'API';
type Provider = 'gemini' | 'openrouter';

interface ChatTurn {
  role: 'user' | 'model';
  text: string;
}

interface ChatInput {
  systemPrompt: string;
  history: ChatTurn[];
}

interface AttemptSuccess {
  ok: true;
  text: string;
  provider: Provider;
  model: string;
}

interface AttemptFailure {
  ok: false;
  code: ErrorCode;
  message: string;
  rateLimited: boolean;
}

type Attempt = AttemptSuccess | AttemptFailure;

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
  const configured = splitList(Deno.env.get('GEMINI_CHAT_API_KEYS'));
  if (configured.length > 0) return configured;
  const shared = splitList(Deno.env.get('GEMINI_API_KEYS'));
  if (shared.length > 0) return shared;
  const key = Deno.env.get('GEMINI_API_KEY')?.trim();
  return key ? [key] : [];
}

function geminiModels(): string[] {
  const configured = splitList(Deno.env.get('GEMINI_CHAT_MODELS'));
  if (configured.length > 0) return configured;
  const primary = Deno.env.get('GEMINI_CHAT_MODEL')?.trim() ?? '';
  return unique([primary, ...DEFAULT_GEMINI_MODELS].filter(Boolean));
}

function openRouterApiKey(): string {
  return (
    Deno.env.get('OPENROUTER_CHAT_API_KEY')?.trim() ||
    Deno.env.get('OPENROUTER_API_KEY')?.trim() ||
    ''
  );
}

function openRouterModels(): string[] {
  const configured = splitList(Deno.env.get('OPENROUTER_CHAT_MODELS'));
  if (configured.length > 0) return configured;
  const primary = Deno.env.get('OPENROUTER_CHAT_MODEL')?.trim() ?? '';
  return unique([primary, ...DEFAULT_OPENROUTER_MODELS].filter(Boolean));
}

function providerOrder(): Provider[] {
  const configured = splitList(Deno.env.get('AI_PROVIDER_ORDER')).filter(
    (value): value is Provider => value === 'gemini' || value === 'openrouter'
  );
  return configured.length > 0 ? unique(configured) : ['gemini', 'openrouter'];
}

function normalizeInput(raw: unknown): ChatInput | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as { systemPrompt?: unknown; history?: unknown };
  if (typeof value.systemPrompt !== 'string') return null;

  const systemPrompt = value.systemPrompt.trim();
  if (!systemPrompt || systemPrompt.length > MAX_SYSTEM_CHARS) return null;
  if (!Array.isArray(value.history)) return null;

  const turns: ChatTurn[] = [];
  for (const item of value.history) {
    if (!item || typeof item !== 'object') continue;
    const turn = item as { role?: unknown; text?: unknown };
    if (typeof turn.text !== 'string') continue;
    const text = turn.text.trim().slice(0, MAX_TURN_CHARS);
    if (!text) continue;
    const role = turn.role === 'user' ? 'user' : 'model';
    turns.push({ role, text });
  }

  if (turns.length === 0) return null;

  const trimmed = turns.slice(-MAX_HISTORY_TURNS);
  const bounded: ChatTurn[] = [];
  let total = 0;
  for (let i = trimmed.length - 1; i >= 0; i -= 1) {
    const turn = trimmed[i];
    if (total + turn.text.length > MAX_HISTORY_CHARS) break;
    bounded.unshift(turn);
    total += turn.text.length;
  }

  if (bounded.length === 0) return null;
  return { systemPrompt, history: bounded };
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  parentSignal?: AbortSignal
): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onAbort = () => controller.abort();

  if (parentSignal) {
    if (parentSignal.aborted) controller.abort();
    else parentSignal.addEventListener('abort', onAbort, { once: true });
  }

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (error) {
    if (timedOut) throw new Error('timeout');
    throw error;
  } finally {
    clearTimeout(timer);
    if (parentSignal) parentSignal.removeEventListener('abort', onAbort);
  }
}

function geminiBody(input: ChatInput) {
  return {
    systemInstruction: { parts: [{ text: input.systemPrompt }] },
    contents: input.history.map((turn) => ({
      role: turn.role,
      parts: [{ text: turn.text }],
    })),
    generationConfig: {
      thinkingConfig: { thinkingBudget: 0 },
      maxOutputTokens: 1024,
      temperature: 0.7,
    },
  };
}

async function callGemini(
  apiKey: string,
  model: string,
  input: ChatInput,
  signal?: AbortSignal,
  timeoutMs = REQUEST_TIMEOUT_MS
): Promise<Attempt> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  let res: Response;

  try {
    res = await fetchWithTimeout(
      url,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify(geminiBody(input)),
      },
      timeoutMs,
      signal
    );
  } catch {
    return { ok: false, code: 'API', message: 'Gemini request failed.', rateLimited: false };
  }

  if (res.status === 429) {
    return { ok: false, code: 'RATE_LIMIT', message: 'Gemini quota exhausted.', rateLimited: true };
  }

  if (!res.ok) {
    await res.text().catch(() => '');
    return {
      ok: false,
      code: 'API',
      message: `Gemini request failed with HTTP ${res.status}.`,
      rateLimited: false,
    };
  }

  const data: any = await res.json().catch(() => null);
  if (data?.promptFeedback?.blockReason) {
    return { ok: false, code: 'API', message: 'Gemini blocked the prompt.', rateLimited: false };
  }

  const text =
    data?.candidates?.[0]?.content?.parts
      ?.map((part: any) => (typeof part?.text === 'string' ? part.text : ''))
      .join('')
      .trim() ?? '';

  if (!text) {
    return { ok: false, code: 'API', message: 'Gemini returned no text.', rateLimited: false };
  }

  return { ok: true, text, provider: 'gemini', model };
}

function openRouterMessages(input: ChatInput) {
  return [
    { role: 'system', content: input.systemPrompt },
    ...input.history.map((turn) => ({
      role: turn.role === 'model' ? 'assistant' : 'user',
      content: turn.text,
    })),
  ];
}

async function callOpenRouter(
  apiKey: string,
  model: string,
  input: ChatInput,
  signal?: AbortSignal,
  timeoutMs = REQUEST_TIMEOUT_MS
): Promise<Attempt> {
  const messages = openRouterMessages(input);
  const baseBody = {
    model,
    messages,
    max_tokens: 1024,
    temperature: 0.7,
  };
  const bodies = [
    { ...baseBody, reasoning: { enabled: false } },
    baseBody,
    { model, messages, max_tokens: 1024 },
  ];

  let res: Response | null = null;
  for (const body of bodies) {
    try {
      res = await fetchWithTimeout(
        OPENROUTER_URL,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
            'HTTP-Referer': 'https://mydompet.app',
            'X-Title': 'MyDompet AI',
          },
          body: JSON.stringify(body),
        },
        timeoutMs,
        signal
      );
    } catch {
      return { ok: false, code: 'API', message: 'OpenRouter request failed.', rateLimited: false };
    }

    if (res.status !== 400) break;
    await res.text().catch(() => '');
  }

  if (!res) {
    return { ok: false, code: 'API', message: 'OpenRouter request failed.', rateLimited: false };
  }

  if (res.status === 429) {
    return {
      ok: false,
      code: 'RATE_LIMIT',
      message: 'OpenRouter quota exhausted.',
      rateLimited: true,
    };
  }

  if (!res.ok) {
    await res.text().catch(() => '');
    return {
      ok: false,
      code: 'API',
      message: `OpenRouter request failed with HTTP ${res.status}.`,
      rateLimited: false,
    };
  }

  const data: any = await res.json().catch(() => null);
  const content = data?.choices?.[0]?.message?.content;
  const text =
    typeof content === 'string'
      ? content.trim()
      : Array.isArray(content)
        ? content
            .map((part: any) => (typeof part?.text === 'string' ? part.text : ''))
            .join('')
            .trim()
        : '';

  if (!text) {
    return { ok: false, code: 'API', message: 'OpenRouter returned no text.', rateLimited: false };
  }

  return { ok: true, text, provider: 'openrouter', model };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return fail('BAD_INPUT', 'Method not allowed.', 405);
  }

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return fail('BAD_INPUT', 'Invalid JSON body.', 400);
  }

  const input = normalizeInput(raw);
  if (!input) {
    return fail('BAD_INPUT', 'systemPrompt and history are required.', 400);
  }

  const deadline = Date.now() + TOTAL_TIMEOUT_MS;
  const geminiKeys = geminiApiKeys();
  const openRouterKey = openRouterApiKey();
  let sawRateLimit = false;
  let lastCode: ErrorCode = 'API';
  let lastMessage = 'AI service failed.';

  const timeLeft = () => Math.max(0, deadline - Date.now());

  for (const provider of providerOrder()) {
    if (timeLeft() <= 0 || req.signal.aborted) break;

    if (provider === 'gemini') {
      if (geminiKeys.length === 0) {
        lastCode = 'NO_KEY';
        lastMessage = 'Gemini API key is not configured.';
        continue;
      }

      for (const model of geminiModels()) {
        for (const key of geminiKeys) {
          if (timeLeft() <= 0 || req.signal.aborted) break;
          const attempt = await callGemini(
            key,
            model,
            input,
            req.signal,
            Math.min(REQUEST_TIMEOUT_MS, timeLeft())
          );
          if (attempt.ok) {
            return json({
              ok: true,
              text: attempt.text,
              provider: attempt.provider,
              model: attempt.model,
            });
          }
          if (attempt.rateLimited) sawRateLimit = true;
          lastCode = attempt.code;
          lastMessage = attempt.message;
        }
      }
      continue;
    }

    if (!openRouterKey) {
      lastCode = 'NO_KEY';
      lastMessage = 'OpenRouter API key is not configured.';
      continue;
    }

    for (const model of openRouterModels()) {
      if (timeLeft() <= 0 || req.signal.aborted) break;
      const attempt = await callOpenRouter(
        openRouterKey,
        model,
        input,
        req.signal,
        Math.min(REQUEST_TIMEOUT_MS, timeLeft())
      );
      if (attempt.ok) {
        return json({
          ok: true,
          text: attempt.text,
          provider: attempt.provider,
          model: attempt.model,
        });
      }
      if (attempt.rateLimited) sawRateLimit = true;
      lastCode = attempt.code;
      lastMessage = attempt.message;
    }
  }

  if (lastCode === 'NO_KEY' && !sawRateLimit) {
    return json({ ok: false, error: 'NO_KEY', message: lastMessage });
  }

  return json({
    ok: false,
    error: sawRateLimit ? 'RATE_LIMIT' : lastCode,
    message: sawRateLimit ? 'Kuota layanan AI sedang habis.' : lastMessage,
  });
});
