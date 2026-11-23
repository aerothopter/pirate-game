export interface LatLon { lat: number; lon: number }
/** Local meters around an origin: x east, y north. */
export interface Meters { x: number; y: number }

const R = 6371000; // mean Earth radius, m
const RAD = Math.PI / 180;

/** Great-circle distance in meters (haversine). */
export function distance(a: LatLon, b: LatLon): number {
  const dLat = (b.lat - a.lat) * RAD;
  const dLon = (b.lon - a.lon) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Equirectangular projection: error well under 1 m inside our 3 km map disc.
export function toMeters(origin: LatLon, p: LatLon): Meters {
  return {
    x: (p.lon - origin.lon) * RAD * R * Math.cos(origin.lat * RAD),
    y: (p.lat - origin.lat) * RAD * R,
  };
}

export function toLatLon(origin: LatLon, m: Meters): LatLon {
  return {
    lat: origin.lat + m.y / (R * RAD),
    lon: origin.lon + m.x / (R * RAD * Math.cos(origin.lat * RAD)),
  };
}
