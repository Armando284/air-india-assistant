import { describe, expect, it } from "vitest";

import { flightResultSchema, type FlightResult } from "@/features/chat/types";

import { resolveAirport } from "./airports";
import {
  flightSearchInputSchema,
  parseFlightSearchInput,
  resolveFlightFollowUp,
  resolveRelativeDate,
  searchFlights,
  type ResolvedFlightSearch,
} from "./flight-search";

// Saturday 2026-12-12, 10:00 IST (04:30 UTC) in the demo timezone.
const NOW = new Date("2026-12-12T10:00:00+05:30");

function mustParse(raw: unknown): ResolvedFlightSearch {
  const result = parseFlightSearchInput(raw, NOW);
  if (!result.ok) {
    throw new Error(`expected successful parse, got ${JSON.stringify(result.issues)}`);
  }
  return result.query;
}

function issueCodes(raw: unknown): string[] {
  const result = parseFlightSearchInput(raw, NOW);
  if (result.ok) {
    throw new Error("expected parse failure");
  }
  return result.issues.map((issue) => issue.code);
}

describe("resolveAirport", () => {
  it("resolves IATA codes case-insensitively", () => {
    expect(resolveAirport("DEL")?.city).toBe("Delhi");
    expect(resolveAirport("bom")?.iataCode).toBe("BOM");
  });

  it("resolves city names and aliases", () => {
    expect(resolveAirport("Mumbai")?.iataCode).toBe("BOM");
    expect(resolveAirport("New Delhi")?.iataCode).toBe("DEL");
    expect(resolveAirport("Bombay")?.iataCode).toBe("BOM");
    expect(resolveAirport("Bangalore")?.iataCode).toBe("BLR");
  });

  it("returns undefined for unsupported airports", () => {
    expect(resolveAirport("Atlantis")).toBeUndefined();
    expect(resolveAirport("XXX")).toBeUndefined();
    expect(resolveAirport("")).toBeUndefined();
  });

  it("tolerates surrounding whitespace, case, and repeated inner spaces", () => {
    expect(resolveAirport("  delhi  ")?.iataCode).toBe("DEL");
    expect(resolveAirport("DELHI")?.iataCode).toBe("DEL");
    expect(resolveAirport("New  Delhi")?.iataCode).toBe("DEL");
    expect(resolveAirport(" bom ")?.iataCode).toBe("BOM");
  });

  it("does not guess from partial or decorated names", () => {
    expect(resolveAirport("Delhi Airport")).toBeUndefined();
    expect(resolveAirport("Delh")).toBeUndefined();
    expect(resolveAirport("d e l")).toBeUndefined();
  });
});

describe("resolveRelativeDate (demo timezone Asia/Kolkata)", () => {
  it("resolves today, tomorrow, and day after tomorrow", () => {
    expect(resolveRelativeDate("today", NOW)).toBe("2026-12-12");
    expect(resolveRelativeDate("tomorrow", NOW)).toBe("2026-12-13");
    expect(resolveRelativeDate("day after tomorrow", NOW)).toBe("2026-12-14");
  });

  it("resolves a bare weekday to the next such day strictly after today", () => {
    // NOW is a Saturday.
    expect(resolveRelativeDate("sunday", NOW)).toBe("2026-12-13");
    expect(resolveRelativeDate("saturday", NOW)).toBe("2026-12-19");
    expect(resolveRelativeDate("Friday", NOW)).toBe("2026-12-18");
  });

  it("does not guess ambiguous weekday expressions", () => {
    expect(resolveRelativeDate("next friday", NOW)).toBeUndefined();
    expect(resolveRelativeDate("this friday", NOW)).toBeUndefined();
    expect(resolveRelativeDate("someday", NOW)).toBeUndefined();
  });

  it("uses the demo timezone date near midnight UTC", () => {
    // 19:00 UTC is 00:30 IST on the next calendar day.
    const afterMidnightIst = new Date("2026-12-12T19:00:00Z");
    expect(resolveRelativeDate("today", afterMidnightIst)).toBe("2026-12-13");
    expect(resolveRelativeDate("tomorrow", afterMidnightIst)).toBe("2026-12-14");
  });
});

