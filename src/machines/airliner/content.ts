import type { PartInfo } from '../../core/machine'

export const PARTS: PartInfo[] = [
  {
    id: 'fuselage', group: 'Thân', name: 'Thân máy bay', english: 'fuselage',
    brief: 'Ống dài chứa khách, hàng và buồng lái. Mọi bộ phận khác đều gắn vào đây.',
    detail: [
      'Trên cao không khí quá loãng để thở, nên thân được bơm khí cho dày hơn bên ngoài. Vì vậy thân phồng nhẹ mỗi chuyến bay, giống quả bóng.',
      'Mặt cắt gần tròn vì hình tròn chia đều sức căng ra khắp vỏ, không dồn vào góc nào.',
    ],
  },
  {
    id: 'cockpit', group: 'Thân', name: 'Buồng lái', english: 'cockpit',
    brief: 'Nơi hai phi công điều khiển máy bay. Kính chắn gió có nhiều lớp để chịu chim va và chênh lệch áp suất.',
    detail: ['Trên dòng A320, phi công không kéo dây cáp nối tới cánh. Cần lái gửi tín hiệu điện cho máy tính, máy tính ra lệnh cho các bộ phận chuyển động. Cách này gọi là fly-by-wire.'],
  },
  {
    id: 'windows', group: 'Thân', name: 'Cửa sổ khoang khách', english: 'cabin windows',
    brief: 'Cửa sổ nhỏ và luôn bo tròn góc để thân không bị nứt.',
    detail: ['Góc vuông làm lực dồn vào một điểm. Đầu thập niên 1950, vài chiếc de Havilland Comet vỡ trên không vì vết nứt mỏi bắt đầu từ góc các ô cắt trên thân. Từ đó người ta bo tròn mọi ô cửa.'],
  },
  {
    id: 'doors', group: 'Thân', name: 'Cửa khách và cửa thoát hiểm', english: 'doors and exits',
    brief: 'Bốn cửa chính ở đầu và cuối khoang, bốn cửa thoát hiểm nhỏ phía trên cánh.',
    detail: ['Khi bay cao, không ai mở nổi cửa. Lấy chênh áp khoảng 55 kPa nhân với diện tích cửa khoảng 1,5 m² thì lực ép lên cửa vào cỡ 8 tấn. Đây là con số ước tính để hình dung.'],
  },
  {
    id: 'cargo', group: 'Thân', name: 'Cửa khoang hàng', english: 'cargo doors',
    brief: 'Hai cửa bên phải thân, dẫn vào khoang chứa hành lý dưới sàn khách.',
    detail: ['Cửa hàng nằm bên phải để xe chất hàng làm việc cùng lúc với cầu ống đón khách ở bên trái.'],
  },
  {
    id: 'fairing', group: 'Thân', name: 'Vỏ bụng', english: 'belly fairing',
    brief: 'Lớp vỏ bọc chỗ cánh nối vào thân cho gió lướt qua êm.',
    detail: ['Vỏ này không chịu lực chính. Bên trong là chỗ cho máy điều hòa, bơm thủy lực và khoang cất càng chính.'],
  },
  {
    id: 'pitot', group: 'Thân', name: 'Ống đo tốc độ', english: 'pitot tubes',
    brief: 'Những ống nhỏ chĩa về phía trước. Gió thổi vào ống càng mạnh thì máy bay đang bay càng nhanh.',
    detail: ['Ống đo áp suất của luồng gió đập thẳng vào, trừ đi áp suất tĩnh xung quanh. Phần chênh lệch là áp suất động ½ρV², từ đó tính ra tốc độ V.', 'Có nhiều ống để máy tính so với nhau, phòng khi một ống bị đóng băng hoặc tắc.'],
  },
  {
    id: 'antenna', group: 'Thân', name: 'Ăng-ten', english: 'antennas',
    brief: 'Các vây nhỏ trên lưng và dưới bụng, dùng để liên lạc với mặt đất và xác định vị trí.',
    detail: ['Ăng-ten làm mỏng và vát về sau để ít cản gió.'],
  },
  {
    id: 'lights', group: 'Thân', name: 'Đèn vị trí', english: 'navigation lights',
    brief: 'Đầu cánh trái màu đỏ, đầu cánh phải màu xanh lục, đuôi màu trắng. Nhìn màu đèn trong đêm là biết máy bay đang bay hướng nào.',
    detail: ['Quy ước đỏ trái, xanh phải lấy từ tàu biển. Hai đèn đỏ trên lưng và dưới bụng là đèn báo động cơ đang chạy.'],
  },
  {
    id: 'apu', group: 'Thân', name: 'Ống xả động cơ phụ', english: 'APU exhaust',
    brief: 'Trong chóp đuôi có một động cơ nhỏ, không đẩy máy bay mà chỉ phát điện và cấp khí nén.',
    detail: ['Khi đỗ, động cơ phụ (APU) chạy điều hòa, đèn và thổi khí nén để khởi động hai động cơ chính.'],
  },
  {
    id: 'wing', group: 'Cánh', name: 'Cánh', english: 'wing',
    brief: 'Tạo ra lực nâng khi không khí chảy qua. Bên trong cánh cũng là thùng nhiên liệu.',
    detail: [
      'Cánh bẻ luồng không khí xuống dưới, và không khí đẩy ngược cánh lên trên. Áp suất trên lưng cánh thấp hơn dưới bụng cánh là một cách nhìn khác của cùng hiện tượng này.',
      'Lực nâng: L = ½ · ρ · V² · S · C_L. Bay nhanh gấp đôi thì lực nâng gấp bốn.',
      'Cánh vuốt về sau để giảm lực cản khi bay gần tốc độ âm thanh.',
    ],
  },
  {
    id: 'slats', group: 'Cánh', name: 'Cánh tà trước', english: 'slats',
    brief: 'Dải kim loại ở mép trước, trượt ra khi bay chậm để máy bay ngóc cao hơn mà không mất lực nâng.',
    detail: ['Khi trượt ra, giữa cánh tà trước và cánh có một khe hẹp. Không khí từ bụng cánh thổi qua khe, giúp luồng khí trên lưng cánh bám lâu hơn trước khi tách ra.'],
  },
  {
    id: 'flaps', group: 'Cánh', name: 'Cánh tà sau', english: 'flaps',
    brief: 'Các tấm lớn ở mép sau, vừa trượt ra vừa cụp xuống khi cất cánh và hạ cánh. Nhờ chúng máy bay bay chậm được mà không rơi.',
    detail: ['Cánh tà làm cánh rộng ra (tăng S) và cong hơn (tăng C_L), đổi lại lực cản cũng tăng. Vì thế khi bay bằng chúng được thu hết vào.', 'Các vỏ hình thoi dưới cánh che đường ray của cánh tà.'],
  },
  {
    id: 'spoilers', group: 'Cánh', name: 'Tấm cản', english: 'spoilers',
    brief: 'Các tấm trên lưng cánh, dựng lên để giảm lực nâng và tăng lực cản.',
    detail: ['Ngay khi bánh chạm đất, mọi tấm cản bật lên. Lực nâng mất đi, sức nặng dồn xuống bánh nên phanh ăn hơn.', 'Khi bay, chúng còn giúp giảm độ cao và hỗ trợ nghiêng cánh.'],
  },
  {
    id: 'ailerons', group: 'Cánh', name: 'Cánh liệng', english: 'ailerons',
    brief: 'Tấm nhỏ gần đầu cánh. Bên này lên thì bên kia xuống, làm máy bay nghiêng để vào cua.',
    detail: ['Đặt gần đầu cánh vì càng xa thân, cánh tay đòn càng dài: lực nhỏ cũng đủ làm nghiêng cả máy bay.'],
  },
  {
    id: 'wingtip', group: 'Cánh', name: 'Cánh nhỏ đầu cánh', english: 'wingtip fence',
    brief: 'Tấm dựng đứng ở đầu cánh, giảm xoáy khí nên đỡ tốn nhiên liệu.',
    detail: ['Áp suất dưới bụng cánh cao hơn trên lưng, nên không khí tìm cách vòng qua đầu cánh và cuộn thành xoáy. Xoáy càng mạnh thì càng phí năng lượng; phần cản này gọi là lực cản cảm ứng.'],
  },
  {
    id: 'fin', group: 'Đuôi', name: 'Cánh đuôi đứng', english: 'vertical stabilizer',
    brief: 'Giữ mũi máy bay luôn chĩa thẳng về hướng bay, giống đuôi mũi tên.',
    detail: ['Nếu mũi lệch sang một bên, gió thổi vào mặt bên của cánh đuôi và đẩy đuôi trở lại.'],
  },
  {
    id: 'rudder', group: 'Đuôi', name: 'Bánh lái hướng', english: 'rudder',
    brief: 'Phần sau của cánh đuôi đứng, quay trái phải để đưa mũi máy bay sang ngang.',
    detail: ['Quan trọng nhất khi một động cơ hỏng: lực đẩy còn lại chỉ ở một bên, bánh lái hướng phải bù để máy bay không quay ngang.'],
  },
  {
    id: 'stabilizer', group: 'Đuôi', name: 'Cánh đuôi ngang', english: 'horizontal stabilizer',
    brief: 'Đôi cánh nhỏ ở đuôi, giữ cho máy bay không chúi hoặc ngóc mũi.',
    detail: ['Khi bay bằng, cánh đuôi ngang thường ấn đuôi xuống để cân với trọng tâm nằm phía trước.', 'Cả cánh đuôi xoay được vài độ để cân bằng lại khi nhiên liệu vơi dần.'],
  },
  {
    id: 'elevators', group: 'Đuôi', name: 'Bánh lái độ cao', english: 'elevators',
    brief: 'Phần sau của cánh đuôi ngang. Quay lên thì đuôi hạ xuống và mũi ngóc lên.',
    detail: ['Phi công kéo cần lái, bánh lái độ cao quay lên, góc giữa cánh và luồng gió tăng nên lực nâng tăng.'],
  },
  {
    id: 'nacelle', group: 'Động cơ', name: 'Vỏ động cơ', english: 'nacelle',
    brief: 'Bọc động cơ cho gió lướt qua êm, đồng thời tạo thành ống dẫn không khí vào quạt.',
    detail: ['Mép trước bo tròn để không khí ôm theo thành ống, kể cả khi máy bay ngóc mũi.'],
  },
  {
    id: 'fan', group: 'Động cơ', name: 'Quạt', english: 'fan',
    brief: 'Hút không khí vào động cơ rồi đẩy ra phía sau. Ở máy bay chở khách, phần lớn lực đẩy đến từ chiếc quạt này.',
    detail: [
      'Không khí qua quạt chia làm hai đường. Phần nhỏ đi vào lõi để đốt với nhiên liệu. Phần lớn đi vòng bên ngoài lõi rồi thoát ra sau, gọi là dòng khí vòng (bypass).',
      'Đẩy nhiều không khí ở tốc độ vừa phải ít tốn nhiên liệu hơn đẩy ít không khí thật nhanh. Vì vậy quạt được làm to.',
      'Lực đẩy theo NASA: F = ṁₑVₑ + bpr·ṁ꜀·V𝒻 − ṁ₀V₀. Số hạng ở giữa là phần của dòng khí vòng.',
    ],
  },
  {
    id: 'spinner', group: 'Động cơ', name: 'Chóp quạt', english: 'spinner',
    brief: 'Phần chụp nhọn ở tâm quạt, giúp không khí tỏa đều ra các cánh thay vì đập vào trục.',
    detail: ['Vệt xoắn màu trắng để người làm việc dưới đất nhìn thấy ngay động cơ đang quay và tránh xa miệng hút.'],
  },
  {
    id: 'guideVanes', group: 'Động cơ', name: 'Cánh dẫn dòng', english: 'outlet guide vanes',
    brief: 'Hàng cánh đứng yên phía sau quạt. Chúng nắn luồng khí đang xoáy cho thẳng lại.',
    detail: ['Khí rời quạt vừa đi về sau vừa xoáy theo chiều quay. Phần xoáy không tạo ra lực đẩy, nên phải nắn thẳng để khỏi phí năng lượng.'],
  },
  {
    id: 'core', group: 'Động cơ', name: 'Lõi động cơ', english: 'core',
    brief: 'Nơi nén không khí, trộn với nhiên liệu và đốt. Khí nóng làm quay tua-bin, tua-bin kéo quạt phía trước.',
    detail: ['Phần bên trong lõi gồm máy nén, buồng đốt và tua-bin sẽ có ở mốc mổ xẻ.'],
  },
  {
    id: 'pylon', group: 'Động cơ', name: 'Giá treo động cơ', english: 'pylon',
    brief: 'Nối động cơ với cánh. Toàn bộ lực đẩy truyền qua đây để kéo máy bay đi.',
    detail: ['Ống nhiên liệu, dây điện và ống khí nén cũng chạy trong giá treo.', 'Treo động cơ dưới cánh còn giúp cánh đỡ bị uốn: động cơ nặng kéo cánh xuống trong khi lực nâng đẩy cánh lên.'],
  },
  {
    id: 'noseGear', group: 'Càng đáp', name: 'Càng mũi', english: 'nose gear',
    brief: 'Đỡ phần mũi và bẻ lái khi máy bay lăn bánh dưới đất.',
    detail: ['Càng mũi chỉ gánh một phần nhỏ khối lượng. Phần lớn dồn lên hai càng chính nằm gần trọng tâm.'],
  },
  {
    id: 'mainGear', group: 'Càng đáp', name: 'Càng chính', english: 'main gear',
    brief: 'Hai cụm bánh gánh gần hết sức nặng, chịu cú chạm đất và chứa phanh.',
    detail: ['Đoạn sáng bóng là pít-tông của bộ giảm xóc dầu và khí. Khi chạm đất nó lún xuống, ép dầu qua lỗ nhỏ để tiêu tán năng lượng.', 'Thanh chữ V ở giữa giữ cho cụm bánh không xoay quanh trụ.'],
  },
  {
    id: 'person', group: 'So kích thước', name: 'Người cao 1,7 m', english: 'scale figure',
    brief: 'Đứng đây để bạn hình dung máy bay to cỡ nào. Miệng quạt động cơ rộng ngang chiều cao người này.',
    detail: ['Đỉnh cánh đuôi cao 11,76 m, bằng gần bảy người chồng lên nhau. Từ mũi tới đuôi dài 37,57 m, bằng khoảng 22 người nằm nối tiếp.'],
  },
]
