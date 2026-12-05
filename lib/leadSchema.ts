import { z } from "zod";

/**
 * Offertförfrågan – delas av formuläret (klientvalidering) och servern
 * (lib/leads.ts), så att samma regler och felmeddelanden gäller på båda sidor.
 * Får inte importera något serverspecifikt, filen hamnar i klientbundeln.
 */

export const UTM_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
] as const;

export type UtmKey = (typeof UTM_KEYS)[number];

/** Dolt fält mot spambottar. Människor ser det aldrig och lämnar det tomt. */
export const HONEYPOT_FIELD = "website";

/**
 * Önskad truckbehörighet. Collectionen `leads` delas med andra sajter och har
 * inget eget fält för detta, så servern lägger värdet först i `message`
 * ("Behörighet: B"), se toLeadRecord i lib/leads.ts.
 */
export const LICENSE_OPTIONS = [
  { value: "A", label: "A – låglyftande truckar, ledstaplare" },
  { value: "B", label: "B – motviktstruckar, skjutstativtruckar" },
  { value: "C", label: "C – hjullastare, containertruckar m.fl." },
  { value: "D", label: "D – dragtruckar" },
  { value: "vet inte", label: "Vet inte" },
] as const;

export type License = (typeof LICENSE_OPTIONS)[number]["value"];

const LICENSE_VALUES = LICENSE_OPTIONS.map((o) => o.value) as [License, ...License[]];

/** Plats som "Behörighet: vet inte\n\n" tar i message (max 2000 i PocketBase). */
export const MESSAGE_MAX = 1950;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { message: `Högst ${max} tecken.` })
    .optional()
    .default("");

export const leadFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, { message: "Ange ditt namn." })
    .max(100, { message: "Högst 100 tecken." }),
  company: optionalText(150),
  email: z
    .string()
    .trim()
    .max(200, { message: "Högst 200 tecken." })
    .email({ message: "Ange en giltig e-postadress." }),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[\d\s()-]{6,20}$/, { message: "Ange ett giltigt telefonnummer." })
    .refine((v) => v.replace(/\D/g, "").length >= 6, {
      message: "Ange ett giltigt telefonnummer.",
    }),
  city: z
    .string()
    .trim()
    .min(2, { message: "Ange ort." })
    .max(100, { message: "Högst 100 tecken." }),
  // Sträng i formuläret (vanligt textfält), heltal i databasen.
  participants: z
    .string()
    .trim()
    .regex(/^\d{1,4}$/, { message: "Ange antal personer som en siffra." })
    .refine((v) => Number(v) >= 1, { message: "Minst 1 person." }),
  // Tom sträng = inget valt (selectens platshållare).
  license: z
    .union([z.enum(LICENSE_VALUES), z.literal("")], { message: "Välj en behörighet i listan." })
    .optional()
    .default(""),
  wanted_date: optionalText(100),
  message: optionalText(MESSAGE_MAX),
});

export type LeadFormValues = z.input<typeof leadFormSchema>;

/**
 * Allt som skickas till server action: formulärfälten + dolda fält.
 * De dolda fälten använder .catch() – ett konstigt värde där ska aldrig
 * göra att ett riktigt lead avvisas, det blir bara tomt.
 */
export const leadSubmissionSchema = leadFormSchema.extend({
  source_page: z
    .string()
    .trim()
    .max(200)
    .regex(/^[a-z0-9/_-]*$/i)
    .optional()
    .default("")
    .catch(""),
  utm: z
    .object(
      Object.fromEntries(UTM_KEYS.map((k) => [k, z.string().trim().max(200).optional()])) as Record<
        UtmKey,
        z.ZodOptional<z.ZodString>
      >
    )
    .partial()
    .optional()
    .default({})
    .catch({}),
  [HONEYPOT_FIELD]: z.string().optional().default(""),
});

export type LeadSubmission = z.input<typeof leadSubmissionSchema>;
export type ParsedLead = z.output<typeof leadSubmissionSchema>;

export type LeadResult =
  | { ok: true }
  | { ok: false; error: string; fieldErrors?: Partial<Record<keyof LeadFormValues, string>> };
