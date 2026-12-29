import { useEffect, useState, type FormEvent } from 'react'
import {
  Check,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  FilePlus2,
  KeyRound,
  Lock,
  LogOut,
  MessageCircle,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import { supabase } from './lib/supabaseClient'
import { generateStrongPassword } from './utils/teacherStore'

interface ExamReportRow {
  id: string
  student_id: string
  test_title: string
  subject: string
  marks_obtained: number
  max_marks: number
  exam_date: string
  remarks: string
}

interface StudentRow {
  id: string
  auth_user_id: string
  login_id: string
  full_name: string
  class_level: number
  board: 'CBSE' | 'ICSE' | 'ISC' | 'WB'
  address: string
  phone_number: string
  guardian_number: string
  issued_password: string | null
  exam_reports: ExamReportRow[]
}

const SUBJECTS_ALL = [
  'Mathematics',
  'Science',
  'Physics',
  'Chemistry',
  'Biology',
  'English',
  'Social Studies',
]

export default function App() {
  const [checkingAuth, setCheckingAuth] = useState(true)
  const [authed, setAuthed] = useState(false)
  const [usernameInput, setUsernameInput] = useState('bijeta.rankars')
  const [passwordInput, setPasswordInput] = useState('')
  const [authError, setAuthError] = useState('')
  const [signingIn, setSigningIn] = useState(false)

  const [students, setStudents] = useState<StudentRow[]>([])
  const [activeTab, setActiveTab] = useState<'register' | 'marks' | 'passwords'>(
    'register'
  )

  // Register student form
  const [fullName, setFullName] = useState('')
  const [classLevel, setClassLevel] = useState<number>(8)
  const [board, setBoard] = useState<'CBSE' | 'ICSE' | 'ISC' | 'WB'>('CBSE')
  const [address, setAddress] = useState('')
  const [phoneNumber, setPhoneNumber] = useState('')
  const [guardianNumber, setGuardianNumber] = useState('')
  const [regError, setRegError] = useState('')
  const [registering, setRegistering] = useState(false)
  const [generatedCreds, setGeneratedCreds] = useState<{
    loginId: string
    password: string
    name: string
    phone: string
  } | null>(null)
  const [copied, setCopied] = useState(false)

  // Edit Student Modal
  const [editingStudent, setEditingStudent] = useState<StudentRow | null>(null)
  const [editSaving, setEditSaving] = useState(false)

  // Marks uploader
  const [selectedStudentId, setSelectedStudentId] = useState('')
  const [testTitle, setTestTitle] = useState('Test Series 1')
  const [subject, setSubject] = useState('Mathematics')
  const [marksObtained, setMarksObtained] = useState('')
  const [maxMarks, setMaxMarks] = useState('50')
  const [examDate, setExamDate] = useState(
    () => new Date().toISOString().split('T')[0]
  )
  const [remarks, setRemarks] = useState('')
  const [marksSavedMsg, setMarksSavedMsg] = useState('')

  // Manual password reset
  const [resetStudentId, setResetStudentId] = useState('')
  const [newPasswordInput, setNewPasswordInput] = useState('')
  const [resetMsg, setResetMsg] = useState('')
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({})
  const [copiedRowId, setCopiedRowId] = useState<string | null>(null)

  const fetchStudents = async () => {
    const { data, error } = await supabase
      .from('students')
      .select(
        '*, exam_reports(id, student_id, test_title, subject, marks_obtained, max_marks, exam_date, remarks), student_credentials(issued_password)'
      )
      .order('created_at', { ascending: false })

    if (!error && data) {
      const formatted: StudentRow[] = data.map((row: Record<string, unknown>) => {
        const creds = row.student_credentials as
          | { issued_password?: string }
          | Array<{ issued_password?: string }>
          | null
        const issuedPassword = Array.isArray(creds)
          ? creds[0]?.issued_password ?? null
          : creds?.issued_password ?? null

        return {
          id: String(row.id),
          auth_user_id: String(row.auth_user_id),
          login_id: String(row.login_id),
          full_name: String(row.full_name),
          class_level: Number(row.class_level),
          board: row.board as StudentRow['board'],
          address: String(row.address),
          phone_number: String(row.phone_number),
          guardian_number: String(row.guardian_number),
          issued_password: issuedPassword,
          exam_reports: Array.isArray(row.exam_reports)
            ? (row.exam_reports as ExamReportRow[])
            : [],
        }
      })
      setStudents(formatted)
      if (formatted.length > 0) {
        setSelectedStudentId((prev) => prev || formatted[0].id)
        setResetStudentId((prev) => prev || formatted[0].id)
      }
    }
  }

  const checkSession = async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (user && user.app_metadata?.role === 'teacher') {
      setAuthed(true)
      await fetchStudents()
    } else {
      setAuthed(false)
    }
    setCheckingAuth(false)
  }

  useEffect(() => {
    void checkSession()
  }, [])

  const handleTeacherLogin = async (e: FormEvent) => {
    e.preventDefault()
    if (!usernameInput.trim() || !passwordInput) {
      setAuthError('Enter your authorized Teacher Username and Password.')
      return
    }
    setSigningIn(true)
    setAuthError('')

    try {
      const email = `${usernameInput.trim().toLowerCase()}@teacher.rankars.internal`
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password: passwordInput,
      })

      if (error || !data.user) {
        setAuthError('Invalid Teacher credentials.')
        return
      }

      if (data.user.app_metadata?.role !== 'teacher') {
        await supabase.auth.signOut()
        setAuthError('Access denied: Teacher role required.')
        return
      }

      setPasswordInput('')
      setAuthed(true)
      await fetchStudents()
    } finally {
      setSigningIn(false)
    }
  }

  const handleLogout = async () => {
    await supabase.auth.signOut()
    setAuthed(false)
    setStudents([])
  }

  const handleRegisterStudent = async (e: FormEvent) => {
    e.preventDefault()
    if (
      fullName.trim().length < 2 ||
      address.trim().length < 4 ||
      phoneNumber.replace(/\D/g, '').length < 10 ||
      guardianNumber.replace(/\D/g, '').length < 10
    ) {
      setRegError(
        'Please fill Name, complete Address, and valid 10-digit Student & Guardian numbers.'
      )
      return
    }

    setRegError('')
    setRegistering(true)
    try {
      const { data, error } = await supabase.functions.invoke('teacher-admin', {
        body: {
          action: 'register-student',
          fullName,
          classLevel,
          board,
          address,
          phoneNumber,
          guardianNumber,
        },
      })

      if (error || !data?.loginId) {
        setRegError(error?.message || data?.error || 'Registration failed.')
        return
      }

      setGeneratedCreds({
        loginId: data.loginId,
        password: data.password,
        name: fullName.trim(),
        phone: guardianNumber.trim(),
      })
      setFullName('')
      setAddress('')
      setPhoneNumber('')
      setGuardianNumber('')
      await fetchStudents()
    } finally {
      setRegistering(false)
    }
  }

  const handleSaveStudentEdit = async (e: FormEvent) => {
    e.preventDefault()
    if (!editingStudent) return
    setEditSaving(true)
    try {
      const { error } = await supabase
        .from('students')
        .update({
          full_name: editingStudent.full_name.trim(),
          class_level: editingStudent.class_level,
          board: editingStudent.board,
          address: editingStudent.address.trim(),
          phone_number: editingStudent.phone_number.trim(),
          guardian_number: editingStudent.guardian_number.trim(),
        })
        .eq('id', editingStudent.id)

      if (!error) {
        setEditingStudent(null)
        await fetchStudents()
      }
    } finally {
      setEditSaving(false)
    }
  }

  const handleCopyCreds = () => {
    if (!generatedCreds) return
    const text = `The Rankars Coaching Classes — Student Portal Login\nStudent: ${generatedCreds.name}\nLogin ID: ${generatedCreds.loginId}\nPassword: ${generatedCreds.password}`
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const handleUploadMarks = async (e: FormEvent) => {
    e.preventDefault()
    if (!selectedStudentId) return
    const scored = Number(marksObtained)
    const max = Number(maxMarks)
    if (
      Number.isNaN(scored) ||
      Number.isNaN(max) ||
      max <= 0 ||
      scored < 0 ||
      scored > max
    ) {
      setMarksSavedMsg('Please enter valid marks (0 to Max Marks).')
      return
    }

    const { error } = await supabase.from('exam_reports').insert({
      student_id: selectedStudentId,
      test_title: testTitle.trim() || 'Weekly Test',
      subject,
      marks_obtained: scored,
      max_marks: max,
      exam_date: examDate,
      remarks: remarks.trim(),
    })

    if (error) {
      setMarksSavedMsg(`Error: ${error.message}`)
      return
    }

    setMarksObtained('')
    setRemarks('')
    setMarksSavedMsg('Marks & exam report uploaded to Supabase!')
    await fetchStudents()
    setTimeout(() => setMarksSavedMsg(''), 3000)
  }

  const handleDeleteReport = async (reportId: string) => {
    const { error } = await supabase
      .from('exam_reports')
      .delete()
      .eq('id', reportId)
    if (!error) {
      await fetchStudents()
    }
  }

  const handleManualPasswordReset = async (e: FormEvent) => {
    e.preventDefault()
    const target = students.find((s) => s.id === resetStudentId)
    if (!target || newPasswordInput.trim().length < 6) {
      setResetMsg('Select a student and enter a password (min 6 chars).')
      return
    }

    const { data, error } = await supabase.functions.invoke('teacher-admin', {
      body: {
        action: 'reset-password',
        studentId: target.id,
        authUserId: target.auth_user_id,
        newPassword: newPasswordInput.trim(),
      },
    })

    if (error || !data?.success) {
      setResetMsg(error?.message || data?.error || 'Password reset failed.')
      return
    }

    setResetMsg(`Password updated securely to: ${newPasswordInput.trim()}`)
    setNewPasswordInput('')
    await fetchStudents()
  }

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-200 flex items-center justify-center text-sm font-semibold">
        Verifying Teacher Session...
      </div>
    )
  }

  if (!authed) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-7 shadow-2xl space-y-6">
          <div className="text-center space-y-2">
            <span className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-400 flex items-center justify-center mx-auto border border-amber-500/30">
              <Lock className="w-6 h-6" aria-hidden="true" />
            </span>
            <p className="text-[11px] uppercase tracking-[0.2em] text-amber-400 font-bold">
              Teacher-Only Automation Portal
            </p>
            <h1 className="text-2xl font-bold text-white">
              The Rankars Coaching Classes
            </h1>
            <p className="text-xs text-slate-400">
              Secured by Supabase Auth &amp; Postgres Row-Level Security.
            </p>
          </div>

          <form onSubmit={handleTeacherLogin} noValidate className="space-y-4">
            <div>
              <label
                htmlFor="teacher-username"
                className="block text-xs uppercase tracking-wider font-semibold text-slate-300 mb-1.5"
              >
                Teacher Username
              </label>
              <input
                id="teacher-username"
                type="text"
                autoComplete="username"
                value={usernameInput}
                onChange={(e) => {
                  setUsernameInput(e.target.value)
                  if (authError) setAuthError('')
                }}
                className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500/50"
              />
            </div>

            <div>
              <label
                htmlFor="teacher-password"
                className="block text-xs uppercase tracking-wider font-semibold text-slate-300 mb-1.5"
              >
                Teacher Password
              </label>
              <input
                id="teacher-password"
                type="password"
                autoComplete="current-password"
                value={passwordInput}
                onChange={(e) => {
                  setPasswordInput(e.target.value)
                  if (authError) setAuthError('')
                }}
                placeholder="Enter teacher password"
                className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500/50"
              />
            </div>

            {authError && (
              <div className="flex items-start gap-2 text-xs text-red-300 bg-red-950/60 border border-red-800 rounded-xl p-3">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{authError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={signingIn}
              className="w-full py-3.5 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold hover:bg-amber-400 transition-colors cursor-pointer disabled:opacity-60"
            >
              {signingIn ? 'Signing In...' : 'Verify & Enter Teacher Portal'}
            </button>
          </form>

          <div className="text-[11px] text-slate-400 bg-slate-950/70 border border-slate-800 rounded-xl p-3 flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Server-enforced JWT + Edge Function verification. Student accounts
              cannot access any teacher endpoints.
            </span>
          </div>
        </div>
      </div>
    )
  }

  const selectedStudentForMarks = students.find(
    (s) => s.id === selectedStudentId
  )

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="bg-slate-900 border-b border-slate-800 px-4 sm:px-8 py-4">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-amber-400 font-bold">
              Supabase Protected Teacher Console
            </p>
            <h1 className="text-xl font-bold text-white">
              The Rankars Coaching Classes — Student &amp; Marks Manager
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <span className="px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-xs font-semibold">
              {students.length} Registered Students
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-8 py-8 space-y-8">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('register')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
              activeTab === 'register'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-900 text-slate-300 border border-slate-800 hover:border-slate-700'
            }`}
          >
            <UserPlus className="w-4 h-4" aria-hidden="true" />
            <span>Register Student &amp; Generate ID</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('marks')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
              activeTab === 'marks'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-900 text-slate-300 border border-slate-800 hover:border-slate-700'
            }`}
          >
            <FilePlus2 className="w-4 h-4" aria-hidden="true" />
            <span>Upload &amp; Edit Test Marks</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('passwords')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
              activeTab === 'passwords'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-900 text-slate-300 border border-slate-800 hover:border-slate-700'
            }`}
          >
            <KeyRound className="w-4 h-4" aria-hidden="true" />
            <span>Manual Password Change</span>
          </button>
        </div>

        {activeTab === 'register' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleRegisterStudent}
              noValidate
              className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4"
            >
              <h2 className="text-lg font-bold text-white">
                New Student Registration
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Student Full Name
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Aarav Chatterjee"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Class (1–10)
                  </label>
                  <select
                    value={classLevel}
                    onChange={(e) => setClassLevel(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((c) => (
                      <option key={c} value={c}>
                        Class {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Board
                  </label>
                  <select
                    value={board}
                    onChange={(e) =>
                      setBoard(
                        e.target.value as 'CBSE' | 'ICSE' | 'ISC' | 'WB'
                      )
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                  >
                    {['CBSE', 'ICSE', 'ISC', 'WB'].map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Student Phone
                  </label>
                  <input
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="10-digit number"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Guardian Phone
                  </label>
                  <input
                    type="tel"
                    value={guardianNumber}
                    onChange={(e) => setGuardianNumber(e.target.value)}
                    placeholder="10-digit number"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Residential Address
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Full home address"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                />
              </div>

              {regError && (
                <p className="text-xs text-red-400 font-semibold">{regError}</p>
              )}

              <button
                type="submit"
                disabled={registering}
                className="w-full py-3 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold hover:bg-amber-400 transition-colors cursor-pointer disabled:opacity-60"
              >
                {registering
                  ? 'Creating Isolated Auth Account...'
                  : 'Register & Generate Fixed ID + Password'}
              </button>
            </form>

            <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
              <h2 className="text-lg font-bold text-white">
                Generated Student Credentials
              </h2>
              {generatedCreds ? (
                <div className="bg-slate-950 border border-emerald-500/40 rounded-xl p-5 space-y-3">
                  <p className="text-xs text-emerald-400 font-bold uppercase tracking-wider">
                    Fixed Credentials Ready — Share Privately
                  </p>
                  <div className="space-y-1.5 text-sm">
                    <p>
                      <span className="text-slate-400">Student: </span>
                      <span className="font-bold text-white">
                        {generatedCreds.name}
                      </span>
                    </p>
                    <p>
                      <span className="text-slate-400">Login ID: </span>
                      <code className="font-mono text-amber-400 font-bold">
                        {generatedCreds.loginId}
                      </code>
                    </p>
                    <p>
                      <span className="text-slate-400">Password: </span>
                      <code className="font-mono text-emerald-300 font-bold">
                        {generatedCreds.password}
                      </code>
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2 pt-2">
                    <button
                      type="button"
                      onClick={handleCopyCreds}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold cursor-pointer"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Details</span>
                        </>
                      )}
                    </button>

                    <a
                      href={`https://wa.me/91${generatedCreds.phone.replace(/\D/g, '').slice(-10)}?text=${encodeURIComponent(
                        `Hello, here are the private Student Portal login details for ${generatedCreds.name}:\nPortal: https://nobody28-gif.github.io/the-rankars-coaching-classes/#/student-portal\nLogin ID: ${generatedCreds.loginId}\nPassword: ${generatedCreds.password}`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Share via WhatsApp</span>
                    </a>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-400 leading-relaxed">
                  Register a student on the left to create an isolated Supabase
                  Auth account with a fixed Login ID and strong random password.
                </p>
              )}
            </div>
          </div>
        )}

        {activeTab === 'marks' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleUploadMarks}
              className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4"
            >
              <h2 className="text-lg font-bold text-white">
                Upload Test Series Marks &amp; Exam Report
              </h2>

              {students.length === 0 ? (
                <p className="text-sm text-amber-400">
                  Please register at least one student first.
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Select Student
                      </label>
                      <select
                        value={selectedStudentId}
                        onChange={(e) => setSelectedStudentId(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                      >
                        {students.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.full_name} ({s.login_id})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Subject
                      </label>
                      <select
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                      >
                        {SUBJECTS_ALL.map((sub) => (
                          <option key={sub} value={sub}>
                            {sub}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Test Title
                      </label>
                      <input
                        type="text"
                        value={testTitle}
                        onChange={(e) => setTestTitle(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Scored
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        value={marksObtained}
                        onChange={(e) => setMarksObtained(e.target.value)}
                        placeholder="44"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Max
                      </label>
                      <input
                        type="number"
                        value={maxMarks}
                        onChange={(e) => setMaxMarks(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Exam Date
                      </label>
                      <input
                        type="date"
                        value={examDate}
                        onChange={(e) => setExamDate(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Teacher Remarks
                      </label>
                      <input
                        type="text"
                        value={remarks}
                        onChange={(e) => setRemarks(e.target.value)}
                        placeholder="Good improvement"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                      />
                    </div>
                  </div>

                  {marksSavedMsg && (
                    <p className="text-xs font-bold text-emerald-400">
                      {marksSavedMsg}
                    </p>
                  )}

                  <button
                    type="submit"
                    className="w-full py-3 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold hover:bg-amber-400 transition-colors cursor-pointer"
                  >
                    Save Marks to Student Report
                  </button>
                </>
              )}
            </form>

            {/* Existing Reports for Selected Student */}
            <div className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
              <h2 className="text-lg font-bold text-white">
                Uploaded Marks ({selectedStudentForMarks?.full_name || '—'})
              </h2>
              {!selectedStudentForMarks ||
              selectedStudentForMarks.exam_reports.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No marks uploaded for this student yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {selectedStudentForMarks.exam_reports.map((rep) => (
                    <div
                      key={rep.id}
                      className="flex items-center justify-between gap-3 bg-slate-950 border border-slate-800 rounded-xl p-3.5 text-xs"
                    >
                      <div>
                        <p className="font-bold text-white">
                          {rep.test_title} — {rep.subject}
                        </p>
                        <p className="text-slate-400 mt-0.5">
                          {rep.marks_obtained}/{rep.max_marks} • {rep.exam_date}
                          {rep.remarks ? ` • ${rep.remarks}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteReport(rep.id)}
                        aria-label={`Delete ${rep.test_title}`}
                        className="p-2 rounded-lg text-red-400 hover:bg-red-950/60 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'passwords' && (
          <form
            onSubmit={handleManualPasswordReset}
            className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 max-w-xl"
          >
            <h2 className="text-lg font-bold text-white">
              Manual Password Change (Teacher Only)
            </h2>
            {students.length === 0 ? (
              <p className="text-sm text-amber-400">
                No registered students yet.
              </p>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Select Student
                  </label>
                  <select
                    value={resetStudentId}
                    onChange={(e) => setResetStudentId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                  >
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.full_name} ({s.login_id})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    New Password
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newPasswordInput}
                      onChange={(e) => setNewPasswordInput(e.target.value)}
                      placeholder="Enter or generate new password"
                      className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setNewPasswordInput(generateStrongPassword(10))
                      }
                      className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold cursor-pointer"
                    >
                      Auto-Generate
                    </button>
                  </div>
                </div>

                {resetMsg && (
                  <p className="text-xs font-bold text-emerald-400">
                    {resetMsg}
                  </p>
                )}

                <button
                  type="submit"
                  className="px-6 py-3 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold hover:bg-amber-400 transition-colors cursor-pointer"
                >
                  Update Student Password
                </button>
              </>
            )}
          </form>
        )}

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-amber-400" aria-hidden="true" />
            <h2 className="text-lg font-bold text-white">
              Registered Students Directory
            </h2>
          </div>

          {students.length === 0 ? (
            <p className="text-xs text-slate-400">
              No students registered yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[700px] text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 uppercase text-xs">
                    <th className="py-2.5 px-3">Login ID</th>
                    <th className="py-2.5 px-3">Password</th>
                    <th className="py-2.5 px-3">Name</th>
                    <th className="py-2.5 px-3">Class / Board</th>
                    <th className="py-2.5 px-3">Phone / Guardian</th>
                    <th className="py-2.5 px-3">Reports</th>
                    <th className="py-2.5 px-3">Edit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {students.map((s) => {
                    const isVisible = Boolean(visiblePasswords[s.id])
                    return (
                      <tr key={s.id} className="hover:bg-slate-800/30">
                        <td className="py-3 px-3 font-mono text-amber-400 font-bold">
                          {s.login_id}
                        </td>
                        <td className="py-3 px-3">
                          {s.issued_password ? (
                            <div className="inline-flex items-center gap-1.5">
                              <code className="font-mono text-emerald-300 font-semibold">
                                {isVisible ? s.issued_password : '••••••••'}
                              </code>
                              <button
                                type="button"
                                onClick={() =>
                                  setVisiblePasswords((prev) => ({
                                    ...prev,
                                    [s.id]: !prev[s.id],
                                  }))
                                }
                                aria-label={
                                  isVisible ? 'Hide password' : 'Show password'
                                }
                                className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                              >
                                {isVisible ? (
                                  <EyeOff className="w-3.5 h-3.5" />
                                ) : (
                                  <Eye className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(
                                    `Login ID: ${s.login_id}\nPassword: ${s.issued_password}`
                                  )
                                  setCopiedRowId(s.id)
                                  setTimeout(() => setCopiedRowId(null), 1800)
                                }}
                                aria-label="Copy login ID and password"
                                className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                              >
                                {copiedRowId === s.id ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          ) : (
                            <span className="text-slate-500 text-xs">
                              Reset to view
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 font-semibold text-white">
                          {s.full_name}
                        </td>
                        <td className="py-3 px-3 text-slate-300">
                          Class {s.class_level} • {s.board}
                        </td>
                        <td className="py-3 px-3 text-slate-400">
                          {s.phone_number} / {s.guardian_number}
                        </td>
                        <td className="py-3 px-3 font-semibold text-emerald-400">
                          {s.exam_reports.length} uploaded
                        </td>
                        <td className="py-3 px-3">
                          <button
                            type="button"
                            onClick={() => setEditingStudent(s)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-amber-400" />
                            <span>Edit</span>
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {/* Edit Student Modal */}
      {editingStudent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            onClick={() => setEditingStudent(null)}
            className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs"
          />
          <form
            onSubmit={handleSaveStudentEdit}
            className="relative z-10 w-full max-w-lg bg-slate-900 border border-slate-700 rounded-2xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">
                Edit Student ({editingStudent.login_id})
              </h3>
              <button
                type="button"
                onClick={() => setEditingStudent(null)}
                className="p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  value={editingStudent.full_name}
                  onChange={(e) =>
                    setEditingStudent({
                      ...editingStudent,
                      full_name: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Class (1–10)
                </label>
                <select
                  value={editingStudent.class_level}
                  onChange={(e) =>
                    setEditingStudent({
                      ...editingStudent,
                      class_level: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((c) => (
                    <option key={c} value={c}>
                      Class {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Board
                </label>
                <select
                  value={editingStudent.board}
                  onChange={(e) =>
                    setEditingStudent({
                      ...editingStudent,
                      board: e.target.value as StudentRow['board'],
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                >
                  {['CBSE', 'ICSE', 'ISC', 'WB'].map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Student Phone
                </label>
                <input
                  type="tel"
                  value={editingStudent.phone_number}
                  onChange={(e) =>
                    setEditingStudent({
                      ...editingStudent,
                      phone_number: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Guardian Phone
                </label>
                <input
                  type="tel"
                  value={editingStudent.guardian_number}
                  onChange={(e) =>
                    setEditingStudent({
                      ...editingStudent,
                      guardian_number: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                Address
              </label>
              <input
                type="text"
                value={editingStudent.address}
                onChange={(e) =>
                  setEditingStudent({
                    ...editingStudent,
                    address: e.target.value,
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
              />
            </div>

            <button
              type="submit"
              disabled={editSaving}
              className="w-full py-3 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold hover:bg-amber-400 cursor-pointer disabled:opacity-60"
            >
              {editSaving ? 'Saving Changes...' : 'Save Student Details'}
            </button>
          </form>
        </div>
      )}
    </div>
  )
}
