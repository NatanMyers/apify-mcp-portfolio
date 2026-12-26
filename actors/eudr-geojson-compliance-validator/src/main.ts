import { createHash } from 'node:crypto';
import { Actor, ActorInputError, log } from 'apify';
import { checkAnnex1CnCode } from './annex1Checker.js';
import { autoFixGeoJson } from './autofix.js';
import { getRemainingChargeableCount, safeCharge } from './billing.js';
import type { CnCodeInputItem, EudrActorInput, GeoJsonBatchItem } from './types.js';
import { validateGeoJsonPayload } from './validator.js';

const DEFAULT_ZERO_ARG_VALID_GEOJSON = {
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

const DEFAULT_ZERO_ARG_FIXABLE_GEOJSON = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: {
        productionplace: 'Cocoa Farm Fix Sample',
        producercountry: 'gh',
        area: '3.2',
      },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-1.62441234, 6.68851234],
            [-1.62441239, 6.68851239],
            [-1.621, 6.6885],
            [-1.621, 6.6915],
            [-1.62441234, 6.6915],
          ],
        ],
      },
    },
  ],
};

const DEFAULT_ZERO_ARG_CN_CODES: CnCodeInputItem[] = ['0901', '4104', '2101 11 00'];
const COMPLIANCE_DISCLAIMER =
  'Technical pre-flight and decision-support utility only—not legal, regulatory, cybersecurity, clinical, or financial advice. Independent community Actor not affiliated with or endorsed by the European Commission, EMA, CISA, or the Government of Israel. Always verify outputs against official portals (TRACES-NT, ENISA SRP, CTIS, data.gov.il, mr.gov.il) before regulatory filings or commercial commitments.';
const FREE_MAX_ITEMS = 20;

await Actor.init();

