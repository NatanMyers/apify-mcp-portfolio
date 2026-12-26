import { createHash } from 'node:crypto';
import { isPointInsideCountryBounds, VALID_ISO2_COUNTRIES } from './countryBounds.js';
import { classifyCountryRisk } from './countryRisk.js';
import type {
  CountryRiskEntry,
  EudrCommodity,
  GeoJsonValidationResult,
  TracesVariant,
  ValidationIssue,
} from './types.js';

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const EARTH_RADIUS_M = 6_378_137;
const ALLOWED_PROP_KEYS = new Set(['ProducerName', 'ProducerCountry', 'ProductionPlace', 'Area']);
const CANONICAL_PROP_MAP = new Map<string, string>([
  ['producername', 'ProducerName'],
  ['producercountry', 'ProducerCountry'],
  ['productionplace', 'ProductionPlace'],
  ['area', 'Area'],
]);

export function round6(n: number): number {
  return Math.round(n * 1_000_000) / 1_000_000;
}

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Computes spherical geodesic area of a closed [lon, lat] ring in hectares.
 */
export function computeRingAreaHectares(ring: Array<[number, number]>): number {
  if (ring.length < 4) return 0;
  let total = 0;
  const n = ring.length;
  for (let i = 0; i < n - 1; i++) {
    const [lon1, lat1] = ring[i];
    const [lon2, lat2] = ring[i + 1];
    total += toRad(lon2 - lon1) * (2 + Math.sin(toRad(lat1)) + Math.sin(toRad(lat2)));
  }
  const areaM2 = Math.abs((total * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2);
  return areaM2 / 10_000;
}

function orient(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

function onSegment(ax: number, ay: number, bx: number, by: number, px: number, py: number): boolean {
  return (
    px >= Math.min(ax, bx) - 1e-12 &&
    px <= Math.max(ax, bx) + 1e-12 &&
    py >= Math.min(ay, by) - 1e-12 &&
    py <= Math.max(ay, by) + 1e-12
  );
}

export function segmentsIntersect(
  a: [number, number],
  b: [number, number],
  c: [number, number],
  d: [number, number],
): boolean {
  const [ax, ay] = a;
  const [bx, by] = b;
  const [cx, cy] = c;
  const [dx, dy] = d;

  const o1 = orient(ax, ay, bx, by, cx, cy);
  const o2 = orient(ax, ay, bx, by, dx, dy);
  const o3 = orient(cx, cy, dx, dy, ax, ay);
  const o4 = orient(cx, cy, dx, dy, bx, by);

  if (((o1 > 1e-12 && o2 < -1e-12) || (o1 < -1e-12 && o2 > 1e-12)) &&
      ((o3 > 1e-12 && o4 < -1e-12) || (o3 < -1e-12 && o4 > 1e-12))) {
    return true;
  }

  if (Math.abs(o1) <= 1e-12 && onSegment(ax, ay, bx, by, cx, cy)) return true;
  if (Math.abs(o2) <= 1e-12 && onSegment(ax, ay, bx, by, dx, dy)) return true;
  if (Math.abs(o3) <= 1e-12 && onSegment(cx, cy, dx, dy, ax, ay)) return true;
  if (Math.abs(o4) <= 1e-12 && onSegment(cx, cy, dx, dy, bx, by)) return true;

  return false;
}

export function ringHasSelfIntersection(ring: Array<[number, number]>): boolean {
  const edgeCount = ring.length - 1;
  if (edgeCount < 3) return false;

  for (let i = 0; i < edgeCount; i++) {
    const a = ring[i];
    const b = ring[i + 1];
    for (let j = i + 1; j < edgeCount; j++) {
      // Adjacent edges share a vertex
      if (j === i + 1) continue;
      if (i === 0 && j === edgeCount - 1) continue;
      const c = ring[j];
      const d = ring[j + 1];
      if (segmentsIntersect(a, b, c, d)) {
        return true;
      }
    }
  }

  // Check immediate backtrack fold on adjacent edges
  for (let i = 0; i < edgeCount - 1; i++) {
    const p0 = ring[i];
    const p1 = ring[i + 1];
    const p2 = ring[i + 2];
    const cross = orient(p0[0], p0[1], p1[0], p1[1], p2[0], p2[1]);
    if (Math.abs(cross) <= 1e-12) {
      const dot = (p1[0] - p0[0]) * (p2[0] - p1[0]) + (p1[1] - p0[1]) * (p2[1] - p1[1]);
      if (dot < -1e-12) return true;
    }
  }

  return false;
}

export function countRedundantCollinearVertices(ring: Array<[number, number]>): number {
  if (ring.length < 5) return 0;
  let redundant = 0;
  for (let i = 1; i < ring.length - 1; i++) {
    const [x0, y0] = ring[i - 1];
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[i + 1];
    const dx = x2 - x0;
    const dy = y2 - y0;
    const segLen = Math.hypot(dx, dy);
    if (segLen < 1e-12) continue;
    const perpDist = Math.abs(dy * x1 - dx * y1 + x2 * y0 - y2 * x0) / segLen;
    const dot = (x1 - x0) * (x2 - x1) + (y1 - y0) * (y2 - y1);
    if (perpDist < 1e-6 && dot > 0) {
      redundant++;
    }
  }
  return redundant;
}

function decimalsCount(n: number): number {
  const s = String(n);
  if (s.includes('e-') || s.includes('E-')) return 10;
  const idx = s.indexOf('.');
  return idx === -1 ? 0 : s.length - idx - 1;
}

function extractFeatures(obj: unknown): {
  kind: 'FeatureCollection' | 'Feature' | 'Geometry' | 'Invalid';
  features: Array<{ geometry: Record<string, unknown> | null; properties: Record<string, unknown> | null }>;
  error?: string;
} {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { kind: 'Invalid', features: [], error: 'GeoJSON root must be a JSON object.' };
  }
  const rec = obj as Record<string, unknown>;
  const type = rec.type;

  if (type === 'FeatureCollection') {
    if (!Array.isArray(rec.features)) {
      return { kind: 'Invalid', features: [], error: 'FeatureCollection missing features array.' };
    }
    const features = rec.features.map((f) => {
      const fRec = f && typeof f === 'object' ? (f as Record<string, unknown>) : {};
      return {
        geometry: fRec.geometry && typeof fRec.geometry === 'object' ? (fRec.geometry as Record<string, unknown>) : null,
        properties:
          fRec.properties && typeof fRec.properties === 'object' && !Array.isArray(fRec.properties)
            ? (fRec.properties as Record<string, unknown>)
            : null,
      };
    });
    return { kind: 'FeatureCollection', features };
  }

  if (type === 'Feature') {
    return {
      kind: 'Feature',
      features: [
        {
          geometry: rec.geometry && typeof rec.geometry === 'object' ? (rec.geometry as Record<string, unknown>) : null,
          properties:
            rec.properties && typeof rec.properties === 'object' && !Array.isArray(rec.properties)
              ? (rec.properties as Record<string, unknown>)
              : null,
        },
      ],
    };
  }

  if (typeof type === 'string') {
    return {
      kind: 'Geometry',
      features: [{ geometry: rec, properties: null }],
    };
  }

  return { kind: 'Invalid', features: [], error: 'GeoJSON root missing valid "type" property.' };
}

const INFO_SYSTEM_2026_1565_NOTES = [
  'Impl. Reg. (EU) 2026/1565 (Release 8.2): Each DDS is automatically risk-profiled before reference & verification numbers are released — submit prior to customs clearance.',
  'Grouping (Art. 8a IR 2024/3084 as amended by 2026/1565): Up to 1,000 statements can be grouped under a single Group Head reference number if plot files exceed 25 MB or 1,000 plots/line.',
  'Contingency (Art. 15a IR 2026/1565): Use EU-wide contingency numbers when unplanned TRACES outages > 60 minutes are confirmed on the public status page.',
];

export function validateGeoJsonPayload(params: {
  input: unknown;
  name?: string;
  variant?: TracesVariant;
  commodity?: EudrCommodity | 'auto';
  fallbackCountry?: string;
}): GeoJsonValidationResult {
  const name = params.name ?? 'geojson-file';
  const variantReq = params.variant ?? 'auto';
  const commodity = params.commodity ?? 'auto';

  let parsed: unknown = params.input;
  let byteSize = 0;
  const originalSha256 =
    typeof params.input === 'string'
      ? createHash('sha256').update(params.input, 'utf8').digest('hex')
      : params.input !== null && params.input !== undefined
        ? createHash('sha256').update(JSON.stringify(params.input), 'utf8').digest('hex')
        : null;

  if (typeof params.input === 'string') {
    const cleanStrInput = params.input.replace(/^\uFEFF/, '');
    byteSize = Buffer.byteLength(cleanStrInput, 'utf8');
    if (byteSize > MAX_FILE_BYTES) {
      return {
        recordType: 'geojson-validation',
        name,
        isValid: false,
        billable: true,
        variantChecked: variantReq === 'TypeII' ? 'TypeII' : 'TypeI',
        featureCount: 0,
        byteSize,
        originalSha256,
        originalKvKey: null,
        errorCount: 1,
        warningCount: 0,
        errors: [
          {
            code: 'FILE_SIZE_EXCEEDS_25MB',
            severity: 'error',
            message: `File size ${byteSize} bytes exceeds TRACES 25 MB (26,214,400 bytes) DDS limit. Under Impl. Reg. (EU) 2026/1565 Art. 8a, split plots across smaller DDS statements and group up to 1,000 under one Group Head reference number.`,
          },
        ],
        warnings: [],
        geometryTypes: [],
        countryRiskSummary: [],
        totalComputedHectares: 0,
        autoFixed: false,
        fixedIsValid: null,
        fixedKvKey: null,
        fixedSha256: null,
        fixedGeoJson: null,
        autoFixSummary: null,
        coordinateDiffs: null,
        informationSystemNotes: INFO_SYSTEM_2026_1565_NOTES,
        verdictReason: 'Rejected: exceeds TRACES 25 MB file size limit (split & group via Art. 8a).',
      };
    }
    try {
      parsed = JSON.parse(cleanStrInput);
    } catch (err) {
      return {
        recordType: 'geojson-validation',
        name,
        isValid: false,
        billable: false,
        variantChecked: variantReq === 'TypeII' ? 'TypeII' : 'TypeI',
        featureCount: 0,
        byteSize,
        originalSha256,
        originalKvKey: null,
        errorCount: 1,
        warningCount: 0,
        errors: [{ code: 'INVALID_JSON_SYNTAX', severity: 'error', message: `Invalid JSON syntax: ${(err as Error).message}` }],
        warnings: [],
        geometryTypes: [],
        countryRiskSummary: [],
        totalComputedHectares: 0,
        autoFixed: false,
        fixedIsValid: null,
        fixedKvKey: null,
        fixedSha256: null,
        fixedGeoJson: null,
        autoFixSummary: null,
        coordinateDiffs: null,
        informationSystemNotes: [],
        verdictReason: 'Unparseable JSON syntax (not billed).',
      };
    }
  } else if (params.input !== null && params.input !== undefined) {
    byteSize = Buffer.byteLength(JSON.stringify(params.input), 'utf8');
  }

  const extracted = extractFeatures(parsed);
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];

  if (byteSize > MAX_FILE_BYTES) {
    errors.push({
      code: 'FILE_SIZE_EXCEEDS_25MB',
      severity: 'error',
      message: `GeoJSON payload size (${byteSize} bytes) exceeds EC TRACES 25 MB DDS submission limit. Split and group via Impl. Reg. (EU) 2026/1565 Art. 8a.`,
    });
  }

  if (extracted.kind === 'Invalid') {
    errors.push({
      code: 'INVALID_GEOJSON_STRUCTURE',
      severity: 'error',
      message: extracted.error ?? 'Invalid GeoJSON root structure.',
    });
    return {
      recordType: 'geojson-validation',
      name,
      isValid: false,
      billable: false,
      variantChecked: variantReq === 'TypeII' ? 'TypeII' : 'TypeI',
      featureCount: 0,
      byteSize,
      originalSha256,
      originalKvKey: null,
      errorCount: errors.length,
      warningCount: 0,
      errors,
      warnings,
      geometryTypes: [],
      countryRiskSummary: [],
      totalComputedHectares: 0,
      autoFixed: false,
      fixedIsValid: null,
      fixedKvKey: null,
      fixedSha256: null,
      fixedGeoJson: null,
      autoFixSummary: null,
      coordinateDiffs: null,
      informationSystemNotes: [],
      verdictReason: 'Invalid GeoJSON root object (not billed).',
    };
  }

  const features = extracted.features;
  if (features.length === 0) {
    errors.push({
      code: 'EMPTY_FEATURES_ARRAY',
      severity: 'error',
      message: 'GeoJSON contains zero features / production places.',
    });
  }
  if (features.length > 10_000) {
    errors.push({
      code: 'EXCEEDS_10000_PLOTS_PER_DDS',
      severity: 'error',
      message: `GeoJSON has ${features.length} plots, exceeding the TRACES limit of 10,000 production places per DDS. Split into batches and group up to 1,000 DDS under one Group Head (Impl. Reg. (EU) 2026/1565 Art. 8a).`,
    });
  } else if (features.length > 1_000) {
    warnings.push({
      code: 'EXCEEDS_1000_PLOTS_PER_LINE',
      severity: 'warning',
      message: `GeoJSON has ${features.length} plots, exceeding 1,000 plots per DDS product line (split across DDS lines or group via Impl. Reg. (EU) 2026/1565 Art. 8a).`,
    });
  }

  // Detect TypeII when ProducerName appears or variant==='TypeII'
  const hasProducerNames = features.some((f) => Boolean(f.properties?.ProducerName));
  const variantChecked: 'TypeI' | 'TypeII' =
    variantReq === 'TypeII' || (variantReq === 'auto' && hasProducerNames) ? 'TypeII' : 'TypeI';

  const geometryTypesSet = new Set<string>();
  const countryCounts = new Map<string, number>();
  let totalComputedHectares = 0;

  const validateGeometry = (
    geom: Record<string, unknown> | null,
    featureIndex: number,
    countryCode: string | null,
    declaredArea: number | null,
    hasAreaProp: boolean,
  ): void => {
    if (!geom || typeof geom.type !== 'string') {
      errors.push({
        code: 'MISSING_GEOMETRY',
        severity: 'error',
        featureIndex,
        message: 'Feature is missing a valid geometry object.',
      });
      return;
    }

    const gType = geom.type;
    geometryTypesSet.add(gType);

    if (gType === 'LineString' || gType === 'MultiLineString') {
      errors.push({
        code: 'FORBIDDEN_GEOMETRY_TYPE',
        severity: 'error',
        featureIndex,
        message: `Geometry type "${gType}" is rejected by EUDR TRACES NT (only Point, MultiPoint, Polygon, MultiPolygon allowed).`,
      });
      return;
    }

    if (gType === 'GeometryCollection') {
      const geoms = Array.isArray(geom.geometries) ? geom.geometries : [];
      if (geoms.length === 0) {
        errors.push({
          code: 'EMPTY_GEOMETRY_COLLECTION',
          severity: 'error',
          featureIndex,
          message: 'GeometryCollection has no child geometries.',
        });
        return;
      }
      for (const child of geoms) {
        validateGeometry(
          child && typeof child === 'object' ? (child as Record<string, unknown>) : null,
          featureIndex,
          countryCode,
          declaredArea,
          hasAreaProp,
        );
      }
      return;
    }

    if (!['Point', 'MultiPoint', 'Polygon', 'MultiPolygon'].includes(gType)) {
      errors.push({
        code: 'UNKNOWN_GEOMETRY_TYPE',
        severity: 'error',
        featureIndex,
        message: `Unsupported geometry type "${gType}".`,
      });
      return;
    }

    const checkPos = (pos: unknown, ringIndex?: number, vertexIndex?: number): [number, number] | null => {
      if (!Array.isArray(pos) || pos.length < 2) {
        errors.push({
          code: 'INVALID_COORDINATE_POSITION',
          severity: 'error',
          featureIndex,
          ringIndex,
          vertexIndex,
          message: 'Coordinate position must be an array of at least [longitude, latitude].',
        });
        return null;
      }
      const lon = pos[0];
      const lat = pos[1];
      if (typeof lon !== 'number' || typeof lat !== 'number' || !Number.isFinite(lon) || !Number.isFinite(lat)) {
        errors.push({
          code: 'NON_NUMERIC_COORDINATE',
          severity: 'error',
          featureIndex,
          ringIndex,
          vertexIndex,
          message: 'Longitude and latitude must be finite decimal numbers.',
        });
        return null;
      }

      if (lon < -180 || lon > 180 || lat < -90 || lat > 90) {
        if (Math.abs(lon) <= 90 && Math.abs(lat) <= 180) {
          errors.push({
            code: 'SWAPPED_LAT_LON_SUSPECTED',
            severity: 'error',
            featureIndex,
            ringIndex,
            vertexIndex,
            message: `Coordinates [${lon}, ${lat}] exceed WGS84 latitude bounds (±90°) and look swapped [lat, lon]; GeoJSON requires [longitude, latitude].`,
          });
        } else {
          errors.push({
            code: 'COORDINATE_OUT_OF_RANGE',
            severity: 'error',
            featureIndex,
            ringIndex,
            vertexIndex,
            message: `Coordinates [${lon}, ${lat}] fall outside WGS84 bounds (lon [-180,180], lat [-90,90]).`,
          });
        }
        return [lon, lat];
      }

      if (countryCode && VALID_ISO2_COUNTRIES.has(countryCode)) {
        if (!isPointInsideCountryBounds(lon, lat, countryCode)) {
          if (Math.abs(lon) <= 90 && isPointInsideCountryBounds(lat, lon, countryCode)) {
            errors.push({
              code: 'SWAPPED_LAT_LON_SUSPECTED',
              severity: 'error',
              featureIndex,
              ringIndex,
              vertexIndex,
              message: `Coordinates [${lon}, ${lat}] fall outside ProducerCountry=${countryCode}, whereas swapped [${lat}, ${lon}] lands inside ${countryCode}.`,
            });
          } else {
            errors.push({
              code: 'COORDINATES_OUTSIDE_PRODUCER_COUNTRY',
              severity: 'error',
              featureIndex,
              ringIndex,
              vertexIndex,
              message: `Coordinates [${lon}, ${lat}] fall outside declared ProducerCountry=${countryCode} boundaries.`,
            });
          }
        }
      }

      if (decimalsCount(lon) > 6 || decimalsCount(lat) > 6) {
        warnings.push({
          code: 'HIGH_PRECISION_WARNING',
          severity: 'warning',
          featureIndex,
          ringIndex,
          vertexIndex,
          message: 'Coordinates exceed 6 decimal places; EC TRACES NT truncates stored coordinates to 6 decimals (~0.11m).',
        });
      }

      return [lon, lat];
    };

    const validatePolygonRings = (rings: unknown[]): number => {
      if (!Array.isArray(rings) || rings.length === 0) {
        errors.push({
          code: 'EMPTY_POLYGON',
          severity: 'error',
          featureIndex,
          message: 'Polygon coordinates array is empty.',
        });
        return 0;
      }
      if (rings.length > 1) {
        errors.push({
          code: 'POLYGON_HAS_HOLES_FORBIDDEN',
          severity: 'error',
          featureIndex,
          message: `Polygon has ${rings.length - 1} interior hole ring(s) ("doughnuts"), which EC TRACES NT rejects. Split into two half-moon polygons.`,
        });
      }

      const outerRaw = rings[0];
      if (!Array.isArray(outerRaw)) {
        errors.push({
          code: 'INVALID_POLYGON_RING',
          severity: 'error',
          featureIndex,
          ringIndex: 0,
          message: 'Polygon outer ring is not an array of coordinates.',
        });
        return 0;
      }

      const parsedRing: Array<[number, number]> = [];
      for (let v = 0; v < outerRaw.length; v++) {
        const p = checkPos(outerRaw[v], 0, v);
        if (p) parsedRing.push(p);
      }

      if (parsedRing.length < 4) {
        errors.push({
          code: 'POLYGON_TOO_FEW_POINTS',
          severity: 'error',
          featureIndex,
          ringIndex: 0,
          message: `Polygon ring has ${parsedRing.length} positions; minimum 4 coordinate pairs required (closed triangle).`,
        });
        return 0;
      }

      const first = parsedRing[0];
      const last = parsedRing[parsedRing.length - 1];
      if (first[0] !== last[0] || first[1] !== last[1]) {
        errors.push({
          code: 'UNCLOSED_POLYGON_RING',
          severity: 'error',
          featureIndex,
          ringIndex: 0,
          message: `Polygon ring is open: first coordinate [${first[0]}, ${first[1]}] !== last [${last[0]}, ${last[1]}].`,
        });
      }

      // Check 6-decimal truncation collapse
      let postTruncDupes = 0;
      const roundedUnique = new Set<string>();
      for (let i = 0; i < parsedRing.length; i++) {
        const [x, y] = parsedRing[i];
        const rx = round6(x);
        const ry = round6(y);
        if (i < parsedRing.length - 1) {
          roundedUnique.add(`${rx},${ry}`);
        }
        if (i > 0) {
          const [px, py] = parsedRing[i - 1];
          const rpx = round6(px);
          const rpy = round6(py);
          if (rx === rpx && ry === rpy && (x !== px || y !== py || i < parsedRing.length - 1)) {
            postTruncDupes++;
          }
        }
      }

      if (postTruncDupes > 0) {
        errors.push({
          code: 'POST_TRUNCATION_DUPLICATE_VERTEX',
          severity: 'error',
          featureIndex,
          ringIndex: 0,
          message: `Found ${postTruncDupes} consecutive duplicate vertex pair(s) after 6-decimal TRACES rounding.`,
        });
      }
      if (roundedUnique.size < 3) {
        errors.push({
          code: 'DEGENERATE_AFTER_TRUNCATION',
          severity: 'error',
          featureIndex,
          ringIndex: 0,
          message: 'Polygon collapses to fewer than 3 unique vertices after 6-decimal rounding.',
        });
      }

      const closedRing: Array<[number, number]> =
        first[0] === last[0] && first[1] === last[1] ? parsedRing : [...parsedRing, first];

      if (ringHasSelfIntersection(closedRing)) {
        errors.push({
          code: 'POLYGON_SELF_INTERSECTION',
          severity: 'error',
          featureIndex,
          ringIndex: 0,
          message: 'Polygon boundary crosses or overlaps itself ("figure-eight" or concave fold), rejected by EC TRACES NT.',
        });
      }

      const areaHa = computeRingAreaHectares(closedRing);
      if (areaHa < 1e-6) {
        errors.push({
          code: 'COLLINEAR_OR_ZERO_AREA_POLYGON',
          severity: 'error',
          featureIndex,
          ringIndex: 0,
          message: 'Polygon encloses zero area (all vertices lie on a straight line).',
        });
      } else {
        const redundant = countRedundantCollinearVertices(closedRing);
        if (redundant > 0) {
          warnings.push({
            code: 'REDUNDANT_STRAIGHT_LINE_VERTICES',
            severity: 'warning',
            featureIndex,
            ringIndex: 0,
            message: `Found ${redundant} redundant collinear vertex/vertices along straight lines; simplify to reduce file size.`,
          });
        }
      }

      return areaHa;
    };

    if (gType === 'Point') {
      checkPos(geom.coordinates, undefined, 0);
      if (!hasAreaProp) {
        warnings.push({
          code: 'MISSING_AREA_DEFAULTS_TO_4HA',
          severity: 'warning',
          featureIndex,
          message: 'Point feature omits "Area"; EC TRACES NT defaults missing Point Area to 4 hectares.',
        });
      } else if (declaredArea !== null && declaredArea > 4 && commodity !== 'cattle') {
        errors.push({
          code: 'POINT_EXCEEDS_4HA_POLYGON_REQUIRED',
          severity: 'error',
          featureIndex,
          message: `Point geometry declares Area=${declaredArea} ha (> 4 ha). Non-cattle plots over 4 hectares require a Polygon under EUDR Art. 2(28).`,
        });
      }
      totalComputedHectares += declaredArea ?? 4;
    } else if (gType === 'MultiPoint') {
      const coords = Array.isArray(geom.coordinates) ? geom.coordinates : [];
      if (coords.length < 2) {
        errors.push({
          code: 'MULTIPOINT_TOO_FEW_POINTS',
          severity: 'error',
          featureIndex,
          message: 'MultiPoint must contain at least 2 coordinate positions.',
        });
      }
      for (let i = 0; i < coords.length; i++) {
        checkPos(coords[i], undefined, i);
      }
      if (!hasAreaProp) {
        warnings.push({
          code: 'MISSING_AREA_DEFAULTS_TO_4HA',
          severity: 'warning',
          featureIndex,
          message: 'MultiPoint feature omits "Area"; EC TRACES NT defaults missing Area to 4 hectares.',
        });
      } else if (declaredArea !== null && declaredArea > 4 && commodity !== 'cattle') {
        errors.push({
          code: 'POINT_EXCEEDS_4HA_POLYGON_REQUIRED',
          severity: 'error',
          featureIndex,
          message: `MultiPoint geometry declares Area=${declaredArea} ha (> 4 ha). Polygons are required over 4 ha for non-cattle commodities.`,
        });
      }
      totalComputedHectares += declaredArea ?? 4;
    } else if (gType === 'Polygon') {
      const rings = Array.isArray(geom.coordinates) ? geom.coordinates : [];
      const polyHa = validatePolygonRings(rings);
      totalComputedHectares += polyHa;
      if (declaredArea !== null && declaredArea > 0 && polyHa > 0) {
        const ratio = Math.abs(declaredArea - polyHa) / polyHa;
        if (ratio > 0.35 && Math.abs(declaredArea - polyHa) > 0.5) {
          warnings.push({
            code: 'DECLARED_AREA_MISMATCH',
            severity: 'warning',
            featureIndex,
            message: `Declared Area (${declaredArea} ha) differs substantially from geodesic polygon area (${polyHa.toFixed(2)} ha).`,
          });
        }
      }
    } else if (gType === 'MultiPolygon') {
      const polys = Array.isArray(geom.coordinates) ? geom.coordinates : [];
      if (polys.length < 2) {
        warnings.push({
          code: 'SINGLE_PART_MULTIPOLYGON',
          severity: 'warning',
          featureIndex,
          message: 'MultiPolygon contains fewer than 2 polygons; TRACES Type I/II expects Polygon for single plots.',
        });
      }
      let multiHa = 0;
      for (const polyRings of polys) {
        if (Array.isArray(polyRings)) {
          multiHa += validatePolygonRings(polyRings);
        }
      }
      totalComputedHectares += multiHa;
    }
  };

  for (let i = 0; i < features.length; i++) {
    const feat = features[i];
    const props = feat.properties ?? {};

    for (const key of Object.keys(props)) {
      if (!ALLOWED_PROP_KEYS.has(key)) {
        const lower = key.toLowerCase();
        const canonical = CANONICAL_PROP_MAP.get(lower);
        if (canonical) {
          errors.push({
            code: 'CASE_SENSITIVE_PROPERTY_KEY',
            severity: 'error',
            featureIndex: i,
            path: `properties.${key}`,
            message: `Invalid property casing "${key}"; EC TRACES NT is case-sensitive and requires "${canonical}".`,
          });
        } else if (lower === 'geometry') {
          errors.push({
            code: 'INVALID_PROPERTY_NAME_GEOMETRY',
            severity: 'error',
            featureIndex: i,
            path: `properties.${key}`,
            message: 'Property key "geometry" inside properties is invalid per EC TRACES GeoJSON specification.',
          });
        } else {
          warnings.push({
            code: 'UNEXPECTED_PROPERTY_KEY',
            severity: 'warning',
            featureIndex: i,
            path: `properties.${key}`,
            message: `Non-standard TRACES property "${key}" (TRACES only maps ProducerName, ProducerCountry, ProductionPlace, Area).`,
          });
        }
      }
    }

    const rawCountry = props.ProducerCountry ?? params.fallbackCountry;
    let validCountry: string | null = null;
    if (rawCountry !== undefined && rawCountry !== null && String(rawCountry).trim() !== '') {
      const cc = String(rawCountry).trim();
      if (!/^[A-Z]{2}$/.test(cc) || !VALID_ISO2_COUNTRIES.has(cc)) {
        errors.push({
          code: 'INVALID_PRODUCER_COUNTRY_ISO2',
          severity: 'error',
          featureIndex: i,
          path: 'properties.ProducerCountry',
          message: `Invalid ProducerCountry "${cc}"; must be uppercase ISO-3166-1 alpha-2 (e.g. "BR", "CO", "CI").`,
        });
      } else {
        validCountry = cc;
        countryCounts.set(cc, (countryCounts.get(cc) ?? 0) + 1);
      }
    } else if (variantChecked === 'TypeII') {
      errors.push({
        code: 'TYPE_II_MISSING_PRODUCER_COUNTRY',
        severity: 'error',
        featureIndex: i,
        path: 'properties.ProducerCountry',
        message: 'Type II multi-producer GeoJSON requires "ProducerCountry" on every Feature.',
      });
    }

    if (!props.ProductionPlace) {
      warnings.push({
        code: 'MISSING_PRODUCTION_PLACE_RECOMMENDED',
        severity: 'warning',
        featureIndex: i,
        message: 'EC TRACES recommends providing "ProductionPlace" on every Feature.',
      });
    }
    if (variantChecked === 'TypeII' && !props.ProducerName) {
      warnings.push({
        code: 'TYPE_II_MISSING_PRODUCER_NAME',
        severity: 'warning',
        featureIndex: i,
        message: 'Type II GeoJSON groups producers by "ProducerName" and "ProducerCountry".',
      });
    }

    let declaredArea: number | null = null;
    const hasAreaProp = Object.prototype.hasOwnProperty.call(props, 'Area');
    if (hasAreaProp) {
      if (typeof props.Area === 'string') {
        errors.push({
          code: 'AREA_MUST_BE_NUMBER_NOT_STRING',
          severity: 'error',
          featureIndex: i,
          path: 'properties.Area',
          message: `Property "Area" is a string ("${props.Area}"); EC TRACES evaluates quoted strings as Area = 0. Must be a JSON number.`,
        });
      } else if (typeof props.Area !== 'number' || !Number.isFinite(props.Area) || props.Area < 0) {
        errors.push({
          code: 'INVALID_AREA_VALUE',
          severity: 'error',
          featureIndex: i,
          path: 'properties.Area',
          message: 'Property "Area" must be a non-negative finite number in hectares.',
        });
      } else {
        declaredArea = props.Area;
      }
    }

    validateGeometry(feat.geometry, i, validCountry, declaredArea, hasAreaProp);
  }

  // Detect duplicate plot geometries within the same GeoJSON submission (TRACES 6-decimal equality)
  const roundCoordsKey = (val: unknown): unknown => {
    if (Array.isArray(val)) {
      if (val.length >= 2 && typeof val[0] === 'number' && typeof val[1] === 'number') {
        return [Number(val[0].toFixed(6)), Number(val[1].toFixed(6))];
      }
      return val.map(roundCoordsKey);
    }
    return val;
  };
  const seenPlotHashes = new Map<string, number>();
  for (let i = 0; i < features.length; i++) {
    const geom = features[i].geometry;
    if (!geom || typeof geom.type !== 'string' || !('coordinates' in geom)) continue;
    const hash = `${geom.type}:${JSON.stringify(roundCoordsKey(geom.coordinates))}`;
    const prevIdx = seenPlotHashes.get(hash);
    if (prevIdx !== undefined) {
      warnings.push({
        code: 'DUPLICATE_PLOT_DETECTED',
        severity: 'warning',
        featureIndex: i,
        message: `Feature #${i} duplicates geometry from feature #${prevIdx} at 6-decimal precision; remove duplicate plots before TRACES upload.`,
      });
    } else {
      seenPlotHashes.set(hash, i);
    }
  }

  // Deduplicate high-frequency warnings (e.g. HIGH_PRECISION_WARNING across 500 vertices)
  const dedupedWarnings: ValidationIssue[] = [];
  let precisionWarnCount = 0;
  for (const w of warnings) {
    if (w.code === 'HIGH_PRECISION_WARNING') {
      precisionWarnCount++;
      if (precisionWarnCount === 1) {
        dedupedWarnings.push(w);
      }
    } else {
      dedupedWarnings.push(w);
    }
  }
  if (precisionWarnCount > 1) {
    dedupedWarnings[0] = {
      ...dedupedWarnings[0],
      message: `${precisionWarnCount} coordinates exceed 6 decimal places; EC TRACES NT rounds stored coordinates to 6 decimals (~0.11m).`,
    };
  }

  if (countryCounts.size > 1) {
    dedupedWarnings.push({
      code: 'MULTI_COUNTRY_SEPARATE_DECLARATION_WARNING',
      severity: 'warning',
      message: `GeoJSON features span ${countryCounts.size} countries (${[...countryCounts.keys()].join(', ')}). Per EC TRACES NT FAQ 7.13, plots for each country of production must be submitted separately.`,
    });
  }

  const countryRiskSummary: CountryRiskEntry[] = [...countryCounts.entries()].map(([cc, count]) =>
    classifyCountryRisk(cc, count),
  );

  const isValid = errors.length === 0;
  const verdictReason = isValid
    ? `TRACES-compliant (${variantChecked}, ${features.length} plot(s), ${dedupedWarnings.length} warning(s)).`
    : `Failed TRACES pre-flight with ${errors.length} error(s): ${errors
        .slice(0, 3)
        .map((e) => e.code)
        .join(', ')}.`;

  return {
    recordType: 'geojson-validation',
    name,
    isValid,
    billable: true,
    variantChecked,
    featureCount: features.length,
    byteSize,
    originalSha256,
    originalKvKey: null,
    errorCount: errors.length,
    warningCount: dedupedWarnings.length,
    errors,
    warnings: dedupedWarnings,
    geometryTypes: [...geometryTypesSet],
    countryRiskSummary,
    totalComputedHectares: Number(totalComputedHectares.toFixed(4)),
    autoFixed: false,
    fixedIsValid: null,
    fixedKvKey: null,
    fixedSha256: null,
    fixedGeoJson: null,
    autoFixSummary: null,
    coordinateDiffs: null,
    informationSystemNotes: INFO_SYSTEM_2026_1565_NOTES,
    verdictReason,
  };
}
