import fs from "fs";
import matter from "gray-matter";
import path from "path";
import { describe, expect, it } from "vitest";

import { faqFromFrontmatter, faqJsonLd, getCityPages, getGuides } from "./siteIndex";

describe("faqFromFrontmatter", () => {
  it("plockar ut fråga/svar och hoppar över ofullständiga poster", () => {
    const items = faqFromFrontmatter({
      faq: [
        { question: " Vad kostar det? ", answer: " Det beror på. " },
        { question: "Saknar svar" },
        "inte ett objekt",
        { question: "", answer: "tom fråga" },
      ],
    });
    expect(items).toEqual([{ question: "Vad kostar det?", answer: "Det beror på." }]);
  });

  it("ger tom lista utan faq", () => {
    expect(faqFromFrontmatter({})).toEqual([]);
    expect(faqFromFrontmatter({ faq: "fel typ" })).toEqual([]);
  });
});

describe("faqJsonLd", () => {
  it("ger giltig FAQPage-JSON och escapar </script>", () => {
    const json = faqJsonLd([{ question: "Får jag köra?", answer: "Nej </script> ja" }]);
    expect(json).not.toContain("</script>");
    const parsed = JSON.parse(json);
    expect(parsed["@type"]).toBe("FAQPage");
    expect(parsed.mainEntity[0].name).toBe("Får jag köra?");
    expect(parsed.mainEntity[0].acceptedAnswer.text).toBe("Nej </script> ja");
  });
});

describe("innehåll i content/", () => {
  const cities = getCityPages();
  const guides = getGuides();
  const citySlugs = new Set(cities.map((c) => c.slug));
  const guideSlugs = new Set(guides.map((g) => g.slug));

  it("alla stadssidor har region (annars saknas de i sidfoten)", () => {
    const files = fs
      .readdirSync(path.join(process.cwd(), "content"))
      .filter((f) => /^truckkort-.+\.mdx$/.test(f));
    expect(cities.map((c) => `${c.slug}.mdx`).sort()).toEqual(files.sort());
  });

  it.each(cities.map((c) => [c.slug, c] as const))(
    "%s länkar till 3–5 kommuner, 2 guider och har 4–6 FAQ samt OfferCta",
    (slug, city) => {
      expect(city.nearby.length).toBeGreaterThanOrEqual(3);
      expect(city.nearby.length).toBeLessThanOrEqual(5);
      for (const n of city.nearby) expect(citySlugs.has(n), n).toBe(true);
      expect(city.nearby).not.toContain(slug);
      expect(city.guides).toHaveLength(2);
      for (const g of city.guides) expect(guideSlugs.has(g), g).toBe(true);

      const source = fs.readFileSync(path.join(process.cwd(), "content", `${slug}.mdx`), "utf8");
      const { data, content } = matter(source);
      const faq = faqFromFrontmatter(data);
      expect(faq.length).toBeGreaterThanOrEqual(4);
      expect(faq.length).toBeLessThanOrEqual(6);
      expect(content).toContain("<OfferCta />");
      expect(typeof data.title).toBe("string");
      expect(typeof data.description).toBe("string");
    }
  );

  it.each(guides.map((g) => [g.slug] as const))("guiden %s slutar med OfferCta", (slug) => {
    const source = fs.readFileSync(
      path.join(process.cwd(), "content", "guider", `${slug}.mdx`),
      "utf8"
    );
    const { data, content } = matter(source);
    expect(content.trim().endsWith("<OfferCta />")).toBe(true);
    expect(typeof data.title).toBe("string");
    expect(typeof data.description).toBe("string");
  });
});
