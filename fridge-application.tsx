"use client"

import type React from "react"
import {useEffect, useRef, useState} from "react"
import {Button} from "@/components/ui/button"
import {Input} from "@/components/ui/input"
import {Label} from "@/components/ui/label"
import {Card, CardContent, CardFooter} from "@/components/ui/card"
import {Alert, AlertDescription} from "@/components/ui/alert"
import {AlertCircle, CheckCircle, Loader2} from "lucide-react"
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from "@/components/ui/select"
import {Checkbox} from "@/components/ui/checkbox"
import FridgeWarningTable from "@/components/fridge-warning-table"
import {API_PATHS} from "@/lib/api-config"
import {FRIDGE_WARNING_LIMIT, type Building, type DashboardData, type FridgeApplication, type Round, type StudentInfo} from "@/lib/interfaces"
import {
  getAgreementStatusColor,
  getAgreementStatusText,
  getPaymentStatusColor,
  getPaymentStatusText,
  getSlotStatusColor,
  validateStudentId,
} from "@/lib/utils"
import {get, post} from "@/lib/api-client"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

// 컴포넌트 내부 상태 추가
export default function RefrigeratorApplication() {
  const [studentId, setStudentId] = useState("")
  const [lastSearchedId, setLastSearchedId] = useState("") // 마지막으로 검색한 학번 저장
  const [displayedStudentId, setDisplayedStudentId] = useState("")
  const [userData, setUserData] = useState<StudentInfo | null>(null)
  const warningLimitReached = (userData?.warningCount ?? 0) >= FRIDGE_WARNING_LIMIT
  // 일반 납부자이거나 약품 대상자이면 신청할 수 있다.
  const canApply = !!userData && (userData.isPaid === "PAID" || userData.medicineEligible)
  // 일반 납부 없이 약품 대상자로만 등록된 학생은 약품 보관으로만 신청할 수 있다.
  const isMedicineOnly = !!userData && userData.isPaid !== "PAID" && userData.medicineEligible
  const [medicine, setMedicine] = useState(false)
  const isPaymentExempt = !!userData && userData.isPaid === "NONE" && userData.medicineEligible
  const [applicationType, setApplicationType] = useState<string | null>(null)
  const [isSubmitted, setIsSubmitted] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submittedType, setSubmittedType] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false) // 제출 중 상태 추가

  const [inputRef] = useState(useRef<HTMLInputElement>(null))

  // 학번 유효성 검사를 위한 상태 변수 추가
  const [studentIdError, setStudentIdError] = useState<string | null>(null)

  // 신청 현황 상태 추가
  const [applications, setApplications] = useState<FridgeApplication[]>([])

  // 회차 관련 상태 추가
  const [rounds, setRounds] = useState<Round[]>([])
  const [selectedRound, setSelectedRound] = useState<Round | null>(null)
  const [isLoadingRounds, setIsLoadingRounds] = useState(false)
  const [preserveSelectedRound, setPreserveSelectedRound] = useState(false) // 회차 선택 유지 플래그

  // 성공 메시지에 표시할 회차 정보를 별도로 관리
  const [submittedRound, setSubmittedRound] = useState<Round | null>(null)

  // 건물 슬롯 정보 상태 추가
  const [buildingData, setBuildingData] = useState<Building | null>(null)
  const [userBuildingId, setUserBuildingId] = useState<number | null>(null)
  const [dashboardData, setDashboardData] = useState<Building[]>([]) // 대시보드 데이터 추가

  // 신청 유형 상태 추가
  const [fridgeType, setFridgeType] = useState<string | null>(null)

  // 마감 팝업 관련 상태 추가
  const [showClosedDialog, setShowClosedDialog] = useState(false)
  const [closedDialogType, setClosedDialogType] = useState<string>("")

  // 이미 신청한 회차 ID 목록 생성
  const appliedRoundIds = applications.filter((app) => app.round?.id).map((app) => app.round!.id)

  // 회차가 이미 신청되었는지 확인하는 함수
  const isRoundApplied = (roundId: number) => {
    return appliedRoundIds.includes(roundId)
  }

  // 이미 신청한 회차인지 확인하는 상태
  const isSelectedRoundApplied = selectedRound ? isRoundApplied(selectedRound.id) : false

  // 동명이인 처리를 위한 상태 추가
  const [candidateIds, setCandidateIds] = useState<string[]>([])
  const [showCandidateDialog, setShowCandidateDialog] = useState(false)

  // 신규 기능 알림 상태 추가
  const [showNewFeatureAlert, setShowNewFeatureAlert] = useState(true)

  useEffect(() => {
    const isDismissed = localStorage.getItem("fridgeAppNameSearchDismissed")// 알림 종료 날짜 설정 (2025년 11월 28일 자정 이후 자동 종료)
    const endDate = new Date("2025-11-29T00:00:00")
    const today = new Date()
    if (isDismissed || today >= endDate) {
      setShowNewFeatureAlert(false)
    }
  }, [])

  // 대시보드 데이터 가져오기 함수
  const fetchDashboardData = async () => {
    try {
      const response = await get<DashboardData>(API_PATHS.DASHBOARD)

      if (response && response.buildings) {
        setDashboardData(response.buildings)
      } else {
        console.error("대시보드 데이터 조회 실패")
      }
    } catch (error) {
      console.error("대시보드 데이터 조회 중 오류:", error)
    }
  }

  // 회차 목록 가져오기 함수
  const fetchRounds = async () => {
    setIsLoadingRounds(true)

    try {
      const response = await get<Round[]>(API_PATHS.ROUNDS)

      if (response) {
        // 시작일 기준으로 정렬 (빠른순)
        const sortedRounds = response.sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime())
        setRounds(sortedRounds)

        // 현재 날짜에 속하는 회차 또는 가장 가까운 미래 회차 찾기
        const currentRound = findCurrentOrNextRound(sortedRounds)
        setSelectedRound(currentRound)
      } else {
        console.error("회차 목록을 불러오는데 실패했습니다.")
      }
    } catch (error) {
      console.error("Error fetching rounds:", error)
    } finally {
      setIsLoadingRounds(false)
    }
  }

  // 현재 날짜에 속하는 회차 또는 가장 가까운 미래 회차 찾기
  const findCurrentOrNextRound = (rounds: Round[]): Round | null => {
    if (!rounds.length) return null

    const today = new Date()
    today.setHours(0, 0, 0, 0)

    // 현재 날짜에 속하는 회차 찾기
    const currentRound = rounds.find((round) => {
      const startDate = new Date(round.startDate)
      const endDate = new Date(round.endDate)
      return today >= startDate && today <= endDate
    })

    if (currentRound) return currentRound

    // 가장 가까운 미래 회차 찾기
    const futureRounds = rounds.filter((round) => new Date(round.startDate) > today)
    if (futureRounds.length) {
      return futureRounds.sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime())[0]
    }

    // 미래 회차가 없으면 가장 최근 회차 반환
    return rounds.sort((a, b) => new Date(b.endDate).getTime() - new Date(a.endDate).getTime())[0]
  }

  // ID로 회차 찾기
  const findRoundById = (roundId: number): Round | null => {
    return rounds.find((round) => round.id === roundId) || null
  }

  // 건물 이름으로 건물 ID 찾기
  const getBuildingIdByName = (buildingName: string): number | null => {
    const building = dashboardData.find(
      (b) =>
        b.name === buildingName ||
        b.name.replace("T", "") === buildingName ||
        buildingName.includes(b.name) ||
        b.name.includes(buildingName),
    )
    return building ? (building.id ?? null) : null
  }

  // 회차 선택 시 건물별 이용자 수를 가져오는 함수
  const fetchBuildingUsageByRound = async (roundId: number, buildingId: number): Promise<Building | null> => {

    try {
      const response = await get<any>(API_PATHS.ROUNDS_FRIDGE_APPLICATIONS(roundId))

      // 대시보드 데이터에서 건물 정보 찾기
      const buildingInfo = dashboardData.find((b) => b.id === buildingId)

      if (buildingInfo) {
        let building: Building

        // API 응답이 있는 경우
        if (response && response[buildingId]) {
          const buildingUsage = response[buildingId]

          building = {
            ...buildingInfo,
            fridgeUsage: buildingUsage.REFRIGERATOR || 0,
            freezerUsage: buildingUsage.FREEZER || 0,
            integratedUsage: buildingUsage.COMBINED || 0,
          }
        }
        // API 응답이 없는 경우 (신청 수 0으로 처리)
        else {
          building = {
            ...buildingInfo,
            fridgeUsage: 0,
            freezerUsage: 0,
            integratedUsage: 0,
          }
        }

        setBuildingData(building)
        return building // 최신 데이터 반환
      } else {
        setBuildingData(null)
        return null
      }
    } catch (error) {
      console.error("건물별 이용자 수 조회 중 오류:", error)
      setBuildingData(null)
      return null
    }
  }

  // 마감 여부 확인 함수 - building 파라미터 추가
  const isTypeClosed = (type: string, building: Building | null = buildingData): boolean => {
    if (!building) {
      console.log("isTypeClosed: building 데이터가 없음")
      return false
    }

    switch (type) {
      case "냉장고":
        return (building.fridgeUsage || 0) >= building.fridgeSlots
      case "냉동고":
        return (building.freezerUsage || 0) >= building.freezerSlots
      case "통합형":
        return (building.integratedUsage || 0) >= building.integratedSlots
      default:
        return false
    }
  }

  // 컴포넌트 마운트 시 회차 목록 져오기
  useEffect(() => {
    fetchRounds()
  }, [])

  // 컴포넌트 마운트 시 대시보드 데이터 가져오기
  useEffect(() => {
    fetchDashboardData()
  }, [])

  // 회차 선택 시 건물 슬롯 정보 가져오기
  useEffect(() => {
    if (selectedRound && userBuildingId) {
      fetchBuildingUsageByRound(selectedRound.id, userBuildingId)
    }
  }, [selectedRound, userBuildingId])

  // 회차 신청 유형 가져오기
  const getAppliedType = (roundId: number) => {
    const application = applications.find((app) => app.round?.id === roundId)
    if (!application) return null
    if (application.medicine) return "약품"

    switch (application.type) {
      case "REFRIGERATOR":
        return "냉장"
      case "FREEZER":
        return "냉동"
      case "COMBINED":
        return "통합"
      default:
        return application.type
    }
  }

  // 회차 선택 시 이미 신청된 회차인 경우 해당 유형을 자동으로 선택
  useEffect(() => {
    if (selectedRound && isRoundApplied(selectedRound.id)) {
      const application = applications.find((app) => app.round?.id === selectedRound.id)
      if (application) {
        switch (application.type) {
          case "REFRIGERATOR":
            setApplicationType("냉장고")
            setFridgeType("REFRIGERATOR")
            break
          case "FREEZER":
            setApplicationType("냉동고")
            setFridgeType("FREEZER")
            break
          case "COMBINED":
            setApplicationType("통합형")
            setFridgeType("COMBINED")
            break
        }
      }
    }
  }, [selectedRound, applications])

  // 약품 보관 체크 상태: 약품만 이용 가능하면 고정하고, 아니면 선택한 회차의 기존 신청 값을 따른다.
  useEffect(() => {
    if (!userData?.medicineEligible) {
      setMedicine(false)
      return
    }
    if (userData.isPaid !== "PAID") {
      setMedicine(true)
      return
    }
    const application = selectedRound ? applications.find((app) => app.round?.id === selectedRound.id) : undefined
    setMedicine(application?.medicine ?? false)
  }, [userData, selectedRound, applications])

  // 신청 정보 회차 정보 매핑 - 이제 API에서 이미 round 객체를 제공하므로 단순화
  const mapApplicationsWithRounds = (apps: FridgeApplication[]): FridgeApplication[] => {
    return apps.map((app) => {
      // round가 없는 경우 (이전 버전 호환성을 위해)
      if (!app.round && app.roundName) {
        // 회차 이름으로 회차 정보 찾기
        const round = rounds.find(
          (r) => r.name && app.roundName && (r.name.includes(app.roundName) || app.roundName.includes(r.name)),
        )

        if (round) {
          return {
            ...app,
            round: round,
          }
        }
      }
      return app
    })
  }

  // handleSearch 함수
  const handleSearch = async () => {
    // 띄어쓰기 제거
    const trimmedStudentId = studentId.replace(/\s/g, "")

    // 1. 이름 검색 로직 (숫자 2로 시작하지 않는 경우)
    if (trimmedStudentId.length > 0 && !trimmedStudentId.startsWith("2")) {
      setIsLoading(true)
      setError(null)

      try {
        // 이름으로 학번 목록 조회
        const ids = await get<string[]>(API_PATHS.FRIDGE_BY_NAME(trimmedStudentId))

        if (!ids || ids.length === 0) {
          const defaultInfo: StudentInfo = {
            name: trimmedStudentId,
            isPaid: "NONE",
            medicineEligible: false,
            isAgreed: false,
            building: "-",
            roomNumber: "-",
            warningCount: 0,
            legacyWarningCount: 0,
            warnings: [],
          }

          setUserData(defaultInfo)
          setDisplayedStudentId("-")
          setIsLoading(false)
          return
        }

        if (ids.length === 1) {
          // 결과가 1명이면 바로 상세 조회 실행
          await fetchStudentDetail(ids[0])
        } else {
          // 결과가 2명 이상이면 선택 팝업 표시
          setCandidateIds(ids)
          setShowCandidateDialog(true)
          setIsLoading(false)
        }
      } catch (error) {
        console.error("이름 검색 실패:", error)
        setError("이름 검색 중 오류가 발생했습니다.")
        setIsLoading(false)
      }
      return
    }

    // 학번 유효성 검사
    if (!validateStudentId(trimmedStudentId)) {
      const isValidLength = trimmedStudentId.length === 9 || trimmedStudentId.length === 10
      const isValidCharacters = /^[0-9a-zA-Z]+$/.test(trimmedStudentId)

      if (!isValidLength) {
        setStudentIdError("학번은 9자 또는 10자여야 합니다.")
      } else if (!isValidCharacters) {
        setStudentIdError("학번은 숫자와 영문자만 포함해야 합니다.")
      } else {
        setStudentIdError("유효하지 않은 학번 형식입니다.")
      }
      return
    }

    // 학번 변경된 경우에만 성공 메시지 초기화
    if (trimmedStudentId !== lastSearchedId) {
      setIsSubmitted(false)
      setSubmittedType(null)
      setSubmittedRound(null) // 성공 메시지의 회차 정보도 초기화
    }

    setLastSearchedId(trimmedStudentId)
    setStudentIdError(null)
    setIsLoading(true)
    setError(null)

    // 상세 정보 조회 호출
    await fetchStudentDetail(trimmedStudentId)
  }

  // 기존 handleSearch 내부의 API 호출 및 상태 설정 로직을 이 함수로 추출
  const fetchStudentDetail = async (targetId: string) => {
    // 학번 변경 시 초기화 로직
    if (targetId !== lastSearchedId) {
      setIsSubmitted(false)
      setSubmittedType(null)
      setSubmittedRound(null)
    }

    // 현재 선택된 회차 ID 저장
    const currentSelectedRoundId = selectedRound?.id

    setLastSearchedId(targetId)
    setStudentIdError(null)
    setIsLoading(true)
    setError(null)

    try {
      const response = await get<any>(API_PATHS.FRIDGE_BY_ID(targetId))

      if (response && response.defaultInfo) {
        // 데이터 구조 검증 및 안전한 매핑
        try {
          const studentInfo: StudentInfo = {
            name: response.defaultInfo.name || "이름 없음",
            isPaid: response.defaultInfo.isPaid || "NONE", // 변경된 값 형식 처리
            medicineEligible: response.defaultInfo.medicineEligible ?? false,
            isAgreed: response.defaultInfo.isAgreed,
            building: response.defaultInfo.building || "건물 정보 없음",
            roomNumber: response.defaultInfo.roomNumber || "호실 정보 없음",
            warningCount: response.defaultInfo.warningCount ?? 0,
            legacyWarningCount: response.defaultInfo.legacyWarningCount ?? 0,
            warnings: response.defaultInfo.warnings ?? [],
          }

          setUserData(studentInfo)
          setDisplayedStudentId(targetId)

          // 건물 ID 설정
          const buildingId = getBuildingIdByName(studentInfo.building)
          setUserBuildingId(buildingId)

          // 신청 현황 데이터가 있으면 설정
          if (response.fridgeApplyInfo && Array.isArray(response.fridgeApplyInfo)) {
            // API 응답에 이미 round 객체가 포함되어 있으므로 매핑이 필요 없음
            setApplications(response.fridgeApplyInfo)

            // 회차 선택 처리
            if (preserveSelectedRound && currentSelectedRoundId) {
              // 이전에 선택한 회차를 유지
              const roundToSelect = findRoundById(currentSelectedRoundId)
              if (roundToSelect) {
                setSelectedRound(roundToSelect)
              } else {
                // 현재 날짜가 속한 회차 찾기
                const currentRound = findCurrentOrNextRound(rounds)
                setSelectedRound(currentRound)
              }
              setPreserveSelectedRound(false) // 플래그 초기화
            } else {
              // 현재 날짜가 속한 회차 찾기
              const currentRound = findCurrentOrNextRound(rounds)
              if (currentRound) {
                setSelectedRound(currentRound)
              }
              // 현재 회차가 없고 신청된 회차가 있으면 첫 번째 신청 회차 선택
              else if (response.fridgeApplyInfo.length > 0 && response.fridgeApplyInfo[0].round) {
                setSelectedRound(response.fridgeApplyInfo[0].round)
              }
            }
          } else {
            setApplications([])

            // 회차 선택 처리
            if (preserveSelectedRound && currentSelectedRoundId) {
              // 이전에 선택한 회차를 유지
              const roundToSelect = findRoundById(currentSelectedRoundId)
              if (roundToSelect) {
                setSelectedRound(roundToSelect)
              } else {
                // 현재 날짜가 속한 회차 찾기
                const currentRound = findCurrentOrNextRound(rounds)
                setSelectedRound(currentRound)
              }
              setPreserveSelectedRound(false) // 플래그 초기화
            } else {
              // 현재 날짜가 속한 회차 찾기
              const currentRound = findCurrentOrNextRound(rounds)
              setSelectedRound(currentRound)
            }
          }
        } catch (parseError) {
          console.error("API 응답 데이터 파싱 오류:", parseError)
          setError("학생 정보 형식이 올바르지 않습니다. 관리자에게 문의하세요.")
          setUserData(null)
          setDisplayedStudentId("")
          setApplications([])
          setUserBuildingId(null)
          setBuildingData(null)
        }
      } else {
        setError("해당 학번의 정보를 찾을 수 없습니다.")
        setUserData(null)
        setDisplayedStudentId("")
        setApplications([])
        setUserBuildingId(null)
        setBuildingData(null)
      }
    } catch (error) {
      console.error("Error fetching student data:", error)
      setError("학생 정보를 불러오는 중 오류가 발생했습니다.")
      setUserData(null)
      setDisplayedStudentId("")
      setUserBuildingId(null)
      setBuildingData(null)
    } finally {
      setIsLoading(false)
    }
  }

  const handleSelectCandidate = async (selectedId: string) => {
    setShowCandidateDialog(false)
    await fetchStudentDetail(selectedId)
  }

  // handleSubmit 함수 수정 - 마감 체크 로직 개선
  const handleSubmit = async (forceSubmit = false) => {
    // 마감 인원 초과 신청도 경고 제한을 우회할 수 없다.
    if (warningLimitReached) return

    if (!userData) {
      setError("납부자 정보를 먼저 조회해주세요.")
      return
    }

    // 일반 납부자 또는 약품 대상자만 신청할 수 있다.
    if (!canApply) {
      setError("납부 상태가 확인되지 않았습니다. 납부 후 신청해주세요.")
      return
    }

    if (!userData.isAgreed) {
      setError("서약서 상태가 확인되지 않았습니다. 서약서 제출 및 동의 후 신청해주세요.")
      return
    }

    if (!applicationType) {
      setError("냉장고 유형을 선택해주세요.")
      return
    }

    if (!selectedRound) {
      setError("회차를 선택해주세요.")
      return
    }

    if (!userBuildingId) {
      setError("건물 정보를 찾을 수 없습니다.")
      return
    }

    setIsSubmitting(true)

    try {
      // 제출 전 실시간으로 마감 체크
      if (!forceSubmit) {
        // 최신 건물 사용량 정보 가져오기
        const latestBuildingData = await fetchBuildingUsageByRound(selectedRound.id, userBuildingId)

        // 최신 데이터로 마감 체크
        const isClosed = isTypeClosed(applicationType, latestBuildingData)

        if (isClosed) {
          setClosedDialogType(applicationType)
          setShowClosedDialog(true)
          setIsSubmitting(false)
          return
        }
      }

      // 약품 대상자가 아니면 약품 보관을 신청하지 않는다.
      const requestMedicine = isMedicineOnly || (userData.medicineEligible && medicine)
      const response = await post<any>(API_PATHS.FRIDGE, {
        roundId: selectedRound.id,
        studentId: displayedStudentId,
        type: fridgeType,
        medicine: requestMedicine,
      })

      if (response) {
        // 성공적인 제출 처리
        setIsSubmitted(true)
        setSubmittedType(requestMedicine ? "약품" : applicationType)
        setSubmittedRound(selectedRound) // 성공 메시지에 표시할 회차 정보 저장
        setError(null)

        // 신청 정보 다시 조회하되, 선택된 회차는 유지
        const trimmedStudentId = displayedStudentId.replace(/\s/g, "")
        setIsLoading(true)

        try {
          const dataResponse = await get<any>(API_PATHS.FRIDGE_BY_ID(trimmedStudentId))

          if (dataResponse && dataResponse.defaultInfo) {
            // 학생 정보 업데이트
            const studentInfo: StudentInfo = {
              name: dataResponse.defaultInfo.name,
              isPaid: dataResponse.defaultInfo.isPaid,
              medicineEligible: dataResponse.defaultInfo.medicineEligible ?? false,
              isAgreed: dataResponse.defaultInfo.isAgreed,
              building: dataResponse.defaultInfo.building,
              roomNumber: dataResponse.defaultInfo.roomNumber,
              warningCount: dataResponse.defaultInfo.warningCount ?? 0,
              legacyWarningCount: dataResponse.defaultInfo.legacyWarningCount ?? 0,
              warnings: dataResponse.defaultInfo.warnings ?? [],
            }
            setUserData(studentInfo)

            // 신청 현황 데이터 업데이트
            if (dataResponse.fridgeApplyInfo && Array.isArray(dataResponse.fridgeApplyInfo)) {
              const mappedApplications = mapApplicationsWithRounds(dataResponse.fridgeApplyInfo)
              setApplications(mappedApplications)
            }
          }
        } catch (error) {
          console.error("Error fetching updated data:", error)
        } finally {
          setIsLoading(false)
        }

        // 선택된 회차 유지 (중요)
        const roundToKeep = rounds.find((r) => r.id === selectedRound.id)
        if (roundToKeep) {
          setSelectedRound(roundToKeep)
        }

        // 제출 후 건물 슬롯 정보 업데이트
        await fetchBuildingUsageByRound(selectedRound.id, userBuildingId)
      } else {
        setError("신청 중 오류가 발생했습니다.")
      }
    } catch (error) {
      console.error("Error submitting application:", error)
      if (error instanceof Error && error.message.includes("경고가 3회 이상 누적")) {
        // 조회 후 다른 관리자가 경고를 추가했다면 최신 횟수를 표시한다.
        setIsSubmitted(false)
        await fetchStudentDetail(displayedStudentId)
      } else if (error instanceof Error && !(error instanceof TypeError)) {
        // 신청 요건 오류처럼 서버가 보낸 메시지를 그대로 보여 준다.
        setError(error.message)
      } else {
        setError("서버 연결 중 오류가 발생했습니다.")
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  // 버튼 비활성화 조건 수정
  const isButtonDisabled =
    !userData || warningLimitReached || !canApply || !userData.isAgreed || !applicationType || isSubmitting

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      handleSearch()
    }
  }

  // 현재 선택된 회차 기준으로 직전에 신청한 회차 찾기
  const getPreviousAppliedRound = () => {
    if (!selectedRound || applications.length === 0) return null

    // 현재 선택된 회차의 시작일
    const currentRoundStartDate = new Date(selectedRound.startDate).getTime()

    // 현재 회차보다 이전에 신청한 회차들 필터링
    const previousApplications = applications.filter(
      (app) => app.round && new Date(app.round.startDate).getTime() < currentRoundStartDate,
    )

    if (previousApplications.length === 0) return null

    // 시작일 기으로 정렬하여 가장 가까운 이전 회차 찾기
    return previousApplications.sort((a, b) => {
      if (!a.round || !b.round) return 0
      return new Date(b.round.startDate).getTime() - new Date(a.round.startDate).getTime()
    })[0]
  }

  // 신청 유형 변경 시
  useEffect(() => {
    switch (applicationType) {
      case "냉장고":
        setFridgeType("REFRIGERATOR")
        break
      case "냉동고":
        setFridgeType("FREEZER")
        break
      case "통합형":
        setFridgeType("COMBINED")
        break
      default:
        setFridgeType(null)
        break
    }
  }, [applicationType])

  return (
    <div className="max-w-3xl mx-auto relative">
      <h2 className="text-2xl font-semibold mb-4 md:block hidden">냉장고 신청/연장</h2>

      {/* ✨ 이름 검색 기능 추가 알림 */}
      {showNewFeatureAlert && (
          <Alert className="mb-4 bg-yellow-50 border-yellow-200 text-yellow-800">
            <AlertDescription className="flex justify-between items-center w-full">
            <span className="flex items-center">
              <span role="img" aria-label="sparkles" className="mr-2">✨</span>
              New! 이제 이름으로 간편하게 조회가 가능합니다!
            </span>
              <Button
                  variant="ghost"
                  size="sm"
                  className="p-0 h-auto text-yellow-800 hover:text-yellow-900"
                  onClick={() => {
                    setShowNewFeatureAlert(false)
                    localStorage.setItem("fridgeAppNameSearchDismissed", "true")
                  }}
              >
                닫기
              </Button>
            </AlertDescription>
          </Alert>
      )}

      {/* 메인 콘텐츠 영역 */}
      <div className="space-y-6">
        <Card>
          <CardContent className="pt-6">
            <div className="flex gap-4">
              <div className="flex-1">
                <Label htmlFor="studentId" className="sr-only">
                  학번
                </Label>
                <Input
                  id="studentId"
                  placeholder="이름 또는 학번을 입력하세요"
                  value={studentId}
                  onChange={(e) => {
                    setStudentId(e.target.value)
                    setStudentIdError(null)
                  }}
                  onKeyDown={handleKeyDown}
                  ref={inputRef}
                  disabled={isLoading}
                  autoComplete="off"
                />
                {studentIdError && <p className="text-sm text-red-500 mt-1">{studentIdError}</p>}
              </div>
              <Button onClick={handleSearch} disabled={isLoading}>
                {isLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin"/>
                    조회 중...
                  </>
                ) : (
                  "조회"
                )}
              </Button>
            </div>
          </CardContent>
        </Card>

        {error && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4"/>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {isSubmitted && (
          <Alert className="bg-green-50 border-green-200 text-green-800">
            <CheckCircle className="h-4 w-4 text-green-600"/>
            <AlertDescription className="flex flex-col">
              <span>
                {userData?.name}님의 {submittedType} 신청이 {submittedRound?.name} 회차에 완료되었습니다.
              </span>
              {submittedRound?.password && (
                <span className="mt-1 font-medium">비밀번호: {submittedRound.password}</span>
              )}
            </AlertDescription>
          </Alert>
        )}

        {userData && (
          <Card>
            <CardContent className="pt-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="text-sm text-gray-500">이름</Label>
                  <p className="font-medium">{userData.name}</p>
                </div>
                <div>
                  <Label className="text-sm text-gray-500">학번</Label>
                  <p className="font-medium">{displayedStudentId}</p>
                </div>
                <div>
                  <Label className="text-sm text-gray-500">납부 상태</Label>
                  {/* 납부하지 않은 약품 대상자는 미납이 아니라 납부 미대상으로 표시한다. */}
                  <p
                    className={`font-medium ${
                      isPaymentExempt ? "text-gray-600" : getPaymentStatusColor(userData.isPaid)
                    }`}
                  >
                    {isPaymentExempt ? "미대상" : getPaymentStatusText(userData.isPaid)}
                    {userData.medicineEligible && (
                      <span className="ml-1 text-sm font-normal text-purple-700">(약품 대상자)</span>
                    )}
                  </p>
                </div>
                <div>
                  <Label className="text-sm text-gray-500">서약서 상태</Label>
                  <p className={`font-medium ${getAgreementStatusColor(userData.isAgreed)}`}>
                    {getAgreementStatusText(userData.isAgreed)}
                  </p>
                </div>
                <div>
                  <Label className="text-sm text-gray-500">건물</Label>
                  <p className="font-medium">{userData.building}</p>
                </div>
                <div>
                  <Label className="text-sm text-gray-500">호실</Label>
                  <p className="font-medium">{userData.roomNumber}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {userData && (
          <Card>
            <CardContent className="pt-6">
              <div className="space-y-6">
                {/* 회차 선택 추가 */}
                <div className="space-y-2">
                  <Label htmlFor="round-select">회차 선택</Label>
                  <Select
                    value={selectedRound?.id?.toString() || ""}
                    onValueChange={(value) => {
                      const round = rounds.find((r) => r.id?.toString() === value)
                      setSelectedRound(round || null)
                    }}
                    disabled={isLoadingRounds}
                  >
                    <SelectTrigger id="round-select" className="w-full pl-3">
                      {isLoadingRounds ? (
                        <div className="flex items-center">
                          <Loader2 className="h-4 w-4 mr-2 animate-spin"/>
                          회차 로딩 중...
                        </div>
                      ) : (
                        <SelectValue placeholder="회차를 선택하세요"/>
                      )}
                    </SelectTrigger>
                    <SelectContent>
                      {rounds.map((round, index) => {
                        const isApplied = isRoundApplied(round.id)
                        const appliedType = getAppliedType(round.id)

                        return (
                          <SelectItem
                            key={round.id ?? index}
                            value={(round.id ?? "").toString()}
                            className={isApplied ? "opacity-70" : ""}
                          >
                            <div>
                              {round.name} ({round.startDate} ~ {round.endDate})
                              {isApplied && (
                                <span className="ml-2 text-blue-600 font-medium">[{appliedType} 신청됨]</span>
                              )}
                            </div>
                          </SelectItem>
                        )
                      })}
                    </SelectContent>
                  </Select>
                </div>

                {/* 가로 탭 형태의 유형 선택으로 변경 */}
                <div className="space-y-2">
                  <div className="flex items-center">
                    <Label className="flex-shrink-0">유형 선택</Label>
                    {(() => {
                      const prevRound = getPreviousAppliedRound()
                      if (prevRound) {
                        const prevType = prevRound.medicine
                          ? "약품"
                          : prevRound.type === "REFRIGERATOR" ? "냉장" : prevRound.type === "FREEZER" ? "냉동" : "통합"
                        return (
                          <div className="text-sm text-gray-600 whitespace-nowrap ml-2">
                            [이전 회차: <span className="font-medium text-blue-600">{prevType}</span>]
                          </div>
                        )
                      }
                      return null
                    })()}
                  </div>
                  <div className="grid grid-cols-3 gap-0 border rounded-md overflow-hidden w-full">
                    <div
                      className={`relative border-r ${applicationType === "냉장고" ? "bg-blue-500 text-white" : ""}`}
                    >
                      <input
                        type="radio"
                        id="type-refrigerator"
                        name="applicationType"
                        value="냉장고"
                        checked={applicationType === "냉장고"}
                        onChange={() => setApplicationType("냉장고")}
                        className="absolute inset-0 opacity-0 cursor-pointer"
                      />
                      <label
                        htmlFor="type-refrigerator"
                        className="flex items-center justify-center p-3 text-center h-full cursor-pointer"
                      >
                        <span className="text-sm font-medium">
                          냉장{" "}
                          {buildingData && (
                            <span
                              className={
                                applicationType === "냉장고"
                                  ? "text-white"
                                  : getSlotStatusColor(
                                    buildingData.fridgeSlots - (buildingData.fridgeUsage || 0),
                                    buildingData.fridgeSlots,
                                  )
                              }
                            >
                              ({buildingData.fridgeSlots - (buildingData.fridgeUsage || 0)}/{buildingData.fridgeSlots})
                            </span>
                          )}
                        </span>
                      </label>
                    </div>
                    <div
                      className={`relative border-r ${applicationType === "냉동고" ? "bg-blue-500 text-white" : ""}`}
                    >
                      <input
                        type="radio"
                        id="type-freezer"
                        name="applicationType"
                        value="냉동고"
                        checked={applicationType === "냉동고"}
                        onChange={() => setApplicationType("냉동고")}
                        className="absolute inset-0 opacity-0 cursor-pointer"
                      />
                      <label
                        htmlFor="type-freezer"
                        className="flex items-center justify-center p-3 text-center h-full cursor-pointer"
                      >
                        <span className="text-sm font-medium">
                          냉동{" "}
                          {buildingData && (
                            <span
                              className={
                                applicationType === "냉동고"
                                  ? "text-white"
                                  : getSlotStatusColor(
                                    buildingData.freezerSlots - (buildingData.freezerUsage || 0),
                                    buildingData.freezerSlots,
                                  )
                              }
                            >
                              ({buildingData.freezerSlots - (buildingData.freezerUsage || 0)}/
                              {buildingData.freezerSlots})
                            </span>
                          )}
                        </span>
                      </label>
                    </div>
                    <div className={`relative ${applicationType === "통합형" ? "bg-blue-500 text-white" : ""}`}>
                      <input
                        type="radio"
                        id="type-combined"
                        name="applicationType"
                        value="통합형"
                        checked={applicationType === "통합형"}
                        onChange={() => setApplicationType("통합형")}
                        className="absolute inset-0 opacity-0 cursor-pointer"
                      />
                      <label
                        htmlFor="type-combined"
                        className="flex items-center justify-center p-3 text-center h-full cursor-pointer"
                      >
                        <span className="text-sm font-medium">
                          통합{" "}
                          {buildingData && (
                            <span
                              className={
                                applicationType === "통합형"
                                  ? "text-white"
                                  : getSlotStatusColor(
                                    buildingData.integratedSlots - (buildingData.integratedUsage || 0),
                                    buildingData.integratedSlots,
                                  )
                              }
                            >
                              ({buildingData.integratedSlots - (buildingData.integratedUsage || 0)}/
                              {buildingData.integratedSlots})
                            </span>
                          )}
                        </span>
                      </label>
                    </div>
                  </div>
                </div>

                {/* 약품 대상자에게만 약품 보관 신청을 보여 준다. */}
                {userData.medicineEligible && (
                  <div className="space-y-2 rounded-md border p-3">
                    <div className="flex items-center gap-2">
                      <Checkbox
                        id="medicine"
                        checked={isMedicineOnly || medicine}
                        disabled={isMedicineOnly}
                        onCheckedChange={(checked) => setMedicine(checked === true)}
                      />
                      <Label htmlFor="medicine" className="cursor-pointer">
                        약품 보관 신청
                      </Label>
                    </div>
                    <p className="text-sm text-gray-600">
                      {isMedicineOnly
                        ? "약품 대상자는 약품 보관으로 신청되며, 잔여석에서 차감되지 않습니다."
                        : "납부를 완료했으므로 일반 신청으로도 약품을 함께 보관할 수 있습니다. 약품 보관으로 신청하려면 선택해주세요."}
                    </p>
                  </div>
                )}
              </div>
            </CardContent>
            <CardFooter className="flex flex-col gap-2">
              {warningLimitReached && (
                <Alert id="warning-limit" variant="destructive" className="bg-red-50">
                  {/* Alert 기본 아이콘 배치는 한 줄 설명에서 위로 치우치므로 flex로 세로 중앙을 맞춘다. */}
                  <AlertDescription className="flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0"/>
                    <span>경고가 {userData.warningCount}회 누적되어 냉장고 신청이 제한됩니다.</span>
                  </AlertDescription>
                </Alert>
              )}
              {warningLimitReached && (
                // 제한 사유를 바로 확인할 수 있도록 경고 내역을 읽기 전용으로 보여 준다.
                <div className="w-full space-y-2">
                  <p className="text-sm font-medium">경고 내역</p>
                  <FridgeWarningTable
                    warningCount={userData.warningCount}
                    legacyWarningCount={userData.legacyWarningCount}
                    warnings={userData.warnings}
                  />
                </div>
              )}
              <Button
                onClick={() => handleSubmit()}
                className="w-full"
                disabled={isButtonDisabled || !selectedRound}
                aria-describedby={warningLimitReached ? "warning-limit" : undefined}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin"/>
                    {isSelectedRoundApplied ? "수정 중..." : "반영 중..."}
                  </>
                ) : isSelectedRoundApplied ? (
                  "수정하기"
                ) : (
                  "반영하기"
                )}
              </Button>
              {(isButtonDisabled || !selectedRound) && userData && !warningLimitReached && (
                <div className="w-full text-sm text-red-500 text-center">
                  {!canApply && "납부 상태가 확인되지 않았습니다. 납부 후 신청해주세요."}
                  {canApply &&
                    !userData.isAgreed &&
                    "서약서 상태가 확인되지 않았습니다. 서약서 제출 및 동의 후 신청해주세요."}
                  {canApply && userData.isAgreed && !applicationType && "냉장고 유형을 선택해주세요."}
                  {canApply &&
                    userData.isAgreed &&
                    applicationType &&
                    !selectedRound &&
                    "회차를 선택해주세요."}
                </div>
              )}
            </CardFooter>
          </Card>
        )}
      </div>
      {/* 마감 팝업 Dialog */}
      <Dialog open={showClosedDialog} onOpenChange={setShowClosedDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>마감 안내</DialogTitle>
            <DialogDescription>
              해당 회차의 {closedDialogType}은 마감되었습니다. 초과로 신청을 진행하시려면 신청 버튼을 눌러주세요.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex gap-2">
            <Button variant="outline" onClick={() => setShowClosedDialog(false)}>
              취소
            </Button>
            <Button
              disabled={warningLimitReached}
              onClick={() => {
                setShowClosedDialog(false)
                handleSubmit(true) // 강제 제출
              }}
            >
              신청하기
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 동명이인 선택 Dialog */}
      <Dialog open={showCandidateDialog} onOpenChange={setShowCandidateDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>검색 결과 선택</DialogTitle>
            <DialogDescription>
              동명이인이 존재합니다. 학번을 선택해주세요.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2 py-4">
            {candidateIds.map((id) => (
                <Button
                    key={id}
                    variant="outline"
                    className="w-full justify-start text-lg h-auto py-3"
                    onClick={() => handleSelectCandidate(id)}
                >
                  <span className="font-medium mr-2">{id}</span>
                </Button>
            ))}
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setShowCandidateDialog(false)}>
              취소
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
