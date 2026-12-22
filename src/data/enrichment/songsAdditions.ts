// Recordings the editors add to the Songs group: well-known releases from the late 1940s to the
// 2020s that widen the snapshot packs' decades, scenes and countries. Release years, credits and
// origins are widely published; every grade is an Auction editorial listening judgement, written
// for exactly the five axes of the row's role in songsModel.ts. No play counts are invented.
import type { AddedSong, SongAct, SongNotes, SongRoleId, SongTag } from "./songsModel";
import type { Fact } from "./types";

const SOLO = "Solo artist";
const BAND = "Band";
const DUO = "Duo";
const VOCAL_GROUP = "Vocal group";
const RAP_GROUP = "Rap group";
const COLLECTIVE = "Collective";
const COLLAB = "Collaboration";

const SONG = "song";
const ROCK = "rock";
const HIPHOP = "hiphop";
const POP = "pop";

const US = "United States";
const ENGLAND = "England";
const IRELAND = "Ireland";
const BUILT_ON = "Built on";

type Head = readonly [
  slug: string,
  name: string,
  performer: string,
  year: number,
  position: string,
];
type Kind = readonly [
  role: SongRoleId,
  style: string,
  act: SongAct,
  origin: string,
  tags: readonly SongTag[],
];

interface Extra {
  /** Every credited act of a collaboration, as released. */
  credits?: string;
  /** The earlier song or recording a cover or sample is built on. */
  builtOn?: string;
}

const song = (
  head: Head,
  kind: Kind,
  note: string,
  grades: SongNotes["grades"],
  extra: Extra = {}
): AddedSong => {
  const [slug, name, performer, year, position] = head;
  const [role, style, act, origin, tags] = kind;
  const facts: Fact[] = extra.builtOn ? [{ label: BUILT_ON, value: extra.builtOn }] : [];
  return {
    slug,
    name,
    performer,
    year,
    note,
    position,
    role,
    style,
    act,
    origin,
    tags,
    grades,
    ...(extra.credits ? { credits: extra.credits } : {}),
    ...(facts.length > 0 ? { facts } : {}),
  };
};

