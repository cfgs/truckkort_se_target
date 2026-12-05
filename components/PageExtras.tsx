import Link from "next/link";

import { faqJsonLd, type CityPage, type FaqItem, type GuidePage } from "./siteIndex";

/**
 * Synligt FAQ-avsnitt + FAQPage-schema (JSON-LD) från sidans frontmatter.
 * Frågorna skrivs bara en gång (i frontmatter), så text och schema kan inte glida isär.
 */
export function PageFaq({ items, heading = "Vanliga frågor" }: { items: FaqItem[]; heading?: string }) {
  if (items.length === 0) return null;
  return (
    <section className="prose prose-lg max-w-none mt-12" aria-labelledby="vanliga-fragor">
      <h2 id="vanliga-fragor">{heading}</h2>
      {items.map((item) => (
        <div key={item.question}>
          <h3>{item.question}</h3>
          <p>{item.answer}</p>
        </div>
      ))}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: faqJsonLd(items) }} />
    </section>
  );
}

/** Länkblock på stadssidorna: närliggande kommuner och guider ur frontmatter. */
export function CityLinks({
  city,
  nearby,
  guides,
}: {
  city: string;
  nearby: CityPage[];
  guides: GuidePage[];
}) {
  if (nearby.length === 0 && guides.length === 0) return null;
  return (
    <section className="not-prose mt-12 grid gap-8 md:grid-cols-2 text-lg">
      {nearby.length > 0 && (
        <div>
          <h2 className="text-2xl font-bold mb-3">Truckkort nära {city}</h2>
          <ul className="space-y-1">
            {nearby.map((page) => (
              <li key={page.slug}>
                <Link href={page.href} className="text-orange-800 underline hover:text-orange-900">
                  Truckkort i {page.city}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      {guides.length > 0 && (
        <div>
          <h2 className="text-2xl font-bold mb-3">Läs mer innan du bokar</h2>
          <ul className="space-y-1">
            {guides.map((guide) => (
              <li key={guide.slug}>
                <Link href={guide.href} className="text-orange-800 underline hover:text-orange-900">
                  {guide.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
