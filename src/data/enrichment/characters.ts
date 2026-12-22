// Characters: the snapshot character cards of four casts, re-graded from their own card text. Each
// cast file (characters<Cast>.ts) holds the sheets; this module turns them into profiles and draws
// the discovery pools from what the cards say (family names, weapons, debut years, roles), never
// from grades. No card, fact or appearance is added, so the group has no additions.
import { DRAGON_BALL_CAST } from "./charactersDragonBall";
import { LOONEY_TUNES_CAST } from "./charactersLooneyTunes";
import { NARUTO_CAST } from "./charactersNaruto";
import { NINTENDO_CAST } from "./charactersNintendo";
import type { CharacterCast, CharacterSheet } from "./charactersShared";
import type { SourceEntry } from "./sourceTypes";
import type { GroupPlan, PoolRule, Profile } from "./types";

const GROUP = "characters";

/** Dragon Ball and Naruto share the anime scale; Nintendo and Looney Tunes keep their own axes. */
const CASTS: readonly CharacterCast[] = [
  DRAGON_BALL_CAST,
  NARUTO_CAST,
  NINTENDO_CAST,
  LOONEY_TUNES_CAST,
];

const METHOD =
  "Every snapshot character card is graded only from its own text (name, subtitle, note and hero " +
  "or villain tag) and from cast cards that name it. Each cast keeps axes that follow its snapshot " +
  "rubric. Dragon Ball and Naruto share one raw-power scale (peak power, reach, record, technique, " +
  "durability, battle sense), so anime pools can mix them; Nintendo weighs strength with a nod to " +
  "the games (strength, scale, toolkit, feat, series weight); Looney Tunes weighs how loved a " +
  "character is and how good the show is (gag craft, voice, star power, chemistry, legacy). A " +
  "card's role sets how much each axis counts, the weights add up to 100, and the rating is the " +
  "weighted grade rounded half up. Pools follow what the cards say, never their grades.";

/** One graded card: its Studio id, its cast and its sheet. */
interface Member {
  /** "characters--naruto-gaara". */
  id: string;
  cast: CharacterCast;
  sheet: CharacterSheet<string>;
}

type Include = (member: Member) => boolean;

interface PoolSpec extends Omit<PoolRule, "ids"> {
  includes: Include;
}

/** "naruto--gaara" is "characters--naruto-gaara": the snapshot card id with its "--" made one dash. */
const studioIdOf = (cardId: string): string => `${GROUP}--${cardId.replace("--", "-")}`;

const sourceOf = (cast: CharacterCast): string =>
  `Facts restate this ${cast.title} card's own text. Grades and role weights are Auction's ` +
  "subjective editorial reading of that card and of cast cards that name it, not measured " +
  `statistics or outside sources. The snapshot's own basis, ${cast.rubric}, stays beside them.`;

const profileOf = ({ id, cast, sheet }: Member): Profile => {
  const role = cast.roles[sheet.role];
  return {
    id,
    role: role?.label ?? "",
    facts: sheet.facts.map(([label, value]) => ({ label, value })),
    metrics: cast.axes.map((label, index) => {
      const grade = sheet.grades[index];
      return {
        label,
        value: grade?.[0] ?? 0,
        weight: role?.weights[index] ?? 0,
        basis: grade?.[1] ?? "",
      };
    }),
    source: sourceOf(cast),
  };
};

// Pool rules. Curated lists name snapshot card ids; the card text that earns each place is in the
// pool's description and in the card's own facts.
const cards = (...cardIds: string[]): Include => {
  const chosen = new Set(cardIds);
  return ({ sheet }) => chosen.has(sheet.card);
};

const rolesOf =
  (cast: CharacterCast, ...roles: string[]): Include =>
  (member) =>
    member.cast === cast && roles.includes(member.sheet.role);

