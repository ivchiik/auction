// Dragon Ball, graded on its snapshot rubric, raw power, through the anime scale it shares with
// Naruto. Every basis reads the card itself or another card of the cast that names it; no fight,
// form or feat is added from outside the snapshot.
import { ANIME_AXES, type CharacterCast } from "./charactersShared";

type DragonBallRole =
  | "saiyan"
  | "fusion"
  | "divine"
  | "martial"
  | "engineered"
  | "berserker"
  | "tyrant"
  | "rogueGod"
  | "champion"
  | "wish"
  | "mentor"
  | "enforcer";

// Weights in axis order: peak power, reach, record, technique, durability, battle sense. Peak
// power leads every role because the snapshot rubric is raw power.
export const DRAGON_BALL_CAST: CharacterCast<DragonBallRole> = {
  packId: "dragon-ball",
  title: "Dragon Ball",
  rubric: "raw power",
  axes: ANIME_AXES,
  roles: {
    saiyan: { label: "Saiyan warrior", weights: [35, 10, 20, 10, 15, 10] },
    // A fusion is judged on the peak it reaches while fused; its staying power counts least.
    fusion: { label: "Fusion warrior", weights: [40, 10, 20, 15, 5, 10] },
    // Gods rarely fight on their cards, so their record counts least.
    divine: { label: "Divine overseer", weights: [40, 25, 5, 15, 10, 5] },
    // Humans earn their grade through technique, record and judgement.
    martial: { label: "Martial artist", weights: [25, 5, 25, 20, 10, 15] },
    engineered: { label: "Engineered fighter", weights: [30, 10, 20, 10, 20, 10] },
    berserker: { label: "Berserker", weights: [40, 20, 15, 5, 15, 5] },
    tyrant: { label: "Galactic tyrant", weights: [35, 25, 15, 10, 10, 5] },
    rogueGod: { label: "Rogue god", weights: [35, 20, 15, 15, 10, 5] },
    champion: { label: "Rival-universe champion", weights: [40, 5, 20, 15, 10, 10] },
    // A wish made them strong, so the peak is nearly the whole story.
    wish: { label: "Wish-made powerhouse", weights: [45, 15, 15, 10, 10, 5] },
    mentor: { label: "Namekian mentor", weights: [30, 5, 15, 20, 15, 15] },
    enforcer: { label: "Elite enforcer", weights: [25, 15, 20, 25, 10, 5] },
  },
  sheets: [
    {
      card: "dragon-ball--goku",
      role: "saiyan",
      facts: [
        ["Origin", "Saiyan raised on Earth"],
        ["Top form", "Ultra Instinct"],
      ],
      grades: [
        [96, "Ultra Instinct is the top form his card names."],
        [80, "No planet-scale damage on his card; his fights stay personal."],
        [88, "His card promises every limit falls by the next arc."],
        [82, "The card names a form, not a move list."],
        [94, "Keeps climbing: no limit on the card holds him."],
        [84, "Adapts past each limit, though no tactic is spelled out."],
      ],
    },
    {
      card: "dragon-ball--vegeta",
      role: "saiyan",
      facts: [
        ["Title", "Prince of all Saiyans"],
        ["Top form", "Ultra Ego"],
      ],
      grades: [
        [95, "Ultra Ego, a step behind Goku by his own card."],
        [74, "No destruction on his card."],
        [76, "Always second to Goku, and Android 18 broke his arm."],
        [80, "One named form and no listed moves."],
        [90, "Pride that never accepts second place keeps him standing."],
        [72, "Pride drives his fights more than plans do."],
      ],
    },
    {
      card: "dragon-ball--gohan",
      role: "saiyan",
      facts: [
        ["Heritage", "Half Saiyan"],
        ["Top form", "Beast"],
      ],
      grades: [
        [95, "Beast, and a card that calls him the strongest of them all."],
        [72, "No destruction recorded on his card."],
        [76, "No fight of his own on the card; Android 16's death is what woke him."],
        [76, "A form, Beast, but no named moves."],
        [80, "Nothing on the card limits his stamina; only his training lapses."],
        [62, "Power held back because he rarely bothers to train."],
      ],
    },
    {
      card: "dragon-ball--piccolo",
      role: "mentor",
      facts: [
        ["Race", "Namekian"],
        ["Top form", "Orange Piccolo"],
        ["Fused with", "Kami and Nail"],
      ],
      grades: [
        [88, "Orange Piccolo and a giant form."],
        [64, "No destruction on his card."],
        [70, "Raditz's card says it took him and Goku together to stop Raditz."],
        [86, "Fused with Kami and Nail, and grows into a giant form."],
        [82, "Kami and Nail fused into one body."],
        [95, "The best teacher in the series."],
      ],
    },
    {
      card: "dragon-ball--trunks",
      role: "saiyan",
      facts: [
        ["Heritage", "Half Saiyan"],
        ["Came from", "The future"],
        ["Weapon", "Sword"],
      ],
      grades: [
        [84, "Half Saiyan; no top form named."],
        [72, "Crossed from the future to fight."],
        [94, "Cut Frieza in half on arrival."],
        [80, "A sword, and the timing to use it on arrival."],
        [72, "No stamina feat on the card."],
        [80, "Arrived with a plan and a sword."],
      ],
    },
    {
      card: "dragon-ball--krillin",
      role: "martial",
      facts: [
        ["Title", "Earth's strongest human"],
        ["Signatures", "Destructo Disc, Solar Flare"],
      ],
      grades: [
        [58, "Earth's strongest human, but still human."],
        [48, "No destruction on his card."],
        [52, "Died more than anyone in the cast."],
        [90, "The Destructo Disc and the Solar Flare."],
        [42, "Died more than anyone."],
        [82, "A blinding Solar Flare is a thinking fighter's move."],
      ],
    },
    {
      card: "dragon-ball--android-18",
      role: "engineered",
      facts: [
        ["Married to", "Krillin"],
        ["Trait", "Infinite stamina"],
      ],
      grades: [
        [80, "No form named; her edge is a built body."],
        [56, "No destruction on her card."],
        [88, "Broke Vegeta's arm without trying."],
        [66, "No named technique on her card."],
        [98, "Infinite stamina."],
        [74, "Effortless, by the card's account."],
      ],
    },
    {
      card: "dragon-ball--android-17",
      role: "engineered",
      facts: [
        ["Job", "Park ranger"],
        ["Feat", "Won the Tournament of Power alone"],
      ],
      grades: [
        [84, "A built body; no transformation named."],
        [60, "A park ranger; no destruction on his card."],
        [98, "Won the Tournament of Power on his own."],
        [70, "No named technique on his card."],
        [90, "Last one standing in the Tournament of Power."],
        [86, "Outlasted a whole tournament alone."],
      ],
    },
    {
      card: "dragon-ball--gotenks",
      role: "fusion",
      facts: [
        ["Fusion of", "Goten and Trunks"],
        ["Top form", "Super Saiyan 3"],
        ["Signature", "Ghost Kamikaze Attack"],
      ],
      grades: [
        [88, "Super Saiyan 3 as a child."],
        [70, "Kamikaze ghosts, but no city or planet on the card."],
        [58, "No win on the card; the fusion time goes to waste."],
        [86, "The Ghost Kamikaze Attack."],
        [50, "Wastes every minute of a fusion that has minutes to waste."],
        [44, "Wastes every minute of the fusion."],
      ],
    },
    {
      card: "dragon-ball--vegito",
      role: "fusion",
      facts: [
        ["Fusion of", "Goku and Vegeta"],
        ["Method", "Potara"],
      ],
      grades: [
        [98, "The strongest fusion: Goku and Vegeta in one."],
        [82, "Two of the cast's biggest threats beaten, no destruction of his own."],
        [96, "Beat Super Buu and Merged Zamasu."],
        [88, "Potara fusion, fighting in Blue."],
        [76, "No stamina feat named."],
        [84, "Ends both fights on his card."],
      ],
    },
    {
      card: "dragon-ball--gogeta",
      role: "fusion",
      facts: [
        ["Fusion of", "Goku and Vegeta"],
        ["Method", "Fusion dance"],
      ],
      grades: [
        [98, "The same power as Vegito, the card says."],
        [80, "No destruction on his card."],
        [94, "Ended Broly; Broly's card says it took him to do it."],
        [90, "The fusion dance, with better choreography."],
        [76, "No stamina feat named."],
        [82, "Better choreography, by the card's account."],
      ],
    },
    {
      card: "dragon-ball--beerus",
      role: "divine",
      facts: [
        ["Title", "God of Destruction"],
        ["Universe", "7"],
        ["Signature", "Hakai"],
      ],
      grades: [
        [97, "God of Destruction of Universe 7."],
        [99, "Destroys planets when the food is bad."],
        [60, "Has never fought seriously, so there is no record to read."],
        [94, "Hakai: destruction as a technique."],
        [88, "Never pushed far enough to be tested."],
        [60, "Destroys planets over food: whim over judgement."],
      ],
    },
    {
      card: "dragon-ball--whis",
      role: "divine",
      facts: [
        ["Rank", "Angel"],
        ["Serves", "Beerus"],
        ["Ability", "Rewinds time"],
      ],
      grades: [
        [99, "Stronger than the god he serves."],
        [94, "Can rewind time."],
        [72, "Trained Beerus; no fight of his own on the card."],
        [98, "Rewinds time, the rarest ability in the cast."],
        [90, "Nothing on the card so much as touches him."],
        [97, "Trained a God of Destruction."],
      ],
    },
    {
      card: "dragon-ball--tien-shinhan",
      role: "martial",
      facts: [
        ["Trait", "Three eyes"],
        ["Signatures", "Tri-Beam, Neo Tri-Beam"],
      ],
      grades: [
        [58, "A three-eyed fighter with no transformation."],
        [50, "No destruction on his card."],
        [80, "His Neo Tri-Beam held Semi-Perfect Cell in place."],
        [90, "The Tri-Beam and the Neo Tri-Beam."],
        [56, "No stamina feat named."],
        [80, "Pinned a far stronger foe instead of trading blows."],
      ],
    },
    {
      card: "dragon-ball--yamcha",
      role: "martial",
      facts: [
        ["Day job", "Baseball player"],
        ["Signature", "Wolf Fang Fist"],
      ],
      grades: [
        [44, "A baseball player with a fist technique."],
        [40, "No destruction on his card."],
        [40, "Remembered for the crater he was left in."],
        [68, "The Wolf Fang Fist."],
        [42, "The crater says enough."],
        [50, "Nothing on the card suggests a plan."],
      ],
    },
    {
      card: "dragon-ball--master-roshi",
      role: "martial",
      facts: [
        ["Title", "Turtle Hermit"],
        ["Age", "Three hundred years"],
        ["Invented", "Kamehameha"],
      ],
      grades: [
        [56, "A three-hundred-year-old hermit; no form named."],
        [54, "Invented the Kamehameha, but no destruction on his card."],
        [70, "Still entered in the Tournament of Power at three hundred; no win named."],
        [96, "Invented the Kamehameha."],
        [80, "Three hundred years old and still fighting."],
        [84, "Three centuries of fighting behind him."],
      ],
    },
    {
      card: "dragon-ball--bardock",
      role: "saiyan",
      facts: [
        ["Son", "Goku"],
        ["Race", "Saiyan"],
        ["Vision", "Saw the future"],
      ],
      grades: [
        [76, "Went Super Saiyan first."],
        [70, "Took on Frieza's whole fleet."],
        [74, "Fought Frieza's whole fleet; no win over Frieza himself."],
        [66, "No named technique on his card."],
        [76, "Stood against a whole fleet."],
        [88, "Saw the future."],
      ],
    },
    {
      card: "dragon-ball--videl",
      role: "martial",
      facts: [
        ["Married to", "Gohan"],
        ["Alias", "Great Saiyaman 2"],
      ],
      grades: [
        [42, "Fought crime with no ki at all."],
        [40, "No destruction on her card."],
        [58, "A crime-fighting record against foes with no ki to match."],
        [66, "Learned to fly in a week."],
        [50, "No stamina feat named."],
        [72, "Picked up flight in a week: a quick study."],
      ],
    },
    {
      card: "dragon-ball--frieza",
      role: "tyrant",
      facts: [
        ["Title", "Emperor of the universe"],
        ["Top form", "Black Frieza"],
      ],
      grades: [
        [95, "Black Frieza, reached the first time he trained."],
        [98, "Destroyed Planet Vegeta and rules as emperor of the universe."],
        [66, "Cut in half by Trunks on arrival, per Trunks's card."],
        [76, "No named technique; a new form instead."],
        [74, "No stamina feat on his card."],
        [78, "Untrained until late, then one leap to Black Frieza."],
      ],
    },
    {
      card: "dragon-ball--cell",
      role: "engineered",
      facts: [
        ["Kind", "Bio-android"],
        ["Top form", "Perfect Cell"],
      ],
      grades: [
        [88, "Perfect Cell, built from the DNA of every fighter on Earth."],
        [90, "Hosted a tournament to end the world."],
        [70, "Held in place by Tien's Neo Tri-Beam, per Tien's card."],
        [88, "Carries the DNA of every fighter on Earth."],
        [78, "Built, not born, from fighter DNA."],
        [80, "Stages his own tournament: a showman with a plan."],
      ],
    },
    {
      card: "dragon-ball--majin-buu",
      role: "berserker",
      facts: [
        ["Form", "Kid Buu"],
        ["Trait", "Regenerates from a single drop"],
      ],
      grades: [
        [90, "Kid Buu: pure destruction."],
        [94, "Pure destruction is his whole card."],
        [66, "Beaten as Super Buu by Vegito, per Vegito's card."],
        [60, "No named technique; destruction is the method."],
        [99, "Regenerates from a single drop."],
        [42, "Pure destruction, no plan."],
      ],
    },
    {
      card: "dragon-ball--broly",
      role: "berserker",
      facts: [
        ["Title", "Legendary Super Saiyan"],
        ["Trait", "Power keeps climbing"],
      ],
      grades: [
        [96, "The Legendary Super Saiyan, still climbing."],
        [80, "No destruction named on his card."],
        [86, "It took Gogeta to stop him."],
        [56, "No technique named: raw power only."],
        [96, "Gets stronger the longer the fight goes."],
        [44, "Nothing on the card but rising power."],
      ],
    },
    {
      card: "dragon-ball--jiren",
      role: "champion",
      facts: [
        ["Team", "Pride Troopers"],
        ["Universe", "11"],
      ],
      grades: [
        [98, "Strength beyond a God of Destruction."],
        [70, "No destruction on his card."],
        [78, "His card names no win; the strength claim carries it."],
        [78, "No technique named."],
        [90, "Built to outlast gods, by the card's claim."],
        [84, "No interest in speeches: all focus."],
      ],
    },
    {
      card: "dragon-ball--zamasu",
      role: "rogueGod",
      facts: [
        ["Form", "Merged Zamasu"],
        ["Rank", "God"],
      ],
      grades: [
        [92, "Merged Zamasu, the top form his card names."],
        [94, "Set out to kill every mortal."],
        [70, "Beaten by Vegito, per Vegito's card."],
        [84, "Stole Goku's body."],
        [76, "A god, though no stamina feat is named."],
        [72, "Hatred, not tactics, drives his card."],
      ],
    },
    {
      card: "dragon-ball--goku-black",
      role: "rogueGod",
      facts: [
        ["Identity", "Zamasu in Goku's body"],
        ["Form", "Super Saiyan Rosé"],
        ["Weapon", "Reality-cutting scythe"],
      ],
      grades: [
        [93, "Super Saiyan Rosé."],
        [88, "A scythe that cuts holes in reality."],
        [66, "No win on his card."],
        [90, "Cuts holes in reality with a scythe."],
        [74, "No stamina feat named."],
        [74, "A god's mind in Goku's body."],
      ],
    },
    {
      card: "dragon-ball--hit",
      role: "champion",
      facts: [
        ["Trade", "Assassin"],
        ["Universe", "6"],
        ["Signature", "Time Skip"],
      ],
      grades: [
        [86, "Gets stronger mid-fight; no form named."],
        [58, "An assassin's reach: one target at a time."],
        [92, "Killed Goku on contract."],
        [96, "Time Skip."],
        [86, "Gets stronger as the fight goes on."],
        [92, "A contract killer who adapts mid-fight."],
      ],
    },
    {
      card: "dragon-ball--moro",
      role: "tyrant",
      facts: [
        ["Title", "Planet Eater"],
        ["Ability", "Drains planets' energy"],
      ],
      grades: [
        [88, "The Planet Eater; no form named."],
        [97, "Drains the energy of whole planets."],
        [82, "Got Goku to the brink."],
        [86, "Energy drain as a weapon."],
        [86, "Feeds on planets to keep going."],
        [72, "No plan beyond feeding on the card."],
      ],
    },
    {
      card: "dragon-ball--cooler",
      role: "tyrant",
      facts: [
        ["Brother", "Frieza"],
        ["Edge", "A fifth form"],
      ],
      grades: [
        [84, "A fifth form Frieza never reached."],
        [74, "No destruction named on his card."],
        [56, "No fight named, only a grudge."],
        [66, "A fifth form, no technique named."],
        [72, "No stamina feat named."],
        [60, "Runs on a grudge."],
      ],
    },
    {
      card: "dragon-ball--raditz",
      role: "saiyan",
      facts: [
        ["Brother", "Goku"],
        ["Race", "Saiyan"],
      ],
      grades: [
        [52, "A Saiyan with no form named."],
        [50, "No destruction on his card."],
        [64, "Took Goku and Piccolo together to stop him."],
        [50, "No technique named."],
        [56, "Lasted against two fighters at once."],
        [50, "Arrived first and fell to a two-on-one."],
      ],
    },
    {
      card: "dragon-ball--nappa",
      role: "saiyan",
      facts: [
        ["Rank", "Saiyan elite"],
        ["Feat", "Levelled a city"],
      ],
      grades: [
        [56, "Saiyan elite, no form named."],
        [76, "Levelled a city."],
        [74, "Killed half the Z Fighters."],
        [48, "No technique named."],
        [54, "Lasted until Vegeta got bored of him."],
        [42, "Brute force; even his partner got bored."],
      ],
    },
    {
      card: "dragon-ball--captain-ginyu",
      role: "enforcer",
      facts: [
        ["Unit", "Ginyu Force"],
        ["Signature", "Body Change"],
      ],
      grades: [
        [60, "Captain of the Ginyu Force; no form named."],
        [50, "No destruction on his card."],
        [62, "Stole Goku's body, then ended up in a frog's."],
        [90, "Body Change."],
        [50, "No stamina feat named."],
        [60, "A clever trick that backfired into a frog."],
      ],
    },
    {
      card: "dragon-ball--dabura",
      role: "enforcer",
      facts: [
        ["Title", "King of the Demon Realm"],
        ["Weapons", "Petrifying spit, sword"],
      ],
      grades: [
        [72, "King of the Demon Realm."],
        [64, "Rules a realm; no destruction named."],
        [58, "No win named on his card."],
        [86, "Spit that turns you to stone, and a sword to finish."],
        [64, "No stamina feat named."],
        [66, "Petrify, then finish: a two-step plan."],
      ],
    },
    {
      card: "dragon-ball--android-16",
      role: "engineered",
      facts: [
        ["Maker", "Dr. Gero"],
        ["Choice", "Loves birds"],
      ],
      grades: [
        [74, "Built to kill Goku; no form named."],
        [50, "No destruction on his card."],
        [58, "Built to kill Goku and chose not to; his death is his record."],
        [54, "No technique named."],
        [56, "Dies on his own card."],
        [82, "Chose birds over his programming."],
      ],
    },
    {
      card: "dragon-ball--granolah",
      role: "wish",
      facts: [
        ["People", "Last Cerealian"],
        ["Wish", "Strongest in the universe"],
      ],
      grades: [
        [94, "Wished to be the strongest in the universe and briefly was."],
        [76, "Strongest in the universe for a while; no destruction named."],
        [70, "Briefly the strongest; the card stops short of a win."],
        [68, "No technique named."],
        [66, "His peak lasted only briefly."],
        [70, "Bet everything on a single wish."],
      ],
    },
    {
      card: "dragon-ball--gas",
      role: "wish",
      facts: [
        ["Group", "Heeters"],
        ["Wish", "Granolah's, made later"],
      ],
      grades: [
        [95, "The same wish as Granolah, made later."],
        [76, "No destruction named on his card."],
        [68, "No fight named on his card."],
        [64, "No technique named."],
        [74, "A later wish, not marked as brief."],
        [58, "Copied a rival's wish."],
      ],
    },
  ],
};
