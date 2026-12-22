import { isPointInsideCountryBounds, VALID_ISO2_COUNTRIES } from './countryBounds.js';
import type {
  AutoFixPropertyChange,
  AutoFixSummary,
  CoordinateDiffEntry,
  EudrCommodity,
  GeoJsonValidationResult,
  TracesVariant,
} from './types.js';
import { computeRingAreaHectares, round6, validateGeoJsonPayload } from './validator.js';

const MAX_COORDINATE_DIFFS = 100;

const CANONICAL_PROP_MAP = new Map<string, string>([
  ['producername', 'ProducerName'],
  ['producercountry', 'ProducerCountry'],
  ['productionplace', 'ProductionPlace'],
  ['area', 'Area'],
]);

interface DiffTracker {
  diffs: CoordinateDiffEntry[];
  totalCoordinateDiffs: number;
  coordinatesSwappedCount: number;
  coordinatesRoundedCount: number;
  altitudesStrippedCount: number;
  duplicateVerticesRemovedCount: number;
  collinearVerticesSimplifiedCount: number;
  ringsClosedCount: number;
  propertyChanges: AutoFixPropertyChange[];
}

function createDiffTracker(): DiffTracker {
  return {
    diffs: [],
    totalCoordinateDiffs: 0,
    coordinatesSwappedCount: 0,
    coordinatesRoundedCount: 0,
    altitudesStrippedCount: 0,
    duplicateVerticesRemovedCount: 0,
    collinearVerticesSimplifiedCount: 0,
    ringsClosedCount: 0,
    propertyChanges: [],
  };
}

function recordCoordDiff(tracker: DiffTracker, entry: CoordinateDiffEntry): void {
  tracker.totalCoordinateDiffs++;
  if (tracker.diffs.length < MAX_COORDINATE_DIFFS) {
    tracker.diffs.push(entry);
  }
}

function simplifyCollinearRing(
  ring: Array<[number, number]>,
  tracker: DiffTracker,
  ctx: { featureIndex: number; productionPlace: string | null; ringIndex: number },
): Array<[number, number]> {
  if (ring.length <= 5) return ring;
  const open = ring.slice(0, -1);
  const kept: Array<[number, number]> = [];
  const dropped: Array<{ vertexIndex: number; pt: [number, number] }> = [];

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
      dropped.push({ vertexIndex: i, pt: cur });
      continue; // Redundant interior collinear point along straight edge
    }
    kept.push(cur);
  }

  if (kept.length < 3) return ring;

  for (const d of dropped) {
    tracker.collinearVerticesSimplifiedCount++;
    recordCoordDiff(tracker, {
      featureIndex: ctx.featureIndex,
      productionPlace: ctx.productionPlace,
      ringIndex: ctx.ringIndex,
      vertexIndex: d.vertexIndex,
      reason: 'COLLINEAR_VERTEX_SIMPLIFIED',
      before: [d.pt[0], d.pt[1]],
      after: null,
    });
  }

  return [...kept, kept[0]];
}

