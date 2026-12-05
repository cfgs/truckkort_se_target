import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  authWithPassword: vi.fn(),
  send: vi.fn(),
  pbUrls: [] as string[],
}));

vi.mock("pocketbase", () => {
  class PocketBase {
    constructor(url: string) {
      mocks.pbUrls.push(url);
    }
    autoCancellation() {}
    collection(name: string) {
      if (name === "_superusers") return { authWithPassword: mocks.authWithPassword };
      return { create: (data: unknown) => mocks.create(name, data) };
    }
  }
  return { default: PocketBase, ClientResponseError: class extends Error {} };
});

vi.mock("resend", () => ({
  Resend: class {
    emails = { send: mocks.send };
  },
}));

import {
  buildLeadEmail,
  createRateLimiter,
  RATE_LIMIT,
  resetRateLimit,
  submitLead,
  toLeadRecord,
} from "@/lib/leads";
import { leadSubmissionSchema, MESSAGE_MAX } from "@/lib/leadSchema";
import { resetPbClient } from "@/lib/pb";

const meta = { ip: "203.0.113.7", userAgent: "Vitest/1.0" };

function validInput(overrides: Record<string, unknown> = {}) {
  return {
    name: "Anna Andersson",
    company: "Andersson Bygg AB",
    email: "anna@example.se",
    phone: "070-123 45 67",
    city: "Göteborg",
    participants: "12",
    license: "B",
    wanted_date: "vecka 12",
    message: "Vi har mest motviktstruckar på lagret.",
    source_page: "truckkort-goteborg",
    utm: { utm_source: "google", utm_campaign: "truckkort-gbg" },
    website: "",
    ...overrides,
  };
}

let errorSpy: ReturnType<typeof vi.spyOn>;
let warnSpy: ReturnType<typeof vi.spyOn>;

const logged = (spy: ReturnType<typeof vi.spyOn>) =>
  spy.mock.calls.map((args: unknown[]) => args.map(String).join(" ")).join("\n");

