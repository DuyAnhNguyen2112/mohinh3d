import type { Object3D, Vector3 } from 'three'
import type { Confidence, Fact, Source } from './facts'

export type Params = Record<string, number>

export interface ParamDef {
  id: string
  label: string
  unit: string
  min: number
  max: number
  step: number
  initial: number
  help: string
  /** Các mốc có tên trên thanh kéo, ví dụ "Không tải". */
  marks?: { value: number; label: string }[]
}

export interface ReadoutDef<S> {
  id: string
  label: string
  unit: string
  digits: number
  confidence: Confidence
  value(state: S): number
}

export interface PartInfo {
  id: string
  /** Tên nhóm trong danh sách bộ phận. */
  group: string
  name: string
  /** Thuật ngữ tiếng Anh. */
  english: string
  /** Một câu thật ngắn, hiện ngay dưới tên khi trỏ chuột vào bộ phận. */
  hint: string
  /** Một hai câu cho người mới. */
  brief: string
  /** Phần đọc thêm: cơ chế, công thức. */
  detail: string[]
}

/** Góc nhìn đẹp nhất của một bộ phận khi chọn từ danh sách, cũng là chỗ nhãn chỉ vào. */
export interface Anchor {
  at: Vector3
  /** Hướng từ bộ phận về phía máy quay. Nhãn ẩn đi khi nhìn từ phía ngược lại. */
  from: Vector3
  /** Bề ngang vùng cần thấy khi bay tới xem, tính bằng mét. */
  size: number
}

/** Phần nhìn thấy được của máy. Chỉ đọc trạng thái, không tự tính toán. */
export interface MachineView<S> {
  root: Object3D
  /** Đồ xung quanh như vạch sơn sàn: không bấm được và không tính vào kích thước máy. */
  scenery?: Object3D
  update(state: S, dt: number): void
  /** Theo tọa độ của root. Bộ phận có nhiều chiếc thì có nhiều điểm. */
  anchors: Record<string, Anchor[]>
}

/** Dùng cú pháp phương thức để Machine<S cụ thể> gán được vào Machine<unknown> trong giao diện. */
export interface Machine<S = unknown> {
  id: string
  name: string
  summary: string
  params: ParamDef[]
  readouts: ReadoutDef<S>[]
  parts: PartInfo[]
  facts: Record<string, Fact>
  sources: Record<string, Source>
  /** Điều cần nói thẳng với người xem về giới hạn của mô phỏng. */
  caveats: string[]
  initialState(params: Params): S
  /** Hàm thuần: cùng đầu vào thì cùng kết quả. */
  step(state: S, params: Params, dt: number): S
  build(): MachineView<S>
  camera: { position: [number, number, number]; target: [number, number, number]; min: number; max: number; floor: number; /** Cạnh tấm bê tông trên sàn, làm thước đo bằng mắt. */ slab: number }
}

export const initialParams = (defs: ParamDef[]): Params =>
  Object.fromEntries(defs.map((d) => [d.id, d.initial]))
