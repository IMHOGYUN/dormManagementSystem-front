import type {ReactNode} from "react"
import {format, parseISO} from "date-fns"
import {ko} from "date-fns/locale"
import type {FridgeWarning} from "@/lib/interfaces"
import {cn} from "@/lib/utils"

// 표의 한 행: 날짜·메모 기록이 있는 신규 경고 또는 숫자만 있는 기존 경고
export type WarningRowTarget = {kind: "record"; warning: FridgeWarning} | {kind: "legacy"; row: number}

export const formatWarningDate = (date: string) => {
  try {
    return format(parseISO(date), "yyyy.MM.dd (EEE)", {locale: ko})
  } catch {
    return date
  }
}

interface Props {
  warningCount: number
  legacyWarningCount: number
  warnings: FridgeWarning[]
  // 행 끝에 둘 동작(예: 삭제 버튼). 없으면 읽기 전용 표로 표시한다.
  renderAction?: (target: WarningRowTarget, number: number) => ReactNode
  isHighlighted?: (target: WarningRowTarget) => boolean
}

// 경고 내역 표: 기존 경고("미상")를 먼저, 신규 경고를 날짜순으로 보여 준다.
export default function FridgeWarningTable({
  warningCount,
  legacyWarningCount,
  warnings,
  renderAction,
  isHighlighted,
}: Props) {
  // 같은 날짜는 먼저 등록한 경고(ID가 작은 경고)를 앞에 둔다.
  const entries = [...warnings].sort((a, b) => a.warningDate.localeCompare(b.warningDate) || a.id - b.id)
  const columns = renderAction ? 4 : 3

  const actionCell = (target: WarningRowTarget, number: number) =>
    renderAction && <td className="px-1 py-1 text-center">{renderAction(target, number)}</td>

  return (
    <div className="overflow-hidden rounded-lg border">
      <table className="w-full table-fixed text-sm">
        <thead className="bg-muted/50 text-xs text-muted-foreground">
          <tr>
            <th className="w-10 px-2 py-2 text-center font-medium">#</th>
            <th className="w-[7.5rem] px-2 py-2 text-left font-medium">날짜</th>
            <th className="px-2 py-2 text-left font-medium">메모</th>
            {renderAction && <th className="w-10 px-1 py-2"><span className="sr-only">동작</span></th>}
          </tr>
        </thead>
        <tbody>
          {Array.from({length: legacyWarningCount}, (_, row) => {
            const target: WarningRowTarget = {kind: "legacy", row}
            return (
              <tr key={`legacy-${row}`} className={cn("border-t", isHighlighted?.(target) && "bg-red-50")}>
                <td className="px-2 py-2 text-center text-muted-foreground">{row + 1}</td>
                <td className="whitespace-nowrap px-2 py-2 text-muted-foreground">미상</td>
                <td className="px-2 py-2 text-muted-foreground">-</td>
                {actionCell(target, row + 1)}
              </tr>
            )
          })}
          {entries.map((warning, position) => {
            const target: WarningRowTarget = {kind: "record", warning}
            const number = legacyWarningCount + position + 1
            return (
              <tr key={warning.id} className={cn("border-t align-top", isHighlighted?.(target) && "bg-red-50")}>
                <td className="px-2 py-2 text-center text-muted-foreground">{number}</td>
                <td className="whitespace-nowrap px-2 py-2">
                  <time dateTime={warning.warningDate}>{formatWarningDate(warning.warningDate)}</time>
                </td>
                <td className={cn("whitespace-pre-wrap break-words px-2 py-2", !warning.memo && "text-muted-foreground")}>
                  {warning.memo || "-"}
                </td>
                {actionCell(target, number)}
              </tr>
            )
          })}
          {warningCount === 0 && (
            <tr className="border-t">
              <td colSpan={columns} className="px-2 py-6 text-center text-muted-foreground">경고 내역이 없습니다.</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}