try {
  let rawInput: EudrActorInput | null = null;
  let hadExplicitInput = true;
  try {
    rawInput = await Actor.getInput<EudrActorInput>();
  } catch (err) {
    if (err instanceof ActorInputError && err.code === 'NOT_FOUND') {
      hadExplicitInput = false;
    } else {
      throw err;
    }
  }

  const inputObj: EudrActorInput = rawInput ?? {};
  const isFreeTierCloud = Actor.isAtHome() && !Actor.configuration.userIsPaying;
  const hasAnyTargetKey =
    ('geoJson' in inputObj && inputObj.geoJson !== undefined) ||
    ('geoJsonList' in inputObj && inputObj.geoJsonList !== undefined) ||
    ('geoJsonUrls' in inputObj && inputObj.geoJsonUrls !== undefined) ||
    ('cnCodes' in inputObj && inputObj.cnCodes !== undefined);
  const isZeroArgCall = !hadExplicitInput || !hasAnyTargetKey;

  let geoItems: GeoJsonBatchItem[] = [];
  if (isZeroArgCall) {
    geoItems.push(
      { name: 'sample-valid-brazil-plot.geojson', geoJson: DEFAULT_ZERO_ARG_VALID_GEOJSON, autoFix: false },
      { name: 'sample-fixable-ghana-plot.geojson', geoJson: DEFAULT_ZERO_ARG_FIXABLE_GEOJSON, autoFix: true },
    );
  } else {
    if (inputObj.geoJson !== undefined) {
      geoItems.push({
        name: 'input-geojson',
        geoJson: inputObj.geoJson,
        variant: inputObj.variant,
        commodity: inputObj.commodity,
        autoFix: inputObj.autoFix,
      });
    }
    if (Array.isArray(inputObj.geoJsonList)) {
      for (let i = 0; i < inputObj.geoJsonList.length; i++) {
        const entry = inputObj.geoJsonList[i];
        if (entry && typeof entry === 'object' && 'geoJson' in entry) {
          geoItems.push(entry);
        } else {
          geoItems.push({ name: `batch-item-${i + 1}`, geoJson: entry });
        }
      }
    }
  }

  const urlFetchErrors: string[] = [];
  let requestedTotalEstimate = geoItems.length + (Array.isArray(inputObj.geoJsonUrls) ? inputObj.geoJsonUrls.length : 0);
  if (Array.isArray(inputObj.geoJsonUrls)) {
    const maxUrlsToFetch = isFreeTierCloud ? Math.max(0, FREE_MAX_ITEMS - geoItems.length) : 50;
    for (const url of inputObj.geoJsonUrls.slice(0, maxUrlsToFetch)) {
      try {
        const res = await fetch(url, {
          headers: { Accept: 'application/json, application/geo+json', 'User-Agent': 'eudr-geojson-compliance-validator/1.0' },
          signal: AbortSignal.timeout(15_000),
        });
        if (!res.ok) {
          urlFetchErrors.push(`${url}: HTTP ${res.status}`);
          continue;
        }
        const text = await res.text();
        geoItems.push({ name: url, geoJson: text });
      } catch (err) {
        urlFetchErrors.push(`${url}: ${(err as Error).message}`);
      }
    }
  }

  let cnList: CnCodeInputItem[] = isZeroArgCall
    ? DEFAULT_ZERO_ARG_CN_CODES
    : Array.isArray(inputObj.cnCodes)
      ? inputObj.cnCodes
      : [];

  requestedTotalEstimate = Math.max(requestedTotalEstimate, geoItems.length) + cnList.length;
  let freeTierCapApplied = false;
  if (isFreeTierCloud && (geoItems.length + cnList.length > FREE_MAX_ITEMS || requestedTotalEstimate > FREE_MAX_ITEMS)) {
    freeTierCapApplied = true;
    geoItems = geoItems.slice(0, FREE_MAX_ITEMS);
    cnList = cnList.slice(0, Math.max(0, FREE_MAX_ITEMS - geoItems.length));
    await Actor.setStatusMessage(
      `Free-tier cap applied: limited EUDR batch to ${FREE_MAX_ITEMS} GeoJSON/CN items. Upgrade to a paid Apify plan for full batch validation.`,
    );
  }

  let validatedCount = 0;
  let fixedCount = 0;
  let cnCheckedCount = 0;
  let unbillableErrors = 0;
  let limitReached = false;

  for (let idx = 0; idx < geoItems.length && !limitReached; idx++) {
    const item = geoItems[idx];
    const shouldAutoFix = item.autoFix ?? inputObj.autoFix ?? false;
    const validation = validateGeoJsonPayload({
      input: item.geoJson,
      name: item.name ?? `geojson-${idx + 1}`,
      variant: item.variant ?? inputObj.variant ?? 'auto',
      commodity: item.commodity ?? inputObj.commodity ?? 'auto',
      fallbackCountry: inputObj.producerCountry,
    });

    if (validation.billable && getRemainingChargeableCount('geojson-validated') <= 0) {
      limitReached = true;
      break;
    }

    if (shouldAutoFix && validation.billable && getRemainingChargeableCount('geojson-autofixed') > 0) {
      const { fixedGeoJson, validationAfterFix, autoFixSummary, coordinateDiffs } = autoFixGeoJson({
        input: item.geoJson,
        name: validation.name,
        variant: item.variant ?? inputObj.variant ?? 'auto',
        commodity: item.commodity ?? inputObj.commodity ?? 'auto',
        fallbackCountry: inputObj.producerCountry,
        stripAltitude: inputObj.stripAltitude ?? true,
      });

      if (fixedGeoJson && validationAfterFix) {
        const origKvKey = `ORIGINAL_GEOJSON_${idx + 1}.geojson`;
        const origRawStr = typeof item.geoJson === 'string' ? item.geoJson : JSON.stringify(item.geoJson);
        await Actor.setValue(origKvKey, origRawStr, { contentType: 'application/json' });

        const kvKey = `FIXED_GEOJSON_${idx + 1}.geojson`;
        const fixedJsonStr = JSON.stringify(fixedGeoJson, null, 2);
        await Actor.setValue(kvKey, fixedJsonStr, { contentType: 'application/json' });

        validation.originalKvKey = origKvKey;
        validation.autoFixed = true;
        validation.fixedIsValid = validationAfterFix.isValid;
        validation.fixedKvKey = kvKey;
        validation.fixedSha256 = createHash('sha256').update(fixedJsonStr, 'utf8').digest('hex');
        validation.fixedGeoJson = fixedGeoJson;
        validation.autoFixSummary = autoFixSummary;
        validation.coordinateDiffs = coordinateDiffs;
      }
    }

    await Actor.pushData(validation);

    if (validation.billable) {
      const r1 = await safeCharge('geojson-validated', 1);
      validatedCount += r1.chargedCount;
      if (r1.limitReached) {
        limitReached = true;
        break;
      }
      if (validation.autoFixed) {
        const r2 = await safeCharge('geojson-autofixed', 1);
        fixedCount += r2.chargedCount;
        if (r2.limitReached) {
          limitReached = true;
          break;
        }
      }
    } else {
      unbillableErrors++;
    }
  }

  for (const cnItem of cnList) {
    if (limitReached) break;
    const res = checkAnnex1CnCode({
      item: cnItem,
      defaultOperatorSize: inputObj.operatorSize,
      defaultOperatorRole: inputObj.operatorRole,
      defaultEstablishedBefore20241231: inputObj.establishedBefore20241231,
      defaultCountry: inputObj.producerCountry,
    });

    if (res.billable && getRemainingChargeableCount('cn-code-checked') <= 0) {
      limitReached = true;
      break;
    }

    await Actor.pushData(res);
    if (res.billable) {
      const chargeRes = await safeCharge('cn-code-checked', 1);
      cnCheckedCount += chargeRes.chargedCount;
      if (chargeRes.limitReached) {
        limitReached = true;
        break;
      }
    } else {
      unbillableErrors++;
    }
  }

  await Actor.setValue('RUN_SUMMARY', {
    actor: 'eudr-geojson-compliance-validator',
    timestamp: new Date().toISOString(),
    zeroArgDefaultMode: isZeroArgCall,
    freeTierCapApplied,
    geoJsonValidatedBilled: validatedCount,
    geoJsonAutoFixedBilled: fixedCount,
    cnCodesCheckedBilled: cnCheckedCount,
    unbillableInvalidItems: unbillableErrors,
    urlFetchErrors,
    disclaimer: COMPLIANCE_DISCLAIMER,
  });

  log.info(
    `Completed EUDR run: ${validatedCount} GeoJSON validated, ${fixedCount} auto-fixed, ${cnCheckedCount} CN codes checked.`,
  );
  if (limitReached) {
    await Actor.exit('Spending limit reached; partial results saved.');
  } else {
    await Actor.exit();
  }
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  log.exception(err as Error, 'eudr-geojson-compliance-validator failed');
  await Actor.fail(message);
}
