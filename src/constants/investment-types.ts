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
  showInitialExpenses: boolean;
  initialExpensesLabel: string;
  initialExpensesPlaceholder: string;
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
  fixedRepaymentLabel: string;
  fixedRepaymentPlaceholder: string;
  repaymentVerb: string;

  showDueAt: boolean;
  dueAtLabel: string;

  showDetails: boolean;
  detailsLabel: string;
  detailsPlaceholder: string;

  showContributionExpenses: boolean;

  // Summary & detail terminology
  investedLabel: string;
  outstandingLabel: string;
  returnedLabel: string;
  expensesLabel: string;
  openHintLabel: string;
  settledBadgeLabel: string;

  // Sub-record (Contribution / Business Round) labels
  historySectionTitle: string;
  addRecordButtonLabel: string;
  emptyHistoryText: string;

  // Contribution-specific labels (ignored for business)
  contributionModalAddTitle: string;
  contributionModalEditTitle: string;
  contributionModalCloseTitle: string;
  quickCloseButtonLabel: string;
  contributionAmountLabel: string;
  contributionSaleLabel: string;
  contributionSalePlaceholder: string;
  contributionExpensesLabel: string;
  contributionExpensesPlaceholder: string;
  contributionDateLabel: string;
  statusOpenLabel: string;
  statusClosedLabel: string;
  unsoldValueLabel: string;

  // Periodic income (dividend / rent / pawn extension interest) & standalone expense actions
  incomeActionLabel: string | null;
  incomeModalTitle: string;
  incomeAmountLabel: string;
  incomeBadgeLabel: string;
  expenseActionLabel: string | null;
  expenseModalTitle: string;
  expenseAmountLabel: string;
  expenseBadgeLabel: string;
}

