import type { Fact, Source } from '../../core/facts'

const accessed = '2026-12-25'

export const SOURCES = {
  easaAircraft: {
    title: 'Type Certificate Data Sheet A.064, họ A318/A319/A320/A321 (mẫu A320-271N)', publisher: 'EASA', issued: 'Bản 63, 24/11/2026', accessed,
    url: 'https://www.easa.europa.eu/en/downloads/16507/en',
  },
  easaEngine: {
    title: 'Type Certificate Data Sheet IM.E.093, dòng PW1100G-JM', publisher: 'EASA', issued: 'Bản 14, 16/10/2026', accessed,
    url: 'https://www.easa.europa.eu/en/downloads/20016/en',
  },
  jenkinson: {
    title: 'Civil Jet Aircraft Design, Data A, Table 1: Airbus Aircraft (cột A320-200)', publisher: 'Butterworth-Heinemann', issued: '2001', accessed,
    url: 'https://booksite.elsevier.com/9780340741528/appendices/data%2Da/table-1/table.htm',
  },
  brandManual: {
    title: 'Sổ tay nhận diện thương hiệu 2017, trang 4 tới 7', publisher: 'Vietnam Airlines', issued: '2017', accessed,
    url: 'https://www.vietnamairlines.com/content/dam/legacy-site-assets/FilesDownload/AboutUs/Corporate-Identity/GSM-2017-Web1.pdf',
  },
  photoA: {
    title: 'Ảnh VN-A515 tại sân bay Nội Bài', publisher: 'Wikimedia Commons', issued: 'Chụp 29/03/2025', accessed,
    url: 'https://commons.wikimedia.org/wiki/File:VN-A515_HAN_290325.jpg',
  },
  photoB: {
    title: 'Ảnh VN-A514 tại sân bay Nội Bài', publisher: 'Wikimedia Commons', issued: 'Chụp 29/03/2025', accessed,
    url: 'https://commons.wikimedia.org/wiki/File:VN-A514_HAN_290325.jpg',
  },
  photoNose: {
    title: 'Ảnh mũi A320 HB-IHY của Edelweiss Air, dùng để đo biên dạng mũi', publisher: 'Aeroprints.com, Wikimedia Commons', issued: 'Chụp 23/01/2014', accessed,
    url: 'https://commons.wikimedia.org/wiki/File:HB-IHY_Airbus_A320_edelweiss_Nose_(12698871015).jpg',
  },
  nasaLift: {
    title: 'Lift Equation', publisher: 'NASA Glenn Research Center', accessed,
    url: 'https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/lift-equation/',
  },
  nasaTurbofan: {
    title: 'Turbofan Thrust', publisher: 'NASA Glenn Research Center', accessed,
    url: 'https://www.grc.nasa.gov/www/k-12/BGP/turbfan.html',
  },
  pw1000g: {
    title: 'Pratt & Whitney PW1000G, bảng thông số PW1100G-JM', publisher: 'Wikipedia', accessed,
    url: 'https://en.wikipedia.org/wiki/Pratt_%26_Whitney_PW1000G',
  },
} satisfies Record<string, Source>

type SourceId = keyof typeof SOURCES
const from = (source: SourceId, value: number, unit: string, note?: string): Fact => ({ value, unit, confidence: 'verified', source, note })
/** Số đo từ hai ảnh chụp thật: giải vị trí máy ảnh theo các kích thước đã biết rồi suy ra điểm trong không gian. */
const measured = (value: number, note: string): Fact => ({ value, unit: 'm', confidence: 'estimated', source: 'photoA', note: `${note}. Đo từ hai ảnh VN-A514 và VN-A515, sai số cỡ 5 tới 10 cm` })

