import Link from "next/link";

import { OfferCtaLink } from "./OfferCtaLink";
import { getCityPages, getGuides, REGIONS } from "./siteIndex";

export function Footer() {
  const cities = getCityPages();
  const guides = getGuides();

  return (
    <footer className="w-full border-t bg-[#f5ecd7] py-10 mt-12">
      <div className="max-w-5xl mx-auto px-4">
        <div className="flex flex-col md:flex-row md:justify-between md:items-start gap-8">
          {/* Left: Logo & tagline */}
          <div>
            <h3 className="text-xl! font-bold text-orange-900 mb-2">
              truckkort.se
            </h3>
            <p className="text-sm! text-gray-700 mb-4!">
              Hitta rätt truckutbildare genom oss.
            </p>
            <p className="text-sm! text-gray-700 mb-3!">
              Få pris från truckutbildare nära dig – kostnadsfritt och utan
              bindning.
            </p>
            <OfferCtaLink className="px-5 py-2 text-base" />
          </div>
          {/* Middle: Links */}
          <div>
            <h4 className="text-base font-semibold text-orange-900 mb-2">
              Länkar
            </h4>
            <ul className="space-y-1 text-sm">
              <li>
                <Link
                  href="/truckkort"
                  className="hover:underline text-orange-900"
                >
                  Om truckkort
                </Link>
              </li>
              <li>
                <Link
                  href="/om-oss"
                  className="hover:underline text-orange-900"
                >
                  Om oss
                </Link>
              </li>
              <li>
                <Link
                  href="/kontakt"
                  className="hover:underline text-orange-900"
                >
                  Kontakt
                </Link>
              </li>
              <li>
                <Link
                  href="/integritetspolicy"
                  className="hover:underline text-orange-900"
                >
                  Integritetspolicy
                </Link>
              </li>
              <li>
                <a
                  href="/sitemap.xml"
                  className="hover:underline text-orange-900"
                >
                  Sitemap
                </a>
              </li>
            </ul>
          </div>
          {/* Right: Newsletter */}
          <div>
            <h4 className="text-base font-semibold text-orange-900 mb-2">
              Nyhetsbrev
            </h4>
            <form className="flex flex-col sm:flex-row gap-2">
              <input
                type="email"
                placeholder="Fyll i din e-postadress"
                className="border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-200"
              />
              <button
                type="submit"
                className="bg-orange-600 hover:bg-orange-700 text-white rounded px-4 py-2 text-sm font-semibold transition"
              >
                Anmäl dig
              </button>
            </form>
          </div>
        </div>
        {/* Stadssidor per region och guider */}
        <div className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {REGIONS.map((region) => {
            const inRegion = cities.filter((c) => c.region === region);
            if (inRegion.length === 0) return null;
            return (
              <div key={region}>
                <h4 className="text-base font-semibold text-orange-900 mb-2">
                  Truckkort i {region}
                </h4>
                <ul className="space-y-1 text-sm">
                  {inRegion.map((c) => (
                    <li key={c.slug}>
                      <Link href={c.href} className="hover:underline text-orange-900">
                        {c.city}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
          {guides.length > 0 && (
            <div>
              <h4 className="text-base font-semibold text-orange-900 mb-2">
                <Link href="/guider" className="hover:underline">
                  Guider om truckkort
                </Link>
              </h4>
              <ul className="space-y-1 text-sm">
                {guides.map((g) => (
                  <li key={g.slug}>
                    <Link href={g.href} className="hover:underline text-orange-900">
                      {g.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <div className="mt-8 text-xs text-gray-500 text-center">
          © {new Date().getFullYear()} truckkort.se. All rights reserved.
        </div>
      </div>
    </footer>
  );
}
