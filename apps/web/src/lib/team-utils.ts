import type { TeamId } from "@talo/protocol";

export interface TeamVisualMeta {
  id: TeamId;
  label: string;
  shortLabel: string;
  badgeClass: string;
  ringClass: string;
  activeButtonClass: string;
  dotClass: string;
  chatBgClass: string;
  textClass: string;
}

export const TEAM_META: Record<TeamId, TeamVisualMeta> = {
  team_a: {
    id: "team_a",
    label: "Team Gold",
    shortLabel: "Gold",
    badgeClass:
      "border-amber-400/50 bg-amber-400/15 text-amber-200",
    ringClass: "border-amber-400/65 ring-1 ring-amber-400/35",
    activeButtonClass:
      "border-amber-400 bg-amber-400 text-[#121318]",
    dotClass: "bg-amber-400",
    chatBgClass: "border-amber-400/40 bg-amber-400/10",
    textClass: "text-amber-300"
  },
  team_b: {
    id: "team_b",
    label: "Team Sapphire",
    shortLabel: "Sapphire",
    badgeClass:
      "border-sky-400/50 bg-sky-400/15 text-sky-200",
    ringClass: "border-sky-400/65 ring-1 ring-sky-400/35",
    activeButtonClass:
      "border-sky-400 bg-sky-400 text-[#0B1420]",
    dotClass: "bg-sky-400",
    chatBgClass: "border-sky-400/40 bg-sky-400/10",
    textClass: "text-sky-300"
  },
  team_c: {
    id: "team_c",
    label: "Team Emerald",
    shortLabel: "Emerald",
    badgeClass:
      "border-emerald-400/50 bg-emerald-400/15 text-emerald-200",
    ringClass: "border-emerald-400/65 ring-1 ring-emerald-400/35",
    activeButtonClass:
      "border-emerald-400 bg-emerald-400 text-[#071A14]",
    dotClass: "bg-emerald-400",
    chatBgClass: "border-emerald-400/40 bg-emerald-400/10",
    textClass: "text-emerald-300"
  }
};

export const ALL_TEAM_IDS: readonly TeamId[] = ["team_a", "team_b", "team_c"];

export function getTeamMeta(teamId: string | null | undefined): TeamVisualMeta | null {
  if (!teamId) return null;
  if (teamId === "team_a" || teamId === "team_b" || teamId === "team_c") {
    return TEAM_META[teamId];
  }
  return TEAM_META.team_a;
}

export function getAllowedTeamIds(allowedTeamCounts: readonly number[]): TeamId[] {
  const maxCount =
    allowedTeamCounts.length > 0 ? Math.max(...allowedTeamCounts) : 2;
  return ALL_TEAM_IDS.slice(0, Math.min(ALL_TEAM_IDS.length, Math.max(2, maxCount)));
}
