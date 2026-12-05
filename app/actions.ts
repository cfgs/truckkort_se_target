"use server";

import { headers } from "next/headers";

import type { LeadResult, LeadSubmission } from "@/lib/leadSchema";
import { submitLead } from "@/lib/leads";

/** Server action för offertformuläret (components/OfferForm.tsx). */
export async function submitLeadAction(input: LeadSubmission): Promise<LeadResult> {
  const h = await headers();
  // Vercel sätter x-forwarded-for; första adressen är klientens.
  const ip =
    h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip")?.trim() || "";
  const userAgent = h.get("user-agent") ?? "";

  try {
    return await submitLead(input, { ip, userAgent });
  } catch (err) {
    console.error("[leads] oväntat fel i submitLeadAction", err);
    return {
      ok: false,
      error:
        "Det gick inte att skicka förfrågan just nu. Försök igen om en stund.",
    };
  }
}
