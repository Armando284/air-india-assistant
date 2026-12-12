import { z } from "zod";

import { flightResultStatusSchema, type FlightResultStatus } from "@/features/chat/types";

import { resolveAirport } from "./airports";
import {
  addDaysToYmd,
  demoLocalTimeToInstantMs,
  formatDemoDateTime,
} from "./demo-dates";

export type CabinClass = "Economy" | "Premium Economy" | "Business";

const cabinClassSchema = z.enum(["Economy", "Premium Economy", "Business"]);

const mockFlightTemplateSchema = z
  .object({
    id: z.string().trim().min(1),
    flightNumber: z.string().regex(/^AI\d+$/u, "must be an Air India style flight number"),
    origin: z.string().trim().length(3),
    destination: z.string().trim().length(3),
    dayOffset: z.number().int().min(0).max(30),
    departureTimeLocal: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/u),
    durationMinutes: z.number().int().positive().max(1440),
    cabinClass: cabinClassSchema,
    priceAmountInr: z.number().int().positive(),
    status: flightResultStatusSchema,
  })
  .strict()
  .superRefine((template, ctx) => {
    const origin = resolveAirport(template.origin);
    const destination = resolveAirport(template.destination);

    if (!origin) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["origin"],
        message: `origin ${template.origin} is not in the airport catalog`,
      });
    }
    if (!destination) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["destination"],
        message: `destination ${template.destination} is not in the airport catalog`,
      });
    }
    if (origin && destination && origin.iataCode === destination.iataCode) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["destination"],
        message: "origin and destination must differ",
      });
    }
  });

export type MockFlightTemplate = z.infer<typeof mockFlightTemplateSchema>;

/**
 * Deterministic mock dataset (TD-006, FLIGHT-005/FLIGHT-007).
 *
 * Templates are version-controlled fixtures with a day offset relative to
 * "today" in the demo timezone instead of fixed calendar dates, so the demo
 * search keeps returning results whenever it is evaluated; the materialized
 * flights are still fully deterministic for a given request time. Fixed
 * calendar dates would silently go stale and break "tomorrow" searches.
 *
 * Some same-route templates are intentionally listed out of chronological
 * order; searchFlights is responsible for sorting by departure time.
 */