export const INVESTMENT_TYPE_LIST: InvestmentTypeConfig[] = [
  {
    value: 'stocks',
    label: 'หุ้น',
    color: '#93C5FD',
    description: 'บันทึกชื่อหุ้น ยอดลงทุน และซื้อเพิ่มแยกเป็นรอบ ๆ ตามวันที่',
    nameLabel: 'ชื่อหุ้น *',
    namePlaceholder: 'เช่น PTT, AOT, S&P 500, กองทุนรวม',
    initialAmountLabel: 'ยอดเงินที่ลงทุน (บาท) *',
    showInitialExpenses: false,
    initialExpensesLabel: '',
    initialExpensesPlaceholder: '',
    initialDateLabel: 'วันที่ *',
    showCounterparty: false,
    counterpartyLabel: '',
    counterpartyPlaceholder: '',
    showCollateral: false,
    collateralLabel: '',
    collateralPlaceholder: '',
    showInterest: false,
    interestRateLabel: '',
    interestRatePlaceholder: '',
    interestMethodLabel: '',
    interestMethodPlaceholder: '',
    interestMethodPresets: [],
    fixedRepaymentLabel: '',
    fixedRepaymentPlaceholder: '',
    repaymentVerb: 'ขาย',
    showDueAt: false,
    dueAtLabel: '',
    showDetails: false,
    detailsLabel: '',
    detailsPlaceholder: '',
    showContributionExpenses: false,
    investedLabel: 'ยอดเงินลงทุนรวม',
    outstandingLabel: 'ยอดที่ยังถือครอง',
    returnedLabel: 'ยอดขาย / ปันผลรับแล้ว',
    expensesLabel: 'ค่าธรรมเนียม',
    openHintLabel: 'แตะเพื่อซื้อเพิ่ม / ดูประวัติแต่ละรอบ ›',
    settledBadgeLabel: 'ขายครบแล้ว',
    historySectionTitle: 'ประวัติการซื้อแต่ละรอบ',
    addRecordButtonLabel: '+ ซื้อเพิ่ม',
    emptyHistoryText:
      'ยังไม่มีรายการซื้อ กด "+ ซื้อเพิ่ม" เพื่อบันทึกยอดแต่ละรอบ',
    contributionModalAddTitle: 'ซื้อหุ้นเพิ่ม',
    contributionModalEditTitle: 'แก้ไขรายการซื้อหุ้น',
    contributionModalCloseTitle: 'บันทึกยอดขายหุ้น',
    quickCloseButtonLabel: '✓ บันทึกขาย',
    contributionAmountLabel: 'ยอดเงินที่ซื้อเพิ่ม (บาท) *',
    contributionSaleLabel: 'ยอดขาย (บาท) — เว้นว่างหากยังถือครอง',
    contributionSalePlaceholder: 'ไม่บังคับ (กรอกเมื่อขายแล้ว)',
    contributionExpensesLabel: '',
    contributionExpensesPlaceholder: '',
    contributionDateLabel: 'วันที่ *',
    statusOpenLabel: 'ถือครองอยู่',
    statusClosedLabel: 'ขายแล้ว',
    unsoldValueLabel: 'ยังถือครองอยู่',
    incomeActionLabel: '+ รับเงินปันผล',
    incomeModalTitle: 'บันทึกรับเงินปันผล',
    incomeAmountLabel: 'ยอดเงินปันผลที่ได้รับ (บาท) *',
    incomeBadgeLabel: 'เงินปันผล',
    expenseActionLabel: null,
    expenseModalTitle: '',
    expenseAmountLabel: '',
    expenseBadgeLabel: '',
  },
  {
    value: 'lending',
    label: 'ให้กู้ยืม',
    color: '#F59E0B',
    description: 'บันทึกการปล่อยกู้ ผู้กู้ รูปแบบดอกเบี้ย และวันครบกำหนดคืน',
    nameLabel: 'ชื่อรายการให้กู้ยืม *',
    namePlaceholder: 'เช่น เงินกู้คุณสมชาย สัญญาที่ 1',
    initialAmountLabel: 'ยอดเงินต้นที่ปล่อยกู้ (บาท) *',
    showInitialExpenses: true,
    initialExpensesLabel: 'ค่าใช้จ่ายอื่นเริ่มต้น (เช่น ค่าทำสัญญา/ค่าโอน) (บาท)',
    initialExpensesPlaceholder: '0.00 (ไม่บังคับ)',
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
    fixedRepaymentLabel: 'ยอดที่ต้องการให้จ่ายคืนทั้งหมด (บาท) *',
    fixedRepaymentPlaceholder:
      'เช่น ยืม 10000 ต้องการให้จ่าย 10300 ให้กรอก 10300',
    repaymentVerb: 'จ่ายคืน',
    showDueAt: true,
    dueAtLabel: 'วันที่ครบกำหนดชำระคืน',
    showDetails: true,
    detailsLabel: 'เงื่อนไขการผ่อน / รายละเอียดสัญญา',
    detailsPlaceholder: 'เช่น ผ่อนชำระทุกวันที่ 5 ของเดือน',
    showContributionExpenses: true,
    investedLabel: 'ยอดปล่อยกู้รวม',
    outstandingLabel: 'เงินต้นคงค้าง',
    returnedLabel: 'ยอดที่ได้รับคืนแล้ว',
    expensesLabel: 'ค่าใช้จ่ายอื่น',
    openHintLabel: 'แตะเพื่อจัดการยอดปล่อยกู้/รับคืน ›',
    settledBadgeLabel: 'ได้รับคืนครบแล้ว',
    historySectionTitle: 'รายการปล่อยกู้และยอดรับคืน',
    addRecordButtonLabel: '+ เพิ่มรายการปล่อยกู้',
    emptyHistoryText:
      'ยังไม่มีรายการปล่อยกู้ กด "+ เพิ่มรายการปล่อยกู้" เพื่อเริ่มบันทึก',
    contributionModalAddTitle: 'เพิ่มรายการปล่อยกู้',
    contributionModalEditTitle: 'แก้ไขรายการปล่อยกู้',
    contributionModalCloseTitle: 'บันทึกรับเงินคืน',
    quickCloseButtonLabel: '✓ บันทึกรับคืน',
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
    incomeActionLabel: null,
    incomeModalTitle: '',
    incomeAmountLabel: '',
    incomeBadgeLabel: '',
    expenseActionLabel: null,
    expenseModalTitle: '',
    expenseAmountLabel: '',
    expenseBadgeLabel: '',
  },
  {
    value: 'pawn',
    label: 'รับจำนำ',
    color: '#C4B5FD',
    description: 'บันทึกทรัพย์สินรับจำนำ หนังสือสัญญา รูปแบบดอกเบี้ย และการผ่อนไถ่ถอน',
    nameLabel: 'ทรัพย์สินที่จำนำ (หลักประกัน) *',
    namePlaceholder: 'เช่น สร้อยคอทองคำ 1 บาท, นาฬิกา, มือถือ',
    initialAmountLabel: 'ยอดเงินที่รับจำนำ (บาท) *',
    showInitialExpenses: true,
    initialExpensesLabel: 'ค่าใช้จ่ายอื่น (ผู้จำนำชำระ เช่น ค่าเก็บรักษา) (บาท)',
    initialExpensesPlaceholder: '0.00 (ไม่บังคับ)',
    initialDateLabel: 'วันที่รับจำนำ *',
    showCounterparty: true,
    counterpartyLabel: 'ชื่อผู้นำมาจำนำ',
    counterpartyPlaceholder: 'ระบุชื่อผู้จำนำ',
    showCollateral: false,
    collateralLabel: '',
    collateralPlaceholder: '',
    showInterest: true,
    interestRateLabel: 'อัตราดอกเบี้ยรับจำนำ (%)',
    interestRatePlaceholder: 'เช่น 2',
    interestMethodLabel: 'วิธีคิดดอกเบี้ย',
    interestMethodPlaceholder: 'เช่น ต่อเดือน / ต่อ 15 วัน / คงที่',
    interestMethodPresets: ['ต่อเดือน', 'ต่อ 15 วัน', 'คงที่ / เหมาจ่าย'],
    fixedRepaymentLabel: 'ยอดไถ่ถอนที่กำหนดทั้งหมด (บาท) *',
    fixedRepaymentPlaceholder:
      'เช่น รับจำนำ 10000 กำหนดไถ่ถอน 10500 ให้กรอก 10500',
    repaymentVerb: 'ไถ่ถอน',
    showDueAt: true,
    dueAtLabel: 'วันที่ครบกำหนดไถ่ถอน',
    showDetails: true,
    detailsLabel: 'สภาพทรัพย์สิน / รายละเอียดเพิ่มเติม',
    detailsPlaceholder: 'เช่น น้ำหนัก ตำหนิ อุปกรณ์ที่แนบมา',
    showContributionExpenses: true,
    investedLabel: 'ยอดรับจำนำรวม',
    outstandingLabel: 'ยอดจำนำคงค้าง',
    returnedLabel: 'ยอดไถ่ถอนรับแล้ว',
    expensesLabel: 'ค่าใช้จ่ายอื่น (ผู้จำนำชำระ)',
    openHintLabel: 'แตะเพื่อดูสัญญา / บันทึกยอดไถ่ถอนแต่ละงวด ›',
    settledBadgeLabel: 'ไถ่ถอนครบแล้ว',
    historySectionTitle: 'ประวัติรับจำนำและการไถ่ถอนแต่ละงวด',
    addRecordButtonLabel: '+ เพิ่มวงเงินรับจำนำ',
    emptyHistoryText:
      'ยังไม่มีรายการ กด "+ บันทึกไถ่ถอน / ผ่อนชำระ" เพื่อเริ่มบันทึกแต่ละงวด',
    contributionModalAddTitle: 'เพิ่มวงเงินรับจำนำ',
    contributionModalEditTitle: 'แก้ไขรายการรับจำนำ',
    contributionModalCloseTitle: 'บันทึกยอดไถ่ถอน / ปิดรายการ',
    quickCloseButtonLabel: '✓ ปิดยอดไถ่ถอน',
    contributionAmountLabel: 'ยอดเงินที่รับจำนำ (บาท) *',
    contributionSaleLabel:
      'ยอดไถ่ถอน / ขายทอดตลาดที่ได้คืน (บาท) — เว้นว่างหากยังไม่ปิดรายการ',
    contributionSalePlaceholder: 'ไม่บังคับ (กรอกเมื่อปิดรายการทั้งหมด)',
    contributionExpensesLabel: 'ค่าใช้จ่ายอื่น (ผู้จำนำชำระ เช่น ค่าเก็บรักษา) (บาท)',
    contributionExpensesPlaceholder: '0.00',
    contributionDateLabel: 'วันที่รับจำนำ *',
    statusOpenLabel: 'ถือทรัพย์จำนำอยู่',
    statusClosedLabel: 'ไถ่ถอน / ปิดรายการแล้ว',
    unsoldValueLabel: 'ยังไม่ไถ่ถอน',
    incomeActionLabel: null,
    incomeModalTitle: '',
    incomeAmountLabel: '',
    incomeBadgeLabel: '',
    expenseActionLabel: null,
    expenseModalTitle: '',
    expenseAmountLabel: '',
    expenseBadgeLabel: '',
  },
  {
    value: 'business',
    label: 'ธุรกิจ',
    color: '#34D399',
    description: 'ติดตามต้นทุน รายรับ ค่าใช้จ่าย และกำไร/ขาดทุนแยกตามรอบธุรกิจ',
    nameLabel: 'ชื่อธุรกิจ *',
    namePlaceholder: 'เช่น ร้านกาแฟ, ขายของออนไลน์, ค้าปลีก',
    initialAmountLabel: 'ต้นทุนเริ่มต้น (บาท) *',
    showInitialExpenses: false,
    initialExpensesLabel: 'ค่าใช้จ่ายดำเนินงานอื่น (บาท)',
    initialExpensesPlaceholder: '0.00',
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
    fixedRepaymentLabel: '',
    fixedRepaymentPlaceholder: '',
    repaymentVerb: '',
    showDueAt: false,
    dueAtLabel: '',
    showDetails: true,
    detailsLabel: 'รายละเอียดธุรกิจ / สินค้าและบริการ',
    detailsPlaceholder: 'เช่น ประเภทสินค้า ช่องทางขาย ทำเลร้าน',
    showContributionExpenses: false,
    investedLabel: 'ต้นทุนรวม',
    outstandingLabel: 'คงค้าง',
    returnedLabel: 'รายรับรวม',
    expensesLabel: 'ค่าใช้จ่ายดำเนินงานอื่น',
    openHintLabel: 'แตะเพื่อจัดการรอบธุรกิจ ›',
    settledBadgeLabel: '',
    historySectionTitle: 'รายการรอบธุรกิจ',
    addRecordButtonLabel: '+ เพิ่มรอบธุรกิจ',
    emptyHistoryText:
      'ยังไม่มีรายการรอบธุรกิจ กด "+ เพิ่มรอบธุรกิจ" เพื่อเริ่มบันทึก',
    contributionModalAddTitle: '',
    contributionModalEditTitle: '',
    contributionModalCloseTitle: '',
    quickCloseButtonLabel: '',
    contributionAmountLabel: '',
    contributionSaleLabel: '',
    contributionSalePlaceholder: '',
    contributionExpensesLabel: '',
    contributionExpensesPlaceholder: '',
    contributionDateLabel: '',
    statusOpenLabel: '',
    statusClosedLabel: '',
    unsoldValueLabel: '',
    incomeActionLabel: null,
    incomeModalTitle: '',
    incomeAmountLabel: '',
    incomeBadgeLabel: '',
    expenseActionLabel: null,
    expenseModalTitle: '',
    expenseAmountLabel: '',
    expenseBadgeLabel: '',
  },
  {
    value: 'real_estate',
    label: 'อสังหาริมทรัพย์',
    color: '#FB923C',
    description: 'บ้าน คอนโด ที่ดิน ปล่อยเช่า หรือซื้อเก็งกำไร',
    nameLabel: 'ชื่ออสังหาริมทรัพย์ *',
    namePlaceholder: 'เช่น คอนโดสุขุมวิท, ที่ดินเชียงใหม่, บ้านเช่า',
    initialAmountLabel: 'ยอดเงินลงทุนเริ่มต้น (บาท) *',
    showInitialExpenses: true,
    initialExpensesLabel: 'ค่าโอน / ค่าตกแต่ง / ค่าส่วนกลางเริ่มต้น (บาท)',
    initialExpensesPlaceholder: '0.00 (ไม่บังคับ)',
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
    fixedRepaymentLabel: '',
    fixedRepaymentPlaceholder: '',
    repaymentVerb: 'ขาย/รับค่าเช่า',
    showDueAt: true,
    dueAtLabel: 'วันครบกำหนดสัญญาเช่า / งวดโอน (ถ้ามี)',
    showDetails: true,
    detailsLabel: 'ขนาดพื้นที่ / รูปแบบการลงทุน',
    detailsPlaceholder: 'เช่น 35 ตร.ม. ปล่อยเช่ารายเดือน หรือซื้อเก็งกำไร',
    showContributionExpenses: true,
    investedLabel: 'เงินลงทุนรวม',
    outstandingLabel: 'มูลค่าที่ยังถือครอง',
    returnedLabel: 'ยอดขาย / รายได้ค่าเช่า',
    expensesLabel: 'ค่าส่วนกลาง / ค่าซ่อมบำรุง',
    openHintLabel: 'แตะเพื่อจัดการรายการลงทุน/ค่าเช่า ›',
    settledBadgeLabel: 'ปิดรายการครบแล้ว',
    historySectionTitle: 'รายการลงทุน / ค่าเช่า / ยอดขายอสังหาฯ',
    addRecordButtonLabel: '+ เพิ่มรายการอสังหาฯ',
    emptyHistoryText:
      'ยังไม่มีรายการบันทึก กด "+ เพิ่มรายการอสังหาฯ" เพื่อเริ่มบันทึก',
    contributionModalAddTitle: 'เพิ่มรายการอสังหาริมทรัพย์',
    contributionModalEditTitle: 'แก้ไขรายการอสังหาริมทรัพย์',
    contributionModalCloseTitle: 'บันทึกยอดขาย / รายได้ค่าเช่า',
    quickCloseButtonLabel: '✓ บันทึกขาย/ค่าเช่า',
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
    incomeActionLabel: '+ บันทึกรายได้ค่าเช่า',
    incomeModalTitle: 'บันทึกรายได้ค่าเช่า',
    incomeAmountLabel: 'ยอดค่าเช่าที่ได้รับ (บาท) *',
    incomeBadgeLabel: 'รายได้ค่าเช่า',
    expenseActionLabel: '+ ค่าซ่อม / ส่วนกลาง',
    expenseModalTitle: 'บันทึกค่าใช้จ่าย / ซ่อมบำรุง',
    expenseAmountLabel: 'จำนวนค่าใช้จ่าย (บาท) *',
    expenseBadgeLabel: 'ค่าซ่อม / ส่วนกลาง',
  },
  {
    value: 'other',
    label: 'อื่น ๆ',
    color: '#A1A1AA',
    description: 'ทองคำแท่ง คริปโต ของสะสม หรือการลงทุนรูปแบบอื่น',
    nameLabel: 'ชื่อการลงทุน *',
    namePlaceholder: 'เช่น ทองคำแท่ง, คริปโต, นาฬิกาสะสม',
    initialAmountLabel: 'จำนวนเงินลงทุนเริ่มต้น (บาท) *',
    showInitialExpenses: true,
    initialExpensesLabel: 'ค่าใช้จ่าย / ค่าธรรมเนียมเริ่มต้น (บาท)',
    initialExpensesPlaceholder: '0.00 (ไม่บังคับ)',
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
    fixedRepaymentLabel: '',
    fixedRepaymentPlaceholder: '',
    repaymentVerb: 'ขาย/รับคืน',
    showDueAt: false,
    dueAtLabel: '',
    showDetails: true,
    detailsLabel: 'รายละเอียดเพิ่มเติม',
    detailsPlaceholder: 'ข้อมูลสินทรัพย์หรือแผนการลงทุน',
    showContributionExpenses: true,
    investedLabel: 'เงินลงทุนรวม',
    outstandingLabel: 'ยอดที่ยังถือครอง / คงค้าง',
    returnedLabel: 'ยอดขาย / ได้รับคืนแล้ว',
    expensesLabel: 'ค่าใช้จ่ายอื่นรวม',
    openHintLabel: 'แตะเพื่อจัดการรายการลงทุนย่อย ›',
    settledBadgeLabel: 'ปิดรายการครบแล้ว',
    historySectionTitle: 'รายการเงินลงทุนย่อย',
    addRecordButtonLabel: '+ เพิ่มรายการลงทุน',
    emptyHistoryText:
      'ยังไม่มีรายการเงินลงทุนย่อย กด "+ เพิ่มรายการลงทุน" เพื่อเริ่มบันทึก',
    contributionModalAddTitle: 'เพิ่มรายการลงทุนย่อย',
    contributionModalEditTitle: 'แก้ไขรายการลงทุนย่อย',
    contributionModalCloseTitle: 'บันทึกยอดขาย / รับคืน',
    quickCloseButtonLabel: '✓ บันทึกขาย/รับคืน',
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
    incomeActionLabel: '+ รับผลตอบแทนระหว่างทาง',
    incomeModalTitle: 'บันทึกรับผลตอบแทนระหว่างทาง',
    incomeAmountLabel: 'จำนวนผลตอบแทนที่ได้รับ (บาท) *',
    incomeBadgeLabel: 'ผลตอบแทนระหว่างทาง',
    expenseActionLabel: '+ บันทึกค่าใช้จ่าย',
    expenseModalTitle: 'บันทึกค่าใช้จ่าย / ค่าธรรมเนียม',
    expenseAmountLabel: 'จำนวนค่าใช้จ่าย (บาท) *',
    expenseBadgeLabel: 'ค่าใช้จ่าย',
  },
];

