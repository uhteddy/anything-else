import { GROUP_COLORS, MAX_GROUPS, type GroupColorName } from './constants';

export type GroupAssignmentResult =
  | { ok: true; groups: Array<{ color: GroupColorName; memberIds: string[] }> }
  | { ok: false; minGroupSize: number };

export function assignBalancedGroups(
  playerIds: string[],
  groupSize: number,
  rng: () => number = Math.random
): GroupAssignmentResult {
  if (playerIds.length === 0) {
    return { ok: true, groups: [] };
  }

  const targetSize = Math.max(1, Math.floor(groupSize));
  const groupCount = Math.ceil(playerIds.length / targetSize);
  if (groupCount > MAX_GROUPS) {
    return { ok: false, minGroupSize: Math.ceil(playerIds.length / MAX_GROUPS) };
  }

  const shuffled = [...playerIds];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  const groups: Array<{ color: GroupColorName; memberIds: string[] }> = Array.from(
    { length: groupCount },
    (_, idx) => ({ color: GROUP_COLORS[idx].name, memberIds: [] })
  );

  shuffled.forEach((id, idx) => {
    groups[idx % groupCount].memberIds.push(id);
  });

  return { ok: true, groups };
}
