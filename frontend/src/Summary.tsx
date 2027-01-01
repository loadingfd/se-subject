import { AlarmClock, AlertTriangle, ArrowUpRight, Check, ClipboardList } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Statistics } from './api'

export default function Summary({ data, isTeacher }: { data: Statistics; isTeacher: boolean }) {
  const metrics = [
    { title: isTeacher ? '待收齐' : '待上交', amount: data.pending, status: 'pending', icon: ClipboardList, color: 'bg-indigo-50 text-brand' },
    { title: '即将截止', amount: data.by_status.due_soon, status: 'due_soon', icon: AlarmClock, color: 'bg-amber-50 text-amber-600' },
    { title: '已逾期', amount: data.by_status.overdue, status: 'overdue', icon: AlertTriangle, color: 'bg-rose-50 text-rose-600' },
  ]

  return (
    <section aria-label="作业概览" className="grid grid-cols-2 gap-3 md:grid-cols-[1.4fr_1fr_1fr_1fr] lg:gap-5">
      <article className="progress-card">
        <div>
          <p className="text-sm font-medium text-indigo-50">{isTeacher ? '作业收齐率' : '上交率'}</p>
          <p className="my-1.5 text-[32px] font-semibold tracking-tight leading-tight sm:text-4xl">{data.submission_rate}%</p>
          <p className="text-xs text-indigo-50 sm:text-[13px]">{isTeacher ? '已收齐' : '已上交'} {data.submitted} / {data.total} 份作业</p>
        </div>
        <div className="relative hidden size-[72px] items-center justify-center sm:flex md:hidden lg:flex">
          <svg viewBox="0 0 80 80" aria-hidden="true" className="absolute inset-0 -rotate-90 fill-none stroke-white" strokeWidth="7">
            <circle cx="40" cy="40" r="35" opacity=".23" />
            {data.submission_rate > 0 && <circle cx="40" cy="40" r="35" pathLength="100"
              strokeLinecap="round" strokeDasharray={`${data.submission_rate} 100`} />}
          </svg>
          <Check size={27} strokeWidth={3} />
        </div>
      </article>
      {metrics.map(({ title, amount, status, icon: Icon, color }) => (
        <Link key={status} to={`/assignments?status=${status}`}
          className="panel group relative flex flex-col justify-between gap-3 p-4 hover:border-indigo-200 sm:p-6">
          <span className="flex items-center gap-2 text-sm font-medium text-slate-600 sm:gap-3">
            <span className={`grid size-8 place-items-center rounded-[10px] sm:size-9 ${color}`}><Icon size={19} /></span>
            {title}
          </span>
          <span className="flex items-baseline gap-2">
            <strong className="text-[32px] font-semibold leading-tight sm:text-4xl">{amount}</strong>
            <span className="text-sm text-muted">份</span>
          </span>
          <ArrowUpRight size={17} className="absolute right-5 bottom-6 text-slate-400 group-hover:text-brand" />
        </Link>
      ))}
    </section>
  )
}
