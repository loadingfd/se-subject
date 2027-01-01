import { useEffect, useState } from 'react'
import { BookOpen, LogOut, ChartNoAxesCombined, LayoutDashboard, ListChecks } from 'lucide-react'
import { Link, Navigate, NavLink, Route, Routes } from 'react-router-dom'
import Account from './Account'
import { api, errorMessage, type User, useResource } from './api'
import { Loading } from './Feedback'
import Assignments from './Assignments'
import Dashboard from './Dashboard'
import Statistics from './Statistics'
import Classes from './Classes'

const sessionChanges = new BroadcastChannel('taskflow-session')

const pages = [
  { path: '/', title: '工作台', icon: LayoutDashboard },
  { path: '/assignments', title: '作业', icon: ListChecks },
  { path: '/classes', title: '班级', icon: BookOpen },
  { path: '/statistics', title: '统计', icon: ChartNoAxesCombined },
]

export default function App() {
  const [error, setError] = useState('')
  const session = useResource<User | null>('/auth/session')
  const reload = session.reload
  useEffect(() => {
    const id = api.interceptors.response.use(undefined, error => {
      if (error.response?.status === 401 && !error.config?.url?.startsWith('/auth/')) reload()
      return Promise.reject(error)
    })
    sessionChanges.addEventListener('message', reload)
    return () => {
      sessionChanges.removeEventListener('message', reload)
      api.interceptors.response.eject(id)
    }
  }, [reload])

  function sessionChanged() {
    reload()
    sessionChanges.postMessage(null)
  }

  async function logout() {
    setError('')
    try {
      await api.post('/auth/logout')
      sessionChanged()
    } catch (error) {
      setError(errorMessage(error))
    }
  }

  if (session.data === undefined) return <Loading error={session.error} retry={session.reload} />
  if (!session.data) return <Account onSuccess={sessionChanged} />
  const isTeacher = session.data.role === 'teacher'
  return (
    <>
      <header className="border-b border-line bg-white">
        <div className="shell flex flex-wrap items-center justify-between gap-x-2 py-4">
          <Link to="/" className="flex items-center gap-1.5 text-xl sm:gap-2.5 sm:text-[23px] font-extrabold tracking-tight">
            <img src="/mark.svg" alt="" width="36" height="36" />
            TaskFlow
          </Link>
          <nav className="order-3 mt-4 flex w-full gap-1 md:order-none md:mt-0 md:w-auto" aria-label="主导航">
            {pages.map(({ path, title, icon: Icon }) => (
              <NavLink key={path} to={path} className="nav-item">
                <Icon size={18} />{title}
              </NavLink>
            ))}
          </nav>
          <div className="flex min-w-0 items-center gap-2 text-sm">
            <span className="max-w-10 truncate font-medium min-[370px]:max-w-16 lg:max-w-32">{session.data.name}</span>
            <span className="rounded-md bg-indigo-50 px-2 py-1 text-xs text-brand">{isTeacher ? '老师' : '学生'}</span>
            <button className="icon-btn" onClick={logout} aria-label="退出登录" title="退出登录"><LogOut size={17} /></button>
          </div>
        </div>
      </header>
      <main className="shell py-7 md:py-10">
        {error && <p className="mb-4 text-red-600" role="alert">{error}</p>}
        <Routes key={session.data.id}>
          <Route path="/" element={<Dashboard isTeacher={isTeacher} />} />
          <Route path="/assignments" element={<Assignments isTeacher={isTeacher} />} />
          <Route path="/classes" element={<Classes isTeacher={isTeacher} />} />
          <Route path="/statistics" element={<Statistics isTeacher={isTeacher} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </>
  )
}
