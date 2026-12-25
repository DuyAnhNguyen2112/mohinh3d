import type { PartInfo } from '../../core/machine'

export const PARTS: PartInfo[] = [
  {
    id: 'fan',
    name: 'Quạt',
    english: 'fan',
    brief: 'Hút không khí vào động cơ rồi đẩy ra phía sau. Ở máy bay chở khách, phần lớn lực đẩy đến từ chiếc quạt này.',
    detail: [
      'Không khí qua quạt chia làm hai đường. Phần nhỏ đi vào lõi để đốt với nhiên liệu. Phần lớn đi vòng bên ngoài lõi rồi thoát ra sau, gọi là dòng khí vòng (bypass).',
      'Đẩy nhiều không khí ở tốc độ vừa phải ít tốn nhiên liệu hơn đẩy ít không khí thật nhanh. Vì vậy quạt được làm to.',
      'Lực đẩy theo NASA: F = ṁₑVₑ + bpr·ṁ꜀·V𝒻 − ṁ₀V₀. Số hạng ở giữa là phần của dòng khí vòng.',
    ],
  },
  {
    id: 'spinner',
    name: 'Chóp quạt',
    english: 'spinner',
    brief: 'Phần chụp nhọn ở tâm quạt, giúp không khí tỏa đều ra các cánh thay vì đập vào trục.',
    detail: ['Vệt xoắn màu trắng để người làm việc dưới đất nhìn thấy ngay động cơ đang quay và tránh xa miệng hút.'],
  },
  {
    id: 'nacelle',
    name: 'Vỏ động cơ',
    english: 'nacelle',
    brief: 'Bọc động cơ cho gió lướt qua êm, đồng thời tạo thành ống dẫn không khí vào quạt.',
    detail: [
      'Mép trước bo tròn để không khí ôm theo thành ống, kể cả khi máy bay ngóc mũi.',
      'Vỏ ở đây được cắt hở để bạn nhìn vào trong. Mặt cắt màu xanh ô liu là màu sơn lót chống gỉ hay gặp bên trong máy bay.',
    ],
  },
  {
    id: 'guideVanes',
    name: 'Cánh dẫn dòng',
    english: 'outlet guide vanes',
    brief: 'Hàng cánh đứng yên phía sau quạt. Chúng nắn luồng khí đang xoáy cho thẳng lại.',
    detail: ['Khí rời quạt vừa đi về sau vừa xoáy theo chiều quay. Phần xoáy không tạo ra lực đẩy, nên phải nắn thẳng để khỏi phí năng lượng.'],
  },
  {
    id: 'core',
    name: 'Lõi động cơ',
    english: 'core',
    brief: 'Nơi nén không khí, trộn với nhiên liệu và đốt. Khí nóng làm quay tua-bin, tua-bin kéo quạt phía trước.',
    detail: ['Phần bên trong lõi gồm máy nén, buồng đốt và tua-bin sẽ có ở các mốc tiếp theo.'],
  },
]
