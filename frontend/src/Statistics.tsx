import { type Statistics as Stats, priorities, statuses, useResource } from './api'
import ClassProgress from './ClassProgress'
import { Loading } from './Feedback'
import Summary from './Summary'

const statusColors = { submitted: '#22ae90', in_progress: '#6358e8', due_soon: '#f4a637', overdue: '#ec6278' }
const priorityColors = { high: '#ec6278', medium: '#f4a637', low: '#22ae90' }
const statusKeys = ['submitted', 'in_progress', 'due_soon', 'overdue'] as const
const priorityKeys = ['high', 'medium', 'low'] as const

function ringBackground(data: Stats) {
  if (!data.total) return '#edf0f7'
  let angle = 0
  const stops = statusKeys.map(key => {
    const start = angle
    angle += data.by_status[key] * 360 / data.total
    return `${statusColors[key]} ${start}deg ${angle}deg`
  })
  return `conic-gradient(${stops.join(', ')})`
}

export default function Statistics({ isTeacher }: { isTeacher: boolean }) {
  const { data, error, reload } = useResource<Stats>('/statistics')
  if (!data) return <Loading error={error} retry={reload} />

  return (
    <>
      <div className="page-heading"><h1>作业统计</h1></div>
      <Summary data={data} isTeacher={isTeacher} />
      <div className="my-6 grid gap-5 md:grid-cols-2">
        <section className="panel" aria-labelledby="status-heading">
          <div className="panel-heading"><h2 id="status-heading">状态分布</h2></div>
          <div className="flex flex-wrap items-center justify-around gap-5 px-5 py-7">
            <div className="size-32 rounded-full p-4 lg:size-40 lg:p-5" style={{ background: ringBackground(data) }}>
              <div className="flex h-full flex-col items-center justify-center rounded-full bg-white">
                <strong className="text-3xl font-semibold">{data.total}</strong>
                <span className="text-xs text-muted">作业总数</span>
              </div>
            </div>
            <ul className="grid w-36 gap-3.5 lg:w-44">
              {statusKeys.map(key => (
                <li className="flex items-center gap-2.5 text-sm" key={key}>
                  <span className="size-2.5 rounded-full" style={{ background: statusColors[key] }} />
                  <span className="flex-1 text-slate-600">{statuses(isTeacher)[key]}</span>
                  <strong className="font-medium">{data.by_status[key]} 份</strong>
                </li>
              ))}
            </ul>
          </div>
        </section>
        <section className="panel" aria-labelledby="priority-heading">
          <div className="panel-heading"><h2 id="priority-heading">优先级分布</h2></div>
          <div className="grid gap-5 px-6 py-7">
            {priorityKeys.map(key => (
              <div key={key}>
                <div className="mb-2 flex justify-between text-sm font-medium">
                  <span>{priorities[key]}</span>
                  <span>{data.by_priority[key]} 份</span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100">
                  <div className="h-full rounded-full" style={{
                    background: priorityColors[key],
                    width: (data.total ? data.by_priority[key] * 100 / data.total : 0) + '%',
                  }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
      <ClassProgress rooms={data.classes} />
    </>
  )
}
