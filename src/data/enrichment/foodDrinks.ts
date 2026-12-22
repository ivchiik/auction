// Editorial notes for the collection's drinks, keyed by slug. Each names the drink's family, its
// facts, the reasons behind its imported flavor, texture and originality grades, and Auction's own
// grades for the family's specialist axes.
import type { FoodEntryNotes } from "./foodFamilies";

export const FOOD_DRINK_NOTES: Readonly<Record<string, FoodEntryNotes>> = {
  "tarragon-lemonade": {
    family: "soda",
    role: "Herbal soda",
    facts: [
      ["Origin", "Georgia"],
      ["Made with", "Tarragon syrup, sparkling water"],
      ["Also called", "Tarkhuna"],
    ],
    why: ["Licorice-like tarragon", "Lively fizz", "A unique herbal soda"],
    hand: [
      [92, "Crisp and cold"],
      [94, "Fresh tarragon"],
      [80, "Can run sugary"],
    ],
  },
  "lagidze-water": {
    family: "soda",
    role: "Syrup soda",
    facts: [
      ["Origin", "Georgia"],
      ["Made with", "Fruit or herb syrup, sparkling water"],
      ["Named for", "Mitrofan Lagidze, its creator"],
    ],
    why: ["Fruity syrups", "Lively fizz", "A Tbilisi institution"],
    hand: [
      [92, "Mixed to order, ice-cold"],
      [86, "Fruit and herb syrups"],
      [80, "Syrup-forward"],
    ],
  },
  espresso: {
    family: "coffee",
    role: "Short coffee",
    facts: [
      ["Origin", "Italy"],
      ["Made with", "Finely ground coffee, hot water under pressure"],
      ["Served", "In a small cup"],
    ],
    why: ["Intense, bittersweet", "Syrupy body, fine crema", "The base of café culture"],
    hand: [
      [94, "Roasty, caramel aromas"],
      [92, "Grind, dose and timing"],
      [88, "Long and bittersweet"],
    ],
  },
  cappuccino: {
    family: "coffee",
    role: "Milk coffee",
    facts: [
      ["Origin", "Italy"],
      ["Made with", "Espresso, steamed milk, milk foam"],
      ["Served", "In Italy, mostly before noon"],
    ],
    why: ["Espresso softened by milk", "Velvety microfoam", "A café staple"],
    hand: [
      [88, "Coffee over sweet milk"],
      [92, "Microfoam takes skill"],
      [84, "Soft and short"],
    ],
  },
  "iced-tea": {
    family: "icedTea",
    role: "Iced tea",
    facts: [
      ["Popularized", "United States"],
      ["Made with", "Black tea, ice, lemon, sugar"],
      ["Served", "Tall, over ice"],
    ],
    why: ["Light tea and lemon", "Thin, watery", "An everyday basic"],
    hand: [
      [70, "Faint tea"],
      [74, "Lemon against tannin"],
      [90, "Cold and easy"],
    ],
  },
  "mango-lassi": {
    family: "creamyCooler",
    role: "Yogurt drink",
    facts: [
      ["Origin", "Punjab"],
      ["Made with", "Yogurt, ripe mango, sugar, cardamom"],
      ["Served", "Cold, with spicy food"],
    ],
    why: ["Ripe mango and tangy yogurt", "Thick and smooth", "The best-known sweet lassi"],
    hand: [
      [94, "Tang meets sweetness"],
      [90, "Cools the spice"],
      [92, "Perfect with curry"],
    ],
  },
  "bubble-tea": {
    family: "dessertDrink",
    role: "Tapioca tea",
    facts: [
      ["Origin", "Taiwan"],
      ["Made with", "Black or green tea, milk, tapioca pearls"],
      ["Served", "With a wide straw"],
    ],
    why: ["Milky tea", "Chewy pearls", "A drink you also chew"],
    hand: [
      [74, "Often too sweet"],
      [82, "A playful treat"],
      [84, "Pearls cooked fresh"],
    ],
  },
  "hot-chocolate": {
    family: "dessertDrink",
    role: "Cocoa drink",
    facts: [
      ["Roots", "Mesoamerican cacao drinks"],
      ["Made with", "Chocolate or cocoa, milk, sugar"],
      ["Served", "Hot, sometimes with cream"],
    ],
    why: ["Deep cocoa", "Thick and velvety", "A winter classic"],
    hand: [
      [82, "Rich; can run sweet"],
      [97, "Pure winter comfort"],
      [74, "Simple to make"],
    ],
  },
  "masala-chai": {
    family: "hotTea",
    role: "Spiced milk tea",
    facts: [
      ["Origin", "India"],
      ["Made with", "Black tea, milk, ginger, cardamom, sugar"],
      ["Served", "Hot, from street stalls"],
    ],
    why: ["Spice-laden milky tea", "Creamy body", "A street-stall ritual"],
    hand: [
      [96, "Ginger and cardamom"],
      [90, "Spice, sweetness and tannin"],
      [94, "Warming"],
    ],
  },
  lemonade: {
    family: "juice",
    role: "Citrus cooler",
    facts: [
      ["Made with", "Lemon juice, water, sugar"],
      ["Served", "Cold, over ice"],
    ],
    why: ["Sharp lemon", "Thin and still", "Made everywhere"],
    hand: [
      [92, "Thirst-quenching"],
      [80, "Sugar against acid"],
      [76, "Citrus peel"],
    ],
  },
  "orange-juice": {
    family: "juice",
    role: "Fruit juice",
    facts: [
      ["Made with", "Freshly squeezed oranges"],
      ["Served", "Cold, at breakfast"],
    ],
    why: ["Sweet citrus", "A little pulp", "A breakfast staple"],
    hand: [
      [86, "Bright and cold"],
      [84, "Natural sweet and sour"],
      [82, "Fresh zest"],
    ],
  },
  horchata: {
    family: "creamyCooler",
    role: "Rice drink",
    facts: [
      ["Style", "Mexican, from the Spanish horchata"],
      ["Made with", "Soaked rice, cinnamon, sugar, sometimes milk"],
      ["Served", "Cold, from big glass jars"],
    ],
    why: ["Cinnamon and rice", "Silky, creamy body", "A distinctive grain drink"],
    hand: [
      [86, "Cinnamon tempers the sweetness"],
      [90, "Cools spicy tacos"],
      [90, "Born for street food"],
    ],
  },
  ayran: {
    family: "creamyCooler",
    role: "Salted yogurt drink",
    facts: [
      ["Origin", "Turkey"],
      ["Made with", "Yogurt, water, salt"],
      ["Served", "Cold, with kebabs"],
    ],
    why: ["Salty and tangy", "Thin and frothy", "Savory, not sweet"],
    hand: [
      [82, "Salt and tang"],
      [92, "Very cooling"],
      [94, "Made for grilled meat"],
    ],
  },
  "matcha-latte": {
    family: "hotTea",
    role: "Green tea latte",
    facts: [
      ["Tea", "Japanese matcha powder"],
      ["Made with", "Whisked matcha, steamed milk"],
      ["Served", "Hot or iced"],
    ],
    why: ["Grassy tea, sweet milk", "Smooth and creamy", "A modern café twist"],
    hand: [
      [84, "Vegetal and sweet"],
      [86, "Bitter tea, soft milk"],
      [84, "Calm and warming"],
    ],
  },
  "coconut-water": {
    family: "juice",
    role: "Tropical water",
    facts: [
      ["Made with", "The clear liquid of young coconuts"],
      ["Served", "Straight from the shell"],
    ],
    why: ["Light, nutty sweetness", "Thin", "Simple"],
    hand: [
      [94, "Light and quenching"],
      [78, "Delicate"],
      [66, "Faint"],
    ],
  },
  "strawberry-shake": {
    family: "dessertDrink",
    role: "Milkshake",
    facts: [
      ["Origin", "United States"],
      ["Made with", "Strawberries, vanilla ice cream, milk"],
      ["Served", "Thick, with a straw"],
    ],
    why: ["Berry and vanilla", "Thick and creamy", "A diner classic"],
    hand: [
      [80, "Sweet; berry tang helps"],
      [88, "A nostalgic treat"],
      [70, "Blender-simple"],
    ],
  },
  "ginger-beer": {
    family: "soda",
    role: "Ginger soda",
    facts: [
      ["Origin", "England"],
      ["Made with", "Ginger, sugar, citrus, carbonated water"],
      ["Served", "Cold, alcohol-free"],
    ],
    why: ["Peppery ginger", "Sharp bubbles", "A bold soft drink"],
    hand: [
      [88, "A crisp bite"],
      [90, "Fresh ginger heat"],
      [84, "Spice offsets the sugar"],
    ],
  },
  "mint-tea": {
    family: "hotTea",
    role: "Herbal tea",
    facts: [
      ["Made with", "Fresh mint leaves, hot water"],
      ["Served", "Hot, often in glasses"],
    ],
    why: ["Mild mint", "Thin", "A simple infusion"],
    hand: [
      [90, "Fresh mint steam"],
      [72, "Plain unless sweetened"],
      [84, "Gentle after a meal"],
    ],
  },
  "watermelon-juice": {
    family: "juice",
    role: "Fruit juice",
    facts: [
      ["Made with", "Fresh watermelon"],
      ["Served", "Over crushed ice"],
    ],
    why: ["Sweet, light melon", "Thin and pulpy", "A summer staple"],
    hand: [
      [96, "Mostly water, very cold"],
      [80, "Sweet; lime helps"],
      [74, "Soft melon"],
    ],
  },
  "cold-brew": {
    family: "coffee",
    role: "Cold coffee",
    facts: [
      ["Made with", "Coarse coffee steeped in cold water for many hours"],
      ["Served", "Over ice"],
    ],
    why: ["Smooth, low bitterness", "Round body", "A modern café staple"],
    hand: [
      [76, "Muted, chocolatey"],
      [78, "Time does the work"],
      [82, "Smooth and mellow"],
    ],
  },
  "peach-iced-tea": {
    family: "icedTea",
    role: "Fruit iced tea",
    facts: [
      ["Made with", "Black tea, peach, sugar"],
      ["Served", "Over ice"],
    ],
    why: ["Ripe peach and tea", "Light body", "A familiar bottled flavor"],
    hand: [
      [82, "Peach scent"],
      [76, "Can be sugary"],
      [88, "Cold and fruity"],
    ],
  },
  "hibiscus-tea": {
    family: "icedTea",
    role: "Flower infusion",
    facts: [
      ["Known as", "Karkadé, bissap or agua de jamaica"],
      ["Made with", "Dried hibiscus calyces, sugar"],
      ["Served", "Chilled or hot"],
    ],
    why: ["Tart, cranberry-like", "Light body", "A striking ruby color"],
    hand: [
      [84, "Floral and fruity"],
      [86, "Tart against sweet"],
      [94, "A bracing chill"],
    ],
  },
  "pear-soda": {
    family: "soda",
    role: "Fruit soda",
    facts: [
      ["Origin", "Georgia"],
      ["Made with", "Pear syrup, sparkling water"],
      ["Look", "Golden yellow"],
    ],
    why: ["Candied pear", "Lively bubbles", "A Georgian soda flavor"],
    hand: [
      [90, "Crisp and cold"],
      [88, "Ripe pear"],
      [78, "Candy-sweet"],
    ],
  },
  "thai-iced-tea": {
    family: "icedTea",
    role: "Milk iced tea",
    facts: [
      ["Origin", "Thailand"],
      ["Made with", "Strong black tea, spices, condensed and evaporated milk"],
      ["Served", "Over ice, vivid orange"],
    ],
    why: ["Strong, sweet and creamy", "Silky", "A vivid color"],
    hand: [
      [86, "Star anise and vanilla notes"],
      [82, "Very sweet"],
      [88, "Icy relief from chili"],
    ],
  },
  "vietnamese-iced-coffee": {
    family: "coffee",
    role: "Condensed milk coffee",
    facts: [
      ["Origin", "Vietnam"],
      ["Made with", "Dark robusta coffee, sweetened condensed milk"],
      ["Brewed", "Through a phin drip filter"],
    ],
    why: ["Bitter roast, sweet milk", "Thick and silky", "A unique slow drip"],
    hand: [
      [90, "Dark, chocolatey roast"],
      [86, "Slow phin drip"],
      [92, "Long and bittersweet"],
    ],
  },
  limeade: {
    family: "juice",
    role: "Citrus cooler",
    facts: [
      ["Made with", "Lime juice, sugar, water"],
      ["Served", "Cold, over ice"],
    ],
    why: ["Sharp, fragrant lime", "Thin and still", "Lemonade's cousin"],
    hand: [
      [92, "Mouth-puckering cool"],
      [78, "Sharp; needs sugar"],
      [86, "Floral lime"],
    ],
  },
};
