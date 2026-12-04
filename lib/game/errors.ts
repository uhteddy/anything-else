export type GameErrorCode =
  | 'INVALID_PIN'
  | 'INVALID_INPUT'
  | 'USERNAME_TAKEN'
  | 'INAPPROPRIATE_USERNAME'
  | 'GAME_NOT_IN_LOBBY'
  | 'GAME_FINISHED'
  | 'GROUP_LIMIT_EXCEEDED'
  | 'NO_PLAYERS'
  | 'QUESTION_CLOSED'
  | 'ALREADY_ANSWERED'
  | 'UNGRADED_ANSWERS'
  | 'QUESTION_SET_LOCKED'
  | 'INVALID_TRANSITION'
  | 'UNAUTHORIZED'
  | 'NOT_FOUND';

export class GameError extends Error {
  readonly code: GameErrorCode;
  readonly status: number;
  readonly details?: Record<string, unknown>;

  constructor(
    code: GameErrorCode,
    message: string,
    status: number,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'GameError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}
