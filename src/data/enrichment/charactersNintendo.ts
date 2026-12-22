// Nintendo, graded on its snapshot rubric: strength, with a nod to how big the games are. Every
// fact and basis reads the card's own note or another Nintendo card that names it; series weight is
// judged only from what a card says about its billing, never from outside sales or reviews.
import { GAME_AXES, type CharacterCast } from "./charactersShared";

type NintendoRole =
  | "lead"
  | "support"
  | "bruiser"
  | "guardian"
  | "deity"
  | "titan"
  | "battler"
  | "armed"
  | "speedster"
  | "mimic"
  | "psychic"
  | "engineered"
  | "nemesis"
  | "overlord"
  | "schemer";

// Weights in axis order: strength, scale, toolkit, feat, series weight. Strength leads or shares
// the lead in every role because the snapshot rubric is strength.
export const NINTENDO_CAST: CharacterCast<NintendoRole> = {
  packId: "nintendo",
  title: "Nintendo",
  rubric: "strength, with a nod to how big the games are",
  axes: GAME_AXES,
  roles: {
    // A series lead is judged as much on billing as on strength.
    lead: { label: "Series lead", weights: [30, 10, 20, 15, 25] },
    support: { label: "Supporting hero", weights: [30, 10, 20, 25, 15] },
    bruiser: { label: "Heavy hitter", weights: [40, 10, 10, 25, 15] },
    // A cosmic guardian's card is about range, so scale weighs as much as strength.
    guardian: { label: "Cosmic guardian", weights: [35, 35, 10, 10, 10] },
    deity: { label: "Deity", weights: [40, 30, 10, 10, 10] },
    titan: { label: "Realm titan", weights: [40, 25, 10, 15, 10] },
    battler: { label: "Elemental battler", weights: [35, 10, 25, 15, 15] },
    armed: { label: "Armed specialist", weights: [30, 10, 30, 15, 15] },
    speedster: { label: "Speedster", weights: [30, 10, 20, 20, 20] },
    mimic: { label: "Mimic", weights: [30, 10, 25, 25, 10] },
    psychic: { label: "Psychic", weights: [35, 15, 20, 20, 10] },
    engineered: { label: "Engineered powerhouse", weights: [40, 15, 15, 15, 15] },
    // A recurring nemesis is defined by coming back, so billing counts heavily.
    nemesis: { label: "Recurring nemesis", weights: [35, 10, 15, 15, 25] },
    overlord: { label: "Embodied evil", weights: [40, 30, 5, 15, 10] },
    schemer: { label: "Schemer", weights: [30, 20, 15, 25, 10] },
  },
  sheets: [
    {
      card: "nintendo--mario",
      role: "lead",
      facts: [
        ["Moves", "Jumps on everything, throws fire"],
        ["Record", "Saved the kingdom a hundred times"],
      ],
      grades: [
        [74, "Jumping and fire; no raw-strength feat on his card."],
        [72, "A kingdom is the size of what he saves."],
        [78, "Jumping and fire: two tools, used on everything."],
        [90, "Saved the kingdom a hundred times."],
        [97, "A hundred rescues: the card bills a career, not one adventure."],
      ],
    },
    {
      card: "nintendo--luigi",
      role: "support",
      facts: [
        ["Edge", "Jumps higher"],
        ["Weakness", "Scares easier"],
        ["Beat", "King Boo, with a vacuum"],
      ],
      grades: [
        [64, "Jumps higher, per his card, but claims no raw strength."],
        [52, "One named foe beaten; nothing world-sized on his card."],
        [70, "A vacuum and a higher jump."],
        [76, "Beat King Boo with a vacuum."],
        [66, "His card defines him by comparison: higher, easier to scare."],
      ],
    },
    {
      card: "nintendo--rosalina",
      role: "guardian",
      facts: [
        ["Watches over", "The cosmos"],
        ["Companions", "The Lumas"],
      ],
      grades: [
        [78, "Her card gives oversight rather than force."],
        [96, "The cosmos is her beat."],
        [66, "The Lumas are the only help named."],
        [62, "No single deed on her card; she watches."],
        [70, "A big-picture guardian, not billed as a headliner."],
      ],
    },
    {
      card: "nintendo--donkey-kong",
      role: "bruiser",
      facts: [
        ["Feat", "Punched the moon out of orbit"],
        ["Hobby", "Bongos"],
      ],
      grades: [
        [95, "Punched the moon out of orbit."],
        [84, "A moon knocked off course."],
        [56, "A punch and a set of bongos."],
        [94, "Knocked the moon out of orbit with his fist."],
        [74, "The bongos aside, his card leans on one feat."],
      ],
    },
    {
      card: "nintendo--link",
      role: "lead",
      facts: [
        ["Weapon", "Master Sword"],
        ["Triforce piece", "Courage"],
        ["Rest", "A hundred years of naps"],
      ],
      grades: [
        [82, "The Master Sword in hand."],
        [74, "No world-sized deed on his card."],
        [84, "The Master Sword plus the Triforce of Courage."],
        [70, "A hundred years of naps headline his card, not a win."],
        [94, "One of three Triforce holders in the pack, with Zelda and Ganondorf."],
      ],
    },
    {
      card: "nintendo--zelda",
      role: "support",
      facts: [
        ["Triforce piece", "Wisdom"],
        ["Power", "Sealing"],
        ["Holds", "Ganon, for a century"],
      ],
      grades: [
        [80, "Sealing power strong enough to hold Ganon."],
        [76, "A seal that lasts a century."],
        [78, "The Triforce of Wisdom and a seal."],
        [90, "Holds Ganon for a century."],
        [86, "Shares the Triforce with Link and Ganondorf."],
      ],
    },
    {
      card: "nintendo--samus-aran",
      role: "lead",
      facts: [
        ["Armour", "Chozo"],
        ["Weapon", "Arm cannon"],
        ["Quarry", "Every Metroid ever hatched"],
      ],
      grades: [
        [84, "Chozo armour and an arm cannon."],
        [78, "Every Metroid ever hatched: a whole species, not one fight."],
        [86, "Armour plus a cannon built into her arm."],
        [86, "Took on every Metroid ever hatched."],
        [84, "Ridley's and Dark Samus's cards are both written around her."],
      ],
    },
    {
      card: "nintendo--kirby",
      role: "mimic",
      facts: [
        ["Ability", "Eats anything and becomes it"],
        ["Beaten", "Gods and eldritch horrors"],
        ["Colour", "Pink"],
      ],
      grades: [
        [90, "Beats gods by becoming whatever he eats."],
        [86, "Gods and eldritch horrors are the foes on his card."],
        [96, "Anything he eats becomes a new tool."],
        [95, "Has beaten gods and eldritch horrors."],
        [78, "Marx's card is written around tricking him."],
      ],
    },
    {
      card: "nintendo--meta-knight",
      role: "armed",
      facts: [
        ["Gear", "Galaxia"],
        ["Cape", "Turns into wings"],
        ["Warship", "Halberd"],
      ],
      grades: [
        [78, "No raw-power claim; his card lists gear."],
        [78, "A whole warship, the Halberd, is his."],
        [88, "Galaxia, wings from a cape and a warship."],
        [60, "No deed is named on his card."],
        [64, "Billed by his gear rather than by his games."],
      ],
    },
    {
      card: "nintendo--pikachu",
      role: "lead",
      facts: [
        ["Output", "Ten million volts"],
        ["Billing", "The face of the whole thing"],
      ],
      grades: [
        [80, "Ten million volts from a mouse."],
        [60, "Volts, not world-sized damage."],
        [66, "Electricity is the one named tool."],
        [58, "His card credits him with no single deed."],
        [99, "Billed as the face of the whole thing."],
      ],
    },
    {
      card: "nintendo--charizard",
      role: "battler",
      facts: [
        ["Fire", "Hot enough to melt boulders"],
        ["Forms", "Two Mega forms"],
      ],
      grades: [
        [82, "Fire hot enough to melt boulders."],
        [58, "Boulders, not regions."],
        [80, "Fire plus a choice of two Mega forms."],
        [62, "No named victory on his card."],
        [72, "Given two Mega forms where Lucario's card names one."],
      ],
    },
    {
      card: "nintendo--lucario",
      role: "battler",
      facts: [
        ["Sense", "Reads aura"],
        ["Attack", "Aura Spheres"],
        ["Form", "Mega Evolution"],
      ],
      grades: [
        [76, "Aura Spheres and a Mega form."],
        [52, "Nothing beyond a single fight on his card."],
        [84, "Reads aura, fires it, and Mega Evolves."],
        [56, "Lists abilities, not a single deed."],
        [62, "One Mega form and no headline billing."],
      ],
    },
    {
      card: "nintendo--greninja",
      role: "battler",
      facts: [
        ["Kind", "Ninja frog"],
        ["Weapon", "Water shuriken"],
        ["Popularity vote", "Won in 2020"],
      ],
      grades: [
        [70, "Water shuriken; no bigger power claimed."],
        [50, "Shuriken range, nothing wider."],
        [78, "Ninja skills and water shuriken."],
        [64, "The one win on his card is a popularity vote."],
        [84, "Won the popularity vote in 2020."],
      ],
    },
    {
      card: "nintendo--rayquaza",
      role: "titan",
      facts: [
        ["Home", "The ozone layer"],
        ["Role", "Stops Groudon and Kyogre fighting"],
      ],
      grades: [
        [90, "Strong enough to stop Groudon and Kyogre fighting."],
        [90, "Lives in the ozone layer, above the whole world."],
        [60, "No moves are named on the card."],
        [88, "Ends the fight between Groudon and Kyogre."],
        [66, "A sky-high role, but no headline billing."],
      ],
    },
    {
      card: "nintendo--arceus",
      role: "deity",
      facts: [
        ["Created", "The Pokémon universe"],
        ["Arms", "A thousand, apparently"],
      ],
      grades: [
        [97, "Created a universe."],
        [99, "A whole universe is its handiwork."],
        [70, "A thousand arms, apparently, and no moves named."],
        [96, "Creating the universe outranks any fight in the pack."],
        [80, "Maker of the Pokémon universe, though Pikachu's card claims the face of it."],
      ],
    },
    {
      card: "nintendo--captain-falcon",
      role: "speedster",
      facts: [
        ["Signature", "Falcon Punch"],
        ["Trade", "Bounty hunter"],
        ["Hobby", "Racing"],
      ],
      grades: [
        [78, "Built around one big punch."],
        [50, "Nothing bigger than a punch and a race."],
        [64, "A punch, a bounty hunter's trade and racing."],
        [54, "No named win."],
        [74, "Known for one move, the Falcon Punch, named first on his card."],
      ],
    },
    {
      card: "nintendo--ness",
      role: "psychic",
      facts: [
        ["Powers", "PSI"],
        ["Weapon", "Baseball bat"],
        ["Fought", "Giygas"],
      ],
      grades: [
        [76, "PSI powers behind a baseball bat."],
        [80, "Faced Giygas, whose own card calls it the embodiment of evil."],
        [74, "PSI and a bat."],
        [86, "Fought Giygas, which its own card says can only be prayed against."],
        [60, "A single fight is his whole billing."],
      ],
    },
    {
      card: "nintendo--ike",
      role: "armed",
      facts: [
        ["Gear", "Ragnell"],
        ["Move", "Aether"],
        ["Fights for", "His friends"],
      ],
      grades: [
        [76, "No raw-power claim beyond his named gear."],
        [50, "Fights for friends, not for worlds."],
        [74, "Ragnell and Aether: two names, no detail."],
        [52, "His card names a cause, not a deed."],
        [56, "Billed only by two names and a cause."],
      ],
    },
    {
      card: "nintendo--pit",
      role: "armed",
      facts: [
        ["Serves", "Palutena"],
        ["Weapon", "A bow that splits into blades"],
      ],
      grades: [
        [66, "Powered by Palutena, per her card."],
        [56, "His card stays at the size of his own fights."],
        [82, "One bow that becomes two blades."],
        [50, "No deed named."],
        [62, "Palutena's card is partly about him."],
      ],
    },
    {
      card: "nintendo--palutena",
      role: "deity",
      facts: [
        ["Title", "Goddess of light"],
        ["Powers", "Pit"],
        ["Reads", "Every fight"],
      ],
      grades: [
        [84, "A goddess, though her power works through Pit."],
        [80, "Reads every fight, not just her own."],
        [76, "Powers an angel and reads fights."],
        [58, "Her card records no deed of her own."],
        [60, "Billed beside Pit."],
      ],
    },
    {
      card: "nintendo--shulk",
      role: "armed",
      facts: [
        ["Wields", "The Monado"],
        ["Sight", "Sees the future"],
      ],
      grades: [
        [80, "Zanza's card ties a god to his sword."],
        [64, "Cuts the future, but no place is named."],
        [88, "Sees the future and cuts it."],
        [60, "No deed named on his own card."],
        [60, "His card is one weapon and one power."],
      ],
    },
    {
      card: "nintendo--bayonetta",
      role: "armed",
      facts: [
        ["Title", "Umbra Witch"],
        ["Weapons", "Guns on her heels"],
        ["Feat", "Punched a god into the sun"],
      ],
      grades: [
        [92, "Punched a god into the sun."],
        [84, "Sent a god as far as the sun."],
        [92, "Heel guns and hair that summons demons."],
        [94, "Punching a god into the sun."],
        [58, "Billed as an Umbra Witch; nothing on her card about her games."],
      ],
    },
    {
      card: "nintendo--mega-man",
      role: "armed",
      facts: [
        ["Ability", "Copies the weapon of each robot master he beats"],
        ["Started on", "The NES"],
      ],
      grades: [
        [72, "His strength grows with every robot master beaten."],
        [56, "No world-sized deed."],
        [90, "Every beaten robot master adds a weapon."],
        [78, "Beat every robot master whose weapon he carries."],
        [76, "The only card in the pack to name where it started: the NES."],
      ],
    },
    {
      card: "nintendo--sonic-the-hedgehog",
      role: "speedster",
      facts: [
        ["Speed", "Faster than sound"],
        ["Boost", "The Chaos Emeralds"],
      ],
      grades: [
        [80, "With the Chaos Emeralds, faster than anything."],
        [62, "Speed, not destruction."],
        [72, "Speed plus the Chaos Emeralds."],
        [70, "Faster than anything is a claim, not a deed."],
        [88, "Metal Sonic's card is a copy of him."],
      ],
    },
    {
      card: "nintendo--shadow-the-hedgehog",
      role: "speedster",
      facts: [
        ["Billing", "The ultimate life form"],
        ["Power", "Chaos Control"],
        ["Ride", "A motorbike"],
      ],
      grades: [
        [84, "Billed as the ultimate life form."],
        [60, "No deed of any size."],
        [74, "Chaos Control and a motorbike."],
        [56, "A billing, but no deed."],
        [66, "Bold billing, but nothing on the card about his games."],
      ],
    },
    {
      card: "nintendo--knuckles",
      role: "bruiser",
      facts: [
        ["Guards", "The Master Emerald"],
        ["Punch", "Through rock"],
      ],
      grades: [
        [80, "Punches through rock."],
        [54, "Rock, not mountains."],
        [58, "Fists and a post to guard."],
        [62, "Guards the Master Emerald; no fight is named."],
        [60, "A guardian's role, with no headline billing."],
      ],
    },
    {
      card: "nintendo--bowser",
      role: "nemesis",
      facts: [
        ["Attack", "Fire breath"],
        ["Armour", "A spiked shell"],
        ["Billing", "The most persistent crush in gaming"],
      ],
      grades: [
        [86, "Fire breath behind a spiked shell."],
        [66, "No conquest named on his card."],
        [72, "Fire and a shell."],
        [64, "Persistence is the card's point, not a win."],
        [92, "Billed as the most persistent crush in all of gaming."],
      ],
    },
    {
      card: "nintendo--king-k-rool",
      role: "bruiser",
      facts: [
        ["Kind", "A crocodile king"],
        ["Weapons", "A cannon and a blunderbuss"],
      ],
      grades: [
        [80, "A crocodile king with heavy guns."],
        [58, "His card names no conquest."],
        [74, "A cannon and a blunderbuss."],
        [52, "No deed is credited to him."],
        [60, "A king, but his card names no game."],
      ],
    },
    {
      card: "nintendo--ganondorf",
      role: "nemesis",
      facts: [
        ["Triforce piece", "Power"],
        ["Returns", "Every hundred years, angrier"],
      ],
      grades: [
        [90, "Holds the Triforce of Power."],
        [76, "Returns every hundred years; no conquered place is named."],
        [70, "One relic, the Triforce of Power."],
        [74, "Keeps coming back, though no win is named."],
        [90, "Back every hundred years, and one of three Triforce holders here."],
      ],
    },
    {
      card: "nintendo--ridley",
      role: "nemesis",
      facts: [
        ["Kind", "Space dragon"],
        ["Victims", "Samus's parents"],
        ["Trait", "Refuses to stay dead"],
      ],
      grades: [
        [82, "A space dragon."],
        [66, "Space is his range; no world is destroyed."],
        [64, "No weapons beyond being a dragon."],
        [80, "Killed Samus's parents."],
        [82, "Refuses to stay dead: a foe who keeps returning."],
      ],
    },
    {
      card: "nintendo--dark-samus",
      role: "mimic",
      facts: [
        ["Made of", "Phazon"],
        ["Shape", "Samus's"],
      ],
      grades: [
        [82, "Samus's shape with Phazon behind it."],
        [60, "One shape, and no world on the card."],
        [72, "Takes Samus's shape; nothing else is listed."],
        [50, "No deed named."],
        [58, "Defined entirely by Samus."],
      ],
    },
    {
      card: "nintendo--king-dedede",
      role: "bruiser",
      facts: [
        ["Weapon", "A hammer"],
        ["Kingdom", "Waddle Dees"],
      ],
      grades: [
        [74, "A hammer-swinging penguin."],
        [64, "A kingdom of Waddle Dees."],
        [58, "One hammer."],
        [50, "His card records no deed."],
        [62, "A king, if a penguin one."],
      ],
    },
    {
      card: "nintendo--marx",
      role: "schemer",
      facts: [
        ["Kind", "A jester with wings"],
        ["Trick", "Got the sun from Kirby"],
      ],
      grades: [
        [78, "Took the sun by trickery, not force."],
        [90, "Gained the sun itself."],
        [66, "Wings and a trick."],
        [88, "Tricked Kirby, whose own card says he beats gods."],
        [56, "His card is one trick."],
      ],
    },
    {
      card: "nintendo--mewtwo",
      role: "engineered",
      facts: [
        ["Origin", "Engineered"],
        ["Billing", "The strongest Pokémon ever engineered"],
      ],
      grades: [
        [92, "The strongest Pokémon ever engineered."],
        [68, "No place destroyed on its card."],
        [70, "Engineered, but no moves listed."],
        [60, "A billing, not a deed."],
        [76, "Billed against every Pokémon ever engineered."],
      ],
    },
    {
      card: "nintendo--giratina",
      role: "titan",
      facts: [
        ["Realm", "The Distortion World"],
        ["Banished for", "Its violence"],
      ],
      grades: [
        [86, "Violent enough to be banished."],
        [86, "Lives in a whole other world, the Distortion World."],
        [58, "No moves named."],
        [66, "Its card records a banishment, not a win."],
        [58, "Banished, and still there, mostly."],
      ],
    },
    {
      card: "nintendo--andross",
      role: "schemer",
      facts: [
        ["Form", "A giant floating head with hands"],
        ["Victim", "Fox's father"],
      ],
      grades: [
        [76, "A giant floating head with hands."],
        [66, "No world on his card."],
        [54, "A head and two hands."],
        [80, "Fox's father died fighting him."],
        [56, "Fox, the name his card leans on, has no card in this pack."],
      ],
    },
    {
      card: "nintendo--giygas",
      role: "overlord",
      facts: [
        ["Billing", "The embodiment of evil"],
        ["Defeat", "Only prayed against"],
      ],
      grades: [
        [96, "Cannot be beaten."],
        [92, "The embodiment of evil, not one villain among many."],
        [56, "No moves; it simply is evil."],
        [84, "Ness's card records a fight with it; its own says it cannot be beaten."],
        [54, "Known here only through Ness's fight."],
      ],
    },
    {
      card: "nintendo--medusa",
      role: "deity",
      facts: [
        ["Title", "Goddess of darkness"],
        ["Stare", "Petrifies"],
      ],
      grades: [
        [86, "A goddess whose stare petrifies."],
        [76, "Darkness is her domain."],
        [70, "One stare."],
        [54, "No deed named."],
        [54, "Her card names no partner, rival or game."],
      ],
    },
    {
      card: "nintendo--metal-sonic",
      role: "mimic",
      facts: [
        ["Copy of", "Sonic"],
        ["Extra", "Overdrive mode"],
      ],
      grades: [
        [82, "Sonic's abilities plus an overdrive mode."],
        [58, "No world on the card."],
        [82, "All of Sonic's moves, copied, and one more."],
        [52, "Copies, but no deed of its own."],
        [60, "Billed as a copy of Sonic rather than on its own."],
      ],
    },
    {
      card: "nintendo--zanza",
      role: "deity",
      facts: [
        ["Rank", "God"],
        ["Made", "A world, to keep being worshipped"],
        ["Tied to", "Shulk's sword"],
      ],
      grades: [
        [92, "A god who made a world."],
        [94, "Made a whole world."],
        [72, "No tool of his own beyond the world he made."],
        [86, "Built a world to keep his worshippers."],
        [58, "Bound to Shulk's sword rather than billed on his own."],
      ],
    },
  ],
};
