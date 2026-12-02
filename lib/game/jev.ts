import { CONFIDENCE_THRESHOLD, JEV_TIMEOUT_MS } from './constants';

export type JevEvaluateInput = {
  prompt: string;
  referenceAnswer: string;
  studentAnswer: string;
};

export type JevEvaluation = {
  confidence: number;
  accuracyScore: number;
};

export type JevUsernameCheckInput = {
  username: string;
  existingUsernames: string[];
};

export interface JevClient {
  evaluate(input: JevEvaluateInput): Promise<JevEvaluation>;
  checkUsername?(input: JevUsernameCheckInput): Promise<boolean>;
}

const DEFAULT_JEV_URL = 'https://api.typesafe.ai/v1/systemone';
const USERNAME_CHECK_TIMEOUT_MS = 4_000;
const ACCURACY_CRITERIA = [
  'Completely incorrect, irrelevant, or misses the core concept of the reference answer',
  'Partially correct with major gaps or misconceptions',
  'Mostly correct, covers the core idea with minor omissions',
  'Fully accurate and complete match to the reference answer',
] as const;
const MAX_ACCURACY_LEVEL = ACCURACY_CRITERIA.length - 1;
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

function extractNumber(obj: Record<string, unknown> | undefined, keys: string[]): number | null {
  if (!obj) return null;
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'number' && Number.isFinite(v)) return v;
  }
  return null;
}

export function createHttpJevClient(config: {
  apiKey: string;
  apiUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}): JevClient {
  const apiUrl = config.apiUrl ?? DEFAULT_JEV_URL;
  const timeoutMs = config.timeoutMs ?? JEV_TIMEOUT_MS;
  const fetchImpl = config.fetchImpl ?? fetch;

  return {
    async evaluate({ prompt, referenceAnswer, studentAnswer }) {
      const state = [
        `Question: ${prompt}`,
        `Reference Answer: ${referenceAnswer}`,
        `Student Group Answer: ${studentAnswer}`,
      ].join('\n');

      const res = await fetchImpl(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify({
          model: 'jev-latest',
          state,
          questions: {
            is_correct: {
              type: 'noul',
              instructions:
                'Is the student group answer factually correct compared to the reference answer?',
            },
            accuracy: {
              type: 'score',
              instructions:
                'Rate how completely and accurately the student group answer matches the reference answer.',
              criteria: ACCURACY_CRITERIA,
            },
          },
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!res.ok) {
        const detail = await res.text().catch(() => '');
        throw new Error(`Jev API error: HTTP ${res.status}${detail ? ` — ${detail.slice(0, 200)}` : ''}`);
      }

      const data = (await res.json()) as {
        results?: Record<string, Record<string, unknown>>;
        answers?: Record<string, Record<string, unknown>>;
      } | null;
      const container = data?.answers ?? data?.results;
      const confidence = extractNumber(container?.is_correct, ['noul', 'probability', 'confidence', 'value', 'score']);
      const rawAccuracy = extractNumber(container?.accuracy, ['score', 'value', 'probability']);

      if (confidence === null || rawAccuracy === null) {
        throw new Error('Jev API returned malformed grading payload');
      }

      // TypeSafe AI `score` returns 0..(criteria.length - 1); normalize to 0..1.
      const normalizedAccuracy = rawAccuracy / MAX_ACCURACY_LEVEL;

      return {
        confidence: clamp01(confidence),
        accuracyScore: clamp01(normalizedAccuracy),
      };
    },

    async checkUsername({ username, existingUsernames }) {
      const state = [
        `Proposed student nickname: ${username}`,
        `Other nicknames already in this classroom game: ${existingUsernames.length > 0 ? existingUsernames.join(', ') : '(none)'}`,
      ].join('\n');

      const res = await fetchImpl(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify({
          model: 'jev-latest',
          state,
          questions: {
            is_appropriate: {
              type: 'noul',
              instructions:
                'Is this proposed student nickname appropriate for a school classroom, both on its own and when read alongside the other nicknames already in the game?',
              criteria: {
                true: 'Normal, respectful, school-appropriate name or playful clean nickname.',
                false:
                  'Profanity, toilet humor, sexual innuendo, slurs, harassment, or coordinates with existing nicknames in the game to spell out something inappropriate.',
              },
            },
          },
        }),
        signal: AbortSignal.timeout(Math.min(timeoutMs, USERNAME_CHECK_TIMEOUT_MS)),
      });

      if (!res.ok) {
        throw new Error(`Jev moderation error: HTTP ${res.status}`);
      }

      const data = (await res.json()) as {
        results?: Record<string, Record<string, unknown>>;
        answers?: Record<string, Record<string, unknown>>;
      } | null;
      const container = data?.answers ?? data?.results;
      const score = extractNumber(container?.is_appropriate, ['noul', 'probability', 'confidence', 'value']);
      if (score === null) {
        throw new Error('Jev moderation returned malformed payload');
      }
      return score >= CONFIDENCE_THRESHOLD;
    },
  };
}

const STOP_WORDS = new Set(['the', 'a', 'an', 'is', 'are', 'to', 'of', 'in', 'and', 'or', 'for', 'it', 'that', 'with', 'as', 'by', 'on', 'be']);
const STUB_BLOCKED_TERMS = ['peepee', 'poop', 'fuck', 'shit', 'bitch', 'asshole', 'dick', 'cock', 'cunt', 'bendover'];

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 1 && !STOP_WORDS.has(w))
  );
}

