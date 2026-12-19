import { parseAndValidateEdifact } from './edifact.js';
import { checkHipaaPhiTransactionSet, makeHipaaBlockedRecord } from './hipaaGate.js';
import type { EdiGeneratePayload, EdiResultRecord } from './types.js';
import { parseAndValidateX12 } from './x12.js';

function pad15(val: string): string {
  return val.slice(0, 15).padEnd(15, ' ');
}

function pad9(val: string): string {
  return val.replace(/\D/g, '').padStart(9, '0').slice(-9);
}

function cleanDate8(d?: string): string {
  const digits = (d ?? '').replace(/\D/g, '');
  if (digits.length >= 8) return digits.slice(0, 8);
  return new Date().toISOString().slice(0, 10).replace(/-/g, '');
}

function escapeEdifact(val: string): string {
  return val
    .replace(/[\r\n]+/g, ' ')
    .replace(/\?/g, '??')
    .replace(/'/g, "?'")
    .replace(/\+/g, '?+')
    .replace(/:/g, '?:');
}

function sanitizeX12(val: string): string {
  return val
    .replace(/[\r\n]+/g, ' ')
    .replace(/[*~>^]/g, '')
    .replace(/ {2,}/g, ' ')
    .trim();
}

export function generateEdiDocument(params: {
  payload: EdiGeneratePayload;
  name: string;
  includeRawSegments: boolean;
}): EdiResultRecord {
  const p = params.payload;
  const txSet = String(p.transactionSet ?? '').trim().toUpperCase();

  const hipaa = checkHipaaPhiTransactionSet(txSet);
  if (hipaa.blocked) {
    return makeHipaaBlockedRecord(params.name, 'generate', hipaa.matchedCode!);
  }

  const sender = (p.senderId ?? 'SUPPLIER01').trim();
  const receiver = (p.receiverId ?? 'RETAILER01').trim();
  const icn = pad9(p.interchangeControlNumber ?? '000000101');
  const grpCtrl = (p.groupControlNumber ?? '101').trim();
  const txCtrl = (p.transactionControlNumber ?? '0001').trim();
  const docNum = (p.documentNumber ?? 'DOC-2026-001').trim();
  const docDate = cleanDate8(p.documentDate);
  const items = Array.isArray(p.items) ? p.items : [];

  if (p.standard === 'EDIFACT') {
    const bodySegments: string[] = [];
    const msgVersion =
      txSet === 'ORDERS' ? 'ORDERS:D:96A:UN' : txSet === 'DESADV' ? 'DESADV:D:96A:UN' : 'INVOIC:D:96A:UN';
    const bgmCode = txSet === 'ORDERS' ? '220' : txSet === 'DESADV' ? '351' : '380';

    bodySegments.push(`UNH+${escapeEdifact(txCtrl)}+${msgVersion}`);
    bodySegments.push(`BGM+${bgmCode}+${escapeEdifact(docNum)}+9`);
    bodySegments.push(`DTM+137:${docDate}:102`);
    if (p.buyerId || p.buyerName) {
      bodySegments.push(
        `NAD+BY+${escapeEdifact(p.buyerId ?? 'BUYER')}::92++${escapeEdifact(p.buyerName ?? 'Buyer Org')}`,
      );
    }
    if (p.sellerId || p.sellerName) {
      bodySegments.push(
        `NAD+SU+${escapeEdifact(p.sellerId ?? 'SELLER')}::92++${escapeEdifact(p.sellerName ?? 'Seller Org')}`,
      );
    }
    if (p.currency) {
      bodySegments.push(`CUX+2:${escapeEdifact(p.currency)}:9`);
    }

    items.forEach((it, idx) => {
      const lineNo = String(it.lineNumber ?? idx + 1).replace(/\D/g, '') || String(idx + 1);
      bodySegments.push(`LIN+${lineNo}++${escapeEdifact(it.sku ?? it.gtin ?? `SKU-${lineNo}`)}:SA`);
      bodySegments.push(`QTY+21:${it.quantity}:${escapeEdifact(it.unit ?? 'PCE')}`);
      if (typeof it.unitPrice === 'number') {
        bodySegments.push(`PRI+AAA:${it.unitPrice.toFixed(2)}`);
      }
    });

    if (typeof p.totalAmount === 'number') {
      bodySegments.push(`MOA+86:${p.totalAmount.toFixed(2)}`);
    }
    bodySegments.push(`CNT+2:${items.length}`);

    const untCount = bodySegments.length + 1;
    bodySegments.push(`UNT+${untCount}+${escapeEdifact(txCtrl)}`);

    const bodyLines = [
      `UNB+UNOC:3+${escapeEdifact(sender)}:14+${escapeEdifact(receiver)}:14+${docDate.slice(2)}:1200+${icn}`,
      ...bodySegments,
      `UNZ+1+${icn}`,
    ];
    // UNA service string advice is exact 9 bytes ending in "'" (no trailing "'" appended)
    const ediText = `UNA:+.? '\n${bodyLines.join("'\n")}'`;
    const validated = parseAndValidateEdifact({
      rawText: ediText,
      name: params.name,
      mode: 'generate',
      includeRawSegments: params.includeRawSegments,
    });
    return {
      ...validated,
      status: validated.isValid ? 'GENERATED' : 'VALIDATION_FAILED',
      generatedEdi: ediText,
    };
  }

  // Default: ANSI X12
  const xSender = sanitizeX12(sender) || 'SUPPLIER01';
  const xReceiver = sanitizeX12(receiver) || 'RETAILER01';
  const xGrpCtrl = sanitizeX12(grpCtrl) || '101';
  const xTxCtrl = sanitizeX12(txCtrl) || '0001';
  const xDocNum = sanitizeX12(docNum) || 'DOC-2026-001';
  const xPurpose = sanitizeX12(p.purposeCode ?? '00') || '00';
  const xCurrency = p.currency ? sanitizeX12(p.currency) : '';
  const xBuyerName = sanitizeX12(p.buyerName ?? 'Buyer');
  const xBuyerId = sanitizeX12(p.buyerId ?? 'BUY01');
  const xSellerName = sanitizeX12(p.sellerName ?? 'Seller');
  const xSellerId = sanitizeX12(p.sellerId ?? 'SEL01');

  const groupCodeMap: Record<string, string> = {
    '850': 'PO',
    '855': 'PR',
    '856': 'SH',
    '810': 'IN',
    '997': 'FA',
  };
  const gsCode = groupCodeMap[txSet] ?? 'PO';
  const txSegments: string[] = [];
  txSegments.push(`ST*${txSet}*${xTxCtrl}`);

  if (txSet === '850') {
    txSegments.push(`BEG*${xPurpose}*NE*${xDocNum}**${docDate}`);
    if (xCurrency) txSegments.push(`CUR*BY*${xCurrency}`);
    if (p.buyerName || p.buyerId) txSegments.push(`N1*BY*${xBuyerName}*92*${xBuyerId}`);
    if (p.sellerName || p.sellerId) txSegments.push(`N1*SE*${xSellerName}*92*${xSellerId}`);
    items.forEach((it, idx) => {
      const ln = String(it.lineNumber ?? idx + 1).replace(/\D/g, '') || String(idx + 1);
      const unit = sanitizeX12(it.unit ?? 'EA') || 'EA';
      const sku = sanitizeX12(it.sku ?? `SKU-${ln}`) || `SKU-${ln}`;
      txSegments.push(`PO1*${ln}*${it.quantity}*${unit}*${(it.unitPrice ?? 0).toFixed(2)}**VN*${sku}`);
      if (it.description) {
        const desc = sanitizeX12(it.description);
        if (desc) txSegments.push(`PID*F****${desc}`);
      }
    });
    txSegments.push(`CTT*${items.length}`);
  } else if (txSet === '855') {
    txSegments.push(`BAK*${xPurpose}*AC*${xDocNum}*${docDate}`);
    items.forEach((it, idx) => {
      const ln = String(it.lineNumber ?? idx + 1).replace(/\D/g, '') || String(idx + 1);
      const unit = sanitizeX12(it.unit ?? 'EA') || 'EA';
      const sku = sanitizeX12(it.sku ?? `SKU-${ln}`) || `SKU-${ln}`;
      const ack = sanitizeX12(it.ackStatus ?? 'IA') || 'IA';
      txSegments.push(`PO1*${ln}*${it.quantity}*${unit}*${(it.unitPrice ?? 0).toFixed(2)}**VN*${sku}`);
      txSegments.push(`ACK*${ack}*${it.quantity}*${unit}`);
    });
    txSegments.push(`CTT*${items.length}`);
  } else if (txSet === '856') {
    txSegments.push(`BSN*${xPurpose}*${xDocNum}*${docDate}*1200`);
    txSegments.push('HL*1**S');
    txSegments.push('HL*2*1*O');
    items.forEach((it, idx) => {
      const hlId = idx + 3;
      const sku = sanitizeX12(it.sku ?? `SKU-${idx + 1}`) || `SKU-${idx + 1}`;
      const unit = sanitizeX12(it.unit ?? 'EA') || 'EA';
      txSegments.push(`HL*${hlId}*2*I`);
      txSegments.push(`LIN**VN*${sku}`);
      txSegments.push(`SN1**${it.quantity}*${unit}`);
    });
    txSegments.push(`CTT*${items.length + 2}`);
  } else if (txSet === '810') {
    txSegments.push(`BIG*${docDate}*${xDocNum}**${xDocNum}`);
    if (xCurrency) txSegments.push(`CUR*SE*${xCurrency}`);
    let sumCents = 0;
    items.forEach((it, idx) => {
      const ln = String(it.lineNumber ?? idx + 1).replace(/\D/g, '') || String(idx + 1);
      const unit = sanitizeX12(it.unit ?? 'EA') || 'EA';
      const sku = sanitizeX12(it.sku ?? `SKU-${ln}`) || `SKU-${ln}`;
      const price = it.unitPrice ?? 0;
      sumCents += Math.round(it.quantity * price * 100);
      txSegments.push(`IT1*${ln}*${it.quantity}*${unit}*${price.toFixed(2)}**VN*${sku}`);
    });
    const finalCents = typeof p.totalAmount === 'number' ? Math.round(p.totalAmount * 100) : sumCents;
    txSegments.push(`TDS*${finalCents}`);
    txSegments.push(`CTT*${items.length}`);
  } else if (txSet === '997') {
    txSegments.push(`AK1*${sanitizeX12(p.ackGroupCode ?? 'PO') || 'PO'}*${xGrpCtrl}`);
    txSegments.push(`AK2*${sanitizeX12(p.ackOriginalSet ?? '850') || '850'}*${sanitizeX12(p.ackOriginalControl ?? '0001') || '0001'}`);
    txSegments.push(`AK5*${sanitizeX12(p.ackStatus ?? 'A') || 'A'}`);
    txSegments.push(`AK9*${sanitizeX12(p.ackStatus ?? 'A') || 'A'}*1*1*1`);
  } else {
    return {
      name: params.name,
      mode: 'generate',
      standard: 'X12',
      transactionSet: txSet || null,
      status: 'UNSUPPORTED_OR_EMPTY',
      billable: false,
      isValid: false,
      errorCount: 1,
      warningCount: 0,
      errors: [`Unsupported X12 transactionSet '${txSet}'. Supported: 850, 855, 856, 810, 997.`],
      warnings: [],
      interchangeControlNumber: null,
      senderId: sender,
      receiverId: receiver,
      segmentCount: 0,
      summary: null,
      generatedEdi: null,
      segments: null,
    };
  }

  const seCount = txSegments.length + 1;
  txSegments.push(`SE*${seCount}*${xTxCtrl}`);

  const fullSegments = [
    `ISA*00*          *00*          *${sanitizeX12(p.senderQualifier ?? 'ZZ') || 'ZZ'}*${pad15(xSender)}*${sanitizeX12(p.receiverQualifier ?? 'ZZ') || 'ZZ'}*${pad15(xReceiver)}*${docDate.slice(2)}*1200*U*00401*${icn}*0*P*>`,
    `GS*${gsCode}*${xSender}*${xReceiver}*${docDate}*1200*${xGrpCtrl}*X*004010`,
    ...txSegments,
    `GE*1*${xGrpCtrl}`,
    `IEA*1*${icn}`,
  ];
  const ediText = fullSegments.join('~\n') + '~';
  const validated = parseAndValidateX12({
    rawText: ediText,
    name: params.name,
    mode: 'generate',
    includeRawSegments: params.includeRawSegments,
  });

  return {
    ...validated,
    status: validated.isValid ? 'GENERATED' : 'VALIDATION_FAILED',
    generatedEdi: ediText,
  };
}
