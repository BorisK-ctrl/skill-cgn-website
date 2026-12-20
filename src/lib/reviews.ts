/* Google-Bewertungen der Startseite, aus src/pages/Home.tsx hierher verschoben (8.12.2026), gemeinsam für die Startseite und /hyrox.
   Texte und Namen unverändert wie bisher auf der Startseite. Nicht umformulieren oder ergänzen, es sind Zitate. */
export const GOOGLE_REVIEWS_URL = "https://www.google.com/maps/place/Skill+Cologne/@50.9371,6.9497,17z/data=!4m8!3m7!1s0x47bf259a5f555b25:0xa5bcfa4e61b6fe6!8m2!3d50.9371!4d6.9497!9m1!1b1!16s%2Fg%2F11j2y0ggb8";
/** Stand der Google-Bewertungen, von Hand gepflegt (vor Anzeigenstart mit dem Google-Profil abgleichen). Sternezeile wie im Kopf der
 *  Startseite und der Kampagnenseiten, auf /hyrox auch in der Überschrift der Bewertungen. */
export const GOOGLE_RATING = "4,9";
export const GOOGLE_REVIEW_COUNT = 167;
export const GOOGLE_RATING_TEXT = `${GOOGLE_RATING} Sterne bei ${GOOGLE_REVIEW_COUNT} Google Bewertungen`;

export const REVIEWS = [
  { name: "Javier R.", text: "Skill ist für mich die beste Trainingsstätte in Köln. Alles ist tadellos, sauber und mit modernsten Geräten." },
  { name: "Natascha T.", text: "Mein absolutes Lieblingsstudio. Alle Trainer machen einen tollen Job." },
  { name: "Jakob M.", text: "Absolut Premium. Kompetenz steht hier an erster Stelle!" },
] as const;