export const ACTIVE_INVESTMENT_TYPE_LIST: InvestmentTypeConfig[] =
  INVESTMENT_TYPE_LIST.filter((item) => item.value !== 'lending');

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

export function getInterestModeOptions(
  type: InvestmentType,
): Array<{ value: LendingInterestMode; label: string; hint: string }> {
  const isPawn = type === 'pawn';
  return [
    {
      value: 'percent',
      label: 'คิดเป็น %',
      hint: isPawn
        ? 'กำหนดอัตราดอกเบี้ยเป็นร้อยละ (%) เช่น ต่อเดือน / ต่อ 15 วัน / คงที่'
        : 'กำหนดอัตราดอกเบี้ยเป็นร้อยละ (%) เช่น ต่อเดือน / ต่อปี / คงที่',
    },
    {
      value: 'none',
      label: 'ไม่คิดเพิ่ม',
      hint: isPawn
        ? 'รับจำนำเท่าไหร่ไถ่ถอนเท่านั้น ไม่มีดอกเบี้ยเพิ่ม'
        : 'ยืมเท่าไหร่คืนเท่านั้น ไม่มีดอกเบี้ยหรือค่าตอบแทนเพิ่ม',
    },
    {
      value: 'fixed_amount',
      label: 'คิดเป็นจำนวนเงิน',
      hint: isPawn
        ? 'กำหนดยอดไถ่ถอนเป็นตัวเลขโดยตรง เช่น รับจำนำ 10,000 ไถ่ถอน 10,500'
        : 'กำหนดยอดที่ต้องการให้จ่ายคืนเป็นตัวเลขโดยตรง เช่น ยืม 10,000 จ่ายคืน 10,300',
    },
  ];
}

