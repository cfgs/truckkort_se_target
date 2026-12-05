"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import { OFFER_ANCHOR } from "@/lib/offer";
import { cn } from "@/lib/utils";

/** Sidor som inte har offertformuläret. Där går knappen till startsidans formulär. */
const PAGES_WITHOUT_FORM = ["/till-salu"];

type OfferCtaLinkProps = {
  className?: string;
  children?: React.ReactNode;
  onClick?: () => void;
};

/**
 * "Begär offert"-knapp. Hoppar till #offert på samma sida, eller till
 * startsidans formulär om sidan saknar ett (till-salu, 404).
 */
export function OfferCtaLink({ className, children = "Begär offert", onClick }: OfferCtaLinkProps) {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const href = PAGES_WITHOUT_FORM.includes(pathname) ? `/#${OFFER_ANCHOR}` : `#${OFFER_ANCHOR}`;

  return (
    <Link
      href={href}
      onClick={(e) => {
        onClick?.();
        // T.ex. 404-sidan: inget formulär här, gå till startsidans.
        if (href.startsWith("#") && !document.getElementById(OFFER_ANCHOR)) {
          e.preventDefault();
          router.push(`/#${OFFER_ANCHOR}`);
        }
      }}
      // cn() i lib/utils slår inte ihop krockande klasser, så padding och
      // textstorlek sätts bara av anroparen.
      className={cn(
        "inline-flex items-center justify-center rounded-md bg-orange-600 font-semibold text-white! shadow-xs transition hover:bg-orange-700 border-b-0! whitespace-nowrap",
        className
      )}>
      {children}
    </Link>
  );
}