describe("flightSearchInputSchema", () => {
  it("accepts a minimal valid input", () => {
    expect(
      flightSearchInputSchema.safeParse({
        origin: "DEL",
        destination: "BOM",
        departureDate: "2026-12-13",
      }).success,
    ).toBe(true);
  });

  it("rejects extra fields and empty strings", () => {
    expect(
      flightSearchInputSchema.safeParse({
        origin: "DEL",
        destination: "BOM",
        departureDate: "2026-12-13",
        passengers: 2,
      }).success,
    ).toBe(false);
    expect(
      flightSearchInputSchema.safeParse({
        origin: "",
        destination: "BOM",
        departureDate: "2026-12-13",
      }).success,
    ).toBe(false);
    expect(
      flightSearchInputSchema.safeParse({
        origin: "DEL",
        destination: "BOM",
        departureDate: "   ",
      }).success,
    ).toBe(false);
  });
});

describe("parseFlightSearchInput", () => {
  it("accepts IATA codes with an ISO date", () => {
    const query = mustParse({ origin: "DEL", destination: "BOM", departureDate: "2026-12-13" });

    expect(query.origin.iataCode).toBe("DEL");
    expect(query.destination.iataCode).toBe("BOM");
    expect(query.departureDate).toBe("2026-12-13");
  });

  it("accepts city names with a relative date and resolves it", () => {
    const query = mustParse({
      origin: "delhi",
      destination: "Mumbai",
      departureDate: "tomorrow",
    });

    expect(query.departureDate).toBe("2026-12-13");
  });

  it("reports missing fields", () => {
    expect(issueCodes({ origin: "DEL", departureDate: "2026-12-13" })).toContain(
      "missing_field",
    );
    expect(issueCodes(null)).toEqual(
      expect.arrayContaining(["invalid_field"]),
    );
  });

  it("reports unsupported airports", () => {
    expect(
      issueCodes({ origin: "Atlantis", destination: "BOM", departureDate: "2026-12-13" }),
    ).toEqual(["unsupported_airport"]);
  });

  it("rejects same origin and destination after resolution", () => {
    expect(
      issueCodes({ origin: "DEL", destination: "New Delhi", departureDate: "2026-12-13" }),
    ).toEqual(["same_origin_destination"]);
  });

  it("rejects impossible ISO dates", () => {
    expect(
      issueCodes({ origin: "DEL", destination: "BOM", departureDate: "2026-02-30" }),
    ).toEqual(["invalid_date"]);
  });

  it("rejects past dates without substituting another date", () => {
    expect(
      issueCodes({ origin: "DEL", destination: "BOM", departureDate: "2026-12-11" }),
    ).toEqual(["date_in_past"]);
  });

  it("flags ambiguous relative dates for clarification", () => {
    expect(
      issueCodes({ origin: "DEL", destination: "BOM", departureDate: "next Friday" }),
    ).toEqual(["ambiguous_date"]);
  });

  it("rejects unparseable dates", () => {
    expect(
      issueCodes({ origin: "DEL", destination: "BOM", departureDate: "someday" }),
    ).toEqual(["invalid_date"]);
  });

  it("reports invalid fields for empty strings and unsupported extra fields", () => {
    expect(
      issueCodes({ origin: "", destination: "BOM", departureDate: "2026-12-13" }),
    ).toContain("invalid_field");
    expect(
      issueCodes({
        origin: "DEL",
        destination: "BOM",
        departureDate: "2026-12-13",
        passengers: 2,
      }),
    ).toContain("invalid_field");
  });

  it("collects multiple resolution issues at once", () => {
    const result = parseFlightSearchInput(
      { origin: "Atlantis", destination: "BOM", departureDate: "2026-02-30" },
      NOW,
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.map((issue) => issue.code)).toEqual([
        "unsupported_airport",
        "invalid_date",
      ]);
    }
  });
});

