import { BookOpen, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { classLabel, type ClassProgress as Progress } from './api'

export default function ClassProgress({ rooms }: { rooms: Progress[] }) {
  return (
    <section className="panel">
      <div className="panel-heading">
        <h2>班级进度</h2>
        <Link to="/classes" className="text-link">查看班级<ChevronRight size={15} /></Link>
      </div>
      {!rooms.length && (
        <div className="flex flex-col items-center gap-4 p-8 pt-14 text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-indigo-50 text-brand"><BookOpen size={25} /></span>
          <p className="text-sm text-muted">暂无教学班</p>
        </div>
      )}
      <div className="grid gap-6 px-5 py-6 sm:px-6">
        {rooms.map(room => (
          <Link to={`/assignments?class_id=${room.id}`} key={room.id} className="min-w-0 hover:text-brand">
            <div className="mb-2.5 flex items-center justify-between gap-4 text-sm">
              <span className="flex min-w-0 items-center gap-2 font-medium">
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: room.color }} />
                <span className="truncate">{classLabel(room, rooms)}</span>
              </span>
              <span className="shrink-0 text-[13px] text-muted tabular-nums">{room.submitted} / {room.total}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar"
              aria-label={classLabel(room, rooms)} aria-valuenow={room.submission_rate}>
              <div className="h-full rounded-full" style={{ background: room.color, width: room.submission_rate + '%' }} />
            </div>
          </Link>
        ))}
      </div>
    </section>
  )
}
