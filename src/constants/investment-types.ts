import type { InvestmentType } from '../db/schema';

export interface InvestmentTypeConfig {
  value: InvestmentType;
  label: string;
  color: string;
  description: string;

  // Form field visibility & labels (mapped to existing InvestmentRecord columns)
  nameLabel: string;
  namePlaceholder: string;
  initialAmountLabel: string;
  initialDateLabel: string;

  showCounterparty: boolean;
  counterpartyLabel: string;
  counterpartyPlaceholder: string;

  showCollateral: boolean;
  collateralLabel: string;
  collateralPlaceholder: string;

  showInterest: boolean;
  interestRateLabel: string;
  interestRatePlaceholder: string;
  interestMethodLabel: string;
  interestMethodPlaceholder: string;
  interestMethodPresets: string[];

  showDueAt: boolean;
  dueAtLabel: string;

  detailsLabel: string;
  detailsPlaceholder: string;

  // Summary & detail terminology
  investedLabel: string;
  outstandingLabel: string;
  returnedLabel: string;
  expensesLabel: string;
  openHintLabel: string;

  // Sub-record (Contribution / Business Round) labels
  historySectionTitle: string;
  addRecordButtonLabel: string;
  emptyHistoryText: string;

  // Contribution-specific labels (ignored for business)
  contributionModalAddTitle: string;
  contributionModalEditTitle: string;
  contributionAmountLabel: string;
  contributionSaleLabel: string;
  contributionSalePlaceholder: string;
  contributionExpensesLabel: string;
  contributionExpensesPlaceholder: string;
  contributionDateLabel: string;
  statusOpenLabel: string;
  statusClosedLabel: string;
  unsoldValueLabel: string;
}

