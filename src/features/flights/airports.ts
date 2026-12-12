export type Airport = {
  iataCode: string;
  city: string;
  name: string;
  aliases: readonly string[];
};

function airport(
  iataCode: string,
  city: string,
  name: string,
  aliases: readonly string[] = [],
): Airport {
  return { iataCode, city, name, aliases };
}

/**
 * Small supported airport catalog (FLIGHT-002). Search only accepts origins
 * and destinations that resolve through this list, by IATA code or by city
 * name/alias. An airport being in the catalog does not imply any fixture
 * flight serves it; unsupported routes return honest zero results.
 */
export const AIRPORT_CATALOG: readonly Airport[] = [
  airport("DEL", "Delhi", "Indira Gandhi International Airport", ["New Delhi"]),
  airport("BOM", "Mumbai", "Chhatrapati Shivaji Maharaj International Airport", ["Bombay"]),
  airport("BLR", "Bengaluru", "Kempegowda International Airport", ["Bangalore"]),
  airport("HYD", "Hyderabad", "Rajiv Gandhi International Airport"),
  airport("MAA", "Chennai", "Chennai International Airport", ["Madras"]),
  airport("CCU", "Kolkata", "Netaji Subhas Chandra Bose International Airport", ["Calcutta"]),
  airport("GOI", "Goa", "Dabolim Airport"),
  airport("PNQ", "Pune", "Pune Airport"),
  airport("AMD", "Ahmedabad", "Sardar Vallabhbhai Patel International Airport"),
  airport("COK", "Kochi", "Cochin International Airport"),
  airport("CMB", "Colombo", "Bandaranaike International Airport"),
  airport("DAC", "Dhaka", "Hazrat Shahjalal International Airport"),
  airport("KTM", "Kathmandu", "Tribhuvan International Airport"),
  airport("MLE", "Malé", "Velana International Airport", ["Male"]),
  airport("DXB", "Dubai", "Dubai International Airport"),
  airport("SIN", "Singapore", "Singapore Changi Airport"),
  airport("BKK", "Bangkok", "Suvarnabhumi Airport"),
  airport("KUL", "Kuala Lumpur", "Kuala Lumpur International Airport"),
  airport("HKG", "Hong Kong", "Hong Kong International Airport"),
  airport("LHR", "London", "Heathrow Airport"),
];

function normalizeAirportInput(input: string): string {
  return input.trim().replace(/\s+/gu, " ").toLowerCase();
}

/**
 * Resolves a user-supplied city name, alias, or IATA code to a catalog
 * airport. Returns undefined for unsupported inputs so callers can ask for
 * clarification instead of guessing.
 */
export function resolveAirport(input: string): Airport | undefined {
  const normalized = normalizeAirportInput(input);

  if (normalized.length === 0) {
    return undefined;
  }

  if (/^[a-z]{3}$/u.test(normalized)) {
    const code = normalized.toUpperCase();
    return AIRPORT_CATALOG.find((entry) => entry.iataCode === code);
  }

  return AIRPORT_CATALOG.find(
    (entry) =>
      entry.city.toLowerCase() === normalized ||
      entry.aliases.some((alias) => alias.toLowerCase() === normalized),
  );
}
