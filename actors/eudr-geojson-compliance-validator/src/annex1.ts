import type { EudrCommodity } from './types.js';

export interface Annex1Entry {
  prefix: string;
  displayCode: string;
  commodity: EudrCommodity;
  isEx: boolean;
  description: string;
  status: 'IN_SCOPE' | 'ADDED_2027' | 'REMOVED';
  effectiveDate: string; // YYYY-MM-DD
  eutrNoDeferral?: boolean;
  excludesUsedAndSecondHand?: boolean;
  excludesWasteDirective?: boolean;
  excludesPackagingSupportingOtherGoods?: boolean;
  excludesMedicinalProducts?: boolean;
  excludesRecoveredMaterial?: boolean;
  excludesCorrespondenceAndMarketing?: boolean;
  note?: string;
}

/**
 * Consolidated EUDR Annex I as amended by Regulation (EU) 2025/2650
 * and Commission Delegated Regulation (EU) 2026/2102 (in force 18 Sep 2026).
 */
export const ANNEX_1_ENTRIES: Annex1Entry[] = [
  // === CATTLE (Genus Bos only; excludes buffalo/bison) ===
  {
    prefix: '010221',
    displayCode: 'ex 0102 21',
    commodity: 'cattle',
    isEx: true,
    description: 'Live pure-bred breeding cattle (genus Bos only)',
    status: 'IN_SCOPE',
    effectiveDate: '2026-12-30',
    note: 'Applies only to genus Bos (0102 21 / 0102 29); excludes buffalo & bison.',
  },
  {
    prefix: '010229',
    displayCode: 'ex 0102 29',
    commodity: 'cattle',
    isEx: true,
    description: 'Other live cattle (genus Bos only)',
    status: 'IN_SCOPE',
    effectiveDate: '2026-12-30',
    note: 'Applies only to genus Bos (0102 21 / 0102 29); excludes buffalo & bison.',
  },
  {
    prefix: '0102',
    displayCode: '0102 (other)',
    commodity: 'cattle',
    isEx: true,
    description: 'Non-Bos live bovine animals (buffalo/bison under 0102 31/39/90)',
    status: 'REMOVED',
    effectiveDate: '2026-09-18',
    note: 'Delegated Reg. 2026/2102 clarified only 0102 21 and 0102 29 (genus Bos) are covered.',
  },
  {
    prefix: '0201',
    displayCode: 'ex 0201',
    commodity: 'cattle',
    isEx: true,
    description: 'Meat of cattle, fresh or chilled',
    status: 'IN_SCOPE',
    effectiveDate: '2026-12-30',
  },
  {
    prefix: '0202',
    displayCode: 'ex 0202',
    commodity: 'cattle',
    isEx: true,
    description: 'Meat of cattle, frozen',
    status: 'IN_SCOPE',
    effectiveDate: '2026-12-30',
  },
  {
    prefix: '020610',
    displayCode: 'ex 0206 10',
    commodity: 'cattle',
    isEx: true,
    description: 'Edible offal of cattle, fresh or chilled',
    status: 'IN_SCOPE',
    effectiveDate: '2026-12-30',
  },
  {
    prefix: '02062100',
    displayCode: 'ex 0206 21 00',
    commodity: 'cattle',
    isEx: true,
    description: 'Frozen cattle tongues',
    status: 'ADDED_2027',
    effectiveDate: '2027-12-30',
    note: 'Added by Delegated Reg. 2026/2102; applies from 30 December 2027.',
  },
  {
    prefix: '020622',
    displayCode: 'ex 0206 22',
    commodity: 'cattle',
    isEx: true,
    description: 'Edible cattle livers, frozen',
    status: 'IN_SCOPE',
    effectiveDate: '2026-12-30',
  },
  {
    prefix: '020629',
    displayCode: 'ex 0206 29',
    commodity: 'cattle',
    isEx: true,
    description: 'Edible cattle offal (excluding tongues and livers), frozen',
    status: 'IN_SCOPE',
    effectiveDate: '2026-12-30',
  },
  {
    prefix: '160250',
    displayCode: 'ex 1602 50',
    commodity: 'cattle',
    isEx: true,
    description: 'Other prepared or preserved meat, meat offal, blood, of cattle',
    status: 'IN_SCOPE',
    effectiveDate: '2026-12-30',
  },
  {
    prefix: '4101',
    displayCode: 'ex 4101',
    commodity: 'cattle',
    isEx: true,
    description: 'Raw hides and skins of cattle (REMOVED by Reg. 2026/2102)',
    status: 'REMOVED',
    effectiveDate: '2026-09-18',
    note: 'Deleted from Annex I effective 18 September 2026 under Delegated Reg. (EU) 2026/2102.',
  },
  {
    prefix: '4104',
    displayCode: 'ex 4104',
    commodity: 'cattle',
    isEx: true,
    description: 'Tanned or crust hides and skins of cattle (REMOVED by Reg. 2026/2102)',
    status: 'REMOVED',
    effectiveDate: '2026-09-18',
    note: 'Deleted from Annex I effective 18 September 2026 under Delegated Reg. (EU) 2026/2102.',
  },
  {
    prefix: '4107',
    displayCode: 'ex 4107',
    commodity: 'cattle',
    isEx: true,
    description: 'Leather of cattle further prepared after tanning (REMOVED by Reg. 2026/2102)',
    status: 'REMOVED',
    effectiveDate: '2026-09-18',
    note: 'Deleted from Annex I effective 18 September 2026 under Delegated Reg. (EU) 2026/2102.',
  },

  // === COCOA ===
  { prefix: '1801', displayCode: '1801', commodity: 'cocoa', isEx: false, description: 'Cocoa beans, whole or broken, raw or roasted', status: 'IN_SCOPE', effectiveDate: '2026-12-30' },
  { prefix: '1802', displayCode: '1802', commodity: 'cocoa', isEx: false, description: 'Cocoa shells, husks, skins and other cocoa waste', status: 'IN_SCOPE', effectiveDate: '2026-12-30', excludesWasteDirective: true },
  { prefix: '1803', displayCode: '1803', commodity: 'cocoa', isEx: false, description: 'Cocoa paste, whether or not defatted', status: 'IN_SCOPE', effectiveDate: '2026-12-30' },
  { prefix: '1804', displayCode: '1804', commodity: 'cocoa', isEx: false, description: 'Cocoa butter, fat and oil', status: 'IN_SCOPE', effectiveDate: '2026-12-30' },
  { prefix: '1805', displayCode: '1805', commodity: 'cocoa', isEx: false, description: 'Cocoa powder, not containing added sugar or other sweetening matter', status: 'IN_SCOPE', effectiveDate: '2026-12-30' },
  { prefix: '1806', displayCode: '1806', commodity: 'cocoa', isEx: false, description: 'Chocolate and other food preparations containing cocoa', status: 'IN_SCOPE', effectiveDate: '2026-12-30' },

  // === COFFEE ===
  { prefix: '0901', displayCode: '0901', commodity: 'coffee', isEx: false, description: 'Coffee, whether or not roasted or decaffeinated; husks and skins; coffee substitutes containing coffee', status: 'IN_SCOPE', effectiveDate: '2026-12-30' },
  { prefix: '21011100', displayCode: '2101 11 00', commodity: 'coffee', isEx: false, description: 'Extracts, essences, and concentrates of coffee (soluble/instant coffee)', status: 'ADDED_2027', effectiveDate: '2027-12-30', note: 'Added by Delegated Reg. 2026/2102; applies from 30 December 2027.' },

  // === OIL PALM (Elaeis spp. only) ===
  { prefix: '12071000', displayCode: 'ex 1207 10 00', commodity: 'oil_palm', isEx: true, description: 'Palm nuts and kernels', status: 'IN_SCOPE', effectiveDate: '2026-12-30' },
  { prefix: '1511', displayCode: 'ex 1511', commodity: 'oil_palm', isEx: true, description: 'Palm oil and its fractions, whether or not refined, not chemically modified', status: 'IN_SCOPE', effectiveDate: '2026-12-30', excludesWasteDirective: true },
  { prefix: '151321', displayCode: 'ex 1513 21', commodity: 'oil_palm', isEx: true, description: 'Crude palm kernel and babassu oil and fractions (Elaeis spp. only)', status: 'IN_SCOPE', effectiveDate: '2026-12-30', excludesWasteDirective: true },
  { prefix: '151329', displayCode: 'ex 1513 29', commodity: 'oil_palm', isEx: true, description: 'Refined palm kernel and babassu oil and fractions (Elaeis spp. only)', status: 'IN_SCOPE', effectiveDate: '2026-12-30', excludesWasteDirective: true },
  { prefix: '151620', displayCode: 'ex 1516 20', commodity: 'oil_palm', isEx: true, description: 'Partly/wholly hydrogenated or inter-esterified palm oils', status: 'ADDED_2027', effectiveDate: '2027-12-30', excludesMedicinalProducts: true },
  { prefix: '151800', displayCode: 'ex 1518 00', commodity: 'oil_palm', isEx: true, description: 'Chemically modified palm oils and inedible fat mixtures using oil palm', status: 'ADDED_2027', effectiveDate: '2027-12-30', excludesWasteDirective: true },
  { prefix: '152000', displayCode: 'ex 1520 00', commodity: 'oil_palm', isEx: true, description: 'Crude glycerol, glycerol waters and lyes produced using oil palm', status: 'ADDED_2027', effectiveDate: '2027-12-30' },
  { prefix: '23066000', displayCode: 'ex 2306 60 00', commodity: 'oil_palm', isEx: true, description: 'Oilcake and solid residues of palm nuts or kernels', status: 'IN_SCOPE', effectiveDate: '2026-12-30' },
  { prefix: '290516', displayCode: 'ex 2905 16', commodity: 'oil_palm', isEx: true, description: 'Octanol and isomers synthesized using oil palm', status: 'ADDED_2027', effectiveDate: '2027-12-30' },
  { prefix: '29051700', displayCode: 'ex 2905 17 00', commodity: 'oil_palm', isEx: true, description: 'Lauryl, cetyl, and stearyl alcohols synthesized using oil palm', status: 'ADDED_2027', effectiveDate: '2027-12-30', excludesMedicinalProducts: true },
  { prefix: '29051900', displayCode: 'ex 2905 19 00', commodity: 'oil_palm', isEx: true, description: 'Other saturated monohydric alcohols synthesized using oil palm', status: 'ADDED_2027', effectiveDate: '2027-12-30' },
  { prefix: '290545', displayCode: 'ex 2905 45', commodity: 'oil_palm', isEx: true, description: 'Glycerol >=95% purity synthesized using oil palm', status: 'IN_SCOPE', effectiveDate: '2026-12-30', excludesMedicinalProducts: true },
  { prefix: '291539', displayCode: 'ex 2915 39', commodity: 'oil_palm', isEx: true, description: 'Esters of acetic acid synthesized using oil palm', status: 'ADDED_2027', effectiveDate: '2027-12-30' },
  { prefix: '291570', displayCode: 'ex 2915 70', commodity: 'oil_palm', isEx: true, description: 'Palmitic acid, stearic acid, salts and esters synthesized using oil palm', status: 'IN_SCOPE', effectiveDate: '2026-12-30', excludesMedicinalProducts: true },
  { prefix: '291590', displayCode: 'ex 2915 90', commodity: 'oil_palm', isEx: true, description: 'Saturated acyclic monocarboxylic acids synthesized using oil palm', status: 'IN_SCOPE', effectiveDate: '2026-12-30', excludesMedicinalProducts: true },
  { prefix: '291615', displayCode: 'ex 2916 15', commodity: 'oil_palm', isEx: true, description: 'Oleic, linoleic, linolenic acids, salts and esters synthesized using oil palm', status: 'ADDED_2027', effectiveDate: '2027-12-30' },
  { prefix: '29161910', displayCode: 'ex 2916 19 10', commodity: 'oil_palm', isEx: true, description: 'Undecenoic acids, salts and esters synthesized using oil palm', status: 'ADDED_2027', effectiveDate: '2027-12-30' },
  { prefix: '292119', displayCode: 'ex 2921 19', commodity: 'oil_palm', isEx: true, description: 'Acyclic monoamines and salts synthesized using oil palm', status: 'ADDED_2027', effectiveDate: '2027-12-30', excludesMedicinalProducts: true },
  { prefix: '29239000', displayCode: 'ex 2923 90 00', commodity: 'oil_palm', isEx: true, description: 'Quaternary ammonium salts and hydroxides synthesized using oil palm', status: 'ADDED_2027', effectiveDate: '2027-12-30', excludesMedicinalProducts: true },
  { prefix: '29241900', displayCode: 'ex 2924 19 00', commodity: 'oil_palm', isEx: true, description: 'Acyclic amides, carbamates and salts synthesized using oil palm', status: 'ADDED_2027', effectiveDate: '2027-12-30', excludesMedicinalProducts: true },
  { prefix: '34011100', displayCode: 'ex 3401 11 00', commodity: 'oil_palm', isEx: true, description: 'Toilet soap in bars/cakes containing or made using oil palm', status: 'ADDED_2027', effectiveDate: '2027-12-30', excludesMedicinalProducts: true },
  { prefix: '340120', displayCode: 'ex 3401 20', commodity: 'oil_palm', isEx: true, description: 'Soap in other forms containing or made using oil palm', status: 'ADDED_2027', effectiveDate: '2027-12-30' },
  { prefix: '38231100', displayCode: 'ex 3823 11 00', commodity: 'oil_palm', isEx: true, description: 'Stearic acid, industrial, synthesized using oil palm', status: 'IN_SCOPE', effectiveDate: '2026-12-30', excludesMedicinalProducts: true },
  { prefix: '38231200', displayCode: 'ex 3823 12 00', commodity: 'oil_palm', isEx: true, description: 'Oleic acid, industrial, synthesized using oil palm', status: 'IN_SCOPE', effectiveDate: '2026-12-30', excludesMedicinalProducts: true },
  { prefix: '382319', displayCode: 'ex 3823 19', commodity: 'oil_palm', isEx: true, description: 'Industrial monocarboxylic fatty acids synthesized using oil palm', status: 'IN_SCOPE', effectiveDate: '2026-12-30', excludesWasteDirective: true },
  { prefix: '38237000', displayCode: 'ex 3823 70 00', commodity: 'oil_palm', isEx: true, description: 'Industrial fatty alcohols synthesized using oil palm', status: 'IN_SCOPE', effectiveDate: '2026-12-30' },
  { prefix: '382499', displayCode: 'ex 3824 99', commodity: 'oil_palm', isEx: true, description: 'Other chemical products/preparations containing or made using oil palm', status: 'ADDED_2027', effectiveDate: '2027-12-30', excludesMedicinalProducts: true },
  { prefix: '390729', displayCode: 'ex 3907 29', commodity: 'oil_palm', isEx: true, description: 'Other polyethers in primary forms made using oil palm', status: 'ADDED_2027', effectiveDate: '2027-12-30', excludesMedicinalProducts: true },

  // === RUBBER (Hevea brasiliensis only; excludes synthetic rubber) ===
  { prefix: '4001', displayCode: 'ex 4001', commodity: 'rubber', isEx: true, description: 'Natural rubber in primary forms or plates/sheets/strip (Hevea brasiliensis)', status: 'IN_SCOPE', effectiveDate: '2026-12-30' },
  { prefix: '4005', displayCode: 'ex 4005', commodity: 'rubber', isEx: true, description: 'Compounded rubber, unvulcanised, in primary forms or plates/sheets/strip', status: 'IN_SCOPE', effectiveDate: '2026-12-30' },
  { prefix: '4006', displayCode: 'ex 4006', commodity: 'rubber', isEx: true, description: 'Unvulcanised rubber in other forms (rods, tubes, discs, rings)', status: 'IN_SCOPE', effectiveDate: '2026-12-30' },
  { prefix: '4007', displayCode: 'ex 4007', commodity: 'rubber', isEx: true, description: 'Vulcanised rubber thread and cord', status: 'IN_SCOPE', effectiveDate: '2026-12-30' },
  { prefix: '4008', displayCode: 'ex 4008', commodity: 'rubber', isEx: true, description: 'Plates, sheets, strips, rods and profiles of vulcanised rubber', status: 'IN_SCOPE', effectiveDate: '2026-12-30', excludesUsedAndSecondHand: true },
  { prefix: '4010', displayCode: 'ex 4010', commodity: 'rubber', isEx: true, description: 'Conveyor or transmission belts of vulcanised rubber (REMOVED by Reg. 2026/2102)', status: 'REMOVED', effectiveDate: '2026-09-18', note: 'Deleted from Annex I effective 18 September 2026.' },
  { prefix: '4011', displayCode: 'ex 4011', commodity: 'rubber', isEx: true, description: 'New pneumatic tyres, of rubber', status: 'IN_SCOPE', effectiveDate: '2026-12-30' },
  { prefix: '40129030', displayCode: 'ex 4012 90 30', commodity: 'rubber', isEx: true, description: 'Tyre treads of rubber', status: 'IN_SCOPE', effectiveDate: '2026-12-30' },
  { prefix: '4012', displayCode: '4012 (other than 4012 90 30)', commodity: 'rubber', isEx: true, description: 'Retreaded or used pneumatic tyres and flaps (REMOVED by Reg. 2026/2102)', status: 'REMOVED', effectiveDate: '2026-09-18', note: 'Only tyre treads under 4012 90 30 remain covered; retreaded/used tyres excluded.' },
  { prefix: '4013', displayCode: 'ex 4013', commodity: 'rubber', isEx: true, description: 'Inner tubes, of rubber', status: 'IN_SCOPE', effectiveDate: '2026-12-30' },
  { prefix: '4015', displayCode: 'ex 4015', commodity: 'rubber', isEx: true, description: 'Articles of apparel and clothing accessories (gloves, etc.) of vulcanised rubber', status: 'IN_SCOPE', effectiveDate: '2026-12-30', excludesUsedAndSecondHand: true },
  { prefix: '4016', displayCode: 'ex 4016', commodity: 'rubber', isEx: true, description: 'Other articles of vulcanised rubber (REMOVED by Reg. 2026/2102)', status: 'REMOVED', effectiveDate: '2026-09-18', note: 'Deleted from Annex I effective 18 September 2026.' },
  { prefix: '4017', displayCode: 'ex 4017', commodity: 'rubber', isEx: true, description: 'Hard rubber (ebonite) in all forms and articles of hard rubber', status: 'IN_SCOPE', effectiveDate: '2026-12-30', excludesWasteDirective: true, excludesUsedAndSecondHand: true },

  // === SOYA ===
  { prefix: '12019000', displayCode: '1201 90 00', commodity: 'soya', isEx: false, description: 'Soya beans, whether or not broken: other (excluding seed)', status: 'IN_SCOPE', effectiveDate: '2026-12-30' },
  { prefix: '120110', displayCode: '1201 10', commodity: 'soya', isEx: false, description: 'Soya beans for sowing (REMOVED by Reg. 2026/2102)', status: 'REMOVED', effectiveDate: '2026-09-18', note: 'Heading 1201 narrowed strictly to 1201 90 00; sowing seeds excluded.' },
  { prefix: '120810', displayCode: '1208 10', commodity: 'soya', isEx: false, description: 'Soya bean flour and meal', status: 'IN_SCOPE', effectiveDate: '2026-12-30' },
  { prefix: '1507', displayCode: '1507', commodity: 'soya', isEx: false, description: 'Soya-bean oil and its fractions, not chemically modified', status: 'IN_SCOPE', effectiveDate: '2026-12-30' },
  { prefix: '2304', displayCode: '2304', commodity: 'soya', isEx: false, description: 'Oilcake and solid residues from extraction of soya-bean oil', status: 'IN_SCOPE', effectiveDate: '2026-12-30' },

  // === WOOD, PULP, PAPER & WOODEN FURNITURE (EUTR-covered: NO micro/small deferral!) ===
  { prefix: '4401', displayCode: 'ex 4401', commodity: 'wood', isEx: true, description: 'Fuel wood, wood chips, sawdust, wood waste/pellets', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true, excludesWasteDirective: true, excludesPackagingSupportingOtherGoods: true },
  { prefix: '4402', displayCode: 'ex 4402', commodity: 'wood', isEx: true, description: 'Wood charcoal (including shell/nut charcoal)', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true },
  { prefix: '4403', displayCode: 'ex 4403', commodity: 'wood', isEx: true, description: 'Wood in the rough', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true, excludesUsedAndSecondHand: true },
  { prefix: '4404', displayCode: 'ex 4404', commodity: 'wood', isEx: true, description: 'Hoopwood, split poles, piles, pickets, stakes', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true, excludesUsedAndSecondHand: true },
  { prefix: '4405', displayCode: 'ex 4405', commodity: 'wood', isEx: true, description: 'Wood wool; wood flour', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true, excludesPackagingSupportingOtherGoods: true },
  { prefix: '4406', displayCode: 'ex 4406', commodity: 'wood', isEx: true, description: 'Railway or tramway sleepers of wood', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true, excludesUsedAndSecondHand: true },
  { prefix: '4407', displayCode: 'ex 4407', commodity: 'wood', isEx: true, description: 'Wood sawn or chipped lengthwise (>6 mm)', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true, excludesUsedAndSecondHand: true },
  { prefix: '4408', displayCode: 'ex 4408', commodity: 'wood', isEx: true, description: 'Veneering sheets (<=6 mm)', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true },
  { prefix: '4409', displayCode: 'ex 4409', commodity: 'wood', isEx: true, description: 'Continuously shaped wood (parquet flooring strips, mouldings)', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true, excludesUsedAndSecondHand: true },
  { prefix: '4410', displayCode: 'ex 4410', commodity: 'wood', isEx: true, description: 'Particle board, OSB and similar board of wood', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true, excludesUsedAndSecondHand: true },
  { prefix: '4411', displayCode: 'ex 4411', commodity: 'wood', isEx: true, description: 'Fibreboard of wood or other ligneous materials', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true, excludesUsedAndSecondHand: true },
  { prefix: '4412', displayCode: 'ex 4412', commodity: 'wood', isEx: true, description: 'Plywood, veneered panels and similar laminated wood', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true, excludesUsedAndSecondHand: true },
  { prefix: '4413', displayCode: 'ex 4413', commodity: 'wood', isEx: true, description: 'Densified wood', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true, excludesUsedAndSecondHand: true },
  { prefix: '4414', displayCode: 'ex 4414', commodity: 'wood', isEx: true, description: 'Wooden frames for paintings, photographs, mirrors', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true, excludesUsedAndSecondHand: true },
  { prefix: '4415', displayCode: 'ex 4415', commodity: 'wood', isEx: true, description: 'Packing cases, boxes, crates, wooden pallets', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true, excludesUsedAndSecondHand: true, excludesPackagingSupportingOtherGoods: true },
  { prefix: '4416', displayCode: 'ex 4416', commodity: 'wood', isEx: true, description: 'Casks, barrels, vats, tubs and staves of wood', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true, excludesUsedAndSecondHand: true, excludesPackagingSupportingOtherGoods: true },
  { prefix: '4417', displayCode: 'ex 4417', commodity: 'wood', isEx: true, description: 'Tools, tool bodies/handles, broom/brush handles, shoe lasts of wood', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true, excludesUsedAndSecondHand: true },
  { prefix: '4418', displayCode: 'ex 4418', commodity: 'wood', isEx: true, description: 'Builders joinery and carpentry of wood', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true, excludesUsedAndSecondHand: true },
  { prefix: '4419', displayCode: 'ex 4419', commodity: 'wood', isEx: true, description: 'Tableware and kitchenware, of wood', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true, excludesUsedAndSecondHand: true },
  { prefix: '4420', displayCode: 'ex 4420', commodity: 'wood', isEx: true, description: 'Wood marquetry, caskets, wooden statuettes/ornaments', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true, excludesUsedAndSecondHand: true },
  { prefix: '4421', displayCode: 'ex 4421', commodity: 'wood', isEx: true, description: 'Other articles of wood', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true, excludesUsedAndSecondHand: true },
  { prefix: '47', displayCode: 'ex 47', commodity: 'wood', isEx: true, description: 'Pulp of wood', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true, excludesUsedAndSecondHand: true, excludesRecoveredMaterial: true },
  { prefix: '48', displayCode: 'ex 48', commodity: 'wood', isEx: true, description: 'Paper and paperboard; articles of paper pulp/paper/paperboard', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true, excludesWasteDirective: true, excludesUsedAndSecondHand: true, excludesRecoveredMaterial: true, excludesPackagingSupportingOtherGoods: true, excludesCorrespondenceAndMarketing: true },
  { prefix: '49', displayCode: 'Chapter 49', commodity: 'wood', isEx: false, description: 'Printed books, newspapers, pictures (REMOVED by Reg. 2025/2650)', status: 'REMOVED', effectiveDate: '2025-12-26', note: 'Chapter 49 printed matter was removed from Annex I by Regulation (EU) 2025/2650.' },
  { prefix: '94013100', displayCode: 'ex 9401 31 00', commodity: 'wood', isEx: true, description: 'Swivel seats with variable height adjustment, of wood', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true, excludesUsedAndSecondHand: true },
  { prefix: '94014100', displayCode: 'ex 9401 41 00', commodity: 'wood', isEx: true, description: 'Seats convertible into beds, of wood', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true, excludesUsedAndSecondHand: true },
  { prefix: '94016100', displayCode: 'ex 9401 61 00', commodity: 'wood', isEx: true, description: 'Other seats, with wooden frames, upholstered', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true, excludesUsedAndSecondHand: true },
  { prefix: '94016900', displayCode: 'ex 9401 69 00', commodity: 'wood', isEx: true, description: 'Other seats, with wooden frames, other than upholstered', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true, excludesUsedAndSecondHand: true },
  { prefix: '94018000', displayCode: 'ex 9401 80 00', commodity: 'wood', isEx: true, description: 'Other seats, of wood', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true, excludesUsedAndSecondHand: true },
  { prefix: '94019190', displayCode: 'ex 9401 91 90', commodity: 'wood', isEx: true, description: 'Other parts of seats, of wood', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true, excludesUsedAndSecondHand: true },
  { prefix: '940110', displayCode: '9401 10', commodity: 'wood', isEx: false, description: 'Seats for aircraft (REMOVED by Reg. 2026/2102)', status: 'REMOVED', effectiveDate: '2026-09-18', note: 'Only specific wooden seat subheadings remain in Annex I; aircraft seats excluded.' },
  { prefix: '940120', displayCode: '9401 20', commodity: 'wood', isEx: false, description: 'Seats for motor vehicles (REMOVED by Reg. 2026/2102)', status: 'REMOVED', effectiveDate: '2026-09-18', note: 'Only specific wooden seat subheadings remain in Annex I; motor-vehicle seats excluded.' },
  { prefix: '940330', displayCode: 'ex 9403 30', commodity: 'wood', isEx: true, description: 'Wooden office furniture', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true, excludesUsedAndSecondHand: true },
  { prefix: '940340', displayCode: 'ex 9403 40', commodity: 'wood', isEx: true, description: 'Wooden kitchen furniture', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true, excludesUsedAndSecondHand: true },
  { prefix: '940350', displayCode: 'ex 9403 50', commodity: 'wood', isEx: true, description: 'Wooden bedroom furniture', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true, excludesUsedAndSecondHand: true },
  { prefix: '940360', displayCode: 'ex 9403 60', commodity: 'wood', isEx: true, description: 'Other wooden furniture', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true, excludesUsedAndSecondHand: true },
  { prefix: '940391', displayCode: 'ex 9403 91', commodity: 'wood', isEx: true, description: 'Parts of furniture, of wood', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true, excludesUsedAndSecondHand: true },
  { prefix: '94061000', displayCode: 'ex 9406 10 00', commodity: 'wood', isEx: true, description: 'Prefabricated buildings of wood', status: 'IN_SCOPE', effectiveDate: '2026-12-30', eutrNoDeferral: true, excludesUsedAndSecondHand: true },
];
