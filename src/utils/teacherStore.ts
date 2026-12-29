export interface ExamReport {
  id: string
  testTitle: string
  subject: string
  marksObtained: number
  maxMarks: number
  examDate: string
  remarks: string
}

export interface StudentRecord {
  id: string
  loginId: string
  passwordHash: string
  salt: string
  fullName: string
  classLevel: number
  board: 'CBSE' | 'ICSE' | 'ISC' | 'WB'
  address: string
  phoneNumber: string
  guardianNumber: string
  createdAt: string
  reports: ExamReport[]
}

const PORTAL_STORAGE_KEY = 'rankars_secure_portal_v1'
const TEACHER_SESSION_KEY = 'rankars_teacher_session_v1'
const TEACHER_LOCK_KEY = 'rankars_teacher_lockout_v1'

// Authorized Teacher Username (change this to customize her private username)
const AUTHORIZED_TEACHER_USERNAME = 'bijeta.rankars'

export function generateRandomHex(bytes = 16): string {
  const arr = new Uint8Array(bytes)
  crypto.getRandomValues(arr)
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

export function generateStrongPassword(length = 10): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  const lower = 'abcdefghijkmnopqrstuvwxyz'
  const digits = '23456789'
  const symbols = '@#$!&*'
  const all = upper + lower + digits + symbols

  const bytes = new Uint8Array(length)
  crypto.getRandomValues(bytes)

  const chars = [
    upper[bytes[0] % upper.length],
    lower[bytes[1] % lower.length],
    digits[bytes[2] % digits.length],
    symbols[bytes[3] % symbols.length],
  ]
  for (let i = 4; i < length; i++) {
    chars.push(all[bytes[i] % all.length])
  }
  return chars.join('')
}

export function generateStudentLoginId(
  fullName: string,
  classLevel: number
): string {
  const cleanName = fullName
    .trim()
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 6) || 'STD'
  const numBytes = new Uint16Array(1)
  crypto.getRandomValues(numBytes)
  const suffix = String(1000 + (numBytes[0] % 9000))
  const cls = String(classLevel).padStart(2, '0')
  return `RNK-${cls}-${cleanName}-${suffix}`
}

export async function hashPasswordWithSalt(
  password: string,
  salt: string
): Promise<string> {
  const encoder = new TextEncoder()
  const data = encoder.encode(`${salt}:${password}`)
  const hashBuffer = await crypto.subtle.digest('SHA-256', data)
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('')
}

export function getTeacherLockout(): { attempts: number; lockedUntil: number } {
  try {
    const raw = localStorage.getItem(TEACHER_LOCK_KEY)
    return raw ? JSON.parse(raw) : { attempts: 0, lockedUntil: 0 }
  } catch {
    return { attempts: 0, lockedUntil: 0 }
  }
}

export function verifyTeacherUsername(usernameInput: string): {
  ok: boolean
  message?: string
} {
  const lock = getTeacherLockout()
  if (lock.lockedUntil > Date.now()) {
    const mins = Math.ceil((lock.lockedUntil - Date.now()) / 60000)
    return {
      ok: false,
      message: `Security lockout active. Try again in ${mins} minute(s).`,
    }
  }

  if (usernameInput.trim() === AUTHORIZED_TEACHER_USERNAME) {
    try {
      localStorage.removeItem(TEACHER_LOCK_KEY)
      sessionStorage.setItem(TEACHER_SESSION_KEY, AUTHORIZED_TEACHER_USERNAME)
    } catch {
      // ignore
    }
    return { ok: true }
  }

  const nextAttempts = lock.attempts + 1
  const lockedUntil =
    nextAttempts >= 5 ? Date.now() + 5 * 60 * 1000 : lock.lockedUntil
  try {
    localStorage.setItem(
      TEACHER_LOCK_KEY,
      JSON.stringify({ attempts: nextAttempts, lockedUntil })
    )
  } catch {
    // ignore
  }
  const remaining = Math.max(0, 5 - nextAttempts)
  return {
    ok: false,
    message:
      remaining > 0
        ? `Unauthorized teacher username. ${remaining} attempt(s) left.`
        : 'Locked for 5 minutes due to repeated unauthorized attempts.',
  }
}

export function isTeacherAuthenticated(): boolean {
  try {
    return (
      sessionStorage.getItem(TEACHER_SESSION_KEY) === AUTHORIZED_TEACHER_USERNAME
    )
  } catch {
    return false
  }
}

export function logoutTeacher(): void {
  try {
    sessionStorage.removeItem(TEACHER_SESSION_KEY)
  } catch {
    // ignore
  }
}

export function loadStudents(): StudentRecord[] {
  try {
    const raw = localStorage.getItem(PORTAL_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function saveStudents(students: StudentRecord[]): void {
  localStorage.setItem(PORTAL_STORAGE_KEY, JSON.stringify(students))
}

export async function registerStudent(input: {
  fullName: string
  classLevel: number
  board: 'CBSE' | 'ICSE' | 'ISC' | 'WB'
  address: string
  phoneNumber: string
  guardianNumber: string
}): Promise<{ student: StudentRecord; plainPassword: string }> {
  const students = loadStudents()
  const loginId = generateStudentLoginId(input.fullName, input.classLevel)
  const plainPassword = generateStrongPassword(10)
  const salt = generateRandomHex(16)
  const passwordHash = await hashPasswordWithSalt(plainPassword, salt)

  const newStudent: StudentRecord = {
    id: generateRandomHex(12),
    loginId,
    passwordHash,
    salt,
    fullName: input.fullName.trim(),
    classLevel: input.classLevel,
    board: input.board,
    address: input.address.trim(),
    phoneNumber: input.phoneNumber.trim(),
    guardianNumber: input.guardianNumber.trim(),
    createdAt: new Date().toISOString().split('T')[0],
    reports: [],
  }

  saveStudents([newStudent, ...students])
  return { student: newStudent, plainPassword }
}

export async function changeStudentPassword(
  studentId: string,
  newPlainPassword: string
): Promise<boolean> {
  const students = loadStudents()
  const idx = students.findIndex((s) => s.id === studentId)
  if (idx === -1) return false

  const salt = generateRandomHex(16)
  const passwordHash = await hashPasswordWithSalt(newPlainPassword, salt)
  students[idx] = { ...students[idx], salt, passwordHash }
  saveStudents(students)
  return true
}

export function addExamReport(
  studentId: string,
  report: Omit<ExamReport, 'id'>
): StudentRecord[] {
  const students = loadStudents()
  const next = students.map((s) => {
    if (s.id !== studentId) return s
    return {
      ...s,
      reports: [
        {
          ...report,
          id: generateRandomHex(8),
        },
        ...s.reports,
      ],
    }
  })
  saveStudents(next)
  return next
}

