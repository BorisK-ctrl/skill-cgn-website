/* Vorlagen für den Wochenplan der Six Week Challenge (/challenge/coach). Startpunkt für den Coach, kein fertiger Plan: Er passt Mengen,
   Unverträglichkeiten und Vorlieben an. Je Tag 5 Plätze: Frühstück, Snack, Mittagessen, Snack, Abendessen. Mengen als Handmaß, damit
   niemand wiegen muss: 1 Handfläche Eiweiß, 1 Faust Beilage, 2 Fäuste Gemüse, 1 Daumen Fett. */
type Week = { breakfast: string[]; lunch: string[]; dinner: string[]; snack: string[] };
const W: Record<string, Week> = {
  Alles: {
    breakfast: ["Skyr mit Haferflocken, Beeren und Nüssen", "Rührei aus 3 Eiern mit Vollkornbrot und Tomate", "Overnight Oats mit Quark und Apfel", "Vollkornbrot mit Hüttenkäse, Putenbrust und Gurke", "Skyr mit Banane und Leinsamen", "Omelett mit Spinat und Feta, dazu Brot", "Porridge mit Proteinpulver und Beeren"],
    lunch: ["Hähnchenbrust mit Reis und Brokkoli", "Rinderhack mit Vollkornnudeln und Tomatensauce", "Lachs mit Kartoffeln und Spinat", "Putenstreifen mit Couscous und Paprika", "Thunfischsalat mit Kichererbsen und Brot", "Hähnchen Bowl mit Reis, Mais und Bohnen", "Rindersteak mit Ofenkartoffeln und Salat"],
    dinner: ["Omelett mit Gemüse und Salat", "Magerquark mit Kartoffeln und Leinöl", "Hähnchenpfanne mit Zucchini und Paprika", "Lachs mit Ofengemüse", "Linsensuppe mit Putenwurst", "Garnelen mit Gemüse aus dem Wok und Reis", "Hüttenkäse mit Tomate, Gurke und Brot"],
    snack: ["Apfel und eine Handvoll Nüsse", "Magerquark mit Beeren", "Proteinshake und Banane", "Gemüsesticks mit Hummus", "2 gekochte Eier", "Skyr pur", "Reiswaffeln mit Hüttenkäse"],
  },
  Vegetarisch: {
    breakfast: ["Skyr mit Haferflocken, Beeren und Nüssen", "Rührei aus 3 Eiern mit Vollkornbrot und Tomate", "Overnight Oats mit Quark und Apfel", "Vollkornbrot mit Hüttenkäse und Gurke", "Skyr mit Banane und Leinsamen", "Omelett mit Spinat und Feta, dazu Brot", "Porridge mit Proteinpulver und Beeren"],
    lunch: ["Tofu mit Reis und Brokkoli", "Linsenbolognese mit Vollkornnudeln", "Halloumi mit Kartoffeln und Spinat", "Kichererbsen Curry mit Reis", "Eiersalat mit Kichererbsen und Brot", "Bowl mit Reis, Bohnen, Mais und Feta", "Gemüse Frittata mit Ofenkartoffeln und Salat"],
    dinner: ["Omelett mit Gemüse und Salat", "Magerquark mit Kartoffeln und Leinöl", "Tofupfanne mit Zucchini und Paprika", "Ofengemüse mit Feta", "Linsensuppe mit Brot", "Tempeh mit Gemüse aus dem Wok und Reis", "Hüttenkäse mit Tomate, Gurke und Brot"],
    snack: ["Apfel und eine Handvoll Nüsse", "Magerquark mit Beeren", "Proteinshake und Banane", "Gemüsesticks mit Hummus", "2 gekochte Eier", "Skyr pur", "Reiswaffeln mit Hüttenkäse"],
  },
  Vegan: {
    breakfast: ["Sojaskyr mit Haferflocken, Beeren und Nüssen", "Tofu Rührei mit Vollkornbrot und Tomate", "Overnight Oats mit Sojajoghurt und Apfel", "Vollkornbrot mit Hummus und Gurke", "Sojaskyr mit Banane und Leinsamen", "Porridge mit veganem Proteinpulver und Beeren", "Smoothie mit Sojadrink, Haferflocken und Erdnussmus"],
    lunch: ["Tofu mit Reis und Brokkoli", "Linsenbolognese mit Vollkornnudeln", "Tempeh mit Kartoffeln und Spinat", "Kichererbsen Curry mit Reis", "Bohnensalat mit Mais und Brot", "Bowl mit Reis, Edamame und Gemüse", "Seitan mit Ofenkartoffeln und Salat"],
    dinner: ["Tofupfanne mit Zucchini und Paprika", "Linsensuppe mit Brot", "Ofengemüse mit Kichererbsen", "Tempeh mit Gemüse aus dem Wok und Reis", "Chili sin Carne", "Vollkornnudeln mit Erbsen und Räuchertofu", "Salat mit Bohnen, Avocado und Brot"],
    snack: ["Apfel und eine Handvoll Nüsse", "Sojaskyr mit Beeren", "Veganer Proteinshake und Banane", "Gemüsesticks mit Hummus", "Edamame", "Reiswaffeln mit Erdnussmus", "Geröstete Kichererbsen"],
  },
};
export const TEMPLATE_NAMES = Object.keys(W);
/** Welche Vorlage passt zur Ernährungsweise aus dem Hub. Pescetarisch, Halal, Koscher und Kein Schwein starten mit "Alles" und werden angepasst. */
export const templateFor = (diet: string) => (W[diet] ? diet : "Alles");
/** 7 Tage × 5 Plätze. Mit 2 oder 3 Mahlzeiten am Tag bleiben die Snacks leer, mit 4 nur der Vormittag. */
export function buildTemplate(name: string, meals: string): string[][] {
  const w = W[name] || W.Alles, n = meals === "2" ? 2 : meals === "3" ? 3 : meals === "4" ? 4 : 5;
  return Array.from({ length: 7 }, (_, d) => [n === 2 ? "" : w.breakfast[d], n >= 5 ? w.snack[d] : "", w.lunch[d], n >= 4 ? w.snack[(d + 3) % 7] : "", w.dinner[d]]);
}
