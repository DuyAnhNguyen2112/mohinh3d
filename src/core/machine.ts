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
  name: string
  /** Thuật ngữ tiếng Anh. */
  english: string
  /** Một hai câu cho người mới. */
  brief: string
  /** Phần đọc thêm: cơ chế, công thức. */
  detail: string[]
}

/** Phần nhìn thấy được của máy. Chỉ đọc trạng thái, không tự tính toán. */
export interface MachineView<S> {
  root: Object3D
  update(state: S, dt: number): void
  /** Điểm gắn nhãn của từng bộ phận, theo tọa độ của root. */
  anchors: Record<string, Vector3>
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
  camera: { position: [number, number, number]; target: [number, number, number]; min: number; max: number; floor: number }
}

export const initialParams = (defs: ParamDef[]): Params =>
  Object.fromEntries(defs.map((d) => [d.id, d.initial]))
