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
    .replace(/\?/g, '??')
    .replace(/'/g, "?'")
    .replace(/\+/g, '?+')
    .replace(/:/g, '?:');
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
      const lineNo = String(it.lineNumber ?? idx + 1);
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
  const groupCodeMap: Record<string, string> = {
    '850': 'PO',
    '855': 'PR',
    '856': 'SH',
    '810': 'IN',
    '997': 'FA',
  };
  const gsCode = groupCodeMap[txSet] ?? 'PO';
  const txSegments: string[] = [];
  txSegments.push(`ST*${txSet}*${txCtrl}`);

  if (txSet === '850') {
    txSegments.push(`BEG*${p.purposeCode ?? '00'}*NE*${docNum}**${docDate}`);
    if (p.currency) txSegments.push(`CUR*BY*${p.currency}`);
    if (p.buyerName || p.buyerId) txSegments.push(`N1*BY*${p.buyerName ?? 'Buyer'}*92*${p.buyerId ?? 'BUY01'}`);
    if (p.sellerName || p.sellerId) txSegments.push(`N1*SE*${p.sellerName ?? 'Seller'}*92*${p.sellerId ?? 'SEL01'}`);
    items.forEach((it, idx) => {
      const ln = String(it.lineNumber ?? idx + 1);
      txSegments.push(
        `PO1*${ln}*${it.quantity}*${it.unit ?? 'EA'}*${(it.unitPrice ?? 0).toFixed(2)}**VN*${it.sku ?? `SKU-${ln}`}`,
      );
      if (it.description) txSegments.push(`PID*F****${it.description}`);
    });
    txSegments.push(`CTT*${items.length}`);
  } else if (txSet === '855') {
    txSegments.push(`BAK*${p.purposeCode ?? '00'}*AC*${docNum}*${docDate}`);
    items.forEach((it, idx) => {
      const ln = String(it.lineNumber ?? idx + 1);
      txSegments.push(`PO1*${ln}*${it.quantity}*${it.unit ?? 'EA'}*${(it.unitPrice ?? 0).toFixed(2)}**VN*${it.sku ?? `SKU-${ln}`}`);
      txSegments.push(`ACK*${it.ackStatus ?? 'IA'}*${it.quantity}*${it.unit ?? 'EA'}`);
    });
    txSegments.push(`CTT*${items.length}`);
  } else if (txSet === '856') {
    txSegments.push(`BSN*${p.purposeCode ?? '00'}*${docNum}*${docDate}*1200`);
    txSegments.push('HL*1**S');
    txSegments.push('HL*2*1*O');
    items.forEach((it, idx) => {
      const hlId = idx + 3;
      txSegments.push(`HL*${hlId}*2*I`);
      txSegments.push(`LIN**VN*${it.sku ?? `SKU-${idx + 1}`}`);
      txSegments.push(`SN1**${it.quantity}*${it.unit ?? 'EA'}`);
    });
    txSegments.push(`CTT*${items.length + 2}`);
  } else if (txSet === '810') {
    txSegments.push(`BIG*${docDate}*${docNum}**${p.documentNumber ?? docNum}`);
    if (p.currency) txSegments.push(`CUR*SE*${p.currency}`);
    let sumCents = 0;
    items.forEach((it, idx) => {
      const ln = String(it.lineNumber ?? idx + 1);
      const price = it.unitPrice ?? 0;
      sumCents += Math.round(it.quantity * price * 100);
      txSegments.push(`IT1*${ln}*${it.quantity}*${it.unit ?? 'EA'}*${price.toFixed(2)}**VN*${it.sku ?? `SKU-${ln}`}`);
    });
    const finalCents = typeof p.totalAmount === 'number' ? Math.round(p.totalAmount * 100) : sumCents;
    txSegments.push(`TDS*${finalCents}`);
    txSegments.push(`CTT*${items.length}`);
  } else if (txSet === '997') {
    txSegments.push(`AK1*${p.ackGroupCode ?? 'PO'}*${p.groupControlNumber ?? '101'}`);
    txSegments.push(`AK2*${p.ackOriginalSet ?? '850'}*${p.ackOriginalControl ?? '0001'}`);
    txSegments.push(`AK5*${p.ackStatus ?? 'A'}`);
    txSegments.push(`AK9*${p.ackStatus ?? 'A'}*1*1*1`);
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
  txSegments.push(`SE*${seCount}*${txCtrl}`);

  const fullSegments = [
    `ISA*00*          *00*          *${p.senderQualifier ?? 'ZZ'}*${pad15(sender)}*${p.receiverQualifier ?? 'ZZ'}*${pad15(receiver)}*${docDate.slice(2)}*1200*U*00401*${icn}*0*P*>`,
    `GS*${gsCode}*${sender}*${receiver}*${docDate}*1200*${grpCtrl}*X*004010`,
    ...txSegments,
    `GE*1*${grpCtrl}`,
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