export const LENDING_INTEREST_MODE_OPTIONS = getInterestModeOptions('lending');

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

export interface PercentInterestPreview {
  title: string;
  detail: string;
  onePeriodExtraSatang: number;
  onePeriodTotalSatang: number;
}

/**
 * Pure UI helper: estimates interest preview for percent-based lending/pawn terms.
 */
export function buildPercentInterestPreview(
  principalSatang: number,
  ratePercent: number,
  methodRaw: string | null | undefined,
  repaymentVerb = 'จ่ายคืน',
  extraExpensesSatang = 0,
): PercentInterestPreview | null {
  if (
    !Number.isSafeInteger(principalSatang) ||
    principalSatang <= 0 ||
    !Number.isFinite(ratePercent) ||
    ratePercent < 0
  ) {
    return null;
  }

  const extraFee =
    Number.isSafeInteger(extraExpensesSatang) && extraExpensesSatang > 0
      ? extraExpensesSatang
      : 0;
  const feeSuffix =
    extraFee > 0 ? ` + ค่าใช้จ่ายอื่น ฿${formatBahtNumber(extraFee / 100)}` : '';

  const method = (methodRaw ?? '').trim();
  const extraSatang = Math.round((principalSatang * ratePercent) / 100);
  const totalSatang = principalSatang + extraSatang + extraFee;

  if (method.includes('ต่อ 15 วัน')) {
    return {
      title: `ดอกเบี้ย ${ratePercent}% ต่อ 15 วัน`,
      detail: `ดอกเบี้ย +฿${formatBahtNumber(extraSatang / 100)} / 15 วัน${feeSuffix} · รวม 1 รอบ = ฿${formatBahtNumber(totalSatang / 100)}`,
      onePeriodExtraSatang: extraSatang,
      onePeriodTotalSatang: totalSatang,
    };
  }

  if (method.includes('ต่อเดือน')) {
    return {
      title: `ดอกเบี้ย ${ratePercent}% ต่อเดือน`,
      detail: `ดอกเบี้ย +฿${formatBahtNumber(extraSatang / 100)} / เดือน${feeSuffix} · รวม 1 เดือน = ฿${formatBahtNumber(totalSatang / 100)}`,
      onePeriodExtraSatang: extraSatang,
      onePeriodTotalSatang: totalSatang,
    };
  }

  if (method.includes('ต่อปี')) {
    const monthlyExtraSatang = Math.round(extraSatang / 12);
    return {
      title: `ดอกเบี้ย ${ratePercent}% ต่อปี`,
      detail: `ดอกเบี้ย +฿${formatBahtNumber(extraSatang / 100)} / ปี (เฉลี่ย ~฿${formatBahtNumber(monthlyExtraSatang / 100)}/เดือน)${feeSuffix} · รวม 1 ปี = ฿${formatBahtNumber(totalSatang / 100)}`,
      onePeriodExtraSatang: extraSatang,
      onePeriodTotalSatang: totalSatang,
    };
  }

  return {
    title: `ดอกเบี้ย ${ratePercent}%${method ? ` (${method})` : ''}`,
    detail: `คิดเพิ่ม +฿${formatBahtNumber(extraSatang / 100)}${feeSuffix} → ยอด${repaymentVerb}รวม ฿${formatBahtNumber(totalSatang / 100)}`,
    onePeriodExtraSatang: extraSatang,
    onePeriodTotalSatang: totalSatang,
  };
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
  type: InvestmentType = 'lending',
): LendingInterestDisplayInfo {
  const mode = detectLendingInterestMode(interestMethod, interestRate);
  const isPawn = type === 'pawn';
  const verb = isPawn ? 'ไถ่ถอน' : 'จ่ายคืน';

  if (mode === 'none') {
    const principalBaht =
      principalSatang && principalSatang > 0 ? principalSatang / 100 : null;
    const baseText = isPawn
      ? 'ไม่คิดเพิ่ม (รับจำนำเท่าไหร่ไถ่เท่านั้น)'
      : 'ไม่คิดเพิ่ม (ยืมเท่าไหร่คืนเท่านั้น)';
    const summary =
      principalBaht !== null
        ? `${baseText} · ยอด${verb} ฿${formatBahtNumber(principalBaht)}`
        : baseText;

    return {
      mode,
      label: isPawn ? 'รูปแบบการไถ่ถอน' : 'รูปแบบการคืนเงิน',
      value: summary,
      cardSummary: baseText,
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
        label: isPawn ? 'ยอดไถ่ถอนที่กำหนด' : 'ยอดที่กำหนดให้จ่ายคืน',
        value: `฿${formatBahtNumber(repaymentBaht)}${extraText}`,
        cardSummary: `ยอด${verb} ฿${formatBahtNumber(repaymentBaht)}${extraText}`,
        fixedRepaymentBaht: repaymentBaht,
      };
    }

    return {
      mode,
      label: isPawn ? 'รูปแบบการไถ่ถอน' : 'รูปแบบการคืนเงิน',
      value: 'คิดเป็นจำนวนเงิน',
      cardSummary: 'คิดเป็นจำนวนเงิน',
      fixedRepaymentBaht: null,
    };
  }

  // Default: percent mode
  if (interestRate !== null && interestRate !== undefined) {
    const methodSuffix = interestMethod ? ` (${interestMethod})` : '';
    return {
      mode: 'percent',
      label: isPawn ? 'อัตราดอกเบี้ยรับจำนำ (%)' : 'อัตราดอกเบี้ย (%)',
      value: `${interestRate}%${methodSuffix}`,
      cardSummary: `ดอกเบี้ย ${interestRate}%${methodSuffix}`,
      fixedRepaymentBaht: null,
    };
  }

  return {
    mode: 'percent',
    label: isPawn ? 'อัตราดอกเบี้ยรับจำนำ (%)' : 'อัตราดอกเบี้ย (%)',
    value: '',
    cardSummary: null,
    fixedRepaymentBaht: null,
  };
}

