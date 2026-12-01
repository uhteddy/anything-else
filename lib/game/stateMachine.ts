import type { GamePhase } from './constants';

const ALLOWED_TRANSITIONS: Record<GamePhase, readonly GamePhase[]> = {
  LOBBY: ['GROUPING', 'FINISHED'],
  GROUPING: ['QUESTION_OPEN', 'FINISHED'],
  QUESTION_OPEN: ['QUESTION_CLOSED', 'FINISHED'],
  QUESTION_CLOSED: ['LEADERBOARD', 'FINISHED'],
  LEADERBOARD: ['QUESTION_OPEN', 'FINISHED'],
  FINISHED: [],
};

export function canTransition(from: GamePhase, to: GamePhase): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}
