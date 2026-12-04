export type StoredStudentSession = {
  gameId: string;
  playerId: string;
  pin: string;
  username: string;
  token: string;
};

const keyFor = (gameId: string) => `anything-else:student:${gameId}`;

export function readRawStudentSession(gameId: string): string | null {
  try {
    return sessionStorage.getItem(keyFor(gameId));
  } catch {
    return null;
  }
}

export function parseStudentSession(raw: string): StoredStudentSession | null {
  try {
    const parsed = JSON.parse(raw) as Partial<StoredStudentSession>;
    if (
      typeof parsed.gameId === "string" &&
      typeof parsed.playerId === "string" &&
      typeof parsed.pin === "string" &&
      typeof parsed.username === "string" &&
      typeof parsed.token === "string"
    ) {
      return parsed as StoredStudentSession;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveStudentSession(session: StoredStudentSession) {
  sessionStorage.setItem(keyFor(session.gameId), JSON.stringify(session));
}

export function loadStudentSession(gameId: string): StoredStudentSession | null {
  const raw = readRawStudentSession(gameId);
  return raw ? parseStudentSession(raw) : null;
}

export function clearStudentSession(gameId: string) {
  sessionStorage.removeItem(keyFor(gameId));
}
