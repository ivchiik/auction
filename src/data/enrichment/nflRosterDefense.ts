// Auction editorial reads of the current defensive players in the supplied NFL packs (graded
// 2026-12-20), one table per subtitle label (EDGE, DT, LB, CB, S). Row layout as in
// nflRosterOffense. Grades are human judgements, never measured stats; 2026 rookies are graded
// on projected rookie-season skill.
import type { NflRosterRow } from "./nflRosterOffense";

/** Axes: pass-rush moves, get-off & bend, power & length, run defense. */
export const NFL_EDGE_ROWS: readonly NflRosterRow[] = [
  ["Myles Garrett", "bend", 97, 98, 96, 88, "Rare get-off with power behind it"],
  ["Micah Parsons", "bend", 92, 99, 86, 80, "Blur off the edge from any alignment"],
  ["T.J. Watt", "allround", 96, 90, 88, 90, "Relentless sack-and-strip technician"],
  ["Aidan Hutchinson", "allround", 92, 88, 90, 90, "Non-stop hand fighter"],
  ["Maxx Crosby", "power", 92, 86, 92, 96, "Endless motor, elite against the run"],
  ["Nick Bosa", "power", 97, 88, 92, 86, "Hand-usage master"],
  ["Trey Hendrickson", "power", 92, 86, 88, 72, "Long-arm sack producer"],
  ["Will Anderson Jr.", "allround", 90, 90, 90, 90, "Complete young edge"],
  ["Nik Bonitto", "bend", 86, 96, 72, 72, "Bendy speed rusher"],
  ["Danielle Hunter", "power", 90, 88, 92, 84, "Long-levered closer"],
  ["Jared Verse", "power", 86, 84, 92, 86, "Violent hands and bull rush"],
  ["Abdul Carter", "bend", 82, 94, 80, 76, "Explosive second-year rusher"],
  ["Brian Burns", "bend", 86, 94, 76, 76, "Long, fast and productive"],
  ["Jonathan Greenard", "allround", 86, 84, 84, 84, "Productive technician"],
  ["Rashan Gary", "power", 80, 86, 86, 78, "Explosive but streaky"],
  ["Jaelan Phillips", "bend", 82, 88, 80, 80, "Athletic rusher back from injuries"],
  ["Bradley Chubb", "allround", 80, 80, 82, 80, "Veteran two-way end"],
  ["David Bailey", "bend", 78, 90, 72, 66, "Rookie speed rusher"],
  ["Josh Sweat", "power", 84, 84, 86, 80, "Long, productive power rusher"],
  ["Jermaine Johnson", "allround", 80, 80, 84, 84, "Solid two-way end"],
  ["Boye Mafe", "bend", 78, 88, 76, 72, "Speed-first rusher"],
  ["Chase Young", "bend", 84, 86, 84, 76, "Former top pick back to double digits"],
  ["Laiatu Latu", "bend", 88, 84, 78, 72, "Polished hand fighter"],
  ["Odafe Oweh", "bend", 76, 92, 80, 72, "Explosive athlete, raw moves"],
  ["Rueben Bain Jr.", "power", 80, 78, 86, 78, "Powerful rookie end"],
  ["Kwity Paye", "allround", 76, 78, 82, 84, "Steady edge-setter"],
  ["Von Miller", "bend", 86, 74, 70, 66, "Veteran craft, little burst left"],
  ["Dayo Odeyingbo", "power", 72, 74, 82, 76, "Big body still finding production"],
  ["Jalyx Hunt", "bend", 74, 84, 74, 70, "Rotational speed rusher"],
  ["Dre'Mont Jones", "power", 78, 76, 80, 74, "Rotation inside-out rusher"],
  ["Arden Key", "bend", 78, 82, 70, 62, "Situational rusher"],
  ["Michael Hoecht", "allround", 72, 72, 76, 74, "Rotation end"],
];

/** Axes: interior pass rush, run anchor, first-step quickness, motor & versatility. */
export const NFL_DT_ROWS: readonly NflRosterRow[] = [
  ["Jalen Carter", "penetrator", 90, 86, 96, 84, "First step offenses can't block"],
  ["Chris Jones", "penetrator", 96, 84, 92, 90, "Interior wrecking ball"],
  ["Dexter Lawrence", "nose", 88, 96, 84, 90, "Nose tackle who still collapses the pocket"],
  ["Quinnen Williams", "penetrator", 90, 86, 92, 88, "Quick hands, constant disruption"],
  ["Jeffery Simmons", "penetrator", 92, 92, 90, 90, "Pocket wrecker who also stuffs the run"],
  ["Vita Vea", "nose", 84, 98, 80, 88, "Immovable mass with a push"],
  ["Byron Murphy II", "penetrator", 84, 80, 90, 82, "Disruptive young interior"],
  ["Jonathan Allen", "penetrator", 84, 84, 82, 84, "Veteran interior rusher"],
  ["Osa Odighizuwa", "penetrator", 82, 76, 88, 82, "Quick interior rusher"],
  ["T'Vondre Sweat", "nose", 70, 92, 66, 76, "Massive run anchor"],
  ["Aaron Donald", "penetrator", 95, 86, 92, 90, "The interior standard, now in his mid-thirties"],
];

