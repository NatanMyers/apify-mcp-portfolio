import { isPointInsideCountryBounds, VALID_ISO2_COUNTRIES } from './countryBounds.js';
import type { EudrCommodity, GeoJsonValidationResult, TracesVariant } from './types.js';
import { computeRingAreaHectares, round6, validateGeoJsonPayload } from './validator.js';

const CANONICAL_PROP_MAP = new Map<string, string>([
  ['producername', 'ProducerName'],
  ['producercountry', 'ProducerCountry'],
  ['productionplace', 'ProductionPlace'],
  ['area', 'Area'],
]);

function simplifyCollinearRing(ring: Array<[number, number]>): Array<[number, number]> {
  if (ring.length <= 5) return ring;
  const open = ring.slice(0, -1);
  const kept: Array<[number, number]> = [];
  for (let i = 0; i < open.length; i++) {
    const prev = open[(i - 1 + open.length) % open.length];
    const cur = open[i];
    const next = open[(i + 1) % open.length];
    const dx = next[0] - prev[0];
    const dy = next[1] - prev[1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-12) continue;
    const perp = Math.abs(dy * cur[0] - dx * cur[1] + next[0] * prev[1] - next[1] * prev[0]) / len;
    const dot = (cur[0] - prev[0]) * (next[0] - cur[0]) + (cur[1] - prev[1]) * (next[1] - cur[1]);
    if (perp < 1e-6 && dot > 0) {
      continue; // Redundant interior collinear point along straight edge
    }
    kept.push(cur);
  }
  if (kept.length < 3) return ring;
  return [...kept, kept[0]];
}

function fixPosition(
  pos: unknown,
  countryCode: string | null,
  stripAltitude: boolean,
): [number, number] | number[] {
  if (!Array.isArray(pos) || pos.length < 2) return [0, 0];
  let lon = Number(pos[0]);
  let lat = Number(pos[1]);
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return [0, 0];

  const outOfRange = lon < -180 || lon > 180 || lat < -90 || lat > 90;
  const swapFixesRange = outOfRange && Math.abs(lon) <= 90 && Math.abs(lat) <= 180;
  const swapFixesCountry =
    countryCode &&
    VALID_ISO2_COUNTRIES.has(countryCode) &&
    !isPointInsideCountryBounds(lon, lat, countryCode) &&
    Math.abs(lon) <= 90 &&
    isPointInsideCountryBounds(lat, lon, countryCode);

  if (swapFixesRange || swapFixesCountry) {
    const tmp = lon;
    lon = lat;
    lat = tmp;
  }

  lon = round6(lon);
  lat = round6(lat);

  if (!stripAltitude && pos.length >= 3 && typeof pos[2] === 'number' && Number.isFinite(pos[2])) {
    return [lon, lat, round6(pos[2])];
  }
  return [lon, lat];
}

function cleanRing(
  ring: unknown,
  countryCode: string | null,
  stripAltitude: boolean,
): Array<[number, number]> {
  if (!Array.isArray(ring) || ring.length === 0) return [];
  const fixedCoords: Array<[number, number]> = [];
  for (const pos of ring) {
    const p = fixPosition(pos, countryCode, stripAltitude);
    const pt: [number, number] = [p[0], p[1]];
    if (
      fixedCoords.length === 0 ||
      fixedCoords[fixedCoords.length - 1][0] !== pt[0] ||
      fixedCoords[fixedCoords.length - 1][1] !== pt[1]
    ) {
      fixedCoords.push(pt);
    }
  }
  if (fixedCoords.length > 0) {
    const first = fixedCoords[0];
    const last = fixedCoords[fixedCoords.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) {
      fixedCoords.push([first[0], first[1]]);
    }
  }
  return simplifyCollinearRing(fixedCoords);
}

