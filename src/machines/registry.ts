import { type ComponentType, lazy } from 'react'
import type { Machine } from '../core/machine'

export interface MachineEntry {
  id: string
  name: string
  note: string
  /** Chưa có thì máy chỉ hiện tên trong danh sách. */
  load?: () => Promise<Machine>
  /** Trang riêng của máy. Không có thì dùng `MachinePage` chung. */
  page?: ComponentType
}

export const MACHINES: MachineEntry[] = [
  {
    id: 'may-bay', name: 'Máy bay', note: 'Tháo rời, thử hầm gió, bay thử',
    load: () => import('./airliner').then((m) => m.airliner),
    page: lazy(() => import('./airliner/show/AirlinerPage')),
  },
  { id: 'o-to', name: 'Ô tô', note: 'Chưa có' },
  { id: 'xe-may', name: 'Xe máy', note: 'Chưa có' },
  { id: 'tau-hoa', name: 'Tàu hỏa', note: 'Chưa có' },
  { id: 'may-xuc', name: 'Máy xúc', note: 'Chưa có' },
  { id: 'ten-lua', name: 'Tên lửa', note: 'Chưa có' },
  { id: 'tau-vu-tru', name: 'Tàu vũ trụ', note: 'Chưa có' },
]
