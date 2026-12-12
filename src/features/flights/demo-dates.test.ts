import { describe, expect, it } from "vitest";

import {
  addDaysToYmd,
  demoLocalTimeToInstantMs,
  formatDemoDateTime,
  isRealIsoDate,
  todayInDemoTimezone,
  weekdayOfYmd,
} from "./demo-dates";

describe("todayInDemoTimezone", () => {
  it("uses the IST calendar date on both sides of midnight IST", () => {
    // 18:29 UTC = 23:59 IST same day; 18:30 UTC = 00:00 IST next day.
    expect(todayInDemoTimezone(new Date("2026-12-12T18:29:00Z"))).toBe("2026-12-12");
    expect(todayInDemoTimezone(new Date("2026-12-12T18:30:00Z"))).toBe("2026-12-13");
  });

  it("is stable across the UTC day boundary when IST date is unchanged", () => {
    expect(todayInDemoTimezone(new Date("2026-12-12T04:30:00Z"))).toBe("2026-12-12");
    expect(todayInDemoTimezone(new Date("2026-12-12T00:00:00Z"))).toBe("2026-12-12");
  });
});

describe("addDaysToYmd", () => {
  it("rolls over months and years", () => {
    expect(addDaysToYmd("2026-01-31", 1)).toBe("2026-02-01");
    expect(addDaysToYmd("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysToYmd("2026-12-12", 30)).toBe("2027-01-11");
  });

  it("handles leap years", () => {
    expect(addDaysToYmd("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDaysToYmd("2026-02-28", 1)).toBe("2026-03-01");
  });

  it("supports zero and negative offsets", () => {
    expect(addDaysToYmd("2026-12-12", 0)).toBe("2026-12-12");
    expect(addDaysToYmd("2026-03-01", -1)).toBe("2026-02-28");
  });
});

describe("weekdayOfYmd", () => {
  it("matches known calendar weekdays", () => {
    // 2026-12-12 is a Saturday; 2026-12-13 is a Sunday.
    expect(weekdayOfYmd("2026-12-12")).toBe(6);
    expect(weekdayOfYmd("2026-12-13")).toBe(0);
    expect(weekdayOfYmd("2026-12-18")).toBe(5);
  });
});

describe("isRealIsoDate", () => {
  it("accepts real dates including leap days", () => {
    expect(isRealIsoDate("2026-12-12")).toBe(true);
    expect(isRealIsoDate("2028-02-29")).toBe(true);
  });

  it("rejects impossible or malformed dates", () => {
    expect(isRealIsoDate("2026-02-29")).toBe(false);
    expect(isRealIsoDate("2026-02-30")).toBe(false);
    expect(isRealIsoDate("2026-13-01")).toBe(false);
    expect(isRealIsoDate("2026-1-5")).toBe(false);
    expect(isRealIsoDate("2026/12/12")).toBe(false);
    expect(isRealIsoDate("")).toBe(false);
    expect(isRealIsoDate("tomorrow")).toBe(false);
  });
});

describe("demo local time conversion", () => {
  it("converts a demo-local wall time to the correct UTC instant", () => {
    const instant = demoLocalTimeToInstantMs("2026-12-12", "06:00");

    expect(new Date(instant).toISOString()).toBe("2026-12-12T00:30:00.000Z");
  });

  it("round-trips instants through formatDemoDateTime", () => {
    const instant = demoLocalTimeToInstantMs("2026-12-31", "23:45");

    expect(formatDemoDateTime(instant)).toBe("2026-12-31T23:45:00+05:30");
    expect(formatDemoDateTime(instant + 30 * 60_000)).toBe(
      "2027-01-01T00:15:00+05:30",
    );
  });
});