export const INVESTMENT_TYPE_LIST: InvestmentTypeConfig[] = [
  {
    value: 'stocks',
    label: 'หุ้น',
    color: '#60A5FA',
    description: 'หุ้นไทย หุ้นต่างประเทศ กองทุนรวม และ ETF',
    nameLabel: 'ชื่อหุ้น / กองทุน *',
    namePlaceholder: 'เช่น PTT, AOT, S&P 500, กองทุนรวม',
    initialAmountLabel: 'ยอดเงินซื้อลงทุนเริ่มต้น (บาท) *',
    initialDateLabel: 'วันที่ซื้อลงทุน *',
    showCounterparty: true,
    counterpartyLabel: 'โบรกเกอร์ / แพลตฟอร์ม',
    counterpartyPlaceholder: 'เช่น Streaming, InnovestX, Finnomena',
    showCollateral: false,
    collateralLabel: '',
    collateralPlaceholder: '',
    showInterest: false,
    interestRateLabel: '',
    interestRatePlaceholder: '',
    interestMethodLabel: '',
    interestMethodPlaceholder: '',
    interestMethodPresets: [],
    showDueAt: false,
    dueAtLabel: '',
    detailsLabel: 'รายละเอียดหุ้น / กลยุทธ์',
    detailsPlaceholder: 'เช่น หุ้นปันผล, DCA รายเดือน, ถือระยะยาว',
    investedLabel: 'ยอดซื้อลงทุนรวม',
    outstandingLabel: 'มูลค่าที่ยังถือครอง',
    returnedLabel: 'ยอดขาย / ปันผลรับแล้ว',
    expensesLabel: 'ค่าคอมมิชชัน / ค่าธรรมเนียม',
    openHintLabel: 'แตะเพื่อจัดการรายการซื้อ/ขาย ›',
    historySectionTitle: 'ประวัติการซื้อ / ขายหุ้น',
    addRecordButtonLabel: '+ เพิ่มรายการซื้อ/ขาย',
    emptyHistoryText:
      'ยังไม่มีประวัติการซื้อ/ขาย กด "+ เพิ่มรายการซื้อ/ขาย" เพื่อเริ่มบันทึก',
    contributionModalAddTitle: 'เพิ่มรายการซื้อ / ขายหุ้น',
    contributionModalEditTitle: 'แก้ไขรายการซื้อ / ขายหุ้น',
    contributionAmountLabel: 'ยอดเงินซื้อลงทุน (บาท) *',
    contributionSaleLabel: 'ยอดขาย / ปันผลที่ได้รับ (บาท) — เว้นว่างหากยังถือครอง',
    contributionSalePlaceholder: 'ไม่บังคับ (กรอกเมื่อขายหรือได้รับผลตอบแทนคืน)',
    contributionExpensesLabel: 'ค่าคอมมิชชัน / ค่าธรรมเนียม (บาท)',
    contributionExpensesPlaceholder: '0.00',
    contributionDateLabel: 'วันที่ทำรายการ *',
    statusOpenLabel: 'ถือครองอยู่',
    statusClosedLabel: 'ขาย / ปิดสถานะแล้ว',
    unsoldValueLabel: 'ยังถือครองอยู่',
  },
  {
    value: 'lending',
    label: 'ให้กู้ยืม',
    color: '#FBBF24',
    description: 'บันทึกการปล่อยกู้ ผู้กู้ ดอกเบี้ย และวันครบกำหนด',
    nameLabel: 'ชื่อรายการให้กู้ยืม *',
    namePlaceholder: 'เช่น เงินกู้คุณสมชาย สัญญาที่ 1',
    initialAmountLabel: 'ยอดเงินต้นที่ปล่อยกู้ (บาท) *',
    initialDateLabel: 'วันที่ปล่อยกู้ *',
    showCounterparty: true,
    counterpartyLabel: 'ชื่อผู้กู้',
    counterpartyPlaceholder: 'ระบุชื่อผู้กู้ยืม',
    showCollateral: true,
    collateralLabel: 'หลักประกัน / เอกสารค้ำประกัน',
    collateralPlaceholder: 'เช่น สัญญาเงินกู้, บุคคลค้ำประกัน, ทะเบียนรถ',
    showInterest: true,
    interestRateLabel: 'อัตราดอกเบี้ย (%)',
    interestRatePlaceholder: 'เช่น 1.5',
    interestMethodLabel: 'รูปแบบคิดดอกเบี้ย',
    interestMethodPlaceholder: 'เช่น ต่อเดือน / ต่อปี / คงที่',
    interestMethodPresets: ['ต่อเดือน', 'ต่อปี', 'คงที่ / เหมาจ่าย'],
    showDueAt: true,
    dueAtLabel: 'วันที่ครบกำหนดชำระคืน',
    detailsLabel: 'เงื่อนไขการผ่อน / รายละเอียดสัญญา',
    detailsPlaceholder: 'เช่น ผ่อนชำระทุกวันที่ 5 ของเดือน',
    investedLabel: 'ยอดปล่อยกู้รวม',
    outstandingLabel: 'เงินต้นคงค้าง',
    returnedLabel: 'ยอดที่ได้รับคืนแล้ว',
    expensesLabel: 'ค่าใช้จ่ายอื่น',
    openHintLabel: 'แตะเพื่อจัดการยอดปล่อยกู้/รับคืน ›',
    historySectionTitle: 'รายการปล่อยกู้และยอดรับคืน',
    addRecordButtonLabel: '+ เพิ่มรายการปล่อยกู้',
    emptyHistoryText:
      'ยังไม่มีรายการปล่อยกู้ กด "+ เพิ่มรายการปล่อยกู้" เพื่อเริ่มบันทึก',
    contributionModalAddTitle: 'เพิ่มรายการปล่อยกู้',
    contributionModalEditTitle: 'แก้ไขรายการปล่อยกู้',
    contributionAmountLabel: 'ยอดเงินต้นที่ปล่อยกู้ (บาท) *',
    contributionSaleLabel:
      'ยอดที่ได้รับคืนแล้ว (เงินต้น+ดอกเบี้ย) (บาท) — เว้นว่างหากยังค้างชำระ',
    contributionSalePlaceholder: 'ไม่บังคับ (กรอกเมื่อได้รับเงินคืนแล้ว)',
    contributionExpensesLabel: 'ค่าใช้จ่ายอื่น (เช่น ค่าทำสัญญา/ค่าโอน) (บาท)',
    contributionExpensesPlaceholder: '0.00',
    contributionDateLabel: 'วันที่ปล่อยกู้ *',
    statusOpenLabel: 'อยู่ระหว่างปล่อยกู้',
    statusClosedLabel: 'ได้รับคืนแล้ว',
    unsoldValueLabel: 'ยังค้างชำระ',
  },
  {
    value: 'pawn',
    label: 'รับจำนำ',
    color: '#C084FC',
    description: 'บันทึกทรัพย์สินรับจำนำ ดอกเบี้ย และวันครบกำหนดไถ่ถอน',
    nameLabel: 'ชื่อรายการรับจำนำ *',
    namePlaceholder: 'เช่น รับจำนำสร้อยคอทองคำ 1 บาท',
    initialAmountLabel: 'ยอดเงินที่รับจำนำ (บาท) *',
    initialDateLabel: 'วันที่รับจำนำ *',
    showCounterparty: true,
    counterpartyLabel: 'ชื่อผู้นำมาจำนำ',
    counterpartyPlaceholder: 'ระบุชื่อผู้จำนำ',
    showCollateral: true,
    collateralLabel: 'ทรัพย์สินที่จำนำ (หลักประกัน)',
    collateralPlaceholder: 'เช่น ทองคำรูปพรรณ 1 บาท, นาฬิกา, มือถือ',
    showInterest: true,
    interestRateLabel: 'อัตราดอกเบี้ยรับจำนำ (%)',
    interestRatePlaceholder: 'เช่น 2',
    interestMethodLabel: 'วิธีคิดดอกเบี้ย',
    interestMethodPlaceholder: 'เช่น ต่อเดือน / ต่อ 15 วัน',
    interestMethodPresets: ['ต่อเดือน', 'ต่อ 15 วัน', 'คงที่'],
    showDueAt: true,
    dueAtLabel: 'วันที่ครบกำหนดไถ่ถอน',
    detailsLabel: 'สภาพทรัพย์สิน / รายละเอียดเพิ่มเติม',
    detailsPlaceholder: 'เช่น น้ำหนัก ตำหนิ อุปกรณ์ที่แนบมา',
    investedLabel: 'ยอดรับจำนำรวม',
    outstandingLabel: 'ยอดจำนำคงค้าง',
    returnedLabel: 'ยอดไถ่ถอน / ขายได้แล้ว',
    expensesLabel: 'ค่าใช้จ่ายอื่น',
    openHintLabel: 'แตะเพื่อจัดการยอดรับจำนำ/ไถ่ถอน ›',
    historySectionTitle: 'รายการรับจำนำและยอดไถ่ถอน',
    addRecordButtonLabel: '+ เพิ่มรายการรับจำนำ',
    emptyHistoryText:
      'ยังไม่มีรายการรับจำนำ กด "+ เพิ่มรายการรับจำนำ" เพื่อเริ่มบันทึก',
    contributionModalAddTitle: 'เพิ่มรายการรับจำนำ',
    contributionModalEditTitle: 'แก้ไขรายการรับจำนำ',
    contributionAmountLabel: 'ยอดเงินที่รับจำนำ (บาท) *',
    contributionSaleLabel:
      'ยอดไถ่ถอน / ขายทอดตลาดที่ได้คืน (บาท) — เว้นว่างหากยังไม่ไถ่ถอน',
    contributionSalePlaceholder: 'ไม่บังคับ (กรอกเมื่อไถ่ถอนหรือขายแล้ว)',
    contributionExpensesLabel: 'ค่าใช้จ่ายอื่น (เช่น ค่าเก็บรักษา) (บาท)',
    contributionExpensesPlaceholder: '0.00',
    contributionDateLabel: 'วันที่รับจำนำ *',
    statusOpenLabel: 'ถือทรัพย์จำนำอยู่',
    statusClosedLabel: 'ไถ่ถอน / ปิดรายการแล้ว',
    unsoldValueLabel: 'ยังไม่ไถ่ถอน',
  },
  {
    value: 'business',
    label: 'ธุรกิจ',
    color: '#34D399',
    description: 'ติดตามต้นทุน รายรับ และกำไร/ขาดทุนแยกตามรอบธุรกิจ',
    nameLabel: 'ชื่อธุรกิจ *',
    namePlaceholder: 'เช่น ร้านกาแฟ, ขายของออนไลน์, ค้าปลีก',
    initialAmountLabel: 'ต้นทุนเริ่มต้น (บาท) *',
    initialDateLabel: 'วันที่เริ่มลงทุน / รอบเริ่มต้น *',
    showCounterparty: true,
    counterpartyLabel: 'หุ้นส่วน / คู่ค้า (ถ้ามี)',
    counterpartyPlaceholder: 'เช่น ทำคนเดียว หรือระบุชื่อหุ้นส่วน',
    showCollateral: false,
    collateralLabel: '',
    collateralPlaceholder: '',
    showInterest: false,
    interestRateLabel: '',
    interestRatePlaceholder: '',
    interestMethodLabel: '',
    interestMethodPlaceholder: '',
    interestMethodPresets: [],
    showDueAt: false,
    dueAtLabel: '',
    detailsLabel: 'รายละเอียดธุรกิจ / สินค้าและบริการ',
    detailsPlaceholder: 'เช่น ประเภทสินค้า ช่องทางขาย ทำเลร้าน',
    investedLabel: 'ต้นทุนรวม',
    outstandingLabel: 'คงค้าง',
    returnedLabel: 'รายรับรวม',
    expensesLabel: 'ค่าใช้จ่ายดำเนินงานอื่น',
    openHintLabel: 'แตะเพื่อจัดการรอบธุรกิจ ›',
    historySectionTitle: 'รายการรอบธุรกิจ',
    addRecordButtonLabel: '+ เพิ่มรอบธุรกิจ',
    emptyHistoryText:
      'ยังไม่มีรายการรอบธุรกิจ กด "+ เพิ่มรอบธุรกิจ" เพื่อเริ่มบันทึก',
    contributionModalAddTitle: '',
    contributionModalEditTitle: '',
    contributionAmountLabel: '',
    contributionSaleLabel: '',
    contributionSalePlaceholder: '',
    contributionExpensesLabel: '',
    contributionExpensesPlaceholder: '',
    contributionDateLabel: '',
    statusOpenLabel: '',
    statusClosedLabel: '',
    unsoldValueLabel: '',
  },
  {
    value: 'real_estate',
    label: 'อสังหาริมทรัพย์',
    color: '#FB923C',
    description: 'บ้าน คอนโด ที่ดิน ปล่อยเช่า หรือเก็งกำไร',
    nameLabel: 'ชื่ออสังหาริมทรัพย์ *',
    namePlaceholder: 'เช่น คอนโดสุขุมวิท, ที่ดินเชียงใหม่, บ้านเช่า',
    initialAmountLabel: 'ยอดเงินลงทุนเริ่มต้น (บาท) *',
    initialDateLabel: 'วันที่ลงทุน *',
    showCounterparty: true,
    counterpartyLabel: 'ผู้เช่า / ผู้ขาย / นายหน้า (ถ้ามี)',
    counterpartyPlaceholder: 'ไม่บังคับ',
    showCollateral: true,
    collateralLabel: 'ที่ตั้ง / เลขโฉนด / รายละเอียดทรัพย์',
    collateralPlaceholder: 'เช่น โฉนดเลขที่ ..., ถ.สุขุมวิท กรุงเทพฯ',
    showInterest: false,
    interestRateLabel: '',
    interestRatePlaceholder: '',
    interestMethodLabel: '',
    interestMethodPlaceholder: '',
    interestMethodPresets: [],
    showDueAt: true,
    dueAtLabel: 'วันครบกำหนดสัญญาเช่า / งวดโอน (ถ้ามี)',
    detailsLabel: 'ขนาดพื้นที่ / รูปแบบการลงทุน',
    detailsPlaceholder: 'เช่น 35 ตร.ม. ปล่อยเช่ารายเดือน หรือซื้อเก็งกำไร',
    investedLabel: 'เงินลงทุนรวม',
    outstandingLabel: 'มูลค่าที่ยังถือครอง',
    returnedLabel: 'ยอดขาย / รายได้ค่าเช่า',
    expensesLabel: 'ค่าส่วนกลาง / ค่าซ่อมบำรุง',
    openHintLabel: 'แตะเพื่อจัดการรายการลงทุน/ค่าเช่า ›',
    historySectionTitle: 'รายการลงทุน / ค่าเช่า / ยอดขายอสังหาฯ',
    addRecordButtonLabel: '+ เพิ่มรายการอสังหาฯ',
    emptyHistoryText:
      'ยังไม่มีรายการบันทึก กด "+ เพิ่มรายการอสังหาฯ" เพื่อเริ่มบันทึก',
    contributionModalAddTitle: 'เพิ่มรายการอสังหาริมทรัพย์',
    contributionModalEditTitle: 'แก้ไขรายการอสังหาริมทรัพย์',
    contributionAmountLabel: 'เงินลงทุน / ค่าซื้อ-ตกแต่ง (บาท) *',
    contributionSaleLabel:
      'ยอดขาย / ค่าเช่าที่ได้รับ (บาท) — เว้นว่างหากยังถือครองอยู่',
    contributionSalePlaceholder: 'ไม่บังคับ (กรอกเมื่อขายหรือรับรายได้แล้ว)',
    contributionExpensesLabel: 'ค่าส่วนกลาง / ค่าโอน / ค่าซ่อมบำรุง (บาท)',
    contributionExpensesPlaceholder: '0.00',
    contributionDateLabel: 'วันที่ทำรายการ *',
    statusOpenLabel: 'ถือครองอยู่',
    statusClosedLabel: 'ขาย / รับรายได้แล้ว',
    unsoldValueLabel: 'ยังถือครองอยู่',
  },
  {
    value: 'other',
    label: 'อื่น ๆ',
    color: '#94A3B8',
    description: 'ทองคำแท่ง คริปโต ของสะสม หรือการลงทุนรูปแบบอื่น',
    nameLabel: 'ชื่อการลงทุน *',
    namePlaceholder: 'เช่น ทองคำแท่ง, คริปโต, นาฬิกาสะสม',
    initialAmountLabel: 'จำนวนเงินลงทุนเริ่มต้น (บาท) *',
    initialDateLabel: 'วันที่ลงทุน *',
    showCounterparty: true,
    counterpartyLabel: 'แพลตฟอร์ม / คู่สัญญา (ถ้ามี)',
    counterpartyPlaceholder: 'ไม่บังคับ',
    showCollateral: false,
    collateralLabel: '',
    collateralPlaceholder: '',
    showInterest: false,
    interestRateLabel: '',
    interestRatePlaceholder: '',
    interestMethodLabel: '',
    interestMethodPlaceholder: '',
    interestMethodPresets: [],
    showDueAt: false,
    dueAtLabel: '',
    detailsLabel: 'รายละเอียดเพิ่มเติม',
    detailsPlaceholder: 'ข้อมูลสินทรัพย์หรือแผนการลงทุน',
    investedLabel: 'เงินลงทุนรวม',
    outstandingLabel: 'ยอดที่ยังถือครอง / คงค้าง',
    returnedLabel: 'ยอดขาย / ได้รับคืนแล้ว',
    expensesLabel: 'ค่าใช้จ่ายอื่นรวม',
    openHintLabel: 'แตะเพื่อจัดการรายการลงทุนย่อย ›',
    historySectionTitle: 'รายการเงินลงทุนย่อย',
    addRecordButtonLabel: '+ เพิ่มรายการลงทุน',
    emptyHistoryText:
      'ยังไม่มีรายการเงินลงทุนย่อย กด "+ เพิ่มรายการลงทุน" เพื่อเริ่มบันทึก',
    contributionModalAddTitle: 'เพิ่มรายการลงทุนย่อย',
    contributionModalEditTitle: 'แก้ไขรายการลงทุนย่อย',
    contributionAmountLabel: 'จำนวนเงินลงทุน (บาท) *',
    contributionSaleLabel:
      'ยอดขาย / ได้รับคืน (บาท) — เว้นว่างหากยังถือครองอยู่',
    contributionSalePlaceholder: 'ไม่บังคับ',
    contributionExpensesLabel: 'ค่าใช้จ่ายอื่น (บาท)',
    contributionExpensesPlaceholder: '0.00',
    contributionDateLabel: 'วันที่ลงทุน *',
    statusOpenLabel: 'ถือครองอยู่',
    statusClosedLabel: 'ขาย / ปิดรายการแล้ว',
    unsoldValueLabel: 'ยังไม่ขาย',
  },
];

