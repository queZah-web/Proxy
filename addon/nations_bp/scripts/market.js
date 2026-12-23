// Prices. What you can sell is always worth less than what you can buy, and
// nothing in BUY can be crafted into something that sells for more.
/** [item, Arabic name, price each] @type {[string, string, number][]} */
export const SELL = [
  ["wheat", "قمح", 2], ["carrot", "جزر", 2], ["potato", "بطاطا", 2], ["beetroot", "شوندر", 2], ["pumpkin", "قرع", 5], ["sugar_cane", "قصب سكر", 1],
  ["leather", "جلد", 6], ["white_wool", "صوف أبيض", 3], ["bone", "عظم", 2], ["gunpowder", "بارود", 6], ["string", "خيط", 2], ["cod", "سمك", 5], ["salmon", "سلمون", 6],
  ["coal", "فحم", 3], ["raw_copper", "نحاس خام", 2], ["raw_iron", "حديد خام", 9], ["iron_ingot", "حديد", 10], ["raw_gold", "ذهب خام", 14], ["gold_ingot", "ذهب", 15],
  ["redstone", "ردستون", 2], ["lapis_lazuli", "لازورد", 3], ["quartz", "كوارتز", 3], ["emerald", "زمرد", 25], ["diamond", "ألماس", 120], ["ancient_debris", "حطام أثري", 400],
];
/** [item, Arabic name, amount, price] @type {[string, string, number, number][]} */
export const BUY = [
  ["cooked_beef", "ستيك", 16, 80], ["bread", "خبز", 16, 110], ["golden_carrot", "جزر ذهبي", 8, 160], ["golden_apple", "تفاحة ذهبية", 1, 250],
  ["ender_pearl", "لؤلؤة إندر", 4, 200], ["arrow", "سهام", 32, 100], ["experience_bottle", "قناني خبرة", 16, 320], ["torch", "مشاعل", 32, 60],
  ["oak_log", "خشب بلوط", 32, 120], ["stone_bricks", "طابوق حجري", 64, 120], ["white_concrete", "خرسانة بيضاء", 64, 200], ["glass", "زجاج", 32, 100], ["sea_lantern", "فانوس بحري", 8, 160],
  ["scaffolding", "سقالات", 32, 90], ["tnt", "تي ان تي", 4, 300], ["undyed_shulker_box", "صندوق شولكر", 1, 2500], ["elytra", "إليترا", 1, 12000], ["totem_of_undying", "طوطم", 1, 3500],
];
