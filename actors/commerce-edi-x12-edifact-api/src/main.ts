import { Actor, ActorInputError, log } from 'apify';
import { getRemainingChargeableCount, safeCharge } from './billing.js';
import { processSingleEdiDocument } from './processor.js';
import type { EdiDocumentInput, EdiInput } from './types.js';

const DEFAULT_SAMPLE_X12_850 = [
  'ISA*00*          *00*          *ZZ*ACMEBUYER      *ZZ*SUPPLIER01     *261216*1200*U*00401*000000101*0*P*>~',
  'GS*PO*ACMEBUYER*SUPPLIER01*20261216*1200*101*X*004010~',
  'ST*850*0001~',
  'BEG*00*NE*PO-2026-8841**20261216~',
  'CUR*BY*USD~',
  'N1*BY*Acme Retail Corp*92*ACME01~',
  'N1*SE*Global Wholesale Supply*92*SUP01~',
  'PO1*1*25*EA*48.50**VN*WIDGET-100~',
  'PID*F****Industrial Sensor Kit~',
  'PO1*2*10*CS*120.00**VN*BRACKET-200~',
  'PID*F****Mounting Bracket Case~',
  'CTT*2~',
  'SE*11*0001~',
  'GE*1*101~',
  'IEA*1*000000101~',
].join('\n');

const DEFAULT_SAMPLE_GEN_997 = {
  standard: 'X12' as const,
  transactionSet: '997',
  senderId: 'SUPPLIER01',
  receiverId: 'ACMEBUYER',
  interchangeControlNumber: '000000102',
  groupControlNumber: '102',
  transactionControlNumber: '0001',
  ackGroupCode: 'PO',
  ackOriginalSet: '850',
  ackOriginalControl: '0001',
  ackStatus: 'A' as const,
};

const COMPLIANCE_DISCLAIMER =
  'Technical pre-flight and decision-support utility only—not legal, regulatory, cybersecurity, clinical, or financial advice. Independent community Actor not affiliated with or endorsed by the European Commission, EMA, CISA, or the Government of Israel. Always verify outputs against official portals (TRACES-NT, ENISA SRP, CTIS, data.gov.il, mr.gov.il) before regulatory filings or commercial commitments.';
const FREE_MAX_DOCS = 50;

await Actor.init();

try {
  let rawInput: EdiInput | null = null;
  let hadExplicitInput = true;
  try {
    rawInput = await Actor.getInput<EdiInput>();
  } catch (err) {
    if (err instanceof ActorInputError && err.code === 'NOT_FOUND') {
      hadExplicitInput = false;
    } else {
      throw err;
    }
  }

  const inputObj: EdiInput = rawInput ?? {};
  const includeRawSegments = inputObj.includeRawSegments ?? false;
  const isFreeTierCloud = Actor.isAtHome() && !Actor.configuration.userIsPaying;
  const hasExplicitTargetKey =
    ('ediText' in inputObj && inputObj.ediText !== undefined) ||
    ('generatePayload' in inputObj && inputObj.generatePayload !== undefined) ||
    ('documents' in inputObj && inputObj.documents !== undefined);
  const isZeroArgCall = !hadExplicitInput || !hasExplicitTargetKey;

  let docs: EdiDocumentInput[] = [];
  if (isZeroArgCall) {
    docs.push(
      { name: 'sample-x12-850-po.edi', mode: 'parse', ediText: DEFAULT_SAMPLE_X12_850 },
      { name: 'sample-generated-x12-997-ack.edi', mode: 'generate', generatePayload: DEFAULT_SAMPLE_GEN_997 },
    );
  } else {
    if (inputObj.ediText || inputObj.generatePayload) {
      docs.push({
        name: 'primary-edi-document',
        mode: inputObj.mode ?? 'auto',
        ediText: inputObj.ediText,
        generatePayload: inputObj.generatePayload,
      });
    }
    for (let i = 0; i < (inputObj.documents ?? []).length; i++) {
      const entry = inputObj.documents![i];
      if (typeof entry === 'string') {
        docs.push({ name: `doc-${i + 1}`, mode: inputObj.mode ?? 'auto', ediText: entry });
      } else if (entry && typeof entry === 'object') {
        docs.push({ name: entry.name ?? `doc-${i + 1}`, ...entry });
      }
    }
  }

  const freeTierCapApplied = isFreeTierCloud && docs.length > FREE_MAX_DOCS;
  if (freeTierCapApplied) {
    const requestedCount = docs.length;
    docs = docs.slice(0, FREE_MAX_DOCS);
    await Actor.setStatusMessage(
      `Free-tier cap applied: limited EDI batch from ${requestedCount} to ${FREE_MAX_DOCS} documents. Upgrade to a paid Apify plan for larger batches.`,
    );
  }

  const results = docs.map((d) => processSingleEdiDocument(d, includeRawSegments));

  let pushedCount = 0;
  let billedCount = 0;
  let hipaaBlockedCount = 0;
  let unbilledInvalidCount = 0;
  let chargeLimitReached = false;

  for (const res of results) {
    if (res.billable && res.status !== 'REJECTED_HIPAA_PHI_BLOCKED') {
      const remaining = getRemainingChargeableCount('edi-interchange');
      if (remaining <= 0) {
        chargeLimitReached = true;
        log.warning('Max total charge limit reached before next EDI interchange. Stopping.');
        break;
      }
    }

    await Actor.pushData(res);
    pushedCount++;
    if (res.status === 'REJECTED_HIPAA_PHI_BLOCKED') {
      hipaaBlockedCount++;
    } else if (!res.billable) {
      unbilledInvalidCount++;
    } else {
      const chargeRes = await safeCharge('edi-interchange', 1);
      billedCount += chargeRes.chargedCount;
      if (chargeRes.limitReached) {
        chargeLimitReached = true;
        break;
      }
    }
  }

  await Actor.setValue('RUN_SUMMARY', {
    actor: 'commerce-edi-x12-edifact-api',
    timestamp: new Date().toISOString(),
    zeroArgDefaultMode: isZeroArgCall,
    freeTierCapApplied,
    totalDocumentsProcessed: pushedCount,
    billedInterchanges: billedCount,
    hipaaBlockedCount,
    unbilledInvalidCount,
    disclaimer: COMPLIANCE_DISCLAIMER,
  });

  log.info(`Completed EDI processing: ${pushedCount} document(s), ${billedCount} billed, ${hipaaBlockedCount} HIPAA-blocked.`);
  if (chargeLimitReached) {
    await Actor.exit('Spending limit reached; partial results saved.');
  } else {
    await Actor.exit();
  }
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  log.exception(err as Error, 'commerce-edi-x12-edifact-api failed');
  await Actor.fail(message);
}
