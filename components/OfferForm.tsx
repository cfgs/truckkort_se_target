"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";

import { submitLeadAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  HONEYPOT_FIELD,
  LICENSE_OPTIONS,
  leadFormSchema,
  type LeadFormValues,
  UTM_KEYS,
  type UtmKey,
} from "@/lib/leadSchema";
import { cn } from "@/lib/utils";

/** Sidans slug som källa, t.ex. "truckkort-goteborg" eller "startsida". */
function sourceFromPath(pathname: string | null) {
  const slug = (pathname ?? "/").replace(/^\/+|\/+$/g, "");
  return slug || "startsida";
}

/** utm_* från adressen som formuläret skickas från. Sparas inte i webbläsaren. */
function readUtm(): Partial<Record<UtmKey, string>> {
  const params = new URLSearchParams(window.location.search);
  const utm: Partial<Record<UtmKey, string>> = {};
  for (const key of UTM_KEYS) {
    const v = params.get(key);
    if (v) utm[key] = v.slice(0, 200);
  }
  return utm;
}

// globals.css sätter text-2xl och marginal på alla <p> utan lager, så
// formulärets texter behöver !important för att få sin egen storlek.
const labelClass = "text-xl";
const messageClass = "text-base! mb-0!";

type OfferFormProps = {
  /** Förifylld ort, t.ex. på stadssidorna. */
  defaultCity?: string;
};

/**
 * Offertformuläret "Begär offert på truckkort". Skickar till server action
 * submitLeadAction (app/actions.ts) som sparar i PocketBase och mejlar
 * ägaren. Samma zod-schema valideras här och på servern.
 */
