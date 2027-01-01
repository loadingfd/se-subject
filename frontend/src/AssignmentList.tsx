import { StudentSubmission, TeacherInbox } from './Submission'
import { Clock3, Flag, Pencil, Trash2 } from 'lucide-react'
import { type Assignment, type Classroom, classLabel, priorities, statuses } from './api'

const dueFormat = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})
const flagColors = { low: 'text-emerald-700', medium: 'text-amber-700', high: 'text-rose-600' }
const badges = {
  in_progress: 'bg-blue-50 text-blue-700',
  due_soon: 'bg-amber-50 text-amber-800',
  overdue: 'bg-rose-50 text-rose-700',
  submitted: 'bg-emerald-50 text-emerald-700',
}

type Props = {
  items: Assignment[]
  rooms: Classroom[]
  isTeacher: boolean
  refresh: () => void
  onEdit?: (item: Assignment) => void
  onDelete?: (item: Assignment) => void
}

export default function AssignmentList({ items, rooms, isTeacher, refresh, onEdit, onDelete }: Props) {
  return (
    <ul className="task-list divide-y divide-line">
      {items.map(item => {
        const room = rooms.find(room => room.id === item.class_id)
        const label = room ? classLabel(room, rooms) : ''
        const due = new Date(item.due_at)
        return (
          <li key={item.id} className="task-row">
            <div className="task-title min-w-0 flex-1">
              <p className="font-semibold">{item.title}</p>
              <p className="mt-1.5 flex items-center gap-2 text-xs text-muted">
                <span className="size-2 shrink-0 rounded-full" style={{ background: room?.color }} />
                {label}
              </p>
              {item.description && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{item.description}</p>}
            </div>
            <time className="flex items-center gap-1.5 text-xs whitespace-nowrap text-muted tabular-nums sm:text-[13px]"
              dateTime={item.due_at} title={due.toLocaleString('zh-CN')}>
              <Clock3 size={14} />{dueFormat.format(due)}
            </time>
            <span className={`task-priority flex items-center gap-1 text-xs font-medium ${flagColors[item.priority]}`}>
              <Flag size={14} fill="currentColor" />{priorities[item.priority]}
            </span>
            <span className={`badge ${badges[item.status]}`}>
              {statuses(isTeacher)[item.status]}
            </span>
            <div className="task-actions flex items-center gap-1">
              {isTeacher ? <TeacherInbox item={item} refresh={refresh} />
                : <StudentSubmission item={item} roomName={label} refresh={refresh} />}
              {isTeacher && onEdit && onDelete && <>
                <button className="icon-btn" aria-label={`编辑${item.title}`} onClick={() => onEdit(item)}>
                  <Pencil size={17} />
                </button>
                <button className="icon-btn hover:text-red-600" aria-label={`删除${item.title}`} onClick={() => onDelete(item)}>
                  <Trash2 size={17} />
                </button>
              </>}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
