import { CONFIDENCE_THRESHOLD, MAX_POINTS } from './constants';

const clamp01 = (v: number) => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));

export function isVerdictCorrect(confidence: number): boolean {
  return confidence >= CONFIDENCE_THRESHOLD;
}

export function calculatePoints(input: {
  isCorrect: boolean;
  accuracyScore: number;
  elapsedSeconds: number;
  timeLimitSeconds: number;
}): number {
  if (!input.isCorrect) return 0;
  const accuracy = clamp01(input.accuracyScore);
  const limit = Math.max(1, input.timeLimitSeconds);
  const elapsed = Math.max(0, input.elapsedSeconds);
  const timeRemainingFraction = Math.max(0, (limit - elapsed) / limit);
  return Math.round(MAX_POINTS * accuracy * (0.5 + 0.5 * timeRemainingFraction));
}