export function createStubJevClient(): JevClient {
  return {
    async evaluate({ referenceAnswer, studentAnswer }) {
      const refTokens = tokenize(referenceAnswer);
      const stuTokens = tokenize(studentAnswer);
      if (refTokens.size === 0 || stuTokens.size === 0) {
        return { confidence: 0, accuracyScore: 0 };
      }
      let overlap = 0;
      for (const token of refTokens) {
        if (stuTokens.has(token)) overlap++;
      }
      const recall = overlap / refTokens.size;
      const precision = overlap / stuTokens.size;
      const f1 = recall + precision > 0 ? (2 * recall * precision) / (recall + precision) : 0;
      const accuracyScore = clamp01(Number(Math.max(recall, f1).toFixed(2)));
      const confidence = clamp01(Number((accuracyScore >= 0.4 ? Math.min(1, accuracyScore + 0.25) : accuracyScore).toFixed(2)));
      return { confidence, accuracyScore };
    },

    async checkUsername({ username, existingUsernames }) {
      const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
      const clean = normalize(username);
      const combined = normalize([...existingUsernames, username].join(''));
      return !STUB_BLOCKED_TERMS.some((term) => clean.includes(term) || combined.includes(term));
    },
  };
}

export function getDefaultJevClient(): JevClient {
  const mode = process.env.JEV_MODE?.trim().toLowerCase();
  if (mode === 'fail') {
    return {
      async evaluate() {
        throw new Error('Jev simulated failure (JEV_MODE=fail)');
      },
      async checkUsername() {
        throw new Error('Jev simulated failure (JEV_MODE=fail)');
      },
    };
  }
  const apiKey = process.env.JEV_API_KEY?.trim();
  if (mode === 'stub' || !apiKey) {
    return createStubJevClient();
  }
  return createHttpJevClient({
    apiKey,
    apiUrl: process.env.JEV_API_URL?.trim() || DEFAULT_JEV_URL,
  });
}

/** Fail-open classroom username check: approves by default if Jev is unavailable. */
export async function isUsernameAppropriateWithJev(
  input: JevUsernameCheckInput,
  jevClient: JevClient = getDefaultJevClient()
): Promise<boolean> {
  if (!jevClient.checkUsername) return true;
  try {
    return await jevClient.checkUsername(input);
  } catch (err) {
    if (process.env.NODE_ENV !== 'test') {
      console.warn('[Jev] Username check failed; approving by default:', err);
    }
    return true;
  }
}
