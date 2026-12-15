import {Button} from "@/components/ui/button"
import {PAYMENT_TYPES, PAYMENT_TYPE_LABELS, type PaymentType} from "@/lib/payment-types"

interface PaymentTypeButtonsProps {
  value: PaymentType
  onChange: (type: PaymentType) => void
}

export function PaymentTypeButtons({value, onChange}: PaymentTypeButtonsProps) {
  return (
    <div className="grid grid-cols-3 gap-2" role="group" aria-label="납부 유형">
      {PAYMENT_TYPES.map((type) => (
        <Button
          key={type}
          type="button"
          className="px-1"
          variant={value === type ? "default" : "outline"}
          aria-pressed={value === type}
          onClick={() => onChange(type)}
        >
          {PAYMENT_TYPE_LABELS[type]}
        </Button>
      ))}
    </div>
  )
}
