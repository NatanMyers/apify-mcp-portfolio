import { describe, expect, it } from 'vitest';
import { checkAnnex1CnCode } from '../src/annex1Checker.js';
import { autoFixGeoJson } from '../src/autofix.js';
import { classifyCountryRisk, EUDR_HIGH_RISK_COUNTRIES, EUDR_LOW_RISK_COUNTRIES } from '../src/countryRisk.js';
import { computeRingAreaHectares, validateGeoJsonPayload } from '../src/validator.js';

describe('eudr-geojson-compliance-validator', () => {
  it('validates a compliant EC TRACES Type I polygon cleanly', () => {
    const geo = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {
            ProductionPlace: 'FAZENDA TABOAO I',
            Area: 14.4,
            ProducerCountry: 'BR',
          },
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [-49.004616, -22.734322],
                [-49.00683, -22.73526],
                [-49.00909, -22.736299],
                [-49.007133, -22.740146],
                [-49.004758, -22.740166],
                [-49.004616, -22.734322],
              ],
            ],
          },
        },
      ],
    };

    const res = validateGeoJsonPayload({ input: geo });
    expect(res.isValid).toBe(true);
    expect(res.errorCount).toBe(0);
    expect(res.originalSha256).toMatch(/^[a-f0-9]{64}$/);
    const rawStr = JSON.stringify(geo);
    const resFromStr = validateGeoJsonPayload({ input: rawStr });
    expect(resFromStr.originalSha256).toBe(res.originalSha256);
    expect(res.countryRiskSummary[0]).toMatchObject({
      countryCode: 'BR',
      riskTier: 'standard',
      checkRatePercent: 3,
    });
    expect(computeRingAreaHectares(geo.features[0].geometry.coordinates[0] as Array<[number, number]>)).toBeGreaterThan(10);
  });

  it('catches swapped [lat, lon], string Area, casing typos, open rings, self-intersection, holes, LineString, and 4-ha Point violations', () => {
    // 1. Swapped coordinates for Brazil + string Area + typo key + open ring + post-truncation duplicate
    const bad = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {
            productionplace: 'Bad Plot',
            ProducerCountry: 'BR',
            Area: '3',
          },
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [-22.73432211, -49.00461611],
                [-22.73432222, -49.00461622],
                [-22.735, -49.006],
                [-22.736, -49.004],
              ],
            ],
          },
        },
      ],
    };
    const r1 = validateGeoJsonPayload({ input: bad });
    const codes1 = r1.errors.map((e) => e.code);
    expect(codes1).toContain('CASE_SENSITIVE_PROPERTY_KEY');
    expect(codes1).toContain('AREA_MUST_BE_NUMBER_NOT_STRING');
    expect(codes1).toContain('SWAPPED_LAT_LON_SUSPECTED');
    expect(codes1).toContain('UNCLOSED_POLYGON_RING');
    expect(codes1).toContain('POST_TRUNCATION_DUPLICATE_VERTEX');

    // 2. Figure-eight self-intersection & hole
    const bowtieAndHole = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { ProducerCountry: 'DE', Area: 5 },
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [10.0, 50.0],
                [10.01, 50.01],
                [10.01, 50.0],
                [10.0, 50.01],
                [10.0, 50.0],
              ],
              [
                [10.002, 50.002],
                [10.004, 50.002],
                [10.004, 50.004],
                [10.002, 50.002],
              ],
            ],
          },
        },
      ],
    };
    const r2 = validateGeoJsonPayload({ input: bowtieAndHole });
    expect(r2.errors.map((e) => e.code)).toContain('POLYGON_HAS_HOLES_FORBIDDEN');
    expect(r2.errors.map((e) => e.code)).toContain('POLYGON_SELF_INTERSECTION');

    // 3. 4-ha rule: Point > 4 ha disallowed for coffee, allowed for cattle
    const bigPoint = {
      type: 'Feature',
      properties: { ProducerCountry: 'CO', Area: 8.5, ProductionPlace: 'Farm' },
      geometry: { type: 'Point', coordinates: [-75.5, 5.0] },
    };
    expect(validateGeoJsonPayload({ input: bigPoint, commodity: 'coffee' }).errors.map((e) => e.code)).toContain(
      'POINT_EXCEEDS_4HA_POLYGON_REQUIRED',
    );
    expect(validateGeoJsonPayload({ input: bigPoint, commodity: 'cattle' }).isValid).toBe(true);

    // 4. Forbidden LineString
    const line = {
      type: 'Feature',
      properties: { ProducerCountry: 'FR' },
      geometry: { type: 'LineString', coordinates: [[2.0, 48.0], [2.1, 48.1]] },
    };
    expect(validateGeoJsonPayload({ input: line }).errors.map((e) => e.code)).toContain('FORBIDDEN_GEOMETRY_TYPE');
  });

  it('auto-fixes swapped coords, casing, string Area, 6-decimal rounding, duplicate vertices, and open rings into valid TRACES GeoJSON', () => {
    const fixable = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {
            productionplace: 'Ghana Cocoa',
            producercountry: 'gh',
            area: '3.25',
          },
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [6.68851234, -1.62441234, 150],
                [6.68851239, -1.62441239, 150],
                [6.6885, -1.621, 150],
                [6.6915, -1.621, 150],
                [6.6915, -1.62441234, 150],
              ],
            ],
          },
        },
      ],
    };

    const { fixedGeoJson, validationAfterFix, autoFixSummary, coordinateDiffs } = autoFixGeoJson({
      input: fixable,
      stripAltitude: true,
    });
    expect(fixedGeoJson).not.toBeNull();
    expect(validationAfterFix?.isValid).toBe(true);
    expect(validationAfterFix?.errorCount).toBe(0);
    const props = (fixedGeoJson as any).features[0].properties;
    expect(props.ProducerCountry).toBe('GH');
    expect(props.Area).toBe(3.25);
    expect((fixedGeoJson as any).features[0].geometry.coordinates[0][0]).toHaveLength(2);
    expect(autoFixSummary).toMatchObject({
      geometryModified: true,
      propertiesModified: true,
      coordinatesSwappedCount: 5,
      altitudesStrippedCount: 5,
      duplicateVerticesRemovedCount: 1,
      ringsClosedCount: 1,
      coordinateDiffsTruncated: false,
    });
    expect(coordinateDiffs).not.toBeNull();
    expect(coordinateDiffs!.some((d) => d.reason === 'SWAPPED_LAT_LON' && d.before?.[0] === 6.68851234 && d.after?.[0] === -1.624412)).toBe(true);
    expect(coordinateDiffs!.some((d) => d.reason === 'DUPLICATE_VERTEX_REMOVED' && d.after === null)).toBe(true);
    expect(coordinateDiffs!.some((d) => d.reason === 'RING_CLOSED' && d.before === null && d.after?.[0] === -1.624412)).toBe(true);
    expect(autoFixSummary!.propertyChanges.some((p) => p.key === 'area -> Area' && p.before === '3.25' && p.after === 3.25)).toBe(true);
  });

  it('evaluates Reg. 2026/2102 Annex I rules, removals, 2027 additions, EUTR no-deferral, and 2025/1093 country tiers', () => {
    expect(EUDR_LOW_RISK_COUNTRIES.size).toBe(140);
    expect(EUDR_HIGH_RISK_COUNTRIES.size).toBe(4);
    expect(classifyCountryRisk('RU').riskTier).toBe('high');
    expect(classifyCountryRisk('FR').riskTier).toBe('low');
    expect(classifyCountryRisk('VU').riskTier).toBe('low');
    expect(classifyCountryRisk('BR').riskTier).toBe('standard');

    // Leather removed 18 Sep 2026
    const leather = checkAnnex1CnCode({ item: '4104 11 00' });
    expect(leather.inScope).toBe(false);
    expect(leather.scopeStatus).toBe('REMOVED');

    // Soluble coffee applies 30 Dec 2027
    const instantCoffee = checkAnnex1CnCode({ item: '2101 11 00' });
    expect(instantCoffee.inScope).toBe(true);
    expect(instantCoffee.scopeStatus).toBe('ADDED_2027');
    expect(instantCoffee.applicableFrom).toBe('2027-12-30');

    // Wood has NO micro/small deferral; coffee DOES if established before 2024-12-31
    const smallWood = checkAnnex1CnCode({
      item: { code: '4407 11 10', operatorSize: 'micro_or_small', establishedBefore20241231: true },
    });
    expect(smallWood.applicableFrom).toBe('2026-12-30');
    expect(smallWood.subjectToEutrNoDeferral).toBe(true);

    const smallCoffee = checkAnnex1CnCode({
      item: { code: '0901 11 00', operatorSize: 'micro_or_small', establishedBefore20241231: true },
    });
    expect(smallCoffee.applicableFrom).toBe('2027-06-30');

    // Packing supporting another product is excluded
    const woodenPalletWithGoods = checkAnnex1CnCode({
      item: { code: '4415 20 20', isPackagingCarryingOtherGoods: true },
    });
    expect(woodenPalletWithGoods.inScope).toBe(false);
    expect(woodenPalletWithGoods.scopeStatus).toBe('EXCLUDED');
  });

  it('supports Implementing Reg. 2026/1565 roles, HS6/4-digit headings, BOM stripping, and multi-country warning', () => {
    // HS6 trailing-zero lookup: 210111 -> 2101 11 00
    const hs6Coffee = checkAnnex1CnCode({ item: '210111' });
    expect(hs6Coffee.inScope).toBe(true);
    expect(hs6Coffee.scopeStatus).toBe('ADDED_2027');
    expect(hs6Coffee.applicableFrom).toBe('2027-12-30');

    // 4-digit heading partial match: 3401 -> 3401 11 00 / 3401 20
    const headingSoap = checkAnnex1CnCode({ item: '3401' });
    expect(headingSoap.scopeStatus).toBe('PARTIAL_HEADING_MATCH');
    expect(headingSoap.candidateSubheadings.length).toBeGreaterThanOrEqual(2);

    // Downstream operator / trader does NOT submit DDS
    const downstream = checkAnnex1CnCode({
      item: { code: '0901 11 00', operatorRole: 'downstream_operator' },
    });
    expect(downstream.ddsRequired).toBe(false);
    expect(downstream.submissionType).toBe('NONE_DOWNSTREAM_EXEMPT');

    // Micro/small primary operator in low-risk vs standard-risk country
    const smallLowRisk = checkAnnex1CnCode({
      item: { code: '4403 11 00', operatorRole: 'micro_small_primary_operator', producerCountry: 'DE' },
    });
    expect(smallLowRisk.submissionType).toBe('SIMPLIFIED_DECLARATION');
    expect(smallLowRisk.geolocationOptionalPostalAddressAllowed).toBe(true);

    const smallStandardRisk = checkAnnex1CnCode({
      item: { code: '0901 11 00', operatorRole: 'micro_small_primary_operator', producerCountry: 'BR' },
    });
    expect(smallStandardRisk.submissionType).toBe('FULL_DDS');
    expect(smallStandardRisk.ddsRequired).toBe(true);

    // BOM-prefixed GeoJSON + multi-country warning + extra prop removal in autofix
    const bomGeo = `\uFEFF${JSON.stringify({
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', properties: { ProducerCountry: 'GH', Area: 2, CustomNote: 'drop' }, geometry: { type: 'Point', coordinates: [-1.62, 6.68] } },
        { type: 'Feature', properties: { ProducerCountry: 'CI', Area: 2 }, geometry: { type: 'Point', coordinates: [-4.01, 5.34] } },
        { type: 'Feature', properties: { ProducerCountry: 'GH', Area: 2 }, geometry: { type: 'Point', coordinates: [-1.62, 6.68] } },
      ],
    })}`;
    const v = validateGeoJsonPayload({ input: bomGeo });
    expect(v.warnings.map((w) => w.code)).toContain('MULTI_COUNTRY_SEPARATE_DECLARATION_WARNING');
    expect(v.warnings.map((w) => w.code)).toContain('DUPLICATE_PLOT_DETECTED');
    expect(v.informationSystemNotes.some((n) => n.includes('2026/1565'))).toBe(true);

    const fixed = autoFixGeoJson({ input: bomGeo });
    expect(fixed.validationAfterFix?.warnings.map((w) => w.code)).not.toContain('UNEXPECTED_PROPERTY_KEY');
  });
});
