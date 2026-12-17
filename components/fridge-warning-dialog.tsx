"use client"

import {useState, type FormEvent} from "react"
import {format, parseISO} from "date-fns"
import {ko} from "date-fns/locale"
import {formatInTimeZone} from "date-fns-tz"
import {AlertTriangle, Trash2} from "lucide-react"
import {Button} from "@/components/ui/button"
import {Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle} from "@/components/ui/dialog"
import {Input} from "@/components/ui/input"
import {Label} from "@/components/ui/label"
import {Textarea} from "@/components/ui/textarea"
import {ApiError, del, post} from "@/lib/api-client"
import {API_PATHS} from "@/lib/api-config"
import {FRIDGE_WARNING_LIMIT, type FridgeWarning, type FridgeWarningStatus, type Member} from "@/lib/interfaces"
import {cn, handleSuccess} from "@/lib/utils"

const titles = {increase: "경고 추가", history: "경고 내역"}
export type WarningAction = keyof typeof titles

// 삭제 대상: 날짜·메모 기록이 있는 신규 경고 또는 숫자만 있는 기존 경고
type DeleteTarget = {kind: "record"; warning: FridgeWarning} | {kind: "legacy"; row: number}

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
  // 경고 추가가 끝났을 때: 부모가 상태를 반영하고 다이얼로그를 닫는다.
  onSaved: (status: FridgeWarningStatus) => void
  // 경고를 삭제했을 때: 다이얼로그는 열어 둔 채 상태만 반영한다.
  onChanged: (status: FridgeWarningStatus) => void
  // 다른 관리자가 먼저 변경한 경우 목록을 다시 불러온다.
  onReload: () => Promise<void>
}

export default function FridgeWarningDialog({member, action, onClose, onSaved, onChanged, onReload}: Props) {
  const [warningDate, setWarningDate] = useState(() => formatInTimeZone(new Date(), "Asia/Seoul", "yyyy-MM-dd"))
  const [memo, setMemo] = useState("")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null)
  const adding = action === "increase"
  const history = action === "history"
  // 날짜순으로 보여 주고, 같은 날짜는 먼저 등록한 경고(ID가 작은 경고)를 앞에 둔다.
  const entries = [...member.warnings].sort(
    (a, b) => a.warningDate.localeCompare(b.warningDate) || a.id - b.id,
  )
  const legacyCount = member.legacyWarningCount
  // 경고를 추가하면 한도에 도달하거나, 이미 한도에 도달한 경우 신청 제한을 안내한다.
  const limitReached = (adding ? member.warningCount + 1 : member.warningCount) >= FRIDGE_WARNING_LIMIT

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving || history) return

    setSaving(true)
    setError("")
    try {
      const status = await post<FridgeWarningStatus>(
        API_PATHS.FRIDGE_WARNING_INCREASE(member.id),
        {warningDate, memo: memo.trim()},
      )
      onSaved(status)
      handleSuccess(`${member.name}님의 경고가 ${status.warningCount}회로 변경되었습니다.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : "경고를 변경하지 못했습니다. 다시 시도해주세요.")
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget || saving) return

    setSaving(true)
    setError("")
    try {
      const status = deleteTarget.kind === "record"
        ? await del<FridgeWarningStatus>(API_PATHS.FRIDGE_WARNING(member.id, deleteTarget.warning.id))
        : await del<FridgeWarningStatus>(API_PATHS.FRIDGE_LEGACY_WARNING(member.id))
      setDeleteTarget(null)
      onChanged(status)
      handleSuccess(`${member.name}님의 경고가 ${status.warningCount}회로 변경되었습니다.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : "경고를 삭제하지 못했습니다. 다시 시도해주세요.")
      // 이미 삭제된 경고(404)나 남은 기존 경고가 없는 경우(409): 다른 관리자가 먼저 변경했으므로 최신 내역을 다시 불러온다.
      if (err instanceof ApiError && (err.status === 404 || err.status === 409)) {
        setDeleteTarget(null)
        await onReload()
      }
    } finally {
      setSaving(false)
    }
  }

  const isTarget = (target: DeleteTarget) =>
    deleteTarget?.kind === target.kind &&
    (target.kind === "record"
      ? deleteTarget.kind === "record" && deleteTarget.warning.id === target.warning.id
      : deleteTarget.kind === "legacy" && deleteTarget.row === target.row)

  const deleteButton = (target: DeleteTarget, label: string) => (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="h-7 w-7 text-muted-foreground hover:text-red-600"
      aria-label={label}
      disabled={saving}
      onClick={() => {
        setError("")
        setDeleteTarget(target)
      }}
    >
      <Trash2 className="h-3.5 w-3.5"/>
    </Button>
  )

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
                    <th className="w-10 px-1 py-2"><span className="sr-only">삭제</span></th>
                  </tr>
                </thead>
                <tbody>
                  {Array.from({length: legacyCount}, (_, row) => {
                    const target: DeleteTarget = {kind: "legacy", row}
                    return (
                      <tr key={`legacy-${row}`} className={cn("border-t", isTarget(target) && "bg-red-50")}>
                        <td className="px-2 py-2 text-center text-muted-foreground">{row + 1}</td>
                        <td className="whitespace-nowrap px-2 py-2 text-muted-foreground">미상</td>
                        <td className="px-2 py-2 text-muted-foreground">-</td>
                        <td className="px-1 py-1 text-center">{deleteButton(target, `${row + 1}번째 경고 삭제`)}</td>
                      </tr>
                    )
                  })}
                  {entries.map((warning, position) => {
                    const target: DeleteTarget = {kind: "record", warning}
                    const number = legacyCount + position + 1
                    return (
                      <tr key={warning.id} className={cn("border-t align-top", isTarget(target) && "bg-red-50")}>
                        <td className="px-2 py-2 text-center text-muted-foreground">{number}</td>
                        <td className="whitespace-nowrap px-2 py-2">
                          <time dateTime={warning.warningDate}>{formatWarningDate(warning.warningDate)}</time>
                        </td>
                        <td
                          className={cn(
                            "whitespace-pre-wrap break-words px-2 py-2",
                            !warning.memo && "text-muted-foreground",
                          )}
                        >
                          {warning.memo || "-"}
                        </td>
                        <td className="px-1 py-1 text-center">{deleteButton(target, `${number}번째 경고 삭제`)}</td>
                      </tr>
                    )
                  })}
                  {member.warningCount === 0 && (
                    <tr className="border-t">
                      <td colSpan={4} className="px-2 py-6 text-center text-muted-foreground">경고 내역이 없습니다.</td>
                    </tr>
                  )}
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
          {deleteTarget ? (
            // 삭제 전에 대상을 보여 주고 한 번 더 확인한다.
            <div className="space-y-3 rounded-lg border border-red-200 p-3">
              <p className="text-sm">
                {deleteTarget.kind === "record"
                  ? `${formatWarningDate(deleteTarget.warning.warningDate)} 경고를 삭제합니다.`
                  : "날짜 기록이 없는 기존 경고 1회를 삭제합니다."}
              </p>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setDeleteTarget(null)} disabled={saving}>
                  취소
                </Button>
                <Button type="button" variant="destructive" size="sm" onClick={handleDelete} disabled={saving}>
                  {saving ? "삭제 중..." : "삭제"}
                </Button>
              </div>
            </div>
          ) : (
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
          )}
        </form>
      </DialogContent>
    </Dialog>
  )
}
