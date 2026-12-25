import type { Fact, Source } from '../../core/facts'

const accessed = '2026-12-25'

export const SOURCES = {
  airbus: {
    title: 'A320ceo, mục Key figures', publisher: 'Airbus', accessed,
    url: 'https://www.aircraft.airbus.com/en/aircraft/a320-family/a320ceo',
  },
  easa: {
    title: 'Type Certificate Data Sheet E.003, CFM56-5B và CFM56-5C', publisher: 'EASA', issued: 'Bản 06, 09/01/2023', accessed,
    url: 'https://www.easa.europa.eu/en/downloads/7797/en',
  },
  jenkinson: {
    title: 'Civil Jet Aircraft Design, Data A, Table 1: Airbus Aircraft (cột A320-200)', publisher: 'Butterworth-Heinemann', issued: '2001', accessed,
    url: 'https://booksite.elsevier.com/9780340741528/appendices/data%2Da/table-1/table.htm',
  },
  nasaLift: {
    title: 'Lift Equation', publisher: 'NASA Glenn Research Center', accessed,
    url: 'https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/lift-equation/',
  },
  nasaTurbofan: {
    title: 'Turbofan Thrust', publisher: 'NASA Glenn Research Center', accessed,
    url: 'https://www.grc.nasa.gov/www/k-12/BGP/turbfan.html',
  },
  aircraftCommerce: {
    title: 'Aircraft Commerce, số 74', publisher: 'Aircraft Commerce', issued: '2011', accessed,
    url: 'https://aircraft-commerce.com/wp-content/uploads/aircraft-commerce-docs/Developments/2011/ISSUE%2074_DEVELOP.pdf',
  },
} satisfies Record<string, Source>

type SourceId = keyof typeof SOURCES
const from = (source: SourceId, value: number, unit: string, note?: string): Fact => ({ value, unit, confidence: 'verified', source, note })

