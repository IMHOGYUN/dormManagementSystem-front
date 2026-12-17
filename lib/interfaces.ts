import type {PaymentType} from "./payment-types"

export interface Round {
  id: number
  name: string
  startDate: string
  endDate: string
  password: string
}

export interface Building {
  id: number
  name: string
  type: "ALL" | "REFRIGERATOR" | "FREEZER" | "COMBINED"
  fridgeSlots: number
  freezerSlots: number
  integratedSlots: number
  fridgeUsage?: number
  freezerUsage?: number
  integratedUsage?: number
}

export interface DashboardData {
  totalPayers: number
  buildings: Building[]
}

export interface RoundDashboardData {
  totalUsers: number
  medicineUsers: number
  usageByBuilding: Record<string, Record<string, number>>
}

export interface StudentInfo {
  name: string
  // 일반 납부 상태: 약품 대상자 등록은 포함하지 않는다.
  isPaid: "PAID" | "REFUNDED" | "NONE"
  // 납부 관리에서 MEDICINE 유형으로 등록된 약품 대상자 여부
  medicineEligible: boolean
  isAgreed: boolean
  building: string
  roomNumber: string
  warningCount: number
  // 신청 제한 안내에 함께 보여 줄 경고 내역
  legacyWarningCount: number
  warnings: FridgeWarning[]
}

export interface FridgeApplication {
  id: number
  roundId: number
  type: "REFRIGERATOR" | "FREEZER" | "COMBINED"
  // 약품 여부는 회차별 신청 단위로 저장된다.
  medicine: boolean
  round?: Round
  roundName?: string
  appliedAt?: string
}

export interface AdminRole {
  key: string
  title: string
}

export interface Administrator {
  id: number
  name: string
  email: string
  role: AdminRole["key"] // 내부적으로는 key 값을 사용
  createdAt?: string
  creationDate?: string
}

export const FRIDGE_WARNING_LIMIT = 3

export interface FridgeWarning {
  // 삭제 API에 넘길 경고 ID
  id: number
  warningDate: string
  memo: string
}

export interface FridgeWarningStatus {
  // 전체 경고 수 (기존 숫자 경고 + 신규 기록 경고)
  warningCount: number
  // 날짜·메모 기록이 없는 기존 경고 수
  legacyWarningCount: number
  // 최근에 등록한 순서
  warnings: FridgeWarning[]
}

export interface Member extends FridgeWarningStatus {
  id: number
  studentId: string
  name: string
  phone: string
  buildingName: string
  roomNumber: string
  paymentStatus?: string
}

export interface GroupedApplication {
  member: Member
  applications: Record<number, FridgeApplication | null>
  rounds: Round[]
}

export interface Consent {
  id: number
  dateTime: string
  studentId: string
  name: string
  phoneNumber: string
  buildingName: string
  roomNumber: string
  agreed: boolean
}

export interface FridgeApplicationResponse extends Member {
  fridgeApplications: FridgeApplication[]
}

export interface Business {
  id: number
  name: string
}

export interface BusinessParticipation {
  id: number
  businessId: number
}

export interface Payer {
  id: number
  name: string
  amount: number
  date: string | null
  status: "PAID" | "REFUNDED"
  type: PaymentType
  businessParticipations?: BusinessParticipation[]
}