function fixPosition(
  pos: unknown,
  countryCode: string | null,
  stripAltitude: boolean,
  tracker: DiffTracker,
  ctx: { featureIndex: number; productionPlace: string | null; ringIndex: number | null; vertexIndex: number | null },
): [number, number] | number[] {
  if (!Array.isArray(pos) || pos.length < 2) return [0, 0];
  const rawLon = Number(pos[0]);
  const rawLat = Number(pos[1]);
  if (!Number.isFinite(rawLon) || !Number.isFinite(rawLat)) return [0, 0];

  const hasRawAltitude = pos.length >= 3 && typeof pos[2] === 'number' && Number.isFinite(pos[2]);
  const beforeCoords = hasRawAltitude ? [rawLon, rawLat, pos[2] as number] : [rawLon, rawLat];

  let lon = rawLon;
  let lat = rawLat;

  const outOfRange = lon < -180 || lon > 180 || lat < -90 || lat > 90;
  const swapFixesRange = outOfRange && Math.abs(lon) <= 90 && Math.abs(lat) <= 180;
  const swapFixesCountry =
    countryCode &&
    VALID_ISO2_COUNTRIES.has(countryCode) &&
    !isPointInsideCountryBounds(lon, lat, countryCode) &&
    Math.abs(lon) <= 90 &&
    isPointInsideCountryBounds(lat, lon, countryCode);

  const swapped = Boolean(swapFixesRange || swapFixesCountry);
  if (swapped) {
    const tmp = lon;
    lon = lat;
    lat = tmp;
  }

  const preRoundLon = lon;
  const preRoundLat = lat;
  lon = round6(lon);
  lat = round6(lat);
  const rounded = lon !== preRoundLon || lat !== preRoundLat;
  const altitudeStripped = stripAltitude && hasRawAltitude;

  const afterCoords: [number, number] | number[] =
    !stripAltitude && hasRawAltitude ? [lon, lat, round6(pos[2] as number)] : [lon, lat];

  if (swapped) tracker.coordinatesSwappedCount++;
  if (rounded) tracker.coordinatesRoundedCount++;
  if (altitudeStripped) tracker.altitudesStrippedCount++;

  if (swapped || rounded || altitudeStripped) {
    const reason = swapped
      ? 'SWAPPED_LAT_LON'
      : rounded
        ? 'ROUNDED_6_DECIMALS'
        : 'STRIPPED_ALTITUDE';
    recordCoordDiff(tracker, {
      featureIndex: ctx.featureIndex,
      productionPlace: ctx.productionPlace,
      ringIndex: ctx.ringIndex,
      vertexIndex: ctx.vertexIndex,
      reason,
      before: beforeCoords,
      after: afterCoords,
    });
  }

  return afterCoords;
}

