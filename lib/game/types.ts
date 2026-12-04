import type { GamePhase } from './constants';

export type GradingStatus = 'PENDING' | 'GRADED' | 'NEEDS_MANUAL';
export type GradedBy = 'JEV' | 'INSTRUCTOR';

export type GameRow = {
  id: string;
  pin: string;
  instructor_id: string;
  question_set_id: string | null;
  group_size: number;
  phase: GamePhase;
  current_question_index: number;
  question_opened_at: string | null;
  question_time_limit_seconds: number | null;
  current_prompt: string | null;
  revealed_answer: string | null;
  created_at: string;
  finished_at: string | null;
};

export type GameGroupRow = {
  id: string;
  game_id: string;
  color: string;
  total_points: number;
};

export type GamePlayerRow = {
  id: string;
  game_id: string;
  group_id: string | null;
  username: string;
  created_at: string;
};

export type GroupAnswerRow = {
  id: string;
  game_id: string;
  question_id: string | null;
  question_index: number;
  group_id: string;
  submitted_by_player_id: string;
  answer_text: string;
  elapsed_seconds: number;
  grading_status: GradingStatus;
  confidence: number | null;
  accuracy_score: number | null;
  is_correct: boolean | null;
  points: number;
  graded_by: GradedBy | null;
  submitted_at: string;
};

export type GameSnapshot = {
  game: GameRow;
  groups: GameGroupRow[];
  players: GamePlayerRow[];
  answers: GroupAnswerRow[];
  totalQuestions: number;
  serverNow: number;
};

export type ActiveGameSummary = {
  id: string;
  pin: string;
  phase: GamePhase;
  questionSetId: string | null;
  questionSetTitle: string;
  playerCount: number;
  createdAt: string;
};

export type QuestionSetQuestionInput = {
  question: string;
  correctAnswer: string;
  timeLimitSeconds?: number;
};

export type QuestionSetSummaryRow = {
  id: string;
  title: string;
  questionCount: number;
  isLocked: boolean;
  createdAt: string;
};

export type QuestionSetWithQuestions = {
  id: string;
  title: string;
  isLocked: boolean;
  questions: Array<{
    id: string;
    question: string;
    correctAnswer: string;
    timeLimitSeconds: number;
    position: number;
  }>;
};
