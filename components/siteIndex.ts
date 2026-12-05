import fs from "fs";
import matter from "gray-matter";
import path from "path";

/**
 * Index över stadssidor och guider, byggt från frontmatter i content/.
 * Används av sidfoten (städer per region, guider) och av page.tsx
 * (länkblock till närliggande kommuner och guider, FAQ-schema).
 *
 * Ligger i components/ och inte i lib/ eftersom lib/ hör till offertflödet.
 */

const CONTENT_DIR = path.join(process.cwd(), "content");
const GUIDE_DIR = path.join(CONTENT_DIR, "guider");

/** Regionerna i den ordning de visas i sidfoten. */
export const REGIONS = [
  "Storstockholm",
  "Mälardalen och Uppsala",
  "Västsverige och Värmland",
  "Östergötland och Småland",
  "Skåne",
  "Norrland",
] as const;

export type Region = (typeof REGIONS)[number];

export type FaqItem = { question: string; answer: string };

export type CityPage = {
  slug: string;
  href: string;
  city: string;
  region: Region;
  nearby: string[];
  guides: string[];
};

export type GuidePage = {
  slug: string;
  href: string;
  title: string;
  /** Kort namn för menyer och länklistor. */
  label: string;
};

function readFrontmatter(file: string): Record<string, unknown> {
  return matter(fs.readFileSync(file, "utf8")).data;
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

/** Alla content/truckkort-<ort>.mdx med giltig region, sorterade på ortnamn. */
export function getCityPages(): CityPage[] {
  return fs
    .readdirSync(CONTENT_DIR)
    .filter((f) => /^truckkort-.+\.mdx$/.test(f))
    .flatMap((file) => {
      const data = readFrontmatter(path.join(CONTENT_DIR, file));
      const slug = file.replace(/\.mdx$/, "");
      const city =
        typeof data.menuDisplay === "string"
          ? data.menuDisplay.match(/^Truckkort i (.+)$/)?.[1]?.trim()
          : undefined;
      const region = REGIONS.find((r) => r === data.region);
      if (!city || !region) return [];
      return [
        {
          slug,
          href: `/${slug}`,
          city,
          region,
          nearby: stringList(data.nearby),
          guides: stringList(data.guides),
        },
      ];
    })
    .sort((a, b) => a.city.localeCompare(b.city, "sv"));
}

/** Alla content/guider/<slug>.mdx i ordningen från frontmatter `order`. */
export function getGuides(): GuidePage[] {
  if (!fs.existsSync(GUIDE_DIR)) return [];
  return fs
    .readdirSync(GUIDE_DIR)
    .filter((f) => f.endsWith(".mdx"))
    .map((file) => {
      const data = readFrontmatter(path.join(GUIDE_DIR, file));
      const slug = file.replace(/\.mdx$/, "");
      const heading = typeof data.heading === "string" ? data.heading : slug;
      return {
        slug,
        href: `/guider/${slug}`,
        title: heading,
        label: typeof data.menuDisplay === "string" ? data.menuDisplay : heading,
        order: typeof data.order === "number" ? data.order : 999,
      };
    })
    .sort((a, b) => a.order - b.order)
    .map(({ slug, href, title, label }) => ({ slug, href, title, label }));
}

/** Frågor och svar ur frontmatter `faq`; ofullständiga poster hoppas över. */
export function faqFromFrontmatter(data: Record<string, unknown>): FaqItem[] {
  if (!Array.isArray(data.faq)) return [];
  return data.faq.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const { question, answer } = item as Record<string, unknown>;
    if (typeof question !== "string" || typeof answer !== "string") return [];
    if (!question.trim() || !answer.trim()) return [];
    return [{ question: question.trim(), answer: answer.trim() }];
  });
}

/** FAQPage-schema (schema.org) som JSON-sträng, säker att lägga i en <script>-tagg. */
export function faqJsonLd(items: FaqItem[]): string {
  const schema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };
  // "<" escapas så att en "</script>" i texten inte kan avsluta taggen.
  return JSON.stringify(schema).replace(/</g, "\\u003c");
}
