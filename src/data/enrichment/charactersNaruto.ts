// Naruto, graded on its snapshot rubric, raw power, through the anime scale it shares with Dragon
// Ball. Every fact and basis reads the card's own note or another Naruto card that names it; no
// fight, form or feat is added from outside the snapshot.
import { ANIME_AXES, type CharacterCast } from "./charactersShared";

type NarutoRole =
  | "host"
  | "susanoo"
  | "scholar"
  | "medic"
  | "taijutsu"
  | "gentleFist"
  | "sage"
  | "flash"
  | "strategist"
  | "guardian"
  | "heir"
  | "endgame"
  | "mastermind"
  | "forbidden"
  | "trickster"
  | "blade"
  | "absorber";

// Weights in axis order: peak power, reach, record, technique, durability, battle sense.
export const NARUTO_CAST: CharacterCast<NarutoRole> = {
  packId: "naruto",
  title: "Naruto",
  rubric: "raw power",
  axes: ANIME_AXES,
  roles: {
    host: { label: "Tailed-beast host", weights: [35, 15, 15, 10, 15, 10] },
    susanoo: { label: "Susanoo duelist", weights: [35, 10, 15, 20, 5, 15] },
    // Scholars are carried by what they know, so technique and judgement lead.
    scholar: { label: "Jutsu scholar", weights: [20, 10, 15, 30, 5, 20] },
    // Healing is what sets a medical brawler apart, so staying power weighs most.
    medic: { label: "Medical brawler", weights: [25, 5, 15, 15, 30, 10] },
    taijutsu: { label: "Taijutsu specialist", weights: [30, 5, 25, 15, 15, 10] },
    gentleFist: { label: "Gentle Fist stylist", weights: [25, 5, 15, 30, 10, 15] },
    sage: { label: "Sage", weights: [30, 15, 15, 20, 10, 10] },
    flash: { label: "Space-time striker", weights: [30, 10, 20, 20, 5, 15] },
    // A strategist wins with the plan, so battle sense outweighs raw power.
    strategist: { label: "Strategist", weights: [15, 5, 20, 20, 10, 30] },
    guardian: { label: "Sand guardian", weights: [30, 15, 15, 10, 25, 5] },
    heir: { label: "Sealed heir", weights: [30, 10, 10, 20, 15, 15] },
    endgame: { label: "Endgame threat", weights: [35, 20, 20, 10, 10, 5] },
    mastermind: { label: "War mastermind", weights: [30, 25, 15, 10, 5, 15] },
    forbidden: { label: "Forbidden-arts user", weights: [25, 15, 10, 25, 15, 10] },
    // One signature trick is the whole card, so technique leads with peak power.
    trickster: { label: "Signature-trick killer", weights: [25, 10, 15, 25, 15, 10] },
    blade: { label: "Blade killer", weights: [25, 5, 20, 25, 15, 10] },
    absorber: { label: "Jutsu absorber", weights: [35, 15, 10, 20, 10, 10] },
  },
  sheets: [
    {
      card: "naruto--naruto-uzumaki",
      role: "host",
      facts: [
        ["Power source", "Nine-Tails chakra"],
        ["Top mode", "Sage of Six Paths mode"],
        ["Signature", "Shadow clones"],
      ],
      grades: [
        [
          94,
          "Sage of Six Paths mode on top of Nine-Tails chakra; Sasuke's card calls them equals.",
        ],
        [80, "Shadow clones spread him wide, but no levelled place is on his card."],
        [80, "No win is written on his card; Sasuke's card ranks him an equal."],
        [84, "Two power sources, plus clones to spam them."],
        [92, "A Nine-Tails' worth of chakra to burn and clones to spend."],
        [74, "Fights by volume, spamming clones, rather than by a stated plan."],
      ],
    },
    {
      card: "naruto--sasuke-uchiha",
      role: "susanoo",
      facts: [
        ["Named powers", "Rinnegan, Eternal Mangekyo"],
        ["Techniques", "Susanoo, Amaterasu"],
        ["Equal of", "Naruto"],
      ],
      grades: [
        [93, "The Rinnegan and the Eternal Mangekyo, with Susanoo on top."],
        [72, "No destroyed place on his card."],
        [78, "Kept level with Naruto by his own card; no win is written down."],
        [95, "Four named powers in one line, from the Rinnegan to Amaterasu."],
        [70, "Nothing on his card about healing or stamina."],
        [78, "Matched Naruto, though his card spells out no tactic."],
      ],
    },
    {
      card: "naruto--sakura-haruno",
      role: "medic",
      facts: [
        ["Seal", "Hundred Healings"],
        ["Strength", "Punches through boulders"],
      ],
      grades: [
        [74, "Boulder-breaking punches are her ceiling on the card."],
        [52, "One boulder at a time; no wider damage on her card."],
        [58, "No opponent or win is named on her card."],
        [80, "A named seal, with healing on top of her strength."],
        [88, "Heals what she breaks, with the Hundred Healings seal keeping her up."],
        [66, "Punch, then heal: a routine more than a battle plan."],
      ],
    },
    {
      card: "naruto--kakashi-hatake",
      role: "scholar",
      facts: [
        ["Repertoire", "A thousand copied jutsu"],
        ["Peak state", "Double Mangekyo Sharingan, briefly"],
      ],
      grades: [
        [84, "A double Mangekyo Sharingan, held only briefly."],
        [62, "No destruction is credited to him."],
        [66, "His card counts techniques, not fights."],
        [96, "A thousand jutsu copied: breadth only Hiruzen's card rivals."],
        [58, "His peak lasts only briefly, by his own card."],
        [86, "A thousand jutsu copied means a thousand read off others."],
      ],
    },
    {
      card: "naruto--might-guy",
      role: "taijutsu",
      facts: [
        ["Peak state", "Eighth gate opened"],
        ["Feat", "Nearly killed Madara with a kick"],
        ["Ninjutsu", "None required"],
      ],
      grades: [
        [92, "The eighth gate took him within a kick of killing Madara."],
        [50, "Everything goes into one kick; nothing wider."],
        [90, "Nearly killed Madara, the villain who beat the Five Kage alone."],
        [74, "Pure taijutsu: his card says no ninjutsu was required."],
        [70, "No stamina or recovery after the gate is on his card."],
        [72, "Bet everything on one gate and one kick."],
      ],
    },
    {
      card: "naruto--rock-lee",
      role: "taijutsu",
      facts: [
        ["Ninjutsu", "Cannot use it at all"],
        ["Answer", "Training"],
      ],
      grades: [
        [64, "Training is his whole card; no gate or form is named."],
        [42, "No damage of any size on his card."],
        [62, "Kimimaro's card says Lee helped fight him to a standstill."],
        [66, "No ninjutsu at all; skill only through training."],
        [76, "Trained until the gap did not matter: grit is his card."],
        [58, "The answer to every problem is more training."],
      ],
    },
    {
      card: "naruto--jiraiya",
      role: "sage",
      facts: [
        ["Mode", "Sage mode"],
        ["Signature", "Rasengan"],
        ["Student", "Naruto"],
      ],
      grades: [
        [82, "Sage mode is his top state."],
        [62, "His card leaves no ruined place behind him."],
        [70, "His card records a pupil, Naruto, not a win."],
        [86, "Sage mode and the Rasengan, enough to teach Naruto."],
        [62, "No staying power is named."],
        [80, "A teacher's card: what he knew became Naruto's."],
      ],
    },
    {
      card: "naruto--tsunade",
      role: "medic",
      facts: [
        ["Strength", "Cracks the ground"],
        ["Healing", "Undoes anything"],
      ],
      grades: [
        [80, "Ground-cracking strength, a step past Sakura's boulders."],
        [58, "Cracks the ground beneath her, no further."],
        [60, "No fight or opponent on her card."],
        [82, "Healing that undoes anything is her named craft."],
        [94, "Healing that undoes anything: the strongest recovery any card in the cast claims."],
        [64, "Strength and healing, but no stated tactic."],
      ],
    },
    {
      card: "naruto--minato-namikaze",
      role: "flash",
      facts: [
        ["Signature", "Flying Raijin"],
        ["Sealed", "The Nine-Tails"],
        ["Outran", "The Raikage"],
      ],
      grades: [
        [86, "Fast enough through the Flying Raijin to outrun the Raikage."],
        [70, "Contained the Nine-Tails instead of levelling anything."],
        [90, "Sealed the Nine-Tails and outran the Raikage: two named results."],
        [90, "The Flying Raijin, plus a seal strong enough for the Nine-Tails."],
        [56, "Stamina never comes up on his card."],
        [84, "Answered the Nine-Tails with a seal, not a brawl."],
      ],
    },
    {
      card: "naruto--hashirama-senju",
      role: "sage",
      facts: [
        ["Release", "Wood Release"],
        ["Mode", "Sage Mode"],
        ["Fought", "Madara and the Nine-Tails at once"],
      ],
      grades: [
        [92, "Strong enough to fight Madara and the Nine-Tails at once."],
        [78, "Took on two threats together, though no levelled place is named."],
        [86, "Held Madara and the Nine-Tails at once, two of the cast's heaviest threats."],
        [86, "Wood Release on top of Sage Mode."],
        [84, "Lasted a fight against two opponents at the same time."],
        [72, "Met two threats with strength, not with a stated plan."],
      ],
    },
    {
      card: "naruto--tobirama-senju",
      role: "scholar",
      facts: [
        ["Invented", "Flying Raijin, Shadow Clone, Edo Tensei"],
        ["Family name", "Senju"],
      ],
      grades: [
        [78, "His card credits inventions, not a top form."],
        [66, "The Edo Tensei he invented raised a whole army, per Kabuto's card."],
        [62, "No fight of his own on the card."],
        [97, "Invented techniques that Minato's, Naruto's and Kabuto's cards rely on."],
        [56, "Nothing about staying power."],
        [88, "An inventor's mind: three of the cast's key techniques started with him."],
      ],
    },
    {
      card: "naruto--hiruzen-sarutobi",
      role: "scholar",
      facts: [
        ["Repertoire", "Every jutsu in the village"],
        ["Last act", "Sealed Orochimaru's arms"],
      ],
      grades: [
        [76, "No top form; his weight is knowledge."],
        [58, "Nothing destroyed on his card."],
        [74, "Sealed Orochimaru's arms, though it was his last act."],
        [94, "Knew every jutsu in the village."],
        [50, "His card ends with his last act."],
        [82, "Spent his last act disarming Orochimaru, not trading blows."],
      ],
    },
    {
      card: "naruto--shikamaru-nara",
      role: "strategist",
      facts: [
        ["Technique", "Shadow possession"],
        ["IQ", "Over 200"],
        ["Beat", "Hidan, with a plan"],
      ],
      grades: [
        [62, "Shadow possession holds a foe rather than breaking one."],
        [48, "No destruction on his card."],
        [82, "Beat Hidan, whose own card says he cannot die."],
        [76, "One named technique, used precisely."],
        [56, "No stamina claim on his card."],
        [97, "An IQ over 200 and a win made by planning."],
      ],
    },
    {
      card: "naruto--gaara",
      role: "guardian",
      facts: [
        ["Element", "Sand"],
        ["Defence", "Moves on its own to protect him"],
        ["Domain", "The desert"],
      ],
      grades: [
        [80, "Commands a desert's worth of sand."],
        [84, "The whole desert is his to command."],
        [70, "Fought Kimimaro to a standstill with Lee, per Kimimaro's card."],
        [72, "Sand is the one named tool, used to attack and to shield."],
        [92, "The sand protects him without being asked."],
        [60, "His defence moves on its own; his card names no plan."],
      ],
    },
    {
      card: "naruto--killer-bee",
      role: "host",
      facts: [
        ["Power source", "His tailed beast, perfectly controlled"],
        ["Weapons", "Seven swords"],
        ["Habit", "A rhyme for every kill"],
      ],
      grades: [
        [86, "Perfect control of a tailed beast."],
        [70, "His beast stays under control; nothing levelled is named."],
        [74, "A rhyme for every kill, though no victim is named."],
        [84, "Seven swords plus a tailed beast in full control."],
        [82, "A tailed beast's power behind him."],
        [70, "Perfect control of the beast; tactics beyond that are not on the card."],
      ],
    },
    {
      card: "naruto--itachi-uchiha",
      role: "susanoo",
      facts: [
        ["Techniques", "Tsukuyomi, Amaterasu, Susanoo"],
        ["Weapon", "Totsuka Blade"],
        ["Restraint", "Held back the whole time"],
      ],
      grades: [
        [88, "Susanoo with the Totsuka Blade, and his card says he held back."],
        [68, "He held back, so nothing is levelled on his card."],
        [72, "No fight is named, only restraint."],
        [94, "Three named techniques and a blade."],
        [62, "His card is silent on staying power."],
        [92, "Held back the whole time: the card's clearest sign of control."],
      ],
    },
    {
      card: "naruto--hinata-hyuga",
      role: "gentleFist",
      facts: [
        ["Style", "Gentle Fist"],
        ["Signature", "Twin Lion Fists"],
        ["Stood against", "Pain, for Naruto"],
      ],
      grades: [
        [66, "The Twin Lion Fists are her strongest named move."],
        [44, "Fist techniques only; nothing wider on her card."],
        [58, "Stood in front of Pain; the card names no win."],
        [80, "Two named fist techniques."],
        [64, "Faced Pain head-on, with no recovery named."],
        [70, "Chose to stand in front of Pain for Naruto."],
      ],
    },
    {
      card: "naruto--neji-hyuga",
      role: "gentleFist",
      facts: [
        ["Sight", "Sees through anything"],
        ["Signature", "Sixty-four strikes"],
      ],
      grades: [
        [70, "Sixty-four strikes is the most his card claims."],
        [46, "Every strike lands up close."],
        [60, "No fight or result on his card."],
        [88, "Hits every chakra point in sixty-four strikes."],
        [60, "Nothing on his card says how long he lasts."],
        [82, "Sees through anything, so little can surprise him."],
      ],
    },
    {
      card: "naruto--boruto-uzumaki",
      role: "heir",
      facts: [
        ["Father", "Naruto"],
        ["Seal", "Karma"],
        ["Sleeping power", "Momoshiki's"],
      ],
      grades: [
        [76, "Momoshiki's power is in him, but his card says it is sleeping."],
        [56, "No damage of his own on the card."],
        [52, "No fight of his on the card."],
        [72, "The Karma seal is his one named tool."],
        [66, "No stamina or healing is named."],
        [60, "His card is about what he carries, not how he uses it."],
      ],
    },
    {
      card: "naruto--madara-uchiha",
      role: "endgame",
      facts: [
        ["Techniques", "Perfect Susanoo, Rinnegan"],
        ["Beast", "The Ten-Tails"],
        ["Record", "Beat the Five Kage alone"],
      ],
      grades: [
        [96, "Perfect Susanoo, the Rinnegan and the Ten-Tails at once."],
        [86, "The Ten-Tails is on his list; no single ruined place is named."],
        [94, "Beat the Five Kage alone, the biggest win on any card in the cast."],
        [86, "Perfect Susanoo and the Rinnegan."],
        [80, "Guy's card says one kick nearly killed him."],
        [78, "Took on five leaders alone and won."],
      ],
    },
    {
      card: "naruto--kaguya-otsutsuki",
      role: "endgame",
      facts: [
        ["Billing", "The origin of chakra"],
        ["Travel", "Between dimensions"],
        ["Feat", "Ends the war with a wave"],
      ],
      grades: [
        [97, "The origin of chakra itself."],
        [92, "Moves between dimensions and ends a war with a wave."],
        [84, "Ending the war with one wave is her whole record."],
        [82, "Moving between dimensions is her one named skill."],
        [86, "Nothing on any card in the cast harms her."],
        [70, "Power, not strategy, is what her card describes."],
      ],
    },
    {
      card: "naruto--obito-uchiha",
      role: "mastermind",
      facts: [
        ["Technique", "Kamui teleportation"],
        ["Host of", "The Ten-Tails"],
        ["Plan", "The whole war"],
      ],
      grades: [
        [92, "Host of the Ten-Tails."],
        [88, "The whole war was his idea."],
        [74, "Started the war; no win of his own is named."],
        [84, "Kamui teleportation."],
        [76, "Kamui teleportation lets him slip out of reach."],
        [90, "Planned the whole war."],
      ],
    },
    {
      card: "naruto--pain",
      role: "mastermind",
      facts: [
        ["Bodies", "Six"],
        ["Technique", "Rinnegan"],
        ["Feat", "Flattened the Hidden Leaf with one word"],
      ],
      grades: [
        [88, "Flattened the Hidden Leaf with one word."],
        [92, "A whole village levelled at once."],
        [82, "Levelled the Hidden Leaf; Hinata's card has her standing against him."],
        [82, "The Rinnegan, worked across six bodies."],
        [84, "Six bodies to lose before he runs out."],
        [78, "Splits one fight across six bodies."],
      ],
    },
    {
      card: "naruto--orochimaru",
      role: "forbidden",
      facts: [
        ["Immortality", "By stealing bodies"],
        ["Repertoire", "Every forbidden jutsu"],
        ["Uses", "Edo Tensei"],
      ],
      grades: [
        [80, "Every forbidden jutsu, but no top form."],
        [72, "The Edo Tensei raises others to fight for him."],
        [58, "Hiruzen's card says Hiruzen sealed his arms."],
        [92, "Every forbidden jutsu plus the Edo Tensei."],
        [90, "Immortal by stealing bodies."],
        [74, "Survives by taking new bodies rather than by winning."],
      ],
    },
    {
      card: "naruto--kisame-hoshigaki",
      role: "trickster",
      facts: [
        ["Named tool", "Samehada"],
        ["Effect", "Takes your chakra and gives it to him"],
      ],
      grades: [
        [76, "Grows on the chakra Samehada steals."],
        [56, "Drains whoever Samehada eats from; no wider damage is named."],
        [60, "No fight on his card."],
        [78, "One trick: chakra theft through Samehada."],
        [84, "Refills himself from his opponent's chakra."],
        [62, "Lets Samehada do the work."],
      ],
    },
    {
      card: "naruto--deidara",
      role: "trickster",
      facts: [
        ["Creed", "Art is an explosion"],
        ["Medium", "Clay birds and clay bombs"],
        ["Last work", "Himself"],
      ],
      grades: [
        [78, "A final explosion made of himself."],
        [82, "Bombs he can fly, as clay birds as well as clay bombs."],
        [54, "His card ends in his own final bomb."],
        [84, "Shapes clay into birds and bombs."],
        [46, "His last bomb was himself."],
        [58, "Art first: he spent himself on it."],
      ],
    },
    {
      card: "naruto--hidan",
      role: "trickster",
      facts: [
        ["Mortality", "Cannot die"],
        ["Method", "Hurts himself to kill you"],
      ],
      grades: [
        [66, "No raw power claimed, only the self-harm trick."],
        [44, "Hurts one victim at a time, through his own body."],
        [48, "Shikamaru's card says Shikamaru beat him with a plan."],
        [76, "One unsettling trick: hurting himself to kill you."],
        [98, "Cannot die."],
        [52, "Lost to a plan, per Shikamaru's card."],
      ],
    },
    {
      card: "naruto--kakuzu",
      role: "trickster",
      facts: [
        ["Hearts", "Five"],
        ["Elements", "Five"],
        ["Grudges", "A hundred years of them"],
      ],
      grades: [
        [74, "Five elements to draw on."],
        [66, "Five elements, though no wrecked place is named."],
        [56, "A century of grudges, but no win written down."],
        [82, "Five elements in one fighter."],
        [90, "Five hearts: four spares."],
        [66, "A hundred years of experience, spent on grudges."],
      ],
    },
    {
      card: "naruto--sasori",
      role: "trickster",
      facts: [
        ["Puppets", "A hundred"],
        ["Body", "A puppet"],
        ["Prize puppet", "The Third Kazekage"],
      ],
      grades: [
        [72, "The Third Kazekage on strings is his strongest piece."],
        [70, "A hundred puppets to send out."],
        [58, "His card names no fight."],
        [90, "A hundred puppets, worked on strings."],
        [74, "His own body is a puppet."],
        [72, "Lets puppets take the blows, his own body included."],
      ],
    },
    {
      card: "naruto--zabuza-momochi",
      role: "blade",
      facts: [
        ["Billing", "The first real villain"],
        ["Weapon", "A sword taller than Naruto"],
        ["Technique", "Silent Killing"],
      ],
      grades: [
        [62, "A big sword and one killing technique."],
        [46, "One sword, one target."],
        [56, "Billed as the first real villain, with no win named."],
        [76, "Silent Killing, a named craft."],
        [62, "His card gives no staying power."],
        [72, "Kills silently rather than in a brawl."],
      ],
    },
    {
      card: "naruto--kabuto-yakushi",
      role: "forbidden",
      facts: [
        ["Mode", "Snake Sage Mode"],
        ["Army", "Edo Tensei"],
        ["Started", "The war"],
      ],
      grades: [
        [82, "Snake Sage Mode."],
        [86, "Raised a whole Edo Tensei army."],
        [66, "His army started the war; no duel of his is named."],
        [88, "Sage Mode and the Edo Tensei together."],
        [70, "Staying power goes unmentioned."],
        [80, "Built an army instead of fighting alone."],
      ],
    },
    {
      card: "naruto--kimimaro",
      role: "blade",
      facts: [
        ["Weapon", "Swords pulled from his own bones"],
        ["Held off", "Gaara and Lee"],
        ["Condition", "Dying"],
      ],
      grades: [
        [72, "Bone swords and a dying body."],
        [48, "Bone swords, and nothing wider."],
        [76, "A standstill against Gaara and Lee together, while dying."],
        [80, "Turns his own bones into swords."],
        [78, "Kept fighting while dying."],
        [64, "Held two opponents off, though no plan is written."],
      ],
    },
    {
      card: "naruto--momoshiki-otsutsuki",
      role: "absorber",
      facts: [
        ["Ability", "Absorbs any jutsu and throws it back"],
        ["Lives on in", "Boruto's hand"],
      ],
      grades: [
        [88, "Absorbs any jutsu and returns it."],
        [70, "Only as wide as the jutsu thrown at him."],
        [60, "No win named; his card ends with him in Boruto's hand."],
        [86, "Turns any jutsu back on its user."],
        [82, "Lives on in Boruto's hand."],
        [72, "Waits for the jutsu, then throws it back."],
      ],
    },
  ],
};
