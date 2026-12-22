// Editorial lookups for the current NBA players of the snapshot, keyed by the player's name as the
// cards write it (nba.ts folds both sides before comparing, so ids are never assumed).
//
// - Role tags read the card's own note: "Stretch four." makes a stretch big, "Defense only." a
//   perimeter stopper. A player without a tag gets a role from the shape of his 2025-26 line.
// - Career records fill what a card note leaves out for players with no 2025-26 line: draft year
//   and pick, and the season of the NBA debut, from public league records. A note that states the
//   season count or the pick always wins over this table.
// - Award holders are public record, plus the honours the snapshot notes themselves report for
//   2026 (Gilgeous-Alexander's second MVP, Brunson's Finals MVP, Wembanyama's Defensive Player of
//   the Year, Flagg's Rookie of the Year).

/** Note-based role tags, by card name. */
export const NBA_ROLE_TAGS: Readonly<Record<string, string>> = {
  // Two-way bigs: "Two-way star.", "Two-way force when healthy.", "Switch-everything anchor".
  "Evan Mobley": "Two-way big",
  "Anthony Davis": "Two-way big",
  "Bam Adebayo": "Two-way big",
  // Stretch bigs: "Best shooting big ever.", "Seven-foot shooter.", "Stretch four.", ...
  "Karl-Anthony Towns": "Stretch big",
  "Lauri Markkanen": "Stretch big",
  "Jabari Smith Jr.": "Stretch big",
  "Santi Aldama": "Stretch big",
  "Noah Clowney": "Stretch big",
  "Myles Turner": "Stretch big",
  "Brook Lopez": "Stretch big",
  "Al Horford": "Stretch big",
  "Jay Huff": "Stretch big",
  "Quinten Post": "Stretch big",
  // Rim protectors: "Block machine with range.", "Unanimous DPOY", "All-Defense.", ...
  "Jaren Jackson Jr.": "Rim protector",
  "Victor Wembanyama": "Rim protector",
  "Ivica Zubac": "Rim protector",
  "Jarrett Allen": "Rim protector",
  "Rudy Gobert": "Rim protector",
  "Donovan Clingan": "Rim protector",
  // Lob finishers: "Jokic's favorite dunker.", "Dunker.", "Rim runner.", "Lob threat", ...
  "Aaron Gordon": "Lob finisher",
  "Obi Toppin": "Lob finisher",
  "Trayce Jackson-Davis": "Lob finisher",
  "Walker Kessler": "Lob finisher",
  "Mark Williams": "Lob finisher",
  "Daniel Gafford": "Lob finisher",
  "Dereck Lively II": "Lob finisher",
  "Jaxson Hayes": "Lob finisher",
  // Defensive forwards: "Defensive brain of a dynasty.", "Elite defender, no offense."
  "Draymond Green": "Defensive forward",
  "Jonathan Isaac": "Defensive forward",
  // "Rebounder for hire."
  "Precious Achiuwa": "Glass-cleaning forward",
  // Glue: "Re-signed glue guy.", "Glue guy.", "Does everything.", "Veteran glue.", "Hustle guy."
  "Kenrich Williams": "Glue player",
  "Alex Caruso": "Glue player",
  "Derrick White": "Glue player",
  "Harrison Barnes": "Glue player",
  "Vince Williams Jr.": "Glue player",
  // Hub centers: "Best passer alive.", "Baby Jokic."
  "Nikola Jokic": "Hub center",
  "Alperen Sengun": "Hub center",
  // "Rebounding leader.", "Rebounds, nothing else."
  "Domantas Sabonis": "Rebounding center",
  "Andre Drummond": "Rebounding center",
  // Perimeter stoppers: "Steals leader.", "Defense only.", "Grand Theft Alvarado.", ...
  "Dyson Daniels": "Perimeter stopper",
  "Kris Dunn": "Perimeter stopper",
  "Jose Alvarado": "Perimeter stopper",
  "Jalen Suggs": "Perimeter stopper",
  "Cason Wallace": "Perimeter stopper",
  "Luguentz Dort": "Perimeter stopper",
  "Marcus Smart": "Perimeter stopper",
  "Davion Mitchell": "Perimeter stopper",
  // "Backup floor general.", "Big playmaking guard."
  "Tre Jones": "Floor general",
  "Josh Giddey": "Playmaking guard",
  // Floor spacers: every note that leads with the shot.
  "Isaiah Joe": "Floor spacer",
  "Reed Sheppard": "Floor spacer",
  "Anfernee Simons": "Floor spacer",
  "Donte DiVincenzo": "Floor spacer",
  "Kon Knueppel": "Floor spacer",
  "Grayson Allen": "Floor spacer",
  "Max Strus": "Floor spacer",
  "Bogdan Bogdanovic": "Floor spacer",
  "Sam Hauser": "Floor spacer",
  "Michael Porter Jr.": "Floor spacer",
  "Trey Murphy III": "Floor spacer",
  "Devin Vassell": "Floor spacer",
  "Cam Johnson": "Floor spacer",
  "Luke Kennard": "Floor spacer",
  "Simone Fontecchio": "Floor spacer",
  "Julian Strawther": "Floor spacer",
  "Dalton Knecht": "Floor spacer",
  "Gradey Dick": "Floor spacer",
  // "3-and-D." in the note.
  "Aaron Nesmith": "3-and-D wing",
  "Max Christie": "3-and-D wing",
  "Keegan Murray": "3-and-D wing",
  "Nickeil Alexander-Walker": "3-and-D wing",
  "Jaylen Wells": "3-and-D wing",
  "Dorian Finney-Smith": "3-and-D wing",
  "Keon Ellis": "3-and-D wing",
  // Defensive wings: "All-Defense.", "Lockdown wing.", "Defensive menace.", ...
  "OG Anunoby": "Defensive wing",
  "Jaden McDaniels": "Defensive wing",
  "Ausar Thompson": "Defensive wing",
  "Herb Jones": "Defensive wing",
  "Toumani Camara": "Defensive wing",
  "Peyton Watson": "Defensive wing",
  "Matisse Thybulle": "Defensive wing",
  // "Point forward.", "Breakout point forward.", "Rebounds like a big."
  "Scottie Barnes": "Point forward",
  "Deni Avdija": "Point forward",
  "Josh Hart": "Rebounding wing",
};

