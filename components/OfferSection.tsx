import { OfferForm } from "@/components/OfferForm";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { OFFER_ANCHOR } from "@/lib/offer";
import { cn } from "@/lib/utils";

type OfferSectionProps = {
  /** Förifylld ort (stadssidorna). */
  defaultCity?: string;
  className?: string;
};

/**
 * Offertformuläret i ett kort med rubrik. Har id="offert" så att alla
 * "Begär offert"-knappar (header, hero, sidfot) kan hoppa hit.
 * Renderas under innehållet på alla MDX-sidor, se app/[[...slug]]/page.tsx.
 */
export function OfferSection({ defaultCity, className }: OfferSectionProps) {
  return (
    <section id={OFFER_ANCHOR} className={cn("not-prose clear-both scroll-mt-24 pt-6", className)}>
      <Card className="w-full max-w-3xl mx-auto border-orange-200 shadow-lg">
        <CardHeader>
          <CardTitle className="text-3xl font-bold text-center text-gray-900">
            <h2>
              Begär offert på truckkort{defaultCity ? ` i ${defaultCity}` : ""}
            </h2>
          </CardTitle>
          <p className="text-center text-gray-700 text-xl! mb-0! mt-2">
            Få pris från truckutbildare nära dig. Kostnadsfritt och utan
            bindning – förfrågan skickas till utbildare i din region.
          </p>
        </CardHeader>
        <CardContent>
          <OfferForm defaultCity={defaultCity} />
        </CardContent>
      </Card>
    </section>
  );
}
