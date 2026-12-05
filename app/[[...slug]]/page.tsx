import fs from "fs";
import matter from "gray-matter";
import { MDXRemote } from "next-mdx-remote/rsc";
import { notFound } from "next/navigation";
import path from "path";

import Faq from "@/components/faq/Faq";
import ForkliftCourses from "@/components/ForkliftCourses";
import { OfferCtaLink } from "@/components/OfferCtaLink";
import { OfferSection } from "@/components/OfferSection";
import { CityLinks, PageFaq } from "@/components/PageExtras";
import { faqFromFrontmatter, getCityPages, getGuides } from "@/components/siteIndex";
import Image from "next/image";

/**
 * next-mdx-remote 6 tar som standard bort alla JS-uttryck i MDX, även
 * width={600} på <Image>, så att next/image kastar och sidan ger 500.
 * Innehållet i content/ är vårt eget (inte användarinmatat), så uttryck
 * tillåts; blockDangerousJS (eval, process m.m.) är fortfarande på.
 */
const mdxOptions = { blockJS: false };

/** "Begär offert"-knapp i MDX-texten (hero på startsidan och stadssidorna). */
function OfferCta() {
  return (
    <div className="not-prose my-6">
      <OfferCtaLink className="text-xl px-6 py-3" />
    </div>
  );
}

/** Orten på stadssidorna (content/truckkort-*.mdx), ur "menuDisplay: Truckkort i Göteborg". */
function cityFromPage(slug: string[] | undefined, data: Record<string, unknown>) {
  if (slug?.length !== 1 || !slug[0].startsWith("truckkort-")) return undefined;
  const menuDisplay = typeof data.menuDisplay === "string" ? data.menuDisplay : "";
  return menuDisplay.match(/^Truckkort i (.+)$/)?.[1]?.trim() || undefined;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function generateMetadata({ params }: any) {
  const { slug } = await params;
  const slugArray = slug ?? ["startsida"];
  const mdxPath = path.join(process.cwd(), "content", ...slugArray) + ".mdx";
  if (!fs.existsSync(mdxPath)) return {};

  const source = fs.readFileSync(mdxPath, "utf8");
  const { data } = matter(source);

  const title = data.title || "truckkort.se";
  const canonical = slug ? `/${slugArray.join("/")}` : "/";
  return {
    title,
    description: data.description,
    alternates: { canonical },
    openGraph: {
      url: canonical,
      title,
      description: data.description,
      type: slugArray[0] === "guider" && slugArray.length === 2 ? "article" : "website",
      locale: "sv_SE",
      siteName: "truckkort.se",
    },
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default async function Page({ params }: any) {
  const { slug } = await params;
  const slugArray = slug ?? ["startsida"];
  const mdxPath = path.join(process.cwd(), "content", ...slugArray) + ".mdx";

  if (!fs.existsSync(mdxPath)) {
    notFound();
  }

  const source = fs.readFileSync(mdxPath, "utf8");
  const { content, data } = matter(source);

  const remote = () => {
    if (!slug)
      return <MDXRemote options={mdxOptions} source={content} components={{ Image, OfferCta }} />;

    if (slug[0] === "truckkort" && slug.length === 1) {
      return (
        <MDXRemote
          options={mdxOptions}
          source={content}
          components={{ Image, ForkliftCourses, Faq, OfferCta }}
        />
      );
    } else {
      return (
        <MDXRemote
          options={mdxOptions}
          source={content}
          components={{ Image, ForkliftCourses, OfferCta }}
        />
      );
    }
  };

  const city = cityFromPage(slug, data);
  let cityLinks = null;
  if (city) {
    // Länkar till närliggande kommuner och guider enligt sidans frontmatter.
    const cities = getCityPages();
    const guides = getGuides();
    const cityPage = cities.find((page) => page.slug === slug?.[0]);
    if (cityPage) {
      cityLinks = (
        <CityLinks
          city={city}
          nearby={cityPage.nearby.flatMap((s) => cities.filter((c) => c.slug === s))}
          guides={cityPage.guides.flatMap((s) => guides.filter((g) => g.slug === s))}
        />
      );
    }
  }

  return (
    <>
      <div className="prose prose-lg max-w-none">{remote()}</div>
      {cityLinks}
      <PageFaq items={faqFromFrontmatter(data)} />
      <OfferSection defaultCity={city} className="mt-12" />
    </>
  );
}