export const SONG_ADDITIONS: readonly AddedSong[] = [
  // Before 1980 ------------------------------------------------------------------------------------
  song(
    ["la-vie-en-rose", "La Vie en rose", "Édith Piaf", 1947, SONG],
    ["ballad", "Chanson", SOLO, "France", ["women", "slow"]],
    "Piaf wrote the words herself, and the song became the sound of Paris in love.",
    {
      vocal: [96, "A tight, bright vibrato that makes each line feel confided"],
      writing: [91, "A plain, rising melody that suits any arrangement"],
      hook: [90, "The title phrase is the part everyone hums"],
      arrangement: [80, "A modest period orchestra that stays out of her way"],
      influence: [95, "Recorded by countless singers in many languages"],
    }
  ),
  song(
    ["hound-dog", "Hound Dog", "Elvis Presley", 1956, ROCK],
    ["rockAndRoll", "Rock and roll", SOLO, US, ["samples"]],
    "Elvis took a rhythm and blues hit and sped it into a rock and roll stampede.",
    {
      vocal: [92, "A snarling, playful lead that is all attitude"],
      playing: [88, "Wild guitar breaks over machine-gun drum rolls"],
      groove: [89, "A breakneck shuffle that never lets up"],
      hook: [88, "The title is barked at the top of every verse"],
      influence: [95, "A defining record of rock and roll's first wave"],
    },
    { builtOn: "Big Mama Thornton's original recording" }
  ),
  song(
    ["day-o", "Day-O (The Banana Boat Song)", "Harry Belafonte", 1956, SONG],
    ["globalGroove", "Calypso", SOLO, US, ["global", "samples"]],
    "A Jamaican dockworkers' call-and-response turned into a worldwide singalong.",
    {
      groove: [86, "A lilting mento sway on guitar and light percussion"],
      hook: [96, "The opening call is recognisable from a single syllable"],
      vocal: [92, "Belafonte leads the call with warmth and command"],
      production: [76, "A clean, plain studio take of its day"],
      influence: [90, "Brought Caribbean folk song into the American mainstream"],
    },
    { builtOn: "A traditional Jamaican work song" }
  ),
  song(
    ["johnny-b-goode", "Johnny B. Goode", "Chuck Berry", 1958, ROCK],
    ["rockAndRoll", "Rock and roll", SOLO, US, ["guitar"]],
    "Its opening guitar break became the first lesson for generations of players.",
    {
      vocal: [86, "A crisp storyteller's delivery, every word clear"],
      playing: [98, "The intro lick is rock guitar's founding text"],
      groove: [92, "Piano and a driving backbeat push all the way"],
      hook: [93, "The title chant lands with every chorus"],
      influence: [98, "One of the most covered and imitated rock records"],
    }
  ),
  song(
    ["the-girl-from-ipanema", "The Girl from Ipanema", "Stan Getz", 1964, SONG],
    ["globalGroove", "Bossa nova", COLLAB, "United States and Brazil", ["global", "slow"]],
    "Bossa nova's calling card abroad, sung in a cool, unhurried English.",
    {
      groove: [92, "Soft drums and nylon-string guitar float the bossa pulse"],
      hook: [93, "A melody that sways like the walk it describes"],
      vocal: [84, "Astrud Gilberto's plain, unforced voice is the charm"],
      production: [86, "Warm and uncluttered, with Getz's tenor sax up front"],
      influence: [95, "Carried bossa nova around the world"],
    },
    { credits: "Stan Getz and Astrud Gilberto" }
  ),
  song(
    ["like-a-rolling-stone", "Like a Rolling Stone", "Bob Dylan", 1965, ROCK],
    ["songwriter", "Folk rock", SOLO, US, []],
    "A six-minute torrent of scorn that broke the rules for radio singles.",
    {
      lyrics: [98, "Relentless, image-packed verses aimed at a fallen socialite"],
      vocal: [87, "A sneering, conversational bark that sells every line"],
      writing: [90, "Each verse winds up to the same pointed question"],
      arrangement: [91, "Organ and a loose band swell around the voice"],
      influence: [99, "Changed what a rock single could say and how long it could run"],
    }
  ),
  song(
    ["satisfaction", "(I Can't Get No) Satisfaction", "The Rolling Stones", 1965, ROCK],
    ["riffRock", "Rock", BAND, ENGLAND, ["guitar", "stadium"]],
    "By Keith Richards' account, the fuzz riff came to him in his sleep.",
    {
      playing: [93, "A fuzz-box riff that drives every bar"],
      hook: [97, "The riff and the title land as one"],
      vocal: [88, "Jagger spits frustration over the groove"],
      production: [80, "Raw and punchy, a little murky by design"],
      influence: [97, "Set the template for riff-led rock"],
    }
  ),
  song(
    ["respect", "Respect", "Aretha Franklin", 1967, SONG],
    ["soul", "Soul", SOLO, US, ["soul", "women", "samples"]],
    "Aretha turned a man's plea into a demand and made it an anthem.",
    {
      vocal: [99, "Commanding and joyous, in total control"],
      groove: [92, "A tight rhythm section punched up by horn stabs"],
      writing: [88, "Otis Redding's song, sharpened with new hooks"],
      production: [88, "A crisp sax break and answering backing vocals"],
      influence: [98, "An anthem for the civil rights and women's movements"],
    },
    { builtOn: "Otis Redding's original recording" }
  ),
  song(
    ["what-a-wonderful-world", "What a Wonderful World", "Louis Armstrong", 1967, SONG],
    ["ballad", "Traditional pop", SOLO, US, []],
    "A gravel-voiced hymn to everyday wonder that grew more loved with time.",
    {
      vocal: [95, "Gravelly warmth that makes simple words land"],
      writing: [88, "A gentle melody with a hymn-like rise"],
      hook: [88, "The title line closes each verse like a sigh"],
      arrangement: [83, "Strings and voices kept soft beneath him"],
      influence: [90, "A standard for weddings, films and farewells"],
    }
  ),
  song(
    ["pata-pata", "Pata Pata", "Miriam Makeba", 1967, SONG],
    ["globalGroove", "South African pop", SOLO, "South Africa", ["global", "women", "dance"]],
    "Named after a Johannesburg dance craze, it carried Makeba onto charts abroad.",
    {
      groove: [93, "A bouncing township rhythm built for the dance it names"],
      hook: [92, "The title chant is irresistible"],
      vocal: [90, "A bright, playful lead with spoken asides"],
      production: [77, "A simple studio band sound of its time"],
      influence: [89, "Brought South African pop to radio worldwide"],
    }
  ),
  song(
    ["hey-jude", "Hey Jude", "The Beatles", 1968, ROCK],
    ["anthem", "Pop rock", BAND, ENGLAND, ["stadium"]],
    "A consoling piano ballad that swells into a long, crowd-sized coda.",
    {
      hook: [97, "The wordless coda is built for every voice in the room"],
      vocal: [92, "McCartney moves from comfort to full-throated release"],
      arrangement: [93, "Piano alone at first, then band and orchestra"],
      writing: [94, "A simple, consoling melody with a perfect lift"],
      influence: [95, "Proved a seven-minute single could top the charts"],
    }
  ),
  song(
    ["oye-como-va", "Oye Como Va", "Santana", 1970, ROCK],
    ["globalGroove", "Latin rock", BAND, US, ["global", "dance", "samples"]],
    "A Tito Puente cha-cha-chá reworked into a Latin rock staple.",
    {
      groove: [94, "Organ vamp and congas lock into a cha-cha-chá sway"],
      hook: [89, "The vamp and the chant stick at once"],
      vocal: [76, "A relaxed, chanted lead, not a vocal showcase"],
      production: [82, "A warm, live-sounding band mix"],
      influence: [88, "Helped bring Latin rhythm into the rock mainstream"],
    },
    { builtOn: "Tito Puente's original recording" }
  ),
  song(
    ["imagine", "Imagine", "John Lennon", 1971, SONG],
    ["songwriter", "Piano ballad", SOLO, ENGLAND, []],
    "A plain piano hymn that asks listeners to picture a world without borders.",
    {
      lyrics: [90, "Utopian ideas put in the plainest possible words"],
      vocal: [87, "A calm, close lead that never pushes"],
      writing: [93, "A gentle piano figure and an effortless melody"],
      arrangement: [85, "Piano at the centre, strings barely there"],
      influence: [97, "One of the most performed songs of hope worldwide"],
    }
  ),
  song(
    ["stairway-to-heaven", "Stairway to Heaven", "Led Zeppelin", 1971, ROCK],
    ["epic", "Hard rock", BAND, ENGLAND, ["guitar"]],
    "Grows from recorders and acoustic guitar into a full-band electric finale.",
    {
      arrangement: [97, "Builds in stages from folk to hard rock, no step wasted"],
      writing: [92, "Each section earns the next"],
      vocal: [89, "Plant rises from a hush to a full wail"],
      playing: [97, "Page's solo is among rock's most studied"],
      influence: [96, "The archetype of the album-era rock epic"],
    }
  ),
  song(
    ["jolene", "Jolene", "Dolly Parton", 1973, SONG],
    ["country", "Country", SOLO, US, ["women"]],
    "A plea to a rival rather than a lover, driven by insistent fingerpicking.",
    {
      lyrics: [94, "Pleads with the rival, not the man: a fresh angle"],
      vocal: [95, "Trembling urgency that never tips into melodrama"],
      writing: [92, "A minor-key melody that circles like worry"],
      playing: [90, "The rolling fingerpicked guitar is its heartbeat"],
      influence: [92, "Covered across genres for half a century"],
    }
  ),
  song(
    ["blitzkrieg-bop", "Blitzkrieg Bop", "Ramones", 1976, ROCK],
    ["punk", "Punk rock", BAND, US, ["guitar", "stadium"]],
    "Downstroked chords and a chant made for shouting, over in about two minutes.",
    {
      energy: [94, "Relentless downstrokes at full tilt"],
      hook: [93, "The chanted intro is instantly shoutable"],
      vocal: [80, "A cheerful deadpan that suits the blitz"],
      playing: [86, "Tight and simple, with no solo and no let-up"],
      influence: [96, "Set the template for punk's speed and simplicity"],
    }
  ),
  song(
    ["three-little-birds", "Three Little Birds", "Bob Marley & The Wailers", 1977, SONG],
    ["reggae", "Reggae", BAND, "Jamaica", ["global", "stadium"]],
    "A gentle reassurance that football crowds still sing back.",
    {
      groove: [92, "An easy one-drop beat and skanking guitar"],
      vocal: [90, "Marley's warm lead, answered by the I Threes"],
      lyrics: [84, "Simple comfort, made to be shared"],
      playing: [85, "An unhurried, locked-in band"],
      influence: [91, "A worldwide byword for calm and optimism"],
    }
  ),
  song(
    ["i-feel-love", "I Feel Love", "Donna Summer", 1977, SONG],
    ["electronic", "Electronic disco", SOLO, US, ["synth", "dance", "women"]],
    "Built almost entirely from synthesizers, it pointed disco toward techno and house.",
    {
      production: [98, "Pulsing synthesizer sequences, almost all machine"],
      groove: [95, "A hypnotic, ever-moving bass sequence"],
      hook: [88, "A floating, breathy refrain"],
      vocal: [90, "Summer's airy high voice drifts above the machines"],
      influence: [99, "Widely credited as a blueprint for electronic dance music"],
    }
  ),
  song(
    ["september", "September", "Earth, Wind & Fire", 1978, SONG],
    ["funk", "Disco-funk", BAND, US, ["soul", "dance"]],
    "A date-stamped party record whose wordless chorus needs no translation.",
    {
      groove: [96, "A buoyant, unstoppable dance groove"],
      playing: [92, "Horns, guitar and bass interlock with precision"],
      hook: [95, "The wordless chorus is pure joy"],
      vocal: [90, "A warm lead and soaring falsetto trade lines"],
      influence: [88, "A fixture at celebrations ever since"],
    }
  ),
  song(
    ["i-will-survive", "I Will Survive", "Gloria Gaynor", 1978, SONG],
    ["dancePop", "Disco", SOLO, US, ["dance", "women", "stadium"]],
    "Released as a B-side, it became disco's great anthem of recovery.",
    {
      groove: [90, "A driving four-on-the-floor beat under sweeping strings"],
      hook: [96, "A chorus whole rooms shout back"],
      vocal: [94, "Builds from wounded to triumphant"],
      production: [85, "Piano intro, strings and a classic disco mix"],
      influence: [95, "An anthem of resilience for every generation since"],
    }
  ),
  song(
    ["london-calling", "London Calling", "The Clash", 1979, ROCK],
    ["punk", "Punk rock", BAND, ENGLAND, ["guitar"]],
    "A punk band's apocalyptic news bulletin over a stomping, staccato march.",
    {
      energy: [88, "A menacing stomp rather than a sprint"],
      hook: [92, "The title call and choppy chords grab at once"],
      vocal: [90, "Strummer's urgent, howling lead"],
      playing: [89, "Staccato guitar and a prowling bass line"],
      influence: [94, "Showed punk could widen its sound and keep its bite"],
    }
  ),
  song(
    ["rappers-delight", "Rapper's Delight", "The Sugarhill Gang", 1979, HIPHOP],
    ["rapCrossover", "Old-school hip-hop", RAP_GROUP, US, ["hiphop", "dance", "samples"]],
    "The first rap single to reach the US Top Forty, over a replayed disco groove.",
    {
      hook: [88, "Its opening rhyme became hip-hop's first catchphrase"],
      flow: [76, "Playful, sing-song party rhymes of the era"],
      production: [84, "A studio band replays the groove for nearly a quarter-hour"],
      lyrics: [72, "Boasts and comic stories, more fun than craft"],
      influence: [97, "Took rap from block parties to radio worldwide"],
    },
    { builtOn: "Chic's Good Times, replayed by a studio band" }
  ),

  // 1980s and 1990s --------------------------------------------------------------------------------
  song(
    ["love-will-tear-us-apart", "Love Will Tear Us Apart", "Joy Division", 1980, ROCK],
    ["altRock", "Post-punk", BAND, ENGLAND, ["alt"]],
    "A failing relationship set to a bright melody and restless drums.",
    {
      writing: [93, "A bright tune set against a bleak subject"],
      playing: [86, "Busy drums and a melodic bass carry it"],
      vocal: [88, "Ian Curtis's flat baritone carries the despair"],
      atmosphere: [94, "Cold, tense and strangely beautiful"],
      influence: [95, "Post-punk's defining single"],
    }
  ),
  song(
    ["the-message", "The Message", "Grandmaster Flash and the Furious Five", 1982, HIPHOP],
    ["lyricistRap", "Conscious hip-hop", RAP_GROUP, US, ["hiphop"]],
    "Rap's first great street report, trading party boasts for city life under strain.",
    {
      lyrics: [95, "A vivid, unsparing picture of urban hardship"],
      flow: [84, "Measured, weary delivery that suits the subject"],
      production: [85, "A slow, synth-laced funk crawl"],
      hook: [86, "A weary refrain that sticks"],
      influence: [98, "Opened rap to social commentary"],
    }
  ),
  song(
    ["walk-this-way", "Walk This Way", "Run-DMC", 1986, HIPHOP],
    ["rapCrossover", "Rap rock", COLLAB, US, ["hiphop", "guitar", "samples"]],
    "A rap remake of a rock hit that knocked down the wall between the two.",
    {
      hook: [94, "The riff and the shouted chorus are unmistakable"],
      flow: [86, "Two rappers trade lines with tight, punchy timing"],
      production: [88, "Kept raw: drums, riff and voices"],
      lyrics: [76, "Aerosmith's cheeky words, mostly unchanged"],
      influence: [95, "Opened rock radio and music television to rap"],
    },
    { credits: "Run-DMC featuring Aerosmith", builtOn: "Aerosmith's original recording" }
  ),
  song(
    ["nothing-compares-2-u", "Nothing Compares 2 U", "Sinéad O'Connor", 1990, SONG],
    ["ballad", "Pop ballad", SOLO, IRELAND, ["women", "slow", "samples"]],
    "A little-known Prince song made devastatingly personal by its singer.",
    {
      vocal: [98, "Raw, controlled grief, close to breaking"],
      writing: [92, "Prince's spare melody leaves the voice room"],
      hook: [90, "The title line lands like a confession"],
      arrangement: [85, "Strings and a slow beat kept far back"],
      influence: [90, "Its close-up video made the performance iconic"],
    },
    { builtOn: "A Prince song first released by The Family" }
  ),
  song(
    ["juicy", "Juicy", "The Notorious B.I.G.", 1994, HIPHOP],
    ["lyricistRap", "East Coast hip-hop", SOLO, US, ["hiphop", "samples"]],
    "A rags-to-riches story told with a grin over a borrowed slow-jam groove.",
    {
      lyrics: [95, "A vivid, funny and specific life story"],
      flow: [96, "Effortless and conversational, always in the pocket"],
      production: [86, "A smooth loop, light and celebratory"],
      hook: [84, "A sung refrain lifted from the source"],
      influence: [94, "A blueprint for the hip-hop success story"],
    },
    { builtOn: "Mtume's Juicy Fruit" }
  ),
  song(
    ["zombie", "Zombie", "The Cranberries", 1994, ROCK],
    ["altRock", "Alternative rock", BAND, IRELAND, ["alt", "guitar", "women"]],
    "A protest written after the Warrington bombing, sung with a keening, cracking cry.",
    {
      writing: [88, "A heavy, simple frame for an urgent message"],
      playing: [86, "A droning, distorted guitar riff"],
      vocal: [95, "Dolores O'Riordan's keening vocal break is unforgettable"],
      atmosphere: [90, "Grief and anger held in a slow grind"],
      influence: [89, "A protest song that became a rock radio staple worldwide"],
    }
  ),
  song(
    ["hallelujah", "Hallelujah", "Jeff Buckley", 1994, SONG],
    ["ballad", "Folk rock", SOLO, US, ["slow", "samples"]],
    "A hushed voice-and-guitar reading that became the best-known version of the song.",
    {
      vocal: [97, "From whisper to cry, with breathtaking control"],
      writing: [95, "Cohen's melody climbs with its chords"],
      hook: [88, "The title refrain resolves each verse"],
      arrangement: [88, "Just voice and a ringing electric guitar"],
      influence: [92, "Made the song a modern standard"],
    },
    { builtOn: "Leonard Cohen's song, in John Cale's arrangement" }
  ),
  song(
    ["wannabe", "Wannabe", "Spice Girls", 1996, SONG],
    ["dancePop", "Dance-pop", VOCAL_GROUP, ENGLAND, ["dance", "women"]],
    "A debut single that introduced five personalities in under three minutes.",
    {
      groove: [86, "A bouncy, rap-flecked swing"],
      hook: [95, "Its made-up chorus word is impossible to forget"],
      vocal: [82, "Five voices trading lines with gusto, not polish"],
      production: [82, "Bright, crisp and simple"],
      influence: [92, "Launched the decade's biggest girl group"],
    }
  ),
  song(
    ["chan-chan", "Chan Chan", "Buena Vista Social Club", 1997, SONG],
    ["globalGroove", "Son cubano", COLLECTIVE, "Cuba", ["global"]],
    "Compay Segundo's song, played by veterans of Havana's golden age.",
    {
      groove: [92, "An easy, rolling son rhythm"],
      hook: [90, "A four-chord guitar figure that feels instantly familiar"],
      vocal: [85, "Weathered, unhurried voices trading lines"],
      production: [84, "A warm, live-in-the-room recording"],
      influence: [88, "Led a worldwide revival of interest in Cuban son"],
    }
  ),
  song(
    ["bitter-sweet-symphony", "Bitter Sweet Symphony", "The Verve", 1997, ROCK],
    ["anthem", "Britpop", BAND, ENGLAND, ["alt", "stadium", "samples"]],
    "A looping string sample under a weary vocal made Britpop's grandest single.",
    {
      hook: [96, "The string loop is unmistakable from the first bar"],
      vocal: [86, "A weary, drawling lead"],
      arrangement: [92, "Strings, drones and drums layered into a slow swell"],
      writing: [84, "A simple melody leaning on the loop"],
      influence: [91, "A late-decade anthem still heard everywhere"],
    },
    { builtOn: "The Andrew Oldham Orchestra's version of The Last Time" }
  ),
  song(
    ["my-heart-will-go-on", "My Heart Will Go On", "Céline Dion", 1997, SONG],
    ["ballad", "Power ballad", SOLO, "Canada", ["women", "slow"]],
    "A film love theme that climbs from a tin whistle to a full-voiced key change.",
    {
      vocal: [96, "Power held in reserve until the final lift"],
      writing: [86, "A sturdy, sweeping melody"],
      hook: [90, "The chorus is instantly singable"],
      arrangement: [88, "Tin whistle and soft synths build to a full orchestra"],
      influence: [88, "The defining film ballad of its decade"],
    }
  ),
  song(
    ["doo-wop-that-thing", "Doo Wop (That Thing)", "Lauryn Hill", 1998, HIPHOP],
    ["rapCrossover", "Hip-hop soul", SOLO, US, ["hiphop", "soul", "women"]],
    "Rapped and sung advice for young women and men over a vintage soul swing.",
    {
      hook: [92, "A doo-wop chorus that sticks at once"],
      flow: [90, "Sharp, confident rhymes"],
      production: [90, "Live horns and piano give it a vintage swing"],
      lyrics: [90, "Pointed advice, plainly put"],
      influence: [90, "Showed one artist could rap and sing at the top level"],
    }
  ),

  // 2000s and later --------------------------------------------------------------------------------
  song(
    ["one-more-time", "One More Time", "Daft Punk", 2000, SONG],
    ["electronic", "French house", DUO, "France", ["synth", "dance", "samples"]],
    "A filter-house celebration with a joyously processed vocal from Romanthony.",
    {
      production: [95, "Filtered horns and pumping compression, perfected"],
      groove: [94, "A relentless, pumping house beat"],
      hook: [93, "The horn stab and the title chant hit together"],
      vocal: [85, "Heavily tuned, joyous and deliberately synthetic"],
      influence: [93, "Brought French house to pop radio"],
    },
    { builtOn: "A sample of Eddie Johns' More Spell on You" }
  ),
  song(
    ["cant-get-you-out-of-my-head", "Can't Get You Out of My Head", "Kylie Minogue", 2001, SONG],
    ["synthPop", "Dance-pop", SOLO, "Australia", ["synth", "dance", "women"]],
    "A cool, minimal electro-pop single whose wordless hook does what the title says.",
    {
      production: [93, "Minimal, sleek electronics with room to breathe"],
      hook: [97, "The wordless hook is maddeningly sticky"],
      writing: [88, "A hypnotic, circling melody"],
      vocal: [85, "Breathy and cool, never forced"],
      influence: [89, "A model for minimal, club-ready pop"],
    }
  ),
  song(
    ["lose-yourself", "Lose Yourself", "Eminem", 2002, HIPHOP],
    ["lyricistRap", "Hip-hop", SOLO, US, ["hiphop", "stadium"]],
    "The first rap song to win the Academy Award for Best Original Song.",
    {
      lyrics: [94, "A tight, cinematic story of one shot at success"],
      flow: [96, "Intensity rises verse by verse"],
      production: [88, "Guitar and piano build relentless tension"],
      hook: [90, "A chorus made for pre-game speakers"],
      influence: [94, "A fixture of sport and motivation ever since"],
    }
  ),
  song(
    ["hurt", "Hurt", "Johnny Cash", 2002, SONG],
    ["country", "Americana", SOLO, US, ["slow", "samples"]],
    "A late-life reading of a Nine Inch Nails song that became a farewell.",
    {
      lyrics: [92, "Regret and reckoning, made heavier by age"],
      vocal: [95, "A frail, unflinching voice near the end of a life"],
      writing: [90, "A stark, descending melody"],
      playing: [82, "Sparse acoustic guitar and swelling piano"],
      influence: [90, "Showed a cover could redefine a song's meaning"],
    },
    { builtOn: "Nine Inch Nails' original recording" }
  ),
  song(
    ["seven-nation-army", "Seven Nation Army", "The White Stripes", 2003, ROCK],
    ["riffRock", "Garage rock", DUO, US, ["alt", "guitar", "stadium"]],
    "A guitar pitched down to sound like a bass, now chanted in stadiums worldwide.",
    {
      playing: [90, "One octave-shifted riff over bare drums"],
      hook: [98, "One of the most chanted riffs in sport"],
      vocal: [84, "A wiry, restless lead"],
      production: [86, "Stripped back and recorded on vintage gear"],
      influence: [95, "Crossed from indie rock into terrace and stadium culture"],
    }
  ),
  song(
    ["crazy-in-love", "Crazy in Love", "Beyoncé", 2003, SONG],
    ["soul", "R&B", COLLAB, US, ["soul", "dance", "samples"]],
    "The lead single of her first solo album, announced by a blaring horn sample.",
    {
      vocal: [94, "Agile, playful and full of attitude"],
      groove: [95, "Strutting drums under the brass loop"],
      writing: [86, "Built tightly around the sampled horns"],
      production: [93, "Big, bright and punchy"],
      influence: [93, "Launched one of pop's biggest solo careers"],
    },
    { credits: "Beyoncé featuring Jay-Z", builtOn: "The Chi-Lites' Are You My Woman (Tell Me So)" }
  ),
  song(
    ["toxic", "Toxic", "Britney Spears", 2003, SONG],
    ["dancePop", "Dance-pop", SOLO, US, ["dance", "synth", "women", "samples"]],
    "A spy-thriller pop single built on Bollywood strings and surf guitar.",
    {
      groove: [89, "A taut, galloping dance beat"],
      hook: [95, "Swooping strings make the chorus unmistakable"],
      vocal: [84, "Breathy and coy, suited to the role"],
      production: [96, "Strings, surf guitar and synths in sharp focus"],
      influence: [90, "A benchmark for adventurous mainstream pop"],
    },
    { builtOn: "Lata Mangeshkar and S. P. Balasubrahmanyam's Tere Mere Beech Mein" }
  ),
  song(
    ["gasolina", "Gasolina", "Daddy Yankee", 2004, SONG],
    ["globalGroove", "Reggaeton", SOLO, "Puerto Rico", ["global", "dance"]],
    "The single that carried reggaeton from Puerto Rico to clubs around the world.",
    {
      groove: [93, "The dembow beat at full throttle"],
      hook: [94, "A call-and-response chorus built for crowds"],
      vocal: [84, "A rapid, swaggering delivery"],
      production: [86, "Revving engines over a hard, clean beat"],
      influence: [96, "Took reggaeton global"],
    }
  ),
  song(
    ["hips-dont-lie", "Hips Don't Lie", "Shakira", 2006, SONG],
    ["globalGroove", "Latin pop", COLLAB, "Colombia and Haiti", ["global", "dance"]],
    "Salsa horns and a Haitian-born guest turned a Colombian star's single into a global hit.",
    {
      groove: [95, "A rolling, percussive Latin beat"],
      hook: [94, "A bright trumpet riff and a teasing chorus"],
      vocal: [88, "Shakira's agile, characterful lead"],
      production: [88, "Crisp, bright and percussive"],
      influence: [89, "A landmark of Latin pop's crossover"],
    },
    { credits: "Shakira featuring Wyclef Jean" }
  ),
  song(
    ["rehab", "Rehab", "Amy Winehouse", 2006, SONG],
    ["soul", "Retro soul", SOLO, ENGLAND, ["soul", "women"]],
    "A defiant refusal sung over a pastiche of sixties girl-group soul.",
    {
      vocal: [97, "A smoky, characterful voice with wit and weight"],
      groove: [90, "A swinging, horn-driven sixties rhythm"],
      writing: [90, "A witty, autobiographical refusal set to a vintage tune"],
      production: [92, "A faithful, punchy recreation of the sixties sound"],
      influence: [90, "Sparked a wave of retro-soul revivalists"],
    }
  ),
  song(
    ["paper-planes", "Paper Planes", "M.I.A.", 2007, HIPHOP],
    ["rapCrossover", "Alternative hip-hop", SOLO, ENGLAND, ["hiphop", "women", "samples"]],
    "A deadpan satire of immigrant stereotypes, punctuated by gunshots and a cash register.",
    {
      hook: [93, "The sound-effect chorus is impossible to forget"],
      flow: [82, "A laconic, sing-song delivery"],
      production: [92, "A lazy, swaying loop with sharp sound effects"],
      lyrics: [86, "Dry satire hidden in a nursery-rhyme tune"],
      influence: [88, "A crossover hit for globally minded hip-hop"],
    },
    { builtOn: "The Clash's Straight to Hell" }
  ),
  song(
    ["dancing-on-my-own", "Dancing On My Own", "Robyn", 2010, SONG],
    ["synthPop", "Electropop", SOLO, "Sweden", ["synth", "dance", "women"]],
    "Heartbreak watched from the corner of a club, set to pounding synths.",
    {
      production: [92, "Pulsing synths that build without letting go"],
      hook: [94, "A chorus that is both a cry and a release"],
      writing: [93, "Sadness and euphoria in the same melody"],
      vocal: [88, "Vulnerable yet defiant"],
      influence: [89, "A touchstone for sad dance-pop"],
    }
  ),
  song(
    ["gangnam-style", "Gangnam Style", "PSY", 2012, SONG],
    ["dancePop", "K-pop", SOLO, "South Korea", ["dance", "synth"]],
    "A send-up of Seoul's flashy Gangnam lifestyle whose horse-riding dance swept the world.",
    {
      groove: [88, "A pounding electro-house beat"],
      hook: [94, "The title chant and synth riff are instant"],
      vocal: [74, "Comic and energetic, more character than voice"],
      production: [84, "Loud, bright and built for clubs"],
      influence: [92, "The first K-pop hit many listeners ever heard"],
    }
  ),
  song(
    ["last-last", "Last Last", "Burna Boy", 2022, POP],
    ["globalGroove", "Afrobeats", SOLO, "Nigeria", ["global", "dance", "samples"]],
    "A breakup lament turned into a dance-floor singalong.",
    {
      groove: [91, "A loping Afrobeats rhythm"],
      hook: [92, "A chorus built on a borrowed R&B melody"],
      vocal: [86, "A rueful, easy-going lead"],
      production: [88, "Clean percussion around the sample"],
      influence: [84, "A worldwide hit for Nigerian Afrobeats"],
    },
    { builtOn: "Toni Braxton's He Wasn't Man Enough" }
  ),
  song(
    ["titi-me-pregunto", "Tití Me Preguntó", "Bad Bunny", 2022, POP],
    ["globalGroove", "Dembow", SOLO, "Puerto Rico", ["global", "dance"]],
    "A rapid-fire dembow romp with a sudden change of pace halfway through.",
    {
      groove: [92, "A breakneck dembow pulse"],
      hook: [90, "The title phrase works as a playful chant"],
      vocal: [84, "Cheeky, conversational delivery"],
      production: [88, "Handles its mid-song switch cleanly"],
      influence: [85, "A pillar of Latin music's streaming boom"],
    }
  ),
  song(
    ["water", "Water", "Tyla", 2023, POP],
    ["dancePop", "Amapiano pop", SOLO, "South Africa", ["global", "dance", "women"]],
    "Amapiano's log-drum bounce, polished into a worldwide pop hit.",
    {
      groove: [93, "A gliding log-drum bounce"],
      hook: [90, "A smooth, airy chorus"],
      vocal: [85, "Light and assured"],
      production: [90, "Spacious, polished and unmistakably amapiano"],
      influence: [86, "Took amapiano onto global pop charts"],
    }
  ),
  song(
    ["not-like-us", "Not Like Us", "Kendrick Lamar", 2024, HIPHOP],
    ["lyricistRap", "West Coast hip-hop", SOLO, US, ["hiphop", "stadium"]],
    "A West Coast diss track that became a party anthem and a Super Bowl centrepiece.",
    {
      lyrics: [92, "Pointed, quotable lines aimed squarely at a rival"],
      flow: [93, "A taunting, menacing cadence"],
      production: [92, "A sparse, bouncing West Coast beat"],
      hook: [93, "A chorus crowds shout back"],
      influence: [92, "A rap feud record that crossed into mainstream celebration"],
    }
  ),
];
