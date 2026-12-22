// Editorial notes for the collection's breakfast and dessert cards, keyed by slug. Each names the
// card's family, its facts, the reasons behind its imported flavor, texture and originality grades,
// and Auction's own grades for the family's specialist axes.
import type { FoodEntryNotes } from "./foodFamilies";

export const FOOD_SWEET_NOTES: Readonly<Record<string, FoodEntryNotes>> = {
  chirbuli: {
    family: "egg",
    role: "Egg and walnut skillet",
    facts: [
      ["Origin", "Georgia"],
      ["Made with", "Eggs, tomato, onion, ground walnuts, herbs"],
      ["Served", "In the pan, for breakfast"],
    ],
    why: ["Tomato, walnut and herbs", "Soft eggs in a thick sauce", "Walnut makes it singular"],
    hand: [
      [86, "Eggs set gently in the sauce"],
      [92, "Tomato and ground walnut"],
      [88, "A filling, savory start"],
    ],
  },
  machkati: {
    family: "griddle",
    role: "Small pancake",
    facts: [
      ["Origin", "Georgia"],
      ["Style", "Small, thick, fluffy rounds"],
      ["Served", "Warm, with fruit preserves or honey"],
    ],
    why: ["Mild, lightly tangy batter", "Fluffy and thick", "A homestyle Georgian pancake"],
    hand: [
      [84, "Thick batter that rises well"],
      [86, "Preserves and honey"],
      [88, "A sweet family breakfast"],
    ],
  },
  menemen: {
    family: "egg",
    role: "Scrambled egg skillet",
    facts: [
      ["Origin", "Turkey"],
      ["Made with", "Eggs, tomatoes, green peppers, butter or olive oil"],
      ["Served", "In the pan, with bread"],
    ],
    why: ["Buttery tomato and pepper", "Soft, loose curds", "A Turkish breakfast staple"],
    hand: [
      [86, "Soft, barely set"],
      [88, "Juicy tomato and pepper"],
      [92, "Shared from the pan"],
    ],
  },
  croissant: {
    family: "morningPastry",
    role: "Laminated pastry",
    facts: [
      ["Origin", "France, from the Viennese kipferl"],
      ["Made with", "Laminated yeast dough, butter"],
      ["Served", "Warm, with coffee"],
    ],
    why: ["Rich and buttery", "Shattering, honeycomb layers", "A pinnacle of lamination"],
    hand: [
      [96, "Deep golden, crisp shell"],
      [94, "The café breakfast"],
      [88, "Flaky crumbs everywhere"],
    ],
  },
  "full-english": {
    family: "breakfastPlate",
    role: "Fry-up",
    facts: [
      ["Origin", "England"],
      ["Made with", "Eggs, bacon, sausage, beans, tomato, mushrooms, toast"],
      ["Served", "On one big plate"],
    ],
    why: ["Salty, savory mix", "Varied, often greasy", "A British institution"],
    hand: [
      [96, "Lasts until dinner"],
      [72, "Heavy, little freshness"],
      [88, "A weekend ritual"],
    ],
  },
  pancakes: {
    family: "griddle",
    role: "Pancake stack",
    facts: [
      ["Style", "North American"],
      ["Made with", "Flour, eggs, milk, baking powder"],
      ["Served", "Stacked, with butter and maple syrup"],
    ],
    why: ["Butter and maple", "Soft and fluffy", "A diner staple"],
    hand: [
      [84, "Light, quick batter"],
      [88, "Maple and butter"],
      [92, "A weekend classic"],
    ],
  },
  waffles: {
    family: "griddle",
    role: "Waffle",
    facts: [
      ["Origin", "Belgium and the Low Countries"],
      ["Made with", "Batter or yeasted dough"],
      ["Cooked", "In a hot patterned iron"],
    ],
    why: ["Malty, buttery batter", "Crisp pockets, soft inside", "A distinctive grid"],
    hand: [
      [88, "Yeasted batter, deep color"],
      [90, "Pockets hold syrup and fruit"],
      [86, "A treat-like breakfast"],
    ],
  },
  granola: {
    family: "porridge",
    role: "Toasted cereal",
    facts: [
      ["Origin", "United States"],
      ["Made with", "Oats, nuts, seeds, honey, oil"],
      ["Served", "With yogurt or milk"],
    ],
    why: ["Toasty, lightly sweet", "Clustered crunch", "Packaged everywhere"],
    hand: [
      [64, "Cold and quick"],
      [80, "Fruit and yogurt"],
      [84, "A fast weekday option"],
    ],
  },
  "eggs-benedict": {
    family: "egg",
    role: "Poached egg brunch",
    facts: [
      ["Origin", "New York"],
      ["Made with", "English muffin, ham, poached egg, hollandaise"],
      ["Served", "At brunch"],
    ],
    why: ["Rich hollandaise and ham", "Runny yolk, toasted muffin", "A brunch icon"],
    hand: [
      [96, "Precise poaching and emulsion"],
      [95, "Lemony hollandaise"],
      [92, "The classic brunch order"],
    ],
  },
  shakshuka: {
    family: "egg",
    role: "Eggs in sauce",
    facts: [
      ["Origin", "North Africa"],
      ["Made with", "Eggs, tomato, peppers, cumin, paprika"],
      ["Served", "In the pan, with bread"],
    ],
    why: [
      "Spiced tomato and pepper",
      "Silky eggs in a thick sauce",
      "A Maghrebi classic gone global",
    ],
    hand: [
      [88, "Eggs poached in the sauce"],
      [95, "Cumin and sweet pepper"],
      [90, "A shared skillet"],
    ],
  },
  "breakfast-burrito": {
    family: "handheld",
    role: "Breakfast wrap",
    facts: [
      ["Origin", "New Mexico, United States"],
      ["Made with", "Flour tortilla, scrambled eggs, potatoes, beans, chile"],
      ["Served", "Wrapped, to go"],
    ],
    why: ["Eggs, chile and potato", "Soft wrap, can turn mushy", "A Southwestern favorite"],
    hand: [
      [84, "Even fillings help"],
      [96, "Made to eat on the go"],
      [86, "Red or green chile"],
    ],
  },
  congee: {
    family: "porridge",
    role: "Rice porridge",
    facts: [
      ["Origin", "China, eaten across Asia"],
      ["Made with", "Rice simmered in plenty of water or stock"],
      ["Served", "With ginger, scallion and fried dough"],
    ],
    why: ["Mild, savory base", "Silky and soft", "An ancient everyday staple"],
    hand: [
      [94, "Gentle and warming"],
      [82, "Toppings bring the flavor"],
      [84, "A soothing start"],
    ],
  },
  "masala-dosa": {
    family: "griddle",
    role: "Crisp crêpe",
    facts: [
      ["Origin", "South India"],
      ["Made with", "Fermented rice and lentil batter, spiced potato"],
      ["Served", "With sambar and coconut chutney"],
    ],
    why: ["Tangy batter, spiced potato", "Paper-thin and crisp", "Fermented-batter craft"],
    hand: [
      [96, "Fermented and spread paper-thin"],
      [92, "Sambar and chutneys"],
      [90, "A South Indian morning"],
    ],
  },
  "avocado-toast": {
    family: "breakfastPlate",
    role: "Café toast",
    facts: [
      ["Made with", "Toasted sourdough, avocado, lemon, chili flakes"],
      ["Served", "At café brunch"],
    ],
    why: ["Creamy, mild avocado", "Crunchy toast, smooth top", "A café trend"],
    hand: [
      [72, "Light unless topped"],
      [84, "Lemon and chili lift it"],
      [86, "A quick café breakfast"],
    ],
  },
  "french-toast": {
    family: "griddle",
    role: "Custard toast",
    facts: [
      ["Made with", "Bread soaked in egg and milk"],
      ["Cooked", "Fried in butter"],
      ["Also called", "Pain perdu, or lost bread"],
    ],
    why: ["Custard and butter", "Crisp edges, soft center", "Thrift turned treat"],
    hand: [
      [86, "An even soak, no dry center"],
      [90, "Fruit, syrup and sugar"],
      [90, "A treat breakfast"],
    ],
  },
  oatmeal: {
    family: "porridge",
    role: "Oat porridge",
    facts: [
      ["Made with", "Rolled or steel-cut oats, water or milk"],
      ["Served", "Hot, with fruit or cinnamon"],
    ],
    why: ["Plain oats", "Soft, can turn gluey", "An everyday basic"],
    hand: [
      [86, "Warm and gentle"],
      [76, "Needs fruit or spice"],
      [80, "A steady weekday start"],
    ],
  },
  "bagel-and-lox": {
    family: "breakfastPlate",
    role: "Smoked salmon bagel",
    facts: [
      ["Origin", "New York Jewish delis"],
      ["Made with", "Bagel, cream cheese, cured salmon, capers, onion"],
      ["Bagel", "Boiled, then baked"],
    ],
    why: ["Salty salmon, tangy cream cheese", "Chewy ring, silky fish", "A deli icon"],
    hand: [
      [86, "A dense, satisfying bagel"],
      [92, "Capers and onion cut the richness"],
      [90, "A deli breakfast"],
    ],
  },
  "huevos-rancheros": {
    family: "egg",
    role: "Ranch-style eggs",
    facts: [
      ["Origin", "Mexico"],
      ["Made with", "Fried eggs, corn tortillas, tomato-chile salsa, beans"],
      ["Served", "For a late breakfast"],
    ],
    why: ["Punchy salsa", "Soft eggs on softening tortillas", "A rural breakfast classic"],
    hand: [
      [86, "Fried with runny yolks"],
      [92, "Fresh tomato-chile salsa"],
      [88, "A hearty start"],
    ],
  },
  "acai-bowl": {
    family: "porridge",
    role: "Frozen fruit bowl",
    facts: [
      ["Origin", "Brazil"],
      ["Made with", "Frozen açaí pulp, banana, granola"],
      ["Served", "Cold, thick enough for a spoon"],
    ],
    why: ["Berry and cocoa notes", "Thick, icy base", "A global café import"],
    hand: [
      [62, "Cold, not cozy"],
      [88, "Fruit and crunchy granola"],
      [84, "A bright summer breakfast"],
    ],
  },
  simit: {
    family: "bread",
    role: "Sesame bread ring",
    facts: [
      ["Origin", "Turkey"],
      ["Made with", "Dough dipped in grape molasses, sesame seeds"],
      ["Served", "From street carts, with tea"],
    ],
    why: ["Toasty sesame", "Crunchy crust, chewy crumb", "Istanbul's street bread"],
    hand: [
      [90, "Molasses gives a deep crust"],
      [86, "Tea, cheese and olives"],
      [94, "Sold from carts to carry"],
    ],
  },
  "tortilla-espanola": {
    family: "egg",
    role: "Potato omelet",
    facts: [
      ["Origin", "Spain"],
      ["Made with", "Eggs, potatoes, olive oil, often onion"],
      ["Served", "In wedges, warm or cold"],
    ],
    why: ["Sweet potato and egg", "Tender, juicy center", "A Spanish staple"],
    hand: [
      [92, "The flip and a juicy center"],
      [88, "Potato and onion slow-cooked in oil"],
      [82, "Just as good at lunch"],
    ],
  },
  cilbir: {
    family: "egg",
    role: "Poached eggs on yogurt",
    facts: [
      ["Origin", "Turkey"],
      ["Made with", "Poached eggs, garlic yogurt, chili butter"],
      ["Served", "Warm eggs over cool yogurt"],
    ],
    why: ["Garlic yogurt and chili butter", "Silky eggs, cool yogurt", "A hot-and-cold contrast"],
    hand: [
      [94, "Delicate poaching"],
      [95, "Garlic yogurt and spiced butter"],
      [88, "An elegant start"],
    ],
  },
  khabizgina: {
    family: "cheeseBread",
    role: "Potato and cheese bread",
    facts: [
      ["Origin", "Ossetian kitchens in Georgia"],
      ["Made with", "Dough, mashed potato, cheese"],
      ["Served", "Hot, in wedges"],
    ],
    why: ["Savory potato and cheese", "Fluffy filling, thin dough", "An Ossetian specialty"],
    hand: [
      [84, "Thin, buttered crust"],
      [88, "Potato and cheese mash"],
      [88, "Cut in wedges for the table"],
    ],
  },
  poha: {
    family: "porridge",
    role: "Flattened rice",
    facts: [
      ["Origin", "Western and central India"],
      ["Made with", "Flattened rice, turmeric, peanuts, curry leaves, onion"],
      ["Served", "Hot, with lime"],
    ],
    why: ["Lime, turmeric and curry leaf", "Fluffy, light flakes", "A regional Indian breakfast"],
    hand: [
      [84, "Light and warm"],
      [86, "Sev, peanuts and coriander"],
      [90, "Quick and lively"],
    ],
  },
  arepa: {
    family: "handheld",
    role: "Stuffed corn cake",
    facts: [
      ["Origin", "Venezuela and Colombia"],
      ["Made with", "Precooked corn flour, water, salt, fillings"],
      ["Served", "Split and stuffed"],
    ],
    why: ["Toasty corn, melted cheese", "Crisp shell, soft inside", "A pre-Columbian staple"],
    hand: [
      [86, "Endless fillings"],
      [92, "A pocket sandwich"],
      [76, "Guasacaca, or nothing at all"],
    ],
  },
  "huevos-rotos": {
    family: "egg",
    role: "Broken eggs",
    facts: [
      ["Origin", "Spain"],
      ["Made with", "Fried eggs, potatoes, often jamón"],
      ["Served", "Broken over the potatoes at the table"],
    ],
    why: ["Yolk, potato and salt", "Runny yolk over crisp potatoes", "A Madrid tavern classic"],
    hand: [
      [88, "Lacy whites, runny yolks"],
      [90, "Crisp fried potatoes"],
      [76, "More late lunch than breakfast"],
    ],
  },
  tiramisu: {
    family: "custard",
    role: "Layered cream dessert",
    facts: [
      ["Origin", "Northeast Italy"],
      ["Made with", "Ladyfingers, espresso, mascarpone, eggs, cocoa"],
      ["Served", "Chilled, in squares"],
    ],
    why: ["Coffee, cocoa and cream", "Soft layers, creamy mascarpone", "A modern classic"],
    hand: [
      [92, "The soak and set must be precise"],
      [94, "Bitter coffee and cocoa"],
    ],
  },
  churchkhela: {
    family: "confection",
    role: "Grape-coated nut string",
    facts: [
      ["Origin", "Georgia"],
      ["Made with", "Walnuts or hazelnuts, thickened grape juice, flour"],
      ["Tradition", "Made after the grape harvest; a New Year staple"],
    ],
    why: ["Grape must and walnut", "Chewy coat, crunchy nuts", "A unique candle shape"],
    hand: [
      [92, "Threaded, dipped and dried"],
      [88, "Sweetened mostly by grape"],
      [94, "A New Year and gift staple"],
    ],
  },
  pelamushi: {
    family: "custard",
    role: "Grape pudding",
    facts: [
      ["Origin", "Georgia"],
      ["Made with", "Grape juice, flour or cornmeal"],
      ["Tradition", "Made at the grape harvest"],
    ],
    why: ["Pure grape", "Smooth, firm set", "A harvest-season rarity"],
    hand: [
      [76, "Simply thickened juice"],
      [86, "Gentle fruit sweetness"],
    ],
  },
  gozinaki: {
    family: "confection",
    role: "Honey nut brittle",
    facts: [
      ["Origin", "Georgia"],
      ["Made with", "Walnuts, honey"],
      ["Tradition", "A must on the New Year table"],
    ],
    why: ["Honey and toasted walnut", "Crunchy, glossy diamonds", "Georgia's New Year sweet"],
    hand: [
      [86, "Honey cooked to the right stage"],
      [80, "Very sweet, nut-rich"],
      [92, "Cut into diamonds to share"],
    ],
  },
  baklava: {
    family: "pastry",
    role: "Filo pastry",
    facts: [
      ["Origin", "Ottoman kitchens"],
      ["Made with", "Filo, butter, chopped nuts, syrup or honey"],
      ["Tradition", "Made for Bayram and other feasts"],
    ],
    why: ["Butter, nuts and syrup", "Crackling layers", "An Ottoman masterpiece"],
    hand: [
      [96, "Dozens of paper-thin sheets"],
      [82, "Syrup can overwhelm"],
    ],
  },
  churros: {
    family: "friedSweet",
    role: "Fried dough stick",
    facts: [
      ["Origin", "Spain and Portugal"],
      ["Made with", "Flour dough piped through a star nozzle, cinnamon sugar"],
      ["Served", "With thick hot chocolate"],
    ],
    why: ["Cinnamon sugar", "Crisp ridges, soft center", "A common fair treat"],
    hand: [
      [90, "Crisp ridges"],
      [84, "Sugar coat, plain dough"],
      [90, "In a paper cone"],
    ],
  },
  gelato: {
    family: "custard",
    role: "Frozen dessert",
    facts: [
      ["Origin", "Italy"],
      ["Made with", "Milk, sugar, flavorings"],
      ["Churned", "Slowly, with less air than ice cream"],
    ],
    why: ["Intense flavors", "Dense, silky", "A familiar treat"],
    hand: [
      [90, "Dense churn, served a little warmer"],
      [86, "Bright, clean flavors"],
    ],
  },
  mochi: {
    family: "confection",
    role: "Rice cake",
    facts: [
      ["Origin", "Japan"],
      ["Made with", "Pounded glutinous rice, sweet bean paste"],
      ["Tradition", "Pounded for the New Year"],
    ],
    why: ["Subtle rice and bean", "Stretchy, pillowy", "A unique chew"],
    hand: [
      [90, "Pounded to smooth elasticity"],
      [88, "Gently sweet"],
      [86, "Festive gifting"],
    ],
  },
  "creme-brulee": {
    family: "custard",
    role: "Baked custard",
    facts: [
      ["Origin", "France"],
      ["Made with", "Cream, egg yolks, vanilla, sugar"],
      ["Finished", "With a torched sugar crust"],
    ],
    why: ["Vanilla cream, bitter caramel", "Glassy top, silky custard", "The crack is iconic"],
    hand: [
      [94, "Low bake, quick torch"],
      [92, "Caramel bitterness balances"],
    ],
  },
  "apple-pie": {
    family: "pastry",
    role: "Fruit pie",
    facts: [
      ["Roots", "English pies, now an American icon"],
      ["Made with", "Apples, cinnamon, sugar, butter pastry"],
      ["Served", "Warm, often with ice cream"],
    ],
    why: ["Cinnamon apples", "Flaky crust, soft fruit", "A homestyle standard"],
    hand: [
      [84, "Flaky crust, set filling"],
      [84, "Tart apples help"],
    ],
  },
  pavlova: {
    family: "custard",
    role: "Meringue dessert",
    facts: [
      ["Origin", "Australia and New Zealand, disputed"],
      ["Made with", "Meringue, whipped cream, fresh fruit"],
      ["Tradition", "A Christmas dessert down under"],
    ],
    why: ["Sweet meringue, tart fruit", "Crisp shell, marshmallow center", "Named for a ballerina"],
    hand: [
      [92, "Crisp outside, soft inside"],
      [86, "Fruit tempers the sugar"],
    ],
  },
  cheesecake: {
    family: "custard",
    role: "Baked cheesecake",
    facts: [
      ["Style", "New York, baked"],
      ["Made with", "Cream cheese, eggs, sugar, crumb crust"],
      ["Served", "Chilled, in slices"],
    ],
    why: ["Tangy and rich", "Dense, creamy", "Widely loved"],
    hand: [
      [88, "Slow bake, no cracks"],
      [88, "Tang tempers the sugar"],
    ],
  },
  "rice-pudding": {
    family: "custard",
    role: "Milk pudding",
    facts: [
      ["Made with", "Rice, milk, sugar, cinnamon"],
      ["Found as", "Sütlaç, arroz con leche, kheer and more"],
    ],
    why: ["Mild milk and cinnamon", "Soft grains", "An old everyday dessert"],
    hand: [
      [66, "A simple simmer"],
      [80, "Gentle sweetness"],
    ],
  },
  macarons: {
    family: "pastry",
    role: "Almond meringue cookie",
    facts: [
      ["Origin", "France"],
      ["Made with", "Almond flour, egg whites, sugar, filling"],
      ["Served", "In pastel rows"],
    ],
    why: ["Sweet fillings", "Crisp shell, chewy middle", "A pâtisserie showpiece"],
    hand: [
      [95, "Notoriously finicky"],
      [76, "Very sweet"],
    ],
  },
  "chocolate-mousse": {
    family: "custard",
    role: "Mousse",
    facts: [
      ["Origin", "France"],
      ["Made with", "Dark chocolate, eggs, cream"],
      ["Served", "Chilled, in small pots"],
    ],
    why: ["Deep cocoa", "Airy yet rich", "A bistro standard"],
    hand: [
      [88, "Folding keeps the air"],
      [88, "Dark chocolate bitterness"],
    ],
  },
  "panna-cotta": {
    family: "custard",
    role: "Set cream",
    facts: [
      ["Origin", "Piedmont, Italy"],
      ["Made with", "Cream, sugar, gelatin, vanilla"],
      ["Served", "With berry sauce"],
    ],
    why: ["Mild vanilla cream", "A soft wobble", "Simple and familiar"],
    hand: [
      [82, "The right wobble"],
      [82, "Fruit lifts plain cream"],
    ],
  },
  "mango-sticky-rice": {
    family: "fruitDessert",
    role: "Fruit and rice dessert",
    facts: [
      ["Origin", "Thailand"],
      ["Made with", "Glutinous rice, coconut milk, ripe mango, salt"],
      ["Served", "Warm rice, cool mango"],
    ],
    why: ["Salty-sweet coconut, ripe mango", "Chewy rice, soft fruit", "A distinctive pairing"],
    hand: [
      [90, "Peak-season mango"],
      [92, "Salt sharpens the sweetness"],
      [84, "Steamed rice soaked in coconut"],
    ],
  },
  brownie: {
    family: "cake",
    role: "Chocolate bar cake",
    facts: [
      ["Origin", "United States"],
      ["Made with", "Chocolate, butter, sugar, eggs, flour"],
      ["Served", "In squares"],
    ],
    why: ["Deep chocolate", "Fudgy, with a crackly top", "A bake-sale staple"],
    hand: [
      [86, "Pulled out while fudgy"],
      [78, "Often very sweet"],
    ],
  },
  "fruit-salad": {
    family: "fruitDessert",
    role: "Fruit salad",
    facts: [
      ["Made with", "Seasonal fruit, citrus juice"],
      ["Served", "Chilled"],
    ],
    why: ["Only as good as the fruit", "Juicy pieces", "Basic"],
    hand: [
      [95, "Raw and seasonal"],
      [84, "Natural sweetness"],
      [52, "Mostly cutting"],
    ],
  },
  cannoli: {
    family: "pastry",
    role: "Fried pastry tube",
    facts: [
      ["Origin", "Sicily, Italy"],
      ["Made with", "Fried pastry shell, sweetened ricotta"],
      ["Served", "Filled to order"],
    ],
    why: ["Sweet ricotta and citrus", "Crunchy shell, creamy filling", "A Sicilian icon"],
    hand: [
      [90, "Blistered shells, last-minute filling"],
      [86, "Ricotta keeps it fresh"],
    ],
  },
  "lemon-tart": {
    family: "pastry",
    role: "Citrus tart",
    facts: [
      ["Origin", "France"],
      ["Made with", "Lemon curd, sweet shortcrust"],
      ["Served", "Chilled, in slices"],
    ],
    why: ["Sharp lemon", "Silky curd, crisp shell", "A pâtisserie classic"],
    hand: [
      [90, "Blind-baked, even shell"],
      [94, "Sour and sweet in step"],
    ],
  },
  "tres-leches": {
    family: "cake",
    role: "Soaked sponge",
    facts: [
      ["Origin", "Latin America"],
      ["Made with", "Sponge cake, evaporated milk, condensed milk, cream"],
      ["Served", "Chilled, with whipped cream"],
    ],
    why: ["Sweet milk", "Soaked but airy", "A distinctive soaking method"],
    hand: [
      [84, "A sturdy sponge to hold the milk"],
      [80, "Very milky and sweet"],
    ],
  },
  khavitsi: {
    family: "confection",
    role: "Flour halva",
    facts: [
      ["Origin", "Georgia"],
      ["Made with", "Toasted flour, butter, honey"],
      ["Served", "Warm, by the spoonful"],
    ],
    why: ["Nutty toasted flour and honey", "Spoonable, slightly grainy", "Rare outside Georgia"],
    hand: [
      [80, "Toasting without burning"],
      [84, "Honey kept in check"],
      [78, "A family sweet"],
    ],
  },
  profiteroles: {
    family: "pastry",
    role: "Choux pastry",
    facts: [
      ["Origin", "France"],
      ["Made with", "Choux pastry, cream or ice cream, chocolate sauce"],
      ["Served", "Warm sauce, cold filling"],
    ],
    why: ["Chocolate and cream", "Crisp, light puffs", "A classic bistro dessert"],
    hand: [
      [92, "Choux that puffs and holds"],
      [84, "A rich sauce"],
    ],
  },
  kunafa: {
    family: "pastry",
    role: "Cheese pastry",
    facts: [
      ["Origin", "The Levant"],
      ["Made with", "Shredded kataifi dough, soft cheese, syrup, pistachios"],
      ["Served", "Hot, in slices"],
    ],
    why: [
      "Salty cheese, fragrant syrup",
      "Crisp threads, stretchy cheese",
      "Sweet cheese is distinctive",
    ],
    hand: [
      [90, "Even golden threads"],
      [84, "Salty cheese tempers the syrup"],
    ],
  },
  "pastel-de-nata": {
    family: "pastry",
    role: "Custard tart",
    facts: [
      ["Origin", "Lisbon, Portugal"],
      ["Made with", "Puff pastry, egg custard"],
      ["Baked", "In a very hot oven until scorched"],
    ],
    why: ["Caramelized custard", "Crackling pastry, wobbly center", "A monastery recipe"],
    hand: [
      [94, "Laminated cups, blistered tops"],
      [88, "Scorched spots temper the sweetness"],
    ],
  },
  "gulab-jamun": {
    family: "friedSweet",
    role: "Syrup dumpling",
    facts: [
      ["Origin", "Indian subcontinent"],
      ["Made with", "Milk solids, flour, rose and cardamom syrup"],
      ["Tradition", "A sweet for Diwali, Eid and weddings"],
    ],
    why: ["Rose and cardamom", "Spongy and syrup-soaked", "A South Asian classic"],
    hand: [
      [86, "Slow-fried to an even brown"],
      [74, "Very sweet syrup"],
      [70, "Sticky; needs a bowl"],
    ],
  },
};
