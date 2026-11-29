/* Weiterleitung nach Datum im Browser, gleiche Entscheidung wie die Edge Function (src/lib/redirects.ts, Auftrag Tarife 2027, D11):
   ab 1.12.2026 führen /blackweek, /blackmonth, /memberships, /checkout und nach ihrem Ende /start39 und /back39 auf /mitgliedschaft.
   Wichtig für offene Tabs (über Mitternacht) und Klicks innerhalb der App, die nie beim Server ankommen. Datum aus useCampaignToday,
   in Vorschauen also auch ?datum=. Query und Anker gehen mit. Beim Prerendern nichts (Navigate wirkt dort nicht, der Server leitet weiter). */
import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useCampaignToday } from "@/lib/useCampaigns";
import { redirectTarget, withSearch } from "@/lib/redirects";

export default function DateRedirect({ children }: { children: ReactNode }) {
  const { pathname, search, hash } = useLocation();
  const to = redirectTarget(pathname, useCampaignToday());
  if (!to) return <>{children}</>;
  if (import.meta.env.SSR) return null;
  return <Navigate to={withSearch(to, search) + hash} replace />;
}