const factLabelled =
  (cast: CharacterCast, ...labels: string[]): Include =>
  (member) =>
    member.cast === cast && member.sheet.facts.some(([label]) => labels.includes(label));

const anyOf =
  (...includes: Include[]): Include =>
  (member) =>
    includes.some((include) => include(member));

/** A Looney Tunes card whose debut year, read off its subtitle, falls inside the years given. */
const debutIn =
  (from: number, to: number): Include =>
  ({ cast, sheet }) => {
    const year = Number(sheet.facts.find(([label]) => label === "Debut")?.[1]);
    return cast === LOONEY_TUNES_CAST && year >= from && year <= to;
  };

const SAIYAN = /\bSaiyans?\b/;

/** Dragon Ball and Naruto pools say so: only they share one scale, so only they mix. */
const ANIME_SCALE = "on the raw-power scale they share";

const POOLS: readonly PoolSpec[] = [
  {
    slug: "anime-borrowed-power",
    title: "Anime: borrowed power",
    section: "Power source",
    description: `Dragon Ball and Naruto cards, ${ANIME_SCALE}, whose own text credits a fusion, a wish, a sealed beast, a borrowed or merged body, or absorbed power.`,
    includes: cards(
      "dragon-ball--gotenks",
      "dragon-ball--vegito",
      "dragon-ball--gogeta",
      "dragon-ball--piccolo",
      "dragon-ball--granolah",
      "dragon-ball--gas",
      "dragon-ball--zamasu",
      "dragon-ball--goku-black",
      "naruto--naruto-uzumaki",
      "naruto--killer-bee",
      "naruto--obito-uchiha",
      "naruto--madara-uchiha",
      "naruto--kisame-hoshigaki",
      "naruto--boruto-uzumaki",
      "naruto--momoshiki-otsutsuki"
    ),
  },
  {
    slug: "anime-spare-bodies",
    title: "Anime: built, stolen and spare bodies",
    section: "Power source",
    description: `Dragon Ball and Naruto cards, ${ANIME_SCALE}, whose card gives them a built, merged, stolen or spare body: androids, a puppet body, six bodies or five hearts.`,
    includes: anyOf(
      rolesOf(DRAGON_BALL_CAST, "engineered"),
      cards(
        "dragon-ball--zamasu",
        "dragon-ball--goku-black",
        "naruto--sasori",
        "naruto--orochimaru",
        "naruto--pain",
        "naruto--kakuzu"
      )
    ),
  },
  {
    slug: "naruto-seals-and-beasts",
    title: "Naruto: seals, beasts and the Edo Tensei",
    section: "Power source",
    description: "Naruto cards whose own text names a seal, a tailed beast or the Edo Tensei.",
    includes: cards(
      "naruto--naruto-uzumaki",
      "naruto--sakura-haruno",
      "naruto--minato-namikaze",
      "naruto--hashirama-senju",
      "naruto--tobirama-senju",
      "naruto--hiruzen-sarutobi",
      "naruto--killer-bee",
      "naruto--boruto-uzumaki",
      "naruto--madara-uchiha",
      "naruto--obito-uchiha",
      "naruto--orochimaru",
      "naruto--kabuto-yakushi"
    ),
  },
  {
    slug: "nintendo-gods",
    title: "Nintendo: gods and god-fighters",
    section: "Power source",
    description:
      "Nintendo cards whose own text makes them a god, a goddess, a creator, a watcher of the cosmos, a god's angel or an evil met only with prayer, or has them beat, punch or carry the sword of one.",
    includes: cards(
      "nintendo--arceus",
      "nintendo--palutena",
      "nintendo--medusa",
      "nintendo--zanza",
      "nintendo--rosalina",
      "nintendo--giygas",
      "nintendo--pit",
      "nintendo--kirby",
      "nintendo--bayonetta",
      "nintendo--shulk"
    ),
  },
  {
    slug: "anime-family-ties",
    title: "Anime: family ties",
    section: "Lineage",
    description: `Dragon Ball and Naruto cards, ${ANIME_SCALE}, tied to another card of the same cast by a family name both carry or by a parent, sibling or spouse their card names.`,
    includes: cards(
      "dragon-ball--goku",
      "dragon-ball--bardock",
      "dragon-ball--raditz",
      "dragon-ball--gohan",
      "dragon-ball--videl",
      "dragon-ball--krillin",
      "dragon-ball--android-18",
      "dragon-ball--frieza",
      "dragon-ball--cooler",
      "naruto--naruto-uzumaki",
      "naruto--boruto-uzumaki",
      "naruto--sasuke-uchiha",
      "naruto--itachi-uchiha",
      "naruto--madara-uchiha",
      "naruto--obito-uchiha",
      "naruto--hashirama-senju",
      "naruto--tobirama-senju",
      "naruto--hinata-hyuga",
      "naruto--neji-hyuga",
      "naruto--kaguya-otsutsuki",
      "naruto--momoshiki-otsutsuki"
    ),
  },
  {
    slug: "dragon-ball-saiyan-forms",
    title: "Dragon Ball: Saiyan forms",
    section: "Lineage",
    description:
      "Dragon Ball cards whose own card makes them a Saiyan, gives them a Saiyan form or fuses Saiyan fighters.",
    includes: anyOf(
      rolesOf(DRAGON_BALL_CAST, "saiyan", "fusion"),
      ({ cast, sheet }) =>
        cast === DRAGON_BALL_CAST && sheet.facts.some(([, value]) => SAIYAN.test(value))
    ),
  },
  {
    slug: "anime-fists-first",
    title: "Anime: fists first",
    section: "Style",
    description: `Dragon Ball's martial artists beside Naruto's taijutsu, Gentle Fist and medical brawlers, ${ANIME_SCALE}.`,
    includes: anyOf(
      rolesOf(DRAGON_BALL_CAST, "martial"),
      rolesOf(NARUTO_CAST, "taijutsu", "gentleFist", "medic")
    ),
  },
  {
    slug: "anime-blades-and-bombs",
    title: "Anime: blades, puppets and bombs",
    section: "Style",
    description: `Dragon Ball and Naruto cards, ${ANIME_SCALE}, whose own text arms them with a sword, a scythe, a blade, bone swords, puppets, clay bombs or Samehada.`,
    includes: cards(
      "dragon-ball--trunks",
      "dragon-ball--dabura",
      "dragon-ball--goku-black",
      "naruto--zabuza-momochi",
      "naruto--killer-bee",
      "naruto--itachi-uchiha",
      "naruto--kimimaro",
      "naruto--sasori",
      "naruto--deidara",
      "naruto--kisame-hoshigaki"
    ),
  },
  {
    slug: "naruto-know-how",
    title: "Naruto: know-how over raw power",
    section: "Style",
    description:
      "Naruto cards Auction reads as specialists, whose text rests on copied, invented or forbidden jutsu, one signature trick or a plan rather than a top form.",
    includes: rolesOf(NARUTO_CAST, "scholar", "forbidden", "trickster", "strategist"),
  },
  {
    slug: "nintendo-at-range",
    title: "Nintendo: at range",
    section: "Style",
    description:
      "Nintendo cards whose own text gives them something to throw, fire or breathe: fire, an arm cannon, heel guns, a bow, a cannon, volts, aura, water shuriken or copied weapons.",
    includes: cards(
      "nintendo--mario",
      "nintendo--samus-aran",
      "nintendo--bayonetta",
      "nintendo--pit",
      "nintendo--king-k-rool",
      "nintendo--charizard",
      "nintendo--pikachu",
      "nintendo--lucario",
      "nintendo--greninja",
      "nintendo--bowser",
      "nintendo--mega-man"
    ),
  },
  {
    slug: "nintendo-up-close",
    title: "Nintendo: up close",
    section: "Style",
    description:
      "Nintendo cards whose own text has them fight up close: a sword, a bow that splits into blades, a bat, a hammer, a punch or a jump on everything.",
    includes: cards(
      "nintendo--link",
      "nintendo--shulk",
      "nintendo--pit",
      "nintendo--ness",
      "nintendo--king-dedede",
      "nintendo--captain-falcon",
      "nintendo--donkey-kong",
      "nintendo--knuckles",
      "nintendo--bayonetta",
      "nintendo--mario"
    ),
  },
  {
    slug: "looney-chase-comedy",
    title: "Looney Tunes: chase comedy",
    section: "Style",
    description:
      "Looney Tunes cards Auction casts as pursuers, targets, speedsters, hapless foes or giant killers: the chase half of the cast.",
    includes: rolesOf(
      LOONEY_TUNES_CAST,
      "pursuer",
      "target",
      "speedster",
      "hapless",
      "giantKiller"
    ),
  },
  {
    slug: "naruto-story-links",
    title: "Naruto: story links",
    section: "Story links",
    description:
      "Naruto cards whose own text names another card of the cast, and the cards they name.",
    includes: cards(
      "naruto--sasuke-uchiha",
      "naruto--jiraiya",
      "naruto--might-guy",
      "naruto--hiruzen-sarutobi",
      "naruto--hashirama-senju",
      "naruto--hinata-hyuga",
      "naruto--kimimaro",
      "naruto--shikamaru-nara",
      "naruto--boruto-uzumaki",
      "naruto--zabuza-momochi",
      "naruto--momoshiki-otsutsuki",
      "naruto--naruto-uzumaki",
      "naruto--madara-uchiha",
      "naruto--orochimaru",
      "naruto--pain",
      "naruto--gaara",
      "naruto--rock-lee",
      "naruto--hidan"
    ),
  },
  {
    slug: "nintendo-story-links",
    title: "Nintendo: story links",
    section: "Story links",
    description:
      "Nintendo cards whose own text names another card of the cast or shares the Triforce with one, and the cards they name.",
    includes: cards(
      "nintendo--link",
      "nintendo--zelda",
      "nintendo--ganondorf",
      "nintendo--samus-aran",
      "nintendo--ridley",
      "nintendo--dark-samus",
      "nintendo--kirby",
      "nintendo--marx",
      "nintendo--pit",
      "nintendo--palutena",
      "nintendo--shulk",
      "nintendo--zanza",
      "nintendo--ness",
      "nintendo--giygas",
      "nintendo--sonic-the-hedgehog",
      "nintendo--metal-sonic"
    ),
  },
  {
    slug: "nintendo-named-foes",
    title: "Nintendo: named foes",
    section: "Story links",
    description:
      "Nintendo cards whose own text names who they beat, fought, tricked, held, stopped or killed.",
    includes: cards(
      "nintendo--luigi",
      "nintendo--ness",
      "nintendo--ridley",
      "nintendo--andross",
      "nintendo--marx",
      "nintendo--zelda",
      "nintendo--rayquaza",
      "nintendo--mega-man",
      "nintendo--kirby",
      "nintendo--bayonetta"
    ),
  },
  {
    slug: "looney-pairings",
    title: "Looney Tunes: named pairings",
    section: "Story links",
    description:
      "Looney Tunes cards whose own card names another card of the cast as owner, keeper, rival, partner, target or opposite, and the cards they name.",
    includes: cards(
      "looney-tunes--tweety",
      "looney-tunes--granny",
      "looney-tunes--sylvester",
      "looney-tunes--hippety-hopper",
      "looney-tunes--foghorn-leghorn",
      "looney-tunes--barnyard-dawg",
      "looney-tunes--henery-hawk",
      "looney-tunes--bugs-bunny",
      "looney-tunes--beaky-buzzard",
      "looney-tunes--cecil-turtle",
      "looney-tunes--ralph-wolf",
      "looney-tunes--sam-sheepdog",
      "looney-tunes--porky-pig",
      "looney-tunes--petunia-pig"
    ),
  },
  {
    slug: "looney-first-shorts",
    title: "Looney Tunes: the first shorts",
    section: "Debut era",
    description: "Looney Tunes cards whose card dates their debut between 1935 and 1942.",
    includes: debutIn(1935, 1942),
  },
  {
    slug: "looney-forties",
    title: "Looney Tunes: forties debuts",
    section: "Debut era",
    description: "Looney Tunes cards whose card dates their debut between 1940 and 1949.",
    includes: debutIn(1940, 1949),
  },
  {
    slug: "looney-late-arrivals",
    title: "Looney Tunes: 1948 and later",
    section: "Debut era",
    description: "Looney Tunes cards whose card dates their debut in 1948 or later.",
    includes: debutIn(1948, Number.POSITIVE_INFINITY),
  },
  {
    slug: "dragon-ball-titles",
    title: "Dragon Ball: titles and ranks",
    section: "Billing",
    description:
      "Dragon Ball cards that carry a title or a rank on their own card, from prince and emperor to god, angel and hermit.",
    includes: factLabelled(DRAGON_BALL_CAST, "Title", "Rank"),
  },
  {
    slug: "nintendo-big-billing",
    title: "Nintendo: big billing",
    section: "Billing",
    description:
      "Nintendo cards billed by a title or a superlative on their own card: a goddess, a king, a witch, the ultimate life form or the face of the whole thing.",
    includes: cards(
      "nintendo--mewtwo",
      "nintendo--shadow-the-hedgehog",
      "nintendo--giygas",
      "nintendo--pikachu",
      "nintendo--bowser",
      "nintendo--palutena",
      "nintendo--medusa",
      "nintendo--bayonetta",
      "nintendo--king-k-rool",
      "nintendo--greninja"
    ),
  },
  {
    slug: "looney-catchphrases",
    title: "Looney Tunes: catchphrases and calls",
    section: "Billing",
    description:
      "Looney Tunes cards that carry a catchphrase, a call, a boast, a greeting, a running bit or a song.",
    includes: factLabelled(
      LOONEY_TUNES_CAST,
      "Catchphrase",
      "Call",
      "Boast",
      "Greeting",
      "Bit",
      "Song"
    ),
  },
];