export function autoFixGeoJson(params: {
  input: unknown;
  name?: string;
  variant?: TracesVariant;
  commodity?: EudrCommodity | 'auto';
  fallbackCountry?: string;
  stripAltitude?: boolean;
}): {
  fixedGeoJson: Record<string, unknown> | null;
  validationAfterFix: GeoJsonValidationResult | null;
} {
  let obj: unknown = params.input;
  if (typeof params.input === 'string') {
    try {
      obj = JSON.parse(params.input.replace(/^\uFEFF/, ''));
    } catch {
      return { fixedGeoJson: null, validationAfterFix: null };
    }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { fixedGeoJson: null, validationAfterFix: null };
  }

  const root = obj as Record<string, unknown>;
  const stripAlt = params.stripAltitude ?? true;

  let rawFeatures: Array<Record<string, unknown>> = [];
  if (root.type === 'FeatureCollection' && Array.isArray(root.features)) {
    rawFeatures = root.features.filter((f): f is Record<string, unknown> => Boolean(f && typeof f === 'object'));
  } else if (root.type === 'Feature') {
    rawFeatures = [root];
  } else if (typeof root.type === 'string') {
    rawFeatures = [{ type: 'Feature', properties: {}, geometry: root }];
  } else {
    return { fixedGeoJson: null, validationAfterFix: null };
  }

  const fixedFeatures: Array<Record<string, unknown>> = [];

  for (const feat of rawFeatures) {
    const rawProps =
      feat.properties && typeof feat.properties === 'object' && !Array.isArray(feat.properties)
        ? (feat.properties as Record<string, unknown>)
        : {};
    const fixedProps: Record<string, unknown> = {};

    for (const [k, v] of Object.entries(rawProps)) {
      const canonical = CANONICAL_PROP_MAP.get(k.toLowerCase());
      if (!canonical) {
        // Drop non-TRACES extra property keys (only ProducerName, ProducerCountry, ProductionPlace, Area are mapped)
        continue;
      }
      if (canonical === 'ProducerCountry' && typeof v === 'string') {
        fixedProps.ProducerCountry = v.trim().toUpperCase();
      } else if (canonical === 'Area') {
        const num = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.trim()) : NaN;
        if (Number.isFinite(num) && num >= 0) {
          fixedProps.Area = Number(num.toFixed(4));
        }
      } else {
        fixedProps[canonical] = v;
      }
    }

    if (!fixedProps.ProducerCountry && params.fallbackCountry) {
      fixedProps.ProducerCountry = params.fallbackCountry.trim().toUpperCase();
    }
    const cc = typeof fixedProps.ProducerCountry === 'string' ? fixedProps.ProducerCountry : null;

    const rawGeom = feat.geometry && typeof feat.geometry === 'object' ? (feat.geometry as Record<string, unknown>) : null;
    if (!rawGeom || typeof rawGeom.type !== 'string') {
      fixedFeatures.push({ type: 'Feature', properties: fixedProps, geometry: rawGeom });
      continue;
    }

    let fixedGeom: Record<string, unknown> = { ...rawGeom };
    if (rawGeom.type === 'Point') {
      fixedGeom = {
        type: 'Point',
        coordinates: fixPosition(rawGeom.coordinates, cc, stripAlt),
      };
    } else if (rawGeom.type === 'MultiPoint' && Array.isArray(rawGeom.coordinates)) {
      fixedGeom = {
        type: 'MultiPoint',
        coordinates: rawGeom.coordinates.map((c) => fixPosition(c, cc, stripAlt)),
      };
    } else if (rawGeom.type === 'Polygon' && Array.isArray(rawGeom.coordinates)) {
      const fixedRings = rawGeom.coordinates.map((r) => cleanRing(r, cc, stripAlt));
      fixedGeom = { type: 'Polygon', coordinates: fixedRings };
      if (fixedProps.Area === undefined && fixedRings[0]?.length >= 4) {
        const ha = computeRingAreaHectares(fixedRings[0]);
        if (ha > 0) fixedProps.Area = Number(ha.toFixed(4));
      }
    } else if (rawGeom.type === 'MultiPolygon' && Array.isArray(rawGeom.coordinates)) {
      let totalHa = 0;
      const fixedPolys = rawGeom.coordinates.map((poly) => {
        if (!Array.isArray(poly)) return poly;
        const rings = poly.map((r) => cleanRing(r, cc, stripAlt));
        if (rings[0]?.length >= 4) totalHa += computeRingAreaHectares(rings[0]);
        return rings;
      });
      fixedGeom = { type: 'MultiPolygon', coordinates: fixedPolys };
      if (fixedProps.Area === undefined && totalHa > 0) {
        fixedProps.Area = Number(totalHa.toFixed(4));
      }
    }

    fixedFeatures.push({
      type: 'Feature',
      properties: fixedProps,
      geometry: fixedGeom,
    });
  }

  const fixedGeoJson: Record<string, unknown> = {
    type: 'FeatureCollection',
    features: fixedFeatures,
  };

  const validationAfterFix = validateGeoJsonPayload({
    input: fixedGeoJson,
    name: `${params.name ?? 'geojson-file'} (auto-fixed)`,
    variant: params.variant,
    commodity: params.commodity,
    fallbackCountry: params.fallbackCountry,
  });

  return { fixedGeoJson, validationAfterFix };
}