export interface DraftRecord {
  year: number;
  /** Overall pick, 1 to 60. */
  pick: number;
}

export interface CareerRecord {
  /** Null when the player went undrafted. */
  draft: DraftRecord | null;
  /** The year his first NBA season started (2020 for 2020-21), when the note does not count it. */
  debut?: number;
}

const drafted = (year: number, pick: number, debut?: number): CareerRecord => ({
  draft: { year, pick },
  ...(debut === undefined ? {} : { debut }),
});

const undrafted = (debut?: number): CareerRecord => ({
  draft: null,
  ...(debut === undefined ? {} : { debut }),
});

/**
 * Public draft and debut records for the players the snapshot gives no 2025-26 line, where the
 * card note is silent. Notes reading "Nth overall pick." name this year's (2026) draft class.
 */
export const NBA_CAREER_RECORDS: Readonly<Record<string, CareerRecord>> = {
  // Point guards
  "Tyrese Haliburton": drafted(2020, 12, 2020),
  "Kyrie Irving": drafted(2011, 1, 2011),
  "Damian Lillard": drafted(2012, 6, 2012),
  "Darryn Peterson": drafted(2026, 2, 2026),
  "Darius Acuff Jr.": drafted(2026, 7, 2026),
  "Davion Mitchell": drafted(2021, 9, 2021),
  "Kingston Flemings": drafted(2026, 8, 2026),
  "Mike Conley": drafted(2007, 4, 2007),
  "Tre Mann": drafted(2021, 18, 2021),
  "Rob Dillingham": drafted(2024, 8, 2024),
  // Drafted first in 2016, but missed his first season injured.
  "Ben Simmons": drafted(2016, 1, 2017),
  "Dylan Harper": drafted(2025, 2),
  "Keyonte George": drafted(2023, 16),
  "C.J. McCollum": drafted(2013, 10),
  "Dejounte Murray": drafted(2016, 29),
  "Jrue Holiday": drafted(2009, 17),
  "Andrew Nembhard": drafted(2022, 31),
  "Anthony Black": drafted(2023, 6),
  "Isaiah Collier": drafted(2024, 29),
  "Fred VanVleet": undrafted(),
  "Brandin Podziemski": drafted(2023, 19),
  "Daniss Jenkins": undrafted(),
  "T.J. McConnell": undrafted(),
  "Jeremiah Fears": drafted(2025, 7),
  "Nolan Traore": drafted(2025, 19),
  "Brandon Williams": undrafted(),
  "Jamal Shead": drafted(2024, 45),
  "Scotty Pippen Jr.": undrafted(),
  "Pat Spencer": undrafted(),
  "Jordan Goodwin": undrafted(),
  // Shooting guards
  "Keaton Wagler": drafted(2026, 5, 2026),
  "Mikel Brown Jr.": drafted(2026, 6, 2026),
  "Marcus Smart": drafted(2014, 6, 2014),
  "Gradey Dick": drafted(2023, 13, 2023),
  "Keon Ellis": undrafted(2022),
  "Brayden Burries": drafted(2026, 10, 2026),
  "Cam Whitmore": drafted(2023, 20, 2023),
  "Luke Kennard": drafted(2017, 12, 2017),
  "Ochai Agbaji": drafted(2022, 14, 2022),
  "Kentavious Caldwell-Pope": drafted(2013, 8, 2013),
  "Josh Green": drafted(2020, 18, 2020),
  "Stephon Castle": drafted(2024, 4),
  "Ayo Dosunmu": drafted(2021, 38),
  "Shaedon Sharpe": drafted(2022, 7),
  "Cedric Coward": drafted(2025, 11),
  "Christian Braun": drafted(2022, 21),
  "Malik Monk": drafted(2017, 11),
  "Duncan Robinson": undrafted(),
  "Miles McBride": drafted(2021, 36),
  "Landry Shamet": drafted(2018, 26),
  "Sam Merrill": drafted(2020, 60),
  "Ja'Kobe Walter": drafted(2024, 19),
  "De'Anthony Melton": drafted(2018, 46),
  "Cam Spencer": drafted(2024, 53),
  "Egor Demin": drafted(2025, 8),
  "Baylor Scheierman": drafted(2024, 30),
  "Kevin Huerter": drafted(2018, 19),
  // Small forwards
  "AJ Dybantsa": drafted(2026, 1, 2026),
  "Caleb Wilson": drafted(2026, 4, 2026),
  "Nate Ament": drafted(2026, 13, 2026),
  "Devin Carter": drafted(2024, 13, 2024),
  "Dalton Knecht": drafted(2024, 17, 2024),
  "Jake LaRavia": drafted(2022, 19, 2022),
  "Julian Strawther": drafted(2023, 29, 2023),
  "Kyle Anderson": drafted(2014, 30, 2014),
  "Haywood Highsmith": undrafted(2018),
  "Dailyn Swain": drafted(2026, 15, 2026),
  "Matisse Thybulle": drafted(2019, 20, 2019),
  "Vince Williams Jr.": drafted(2022, 47, 2022),
  "Saddiq Bey": drafted(2020, 19),
  "Brice Sensabaugh": drafted(2023, 28),
  "Naji Marshall": undrafted(),
  "Jarace Walker": drafted(2023, 8),
  "Gui Santos": drafted(2022, 55),
  "Pelle Larsson": drafted(2024, 44),
  "De'Andre Hunter": drafted(2019, 4),
  "Ousmane Dieng": drafted(2022, 11),
  "Carter Bryant": drafted(2025, 14),
  "Jaylon Tyson": drafted(2024, 20),
  "Moses Moody": drafted(2021, 14),
  "Hugo González": drafted(2025, 28),
  "Isaac Okoro": drafted(2020, 5),
  "Javonte Green": undrafted(),
  "Gary Payton II": undrafted(),
  "Terrence Shannon Jr.": drafted(2024, 27),
  "Nique Clifford": drafted(2025, 24),
  "Tarik Biberovic": undrafted(),
  "Alpha Diallo": undrafted(),
  // Power forwards
  "Cameron Boozer": drafted(2026, 3, 2026),
  "Yaxel Lendeborg": drafted(2026, 11, 2026),
  "Morez Johnson Jr.": drafted(2026, 9, 2026),
  "Taylor Hendricks": drafted(2023, 9, 2023),
  "Trey Lyles": drafted(2015, 12, 2015),
  "Dean Wade": undrafted(2019),
  "Trendon Watford": undrafted(2021),
  "Simone Fontecchio": undrafted(2022),
  "Larry Nance Jr.": drafted(2015, 27, 2015),
  "Georges Niang": drafted(2016, 50, 2016),
  "Jalen Wilson": drafted(2023, 51, 2023),
  "Cody Williams": drafted(2024, 10, 2024),
  "Julian Champagnie": undrafted(),
  "Will Riley": drafted(2025, 21),
  "G.G. Jackson": drafted(2023, 45),
  "Derrick Jones Jr.": undrafted(),
  "Justin Champagnie": undrafted(),
  "Jarred Vanderbilt": drafted(2018, 41),
  "Danny Wolf": drafted(2025, 27),
  "Bogoljub Markovic": drafted(2025, 47),
  // Centers
  "Khaman Maluach": drafted(2025, 10, 2025),
  "Aday Mara": drafted(2026, 12, 2026),
  "Nick Richards": drafted(2020, 42, 2020),
  "Robert Williams III": drafted(2018, 27, 2018),
  "Hannes Steinbach": drafted(2026, 14, 2026),
  "Jaxson Hayes": drafted(2019, 8, 2019),
  "Moussa Diabate": drafted(2022, 43, 2022),
  "Day'Ron Sharpe": drafted(2021, 29, 2021),
  "Andre Drummond": drafted(2012, 9, 2012),
  "Mo Bamba": drafted(2018, 6, 2018),
  "Alex Sarr": drafted(2024, 2),
  "Collin Murray-Boyles": drafted(2025, 9),
  "Maxime Raynaud": drafted(2025, 42),
  "Wendell Carter Jr.": drafted(2018, 7),
  "Ryan Kalkbrenner": drafted(2025, 34),
  "Paul Reed": drafted(2020, 58),
  "Jaylin Williams": drafted(2022, 34),
  "Jalen Smith": drafted(2020, 10),
  "Jock Landale": undrafted(),
  "Luka Garza": drafted(2021, 52),
  "Zach Collins": drafted(2017, 10),
  "Olivier-Maxence Prosper": drafted(2023, 24),
  "Adem Bona": drafted(2024, 41),
  "Oso Ighodaro": drafted(2024, 40),
  "Thomas Sorber": drafted(2025, 15),
};