export function getInvestmentTypeConfig(
  type: InvestmentType,
): InvestmentTypeConfig {
  return (
    INVESTMENT_TYPE_LIST.find((item) => item.value === type) ??
    INVESTMENT_TYPE_LIST[INVESTMENT_TYPE_LIST.length - 1]
  );
}

export type LendingInterestMode = 'percent' | 'none' | 'fixed_amount';

export const LENDING_INTEREST_METHOD_NONE = 'ไม่คิดเพิ่ม';
export const LENDING_INTEREST_METHOD_FIXED = 'กำหนดยอดจ่ายคืน';

export const LENDING_INTEREST_MODE_OPTIONS: Array<{
  value: LendingInterestMode;
  label: string;
  hint: string;
}> = [
  {
    value: 'percent',
    label: 'คิดเป็น %',
    hint: 'กำหนดอัตราดอกเบี้ยเป็นร้อยละ (%) เช่น ต่อเดือน / ต่อปี',
  },
  {
    value: 'none',
    label: 'ไม่คิดเพิ่ม',
    hint: 'ยืมเท่าไหร่คืนเท่านั้น ไม่มีดอกเบี้ยหรือค่าตอบแทนเพิ่ม',
  },
  {
    value: 'fixed_amount',
    label: 'คิดเป็นจำนวนเงิน',
    hint: 'กำหนดยอดที่ต้องการให้จ่ายคืนเป็นตัวเลขโดยตรง เช่น ยืม 10,000 จ่ายคืน 10,300',
  },
];