describe("searchFlights", () => {
  it("returns fixture matches sorted by departure time", () => {
    const results = searchFlights(
      mustParse({ origin: "DEL", destination: "BOM", departureDate: "2026-12-12" }),
      NOW,
    );

    expect(results.map((flight) => flight.flightNumber)).toEqual([
      "AI101",
      "AI203",
      "AI309",
    ]);
    expect(results[0]?.departureTime).toBe("2026-12-12T06:00:00+05:30");
    expect(results[2]?.departureTime).toBe("2026-12-12T18:15:00+05:30");
  });

  it("labels every result as mock data in the shared chat contract", () => {
    const results = searchFlights(
      mustParse({ origin: "DEL", destination: "BOM", departureDate: "2026-12-12" }),
      NOW,
    );

    for (const flight of results) {
      expect(flight.isMockData).toBe(true);
      expect(flightResultSchema.safeParse(flight).success).toBe(true);
    }
    expect(results[0]?.duration).toBe("PT2H15M");
    expect(results[0]?.priceLabel).toBe("INR 6,499");
    expect(results[0]?.origin).toBe("DEL");
    expect(results[0]?.destination).toBe("BOM");
  });

  it("matches relative-date searches against the materialized fixtures", () => {
    const results = searchFlights(
      mustParse({ origin: "Delhi", destination: "Mumbai", departureDate: "tomorrow" }),
      NOW,
    );

    expect(results).toHaveLength(2);
    expect(results[0]?.departureTime.startsWith("2026-12-13T06:00")).toBe(true);
  });

  it("returns only flights for the exact route", () => {
    const results = searchFlights(
      mustParse({ origin: "BOM", destination: "DEL", departureDate: "2026-12-12" }),
      NOW,
    );

    expect(results.map((flight) => flight.flightNumber)).toEqual(["AI102"]);
  });

  it("returns an honest empty array when no fixture matches the route", () => {
    const results = searchFlights(
      mustParse({ origin: "DEL", destination: "London", departureDate: "2026-12-12" }),
      NOW,
    );

    expect(results).toEqual([]);
  });

  it("returns an honest empty array when no fixture matches the date", () => {
    const results = searchFlights(
      mustParse({ origin: "DEL", destination: "BOM", departureDate: "2026-12-20" }),
      NOW,
    );

    expect(results).toEqual([]);
  });
});

describe("resolveFlightFollowUp", () => {
  const results = searchFlights(
    mustParse({ origin: "DEL", destination: "BOM", departureDate: "2026-12-12" }),
    NOW,
  );

  it("resolves exactly one flight by number, tolerating spacing", () => {
    const byNumber = resolveFlightFollowUp(results, { flightNumber: "AI203" });
    const bySpaced = resolveFlightFollowUp(results, { flightNumber: "AI 203" });

    expect(byNumber.status).toBe("resolved");
    expect(bySpaced.status).toBe("resolved");
    if (byNumber.status === "resolved") {
      expect(byNumber.flight.flightNumber).toBe("AI203");
    }
  });

  it("resolves exactly one flight by departure time", () => {
    const resolution = resolveFlightFollowUp(results, { departureTime: "9:30" });

    expect(resolution.status).toBe("resolved");
    if (resolution.status === "resolved") {
      expect(resolution.flight.flightNumber).toBe("AI203");
    }
  });

  it("reports ambiguity when several flights match", () => {
    const duplicate: FlightResult = {
      ...(results[0] as FlightResult),
      id: "duplicate-copy",
      flightNumber: "AI999",
    };
    const withDuplicate = [...results, duplicate];

    const resolution = resolveFlightFollowUp(withDuplicate, { departureTime: "06:00" });

    expect(resolution.status).toBe("ambiguous");
    if (resolution.status === "ambiguous") {
      expect(resolution.matches).toHaveLength(2);
    }
  });

  it("cannot resolve unknown flights or missing criteria", () => {
    expect(resolveFlightFollowUp(results, { flightNumber: "AI999" }).status).toBe("none");
    expect(resolveFlightFollowUp(results, {}).status).toBe("none");
    expect(resolveFlightFollowUp([], { flightNumber: "AI101" }).status).toBe("none");
  });
});
