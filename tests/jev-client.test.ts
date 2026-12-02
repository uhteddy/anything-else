import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createHttpJevClient,
  createStubJevClient,
  getDefaultJevClient,
  isUsernameAppropriateWithJev,
} from '@/lib/game/jev';

describe('JevClient', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.JEV_MODE;
    delete process.env.JEV_API_KEY;
  });

  it('sends TypeSafe AI systemone payload with score criteria and parses noul + normalized score', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          model: 'jev-1.14.0',
          answers: {
            is_correct: { type: 'noul', noul: 0.91 },
            accuracy: { type: 'score', score: 2.4 },
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    );

    const client = createHttpJevClient({
      apiKey: 'test-key',
      apiUrl: 'https://api.typesafe.ai/v1/systemone',
      fetchImpl: fetchMock,
      timeoutMs: 1000,
    });

    const result = await client.evaluate({
      prompt: 'Why do plants need sunlight?',
      referenceAnswer: 'Photosynthesis converts sunlight into glucose and oxygen.',
      studentAnswer: 'They use photosynthesis to make glucose.',
    });

    expect(result.confidence).toBeCloseTo(0.91, 5);
    expect(result.accuracyScore).toBeCloseTo(0.8, 5);
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.typesafe.ai/v1/systemone');
    expect((init as RequestInit).headers).toMatchObject({ Authorization: 'Bearer test-key' });
    const parsedBody = JSON.parse((init as RequestInit).body as string);
    expect(parsedBody.questions.is_correct.type).toBe('noul');
    expect(parsedBody.questions.accuracy.type).toBe('score');
    expect(Array.isArray(parsedBody.questions.accuracy.criteria)).toBe(true);
    expect(parsedBody.questions.accuracy.criteria.length).toBe(4);
  });

  it('throws on HTTP 500 or malformed response', async () => {
    const failFetch = vi.fn().mockResolvedValue(new Response('err', { status: 503 }));
    const client = createHttpJevClient({ apiKey: 'k', fetchImpl: failFetch });
    await expect(
      client.evaluate({ prompt: 'Q', referenceAnswer: 'A', studentAnswer: 'B' })
    ).rejects.toThrow(/Jev/);

    const badJsonFetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({}), { status: 200 }));
    const badClient = createHttpJevClient({ apiKey: 'k', fetchImpl: badJsonFetch });
    await expect(
      badClient.evaluate({ prompt: 'Q', referenceAnswer: 'A', studentAnswer: 'B' })
    ).rejects.toThrow(/Jev/);
  });

  it('aborts and rejects when timeout expires', async () => {
    const slowFetch = vi.fn((_url: string | URL | Request, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('Aborted')));
      })
    );
    const client = createHttpJevClient({ apiKey: 'k', fetchImpl: slowFetch, timeoutMs: 25 });
    await expect(
      client.evaluate({ prompt: 'Q', referenceAnswer: 'A', studentAnswer: 'B' })
    ).rejects.toThrow();
  });

  it('stub client scores matching answers high and unrelated answers low', async () => {
    const stub = createStubJevClient();
    const high = await stub.evaluate({
      prompt: 'Why do plants need sunlight?',
      referenceAnswer: 'Plants use photosynthesis to convert water and carbon dioxide into glucose and oxygen',
      studentAnswer: 'Plants use photosynthesis to make glucose and oxygen from water and carbon dioxide',
    });
    const low = await stub.evaluate({
      prompt: 'Why do plants need sunlight?',
      referenceAnswer: 'Plants use photosynthesis to convert water and carbon dioxide into glucose and oxygen',
      studentAnswer: 'Bananas are yellow cars',
    });
    expect(high.confidence).toBeGreaterThanOrEqual(0.65);
    expect(high.accuracyScore).toBeGreaterThan(0.7);
    expect(low.confidence).toBeLessThan(0.65);
  });

  it('getDefaultJevClient respects JEV_MODE=fail for outage simulation', async () => {
    process.env.JEV_MODE = 'fail';
    const client = getDefaultJevClient();
    await expect(
      client.evaluate({ prompt: 'Q', referenceAnswer: 'A', studentAnswer: 'A' })
    ).rejects.toThrow(/simulated/i);
  });

  it('checkUsername sends classroom context via noul and fails open if Jev is down', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ answers: { is_appropriate: { type: 'noul', noul: 0.96 } } }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ answers: { is_appropriate: { type: 'noul', noul: 0.08 } } }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
      );

    const client = createHttpJevClient({ apiKey: 'k', fetchImpl: fetchMock });
    expect(await client.checkUsername!({ username: 'Alice', existingUsernames: ['Bob'] })).toBe(true);
    expect(await client.checkUsername!({ username: 'PEEPEEPOO', existingUsernames: ['Bob'] })).toBe(false);

    const body = JSON.parse((fetchMock.mock.calls[1][1] as RequestInit).body as string);
    expect(body.state).toContain('PEEPEEPOO');
    expect(body.state).toContain('Bob');
    expect(body.questions.is_appropriate.type).toBe('noul');

    // Fail-open when Jev throws or is unreachable
    const failingClient = createHttpJevClient({
      apiKey: 'k',
      fetchImpl: vi.fn().mockRejectedValue(new Error('ECONNREFUSED')),
    });
    expect(
      await isUsernameAppropriateWithJev({ username: 'Anything', existingUsernames: [] }, failingClient)
    ).toBe(true);

    // Stub client blocks standalone & multi-name inappropriate names
    const stub = createStubJevClient();
    expect(await stub.checkUsername!({ username: 'Alice', existingUsernames: ['Bob'] })).toBe(true);
    expect(await stub.checkUsername!({ username: 'PEEPEEPOO', existingUsernames: [] })).toBe(false);
    expect(await stub.checkUsername!({ username: 'Over', existingUsernames: ['Ben', 'D'] })).toBe(false);
  });
});
