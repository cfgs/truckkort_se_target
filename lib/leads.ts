// Bara serverkod: anropas från server action i app/actions.ts.
import { Resend } from "resend";

import {
  HONEYPOT_FIELD,
  type LeadFormValues,
  type LeadResult,
  leadSubmissionSchema,
  type License,
  type ParsedLead,
  UTM_KEYS,
} from "@/lib/leadSchema";
import { getPb, readPbConfig } from "@/lib/pb";

export const SITE = "truckkort.se";
export const LEADS_COLLECTION = "leads";

const LOG = "[leads]";

export type LeadMeta = { ip: string; userAgent: string };

/**
 * Det som sparas i PocketBase-collectionen `leads`. Fältuppsättningen är
 * gemensam med hlrutbildning.se (samma collection, se
 * scripts/ensure-leads-collection.ts) och får inte ändras bara här.
 */
export type LeadRecord = {
  site: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  city: string;
  participants: number;
  wanted_date: string;
  message: string;
  source_page: string;
  utm: Partial<Record<(typeof UTM_KEYS)[number], string>>;
  ip: string;
  user_agent: string;
  status: "new";
};

/* ------------------------------------------------------------------ */
/* Rate-limit                                                          */
/* ------------------------------------------------------------------ */

export const RATE_LIMIT = { max: 5, windowMs: 10 * 60 * 1000 };

/**
 * Enkel glidande-fönster-limit i minnet. Räcker mot en enskild bot som
 * hamrar på formuläret. Obs: på Vercel har varje serverinstans sitt eget
 * minne, så gränsen gäller per instans och nollställs vid kallstart.
 */
export function createRateLimiter({
  max,
  windowMs,
  now = Date.now,
}: {
  max: number;
  windowMs: number;
  now?: () => number;
}) {
  const hits = new Map<string, number[]>();

  function sweep(t: number) {
    for (const [key, times] of hits) {
      if (times.every((x) => x <= t - windowMs)) hits.delete(key);
    }
  }

  return {
    /** true = tillåtet (och räknas), false = över gränsen. */
    hit(key: string): boolean {
      const t = now();
      if (hits.size > 5000) sweep(t);
      const recent = (hits.get(key) ?? []).filter((x) => x > t - windowMs);
      if (recent.length >= max) {
        hits.set(key, recent);
        return false;
      }
      recent.push(t);
      hits.set(key, recent);
      return true;
    },
    reset() {
      hits.clear();
    },
  };
}

const limiter = createRateLimiter(RATE_LIMIT);

/** Endast för tester. */
export function resetRateLimit() {
  limiter.reset();
}

/* ------------------------------------------------------------------ */
/* Lagring och mejl                                                     */
/* ------------------------------------------------------------------ */

export async function saveLead(record: LeadRecord): Promise<void> {
  const { missing } = readPbConfig();
  if (missing.length > 0) {
    throw new Error(`PocketBase är inte konfigurerat, saknar ${missing.join(", ")}`);
  }
  const pb = await getPb();
  await pb.collection(LEADS_COLLECTION).create(record);
}

function readMailConfig() {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.MAIL_FROM?.trim();
  const to = process.env.MAIL_TO?.trim();
  const missing = [
    !apiKey && "RESEND_API_KEY",
    !from && "MAIL_FROM",
    !to && "MAIL_TO",
  ].filter((v): v is string => Boolean(v));
  return { apiKey, from, to, missing };
}

const FIELD_LABELS: [keyof LeadRecord, string][] = [
  ["name", "Namn"],
  ["company", "Företag"],
  ["email", "E-post"],
  ["phone", "Telefon"],
  ["city", "Ort"],
  ["participants", "Antal personer"],
  ["wanted_date", "Önskat datum/period"],
  ["message", "Meddelande"],
  ["source_page", "Källa (sida)"],
  ["utm", "UTM"],
  ["ip", "IP"],
  ["user_agent", "Webbläsare"],
];

function fieldText(record: LeadRecord, key: keyof LeadRecord): string {
  if (key === "utm") {
    const entries = Object.entries(record.utm).filter(([, v]) => v);
    return entries.length ? entries.map(([k, v]) => `${k}=${v}`).join(", ") : "";
  }
  return String(record[key] ?? "");
}