export function detectLendingInterestMode(
  interestMethod: string | null | undefined,
  interestRate: number | null | undefined,
): LendingInterestMode {
  const normalized = (interestMethod ?? '').trim();

  if (normalized === LENDING_INTEREST_METHOD_NONE) {
    return 'none';
  }

  if (normalized === LENDING_INTEREST_METHOD_FIXED) {
    return 'fixed_amount';
  }

  if (interestRate === 0 && normalized === '') {
    return 'none';
  }

  return 'percent';
}

function formatBahtNumber(baht: number): string {
  return baht.toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export interface LendingInterestDisplayInfo {
  mode: LendingInterestMode;
  label: string;
  value: string;
  cardSummary: string | null;
  fixedRepaymentBaht: number | null;
}

export function getLendingInterestDisplayInfo(
  interestRate: number | null | undefined,
  interestMethod: string | null | undefined,
  principalSatang?: number,
): LendingInterestDisplayInfo {
  const mode = detectLendingInterestMode(interestMethod, interestRate);

  if (mode === 'none') {
    const principalBaht =
      principalSatang && principalSatang > 0 ? principalSatang / 100 : null;
    const summary =
      principalBaht !== null
        ? `ไม่คิดเพิ่ม (ยืมเท่าไหร่คืนเท่านั้น · ยอดคืน ฿${formatBahtNumber(principalBaht)})`
        : 'ไม่คิดเพิ่ม (ยืมเท่าไหร่คืนเท่านั้น)';

    return {
      mode,
      label: 'รูปแบบการคืนเงิน',
      value: summary,
      cardSummary: 'ไม่คิดเพิ่ม (ยืมเท่าไหร่คืนเท่านั้น)',
      fixedRepaymentBaht: null,
    };
  }

  if (mode === 'fixed_amount') {
    const repaymentBaht =
      typeof interestRate === 'number' &&
      Number.isFinite(interestRate) &&
      interestRate > 0
        ? interestRate
        : null;

    if (repaymentBaht !== null) {
      const principalBaht =
        principalSatang && principalSatang > 0 ? principalSatang / 100 : null;
      const extraBaht =
        principalBaht !== null ? repaymentBaht - principalBaht : null;
      const extraText =
        extraBaht !== null && extraBaht > 0
          ? ` (คิดเพิ่ม +฿${formatBahtNumber(extraBaht)})`
          : '';

      return {
        mode,
        label: 'ยอดที่กำหนดให้จ่ายคืน',
        value: `฿${formatBahtNumber(repaymentBaht)}${extraText}`,
        cardSummary: `ยอดจ่ายคืน ฿${formatBahtNumber(repaymentBaht)}${extraText}`,
        fixedRepaymentBaht: repaymentBaht,
      };
    }

    return {
      mode,
      label: 'รูปแบบการคืนเงิน',
      value: 'คิดเป็นจำนวนเงิน',
      cardSummary: 'คิดเป็นจำนวนเงิน',
      fixedRepaymentBaht: null,
    };
  }

  // Default: percent mode (unchanged behavior)
  if (interestRate !== null && interestRate !== undefined) {
    const methodSuffix = interestMethod ? ` (${interestMethod})` : '';
    return {
      mode: 'percent',
      label: 'อัตราดอกเบี้ย (%)',
      value: `${interestRate}%${methodSuffix}`,
      cardSummary: `ดอกเบี้ย ${interestRate}%${methodSuffix}`,
      fixedRepaymentBaht: null,
    };
  }

  return {
    mode: 'percent',
    label: 'อัตราดอกเบี้ย (%)',
    value: '',
    cardSummary: null,
    fixedRepaymentBaht: null,
  };
}
