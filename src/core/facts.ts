/** Mức tin cậy của một con số. Giao diện luôn hiện nhãn này cạnh số liệu. */
export type Confidence = 'verified' | 'estimated' | 'assumed'

export const CONFIDENCE_LABEL: Record<Confidence, string> = {
  verified: 'Đã xác minh',
  estimated: 'Ước tính',
  assumed: 'Giả định',
}

export interface Source {
  title: string
  publisher: string
  /** Ngày hoặc phiên bản ghi trên tài liệu, nếu có. */
  issued?: string
  url: string
  /** Ngày tra cứu, dạng YYYY-MM-DD. */
  accessed: string
}

export interface Fact {
  value: number
  unit: string
  confidence: Confidence
  /** Bắt buộc khi confidence là "verified". */
  source?: string
  note?: string
}
