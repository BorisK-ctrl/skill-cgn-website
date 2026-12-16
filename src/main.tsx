/* Zuerst Schlüssel und Codes aus der Seitenadresse nehmen (?resume=, ?t=, ?code=, ?express=, /s/<code>, src/lib/urlSecrets.ts), bevor
   ein anderes Modul läuft, bevor Google Ads, Meta Pixel oder das OpenAI-Pixel die Adresse sehen und bevor React rendert. Muss der erste
   Import bleiben (npm run test:adresse). */
import "./lib/cleanAddress";
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import "./styles/index.css";
import { initGads } from "./lib/gads";
import { addressClean } from "./lib/urlSecrets";
import { startReveal } from "./lib/reveal";

/* Google-Tag: lädt erst nach Zustimmung (src/lib/gads.ts) und nur mit geräumter Adresse, er schickt sie mit jedem Seitenaufruf mit. Bleibt
   sie stehen (Adresse nicht änderbar), lädt er in diesem Dokument nicht, auch nicht nach einer Zustimmung (loadGads prüft das ebenso). */
if (addressClean()) initGads();

const root = document.getElementById("root")!;
const tree = <React.StrictMode><BrowserRouter><App /></BrowserRouter></React.StrictMode>;
// Vorgerenderte Seiten werden hydriert, sonst normal gerendert
if (root.hasChildNodes()) ReactDOM.hydrateRoot(root, tree); else ReactDOM.createRoot(root).render(tree);
/* Scroll-Einblendung je Abschnitt (src/lib/reveal.ts): versteckt nur, was beim ersten Blick außerhalb des Bildes liegt */
startReveal();