function escapeHtml(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

const LICENSE_PREFIX = "Behörighet: ";

/**
 * Önskad behörighet läggs först i message, eftersom collectionen inte har
 * något eget fält för den. En egen rad överst syns direkt i PocketBase-
 * listan och i mejlet, och går att filtrera på (message ~ "Behörighet: B").
 */
export function composeMessage(license: License | "", message: string): string {
  if (!license) return message;
  const line = `${LICENSE_PREFIX}${license}`;
  return message ? `${line}\n\n${message}` : line;
}

function licenseFromMessage(message: string): string {
  const first = message.split("\n", 1)[0];
  return first.startsWith(LICENSE_PREFIX) ? first.slice(LICENSE_PREFIX.length) : "";
}

export function buildLeadEmail(record: LeadRecord) {
  const who = oneLine(record.company || record.name);
  const license = licenseFromMessage(record.message);
  const subject = `Ny offertförfrågan: ${who}, ${oneLine(record.city)}, ${record.participants} ${
    record.participants === 1 ? "person" : "personer"
  }${license ? `, behörighet ${license}` : ""}`;

  const rows = FIELD_LABELS.map(([key, label]) => [label, fieldText(record, key) || "–"] as const);

  const text = [
    `Ny offertförfrågan från ${SITE}`,
    "",
    ...rows.map(([label, value]) => `${label}: ${value}`),
  ].join("\n");

  const html = `<!doctype html><html><body style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#231b16;line-height:1.5">
<h2 style="margin:0 0 16px">Ny offertförfrågan från ${SITE}</h2>
<table cellpadding="6" style="border-collapse:collapse">
${rows
  .map(
    ([label, value]) =>
      `<tr><th align="left" valign="top" style="padding-right:16px;white-space:nowrap">${escapeHtml(label)}</th><td style="white-space:pre-wrap">${escapeHtml(value)}</td></tr>`
  )
  .join("\n")}
</table>
<p style="color:#5e5249;font-size:14px">Svara på det här mejlet för att svara kunden direkt.</p>
</body></html>`;

  return { subject, text, html };
}

export async function sendLeadEmail(record: LeadRecord): Promise<void> {
  const { apiKey, from, to, missing } = readMailConfig();
  if (!apiKey || !from || !to) {
    throw new Error(`Resend är inte konfigurerat, saknar ${missing.join(", ")}`);
  }
  const { subject, text, html } = buildLeadEmail(record);
  const resend = new Resend(apiKey);
  // Resend kastar inte vid fel utan returnerar { error }.
  const { error } = await resend.emails.send({
    from,
    to: to.split(",").map((s) => s.trim()).filter(Boolean),
    replyTo: record.email,
    subject,
    text,
    html,
  });
  if (error) throw new Error(`Resend: ${error.name}: ${error.message}`);
}

/* ------------------------------------------------------------------ */
/* Huvudflödet                                                         */
/* ------------------------------------------------------------------ */

export function toLeadRecord(lead: ParsedLead, meta: LeadMeta): LeadRecord {
  const utm: LeadRecord["utm"] = {};
  for (const key of UTM_KEYS) {
    const v = lead.utm[key];
    if (v) utm[key] = v;
  }
  return {
    site: SITE,
    name: lead.name,
    company: lead.company,
    email: lead.email,
    phone: lead.phone,
    city: lead.city,
    participants: Number(lead.participants),
    wanted_date: lead.wanted_date,
    message: composeMessage(lead.license, lead.message),
    source_page: lead.source_page,
    utm,
    ip: meta.ip.slice(0, 100),
    user_agent: meta.userAgent.slice(0, 500),
    status: "new",
  };
}

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * Tar emot en offertförfrågan: rate-limit, honeypot, validering, sedan
 * sparas den i PocketBase och mejlas till ägaren parallellt.
 *
 * Räcker det att en av de två lyckas räknas leadet som mottaget och
 * användaren får tack-vyn; felet loggas. Misslyckas båda loggas hela
 * leadet så att det går att rädda ur serverloggen, och användaren får
 * ett felmeddelande.
 */
export async function submitLead(raw: unknown, meta: LeadMeta): Promise<LeadResult> {
  if (meta.ip) {
    if (!limiter.hit(meta.ip)) {
      console.warn(`${LOG} rate-limit: för många förfrågningar från ${meta.ip}`);
      return {
        ok: false,
        error: "Du har skickat många förfrågningar på kort tid. Vänta en stund och försök igen.",
      };
    }
  } else {
    console.warn(`${LOG} okänd IP-adress, rate-limit hoppas över`);
  }

  const honeypot =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>)[HONEYPOT_FIELD] : undefined;
  if (typeof honeypot === "string" && honeypot.trim() !== "") {
    console.warn(`${LOG} honeypot ifylld, förfrågan ignoreras (ip ${meta.ip || "okänd"})`);
    // Låtsas att allt gick bra så att boten inte lär sig något.
    return { ok: true };
  }

  const parsed = leadSubmissionSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Partial<Record<keyof LeadFormValues, string>> = {};
    for (const [key, messages] of Object.entries(parsed.error.flatten().fieldErrors)) {
      if (messages?.[0]) fieldErrors[key as keyof LeadFormValues] = messages[0];
    }
    return { ok: false, error: "Kontrollera de markerade fälten.", fieldErrors };
  }

  const record = toLeadRecord(parsed.data, meta);
  const [saved, mailed] = await Promise.allSettled([saveLead(record), sendLeadEmail(record)]);

  if (saved.status === "rejected") {
    console.error(`${LOG} kunde inte spara lead i PocketBase: ${errMsg(saved.reason)}`);
  }
  if (mailed.status === "rejected") {
    console.error(`${LOG} kunde inte mejla lead via Resend: ${errMsg(mailed.reason)}`);
  }

  if (saved.status === "rejected" && mailed.status === "rejected") {
    // Sista utvägen: hela leadet i serverloggen så att det inte går förlorat.
    console.error(`${LOG} LEAD VARKEN SPARAT ELLER MEJLAT, kopiera härifrån: ${JSON.stringify(record)}`);
    return {
      ok: false,
      error:
        "Det gick inte att skicka förfrågan just nu. Försök igen om en stund.",
    };
  }

  return { ok: true };
}
