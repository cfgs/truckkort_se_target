/**
 * Skapar PocketBase-collectionen `leads` om den saknas, och lägger till fält
 * som fattas om den redan finns. Idempotent: kan köras hur många gånger som
 * helst, befintliga fält och data rörs inte.
 *
 * Kräver POCKETBASE_URL, POCKETBASE_ADMIN_EMAIL, POCKETBASE_ADMIN_PASSWORD
 * (superuser) i miljön:
 *
 *   pnpm pb:ensure-leads
 *   # eller med variablerna i en lokal env-fil:
 *   pnpm exec tsx --env-file=.env.local scripts/ensure-leads-collection.ts
 *
 * Alla API-regler är null (låsta): bara superusers kommer åt leads, sajten
 * skriver via superuser-inloggning på servern.
 */
import { ClientResponseError } from "pocketbase";

import { LEADS_COLLECTION } from "../lib/leads";
import { getPb, readPbConfig } from "../lib/pb";

type FieldDef = { name: string; type: string } & Record<string, unknown>;

const text = (name: string, opts: { required?: boolean; max?: number } = {}): FieldDef => ({
  name,
  type: "text",
  required: opts.required ?? false,
  max: opts.max ?? 0,
});

export const LEAD_FIELDS: FieldDef[] = [
  text("site", { required: true, max: 100 }),
  text("name", { required: true, max: 100 }),
  text("company", { max: 150 }),
  { name: "email", type: "email", required: true },
  text("phone", { required: true, max: 30 }),
  text("city", { required: true, max: 100 }),
  { name: "participants", type: "number", required: true, onlyInt: true, min: 1, max: 9999 },
  text("wanted_date", { max: 100 }),
  text("message", { max: 2000 }),
  text("source_page", { max: 200 }),
  { name: "utm", type: "json", maxSize: 5000 },
  text("ip", { max: 100 }),
  text("user_agent", { max: 500 }),
  // Fritext i stället för select så att ägaren kan införa egna statusar
  // (t.ex. sold, rejected) utan schemaändring. Sajten skriver alltid "new".
  text("status", { required: true, max: 30 }),
  { name: "created", type: "autodate", onCreate: true, onUpdate: false },
  { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
];

async function main() {
  const { missing } = readPbConfig();
  if (missing.length > 0) {
    console.error(`Saknar miljövariabler: ${missing.join(", ")}`);
    process.exit(1);
  }

  const pb = await getPb();

  let existing: { id: string; fields: FieldDef[] } | null = null;
  try {
    existing = await pb.collections.getOne(LEADS_COLLECTION);
  } catch (err) {
    if (!(err instanceof ClientResponseError) || err.status !== 404) throw err;
  }

  if (!existing) {
    await pb.collections.create({
      name: LEADS_COLLECTION,
      type: "base",
      fields: LEAD_FIELDS,
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      indexes: [
        `CREATE INDEX idx_${LEADS_COLLECTION}_status ON ${LEADS_COLLECTION} (status)`,
        `CREATE INDEX idx_${LEADS_COLLECTION}_created ON ${LEADS_COLLECTION} (created)`,
      ],
    });
    console.log(`Skapade collectionen "${LEADS_COLLECTION}" med ${LEAD_FIELDS.length} fält.`);
    return;
  }

  const have = new Set(existing.fields.map((f) => f.name));
  const toAdd = LEAD_FIELDS.filter((f) => !have.has(f.name));
  if (toAdd.length === 0) {
    console.log(`Collectionen "${LEADS_COLLECTION}" finns redan med alla fält. Inget att göra.`);
    return;
  }
  await pb.collections.update(existing.id, { fields: [...existing.fields, ...toAdd] });
  console.log(
    `Collectionen "${LEADS_COLLECTION}" fanns. La till fält: ${toAdd.map((f) => f.name).join(", ")}.`
  );
}

main().catch((err) => {
  console.error("Misslyckades:", err instanceof ClientResponseError ? err.response : err);
  process.exit(1);
});
