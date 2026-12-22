// The thirty NBA franchises, named exactly as the snapshot's card subtitles write them, with the
// conference and division each plays in today. A current player belongs to the team on his card; a
// retired legend belongs to the franchises he made his name with, each read as the franchise it is
// now (the Cincinnati Royals are today's Sacramento Kings, the Seattle SuperSonics moved to Oklahoma
// City in 2008, the Bullets became the Wizards).

export type NbaConference = "east" | "west";

export type NbaDivision =
  "atlantic" | "central" | "southeast" | "northwest" | "pacific" | "southwest";

export type FranchiseKey =
  | "celtics"
  | "nets"
  | "knicks"
  | "sixers"
  | "raptors"
  | "bulls"
  | "cavaliers"
  | "pistons"
  | "pacers"
  | "bucks"
  | "hawks"
  | "hornets"
  | "heat"
  | "magic"
  | "wizards"
  | "nuggets"
  | "timberwolves"
  | "thunder"
  | "blazers"
  | "jazz"
  | "warriors"
  | "clippers"
  | "lakers"
  | "suns"
  | "kings"
  | "mavericks"
  | "rockets"
  | "grizzlies"
  | "pelicans"
  | "spurs";

export interface NbaFranchise {
  key: FranchiseKey;
  /** The team exactly as snapshot subtitles name it: "Oklahoma City Thunder". */
  name: string;
  /** Plural nickname for pool sentences: "Thunder", "76ers". */
  nickname: string;
  division: NbaDivision;
}

export interface NbaDivisionInfo {
  key: NbaDivision;
  title: string;
  conference: NbaConference;
}

export const NBA_CONFERENCE_TITLES: Readonly<Record<NbaConference, string>> = {
  east: "Eastern Conference",
  west: "Western Conference",
};

export const NBA_DIVISIONS: readonly NbaDivisionInfo[] = [
  { key: "atlantic", title: "Atlantic Division", conference: "east" },
  { key: "central", title: "Central Division", conference: "east" },
  { key: "southeast", title: "Southeast Division", conference: "east" },
  { key: "northwest", title: "Northwest Division", conference: "west" },
  { key: "pacific", title: "Pacific Division", conference: "west" },
  { key: "southwest", title: "Southwest Division", conference: "west" },
];

/** In division order, then the order the league lists each division's teams. */
export const NBA_FRANCHISES: readonly NbaFranchise[] = [
  { key: "celtics", name: "Boston Celtics", nickname: "Celtics", division: "atlantic" },
  { key: "nets", name: "Brooklyn Nets", nickname: "Nets", division: "atlantic" },
  { key: "knicks", name: "New York Knicks", nickname: "Knicks", division: "atlantic" },
  { key: "sixers", name: "Philadelphia 76ers", nickname: "76ers", division: "atlantic" },
  { key: "raptors", name: "Toronto Raptors", nickname: "Raptors", division: "atlantic" },
  { key: "bulls", name: "Chicago Bulls", nickname: "Bulls", division: "central" },
  { key: "cavaliers", name: "Cleveland Cavaliers", nickname: "Cavaliers", division: "central" },
  { key: "pistons", name: "Detroit Pistons", nickname: "Pistons", division: "central" },
  { key: "pacers", name: "Indiana Pacers", nickname: "Pacers", division: "central" },
  { key: "bucks", name: "Milwaukee Bucks", nickname: "Bucks", division: "central" },
  { key: "hawks", name: "Atlanta Hawks", nickname: "Hawks", division: "southeast" },
  { key: "hornets", name: "Charlotte Hornets", nickname: "Hornets", division: "southeast" },
  { key: "heat", name: "Miami Heat", nickname: "Heat", division: "southeast" },
  { key: "magic", name: "Orlando Magic", nickname: "Magic", division: "southeast" },
  { key: "wizards", name: "Washington Wizards", nickname: "Wizards", division: "southeast" },
  { key: "nuggets", name: "Denver Nuggets", nickname: "Nuggets", division: "northwest" },
  {
    key: "timberwolves",
    name: "Minnesota Timberwolves",
    nickname: "Timberwolves",
    division: "northwest",
  },
  { key: "thunder", name: "Oklahoma City Thunder", nickname: "Thunder", division: "northwest" },
  {
    key: "blazers",
    name: "Portland Trail Blazers",
    nickname: "Trail Blazers",
    division: "northwest",
  },
  { key: "jazz", name: "Utah Jazz", nickname: "Jazz", division: "northwest" },
  { key: "warriors", name: "Golden State Warriors", nickname: "Warriors", division: "pacific" },
  { key: "clippers", name: "Los Angeles Clippers", nickname: "Clippers", division: "pacific" },
  { key: "lakers", name: "Los Angeles Lakers", nickname: "Lakers", division: "pacific" },
  { key: "suns", name: "Phoenix Suns", nickname: "Suns", division: "pacific" },
  { key: "kings", name: "Sacramento Kings", nickname: "Kings", division: "pacific" },
  { key: "mavericks", name: "Dallas Mavericks", nickname: "Mavericks", division: "southwest" },
  { key: "rockets", name: "Houston Rockets", nickname: "Rockets", division: "southwest" },
  { key: "grizzlies", name: "Memphis Grizzlies", nickname: "Grizzlies", division: "southwest" },
  { key: "pelicans", name: "New Orleans Pelicans", nickname: "Pelicans", division: "southwest" },
  { key: "spurs", name: "San Antonio Spurs", nickname: "Spurs", division: "southwest" },
];

const DIVISION_BY_KEY = new Map(NBA_DIVISIONS.map((division) => [division.key, division]));
const FRANCHISE_BY_KEY = new Map(NBA_FRANCHISES.map((franchise) => [franchise.key, franchise]));
const FRANCHISE_BY_NAME = new Map(NBA_FRANCHISES.map((franchise) => [franchise.name, franchise]));

export const franchiseByKey = (key: FranchiseKey): NbaFranchise =>
  FRANCHISE_BY_KEY.get(key) as NbaFranchise;

/** The franchise a snapshot subtitle names ("Miami Heat"), or null for a name it does not know. */
export const franchiseByName = (name: string): NbaFranchise | null =>
  FRANCHISE_BY_NAME.get(name) ?? null;

export const divisionInfo = (key: NbaDivision): NbaDivisionInfo =>
  DIVISION_BY_KEY.get(key) as NbaDivisionInfo;

export const conferenceOf = (key: FranchiseKey): NbaConference =>
  divisionInfo(franchiseByKey(key).division).conference;