export function OfferForm({ defaultCity = "" }: OfferFormProps) {
  const pathname = usePathname();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const honeypotRef = useRef<HTMLInputElement>(null);
  const successRef = useRef<HTMLHeadingElement>(null);

  const form = useForm<LeadFormValues>({
    resolver: zodResolver(leadFormSchema),
    defaultValues: {
      name: "",
      company: "",
      email: "",
      phone: "",
      city: defaultCity,
      participants: "",
      license: "",
      wanted_date: "",
      message: "",
    },
  });

  // Flytta fokus till tack-texten så att den syns och läses upp.
  useEffect(() => {
    if (isSuccess) successRef.current?.focus();
  }, [isSuccess]);

  async function onSubmit(values: LeadFormValues) {
    setIsSubmitting(true);
    setFormError(null);
    try {
      const result = await submitLeadAction({
        ...values,
        source_page: sourceFromPath(pathname),
        utm: readUtm(),
        [HONEYPOT_FIELD]: honeypotRef.current?.value ?? "",
      });
      if (result.ok) {
        setIsSuccess(true);
        form.reset();
        return;
      }
      for (const [name, message] of Object.entries(result.fieldErrors ?? {})) {
        form.setError(name as keyof LeadFormValues, { message });
      }
      setFormError(result.error);
    } catch (error) {
      console.error(error);
      setFormError(
        "Det gick inte att skicka förfrågan just nu. Kontrollera din uppkoppling och försök igen."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isSuccess) {
    return (
      <div role="status" className="text-center py-4">
        <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <svg
            aria-hidden
            className="w-8 h-8 text-green-600"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <h3 ref={successRef} tabIndex={-1} className="text-2xl font-bold text-gray-900 mb-2 outline-none">
          Tack! Din förfrågan är skickad.
        </h3>
        <p className="text-gray-700 text-xl! mb-2!">
          Vi skickar den vidare till truckutbildare i din region. Du blir
          kontaktad via e-post eller telefon med förslag på datum och pris.
        </p>
        <p className="text-gray-700 text-xl! mb-0!">
          Det är kostnadsfritt och helt utan bindning – du väljer själv om du vill gå vidare.
        </p>
      </div>
    );
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="grid gap-6 md:grid-cols-2">
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel className={labelClass}>Namn *</FormLabel>
              <FormControl>
                <Input autoComplete="name" placeholder="För- och efternamn" {...field} />
              </FormControl>
              <FormMessage className={messageClass} />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="company"
          render={({ field }) => (
            <FormItem>
              <FormLabel className={labelClass}>Företag</FormLabel>
              <FormControl>
                <Input autoComplete="organization" placeholder="Valfritt" {...field} />
              </FormControl>
              <FormMessage className={messageClass} />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel className={labelClass}>E-post *</FormLabel>
              <FormControl>
                <Input
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="din@email.se"
                  {...field}
                />
              </FormControl>
              <FormMessage className={messageClass} />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="phone"
          render={({ field }) => (
            <FormItem>
              <FormLabel className={labelClass}>Telefon *</FormLabel>
              <FormControl>
                <Input type="tel" inputMode="tel" autoComplete="tel" placeholder="070-123 45 67" {...field} />
              </FormControl>
              <FormMessage className={messageClass} />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="city"
          render={({ field }) => (
            <FormItem>
              <FormLabel className={labelClass}>Ort *</FormLabel>
              <FormControl>
                <Input autoComplete="address-level2" placeholder="Var vill du gå utbildningen?" {...field} />
              </FormControl>
              <FormMessage className={messageClass} />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="participants"
          render={({ field }) => (
            <FormItem>
              <FormLabel className={labelClass}>Antal personer *</FormLabel>
              <FormControl>
                <Input inputMode="numeric" autoComplete="off" placeholder="T.ex. 1" {...field} />
              </FormControl>
              <FormMessage className={messageClass} />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="license"
          render={({ field }) => (
            <FormItem>
              <FormLabel className={labelClass}>Önskad behörighet</FormLabel>
              <FormControl>
                {/* Inbyggd select: sajten har ingen select-komponent i components/ui. */}
                <select
                  {...field}
                  className={cn(
                    "border-input flex w-full min-w-0 rounded-md border bg-transparent px-4 h-[3.5rem] text-base md:text-xl shadow-xs outline-none",
                    "focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]",
                    "aria-invalid:border-destructive",
                    !field.value && "text-muted-foreground"
                  )}>
                  <option value="">Välj behörighet</option>
                  {LICENSE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value} className="text-foreground">
                      {o.label}
                    </option>
                  ))}
                </select>
              </FormControl>
              <FormMessage className={messageClass} />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="wanted_date"
          render={({ field }) => (
            <FormItem>
              <FormLabel className={labelClass}>Önskad period</FormLabel>
              <FormControl>
                <Input placeholder="T.ex. i mars eller så snart som möjligt" {...field} />
              </FormControl>
              <FormMessage className={messageClass} />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="message"
          render={({ field }) => (
            <FormItem className="md:col-span-2">
              <FormLabel className={labelClass}>Meddelande</FormLabel>
              <FormControl>
                <Textarea
                  {...field}
                  placeholder="T.ex. om du bokar som privatperson eller för personal, eller vilken truck ni kör"
                  className="min-h-[120px] md:text-xl"
                  rows={4}
                />
              </FormControl>
              <FormMessage className={messageClass} />
            </FormItem>
          )}
        />

        {/* Honeypot mot spambottar: osynligt för besökare och skärmläsare. */}
        <div aria-hidden className="absolute -left-[10000px] h-px w-px overflow-hidden">
          <label htmlFor={`${HONEYPOT_FIELD}-field`}>Lämna tomt</label>
          <input
            ref={honeypotRef}
            id={`${HONEYPOT_FIELD}-field`}
            name={HONEYPOT_FIELD}
            type="text"
            tabIndex={-1}
            autoComplete="off"
            defaultValue=""
          />
        </div>

        <div className="flex flex-col gap-4 md:col-span-2">
          {formError && (
            <p role="alert" className="text-destructive text-base! mb-0!">
              {formError}
            </p>
          )}
          <Button
            type="submit"
            className="w-full bg-orange-600! hover:bg-orange-700! text-white text-xl cursor-pointer"
            disabled={isSubmitting}>
            {isSubmitting ? "Skickar..." : "Skicka förfrågan"}
          </Button>
          <p className="text-gray-600 text-base! mb-0!">
            Kostnadsfritt och utan bindning. Din förfrågan skickas till
            truckutbildare i din region som kan lämna pris.
          </p>
          <p className="text-gray-600 text-sm! mb-0!">
            Genom att skicka godkänner du att din förfrågan delas med truckutbildare som kan
            lämna offert. Läs mer i vår{" "}
            <Link href="/integritetspolicy" className="underline">
              integritetspolicy
            </Link>
            .
          </p>
        </div>
      </form>
    </Form>
  );
}
