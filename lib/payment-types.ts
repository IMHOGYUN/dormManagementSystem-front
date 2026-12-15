export const PAYMENT_TYPE_LABELS = {
  BANK_TRANSFER: "계좌이체",
  ON_SITE: "현장납부",
  MEDICINE: "약품",
} as const

export type PaymentType = keyof typeof PAYMENT_TYPE_LABELS
export const PAYMENT_TYPES = Object.keys(PAYMENT_TYPE_LABELS) as PaymentType[]
