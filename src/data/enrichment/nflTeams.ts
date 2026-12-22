// NFL franchise table for the enrichment plan. Card subtitles name the club ("Buffalo Bills",
// "Los Angeles Rams · EDGE"); this file maps those names to a conference and division explicitly,
// with historical and short spellings resolved to the current franchise. Unknown names map to
// null, so a player whose club can't be resolved simply stays out of club-based pools.

export type NflConference = "AFC" | "NFC";

export type NflDivision =
  | "AFC East"
  | "AFC North"
  | "AFC South"
  | "AFC West"
  | "NFC East"
  | "NFC North"
  | "NFC South"
  | "NFC West";

export interface NflTeam {
  /** Current franchise name, exactly as the snapshot cards spell it. */
  name: string;
  /** Nickname used in pool copy: "Bills". */
  short: string;
  conference: NflConference;
  division: NflDivision;
}

export const NFL_TEAMS: readonly NflTeam[] = [
  { name: "Buffalo Bills", short: "Bills", conference: "AFC", division: "AFC East" },
  { name: "Miami Dolphins", short: "Dolphins", conference: "AFC", division: "AFC East" },
  { name: "New England Patriots", short: "Patriots", conference: "AFC", division: "AFC East" },
  { name: "New York Jets", short: "Jets", conference: "AFC", division: "AFC East" },
  { name: "Baltimore Ravens", short: "Ravens", conference: "AFC", division: "AFC North" },
  { name: "Cincinnati Bengals", short: "Bengals", conference: "AFC", division: "AFC North" },
  { name: "Cleveland Browns", short: "Browns", conference: "AFC", division: "AFC North" },
  { name: "Pittsburgh Steelers", short: "Steelers", conference: "AFC", division: "AFC North" },
  { name: "Houston Texans", short: "Texans", conference: "AFC", division: "AFC South" },
  { name: "Indianapolis Colts", short: "Colts", conference: "AFC", division: "AFC South" },
  { name: "Jacksonville Jaguars", short: "Jaguars", conference: "AFC", division: "AFC South" },
  { name: "Tennessee Titans", short: "Titans", conference: "AFC", division: "AFC South" },
  { name: "Denver Broncos", short: "Broncos", conference: "AFC", division: "AFC West" },
  { name: "Kansas City Chiefs", short: "Chiefs", conference: "AFC", division: "AFC West" },
  { name: "Las Vegas Raiders", short: "Raiders", conference: "AFC", division: "AFC West" },
  { name: "Los Angeles Chargers", short: "Chargers", conference: "AFC", division: "AFC West" },
  { name: "Dallas Cowboys", short: "Cowboys", conference: "NFC", division: "NFC East" },
  { name: "New York Giants", short: "Giants", conference: "NFC", division: "NFC East" },
  { name: "Philadelphia Eagles", short: "Eagles", conference: "NFC", division: "NFC East" },
  { name: "Washington Commanders", short: "Commanders", conference: "NFC", division: "NFC East" },
  { name: "Chicago Bears", short: "Bears", conference: "NFC", division: "NFC North" },
  { name: "Detroit Lions", short: "Lions", conference: "NFC", division: "NFC North" },
  { name: "Green Bay Packers", short: "Packers", conference: "NFC", division: "NFC North" },
  { name: "Minnesota Vikings", short: "Vikings", conference: "NFC", division: "NFC North" },
  { name: "Atlanta Falcons", short: "Falcons", conference: "NFC", division: "NFC South" },
  { name: "Carolina Panthers", short: "Panthers", conference: "NFC", division: "NFC South" },
  { name: "New Orleans Saints", short: "Saints", conference: "NFC", division: "NFC South" },
  { name: "Tampa Bay Buccaneers", short: "Buccaneers", conference: "NFC", division: "NFC South" },
  { name: "Arizona Cardinals", short: "Cardinals", conference: "NFC", division: "NFC West" },
  { name: "Los Angeles Rams", short: "Rams", conference: "NFC", division: "NFC West" },
  { name: "San Francisco 49ers", short: "49ers", conference: "NFC", division: "NFC West" },
  { name: "Seattle Seahawks", short: "Seahawks", conference: "NFC", division: "NFC West" },
];

/**
 * Other spellings mapped to the current franchise. Historical names cover retired greats' cards
 * (franchise history follows the club, so the Baltimore Colts count as the Colts and the original
 * Cleveland Browns as the Browns).
 */
const TEAM_ALIASES: Readonly<Record<string, string>> = {
  "baltimore colts": "Indianapolis Colts",
  "boston patriots": "New England Patriots",
  "houston oilers": "Tennessee Titans",
  "tennessee oilers": "Tennessee Titans",
  "oakland raiders": "Las Vegas Raiders",
  "los angeles raiders": "Las Vegas Raiders",
  "la raiders": "Las Vegas Raiders",
  "san diego chargers": "Los Angeles Chargers",
  "la chargers": "Los Angeles Chargers",
  "st. louis rams": "Los Angeles Rams",
  "st louis rams": "Los Angeles Rams",
  "la rams": "Los Angeles Rams",
  "phoenix cardinals": "Arizona Cardinals",
  "st. louis cardinals": "Arizona Cardinals",
  "st louis cardinals": "Arizona Cardinals",
  "chicago cardinals": "Arizona Cardinals",
  washington: "Washington Commanders",
  "washington football team": "Washington Commanders",
  "ny giants": "New York Giants",
  "ny jets": "New York Jets",
  "san francisco niners": "San Francisco 49ers",
  "tampa bay bucs": "Tampa Bay Buccaneers",
};

const normalizeTeamName = (name: string): string =>
  name.trim().replace(/\s+/g, " ").replace(/\.$/, "").toLowerCase();

const TEAMS_BY_KEY: ReadonlyMap<string, NflTeam> = (() => {
  const map = new Map<string, NflTeam>();
  for (const team of NFL_TEAMS) {
    map.set(normalizeTeamName(team.name), team);
  }
  for (const [alias, canonical] of Object.entries(TEAM_ALIASES)) {
    const team = map.get(normalizeTeamName(canonical));
    if (team) map.set(alias, team);
  }
  return map;
})();

/** The franchise a club name belongs to, or null when the name is not a known NFL club. */
export const nflTeamOf = (name: string): NflTeam | null =>
  TEAMS_BY_KEY.get(normalizeTeamName(name)) ?? null;

/**
 * Splits a card subtitle into the club and the optional position label after the middle dot:
 * "Los Angeles Rams · EDGE" -> { team: "Los Angeles Rams", unit: "EDGE" }.
 */
export const splitNflSubtitle = (subtitle: string): { team: string; unit: string | null } => {
  const [team = "", ...rest] = subtitle.split("·").map((part) => part.trim());
  const unit = rest.join(" ").trim().toUpperCase();
  return { team, unit: unit.length > 0 ? unit : null };
};
