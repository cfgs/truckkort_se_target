// Bara serverkod: importeras från lib/leads.ts (via app/actions.ts) och scripts/.
import PocketBase from "pocketbase";

export type PbConfig = { url: string; email: string; password: string };

/** Läser PocketBase-variablerna. Returnerar null och namnen som saknas om något fattas. */
export function readPbConfig():
  | { config: PbConfig; missing: [] }
  | { config: null; missing: string[] } {
  const url = process.env.POCKETBASE_URL?.trim();
  const email = process.env.POCKETBASE_ADMIN_EMAIL?.trim();
  const password = process.env.POCKETBASE_ADMIN_PASSWORD;
  const missing = [
    !url && "POCKETBASE_URL",
    !email && "POCKETBASE_ADMIN_EMAIL",
    !password && "POCKETBASE_ADMIN_PASSWORD",
  ].filter((v): v is string => Boolean(v));
  if (!url || !email || !password) return { config: null, missing };
  return { config: { url, email, password }, missing: [] };
}

let pbPromise: Promise<PocketBase> | null = null;

/**
 * Autentiserad superuser-klient (samma mönster som domain-list-finder).
 * Token cachas per serverinstans; SDK:n förnyar den själv vid behov.
 * Kastar om variablerna saknas eller inloggningen misslyckas.
 */
export function getPb(): Promise<PocketBase> {
  if (pbPromise) return pbPromise;
  pbPromise = (async () => {
    const { config, missing } = readPbConfig();
    if (!config) throw new Error(`PocketBase saknar miljövariabler: ${missing.join(", ")}`);
    const pb = new PocketBase(config.url);
    // En klient delas av parallella anrop, så SDK:ns auto-cancellation
    // (som avbryter "dubbletter") måste bort.
    pb.autoCancellation(false);
    await pb.collection("_superusers").authWithPassword(config.email, config.password);
    return pb;
  })().catch((err) => {
    pbPromise = null; // låt nästa anrop försöka igen
    throw err;
  });
  return pbPromise;
}

/** Endast för tester. */
export function resetPbClient() {
  pbPromise = null;
}
