// Looney Tunes, graded on what its snapshot rubric values: how loved the character is and how good
// the show is. Every basis quotes or reads the card itself (debut year from the subtitle, the note's
// lines and pairings); nothing comes from outside the snapshot.
import { CARTOON_AXES, type CharacterCast } from "./charactersShared";

type LooneyRole =
  | "headliner"
  | "screwball"
  | "pioneer"
  | "pursuer"
  | "target"
  | "speedster"
  | "hapless"
  | "loudmouth"
  | "wildcard"
  | "deadpan"
  | "giantKiller"
  | "schemer"
  | "romancer"
  | "modern"
  | "oneOff";

// Weights in axis order: gag craft, voice, star power, chemistry, legacy.
export const LOONEY_TUNES_CAST: CharacterCast<LooneyRole> = {
  packId: "looney-tunes",
  title: "Looney Tunes",
  rubric: "how loved the character is and how good the show is",
  axes: CARTOON_AXES,
  roles: {
    // A headliner is judged as much on billing as on the gags.
    headliner: { label: "Headline trickster", weights: [25, 20, 25, 15, 15] },
    screwball: { label: "Screwball lead", weights: [30, 20, 20, 15, 15] },
    // Early-days cards are judged first on what they started.
    pioneer: { label: "Studio pioneer", weights: [15, 20, 20, 15, 30] },
    // A pursuer's comedy lives in the chase and in losing it.
    pursuer: { label: "Chase pursuer", weights: [30, 10, 15, 30, 15] },
    target: { label: "Chase target", weights: [25, 20, 15, 30, 10] },
    speedster: { label: "Speedster", weights: [25, 25, 20, 15, 15] },
    hapless: { label: "Hapless foe", weights: [30, 20, 10, 25, 15] },
    // Loudmouths are carried by their voice.
    loudmouth: { label: "Loudmouth", weights: [25, 30, 15, 20, 10] },
    // A wild card stands on its own look and chaos, so the pairing counts least.
    wildcard: { label: "Wild card", weights: [35, 15, 20, 10, 20] },
    // A deadpan foil exists to play off someone.
    deadpan: { label: "Deadpan foil", weights: [25, 15, 15, 30, 15] },
    giantKiller: { label: "Giant killer", weights: [30, 10, 20, 30, 10] },
    schemer: { label: "Space schemer", weights: [30, 30, 20, 10, 10] },
    romancer: { label: "Retired romancer", weights: [25, 15, 20, 15, 25] },
    modern: { label: "Modern lead", weights: [20, 25, 25, 15, 15] },
    oneOff: { label: "Musical one-off", weights: [35, 30, 10, 5, 20] },
  },
  sheets: [
    {
      card: "looney-tunes--bugs-bunny",
      role: "headliner",
      facts: [
        ["Debut", "1940"],
        ["Catchphrase", "Eh, what's up, Doc?"],
      ],
      grades: [
        [96, "Always wins, so every gag lands his way."],
        [98, "Opens on 'Eh, what's up, Doc?', the best-known line in the cast."],
        [99, "Billed as the most famous rabbit in the world."],
        [92, "Beaky's and Cecil's cards are written around him."],
        [95, "On screen since 1940 and, per the card, still always winning."],
      ],
    },
    {
      card: "looney-tunes--daffy-duck",
      role: "screwball",
      facts: [
        ["Debut", "1937"],
        ["Catchphrase", "You're despicable."],
      ],
      grades: [
        [97, "Called the funniest loser in animation."],
        [92, "'You're despicable' is his calling card."],
        [93, "Ranked by his card as animation's greatest loser: a star turn."],
        [78, "No partner named; his losing is a solo act."],
        [90, "A 1937 debut, behind only Porky in this cast."],
      ],
    },
    {
      card: "looney-tunes--porky-pig",
      role: "pioneer",
      facts: [
        ["Debut", "1935"],
        ["Catchphrase", "Th-th-th-that's all, folks."],
        ["Billing", "First star of the studio"],
      ],
      grades: [
        [72, "The card credits his stardom rather than a gag."],
        [94, "Owns the stammered 'That's all, folks'."],
        [85, "Called the first star of the whole studio."],
        [70, "Petunia's card names him her better half."],
        [97, "A 1935 debut, the earliest in the cast."],
      ],
    },
    {
      card: "looney-tunes--elmer-fudd",
      role: "hapless",
      facts: [
        ["Debut", "1940"],
        ["Catchphrase", "Be vewy vewy quiet."],
        ["Quarry", "The wabbit, never caught"],
      ],
      grades: [
        [86, "A hunter who has never once caught his rabbit."],
        [90, "'Be vewy vewy quiet', lisp included."],
        [74, "Defined by the rabbit he hunts more than by his own billing."],
        [88, "Built around 'the wabbit' he never catches."],
        [85, "A 1940 debut, the same year as Bugs."],
      ],
    },
    {
      card: "looney-tunes--tweety",
      role: "target",
      facts: [
        ["Debut", "1942"],
        ["Catchphrase", "I tawt I taw a puddy tat."],
        ["Owner", "Granny"],
      ],
      grades: [
        [85, "Sweeter than he looks, and meaner: the twist is the gag."],
        [93, "'I tawt I taw a puddy tat' is instantly his."],
        [80, "Kept by Granny and hunted by Sylvester: the centre of his act."],
        [94, "Granny guards him; Sylvester's card is spent chasing 'that bird'."],
        [84, "A 1942 debut; Sylvester has been after him for eighty years."],
      ],
    },
    {
      card: "looney-tunes--sylvester",
      role: "pursuer",
      facts: [
        ["Debut", "1945"],
        ["Catchphrase", "Sufferin' succotash."],
        ["Chasing", "That bird, for eighty years"],
      ],
      grades: [
        [90, "Eighty years of trying, and failing, to eat one bird."],
        [88, "'Sufferin' succotash' is his line."],
        [76, "A villain whose name turns up on Granny's and Hippety Hopper's cards."],
        [95, "Plays off Tweety, Granny and Hippety Hopper."],
        [86, "A 1945 debut with eighty years of chasing on the card."],
      ],
    },
    {
      card: "looney-tunes--road-runner",
      role: "speedster",
      facts: [
        ["Debut", "1949"],
        ["Call", "Meep meep."],
        ["Record", "Never touched"],
      ],
      grades: [
        [88, "Wins every chase without being touched."],
        [90, "Two words, 'meep meep', and the scene is his."],
        [84, "A hero the card calls untouched."],
        [86, "Shares his artwork and 1949 debut with Wile E. Coyote."],
        [85, "A 1949 debut, still never touched."],
      ],
    },
    {
      card: "looney-tunes--wile-e-coyote",
      role: "pursuer",
      facts: [
        ["Debut", "1949"],
        ["Boast", "Super genius."],
        ["Supplier", "ACME"],
      ],
      grades: [
        [98, "ACME's best customer and gravity's worst victim."],
        [82, "'Super genius' is a boast his falls keep disproving."],
        [88, "The main event of his own chase, by the card's telling."],
        [92, "Shares his artwork and 1949 debut with the Road Runner."],
        [90, "A 1949 debut still buying from ACME."],
      ],
    },
    {
      card: "looney-tunes--yosemite-sam",
      role: "loudmouth",
      facts: [
        ["Debut", "1945"],
        ["Boast", "Rootinest, tootinest, shootinest"],
      ],
      grades: [
        [82, "His own boast is the joke."],
        [92, "The rootinest, tootinest, shootinest boast in the cast."],
        [76, "A regular villain billed on bluster alone."],
        [70, "No rival named on his card."],
        [80, "A 1945 debut, alongside Sylvester and Pepé."],
      ],
    },
    {
      card: "looney-tunes--marvin-the-martian",
      role: "schemer",
      facts: [
        ["Debut", "1948"],
        ["Catchphrase", "Where's the kaboom?"],
        ["Origin", "Mars"],
      ],
      grades: [
        [88, "The missing Earth-shattering kaboom is the punchline."],
        [94, "'Where's the kaboom?' is one of the best lines in the cast."],
        [80, "The cast's only Martian, and a villain with a plan."],
        [66, "No foil named on his card."],
        [80, "A 1948 debut still waiting for his kaboom."],
      ],
    },
    {
      card: "looney-tunes--taz",
      role: "wildcard",
      facts: [
        ["Debut", "1954"],
        ["Billing", "Tasmanian Devil"],
        ["Style", "A tornado with teeth"],
      ],
      grades: [
        [92, "A tornado with teeth that eats everything."],
        [78, "Says nothing you can repeat: all noise, no lines."],
        [86, "Billed by his own title, Tasmanian Devil, not the series name."],
        [62, "No partner or rival named."],
        [78, "A 1954 debut, among the cast's later arrivals."],
      ],
    },
    {
      card: "looney-tunes--foghorn-leghorn",
      role: "loudmouth",
      facts: [
        ["Debut", "1946"],
        ["Catchphrase", "I say, I say, boy."],
        ["Rival", "Barnyard Dawg"],
      ],
      grades: [
        [80, "Volume is the gag: the loudest rooster in cartoons."],
        [95, "'I say, I say, boy' is pure voice comedy."],
        [78, "Henery Hawk's and Barnyard Dawg's cards both revolve around him."],
        [88, "Barnyard Dawg's sworn enemy and Henery Hawk's intended meal."],
        [78, "A 1946 debut, the same year as Barnyard Dawg."],
      ],
    },
    {
      card: "looney-tunes--speedy-gonzales",
      role: "speedster",
      facts: [
        ["Debut", "1953"],
        ["Call", "Ándale, ándale, arriba!"],
        ["Billing", "Fastest mouse in all Mexico"],
      ],
      grades: [
        [76, "Speed is the whole joke on his card."],
        [88, "'Ándale, ándale, arriba!' carries him."],
        [74, "Billed as the fastest mouse in all Mexico."],
        [60, "No rival named on his card."],
        [72, "A 1953 debut, among the later arrivals."],
      ],
    },
    {
      card: "looney-tunes--pepe-le-pew",
      role: "romancer",
      facts: [
        ["Debut", "1945"],
        ["Status", "Retired"],
      ],
      grades: [
        [58, "One joke, a skunk in love."],
        [62, "No line quoted on his card."],
        [60, "Retired, the card says, for good reasons."],
        [55, "His love interest goes unnamed."],
        [45, "Retired: the card closes the book on him."],
      ],
    },
    {
      card: "looney-tunes--lola-bunny",
      role: "modern",
      facts: [
        ["Debut", "1996"],
        ["Catchphrase", "Don't ever call me doll."],
        ["Credit", "Space Jam's best player"],
      ],
      grades: [
        [66, "The card sells her game, not her gags."],
        [80, "'Don't ever call me doll' sets her terms."],
        [78, "Billed as Space Jam's best player."],
        [58, "No partner named on her card."],
        [60, "A 1996 debut, four decades after the rest of the cast."],
      ],
    },
    {
      card: "looney-tunes--granny",
      role: "deadpan",
      facts: [
        ["Debut", "1950"],
        ["Keeps", "Tweety"],
        ["Threat to", "Sylvester"],
      ],
      grades: [
        [62, "Gets her laughs by stopping Sylvester."],
        [50, "No line quoted on her card."],
        [58, "Billed through Tweety and Sylvester rather than alone."],
        [90, "Tweety's owner and Sylvester's one real threat."],
        [66, "A 1950 debut, after Tweety and Sylvester."],
      ],
    },
    {
      card: "looney-tunes--gossamer",
      role: "wildcard",
      facts: [
        ["Debut", "1946"],
        ["Look", "Hairy, orange, in sneakers"],
      ],
      grades: [
        [80, "A hairy orange monster in sneakers is a sight gag on its own."],
        [52, "No line quoted on his card."],
        [62, "Carried by one look: orange hair, sneakers and a good hairdresser."],
        [50, "No partner or rival named."],
        [70, "On screen since 1946."],
      ],
    },
    {
      card: "looney-tunes--michigan-j-frog",
      role: "oneOff",
      facts: [
        ["Debut", "1955"],
        ["Short", "One Froggy Evening"],
        ["Song", "Hello my baby, hello my honey"],
      ],
      grades: [
        [88, "Only sings when nobody's watching: a perfect one-joke premise."],
        [86, "'Hello my baby, hello my honey': a song, not a catchphrase."],
        [60, "Billed by a single short, One Froggy Evening."],
        [50, "No partner named; the joke needs nobody watching."],
        [72, "A 1955 debut, the latest before Lola."],
      ],
    },
    {
      card: "looney-tunes--witch-hazel",
      role: "wildcard",
      facts: [
        ["Debut", "1954"],
        ["Trademark", "Hairpins left in mid-air"],
      ],
      grades: [
        [72, "Hairpins left hanging in the air: a precise sight gag."],
        [64, "A cackle, though no line is quoted."],
        [52, "No series billing or rival named."],
        [46, "Nobody named on her card."],
        [58, "A 1954 debut, among the later arrivals."],
      ],
    },
    {
      card: "looney-tunes--henery-hawk",
      role: "pursuer",
      facts: [
        ["Debut", "1942"],
        ["Size", "About a fist"],
        ["Target", "Foghorn Leghorn"],
      ],
      grades: [
        [68, "A fist-sized hawk hunting a rooster is the whole joke."],
        [48, "No line quoted on his card."],
        [50, "A supporting hero in Foghorn's orbit."],
        [76, "Wants to eat Foghorn Leghorn."],
        [70, "A 1942 debut, four years before Foghorn."],
      ],
    },
    {
      card: "looney-tunes--beaky-buzzard",
      role: "hapless",
      facts: [
        ["Debut", "1942"],
        ["Outrun by", "Bugs Bunny"],
      ],
      grades: [
        [60, "Slowness is his only joke."],
        [48, "No line quoted on his card."],
        [44, "On the card only to be outrun by Bugs."],
        [66, "Bugs runs circles around him."],
        [62, "A 1942 debut, the same year as Tweety and Henery."],
      ],
    },
    {
      card: "looney-tunes--ralph-wolf",
      role: "pursuer",
      facts: [
        ["Debut", "1953"],
        ["Opposite", "Sam Sheepdog"],
        ["Hours", "Clocks in, clocks out"],
      ],
      grades: [
        [80, "Sheep theft as a shift job: clocks in, clocks out."],
        [50, "No line of his own; Sam has the greeting."],
        [56, "Half of a double act, never billed alone."],
        [88, "His whole shift is spent against Sam Sheepdog."],
        [66, "A 1953 debut, the same year as Sam."],
      ],
    },
    {
      card: "looney-tunes--sam-sheepdog",
      role: "deadpan",
      facts: [
        ["Debut", "1953"],
        ["Greeting", "Morning, Ralph."],
        ["Opposite", "Ralph Wolf"],
      ],
      grades: [
        [76, "Beats the wolf, punches out, goes home: deadpan done right."],
        [72, "'Morning, Ralph' is greeting and threat in one."],
        [54, "Half of a double act."],
        [90, "Greets Ralph Wolf, then beats him."],
        [66, "A 1953 debut, the same year as Ralph."],
      ],
    },
    {
      card: "looney-tunes--pete-puma",
      role: "hapless",
      facts: [
        ["Debut", "1952"],
        ["Bit", "How many lumps?"],
      ],
      grades: [
        [70, "'A lot of lumps' turns one question into the joke."],
        [74, "'How many lumps?' is a quotable bit."],
        [44, "No billing beyond his one bit."],
        [50, "No rival named on his card."],
        [56, "A 1952 debut."],
      ],
    },
    {
      card: "looney-tunes--petunia-pig",
      role: "pioneer",
      facts: [
        ["Debut", "1937"],
        ["Billing", "Studio's first leading lady"],
        ["Partner", "Porky Pig"],
      ],
      grades: [
        [48, "The card credits her billing, not a gag."],
        [46, "No line quoted on her card."],
        [66, "The studio's first leading lady."],
        [70, "Porky's better half."],
        [80, "A 1937 debut, among the studio's earliest."],
      ],
    },
    {
      card: "looney-tunes--barnyard-dawg",
      role: "deadpan",
      facts: [
        ["Debut", "1946"],
        ["Rival", "Foghorn Leghorn"],
        ["Border", "The fence"],
      ],
      grades: [
        [66, "A feud with a fence for a border."],
        [46, "No line quoted on his card."],
        [50, "Billed as Foghorn's neighbour."],
        [86, "Foghorn's sworn enemy across the fence."],
        [64, "A 1946 debut, the same year as Foghorn."],
      ],
    },
    {
      card: "looney-tunes--cecil-turtle",
      role: "giantKiller",
      facts: [
        ["Debut", "1941"],
        ["Record", "Beats Bugs Bunny three times"],
      ],
      grades: [
        [72, "Beating Bugs is the one joke, and it works three times."],
        [48, "No line quoted on his card."],
        [54, "Known for one feat: beating Bugs."],
        [88, "The only character who beats Bugs Bunny."],
        [66, "A 1941 debut."],
      ],
    },
    {
      card: "looney-tunes--hippety-hopper",
      role: "target",
      facts: [
        ["Debut", "1948"],
        ["Kind", "Baby kangaroo"],
        ["Mistaken by", "Sylvester"],
      ],
      grades: [
        [72, "Mistaken for a giant mouse: a clean mix-up gag."],
        [42, "The card gives him no line at all."],
        [46, "A one-joke supporting hero."],
        [78, "Sylvester mistakes him for a giant mouse."],
        [60, "A 1948 debut."],
      ],
    },
    {
      card: "looney-tunes--rocky-and-mugsy",
      role: "hapless",
      facts: [
        ["Debut", "1946"],
        ["Line-up", "Two gangsters, one hat"],
      ],
      grades: [
        [70, "Two gangsters, one hat: a crisp sight gag."],
        [50, "No line quoted on their card."],
        [50, "A duo billed together, never alone."],
        [72, "A double act with no luck against a rabbit."],
        [62, "A 1946 debut."],
      ],
    },
    {
      card: "looney-tunes--sniffles",
      role: "pioneer",
      facts: [
        ["Debut", "1939"],
        ["Era", "Studio's early days"],
      ],
      grades: [
        [44, "The card offers no gag beyond talking."],
        [60, "Talkative, though no line is quoted."],
        [42, "An early-days mouse with no billing noted."],
        [40, "Nobody named on his card."],
        [72, "From the studio's early days: a 1939 debut."],
      ],
    },
  ],
};
