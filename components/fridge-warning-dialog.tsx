"use client"

import {useState, type FormEvent} from "react"
import {format, parseISO} from "date-fns"
import {ko} from "date-fns/locale"
import {formatInTimeZone} from "date-fns-tz"
import {AlertTriangle} from "lucide-react"
import {Button} from "@/components/ui/button"
import {Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle} from "@/components/ui/dialog"
import {Input} from "@/components/ui/input"
import {Label} from "@/components/ui/label"
import {Textarea} from "@/components/ui/textarea"
import {post} from "@/lib/api-client"
import {API_PATHS} from "@/lib/api-config"
import {FRIDGE_WARNING_LIMIT, type FridgeWarningStatus, type Member} from "@/lib/interfaces"
import {cn, handleSuccess} from "@/lib/utils"

const titles = {increase: "경고 추가", history: "경고 내역"}
export type WarningAction = keyof typeof titles

const formatWarningDate = (date: string) => {
  try {
    return format(parseISO(date), "yyyy.MM.dd (EEE)", {locale: ko})
  } catch {
    return date
  }
}

interface Props {
  member: Member
  action: WarningAction
  onClose: () => void
  onSaved: (status: FridgeWarningStatus) => void
}

export default function FridgeWarningDialog({member, action, onClose, onSaved}: Props) {
  const [warningDate, setWarningDate] = useState(() => formatInTimeZone(new Date(), "Asia/Seoul", "yyyy-MM-dd"))
  const [memo, setMemo] = useState("")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const adding = action === "increase"
  const history = action === "history"
  // 날짜순으로 보여 주고, 기록이 없는 이전 경고 다음부터 순번을 매긴다.
  const entries = [...member.warnings].sort((a, b) => a.warningDate.localeCompare(b.warningDate))
  const missing = Math.max(member.warningCount - entries.length, 0)
  // 경고를 추가하면 한도에 도달하거나, 이미 한도에 도달한 경우 신청 제한을 안내한다.
  const limitReached = (adding ? member.warningCount + 1 : member.warningCount) >= FRIDGE_WARNING_LIMIT

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving || history) return

    setSaving(true)
    setError("")
    try {
      const status = await post<FridgeWarningStatus>(
        `${API_PATHS.FRIDGE}/${member.id}/warningCount/${action}`,
        {warningDate, memo: memo.trim()},
      )
      onSaved(status)
      handleSuccess(`${member.name}님의 경고가 ${status.warningCount}회로 변경되었습니다.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : "경고를 변경하지 못했습니다. 다시 시도해주세요.")
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose() }}>
      <DialogContent className="top-1/2 max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{titles[action]}</DialogTitle>
          <DialogDescription>
            {member.studentId} {member.name}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="min-w-0 space-y-4">
          {adding ? (
            <>
              <div className="space-y-2">
                <Label htmlFor="warning-date">경고 날짜</Label>
                <Input
                  id="warning-date"
                  type="date"
                  required
                  value={warningDate}
                  onChange={(event) => setWarningDate(event.target.value)}
                  disabled={saving}
                />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="warning-memo">경고 메모 <span className="text-muted-foreground">(선택)</span></Label>
                  <span className="text-xs text-muted-foreground">{memo.length}/500</span>
                </div>
                <Textarea
                  id="warning-memo"
                  placeholder="경고 사유를 입력하세요"
                  rows={3}
                  maxLength={500}
                  value={memo}
                  onChange={(event) => setMemo(event.target.value)}
                  disabled={saving}
                />
              </div>
            </>
          ) : (
            <div className="overflow-hidden rounded-lg border">
              <table className="w-full table-fixed text-sm">
                <thead className="bg-muted/50 text-xs text-muted-foreground">
                  <tr>
                    <th className="w-10 px-2 py-2 text-center font-medium">#</th>
                    <th className="w-[7.5rem] px-2 py-2 text-left font-medium">날짜</th>
                    <th className="px-2 py-2 text-left font-medium">메모</th>
                  </tr>
                </thead>
                <tbody>
                  {Array.from({length: missing}, (_, index) => (
                    <tr key={`missing-${index}`} className="border-t">
                      <td className="px-2 py-2 text-center text-muted-foreground">{index + 1}</td>
                      <td className="whitespace-nowrap px-2 py-2 text-muted-foreground">미상</td>
                      <td className="px-2 py-2 text-muted-foreground">-</td>
                    </tr>
                  ))}
                  {entries.map((entry, index) => (
                    <tr key={index} className="border-t align-top">
                      <td className="px-2 py-2 text-center text-muted-foreground">{missing + index + 1}</td>
                      <td className="whitespace-nowrap px-2 py-2">
                        <time dateTime={entry.warningDate}>{formatWarningDate(entry.warningDate)}</time>
                      </td>
                      <td
                        className={cn(
                          "whitespace-pre-wrap break-words px-2 py-2",
                          !entry.memo && "text-muted-foreground",
                        )}
                      >
                        {entry.memo || "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {limitReached && (
            <p className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0"/>
              경고가 {FRIDGE_WARNING_LIMIT}회 이상 누적되면 냉장고 신청이 제한됩니다.
            </p>
          )}
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <DialogFooter className="gap-2 sm:space-x-0">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              {history ? "닫기" : "취소"}
            </Button>
            {!history && (
              <Button
                type="submit"
                disabled={saving || !warningDate}
              >
                {saving ? "저장 중..." : titles[action]}
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