function cleanRing(
  ring: unknown,
  countryCode: string | null,
  stripAltitude: boolean,
  tracker: DiffTracker,
  ctx: { featureIndex: number; productionPlace: string | null; ringIndex: number },
): Array<[number, number]> {
  if (!Array.isArray(ring) || ring.length === 0) return [];
  const fixedCoords: Array<[number, number]> = [];
  for (let vIdx = 0; vIdx < ring.length; vIdx++) {
    const pos = ring[vIdx];
    const p = fixPosition(pos, countryCode, stripAltitude, tracker, {
      featureIndex: ctx.featureIndex,
      productionPlace: ctx.productionPlace,
      ringIndex: ctx.ringIndex,
      vertexIndex: vIdx,
    });
    const pt: [number, number] = [p[0], p[1]];
    if (
      fixedCoords.length === 0 ||
      fixedCoords[fixedCoords.length - 1][0] !== pt[0] ||
      fixedCoords[fixedCoords.length - 1][1] !== pt[1]
    ) {
      fixedCoords.push(pt);
    } else {
      tracker.duplicateVerticesRemovedCount++;
      recordCoordDiff(tracker, {
        featureIndex: ctx.featureIndex,
        productionPlace: ctx.productionPlace,
        ringIndex: ctx.ringIndex,
        vertexIndex: vIdx,
        reason: 'DUPLICATE_VERTEX_REMOVED',
        before: Array.isArray(pos) ? pos.filter((x): x is number => typeof x === 'number') : null,
        after: null,
      });
    }
  }
  if (fixedCoords.length > 0) {
    const first = fixedCoords[0];
    const last = fixedCoords[fixedCoords.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) {
      const closingPt: [number, number] = [first[0], first[1]];
      fixedCoords.push(closingPt);
      tracker.ringsClosedCount++;
      recordCoordDiff(tracker, {
        featureIndex: ctx.featureIndex,
        productionPlace: ctx.productionPlace,
        ringIndex: ctx.ringIndex,
        vertexIndex: fixedCoords.length - 1,
        reason: 'RING_CLOSED',
        before: null,
        after: closingPt,
      });
    }
  }
  return simplifyCollinearRing(fixedCoords, tracker, ctx);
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
  autoFixSummary: AutoFixSummary | null;
  coordinateDiffs: CoordinateDiffEntry[] | null;
} {
  let obj: unknown = params.input;
  if (typeof params.input === 'string') {
    try {
      obj = JSON.parse(params.input.replace(/^\uFEFF/, ''));
    } catch {
      return { fixedGeoJson: null, validationAfterFix: null, autoFixSummary: null, coordinateDiffs: null };
    }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { fixedGeoJson: null, validationAfterFix: null, autoFixSummary: null, coordinateDiffs: null };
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
    return { fixedGeoJson: null, validationAfterFix: null, autoFixSummary: null, coordinateDiffs: null };
  }

  const tracker = createDiffTracker();
  const fixedFeatures: Array<Record<string, unknown>> = [];

  for (let featIdx = 0; featIdx < rawFeatures.length; featIdx++) {
    const feat = rawFeatures[featIdx];
    const rawProps =
      feat.properties && typeof feat.properties === 'object' && !Array.isArray(feat.properties)
        ? (feat.properties as Record<string, unknown>)
        : {};
    const fixedProps: Record<string, unknown> = {};

    for (const [k, v] of Object.entries(rawProps)) {
      const canonical = CANONICAL_PROP_MAP.get(k.toLowerCase());
      if (!canonical) {
        // Drop non-TRACES extra property keys (only ProducerName, ProducerCountry, ProductionPlace, Area are mapped)
        tracker.propertyChanges.push({
          featureIndex: featIdx,
          key: k,
          action: 'DROPPED',
          before: v,
          after: null,
        });
        continue;
      }
      if (canonical === 'ProducerCountry' && typeof v === 'string') {
        const normalized = v.trim().toUpperCase();
        fixedProps.ProducerCountry = normalized;
        if (k !== canonical) {
          tracker.propertyChanges.push({
            featureIndex: featIdx,
            key: `${k} -> ${canonical}`,
            action: 'RENAMED',
            before: v,
            after: normalized,
          });
        } else if (normalized !== v) {
          tracker.propertyChanges.push({
            featureIndex: featIdx,
            key: canonical,
            action: 'NORMALIZED',
            before: v,
            after: normalized,
          });
        }
      } else if (canonical === 'Area') {
        const num = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.trim()) : NaN;
        if (Number.isFinite(num) && num >= 0) {
          const normalized = Number(num.toFixed(4));
          fixedProps.Area = normalized;
          if (k !== canonical || typeof v !== 'number' || normalized !== v) {
            tracker.propertyChanges.push({
              featureIndex: featIdx,
              key: k !== canonical ? `${k} -> ${canonical}` : canonical,
              action: k !== canonical ? 'RENAMED' : 'NORMALIZED',
              before: v,
              after: normalized,
            });
          }
        }
      } else {
        fixedProps[canonical] = v;
        if (k !== canonical) {
          tracker.propertyChanges.push({
            featureIndex: featIdx,
            key: `${k} -> ${canonical}`,
            action: 'RENAMED',
            before: v,
            after: v,
          });
        }
      }
    }

    if (!fixedProps.ProducerCountry && params.fallbackCountry) {
      const normalizedCountry = params.fallbackCountry.trim().toUpperCase();
      fixedProps.ProducerCountry = normalizedCountry;
      tracker.propertyChanges.push({
        featureIndex: featIdx,
        key: 'ProducerCountry',
        action: 'INFERRED',
        before: null,
        after: normalizedCountry,
      });
    }

    const cc = typeof fixedProps.ProducerCountry === 'string' ? fixedProps.ProducerCountry : null;
    const productionPlace = typeof fixedProps.ProductionPlace === 'string' ? fixedProps.ProductionPlace : null;

    const rawGeom = feat.geometry && typeof feat.geometry === 'object' ? (feat.geometry as Record<string, unknown>) : null;
    if (!rawGeom || typeof rawGeom.type !== 'string') {
      fixedFeatures.push({ type: 'Feature', properties: fixedProps, geometry: rawGeom });
      continue;
    }

    let fixedGeom: Record<string, unknown> = { ...rawGeom };
    if (rawGeom.type === 'Point') {
      fixedGeom = {
        type: 'Point',
        coordinates: fixPosition(rawGeom.coordinates, cc, stripAlt, tracker, {
          featureIndex: featIdx,
          productionPlace,
          ringIndex: null,
          vertexIndex: null,
        }),
      };
    } else if (rawGeom.type === 'MultiPoint' && Array.isArray(rawGeom.coordinates)) {
      fixedGeom = {
        type: 'MultiPoint',
        coordinates: rawGeom.coordinates.map((c, idx) =>
          fixPosition(c, cc, stripAlt, tracker, {
            featureIndex: featIdx,
            productionPlace,
            ringIndex: null,
            vertexIndex: idx,
          }),
        ),
      };
    } else if (rawGeom.type === 'Polygon' && Array.isArray(rawGeom.coordinates)) {
      const fixedRings = rawGeom.coordinates.map((r, rIdx) =>
        cleanRing(r, cc, stripAlt, tracker, {
          featureIndex: featIdx,
          productionPlace,
          ringIndex: rIdx,
        }),
      );
      fixedGeom = { type: 'Polygon', coordinates: fixedRings };
      if (fixedProps.Area === undefined && fixedRings[0]?.length >= 4) {
        const ha = computeRingAreaHectares(fixedRings[0]);
        if (ha > 0) {
          fixedProps.Area = Number(ha.toFixed(4));
          tracker.propertyChanges.push({
            featureIndex: featIdx,
            key: 'Area',
            action: 'INFERRED',
            before: null,
            after: fixedProps.Area,
          });
        }
      }
    } else if (rawGeom.type === 'MultiPolygon' && Array.isArray(rawGeom.coordinates)) {
      let totalHa = 0;
      let flatRingIdx = 0;
      const fixedPolys = rawGeom.coordinates.map((poly) => {
        if (!Array.isArray(poly)) return poly;
        const rings = poly.map((r) =>
          cleanRing(r, cc, stripAlt, tracker, {
            featureIndex: featIdx,
            productionPlace,
            ringIndex: flatRingIdx++,
          }),
        );
        if (rings[0]?.length >= 4) totalHa += computeRingAreaHectares(rings[0]);
        return rings;
      });
      fixedGeom = { type: 'MultiPolygon', coordinates: fixedPolys };
      if (fixedProps.Area === undefined && totalHa > 0) {
        fixedProps.Area = Number(totalHa.toFixed(4));
        tracker.propertyChanges.push({
          featureIndex: featIdx,
          key: 'Area',
          action: 'INFERRED',
          before: null,
          after: fixedProps.Area,
        });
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

  const autoFixSummary: AutoFixSummary = {
    geometryModified: tracker.totalCoordinateDiffs > 0,
    propertiesModified: tracker.propertyChanges.length > 0,
    coordinatesSwappedCount: tracker.coordinatesSwappedCount,
    coordinatesRoundedCount: tracker.coordinatesRoundedCount,
    altitudesStrippedCount: tracker.altitudesStrippedCount,
    duplicateVerticesRemovedCount: tracker.duplicateVerticesRemovedCount,
    collinearVerticesSimplifiedCount: tracker.collinearVerticesSimplifiedCount,
    ringsClosedCount: tracker.ringsClosedCount,
    propertyChanges: tracker.propertyChanges.slice(0, MAX_COORDINATE_DIFFS),
    totalCoordinateDiffs: tracker.totalCoordinateDiffs,
    coordinateDiffsTruncated: tracker.totalCoordinateDiffs > tracker.diffs.length,
  };

  return {
    fixedGeoJson,
    validationAfterFix,
    autoFixSummary,
    coordinateDiffs: tracker.diffs,
  };
}
