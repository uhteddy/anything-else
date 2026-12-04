export const CONFIDENCE_THRESHOLD = 0.65;
export const MAX_POINTS = 1000;
export const JEV_TIMEOUT_MS = 10_000;
export const MAX_GROUPS = 12;
export const MIN_GROUP_SIZE = 2;
export const MAX_GROUP_SIZE = 6;

export const GAME_PHASES = [
  'LOBBY',
  'GROUPING',
  'QUESTION_OPEN',
  'QUESTION_CLOSED',
  'LEADERBOARD',
  'FINISHED',
] as const;

export type GamePhase = (typeof GAME_PHASES)[number];

export type GroupColorMeta = {
  name: GroupColorName;
  label: string;
  solidBgClass: string;
  bgClass: string;
  borderClass: string;
  badgeClass: string;
};

export const GROUP_COLORS = [
  { name: 'Red', label: 'Red Group', solidBgClass: 'bg-rose-600 text-white', bgClass: 'bg-rose-500/15', borderClass: 'border-rose-500', badgeClass: 'bg-rose-600 text-white border-rose-700' },
  { name: 'Blue', label: 'Blue Group', solidBgClass: 'bg-sky-600 text-white', bgClass: 'bg-sky-500/15', borderClass: 'border-sky-500', badgeClass: 'bg-sky-600 text-white border-sky-700' },
  { name: 'Green', label: 'Green Group', solidBgClass: 'bg-emerald-600 text-white', bgClass: 'bg-emerald-500/15', borderClass: 'border-emerald-500', badgeClass: 'bg-emerald-600 text-white border-emerald-700' },
  { name: 'Yellow', label: 'Yellow Group', solidBgClass: 'bg-amber-400 text-slate-950', bgClass: 'bg-amber-400/20', borderClass: 'border-amber-500', badgeClass: 'bg-amber-400 text-slate-950 border-amber-500' },
  { name: 'Purple', label: 'Purple Group', solidBgClass: 'bg-violet-600 text-white', bgClass: 'bg-violet-500/15', borderClass: 'border-violet-500', badgeClass: 'bg-violet-600 text-white border-violet-700' },
  { name: 'Orange', label: 'Orange Group', solidBgClass: 'bg-orange-500 text-white', bgClass: 'bg-orange-500/15', borderClass: 'border-orange-500', badgeClass: 'bg-orange-500 text-white border-orange-600' },
  { name: 'Teal', label: 'Teal Group', solidBgClass: 'bg-teal-600 text-white', bgClass: 'bg-teal-500/15', borderClass: 'border-teal-500', badgeClass: 'bg-teal-600 text-white border-teal-700' },
  { name: 'Pink', label: 'Pink Group', solidBgClass: 'bg-pink-500 text-white', bgClass: 'bg-pink-500/15', borderClass: 'border-pink-500', badgeClass: 'bg-pink-500 text-white border-pink-600' },
  { name: 'Brown', label: 'Brown Group', solidBgClass: 'bg-amber-800 text-white', bgClass: 'bg-amber-800/15', borderClass: 'border-amber-800', badgeClass: 'bg-amber-800 text-white border-amber-900' },
  { name: 'Black', label: 'Black Group', solidBgClass: 'bg-slate-900 text-white', bgClass: 'bg-slate-900/15', borderClass: 'border-slate-900', badgeClass: 'bg-slate-900 text-white border-slate-950' },
  { name: 'White', label: 'White Group', solidBgClass: 'bg-white text-slate-950', bgClass: 'bg-slate-100', borderClass: 'border-slate-400', badgeClass: 'bg-white text-slate-950 border-slate-400' },
  { name: 'Gray', label: 'Gray Group', solidBgClass: 'bg-slate-500 text-white', bgClass: 'bg-slate-500/15', borderClass: 'border-slate-500', badgeClass: 'bg-slate-500 text-white border-slate-600' },
] as const;

export type GroupColorName = (typeof GROUP_COLORS)[number]['name'];

export function getGroupColorMeta(color: string): GroupColorMeta {
  return GROUP_COLORS.find((c) => c.name === color) ?? GROUP_COLORS[0];
}