export interface RepaymentSuggestion {
  label: string;
  amountSatang: number;
}

/**
 * Generates helpful 1-tap repayment / redemption suggestions when closing
 * a lending or pawn record based on its configured interest mode.
 */
export function getRepaymentSuggestions(
  type: InvestmentType,
  interestRate: number | null | undefined,
  interestMethod: string | null | undefined,
  principalSatang: number,
  startedAtIso?: string,
  extraExpensesSatang = 0,
): RepaymentSuggestion[] {
  if (
    (type !== 'lending' && type !== 'pawn') ||
    !Number.isSafeInteger(principalSatang) ||
    principalSatang <= 0
  ) {
    return [];
  }

  const mode = detectLendingInterestMode(interestMethod, interestRate);
  const verb = type === 'pawn' ? 'ไถ่ถอน' : 'คืน';
  const extraFee =
    type === 'pawn' &&
    Number.isSafeInteger(extraExpensesSatang) &&
    extraExpensesSatang > 0
      ? extraExpensesSatang
      : 0;
  const feeTag = extraFee > 0 ? ' + ค่าใช้จ่ายอื่น' : '';

  if (mode === 'none') {
    const total = principalSatang + extraFee;
    return [
      {
        label: `ใส่ยอด${verb}${extraFee > 0 ? 'รวมค่าใช้จ่ายอื่น' : 'ตามเงินต้น'} (฿${formatBahtNumber(total / 100)})`,
        amountSatang: total,
      },
    ];
  }

  if (mode === 'fixed_amount') {
    if (
      typeof interestRate === 'number' &&
      Number.isFinite(interestRate) &&
      interestRate > 0
    ) {
      const targetSatang = Math.round(interestRate * 100) + extraFee;
      return [
        {
          label: `ใส่ยอด${verb}ที่กำหนด${feeTag} (฿${formatBahtNumber(targetSatang / 100)})`,
          amountSatang: targetSatang,
        },
      ];
    }
    return [];
  }

  // Percent mode suggestions
  if (
    typeof interestRate !== 'number' ||
    !Number.isFinite(interestRate) ||
    interestRate <= 0
  ) {
    return [];
  }

  const method = (interestMethod ?? '').trim();
  const oneUnitExtra = Math.round((principalSatang * interestRate) / 100);
  const suggestions: RepaymentSuggestion[] = [];

  if (method.includes('ต่อเดือน')) {
    let elapsedMonths = 1;
    if (startedAtIso && !Number.isNaN(Date.parse(startedAtIso))) {
      const diffDays = Math.max(
        0,
        (Date.now() - Date.parse(startedAtIso)) / (1000 * 60 * 60 * 24),
      );
      elapsedMonths = Math.max(1, Math.ceil(diffDays / 30));
    }

    const oneMonthTotal = principalSatang + oneUnitExtra + extraFee;
    suggestions.push({
      label: `1 เดือน (+${interestRate}%${feeTag} = ฿${formatBahtNumber(oneMonthTotal / 100)})`,
      amountSatang: oneMonthTotal,
    });

    if (elapsedMonths > 1) {
      const elapsedTotal =
        principalSatang + oneUnitExtra * elapsedMonths + extraFee;
      suggestions.push({
        label: `ตามเวลา ${elapsedMonths} เดือน${feeTag} (฿${formatBahtNumber(elapsedTotal / 100)})`,
        amountSatang: elapsedTotal,
      });
    }
  } else if (method.includes('ต่อ 15 วัน')) {
    let elapsedPeriods = 1;
    if (startedAtIso && !Number.isNaN(Date.parse(startedAtIso))) {
      const diffDays = Math.max(
        0,
        (Date.now() - Date.parse(startedAtIso)) / (1000 * 60 * 60 * 24),
      );
      elapsedPeriods = Math.max(1, Math.ceil(diffDays / 15));
    }

    const onePeriodTotal = principalSatang + oneUnitExtra + extraFee;
    suggestions.push({
      label: `1 รอบ 15 วัน${feeTag} (฿${formatBahtNumber(onePeriodTotal / 100)})`,
      amountSatang: onePeriodTotal,
    });

    if (elapsedPeriods > 1) {
      const elapsedTotal =
        principalSatang + oneUnitExtra * elapsedPeriods + extraFee;
      suggestions.push({
        label: `${elapsedPeriods} รอบ 15 วัน${feeTag} (฿${formatBahtNumber(elapsedTotal / 100)})`,
        amountSatang: elapsedTotal,
      });
    }
  } else if (method.includes('ต่อปี')) {
    const oneYearTotal = principalSatang + oneUnitExtra + extraFee;
    suggestions.push({
      label: `ครบ 1 ปี (+${interestRate}%${feeTag} = ฿${formatBahtNumber(oneYearTotal / 100)})`,
      amountSatang: oneYearTotal,
    });
  } else {
    const fixedPctTotal = principalSatang + oneUnitExtra + extraFee;
    suggestions.push({
      label: `รวมดอกเบี้ย ${interestRate}%${feeTag} (฿${formatBahtNumber(fixedPctTotal / 100)})`,
      amountSatang: fixedPctTotal,
    });
  }

  return suggestions;
}

export interface DueStatusInfo {
  text: string;
  tone: 'overdue' | 'soon' | 'normal';
}

/**
 * Pure UI helper: computes overdue / upcoming due status when an item still has outstanding balance.
 */
export function getDueStatusInfo(
  dueAt: string | null | undefined,
  outstandingSatang: number,
): DueStatusInfo | null {
  if (!dueAt || outstandingSatang <= 0) return null;

  const dueDate = new Date(dueAt);
  if (Number.isNaN(dueDate.getTime())) return null;

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const dueStart = new Date(dueDate);
  dueStart.setHours(0, 0, 0, 0);

  const diffDays = Math.round(
    (dueStart.getTime() - todayStart.getTime()) / (1000 * 60 * 60 * 24),
  );

  if (diffDays < 0) {
    return {
      text: `เลยกำหนด ${Math.abs(diffDays)} วัน`,
      tone: 'overdue',
    };
  }

  if (diffDays === 0) {
    return {
      text: 'ครบกำหนดวันนี้',
      tone: 'soon',
    };
  }

  if (diffDays <= 7) {
    return {
      text: `ครบกำหนดใน ${diffDays} วัน`,
      tone: 'soon',
    };
  }

  return null;
}
