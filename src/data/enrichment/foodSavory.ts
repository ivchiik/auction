// Editorial notes for the collection's savory cards: starters, soups, sides and mains, keyed by
// slug. Each names the card's family, three facts, the reasons behind its imported flavor, texture
// and originality grades, and Auction's own grades for the family's specialist axes.
import type { FoodEntryNotes } from "./foodFamilies";

export const FOOD_SAVORY_NOTES: Readonly<Record<string, FoodEntryNotes>> = {
  pkhali: {
    family: "coldStarter",
    role: "Walnut vegetable pâté",
    facts: [
      ["Origin", "Georgia"],
      ["Made with", "Spinach or beet, walnuts, garlic, herbs"],
      ["Served", "Cold, topped with pomegranate seeds"],
    ],
    why: [
      "Garlic, walnut and herbs in balance",
      "Dense, smooth vegetable paste",
      "Georgia's signature walnut blend",
    ],
    hand: [
      [92, "Walnut richness lifted by vinegar"],
      [88, "Greens and herbs stay vivid"],
      [94, "Laid out in colorful rows to share"],
    ],
  },
  "badrijani-nigvzit": {
    family: "coldStarter",
    role: "Walnut-filled eggplant roll",
    facts: [
      ["Origin", "Georgia"],
      ["Made with", "Fried eggplant, walnut paste, garlic, blue fenugreek"],
      ["Served", "Cool, scattered with pomegranate seeds"],
    ],
    why: [
      "Spiced walnut against sweet eggplant",
      "Silky eggplant around a dense filling",
      "A distinctly Georgian roll",
    ],
    hand: [
      [93, "Rich filling, sharp garlic and spice"],
      [80, "Fried base; fresh only in herbs and seeds"],
      [95, "A feast staple made for passing"],
    ],
  },
  bruschetta: {
    family: "coldStarter",
    role: "Toast starter",
    facts: [
      ["Origin", "Central Italy"],
      ["Made with", "Grilled bread, garlic, tomato, olive oil, basil"],
      ["Served", "As an antipasto"],
    ],
    why: [
      "Ripe tomato and raw garlic",
      "Crunchy toast under a juicy topping",
      "A familiar café classic",
    ],
    hand: [
      [84, "Oil and acid kept in step"],
      [90, "Raw tomato and basil"],
      [86, "Easy finger food for the table"],
    ],
  },
  falafel: {
    family: "fritter",
    role: "Legume fritter",
    facts: [
      ["Origin", "Egypt and the Levant"],
      ["Made with", "Soaked chickpeas or fava beans, herbs, spices"],
      ["Served", "In pita with tahini and pickles"],
    ],
    why: [
      "Herbs and cumin through the legumes",
      "Crisp shell, fluffy green center",
      "A widely copied street classic",
    ],
    hand: [
      [91, "Fries crisp without greasiness"],
      [88, "Tahini and pickles complete it"],
      [93, "Tucks neatly into pita"],
    ],
  },
  samosa: {
    family: "fritter",
    role: "Filled pastry fritter",
    facts: [
      ["Origin", "Indian subcontinent, with Central Asian roots"],
      ["Made with", "Spiced potato, peas, thin pastry"],
      ["Served", "Hot, with tamarind or mint chutney"],
    ],
    why: [
      "Cumin and chili through the potato",
      "Blistered, snappy pastry",
      "A familiar teatime snack",
    ],
    hand: [
      [86, "Blistered, though it can drink oil"],
      [90, "The chutneys make it"],
      [92, "A sealed, pocketable triangle"],
    ],
  },
  gyoza: {
    family: "dumpling",
    role: "Pan-fried dumpling",
    facts: [
      ["Origin", "Japan, adapted from Chinese jiaozi"],
      ["Made with", "Pork, cabbage, garlic chives, thin wrappers"],
      ["Served", "With soy, vinegar and chili oil"],
    ],
    why: [
      "Juicy, garlicky pork",
      "Crisp base, tender pleated top",
      "The fry-and-steam method sets it apart",
    ],
    hand: [
      [92, "Juicy pork and cabbage"],
      [90, "Fried, steamed, then crisped again"],
      [88, "Plated in a lacy row to share"],
    ],
  },
  gebjalia: {
    family: "coldStarter",
    role: "Fresh cheese starter",
    facts: [
      ["Origin", "Western Georgia"],
      ["Made with", "Young cheese, matsoni, fresh mint"],
      ["Served", "Cool, as a starter"],
    ],
    why: [
      "Milky cheese with fresh mint",
      "Soft rolls in creamy yogurt",
      "Rarely seen outside Georgia",
    ],
    hand: [
      [86, "Tangy yogurt against mild cheese"],
      [92, "Mint runs through every bite"],
      [84, "A shared plate at the feast"],
    ],
  },
  hummus: {
    family: "coldStarter",
    role: "Legume dip",
    facts: [
      ["Origin", "The Levant"],
      ["Made with", "Chickpeas, tahini, lemon, garlic"],
      ["Served", "With olive oil and warm pita"],
    ],
    why: ["Nutty tahini and lemon", "Whipped, silky smooth", "Now found worldwide"],
    hand: [
      [88, "Lemon cuts the rich tahini"],
      [72, "Bright, but mostly rich"],
      [95, "The communal dip"],
    ],
  },
  caprese: {
    family: "coldStarter",
    role: "Tomato and cheese salad",
    facts: [
      ["Origin", "Capri, Italy"],
      ["Made with", "Mozzarella, tomato, basil, olive oil"],
      ["Served", "Cold, in red, white and green"],
    ],
    why: ["Rests on peak-season tomatoes", "Soft cheese and juicy tomato", "Minimal and familiar"],
    hand: [
      [80, "Simple; needs good salt and oil"],
      [94, "Uncooked and summery"],
      [78, "Easy to plate, little drama"],
    ],
  },
  pakora: {
    family: "fritter",
    role: "Vegetable fritter",
    facts: [
      ["Origin", "Indian subcontinent"],
      ["Made with", "Onion, spinach or potato in gram flour batter"],
      ["Served", "Hot, with chutney and chai"],
    ],
    why: ["Spiced gram flour", "Craggy, crunchy edges", "A common teatime fritter"],
    hand: [
      [87, "Lacy and crisp"],
      [86, "Mint and tamarind chutneys"],
      [88, "Bite-size clusters"],
    ],
  },
  arancini: {
    family: "fritter",
    role: "Fried rice ball",
    facts: [
      ["Origin", "Sicily, Italy"],
      ["Made with", "Saffron rice, ragù or mozzarella, breadcrumbs"],
      ["Served", "Hot, from bars and stalls"],
    ],
    why: [
      "Saffron rice and a savory core",
      "Crunchy crumb, creamy rice",
      "Sicily's golden rice ball",
    ],
    hand: [
      [90, "Even golden crust"],
      [76, "Rarely needs a dip"],
      [92, "One hand, no cutlery"],
    ],
  },
  "shrimp-cocktail": {
    family: "seafood",
    role: "Chilled seafood starter",
    facts: [
      ["Origin", "Britain and the United States"],
      ["Made with", "Poached shrimp, cocktail sauce, lemon"],
      ["Served", "Chilled, in a glass"],
    ],
    why: ["Leans on the sauce", "Firm, sometimes rubbery shrimp", "A retro steakhouse classic"],
    hand: [
      [80, "Cold and lemony"],
      [60, "Little technique asked"],
      [70, "The sauce tends to take over"],
    ],
  },
  kharcho: {
    family: "soup",
    role: "Sour beef soup",
    facts: [
      ["Origin", "Georgia"],
      ["Made with", "Beef, rice, ground walnuts, sour plum, spices"],
      ["Served", "Hot, with fresh coriander"],
    ],
    why: [
      "Deep beef, spice and sour plum",
      "Tender beef in a thick broth",
      "A sour-spiced Georgian original",
    ],
    hand: [
      [94, "Long-simmered beef with walnut"],
      [92, "Khmeli suneli and coriander"],
      [93, "A warming, filling bowl"],
    ],
  },
  chikhirtma: {
    family: "soup",
    role: "Egg-thickened chicken soup",
    facts: [
      ["Origin", "Georgia"],
      ["Made with", "Chicken broth, egg yolks, vinegar, herbs"],
      ["Served", "Hot, with fresh coriander"],
    ],
    why: [
      "Silky broth with a vinegar lift",
      "Velvety, lightly thickened",
      "An unusual egg-and-vinegar finish",
    ],
    hand: [
      [88, "Clean, concentrated chicken"],
      [86, "Coriander and dried marigold"],
      [95, "Gentle and soothing"],
    ],
  },
  pho: {
    family: "noodleBowl",
    role: "Rice noodle soup",
    facts: [
      ["Origin", "Northern Vietnam"],
      ["Made with", "Beef broth, rice noodles, star anise, ginger, herbs"],
      ["Served", "With lime, chili and basil on the side"],
    ],
    why: [
      "Star anise and charred aromatics",
      "Slippery noodles, tender beef",
      "A distinctive spiced clear broth",
    ],
    hand: [
      [96, "Clear, long-simmered stock"],
      [95, "Charred onion, ginger and spice"],
      [90, "Herbs and lime added at the table"],
    ],
  },
  "tom-yum": {
    family: "soup",
    role: "Hot and sour soup",
    facts: [
      ["Origin", "Thailand"],
      ["Made with", "Lemongrass, galangal, lime leaf, chili, shrimp"],
      ["Served", "Hot, beside rice"],
    ],
    why: ["Sour, spicy and fragrant at once", "Thin broth, firm shrimp", "A bold Thai profile"],
    hand: [
      [86, "Bright more than deep"],
      [97, "Lemongrass and lime leaf"],
      [80, "More thrilling than soothing"],
    ],
  },
  gazpacho: {
    family: "coldSoup",
    role: "Chilled vegetable soup",
    facts: [
      ["Origin", "Andalusia, Spain"],
      ["Made with", "Raw tomato, cucumber, pepper, olive oil, bread"],
      ["Served", "Cold, sometimes in a glass"],
    ],
    why: ["Raw tomato and vinegar", "Thin and smooth", "A soup that is never cooked"],
    hand: [
      [94, "Raw summer vegetables"],
      [80, "Vinegar and oil in step"],
      [95, "Made for heat waves"],
    ],
  },
  "miso-soup": {
    family: "soup",
    role: "Miso broth",
    facts: [
      ["Origin", "Japan"],
      ["Made with", "Dashi, miso, tofu, wakame"],
      ["Served", "Hot, alongside rice"],
    ],
    why: ["Savory miso and dashi", "Soft tofu in a thin broth", "An everyday Japanese staple"],
    hand: [
      [85, "Umami from dashi and miso"],
      [78, "Gentle sea and soy scent"],
      [90, "A soothing everyday bowl"],
    ],
  },
  "matsoni-soup": {
    family: "soup",
    role: "Yogurt soup",
    facts: [
      ["Origin", "Georgia"],
      ["Made with", "Matsoni, rice, fried onion, dried mint"],
      ["Served", "Hot or warm"],
    ],
    why: ["Tangy yogurt and sweet onion", "Creamy, with soft rice", "A rare hot yogurt soup"],
    hand: [
      [80, "Simple, built on good matsoni"],
      [84, "Dried mint and onion"],
      [90, "Mild and gentle"],
    ],
  },
  "french-onion-soup": {
    family: "soup",
    role: "Gratinéed onion soup",
    facts: [
      ["Origin", "France"],
      ["Made with", "Caramelized onions, beef stock, bread, Gruyère"],
      ["Served", "Bubbling from the broiler"],
    ],
    why: ["Sweet onions in beefy stock", "Soaked crouton, stringy cheese", "A bistro classic"],
    hand: [
      [94, "Onions cooked to deep caramel"],
      [88, "Toasted cheese and onion"],
      [95, "Hearty and hot"],
    ],
  },
  ramen: {
    family: "noodleBowl",
    role: "Wheat noodle soup",
    facts: [
      ["Origin", "Japan, from Chinese noodle soups"],
      ["Made with", "Alkaline wheat noodles, broth, tare, pork, egg"],
      ["Served", "Hot, slurped quickly"],
    ],
    why: ["Rich, savory broth", "Springy alkaline noodles", "Endless regional styles"],
    hand: [
      [96, "Bones or tare simmered deep"],
      [88, "Pork, soy and sesame"],
      [93, "Egg, pork and nori"],
    ],
  },
  borscht: {
    family: "soup",
    role: "Beet soup",
    facts: [
      ["Origin", "Ukraine"],
      ["Made with", "Beets, cabbage, potato, dill, sour cream"],
      ["Served", "Hot, with a dollop of sour cream"],
    ],
    why: ["Earthy and sweet-sour", "Thin broth, soft vegetables", "A vivid magenta classic"],
    hand: [
      [86, "Beets and stock cooked together"],
      [78, "Dill and vinegar"],
      [90, "Warm and filling"],
    ],
  },
  laksa: {
    family: "noodleBowl",
    role: "Curry noodle soup",
    facts: [
      ["Origin", "Malaysia and Singapore"],
      ["Made with", "Coconut curry broth, noodles, tofu puffs, shrimp"],
      ["Served", "Hot, with sambal and lime"],
    ],
    why: ["Spicy coconut curry", "Soft noodles, spongy tofu", "Peranakan fusion"],
    hand: [
      [95, "Rich, spiced coconut base"],
      [93, "Lemongrass and shrimp paste"],
      [90, "Tofu puffs, shrimp and bean sprouts"],
    ],
  },
  "tortilla-soup": {
    family: "soup",
    role: "Chile tomato soup",
    facts: [
      ["Origin", "Central Mexico"],
      ["Made with", "Tomato and dried chile broth, fried tortilla strips, avocado"],
      ["Served", "Hot, with crema and lime"],
    ],
    why: [
      "Smoky dried chile",
      "Crunchy strips that soften",
      "Tortilla strips stand in for noodles",
    ],
    hand: [
      [84, "Toasted chiles in tomato broth"],
      [86, "Chile and epazote"],
      [87, "Warm, with cool toppings"],
    ],
  },
  mchadi: {
    family: "cornmeal",
    role: "Corn cake",
    facts: [
      ["Origin", "Georgia"],
      ["Made with", "Cornmeal, water, salt"],
      ["Served", "Warm, with cheese and lobio"],
    ],
    why: ["Plain corn flavor", "Crisp outside, crumbly inside", "A simple everyday bread"],
    hand: [
      [90, "Built to go with lobio and cheese"],
      [80, "Warm and plain"],
      [66, "Three ingredients, quick to shape"],
    ],
  },
  ghomi: {
    family: "cornmeal",
    role: "Cornmeal porridge",
    facts: [
      ["Origin", "Samegrelo, western Georgia"],
      ["Made with", "Coarse cornmeal and corn flour"],
      ["Served", "Hot, with sulguni and walnut sauce"],
    ],
    why: ["Mild corn with salty cheese", "Smooth and stiff", "A Megrelian cornerstone"],
    hand: [
      [92, "Carries cheese, walnut and sauces"],
      [88, "Warm and filling"],
      [76, "Constant stirring to stay smooth"],
    ],
  },
  jonjoli: {
    family: "pickle",
    role: "Pickled blossom",
    facts: [
      ["Origin", "Georgia"],
      ["Made with", "Bladdernut flower buds, brine, onion"],
      ["Served", "Cold, dressed with oil and onion"],
    ],
    why: ["Sharp and grassy", "Snappy stems and buds", "A flower few cuisines pickle"],
    hand: [
      [90, "Sour snap"],
      [92, "Cuts through grills and rich food"],
      [72, "Mostly time in brine"],
    ],
  },
  elote: {
    family: "vegSide",
    role: "Grilled corn",
    facts: [
      ["Origin", "Mexico"],
      ["Made with", "Corn, mayonnaise or crema, cotija, chili, lime"],
      ["Served", "On the cob, from street carts"],
    ],
    why: [
      "Smoky corn, tangy cheese and chili",
      "Juicy kernels with charred spots",
      "A bold street dressing",
    ],
    hand: [
      [82, "Sweet corn and lime"],
      [80, "A snack in its own right"],
      [92, "Creamy, salty, sour and hot"],
    ],
  },
  "french-fries": {
    family: "friedSide",
    role: "Fried potatoes",
    facts: [
      ["Origin", "Belgium or France, still disputed"],
      ["Made with", "Potatoes, oil, salt"],
      ["Served", "Hot, with sauces"],
    ],
    why: ["Salty potato", "Crisp shell, fluffy core", "Found everywhere"],
    hand: [
      [93, "Twice-fried crunch"],
      [95, "Goes with almost anything"],
      [90, "A cone or a carton"],
    ],
  },
  kimchi: {
    family: "pickle",
    role: "Fermented vegetables",
    facts: [
      ["Origin", "Korea"],
      ["Made with", "Napa cabbage, chili flakes, garlic, fish sauce"],
      ["Served", "Cold, at nearly every meal"],
    ],
    why: ["Sour, spicy and funky", "Crunchy cabbage", "A deep fermentation tradition"],
    hand: [
      [92, "Lively lactic tang"],
      [94, "Lifts rice, stews and grills"],
      [88, "Salted, seasoned, fermented"],
    ],
  },
  elarji: {
    family: "cornmeal",
    role: "Cheese cornmeal",
    facts: [
      ["Origin", "Samegrelo, western Georgia"],
      ["Made with", "Cornmeal, sulguni"],
      ["Served", "Hot, with walnut sauce"],
    ],
    why: ["Corn and salty sulguni", "Long elastic strands", "Uniquely stretchy"],
    hand: [
      [88, "Made for dipping in bazhe"],
      [93, "Hot, cheesy and filling"],
      [86, "Beaten until the cheese stretches"],
    ],
  },
  "garlic-naan": {
    family: "bread",
    role: "Tandoor flatbread",
    facts: [
      ["Origin", "Indian subcontinent"],
      ["Made with", "Leavened wheat dough, garlic, butter"],
      ["Baked", "On the wall of a tandoor"],
    ],
    why: ["Garlic butter", "Blistered and chewy", "A familiar curry-house bread"],
    hand: [
      [92, "Charred blisters from the tandoor"],
      [94, "Scoops curry and dal"],
      [80, "Tears easily, but buttery"],
    ],
  },
  "patatas-bravas": {
    family: "friedSide",
    role: "Fried potato tapa",
    facts: [
      ["Origin", "Madrid, Spain"],
      ["Made with", "Potatoes, spicy brava sauce, aioli"],
      ["Served", "As a shared tapa"],
    ],
    why: ["Smoky paprika heat", "Crunchy cubes, soft centers", "A tapas bar standard"],
    hand: [
      [86, "Crisp cubes"],
      [88, "Sits beside any tapa"],
      [70, "A toothpick dish, not a walking one"],
    ],
  },
  tabbouleh: {
    family: "vegSide",
    role: "Herb salad",
    facts: [
      ["Origin", "Lebanon and Syria"],
      ["Made with", "Parsley, bulgur, tomato, mint, lemon, olive oil"],
      ["Served", "Cold, among the mezze"],
    ],
    why: ["Lemon and parsley", "Fine chop, light grains", "An herb-first salad"],
    hand: [
      [96, "Mostly fresh parsley"],
      [86, "Cuts rich mezze and grills"],
      [82, "Lemon and oil in step"],
    ],
  },
  "onion-rings": {
    family: "friedSide",
    role: "Battered onion",
    facts: [
      ["Made with", "Onion slices, batter or breadcrumbs"],
      ["Cooked", "Deep-fried until golden"],
      ["Served", "Hot, beside burgers"],
    ],
    why: ["Sweet onion, salty crust", "Crunchy shell, soft ribbon", "A diner standard"],
    hand: [
      [85, "Shatters when fried well"],
      [82, "Burgers and grills"],
      [80, "Finger food, if messy"],
    ],
  },
  "fried-plantains": {
    family: "friedSide",
    role: "Fried plantain",
    facts: [
      ["Region", "West Africa, the Caribbean and Latin America"],
      ["Made with", "Ripe plantains, oil, salt"],
      ["Served", "Beside rice and beans"],
    ],
    why: ["Caramelized sweetness", "Soft and sticky edges", "A sweet-savory side"],
    hand: [
      [80, "Caramel edges; can turn oily"],
      [90, "Balances beans, rice and spice"],
      [78, "Easy, if a little sticky"],
    ],
  },
  khinkali: {
    family: "dumpling",
    role: "Soup dumpling",
    facts: [
      ["Origin", "Georgian mountain regions"],
      ["Made with", "Minced beef and pork, onion, herbs, pepper"],
      ["Served", "Hot, by the dozen, with black pepper"],
    ],
    why: [
      "Peppery broth and spiced meat",
      "Thin dough, juicy center",
      "The topknot-and-sip ritual",
    ],
    hand: [
      [97, "Juicy meat that makes its own broth"],
      [96, "Many pleats twisted into one knot"],
      [98, "Ordered by the dozen, eaten together"],
    ],
  },
  "adjarian-khachapuri": {
    family: "cheeseBread",
    role: "Cheese boat",
    facts: [
      ["Origin", "Adjara, Georgia"],
      ["Made with", "Yeast dough, sulguni and imeruli cheese, egg, butter"],
      ["Served", "Hot, stirred at the table"],
    ],
    why: ["Salty cheese, butter and yolk", "Crisp rim, molten center", "The boat shape is iconic"],
    hand: [
      [94, "Golden, crisp-edged boat"],
      [97, "Cheese, egg and butter pool"],
      [82, "Usually one per person"],
    ],
  },
  "imeretian-khachapuri": {
    family: "cheeseBread",
    role: "Cheese bread",
    facts: [
      ["Origin", "Imereti, Georgia"],
      ["Made with", "Yeast or matsoni dough, imeruli cheese"],
      ["Served", "In wedges, at nearly every feast"],
    ],
    why: ["Tangy, salty imeruli cheese", "Soft dough, even layer", "The everyday khachapuri"],
    hand: [
      [88, "Even, soft crust"],
      [92, "Cheese from edge to edge"],
      [96, "Cut into wedges for the table"],
    ],
  },
  shkmeruli: {
    family: "skillet",
    role: "Garlic-sauced chicken",
    facts: [
      ["Origin", "Racha, Georgia"],
      ["Made with", "Fried chicken, garlic, milk or cream"],
      ["Served", "Sizzling in a clay or iron pan"],
    ],
    why: ["Bold garlic cream", "Crisp skin in rich sauce", "Garlic at full volume"],
    hand: [
      [90, "Golden skin before the sauce"],
      [92, "Rich and warming"],
      [94, "Begs for shoti bread"],
    ],
  },
  mtsvadi: {
    family: "grill",
    role: "Grilled skewers",
    facts: [
      ["Origin", "Georgia"],
      ["Made with", "Pork or veal, onion, pomegranate juice"],
      ["Cooked", "Over grapevine embers"],
    ],
    why: ["Smoky meat and raw onion", "Charred edges, juicy center", "Simple and ingredient-led"],
    hand: [
      [95, "Vine-ember smoke"],
      [90, "Juicy when cooked by eye"],
      [86, "Onion, tkemali and bread"],
    ],
  },
  lobio: {
    family: "stew",
    role: "Bean stew",
    facts: [
      ["Origin", "Georgia"],
      ["Made with", "Red kidney beans, onion, coriander, spices"],
      ["Served", "Hot in a clay pot, with mchadi"],
    ],
    why: ["Earthy beans and herbs", "Soft, partly mashed", "A humble everyday dish"],
    hand: [
      [80, "Beans, spice and slow cooking"],
      [76, "Can lack acidity"],
      [92, "Hearty and warming"],
    ],
  },
  chakapuli: {
    family: "stew",
    role: "Tarragon stew",
    facts: [
      ["Origin", "Georgia"],
      ["Made with", "Lamb or veal, tarragon, green sour plums, herbs"],
      ["Tradition", "A spring dish for the Easter table"],
    ],
    why: ["Tarragon and sour plum", "Tender meat in a thin broth", "Herb-heavy and unique"],
    hand: [
      [86, "Meat and herbs simmered together"],
      [94, "Sour plums against rich lamb"],
      [84, "Bright more than heavy"],
    ],
  },
  ojakhuri: {
    family: "skillet",
    role: "Pork and potato fry",
    facts: [
      ["Origin", "Georgia"],
      ["Made with", "Pork, potatoes, onion, spices"],
      ["Name", "Means family-style"],
    ],
    why: ["Browned pork and spices", "Crisp potatoes, juicy meat", "A homestyle classic"],
    hand: [
      [88, "Browned potatoes and pork"],
      [91, "Family-table comfort"],
      [80, "A meal on its own"],
    ],
  },
  "margherita-pizza": {
    family: "flatbread",
    role: "Neapolitan pizza",
    facts: [
      ["Origin", "Naples, Italy"],
      ["Made with", "Dough, tomato, mozzarella, basil, olive oil"],
      ["Baked", "In a wood-fired oven"],
    ],
    why: ["Sweet tomato, milky cheese", "Puffy, charred rim", "Copied everywhere"],
    hand: [
      [96, "Leopard-spotted crust"],
      [90, "Restraint: three toppings"],
      [90, "Sliced and shared"],
    ],
  },
  "tacos-al-pastor": {
    family: "handheld",
    role: "Street taco",
    facts: [
      ["Origin", "Central Mexico"],
      ["Made with", "Spit-roasted pork, achiote, pineapple, corn tortillas"],
      ["Roots", "Shawarma brought by Lebanese immigrants"],
    ],
    why: [
      "Chile-marinated pork and pineapple",
      "Crisp edges on a soft tortilla",
      "A Lebanese-Mexican hybrid",
    ],
    hand: [
      [94, "Pork, pineapple, onion, cilantro"],
      [92, "Two bites, one hand"],
      [90, "Salsa verde or roja"],
    ],
  },
  "pad-thai": {
    family: "wok",
    role: "Stir-fried noodles",
    facts: [
      ["Origin", "Thailand"],
      ["Made with", "Rice noodles, tamarind, fish sauce, peanuts, bean sprouts"],
      ["Served", "With lime and chili flakes"],
    ],
    why: [
      "Sweet, sour and salty",
      "Chewy noodles, crunchy peanuts",
      "Thailand's best-known noodle dish",
    ],
    hand: [
      [86, "A quick, hot toss"],
      [92, "Tamarind and palm sugar"],
      [86, "Easygoing and filling"],
    ],
  },
  "chicken-shawarma": {
    family: "handheld",
    role: "Spit-roast wrap",
    facts: [
      ["Origin", "The Levant"],
      ["Made with", "Spiced chicken, garlic toum, pickles, flatbread"],
      ["Cooked", "On a vertical rotisserie"],
    ],
    why: ["Spiced chicken and garlic", "Crisp shavings, soft wrap", "A widely copied wrap"],
    hand: [
      [88, "Meat, pickles and toum"],
      [94, "Rolled tight for walking"],
      [90, "Punchy garlic toum"],
    ],
  },
  paella: {
    family: "riceDish",
    role: "Pan rice",
    facts: [
      ["Origin", "Valencia, Spain"],
      ["Made with", "Short-grain rice, saffron, chicken, rabbit, green beans"],
      ["Cooked", "In a wide, shallow pan"],
    ],
    why: ["Saffron and smoky stock", "Separate grains, crisp socarrat", "The iconic wide-pan rice"],
    hand: [
      [93, "Fire control for the socarrat"],
      [90, "Saffron and wood smoke"],
      [96, "Eaten from the pan together"],
    ],
  },
  biryani: {
    family: "riceDish",
    role: "Layered rice",
    facts: [
      ["Origin", "South Asia, with Persian roots"],
      ["Made with", "Basmati rice, meat, saffron, fried onion, whole spices"],
      ["Cooked", "Sealed and steamed, dum style"],
    ],
    why: ["Layered spice and meat", "Long, separate grains", "Many regional schools"],
    hand: [
      [94, "Layering and dum steaming"],
      [97, "Saffron, rose water and whole spice"],
      [92, "Celebration platters"],
    ],
  },
  risotto: {
    family: "riceDish",
    role: "Creamy rice",
    facts: [
      ["Origin", "Northern Italy"],
      ["Made with", "Carnaroli or arborio rice, stock, mushrooms, butter"],
      ["Technique", "Stirred with stock added ladle by ladle"],
    ],
    why: ["Mushroom and stock", "Creamy, al dente grains", "A classic, widely made"],
    hand: [
      [88, "Constant stirring and timing"],
      [84, "Earthy mushrooms"],
      [70, "Served plate by plate"],
    ],
  },
  "banh-mi": {
    family: "handheld",
    role: "Filled baguette",
    facts: [
      ["Origin", "Vietnam"],
      ["Made with", "Baguette, pâté, pork, pickled carrot and daikon, cilantro"],
      ["Roots", "French bread, Vietnamese fillings"],
    ],
    why: [
      "Savory meat, bright pickles",
      "Shattering crust, airy crumb",
      "Franco-Vietnamese fusion",
    ],
    hand: [
      [95, "Rich, sour, fresh and spicy layers"],
      [92, "Wrapped in paper"],
      [84, "Mayonnaise and soy seasoning"],
    ],
  },
  "jollof-rice": {
    family: "riceDish",
    role: "Tomato rice",
    facts: [
      ["Origin", "West Africa"],
      ["Made with", "Rice, tomato, peppers, onion, stock"],
      ["Name", "From the old Wolof empire of Jolof"],
    ],
    why: ["Tomato and pepper heat", "Grains can turn soft", "Fiercely debated regional styles"],
    hand: [
      [84, "Steamed in its own sauce"],
      [86, "Smoky party-pot notes"],
      [92, "The party pot"],
    ],
  },
  cheeseburger: {
    family: "handheld",
    role: "Burger",
    facts: [
      ["Origin", "United States"],
      ["Made with", "Beef patty, cheese, bun, pickles, onion"],
      ["Served", "Hot, with fries"],
    ],
    why: ["Beefy and salty", "Soft bun, juicy patty", "A global fast-food staple"],
    hand: [
      [88, "Patty, cheese and pickle in balance"],
      [86, "Held in two hands"],
      [82, "Ketchup and mustard"],
    ],
  },
  pierogi: {
    family: "dumpling",
    role: "Boiled dumpling",
    facts: [
      ["Origin", "Poland"],
      ["Made with", "Potato, sauerkraut or meat fillings, soft dough"],
      ["Served", "Boiled, then fried with onion"],
    ],
    why: ["Mild potato, buttery onion", "Soft dough, crimped edge", "A familiar Polish staple"],
    hand: [
      [82, "Mild potato or tangy sauerkraut"],
      [86, "Rolled, filled and crimped"],
      [84, "Plated by the dozen"],
    ],
  },
  "tofu-stir-fry": {
    family: "wok",
    role: "Vegetable stir-fry",
    facts: [
      ["Region", "East and Southeast Asia"],
      ["Made with", "Tofu, ginger, garlic, greens, soy"],
      ["Cooked", "Fast, in a hot wok"],
    ],
    why: ["Gentle ginger and soy", "Soft tofu, crisp greens", "A generic home dish"],
    hand: [
      [70, "Often steamed more than seared"],
      [74, "Mild; wants more punch"],
      [74, "Light and simple"],
    ],
  },
  satsivi: {
    family: "stew",
    role: "Walnut-sauced chicken",
    facts: [
      ["Origin", "Georgia"],
      ["Made with", "Chicken or turkey, walnuts, garlic, blue fenugreek"],
      ["Tradition", "Served cold on the New Year table"],
    ],
    why: ["Spiced walnut richness", "Tender meat, thick sauce", "A cold walnut sauce is unusual"],
    hand: [
      [94, "Walnut, garlic and warm spice"],
      [88, "Vinegar lifts the richness"],
      [80, "Rich, but served cold"],
    ],
  },
  "ragu-tagliatelle": {
    family: "noodlePlate",
    role: "Pasta with meat sauce",
    facts: [
      ["Origin", "Bologna, Italy"],
      ["Made with", "Egg tagliatelle, beef and pork ragù, a little tomato"],
      ["Cooked", "Sauce simmered for hours"],
    ],
    why: ["Slow-cooked meat sauce", "Silky egg ribbons", "The Bolognese classic"],
    hand: [
      [94, "Hours-long ragù"],
      [90, "Hand-rolled egg pasta"],
      [94, "Sunday-lunch comfort"],
    ],
  },
  kubdari: {
    family: "filledBake",
    role: "Meat pie",
    facts: [
      ["Origin", "Svaneti, Georgia"],
      ["Made with", "Hand-cut beef and pork, Svan salt, cumin, chili"],
      ["Served", "Hot, cut in wedges"],
    ],
    why: ["Cumin, chili and Svan salt", "Juicy filling, crisp crust", "Distinctly Svan"],
    hand: [
      [96, "Juicy hand-cut meat"],
      [88, "Thin, sealed crust"],
      [84, "Wedges travel well"],
    ],
  },
  lobiani: {
    family: "filledBake",
    role: "Bean bread",
    facts: [
      ["Origin", "Georgia"],
      ["Made with", "Mashed kidney beans, onion, spices, dough"],
      ["Tradition", "Baked on Barbaroba, Saint Barbara's Day"],
    ],
    why: ["Peppery, savory beans", "Soft bread, dense filling", "Georgia's bean pie"],
    hand: [
      [88, "Spiced bean mash"],
      [84, "Soft, golden crust"],
      [90, "Travels well, good cold"],
    ],
  },
  "chicken-tikka-masala": {
    family: "stew",
    role: "Creamy curry",
    facts: [
      ["Origin", "Disputed between Britain and India"],
      ["Made with", "Tandoor chicken, tomato, cream, garam masala"],
      ["Served", "With rice or naan"],
    ],
    why: [
      "Smoky chicken, creamy tomato",
      "Tender pieces in velvety sauce",
      "A curry-house invention",
    ],
    hand: [
      [86, "Tandoor char in a rich sauce"],
      [84, "Sweet, creamy, mild heat"],
      [94, "Gentle and comforting"],
    ],
  },
  sushi: {
    family: "seafood",
    role: "Sushi",
    facts: [
      ["Origin", "Japan"],
      ["Made with", "Vinegared rice, raw fish, nori, wasabi"],
      ["Served", "By the piece, with soy and ginger"],
    ],
    why: ["Clean fish and seasoned rice", "Loose rice, silky fish", "A craft tradition of its own"],
    hand: [
      [96, "Depends on pristine fish"],
      [98, "Years to master rice and knife"],
      [92, "Vinegar, fish and wasabi"],
    ],
  },
  "nasi-goreng": {
    family: "wok",
    role: "Fried rice",
    facts: [
      ["Origin", "Indonesia"],
      ["Made with", "Rice, sweet soy sauce, shallots, chili, shrimp paste"],
      ["Served", "With prawn crackers and pickles"],
    ],
    why: [
      "Sweet soy and chili",
      "Smoky, slightly sticky grains",
      "Indonesia's national fried rice",
    ],
    hand: [
      [90, "Smoky wok breath"],
      [86, "Sweet soy against chili"],
      [88, "Late-night comfort"],
    ],
  },
};