export const buildGroup = (entries: readonly SourceEntry[]): GroupPlan => {
  // A sheet finds its entry through the snapshot card it grades, the entry's own card first and
  // then its other appearances; the Studio id rule is the fallback.
  const entryIds = new Set(entries.map((entry) => entry.id));
  const entryIdOfCard = new Map<string, string>();
  for (const entry of entries) {
    if (!entryIdOfCard.has(entry.card.id)) entryIdOfCard.set(entry.card.id, entry.id);
  }
  for (const entry of entries) {
    for (const { cardId } of entry.origins) {
      if (!entryIdOfCard.has(cardId)) entryIdOfCard.set(cardId, entry.id);
    }
  }
  const memberById = new Map<string, Member>();
  for (const cast of CASTS) {
    for (const sheet of cast.sheets) {
      const id = entryIdOfCard.get(sheet.card) ?? studioIdOf(sheet.card);
      if (entryIds.has(id) && !memberById.has(id)) memberById.set(id, { id, cast, sheet });
    }
  }
  // Source entries in their own order. An entry without a sheet gets no profile, so the core keeps
  // its imported rating and reports it.
  const members = entries.flatMap((entry) => {
    const member = memberById.get(entry.id);
    return member ? [member] : [];
  });
  const pools: PoolRule[] = POOLS.map(({ includes, ...text }) => ({
    ...text,
    ids: members.filter(includes).map(({ id }) => id),
  }));
  return { profiles: members.map(profileOf), additions: [], pools, method: METHOD };
};
