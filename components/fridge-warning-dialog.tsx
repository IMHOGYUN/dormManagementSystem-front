"use client"

import {useState, type FormEvent} from "react"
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
import {handleSuccess} from "@/lib/utils"

const titles = {increase: "경고 추가", history: "경고 내역"}
export type WarningAction = keyof typeof titles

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
  const entries = member.warnings
  const missing = member.warningCount - entries.length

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
            {member.name} ({member.studentId}) · 누적 경고 {member.warningCount}회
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
            <div className="space-y-2 text-sm">
              {entries.map((entry, index) => (
                <div key={index} className="rounded-lg border p-3">
                  <time className="font-medium" dateTime={entry.warningDate}>{entry.warningDate}</time>
                  <p className="mt-1 whitespace-pre-wrap break-words text-muted-foreground">{entry.memo || "메모 없음"}</p>
                </div>
              ))}
              {missing > 0 && <p className="text-muted-foreground">날짜와 메모가 없는 이전 경고 {missing}건</p>}
            </div>
          )}
          {((adding && member.warningCount + 1 >= FRIDGE_WARNING_LIMIT) ||
            (history && member.warningCount >= FRIDGE_WARNING_LIMIT)) && (
            <p className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0"/>
              경고가 {FRIDGE_WARNING_LIMIT}회 이상 누적되면 냉장고 신청과 연장이 제한됩니다.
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
