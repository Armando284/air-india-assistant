# 006 — Flight Search

- **Status:** Proposed baseline
- **Requirement set:** FLIGHT-001 through FLIGHT-011
- **Priority:** Expected
- **Related:** 003, 007

## 1. Purpose

Allow users to request flight information and receive results from a deterministic mock dataset. Mock data is explicitly permitted by the exercise.

## 2. Scope

### In scope
- Search by origin, destination, and travel date.
- Resolve common city names and IATA airport codes from a small supported airport catalog.
- Validate required search parameters.
- Return structured mock flight results.
- Support follow-up questions about a flight in the current conversation.

### Out of scope
- Booking, ticket issuance, payment, cancellation, or changes.
- Live inventory or real-time fare guarantees.
- Passenger details.
- Claims that mock availability is real.

## 2.1 Mandatory requirements

- **FLIGHT-001:** Search only by the supported origin, destination, and ISO departure date.
- **FLIGHT-002:** Resolve supported city names and IATA codes through a documented airport catalog.
- **FLIGHT-003:** Validate malformed, unsupported, impossible, and same-origin/destination requests.
- **FLIGHT-004:** Resolve relative dates under one documented timezone policy and do not silently substitute a date.
- **FLIGHT-005:** Return typed fixture matches and sort them by departure time.
- **FLIGHT-006:** Return an honest zero-result response when no fixture matches.
- **FLIGHT-007:** Label every flight result as mock/demo data and never imply a purchasable real seat.
- **FLIGHT-008:** Preserve structured results for in-conversation follow-up resolution.
- **FLIGHT-009:** Resolve exactly one matching prior flight or ask for clarification.
- **FLIGHT-010:** Do not infer flight details from free-form prose when structured results are unavailable.
- **FLIGHT-011:** Do not expose booking, payment, cancellation, or ticket-change functionality.

## 3. Search input

The internal search schema should support:
- `origin`: supported city or IATA code.
- `destination`: supported city or IATA code.
- `departureDate`: normalized ISO date (`YYYY-MM-DD`).
- Optional `returnDate` only if round-trip support is implemented.
- Optional passenger count only if the mock data and UX use it.

Use Zod or an equivalent runtime schema to validate all fields. Reject same-origin/destination searches and invalid or unsupported dates.

## 4. Date interpretation

- Resolve relative dates using a single explicit timezone policy, documented in the implementation.
- If the user says “tomorrow” or “next Friday”, convert it deterministically using the current date at request time.
- If date interpretation is ambiguous, ask a clarification question.
- Never silently substitute a different date.
- For the demo dataset, only return flights that match the requested route and date.

## 5. Mock data contract

A flight result should contain, at minimum:
- `id`
- `flightNumber`
- `airline`
- `origin` and `destination` airport objects (`iataCode`, `city`, optional airport name)
- `departureAt` and `arrivalAt` with timezone-aware values
- `durationMinutes`
- `price` with amount and currency
- `cabinClass` where applicable
- `availabilityLabel` only if explicitly represented in the fixture

The UI and assistant must label results as sample/demo data. Do not imply that a seat is actually available or that a fare can be purchased.

## 6. Search behavior

- The model may extract user intent and parameters, but it must not invent results.
- The application validates extracted parameters before calling the flight-search function.
- If required values are missing, ask only for the missing information.
- Return zero results when no fixture matches.
- Sort results by departure time unless a different sort is requested and implemented.
- Keep structured results available to the conversation orchestrator for follow-up references.

## 7. Follow-up behavior

For a message such as “What about the 9:30 flight?”:
- Resolve the reference against the latest relevant structured flight results in the current conversation.
- If exactly one result matches, provide details from that object.
- If multiple results match, ask which one the user means.
- If no relevant prior result exists, ask the user to repeat the route/date or select a result.
- Never reconstruct flight details from a previous natural-language answer when the structured result is unavailable.

## 8. Acceptance criteria

- [ ] User can search by supported origin, destination, and date.
- [ ] Invalid or missing parameters are handled with clarification / validation.
- [ ] Results come only from the fixture or a separately documented real API adapter.
- [ ] No matching flights produces an honest empty result.
- [ ] Results are clearly labeled as mock/demo data.
- [ ] Follow-up references resolve to structured results or trigger clarification.
- [ ] No booking or payment capability is implied.

## 9. Verification

- Unit tests for airport resolution, date parsing, validation, filtering, and sorting.
- Tests for no-result, invalid-route, and ambiguous-date cases.
- Integration test for search followed by a flight-detail follow-up.
- UI test confirming the demo-data disclosure is visible.
