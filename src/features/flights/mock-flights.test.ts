import { describe, expect, it } from "vitest";

import { resolveAirport } from "./airports";
import {
  MOCK_FLIGHT_TEMPLATES,
  materializeMockFlight,
} from "./mock-flights";

describe("mock flight dataset integrity", () => {
  it("loads a non-trivial fixture set with unique ids", () => {
    expect(MOCK_FLIGHT_TEMPLATES.length).toBeGreaterThanOrEqual(20);

    const ids = MOCK_FLIGHT_TEMPLATES.map((template) => template.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("only uses catalog airports with different origin and destination", () => {
    for (const template of MOCK_FLIGHT_TEMPLATES) {
      expect(resolveAirport(template.origin)?.iataCode).toBe(template.origin);
      expect(resolveAirport(template.destination)?.iataCode).toBe(
        template.destination,
      );
      expect(template.origin).not.toBe(template.destination);
      expect(template.flightNumber).toMatch(/^AI\d+$/u);
      expect(template.dayOffset).toBeGreaterThanOrEqual(0);
      expect(template.priceAmountInr).toBeGreaterThan(0);
    }
  });

  it("covers the DEL to BOM route on day offsets 0, 1, and 2", () => {
    const offsets = MOCK_FLIGHT_TEMPLATES.filter(
      (template) => template.origin === "DEL" && template.destination === "BOM",
    ).map((template) => template.dayOffset);

    expect(new Set(offsets)).toEqual(new Set([0, 1, 2]));
  });
});

describe("materializeMockFlight", () => {
  const template = MOCK_FLIGHT_TEMPLATES[0] as (typeof MOCK_FLIGHT_TEMPLATES)[number];

  it("materializes deterministically for a given today", () => {
    const first = materializeMockFlight(template, "2026-12-12");
    const second = materializeMockFlight(template, "2026-12-12");

    expect(second).toEqual(first);
    expect(first.id).toContain("@2026-12-");
    expect(first.departureAt).toMatch(/\+05:30$/u);
    expect(first.arrivalAt).toMatch(/\+05:30$/u);
  });

  it("applies the template day offset to the departure date", () => {
    const offsetTwo = MOCK_FLIGHT_TEMPLATES.find(
      (entry) => entry.dayOffset === 2,
    );
    expect(offsetTwo).toBeDefined();

    const flight = materializeMockFlight(
      offsetTwo as NonNullable<typeof offsetTwo>,
      "2026-12-12",
    );

    expect(flight.departureDateYmd).toBe("2026-12-14");
    expect(flight.departureAt.startsWith("2026-12-14T")).toBe(true);
  });

  it("places arrival exactly durationMinutes after departure", () => {
    const flight = materializeMockFlight(template, "2026-12-12");
    const diffMinutes =
      (Date.parse(flight.arrivalAt) - Date.parse(flight.departureAt)) / 60_000;

    expect(diffMinutes).toBe(template.durationMinutes);
    expect(flight.departureInstantMs).toBe(Date.parse(flight.departureAt));
  });
});