/** Axes: range & speed, coverage, run fits & tackling, blitz & pressure. */
export const NFL_LB_ROWS: readonly NflRosterRow[] = [
  ["Fred Warner", "rangy", 96, 97, 94, 84, "Coverage linebacker without equal"],
  ["Roquan Smith", "rangy", 96, 88, 94, 84, "Sideline-to-sideline tackler"],
  ["Zack Baun", "blitz", 88, 84, 90, 94, "Downhill playmaker and blitzer"],
  ["Carson Schwesinger", "rangy", 88, 84, 86, 80, "Instinctive second-year starter"],
  ["Edgerrin Cooper", "rangy", 90, 82, 84, 86, "Rangy young playmaker"],
  ["Zaire Franklin", "thumper", 80, 72, 90, 78, "High-volume tackler"],
  ["Jack Campbell", "thumper", 84, 80, 94, 84, "Physical tackle machine"],
  ["Ernest Jones IV", "thumper", 80, 74, 92, 76, "Run stuffer"],
  ["Devin Lloyd", "cover", 86, 90, 82, 78, "Coverage playmaker"],
  ["Payton Wilson", "rangy", 92, 80, 80, 80, "Fast and rangy"],
  ["Arvell Reese", "blitz", 84, 74, 80, 86, "Rookie edge-linebacker hybrid"],
  ["Sonny Styles", "rangy", 86, 78, 80, 76, "Rookie with safety-like range"],
  ["Demario Davis", "thumper", 82, 82, 92, 86, "Ageless leader"],
  ["Quay Walker", "rangy", 86, 76, 82, 78, "Big, fast and aggressive"],
  ["Nakobe Dean", "rangy", 84, 80, 84, 82, "Instinctive when healthy"],
  ["Jamien Sherwood", "thumper", 78, 74, 88, 74, "Quiet tackling machine"],
  ["Leo Chenal", "blitz", 76, 68, 88, 90, "Blitzing thumper"],
  ["Kaden Elliss", "blitz", 80, 74, 84, 88, "Versatile pressure linebacker"],
  ["Isaiah Simmons", "cover", 86, 74, 66, 70, "Athletic special-teamer"],
];

/** Axes: man coverage, zone instincts & ball skills, speed & recovery, tackling & physicality. */
export const NFL_CB_ROWS: readonly NflRosterRow[] = [
  ["Patrick Surtain II", "man", 98, 92, 94, 84, "Shadows No. 1 receivers"],
  ["Sauce Gardner", "man", 94, 86, 88, 80, "Long, sticky press coverage"],
  ["Derek Stingley Jr.", "man", 94, 90, 92, 78, "Smooth shadow corner"],
  ["Trent McDuffie", "nickel", 92, 92, 90, 90, "Plays outside or in the slot at the same level"],
  ["Quinyon Mitchell", "man", 92, 84, 96, 82, "Fast lockdown corner"],
  ["Devon Witherspoon", "nickel", 86, 86, 88, 96, "Slot corner who tackles like a safety"],
  ["Jalen Ramsey", "nickel", 88, 88, 82, 88, "Versatile veteran with a voice"],
  ["Tariq Woolen", "man", 82, 84, 96, 72, "Long, fast press corner"],
  ["Mansoor Delane", "man", 82, 80, 84, 74, "Rookie cover corner"],
  ["Mike Sainristil", "nickel", 80, 86, 82, 86, "Ball-hawking nickel"],
  ["Jamel Dean", "man", 84, 82, 90, 78, "Speedy veteran corner"],
  ["Nate Hobbs", "nickel", 76, 76, 80, 86, "Physical nickel"],
  ["Rasul Douglas", "zone", 76, 88, 72, 80, "Veteran zone corner"],
];

/** Axes: range, ball skills, box & tackling, versatility. */
export const NFL_S_ROWS: readonly NflRosterRow[] = [
  ["Kyle Hamilton", "hybrid", 94, 88, 95, 99, "Plays every role on the back end"],
  ["Derwin James", "hybrid", 86, 84, 94, 96, "Box, slot or deep, all at a high level"],
  ["Minkah Fitzpatrick", "free", 90, 88, 84, 88, "Rangy veteran playmaker"],
  ["Kevin Byard", "free", 86, 94, 82, 82, "Instinctive ballhawk"],
  ["Caleb Downs", "hybrid", 84, 80, 82, 86, "Rookie with veteran instincts"],
  ["C.J. Gardner-Johnson", "hybrid", 80, 82, 82, 84, "Versatile hitter with an edge"],
  ["Jaquan Brisker", "box", 80, 74, 90, 82, "Downhill hitter"],
  ["Alohi Gilman", "free", 82, 78, 82, 80, "Steady starting safety"],
  ["Andre Cisco", "free", 84, 82, 76, 76, "Rangy reserve safety"],
];
