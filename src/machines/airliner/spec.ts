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
  stallTable: {
    title: 'A320 Stall speeds, V-speeds @ MTOW (dẫn lại FCOM tập 3)', publisher: 'FlightGear forum', accessed: '2026-12-26',
    url: 'https://forum.flightgear.org/viewtopic.php?t=37241',
  },
  pitchLimits: {
    title: 'Báo cáo điều tra tai nạn A320 PK-AXC, phần mô tả các lớp bảo vệ của máy tính lái', publisher: 'KNKT Indonesia, đăng lại trên trang BEA', issued: '2015', accessed: '2026-12-26',
    url: 'https://bea.aero/uploads/tx_elydbrapports/Final_Report_PK-AXC-reduite.pdf',
  },
  brakeManual: {
    title: 'Trích sổ tay A319/A320/A321 của American Airlines, hồ sơ điều tra DCA19LA134', publisher: 'NTSB', accessed: '2026-12-26',
    url: 'https://data.ntsb.gov/Docket/Document/docBLOB?ID=10019300&FileExtension=pdf&FileName=Operational+Factors+Human+Performance+Attachment+10+-+American+Airlines+Operations+Manuals+Vol+1+and+2+%5BExcerpts%5D-Rel.pdf',
  },
  alphaFloor: {
    title: 'Báo cáo điều tra BEA2017-0172, phần dẫn FCOM về alpha floor', publisher: 'BEA', accessed: '2026-12-26',
    url: 'https://bea.aero/fileadmin/uploads/tx_elydbrapports/BEA2017-0172.en.pdf',
  },
  pw1000g: {
    title: 'Pratt & Whitney PW1000G, bảng thông số PW1100G-JM', publisher: 'Wikipedia', accessed,
    url: 'https://en.wikipedia.org/wiki/Pratt_%26_Whitney_PW1000G',
  },
  openap: {
    title: 'OpenAP 2.6.2, số liệu A320neo (a20n) và động cơ PW1127G-JM', publisher: 'TU Delft', issued: 'Bản 2.6.2', accessed: '2026-12-26',
    url: 'https://github.com/junzis/openap',
  },
} satisfies Record<string, Source>