const RAW_TEMPLATES: readonly MockFlightTemplate[] = [
  { id: "ai203-del-bom", flightNumber: "AI203", origin: "DEL", destination: "BOM", dayOffset: 0, departureTimeLocal: "09:30", durationMinutes: 140, cabinClass: "Economy", priceAmountInr: 7200, status: "scheduled" },
  { id: "ai101-del-bom", flightNumber: "AI101", origin: "DEL", destination: "BOM", dayOffset: 0, departureTimeLocal: "06:00", durationMinutes: 135, cabinClass: "Economy", priceAmountInr: 6499, status: "scheduled" },
  { id: "ai309-del-bom", flightNumber: "AI309", origin: "DEL", destination: "BOM", dayOffset: 0, departureTimeLocal: "18:15", durationMinutes: 135, cabinClass: "Economy", priceAmountInr: 6999, status: "scheduled" },
  { id: "ai101-del-bom-d1", flightNumber: "AI101", origin: "DEL", destination: "BOM", dayOffset: 1, departureTimeLocal: "06:00", durationMinutes: 135, cabinClass: "Economy", priceAmountInr: 6599, status: "scheduled" },
  { id: "ai203-del-bom-d1", flightNumber: "AI203", origin: "DEL", destination: "BOM", dayOffset: 1, departureTimeLocal: "09:30", durationMinutes: 140, cabinClass: "Economy", priceAmountInr: 7250, status: "scheduled" },
  { id: "ai405-del-bom-d2", flightNumber: "AI405", origin: "DEL", destination: "BOM", dayOffset: 2, departureTimeLocal: "13:00", durationMinutes: 138, cabinClass: "Business", priceAmountInr: 18999, status: "scheduled" },
  { id: "ai102-bom-del", flightNumber: "AI102", origin: "BOM", destination: "DEL", dayOffset: 0, departureTimeLocal: "07:00", durationMinutes: 135, cabinClass: "Economy", priceAmountInr: 6299, status: "scheduled" },
  { id: "ai204-bom-del-d1", flightNumber: "AI204", origin: "BOM", destination: "DEL", dayOffset: 1, departureTimeLocal: "10:00", durationMinutes: 138, cabinClass: "Economy", priceAmountInr: 7100, status: "scheduled" },
  { id: "ai306-bom-del-d3", flightNumber: "AI306", origin: "BOM", destination: "DEL", dayOffset: 3, departureTimeLocal: "19:30", durationMinutes: 135, cabinClass: "Premium Economy", priceAmountInr: 12499, status: "scheduled" },
  { id: "ai111-del-blr", flightNumber: "AI111", origin: "DEL", destination: "BLR", dayOffset: 0, departureTimeLocal: "08:00", durationMinutes: 250, cabinClass: "Economy", priceAmountInr: 8999, status: "scheduled" },
  { id: "ai213-del-blr-d1", flightNumber: "AI213", origin: "DEL", destination: "BLR", dayOffset: 1, departureTimeLocal: "15:30", durationMinutes: 255, cabinClass: "Economy", priceAmountInr: 9400, status: "scheduled" },
  { id: "ai317-del-blr-d4", flightNumber: "AI317", origin: "DEL", destination: "BLR", dayOffset: 4, departureTimeLocal: "06:30", durationMinutes: 248, cabinClass: "Business", priceAmountInr: 21999, status: "scheduled" },
  { id: "ai112-blr-del", flightNumber: "AI112", origin: "BLR", destination: "DEL", dayOffset: 0, departureTimeLocal: "09:00", durationMinutes: 252, cabinClass: "Economy", priceAmountInr: 8799, status: "delayed" },
  { id: "ai214-blr-del-d2", flightNumber: "AI214", origin: "BLR", destination: "DEL", dayOffset: 2, departureTimeLocal: "17:00", durationMinutes: 250, cabinClass: "Economy", priceAmountInr: 9100, status: "scheduled" },
  { id: "ai109-del-goi", flightNumber: "AI109", origin: "DEL", destination: "GOI", dayOffset: 0, departureTimeLocal: "11:00", durationMinutes: 170, cabinClass: "Economy", priceAmountInr: 7999, status: "scheduled" },
  { id: "ai211-del-goi-d2", flightNumber: "AI211", origin: "DEL", destination: "GOI", dayOffset: 2, departureTimeLocal: "08:30", durationMinutes: 172, cabinClass: "Economy", priceAmountInr: 8450, status: "scheduled" },
  { id: "ai115-bom-goi-d1", flightNumber: "AI115", origin: "BOM", destination: "GOI", dayOffset: 1, departureTimeLocal: "09:15", durationMinutes: 75, cabinClass: "Economy", priceAmountInr: 4999, status: "scheduled" },
  { id: "ai217-bom-goi-d3", flightNumber: "AI217", origin: "BOM", destination: "GOI", dayOffset: 3, departureTimeLocal: "18:45", durationMinutes: 72, cabinClass: "Economy", priceAmountInr: 5299, status: "scheduled" },
  { id: "ai119-del-sin", flightNumber: "AI119", origin: "DEL", destination: "SIN", dayOffset: 0, departureTimeLocal: "07:30", durationMinutes: 345, cabinClass: "Economy", priceAmountInr: 18999, status: "scheduled" },
  { id: "ai221-del-sin-d2", flightNumber: "AI221", origin: "DEL", destination: "SIN", dayOffset: 2, departureTimeLocal: "10:00", durationMinutes: 350, cabinClass: "Premium Economy", priceAmountInr: 28999, status: "scheduled" },
  { id: "ai120-sin-del-d1", flightNumber: "AI120", origin: "SIN", destination: "DEL", dayOffset: 1, departureTimeLocal: "09:00", durationMinutes: 340, cabinClass: "Economy", priceAmountInr: 18499, status: "scheduled" },
  { id: "ai121-del-dxb", flightNumber: "AI121", origin: "DEL", destination: "DXB", dayOffset: 0, departureTimeLocal: "05:30", durationMinutes: 215, cabinClass: "Economy", priceAmountInr: 12499, status: "scheduled" },
  { id: "ai223-del-dxb-d3", flightNumber: "AI223", origin: "DEL", destination: "DXB", dayOffset: 3, departureTimeLocal: "21:00", durationMinutes: 220, cabinClass: "Economy", priceAmountInr: 12999, status: "scheduled" },
  { id: "ai107-hyd-bom", flightNumber: "AI107", origin: "HYD", destination: "BOM", dayOffset: 0, departureTimeLocal: "12:00", durationMinutes: 110, cabinClass: "Economy", priceAmountInr: 5999, status: "scheduled" },
  { id: "ai209-hyd-bom-d2", flightNumber: "AI209", origin: "HYD", destination: "BOM", dayOffset: 2, departureTimeLocal: "08:00", durationMinutes: 112, cabinClass: "Economy", priceAmountInr: 6199, status: "scheduled" },
];

export const MOCK_FLIGHT_TEMPLATES: readonly MockFlightTemplate[] =
  z.array(mockFlightTemplateSchema).parse(RAW_TEMPLATES);

export type MaterializedMockFlight = {
  id: string;
  flightNumber: string;
  origin: string;
  destination: string;
  departureDateYmd: string;
  departureAt: string;
  arrivalAt: string;
  departureInstantMs: number;
  durationMinutes: number;
  cabinClass: CabinClass;
  priceAmountInr: number;
  status: FlightResultStatus;
};

function materializeTemplate(
  template: MockFlightTemplate,
  departureDateYmd: string,
): MaterializedMockFlight {
  const departureInstantMs = demoLocalTimeToInstantMs(
    departureDateYmd,
    template.departureTimeLocal,
  );

  return {
    id: `${template.id}@${departureDateYmd}`,
    flightNumber: template.flightNumber,
    origin: template.origin,
    destination: template.destination,
    departureDateYmd,
    departureAt: formatDemoDateTime(departureInstantMs),
    arrivalAt: formatDemoDateTime(
      departureInstantMs + template.durationMinutes * 60_000,
    ),
    departureInstantMs,
    durationMinutes: template.durationMinutes,
    cabinClass: template.cabinClass,
    priceAmountInr: template.priceAmountInr,
    status: template.status,
  };
}

/**
 * Materializes fixture templates for the calendar date in the demo timezone
 * that contains `now`. Callers pass the already-resolved "today" so the
 * dataset stays a pure function of its inputs.
 */
export function materializeMockFlight(
  template: MockFlightTemplate,
  todayYmd: string,
): MaterializedMockFlight {
  return materializeTemplate(template, addDaysToYmd(todayYmd, template.dayOffset));
}