export const FACTS = {
  length: from('airbus', 37.57, 'm', 'Chiều dài toàn máy bay'),
  height: from('airbus', 11.76, 'm', 'Chiều cao tới đỉnh cánh đuôi'),
  fuselageWidth: from('airbus', 3.95, 'm', 'Bề rộng thân'),
  fuselageHeight: from('jenkinson', 4.14, 'm', 'Chiều cao thân'),
  mtow: from('airbus', 78000, 'kg', 'Khối lượng cất cánh tối đa'),
  mlw: from('airbus', 66000, 'kg', 'Khối lượng hạ cánh tối đa'),
  mzfw: from('airbus', 62500, 'kg', 'Khối lượng tối đa khi chưa có nhiên liệu'),
  fuelVolume: from('airbus', 27200, 'lít', 'Sức chứa nhiên liệu tối đa'),
  mmo: from('airbus', 0.82, 'Mach', 'Tốc độ vận hành tối đa'),
  oew: from('jenkinson', 41310, 'kg', 'Khối lượng rỗng khi khai thác'),
  wingArea: from('jenkinson', 122.4, 'm²', 'Diện tích cánh'),
  wingSpan: from('jenkinson', 33.91, 'm', 'Sải cánh, bản không có cánh nhỏ cong ở đầu cánh'),
  wingTaper: from('jenkinson', 0.24, '', 'Tỉ số dây cung đầu cánh và gốc cánh'),
  wingSweep: from('jenkinson', 25, '°', 'Góc cụp sau, đo ở đường 1/4 dây cung'),
  finArea: from('jenkinson', 21.5, 'm²', 'Diện tích cánh đuôi đứng'),
  finHeight: from('jenkinson', 6.26, 'm', 'Chiều cao cánh đuôi đứng'),
  finTaper: from('jenkinson', 0.303, '', 'Tỉ số thuôn cánh đuôi đứng'),
  finSweep: from('jenkinson', 34, '°', 'Góc cụp sau cánh đuôi đứng'),
  tailArea: from('jenkinson', 31, 'm²', 'Diện tích cánh đuôi ngang'),
  tailSpan: from('jenkinson', 12.45, 'm', 'Sải cánh đuôi ngang'),
  tailTaper: from('jenkinson', 0.256, '', 'Tỉ số thuôn cánh đuôi ngang'),
  tailSweep: from('jenkinson', 29, '°', 'Góc cụp sau cánh đuôi ngang'),
  wheelTrack: from('jenkinson', 7.6, 'm', 'Khoảng cách hai cụm bánh chính'),
  wheelBase: from('jenkinson', 12.63, 'm', 'Khoảng cách bánh mũi tới bánh chính'),
  mainWheel: from('jenkinson', 1.143, 'm', 'Đường kính bánh chính'),
  mainWheelWidth: from('jenkinson', 0.406, 'm', 'Bề rộng bánh chính'),
  mainWheelSpacing: { value: 0.93, unit: 'm', confidence: 'assumed', note: 'Khoảng cách hai bánh trong một cụm càng chính' },
  noseWheel: { value: 0.76, unit: 'm', confidence: 'assumed', note: 'Đường kính bánh mũi' },
  noseWheelWidth: { value: 0.22, unit: 'm', confidence: 'assumed', note: 'Bề rộng bánh mũi' },
  noseWheelSpacing: { value: 0.5, unit: 'm', confidence: 'assumed', note: 'Khoảng cách hai bánh mũi' },
  noseGearX: { value: 5.07, unit: 'm', confidence: 'assumed', note: 'Khoảng cách từ mũi máy bay tới bánh mũi' },
  wingDihedral: { value: 5, unit: '°', confidence: 'assumed', note: 'Góc cánh vểnh lên so với phương ngang' },
  nacelleClearance: { value: 0.58, unit: 'm', confidence: 'assumed', note: 'Khoảng hở từ vỏ động cơ xuống mặt đất' },
  nacelleLength: from('jenkinson', 4.44, 'm', 'Chiều dài vỏ động cơ'),
  nacelleWidth: from('jenkinson', 2.37, 'm', 'Bề rộng lớn nhất của vỏ động cơ'),
  engineSpanwise: from('jenkinson', 0.338, '', 'Vị trí động cơ theo nửa sải cánh'),
  clMaxTakeoff: from('jenkinson', 2.56, '', 'Hệ số lực nâng lớn nhất khi cất cánh'),
  clMaxLanding: from('jenkinson', 3.0, '', 'Hệ số lực nâng lớn nhất khi hạ cánh'),
  takeoffThrust: from('easa', 120.1, 'kN', 'Lực đẩy cất cánh mỗi động cơ, CFM56-5B4 (12 010 daN)'),
  n1Max: from('easa', 5200, 'vòng/phút', 'Giới hạn vòng quay trục quạt, ứng với 104%'),
  n2Max: from('easa', 15183, 'vòng/phút', 'Giới hạn vòng quay trục cao áp, ứng với 105%'),
  egtMax: from('easa', 940, '°C', 'Giới hạn nhiệt độ khí xả khi cất cánh, CFM56-5B4/P'),
  engineMass: from('easa', 2454.8, 'kg', 'Khối lượng khô của động cơ'),
  fanDiameter: { value: 1.735, unit: 'm', confidence: 'estimated', source: 'aircraftCommerce', note: 'Đường kính quạt 68,3 inch. Nguồn thứ cấp, mới đọc qua trích dẫn của công cụ tìm kiếm' },
  fanBlades: { value: 36, unit: 'cánh', confidence: 'estimated', source: 'aircraftCommerce', note: 'Số cánh quạt. Nguồn thứ cấp, mới đọc qua trích dẫn của công cụ tìm kiếm' },
  idleN1: { value: 20, unit: '%', confidence: 'assumed', note: 'Vòng quay quạt khi để không tải trên mặt đất' },
  spoolTime: { value: 1.8, unit: 's', confidence: 'assumed', note: 'Hằng số thời gian tăng, giảm vòng quay' },
} satisfies Record<string, Fact>

/** Đỉnh cánh đuôi đứng cao 7,96 m so với tâm thân, nên mặt đất nằm ở phần còn lại của chiều cao máy bay. */
export const GROUND = 7.96 - FACTS.height.value

/** 100% N1 suy từ giới hạn 5 200 vòng/phút = 104% của EASA. */
export const N1_RATED_RPM = FACTS.n1Max.value / 1.04