type SourceId = keyof typeof SOURCES
const from = (source: SourceId, value: number, unit: string, note?: string): Fact => ({ value, unit, confidence: 'verified', source, note })
/** Lấy từ bộ dữ liệu mở OpenAP của TU Delft: nguồn thứ cấp, tổng hợp từ dữ liệu bay và ngân hàng khí thải ICAO. */
const openap = (value: number, unit: string, note: string): Fact => ({ value, unit, confidence: 'estimated', source: 'openap', note })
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
  vmo: from('easaAircraft', 350, 'kt', 'Tốc độ vận hành tối đa'),
  vle: from('easaAircraft', 280, 'kt', 'Tốc độ tối đa khi càng đã thả'),
  vloExtend: from('easaAircraft', 250, 'kt', 'Tốc độ tối đa lúc đang thả càng'),
  vloRetract: from('easaAircraft', 220, 'kt', 'Tốc độ tối đa lúc đang thu càng'),
  flapFull: from('easaAircraft', 35, '°', 'Góc cánh tà sau ở nấc FULL, bản động cơ PW (bản CFM LEAP là 40°)'),
  flapAutoRetract: from('easaAircraft', 210, 'kt', 'Tốc độ máy bay tự thu cánh tà sau khi cần ở nấc 1'),
  vfe1: from('easaAircraft', 230, 'kt', 'VFE nấc 1, chỉ mở cánh tà trước (18/0)'),
  vfe1F: from('easaAircraft', 215, 'kt', 'VFE nấc 1+F (18/10)'),
  vfe2: from('easaAircraft', 200, 'kt', 'VFE nấc 2 (22/15)'),
  vfe3: from('easaAircraft', 185, 'kt', 'VFE nấc 3 (22/20)'),
  vfeFull: from('easaAircraft', 177, 'kt', 'VFE nấc FULL (27/35)'),
  ceiling: from('easaAircraft', 39800, 'ft', 'Độ cao bay tối đa, bản có sửa đổi 30748'),
  stall0: { value: 172, unit: 'kt', confidence: 'estimated', source: 'stallTable', note: 'Tốc độ thất tốc 1 g, FLAPS 0. Nguồn thứ cấp, đọc qua trích dẫn của công cụ tìm kiếm; coi là ở 78 tấn' },
  stall1: { value: 143, unit: 'kt', confidence: 'estimated', source: 'stallTable', note: 'Tốc độ thất tốc 1 g, FLAPS 1. Nguồn thứ cấp, đọc qua trích dẫn của công cụ tìm kiếm; coi là ở 78 tấn' },
  stall1F: { value: 136, unit: 'kt', confidence: 'estimated', source: 'stallTable', note: 'Tốc độ thất tốc 1 g, FLAPS 1+F. Nguồn thứ cấp, đọc qua trích dẫn của công cụ tìm kiếm; coi là ở 78 tấn' },
  stall2: { value: 127, unit: 'kt', confidence: 'estimated', source: 'stallTable', note: 'Tốc độ thất tốc 1 g, FLAPS 2. Nguồn thứ cấp, đọc qua trích dẫn của công cụ tìm kiếm; coi là ở 78 tấn' },
  stall3: { value: 125, unit: 'kt', confidence: 'estimated', source: 'stallTable', note: 'Tốc độ thất tốc 1 g, FLAPS 3. Nguồn thứ cấp, đọc qua trích dẫn của công cụ tìm kiếm; coi là ở 78 tấn' },
  stallFull: { value: 120, unit: 'kt', confidence: 'estimated', source: 'stallTable', note: 'Tốc độ thất tốc 1 g, FLAPS FULL. Nguồn thứ cấp, đọc qua trích dẫn của công cụ tìm kiếm; coi là ở 78 tấn' },
  pitchMax: { value: 30, unit: '°', confidence: 'estimated', source: 'pitchLimits', note: 'Góc ngóc mũi tối đa máy tính cho phép ở nấc 0 tới 3; giảm dần còn 25° khi bay chậm. Đọc qua trích dẫn của công cụ tìm kiếm' },
  pitchMaxFull: { value: 25, unit: '°', confidence: 'estimated', source: 'pitchLimits', note: 'Góc ngóc mũi tối đa ở nấc FULL; giảm dần còn 20° khi bay chậm. Đọc qua trích dẫn của công cụ tìm kiếm' },
  pitchMin: { value: -15, unit: '°', confidence: 'estimated', source: 'pitchLimits', note: 'Góc chúi mũi tối đa máy tính cho phép. Đọc qua trích dẫn của công cụ tìm kiếm' },
  brakeInner: { value: 20, unit: '°', confidence: 'estimated', source: 'brakeManual', note: 'Tấm cản số 2 khi kéo hết cần hãm, bay tay. Đọc qua trích dẫn của công cụ tìm kiếm' },
  brakeOuter: { value: 40, unit: '°', confidence: 'estimated', source: 'brakeManual', note: 'Tấm cản số 3 và 4 khi kéo hết cần hãm, bay tay. Đọc qua trích dẫn của công cụ tìm kiếm' },
  groundSpoiler: { value: 50, unit: '°', confidence: 'assumed', note: 'Góc cả năm tấm khi bung trên mặt đất' },
  floor0: { value: 9.5, unit: '°', confidence: 'estimated', source: 'alphaFloor', note: 'Góc tấn kích hoạt alpha floor, FLAPS 0. Đọc qua trích dẫn của công cụ tìm kiếm' },
  floor12: { value: 15, unit: '°', confidence: 'estimated', source: 'alphaFloor', note: 'Góc tấn kích hoạt alpha floor, FLAPS 1 và 2. Đọc qua trích dẫn của công cụ tìm kiếm' },
  floor3: { value: 14, unit: '°', confidence: 'estimated', source: 'alphaFloor', note: 'Góc tấn kích hoạt alpha floor, FLAPS 3. Đọc qua trích dẫn của công cụ tìm kiếm' },
  floorFull: { value: 13, unit: '°', confidence: 'estimated', source: 'alphaFloor', note: 'Góc tấn kích hoạt alpha floor, FLAPS FULL. Đọc qua trích dẫn của công cụ tìm kiếm' },
  pitchSlowCut: { value: 5, unit: '°', confidence: 'estimated', source: 'pitchLimits', note: 'Mức giảm của góc ngóc tối đa khi bay chậm. Đọc qua trích dẫn của công cụ tìm kiếm' },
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
  // --- bay thử: khối lượng, lực cản, động cơ và nhiên liệu ---
  emptyWeight: openap(44300, 'kg', 'Khối lượng máy bay rỗng sẵn sàng bay (OEW)'),
  fuelDensity: { value: 0.8, unit: 'kg/lít', confidence: 'assumed', note: 'Một lít nhiên liệu nặng bao nhiêu; thay đổi theo nhiệt độ và loại dầu' },
  dragZero: openap(0.017, '', 'Hệ số cản khi chưa có lực nâng (CD0), cánh thu gọn'),
  dragInduced: openap(0.038, '', 'Hệ số k: lực cản sinh ra cùng lực nâng, CD = CD0 + k·CL²'),
  dragGear: openap(0.017, '', 'Hệ số cản thêm vào khi thả càng'),
  dragFlapArea: openap(0.17, '', 'Diện tích phần cánh có cánh tà sau so với cả cánh, dùng tính lực cản của cánh tà'),
  dragFlapChord: openap(0.176, '', 'Bề rộng cánh tà sau so với bề rộng cánh, dùng tính lực cản của cánh tà'),
  wingThickness: { value: 0.12, unit: '', confidence: 'assumed', source: 'openap', note: 'Bề dày cánh so với bề rộng, dùng tính lực cản khi gần tốc độ âm thanh. OpenAP cũng lấy số mặc định này' },
  fuelIdle: openap(0.08, 'kg/s', 'Nhiên liệu mỗi động cơ đốt ở 7% lực đẩy, đứng yên trên mặt đất'),
  fuelApproach: openap(0.2322, 'kg/s', 'Nhiên liệu mỗi động cơ đốt ở 30% lực đẩy, đứng yên trên mặt đất'),
  fuelClimb: openap(0.67, 'kg/s', 'Nhiên liệu mỗi động cơ đốt ở 85% lực đẩy, đứng yên trên mặt đất'),
  fuelTakeoff: openap(0.8, 'kg/s', 'Nhiên liệu mỗi động cơ đốt khi hết ga, đứng yên trên mặt đất'),
  thrustMach: { value: 0.49, unit: '', confidence: 'estimated', note: 'Lực đẩy tối đa giảm theo căn bậc hai của số Mach nhân số này. Công thức gần đúng cho động cơ nhiều gió vòng ngoài; ở tầm bay bằng lệch khoảng 4 tới 11% so với OpenAP' },
  fuelMach: { value: 0.45, unit: '1/giờ', confidence: 'estimated', note: 'Mức tốn nhiên liệu tăng theo số Mach. Công thức gần đúng; khi bay bằng ở 35 000 ft lệch khoảng 12% so với OpenAP' },
} satisfies Record<string, Fact>

/** Đỉnh cánh đuôi đứng cao 7,96 m so với tâm thân, nên mặt đất nằm ở phần còn lại của chiều cao máy bay. */
export const FIN_TOP = 7.96
export const GROUND = FIN_TOP - FACTS.height.value