beforeEach(() => {
  vi.stubEnv("POCKETBASE_URL", "https://pb.example.test");
  vi.stubEnv("POCKETBASE_ADMIN_EMAIL", "admin@example.test");
  vi.stubEnv("POCKETBASE_ADMIN_PASSWORD", "secret");
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.stubEnv("MAIL_FROM", "Leads <leads@truckkort.se>");
  vi.stubEnv("MAIL_TO", "owner@example.test");

  mocks.create.mockReset().mockResolvedValue({ id: "rec1" });
  mocks.authWithPassword.mockReset().mockResolvedValue({ token: "t" });
  mocks.send.mockReset().mockResolvedValue({ data: { id: "mail1" }, error: null });
  mocks.pbUrls.length = 0;

  resetPbClient();
  resetRateLimit();
  errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("submitLead – lyckat flöde", () => {
  it("sparar leadet i PocketBase och mejlar ägaren", async () => {
    const result = await submitLead(validInput(), meta);

    expect(result).toEqual({ ok: true });

    expect(mocks.pbUrls).toEqual(["https://pb.example.test"]);
    expect(mocks.authWithPassword).toHaveBeenCalledWith("admin@example.test", "secret");
    expect(mocks.create).toHaveBeenCalledTimes(1);
    expect(mocks.create).toHaveBeenCalledWith("leads", {
      site: "truckkort.se",
      name: "Anna Andersson",
      company: "Andersson Bygg AB",
      email: "anna@example.se",
      phone: "070-123 45 67",
      city: "Göteborg",
      participants: 12,
      wanted_date: "vecka 12",
      message: "Behörighet: B\n\nVi har mest motviktstruckar på lagret.",
      source_page: "truckkort-goteborg",
      utm: { utm_source: "google", utm_campaign: "truckkort-gbg" },
      ip: "203.0.113.7",
      user_agent: "Vitest/1.0",
      status: "new",
    });

    expect(mocks.send).toHaveBeenCalledTimes(1);
    const mail = mocks.send.mock.calls[0][0];
    expect(mail.from).toBe("Leads <leads@truckkort.se>");
    expect(mail.to).toEqual(["owner@example.test"]);
    expect(mail.replyTo).toBe("anna@example.se");
    expect(mail.subject).toBe(
      "Ny offertförfrågan: Andersson Bygg AB, Göteborg, 12 personer, behörighet B"
    );
    for (const value of [
      "Anna Andersson",
      "070-123 45 67",
      "vecka 12",
      "Behörighet: B",
      "Vi har mest motviktstruckar på lagret.",
      "truckkort-goteborg",
      "utm_source=google",
    ]) {
      expect(mail.text).toContain(value);
      expect(mail.html).toContain(value);
    }
  });

  it("stöder flera mottagare i MAIL_TO", async () => {
    vi.stubEnv("MAIL_TO", "a@example.test, b@example.test");
    await submitLead(validInput(), meta);
    expect(mocks.send.mock.calls[0][0].to).toEqual(["a@example.test", "b@example.test"]);
  });

  it("loggar in i PocketBase en gång och återanvänder klienten", async () => {
    await submitLead(validInput(), meta);
    await submitLead(validInput(), { ...meta, ip: "198.51.100.1" });
    expect(mocks.authWithPassword).toHaveBeenCalledTimes(1);
    expect(mocks.create).toHaveBeenCalledTimes(2);
  });
});

describe("submitLead – validering", () => {
  it("avvisar ogiltiga fält med fältfel och sparar/mejlar inget", async () => {
    const result = await submitLead(
      validInput({ email: "inte-en-adress", phone: "abc", participants: "0", name: "" }),
      meta
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(Object.keys(result.fieldErrors ?? {}).sort()).toEqual(
      ["email", "name", "participants", "phone"].sort()
    );
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it("kräver ort och antal personer men inte företag, behörighet, period eller meddelande", async () => {
    const missingRequired = await submitLead(validInput({ city: "", participants: "" }), meta);
    expect(missingRequired.ok).toBe(false);

    const optionalEmpty = await submitLead(
      validInput({ company: undefined, license: undefined, wanted_date: undefined, message: undefined }),
      { ...meta, ip: "198.51.100.2" }
    );
    expect(optionalEmpty).toEqual({ ok: true });
    expect(mocks.create.mock.calls[0][1]).toMatchObject({
      company: "",
      wanted_date: "",
      message: "",
    });
  });

  it("avvisar inte ett lead för att dolda fält har konstiga värden", async () => {
    const result = await submitLead(
      validInput({ source_page: "<script>", utm: "inte ett objekt" }),
      meta
    );
    expect(result).toEqual({ ok: true });
    expect(mocks.create.mock.calls[0][1]).toMatchObject({ source_page: "", utm: {} });
  });

  it("avvisar input som inte är ett objekt", async () => {
    expect((await submitLead(null, meta)).ok).toBe(false);
    expect((await submitLead("hej", meta)).ok).toBe(false);
  });
});

describe("submitLead – behörighet", () => {
  it("lägger behörigheten ensam i message när inget meddelande skrivits", async () => {
    await submitLead(validInput({ license: "vet inte", message: "" }), meta);
    expect(mocks.create.mock.calls[0][1].message).toBe("Behörighet: vet inte");
    expect(mocks.send.mock.calls[0][0].subject).toContain("behörighet vet inte");
  });

  it("lämnar message orört och ämnet utan behörighet när ingen valts", async () => {
    await submitLead(validInput({ license: "", participants: "1" }), meta);
    expect(mocks.create.mock.calls[0][1].message).toBe("Vi har mest motviktstruckar på lagret.");
    expect(mocks.send.mock.calls[0][0].subject).toBe(
      "Ny offertförfrågan: Andersson Bygg AB, Göteborg, 1 person"
    );
  });

  it("avvisar okänd behörighet", async () => {
    const result = await submitLead(validInput({ license: "E" }), meta);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(Object.keys(result.fieldErrors ?? {})).toEqual(["license"]);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("håller message inom collectionens 2000 tecken", async () => {
    const tooLong = await submitLead(validInput({ message: "x".repeat(MESSAGE_MAX + 1) }), meta);
    expect(tooLong.ok).toBe(false);

    await submitLead(validInput({ license: "vet inte", message: "x".repeat(MESSAGE_MAX) }), meta);
    expect(mocks.create.mock.calls[0][1].message.length).toBeLessThanOrEqual(2000);
  });
});

describe("submitLead – honeypot", () => {
  it("låtsas lyckas men sparar och mejlar inget när honeypot är ifylld", async () => {
    const result = await submitLead(validInput({ website: "http://spam.example" }), meta);

    expect(result).toEqual({ ok: true });
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.send).not.toHaveBeenCalled();
    expect(logged(warnSpy)).toContain("honeypot");
  });
});

describe("submitLead – rate-limit", () => {
  it(`släpper igenom ${RATE_LIMIT.max} förfrågningar per IP och stoppar nästa`, async () => {
    for (let i = 0; i < RATE_LIMIT.max; i++) {
      expect(await submitLead(validInput(), meta)).toEqual({ ok: true });
    }
    const blocked = await submitLead(validInput(), meta);
    expect(blocked.ok).toBe(false);
    expect(mocks.create).toHaveBeenCalledTimes(RATE_LIMIT.max);

    // En annan IP påverkas inte.
    expect(await submitLead(validInput(), { ...meta, ip: "198.51.100.9" })).toEqual({ ok: true });
  });

  it("räknar även honeypot-träffar mot gränsen", async () => {
    for (let i = 0; i < RATE_LIMIT.max; i++) {
      await submitLead(validInput({ website: "spam" }), meta);
    }
    expect((await submitLead(validInput(), meta)).ok).toBe(false);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("släpper igen när fönstret har passerat", () => {
    let t = 0;
    const limiter = createRateLimiter({ max: 2, windowMs: 1000, now: () => t });
    expect(limiter.hit("ip")).toBe(true);
    expect(limiter.hit("ip")).toBe(true);
    expect(limiter.hit("ip")).toBe(false);
    t = 1001;
    expect(limiter.hit("ip")).toBe(true);
  });
});

describe("submitLead – fel i PocketBase eller Resend", () => {
  it("visar tack om PocketBase misslyckas men mejlet går iväg, och loggar felet", async () => {
    mocks.create.mockRejectedValue(new Error("PB nere"));

    expect(await submitLead(validInput(), meta)).toEqual({ ok: true });
    expect(mocks.send).toHaveBeenCalledTimes(1);
    expect(logged(errorSpy)).toContain("kunde inte spara lead i PocketBase: PB nere");
  });

  it("visar tack om mejlet misslyckas men leadet sparas, och loggar felet", async () => {
    mocks.send.mockResolvedValue({
      data: null,
      error: { name: "validation_error", message: "domänen är inte verifierad" },
    });

    expect(await submitLead(validInput(), meta)).toEqual({ ok: true });
    expect(mocks.create).toHaveBeenCalledTimes(1);
    expect(logged(errorSpy)).toContain("domänen är inte verifierad");
  });

  it("visar tack även om Resend kastar", async () => {
    mocks.send.mockRejectedValue(new Error("nätverksfel"));
    expect(await submitLead(validInput(), meta)).toEqual({ ok: true });
    expect(logged(errorSpy)).toContain("nätverksfel");
  });

  it("ger fel till användaren och loggar hela leadet om båda misslyckas", async () => {
    mocks.create.mockRejectedValue(new Error("PB nere"));
    mocks.send.mockRejectedValue(new Error("Resend nere"));

    const result = await submitLead(validInput(), meta);
    expect(result.ok).toBe(false);
    const log = logged(errorSpy);
    expect(log).toContain("LEAD VARKEN SPARAT ELLER MEJLAT");
    expect(log).toContain("anna@example.se");
    expect(log).toContain("070-123 45 67");
  });

  it("loggar tydligt när RESEND-variabler saknas, och sparar ändå", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("MAIL_FROM", "");

    expect(await submitLead(validInput(), meta)).toEqual({ ok: true });
    expect(mocks.create).toHaveBeenCalledTimes(1);
    expect(mocks.send).not.toHaveBeenCalled();
    expect(logged(errorSpy)).toContain("Resend är inte konfigurerat, saknar RESEND_API_KEY, MAIL_FROM");
  });

  it("loggar tydligt när PocketBase-variabler saknas, och mejlar ändå", async () => {
    vi.stubEnv("POCKETBASE_URL", "");
    vi.stubEnv("POCKETBASE_ADMIN_PASSWORD", "");

    expect(await submitLead(validInput(), meta)).toEqual({ ok: true });
    expect(mocks.send).toHaveBeenCalledTimes(1);
    expect(mocks.create).not.toHaveBeenCalled();
    expect(logged(errorSpy)).toContain(
      "PocketBase är inte konfigurerat, saknar POCKETBASE_URL, POCKETBASE_ADMIN_PASSWORD"
    );
  });

  it("försöker logga in i PocketBase igen efter ett misslyckat försök", async () => {
    mocks.authWithPassword.mockRejectedValueOnce(new Error("fel lösenord"));
    await submitLead(validInput(), meta);
    expect(mocks.create).not.toHaveBeenCalled();

    await submitLead(validInput(), meta);
    expect(mocks.authWithPassword).toHaveBeenCalledTimes(2);
    expect(mocks.create).toHaveBeenCalledTimes(1);
  });
});

describe("buildLeadEmail", () => {
  it("escapar HTML och håller ämnesraden på en rad", () => {
    const parsed = leadSubmissionSchema.parse(
      validInput({ name: "<b>Eve</b>", company: "", city: "Malmö\nBcc: x@y", message: "<script>x</script>" })
    );
    const { subject, html, text } = buildLeadEmail(toLeadRecord(parsed, meta));

    expect(subject).not.toMatch(/\n/);
    expect(subject).toContain("<b>Eve</b>"); // ämnet är text, inte HTML
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;x&lt;/script&gt;");
    expect(html).toContain("&lt;b&gt;Eve&lt;/b&gt;");
    expect(text).toContain("<script>x</script>");
  });
});