export const FACTS = {
  length: from('easaAircraft', 37.57, 'm', 'Chiều dài toàn máy bay'),
  height: from('easaAircraft', 11.76, 'm', 'Chiều cao tới đỉnh cánh đuôi'),
  wingSpan: from('easaAircraft', 35.8, 'm', 'Sải cánh, tính cả hai cánh cong ở đầu'),
  fuselageWidth: from('easaAircraft', 3.95, 'm', 'Bề rộng thân'),
  fuselageHeight: from('jenkinson', 4.14, 'm', 'Chiều cao thân'),
  mtow: from('easaAircraft', 79000, 'kg', 'Khối lượng cất cánh tối đa'),
  mlw: from('easaAircraft', 68400, 'kg', 'Khối lượng hạ cánh tối đa'),
  mzfw: from('easaAircraft', 65300, 'kg', 'Khối lượng tối đa khi chưa có nhiên liệu'),
  minWeight: from('easaAircraft', 40300, 'kg', 'Khối lượng nhỏ nhất được phép, bản dùng động cơ PW'),
  fuelVolume: from('easaAircraft', 23724.7, 'lít', 'Nhiên liệu dùng được trong ba thùng: hai cánh và thùng giữa'),
  mmo: from('easaAircraft', 0.82, 'Mach', 'Tốc độ vận hành tối đa'),
  wingArea: from('jenkinson', 122.4, 'm²', 'Diện tích cánh, lấy theo A320 đời trước'),
  wingBoxSpan: from('jenkinson', 33.91, 'm', 'Sải cánh A320 đời trước, chưa có cánh cong; dùng để dựng phần cánh chính'),
  wingTaper: from('jenkinson', 0.24, '', 'Tỉ số dây cung đầu cánh và gốc cánh'),
  wingSweep: from('jenkinson', 25, '°', 'Góc cụp sau, đo ở đường 1/4 dây cung'),
  sharkletHeight: measured(2.35, 'Chiều cao cánh cong, từ mép dưới lên tới đỉnh'),
  finArea: from('jenkinson', 21.5, 'm²', 'Diện tích cánh đuôi đứng'),
  finHeight: from('jenkinson', 6.26, 'm', 'Chiều cao cánh đuôi đứng'),
  tailArea: from('jenkinson', 31, 'm²', 'Diện tích cánh đuôi ngang'),
  tailSpan: from('easaAircraft', 12.45, 'm', 'Sải cánh đuôi ngang'),
  tailTaper: from('jenkinson', 0.256, '', 'Tỉ số thuôn cánh đuôi ngang'),
  tailSweep: from('jenkinson', 29, '°', 'Góc cụp sau cánh đuôi ngang'),
  wheelTrack: from('easaAircraft', 7.59, 'm', 'Khoảng cách hai cụm bánh chính'),
  wheelBase: from('easaAircraft', 12.64, 'm', 'Khoảng cách bánh mũi tới bánh chính'),
  noseGearX: measured(5.11, 'Khoảng cách từ mũi máy bay tới bánh mũi'),
  mainWheel: from('jenkinson', 1.143, 'm', 'Đường kính bánh chính'),
  mainWheelWidth: from('jenkinson', 0.406, 'm', 'Bề rộng bánh chính'),
  mainWheelSpacing: { value: 0.93, unit: 'm', confidence: 'assumed', note: 'Khoảng cách hai bánh trong một cụm càng chính' },
  noseWheel: { value: 0.76, unit: 'm', confidence: 'assumed', note: 'Đường kính bánh mũi' },
  noseWheelWidth: { value: 0.22, unit: 'm', confidence: 'assumed', note: 'Bề rộng bánh mũi' },
  noseWheelSpacing: { value: 0.5, unit: 'm', confidence: 'assumed', note: 'Khoảng cách hai bánh mũi' },
  wingDihedral: { value: 5, unit: '°', confidence: 'assumed', note: 'Góc cánh vểnh lên so với phương ngang' },
  engineSpacing: from('easaAircraft', 11.51, 'm', 'Khoảng cách trục hai động cơ'),
  nacelleX: measured(11.16, 'Khoảng cách từ mũi máy bay tới miệng hút động cơ'),
  nacelleLength: measured(3.65, 'Chiều dài vỏ động cơ, từ miệng hút tới mép xả của quạt'),
  nacelleWidth: measured(2.57, 'Bề rộng lớn nhất của vỏ động cơ'),
  nacelleClearance: measured(0.43, 'Khoảng hở từ vỏ động cơ xuống mặt đất'),
  takeoffThrust: from('easaEngine', 120.44, 'kN', 'Lực đẩy cất cánh mỗi động cơ PW1127G-JM'),
  maxContinuousThrust: from('easaEngine', 117.19, 'kN', 'Lực đẩy liên tục tối đa mỗi động cơ'),
  n1Max: from('easaEngine', 10047, 'vòng/phút', 'Giới hạn vòng quay trục hạ áp (N1)'),
  n1Idle: from('easaEngine', 1750, 'vòng/phút', 'Vòng quay N1 nhỏ nhất khi để không tải trên mặt đất'),
  gearRatio: from('easaEngine', 3.0625, '', 'Hộp số: trục hạ áp quay 3,0625 vòng thì quạt quay 1 vòng'),
  n2Max: from('easaEngine', 22300, 'vòng/phút', 'Giới hạn vòng quay trục cao áp (N2)'),
  ittMax: from('easaEngine', 1083, '°C', 'Giới hạn nhiệt độ đo ở tua-bin khi cất cánh'),
  engineMass: from('easaEngine', 2857.6, 'kg', 'Khối lượng khô của động cơ'),
  fanDiameter: { value: 2.06, unit: 'm', confidence: 'estimated', source: 'pw1000g', note: 'Đường kính quạt 81 inch. Nguồn thứ cấp, mới đọc qua trích dẫn của công cụ tìm kiếm' },
  fanBlades: { value: 20, unit: 'cánh', confidence: 'estimated', source: 'pw1000g', note: 'Số cánh quạt. Nguồn thứ cấp, mới đọc qua trích dẫn của công cụ tìm kiếm' },
  spoolTime: { value: 1.8, unit: 's', confidence: 'assumed', note: 'Hằng số thời gian tăng, giảm vòng quay' },
} satisfies Record<string, Fact>

/** Đỉnh cánh đuôi đứng cao 7,96 m so với tâm thân, nên mặt đất nằm ở phần còn lại của chiều cao máy bay. */
export const FIN_TOP = 7.96
export const GROUND = FIN_TOP - FACTS.height.value
