// Hand-written craft notes for the supplied 1980s science-fiction films, keyed by slug. Each
// grade is an Auction editorial opinion resting on the production record its evidence names.
import type { MovieNotes } from "./moviesModel";

export const MOVIE_SCIFI_NOTES: Readonly<Record<string, MovieNotes>> = {
  "the-empire-strikes-back": [
    "epic",
    ["us"],
    ["space", "sequel", "practical"],
    [
      [94, "Location work on the Hardangerjøkulen glacier at Finse, Norway, gives the war scale"],
      [92, "Leigh Brackett and Lawrence Kasdan's script splits the leads and ends unresolved"],
      [97, "John Williams' score introduces the Imperial March leitmotif"],
      [95, "Norman Reynolds' Elstree stage sets, including a full swamp built indoors"],
    ],
  ],
  "return-of-the-jedi": [
    "epic",
    ["us"],
    ["space", "sequel", "practical"],
    [
      [88, "Redwood shoots near Crescent City, California, and the trilogy's largest model fleets"],
      [76, "Lawrence Kasdan and George Lucas close the trilogy but reprise earlier story beats"],
      [90, "John Williams' Oscar-nominated score; the sound work was nominated too"],
      [
        88,
        "Creature work by Phil Tippett and Stuart Freeborn; special achievement Oscar for effects",
      ],
    ],
  ],
  "blade-runner": [
    "scifi",
    ["us"],
    ["machines", "page", "practical"],
    [
      [96, "Turns Philip K. Dick's novel into an open question about what makes someone human"],
      [97, "Syd Mead's visual futurism and Lawrence G. Paull's design build a lived-in city"],
      [95, "Douglas Trumbull's miniatures and photographic effects for the city skyline"],
      [80, "Hampton Fancher and David Peoples' script; later cuts dropped the narration"],
    ],
  ],
  "e-t-the-extra-terrestrial": [
    "family",
    ["us"],
    ["space", "family"],
    [
      [94, "Carlo Rambaldi's animatronic visitor and ILM's flying effects"],
      [97, "Melissa Mathison's script and Spielberg's camera stay at a child's eye level"],
      [86, "Practical puppetry holds up; the 2002 reissue added digital touch-ups"],
      [90, "John Williams' Oscar-winning score carries every return visit"],
    ],
  ],
  "back-to-the-future": [
    "family",
    ["us"],
    ["reality", "family", "youth"],
    [
      [91, "A time machine built from a stainless-steel DeLorean sports car"],
      [87, "Robert Zemeckis and Bob Gale make a family's past the engine of the plot"],
      [85, "ILM's time-jump effects; the film won the Oscar for sound effects editing"],
      [96, "Set-ups planted early pay off precisely in the final act"],
    ],
  ],
  "back-to-the-future-part-ii": [
    "family",
    ["us"],
    ["reality", "sequel"],
    [
      [84, "Design imagines a near future of hoverboards and self-lacing shoes"],
      [68, "Paradox mechanics crowd out the first film's family warmth"],
      [
        88,
        "VistaGlide motion-control split screens let actors play several versions of themselves",
      ],
      [82, "Revisits the first film's events from new angles, rewarding repeat viewings"],
    ],
  ],
  robocop: [
    "scifi",
    ["us"],
    ["machines", "crime", "practical"],
    [
      [90, "Edward Neumeier and Michael Miner's satire of privatised policing"],
      [86, "Near-future Detroit, shot largely in Dallas, framed by mock news and adverts"],
      [90, "Rob Bottin's armoured suit and Phil Tippett's stop-motion enforcement robot"],
      [85, "Verhoeven's first American film balances satire and brutality"],
    ],
  ],
  akira: [
    "animated",
    ["jp"],
    ["youth", "page", "foreign"],
    [
      [98, "Over 160,000 hand-drawn cels, with dialogue recorded before animation for lip-sync"],
      [80, "Otomo condenses his own unfinished manga; its later volumes diverge"],
      [96, "Densely hand-painted night cityscapes and motorcycle designs"],
      [94, "Geinoh Yamashirogumi's percussion-and-chant score"],
    ],
  ],
  tron: [
    "scifi",
    ["us"],
    ["machines", "reality"],
    [
      [82, "An early mainstream film set inside a computer system"],
      [88, "Backlit design work by Moebius and Syd Mead"],
      [90, "Among the first features built on extensive computer-generated imagery"],
      [60, "A thin plot exists mostly to carry the visuals"],
    ],
  ],
  brazil: [
    "satire",
    ["uk"],
    ["reality"],
    [
      [95, "Bureaucratic dystopia aimed at paperwork, surveillance and consumer comfort"],
      [88, "Terry Gilliam co-wrote with playwright Tom Stoppard and Charles McKeown"],
      [80, "Absurdist office and ductwork slapstick"],
      [86, "Jonathan Pryce leads, with Robert De Niro and Michael Palin in support"],
    ],
  ],
  "star-trek-ii-the-wrath-of-khan": [
    "scifi",
    ["us"],
    ["space", "sequel"],
    [
      [84, "Follows up a 1967 episode of the original series with themes of age and loss"],
      [84, "Submarine-style tactics staged inside an established starship setting"],
      [82, "Lucasfilm's computer graphics group made an early all-CG planet sequence"],
      [90, "Nicholas Meyer's uncredited rewrite, written in about twelve days"],
    ],
  ],
  "the-abyss": [
    "scifi",
    ["us"],
    ["practical"],
    [
      [78, "Deep-sea first contact framed by a Cold War standoff"],
      [88, "Shot in flooded tanks at an unfinished nuclear plant in Gaffney, South Carolina"],
      [94, "ILM's water tendril, a computer-graphics landmark; Oscar for visual effects"],
      [74, "The 1993 special edition restored a cut subplot the theatrical ending lacks"],
    ],
  ],
  ghostbusters: [
    "comedy",
    ["us"],
    ["occult"],
    [
      [92, "Deadpan reactions played straight against supernatural chaos"],
      [88, "Dan Aykroyd and Harold Ramis cut a far bigger first draft down to New York"],
      [94, "Bill Murray, Dan Aykroyd, Harold Ramis and Sigourney Weaver"],
      [90, "Ray Parker Jr.'s theme and Richard Edlund's effects team"],
    ],
  ],
  "flash-gordon": [
    "epic",
    ["uk", "us"],
    ["space", "page"],
    [
      [72, "Studio-bound comic-strip space opera"],
      [62, "Lorenzo Semple Jr.'s deliberately camp take on Alex Raymond's strip"],
      [92, "Queen's soundtrack album alongside Howard Blake's orchestral score"],
      [86, "Danilo Donati's lurid production and costume design"],
    ],
  ],
  dune: [
    "scifi",
    ["us"],
    ["space", "page"],
    [
      [78, "Frank Herbert's novel of ecology and empire, heavily compressed"],
      [88, "Anthony Masters' production design, built at Churubusco Studios in Mexico City"],
      [64, "Uneven compositing and miniature work for a production of its size"],
      [54, "Leans on voice-over exposition; Lynch later distanced himself from the film"],
    ],
  ],
  wargames: [
    "thriller",
    ["us"],
    ["machines", "youth"],
    [
      [84, "Cold War nuclear dread drives a computer-error countdown"],
      [84, "Lawrence Lasker and Walter F. Parkes' Oscar-nominated screenplay"],
      [78, "Matthew Broderick and Ally Sheedy lead"],
      [82, "William A. Fraker's Oscar-nominated photography of the war-room set"],
    ],
  ],
  cocoon: [
    "dramedy",
    ["us"],
    ["space"],
    [
      [84, "Treats ageing and mortality with warmth rather than pity"],
      [74, "Tom Benedek adapts David Saperstein's novel"],
      [86, "Don Ameche won the Oscar for Best Supporting Actor"],
      [70, "Gentle retirement-community comedy"],
    ],
  ],
  "short-circuit": [
    "family",
    ["us"],
    ["machines"],
    [
      [74, "Robot designed by industrial designer Syd Mead"],
      [70, "Earnest friendship story"],
      [76, "A practical, puppeteered robot built for the shoot"],
      [58, "A supporting role played in ethnic caricature has dated badly"],
    ],
  ],
  "the-last-starfighter": [
    "family",
    ["us"],
    ["space", "youth"],
    [
      [80, "Arcade-to-starship premise aimed squarely at young viewers"],
      [72, "Small-town trailer-park home life grounds the adventure"],
      [82, "Digital Productions rendered its spacecraft on a Cray supercomputer, not as models"],
      [70, "A cult favourite whose early CGI now looks plainly of its era"],
    ],
  ],
  "flight-of-the-navigator": [
    "family",
    ["us"],
    ["space", "reality", "family"],
    [
      [80, "Time-dilation premise told from a child's point of view"],
      [76, "A family reunion story beneath the spacecraft adventure"],
      [80, "Omnibus Computer Graphics' chrome ship, an early use of reflection mapping"],
      [72, "Disney-distributed adventure that plays best for younger viewers"],
    ],
  ],
  starman: [
    "drama",
    ["us"],
    ["space", "road"],
    [
      [88, "Jeff Bridges earned a Best Actor Oscar nomination"],
      [78, "John Carpenter's gentlest film, a cross-country road romance"],
      [72, "Familiar visitor-on-the-run structure"],
      [76, "Donald M. Morgan's road photography across the American West"],
    ],
  ],
  innerspace: [
    "comedy",
    ["us"],
    [],
    [
      [78, "Miniaturisation gags built on two leads who rarely share the frame"],
      [72, "Joe Dante's loose comic riff on Fantastic Voyage"],
      [84, "Martin Short's physical comedy against Dennis Quaid and Meg Ryan"],
      [76, "Its Oscar-winning miniaturisation effects still entertain"],
    ],
  ],
  "enemy-mine": [
    "scifi",
    ["us", "de"],
    ["space", "page"],
    [
      [74, "Barry B. Longyear's novella about enemies forced to depend on each other"],
      [72, "Alien planet built on stages at Bavaria Studios in Munich"],
      [70, "Full alien make-up worn by Louis Gossett Jr. through the shoot"],
      [64, "Wolfgang Petersen took over after the first director was replaced mid-production"],
    ],
  ],
  spaceballs: [
    "satire",
    ["us"],
    ["space"],
    [
      [70, "Mel Brooks lampoons blockbuster merchandising"],
      [66, "Loose space-opera parody structure"],
      [80, "Visual puns and fourth-wall gags"],
      [80, "Rick Moranis, John Candy and Bill Pullman"],
    ],
  ],
  "bill-ted-s-excellent-adventure": [
    "comedy",
    ["us"],
    ["reality", "youth"],
    [
      [78, "Time-travel comedy built on sunny, guileless leads"],
      [72, "Chris Matheson and Ed Solomon's history-report plot"],
      [78, "Keanu Reeves and Alex Winter"],
      [80, "Sequels followed in 1991 and 2020"],
    ],
  ],
  explorers: [
    "family",
    ["us"],
    ["space", "youth"],
    [
      [76, "Kids build a spacecraft from salvaged parts"],
      [74, "Ethan Hawke's and River Phoenix's feature-film debuts"],
      [68, "Released rushed and unfinished, by Joe Dante's own account"],
      [62, "The third act's tonal swerve divides return viewers"],
    ],
  ],
  "batteries-not-included": [
    "family",
    ["us"],
    ["space", "machines"],
    [
      [74, "Tiny living machines visit a condemned New York tenement"],
      [76, "Hume Cronyn and Jessica Tandy lead"],
      [76, "ILM's small flying machines"],
      [64, "An Amblin production that has faded from rotation"],
    ],
  ],
  "time-bandits": [
    "family",
    ["uk"],
    ["reality"],
    [
      [82, "History-hopping fantasy co-written by Terry Gilliam and Michael Palin"],
      [68, "Ends on a deliberately unsentimental note"],
      [74, "Forced perspective and low-budget miniature work"],
      [78, "Produced by George Harrison's HandMade Films"],
    ],
  ],
  "repo-man": [
    "satire",
    ["us"],
    ["crime", "road", "debut"],
    [
      [86, "Punk-scene satire of consumerism, down to generic-labelled groceries"],
      [82, "Alex Cox's original script for his debut feature"],
      [80, "Deadpan absurdity"],
      [82, "Emilio Estevez and Harry Dean Stanton"],
    ],
  ],
  "altered-states": [
    "scifi",
    ["us"],
    ["reality", "page"],
    [
      [84, "Adapts Paddy Chayefsky's novel about sensory-deprivation experiments"],
      [72, "William Hurt's film debut anchors the university-lab setting"],
      [84, "Dick Smith's transformation make-up and Bran Ferren's optical effects"],
      [72, "Chayefsky took a pseudonym credit after clashing with Ken Russell"],
    ],
  ],
};
