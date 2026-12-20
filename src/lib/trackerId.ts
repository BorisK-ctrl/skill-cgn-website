/* Kennung eines Kaufs für Meta (eventID), Google Ads (transaction_id) und das OpenAI-Pixel (event_id): pseudonym statt Stripe-Sitzung oder
   Checkout-Schlüssel selbst. Die Werbedienste brauchen nur eine feste Kennung je Kauf gegen Doppelzählung, nicht die Nummer.
   Nur aus langen Zufallswerten: Stripe-Sitzung (Gutschein, Shop) oder Checkout-Schlüssel (Mitgliedschaft, purchaseId unten). Nie aus der
   Vertragsnummer oder dem Gutscheincode: Die Formel steht hier im Code, eine kurze, fortlaufende Nummer ließe sich aus der Kennung durch
   Durchprobieren zurückrechnen.
   Gleiche Formel wie eventIdFor in netlify/functions/lib/meta-capi.ts: Meta führt Browser- und Server-Event weiter zusammen, wenn beide aus
   demselben Rohwert entstehen (Browser purchaseId(Schlüssel), Server eventIdFor(l.token)). npm run test:adresse vergleicht beide.
   Synchron, damit die Dankeseiten wie bisher sofort senden (crypto.subtle rechnet nur asynchron). SHA-256 nach FIPS 180-4. */
const K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];
const H0 = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
const ror = (x: number, n: number) => (x >>> n) | (x << (32 - n));

/** SHA-256 eines Textes (UTF-8) als Hex. */
export function sha256hex(text: string): string {
  const b = new TextEncoder().encode(text);
  const n = ((b.length + 9 + 63) >> 6) << 4;
  const w = new Uint32Array(n);
  for (let i = 0; i < b.length; i++) w[i >> 2] |= b[i] << (24 - (i & 3) * 8);
  w[b.length >> 2] |= 0x80 << (24 - (b.length & 3) * 8);
  w[n - 2] = Math.floor(b.length / 0x20000000);
  w[n - 1] = b.length << 3;
  const h = Uint32Array.from(H0);
  const m = new Uint32Array(64);
  for (let j = 0; j < n; j += 16) {
    for (let t = 0; t < 64; t++) {
      if (t < 16) { m[t] = w[j + t]; continue; }
      const a = m[t - 15], c = m[t - 2];
      m[t] = m[t - 16] + (ror(a, 7) ^ ror(a, 18) ^ (a >>> 3)) + m[t - 7] + (ror(c, 17) ^ ror(c, 19) ^ (c >>> 10));
    }
    let A = h[0], B = h[1], C = h[2], D = h[3], E = h[4], F = h[5], G = h[6], H = h[7];
    for (let t = 0; t < 64; t++) {
      const t1 = (H + (ror(E, 6) ^ ror(E, 11) ^ ror(E, 25)) + ((E & F) ^ (~E & G)) + K[t] + m[t]) | 0;
      const t2 = ((ror(A, 2) ^ ror(A, 13) ^ ror(A, 22)) + ((A & B) ^ (A & C) ^ (B & C))) | 0;
      H = G; G = F; F = E; E = (D + t1) | 0; D = C; C = B; B = A; A = (t1 + t2) | 0;
    }
    h[0] += A; h[1] += B; h[2] += C; h[3] += D; h[4] += E; h[5] += F; h[6] += G; h[7] += H;
  }
  return Array.from(h, x => x.toString(16).padStart(8, "0")).join("");
}

/** Pseudonyme Kennung für Werbe-Ereignisse aus einem langen Zufallswert (Stripe-Sitzung). Leer bleibt leer. */
export const trackerId = (raw: string): string => (raw ? "e_" + sha256hex("skill-cgn:" + raw).slice(0, 32) : "");

/** Kennung eines Mitgliedschafts-Kaufs (Dankeseiten /danke, /mitgliedschaft/danke, /blackweek/danke): aus dem Checkout-Schlüssel des
 *  Abschlusses (24 Zufallszeichen, newToken in src/components/StartCheckout.tsx, im sessionStorage skill-contract als t), wie das
 *  Server-Event (checkout-lead.mts, lib/membership.ts). Alles andere, etwa eine Vertragsnummer (nur Ziffern), ergibt "": dann ohne Kennung. */
export const purchaseId = (checkoutToken: unknown): string =>
  typeof checkoutToken === "string" && /^(?=.*[a-z])[a-z0-9]{16,48}$/.test(checkoutToken) ? trackerId(checkoutToken) : "";
