/* "So funktioniert die App": vier vereinfachte Bildschirme (public/img/challenge/app-1 bis 4.svg, eigene Zeichnung im SKILL Design,
   keine Bildschirmfotos der Technogym App). Zeigt Teilnehmern vor und nach dem Kauf, wie Sensor, MOVEs, Kurse und Rangliste
   zusammenhängen. Auf /challenge und im Hub. Dieselben Bilder stehen auf Seite 2 des PDF (scripts/pdf/challenge-ablauf.html). */
const STEPS = [
  { img: "/img/challenge/app-1.svg", title: "Sensor koppeln", text: "Du bekommst im Studio deinen Herzfrequenzsensor. Er hat eine Nummer und wird einmal mit deiner App verbunden. Das machen wir beim Startscan mit dir." },
  { img: "/img/challenge/app-2.svg", title: "Trainieren", text: "Sensor an, App an. Jede Einheit im Studio bringt MOVEs, an den Geräten und in Kursen. MOVEs, Puls und Kalorien siehst du sofort in der App." },
  { img: "/img/challenge/app-3.svg", title: "Kurs buchen", text: "Deine Kurse buchst du in der App oder hier im Hub. 12 Kurse sind drin, höchstens 2 pro Woche und 1 pro Tag." },
  { img: "/img/challenge/app-4.svg", title: "Rangliste", text: "In der App und im Hub siehst du, wer führt. Gewertet werden die 6 Wochen deiner Runde, vom ersten bis zum letzten Tag." },
] as const;

export default function ChallengeApp({ dark = false }: { dark?: boolean }) {
  return (
    <section id="app" className={`scroll-mt-24 ${dark ? "bg-[#2A3133]" : ""}`}>
      <div className="mx-auto max-w-[1100px] px-5 py-14 md:px-10 md:py-24">
        <p className="campaign-mono text-xs uppercase tracking-[0.18em] text-[#FBFF00]">Die App</p>
        <h2 className="campaign-display mt-2 text-5xl uppercase md:text-7xl">So läuft es in der App.</h2>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/80">Die Wertung läuft über unsere App von Technogym. Lade sie am besten vor dem Startscan. Dort koppeln wir deinen Sensor und richten alles mit dir ein.</p>
        <ol className="mt-10 grid grid-cols-2 gap-x-5 gap-y-10 md:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <img src={s.img} alt={`Vereinfachte Darstellung der App, Schritt ${i + 1}: ${s.title}`} width={260} height={470} loading="lazy" className="mx-auto w-full max-w-[230px]" />
              <p className="campaign-mono mt-4 text-[11px] uppercase tracking-[0.16em] text-[#FBFF00]">Schritt {i + 1}</p>
              <h3 className="campaign-display mt-1 text-2xl uppercase">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-white/75">{s.text}</p>
            </li>
          ))}
        </ol>
        <p className="mt-8 text-xs text-white/45">Vereinfachte Darstellung. Die App kann im Detail anders aussehen.</p>
      </div>
    </section>
  );
}
