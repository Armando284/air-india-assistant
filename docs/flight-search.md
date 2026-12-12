# Flight Search (Mock Dataset)

- **Status:** Implemented (domain layer, wired into the chat path by the #19 orchestrator)
- **Related specifications:** `specs/006-flight-search.md` (FLIGHT-001 to FLIGHT-011)
- **Implementation:** `src/features/flights/` (`airports.ts`, `mock-flights.ts`, `demo-dates.ts`, `flight-search.ts`)

## 1. Airport catalog (FLIGHT-002)

`AIRPORT_CATALOG` in `src/features/flights/airports.ts` is the only source of supported airports. `resolveAirport` accepts an IATA code (case-insensitive) or a city name/alias:

| IATA | City | IATA | City |
|---|---|---|---|
| DEL | Delhi (alias: New Delhi) | COK | Kochi |
| BOM | Mumbai (alias: Bombay) | CMB | Colombo |
| BLR | Bengaluru (alias: Bangalore) | DAC | Dhaka |
| HYD | Hyderabad | KTM | Kathmandu |
| MAA | Chennai (alias: Madras) | MLE | Malé (alias: Male) |
| CCU | Kolkata (alias: Calcutta) | DXB | Dubai |
| GOI | Goa | SIN | Singapore |
| PNQ | Pune | BKK | Bangkok |
| AMD | Ahmedabad | KUL | Kuala Lumpur |
|  |  | HKG | Hong Kong |
|  |  | LHR | London |

Being in the catalog does not imply a fixture flight serves the airport; unsupported routes return honest zero results.

## 2. Search input and validation (FLIGHT-001, FLIGHT-003)

`parseFlightSearchInput(raw, now)` validates raw input with a strict Zod schema (`origin`, `destination`, `departureDate` — all required non-empty strings), then resolves airports and the date. All applicable issues are collected and returned as typed codes so callers can ask only for what is missing:

- `missing_field` / `invalid_field` — absent or non-string parameters
- `unsupported_airport` — origin/destination not in the catalog
- `same_origin_destination` — both sides resolve to the same airport
- `invalid_date` — not a real calendar date, or not an understood expression
- `ambiguous_date` — e.g. "next Friday", which is never guessed
- `date_in_past` — a real date before today in the demo timezone

## 3. Date policy (FLIGHT-004, TD-012, OQ-003)

Relative dates resolve in the fixed demo timezone **Asia/Kolkata** (UTC+05:30, no DST) — never the server or visitor timezone — against the current date at request time:

- `today`, `tomorrow`, `day after tomorrow`
- a bare weekday name (`friday`) = the next such weekday strictly after today (1–7 days ahead)
- `next <weekday>` / `this <weekday>` are **ambiguous by design** and return a clarification issue; no date is ever silently substituted
- ISO `YYYY-MM-DD` dates must be real calendar dates and not in the past

## 4. Mock dataset (FLIGHT-005, FLIGHT-006, FLIGHT-007, TD-006)

25 version-controlled fixture templates in `mock-flights.ts` across 9 routes (DEL↔BOM, DEL↔BLR, DEL↔GOI, BOM↔GOI, DEL↔SIN, SIN→DEL, DEL↔DXB, HYD→BOM). Each template carries a flight number, route, local departure time, duration, cabin class, INR price, and status, and is validated by Zod at module load (including catalog membership).

Templates use a **day offset relative to today in the demo timezone** instead of fixed calendar dates, so "tomorrow" searches keep returning results whenever the demo is evaluated; materialization is deterministic for a given request time. Fixed dates would silently go stale.

`searchFlights(query, now)` materializes templates, filters by exact resolved route and ISO date, and sorts by departure time (flight number breaks ties). No match returns an empty array — callers must present that honestly and never substitute other dates/routes. Every result is mapped through the shared `flightResultSchema` with `isMockData: true`, and the UI labels results as sample data (see `src/components/mock-flight-results-preview.test.tsx`).

All fixture times are expressed with the fixed `+05:30` demo offset. This is a documented demo simplification; per-airport operational timezones are out of scope for mock data.

## 5. Follow-up resolution (FLIGHT-008 to FLIGHT-010)

`resolveFlightFollowUp(results, reference)` matches an extracted reference (`flightNumber` and/or `departureTime` as `HH:mm`) against structured `FlightResult`s preserved in the conversation — never against free-form prose:

- exactly one match → `resolved` with that flight
- multiple matches → `ambiguous` (caller asks which flight)
- no match or no criteria → `none` (caller asks the user to repeat route/date or pick a result)

Natural-language extraction of the reference is the orchestrator's job (`docs/ai-orchestration.md` §5); this function is the pure domain contract it calls.

## 6. Limitations

- Search runs through the orchestrator's deterministic extraction; richer flight-card UI is #22 scope.
- No round-trip, multi-city, passenger-count, or fare-class filtering; cabin class and price are descriptive fixture attributes.
- The catalog and fixtures are a small demo subset, not Air India's network.
