/**
 * Place suggestions for the event form's Location, as someone types:
 * Photon (photon.komoot.io), an OpenStreetMap search that needs no API key
 * (so a self-hosted site gets it too), biased toward Kitchener-Waterloo.
 * Each is "Name, street address, city, province postal code" — the form
 * shows the name over the rest. Failures just mean no suggestions.
 */

const ENDPOINT = "https://photon.komoot.io/api/";
/** Kitchener-Waterloo, so "library" finds the local ones first. */
const NEAR = { lat: 43.4516, lon: -80.4925 };

const PROVINCES: Record<string, string> = {
  Ontario: "ON",
  Quebec: "QC",
  "British Columbia": "BC",
  Alberta: "AB",
  Manitoba: "MB",
  Saskatchewan: "SK",
  "Nova Scotia": "NS",
  "New Brunswick": "NB",
  "Newfoundland and Labrador": "NL",
  "Prince Edward Island": "PE",
};

type Props = {
  name?: string;
  housenumber?: string;
  street?: string;
  city?: string;
  district?: string;
  state?: string;
  postcode?: string;
  countrycode?: string;
};

export type PlaceSuggestion = { name: string; address: string; full: string };

function format(p: Props): PlaceSuggestion | null {
  const street = [p.housenumber, p.street].filter(Boolean).join(" ");
  const name = p.name || street;
  if (!name) return null;
  const region = [p.state ? (PROVINCES[p.state] ?? p.state) : "", p.postcode].filter(Boolean).join(" ");
  const parts = [name !== street ? street : "", p.city || p.district, region].filter(Boolean) as string[];
  const address = parts.join(", ");
  return { name, address, full: address ? `${name}, ${address}` : name };
}

export async function searchPlaces(query: string, signal?: AbortSignal): Promise<PlaceSuggestion[]> {
  const q = query.trim();
  if (q.length < 3) return [];
  const url = `${ENDPOINT}?q=${encodeURIComponent(q)}&limit=6&lang=en&lat=${NEAR.lat}&lon=${NEAR.lon}`;
  try {
    const res = await fetch(url, { signal });
    if (!res.ok) return [];
    const data = (await res.json()) as { features?: { properties: Props }[] };
    const seen = new Set<string>();
    const out: PlaceSuggestion[] = [];
    for (const f of data.features ?? []) {
      const s = format(f.properties);
      if (!s || seen.has(s.full)) continue;
      seen.add(s.full);
      out.push(s);
    }
    return out.slice(0, 5);
  } catch {
    return [];
  }
}