export type NbaAward = "mvp" | "finalsMvp" | "dpoy" | "roy";

export const NBA_AWARD_NAMES: Readonly<Record<NbaAward, string>> = {
  mvp: "MVP",
  finalsMvp: "Finals MVP",
  dpoy: "Defensive Player of the Year",
  roy: "Rookie of the Year",
};

/** Current players who have won each award, by card name. */
export const NBA_CURRENT_AWARDS: Readonly<Record<NbaAward, readonly string[]>> = {
  mvp: [
    "Shai Gilgeous-Alexander",
    "Nikola Jokic",
    "Giannis Antetokounmpo",
    "Joel Embiid",
    "Stephen Curry",
    "Kevin Durant",
    "James Harden",
    "LeBron James",
  ],
  finalsMvp: [
    "LeBron James",
    "Kawhi Leonard",
    "Kevin Durant",
    "Giannis Antetokounmpo",
    "Stephen Curry",
    "Nikola Jokic",
    "Jaylen Brown",
    "Shai Gilgeous-Alexander",
    "Jalen Brunson",
  ],
  dpoy: [
    "Victor Wembanyama",
    "Rudy Gobert",
    "Jaren Jackson Jr.",
    "Marcus Smart",
    "Giannis Antetokounmpo",
    "Evan Mobley",
    "Draymond Green",
    "Kawhi Leonard",
  ],
  roy: [
    "LeBron James",
    "Kevin Durant",
    "Kyrie Irving",
    "Damian Lillard",
    "Andrew Wiggins",
    "Karl-Anthony Towns",
    "Ben Simmons",
    "Luka Doncic",
    "Ja Morant",
    "LaMelo Ball",
    "Scottie Barnes",
    "Paolo Banchero",
    "Victor Wembanyama",
    "Stephon Castle",
    "Cooper Flagg",
  ],
};

export interface NoteTeamConflict {
  /** The franchise the note names instead of the subtitle's team. */
  franchise: "hawks";
  /** Text that must still be in the note for the conflict to apply. */
  cue: string;
}

/**
 * Cards whose subtitle team and note disagree. Such a player keeps only the pools both teams
 * would give him (here the Eastern Conference) and joins no team, division or rivalry pool.
 */
export const NBA_NOTE_TEAM_CONFLICTS: Readonly<Record<string, NoteTeamConflict>> = {
  // Subtitle "Boston Celtics · SF", note "Traded to Atlanta."
  "Devin Carter": { franchise: "hawks", cue: "Atlanta" },
};
