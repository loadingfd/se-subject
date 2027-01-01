import { useState } from 'react'
import { ChevronRight, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { type Assignment, type Statistics, useResource } from './api'
import AssignmentForm from './AssignmentForm'
import AssignmentList from './AssignmentList'
import ClassProgress from './ClassProgress'
import { Empty, Loading } from './Feedback'
import Summary from './Summary'

export default function Dashboard({ isTeacher }: { isTeacher: boolean }) {
  const [creating, setCreating] = useState(false)
  const stats = useResource<Statistics>('/statistics')
  const pending = useResource<Assignment[]>('/assignments?status=pending')
  if (!stats.data) return <Loading error={stats.error} retry={stats.reload} />

  function refresh() {
    stats.reload()
    pending.reload()
  }

  return (
    <>
      <div className="page-heading">
        <h1>工作台</h1>
        {!stats.data.classes.length
          ? <Link className="btn primary" to="/classes"><Plus size={18} />{isTeacher ? '新建教学班' : '加入教学班'}</Link>
          : isTeacher && <button className="btn primary" onClick={() => setCreating(true)}><Plus size={18} />发布作业</button>}
      </div>
      {creating && <AssignmentForm rooms={stats.data.classes} close={() => setCreating(false)} refresh={refresh} />}
      <Summary data={stats.data} isTeacher={isTeacher} />
      <div className="mt-6 grid items-start gap-5 lg:grid-cols-[2fr_1fr]">
        <section className="panel min-w-0">
          <div className="panel-heading">
            <h2>{isTeacher ? '待收齐作业' : '待上交作业'}</h2>
            <Link to="/assignments" className="text-link">查看全部<ChevronRight size={15} /></Link>
          </div>
          {!pending.data && <Loading error={pending.error} retry={pending.reload} />}
          {pending.data?.length === 0 && <Empty title={isTeacher ? '暂无待收齐的作业' : '暂无待上交的作业'}>
            {isTeacher ? '发布后可按班级名单查看收件情况。' : '加入教学班后，老师发布的作业会按截止时间排列在这里。'}
          </Empty>}
          {!!pending.data?.length && <AssignmentList items={pending.data.slice(0, 5)} rooms={stats.data.classes} isTeacher={isTeacher} refresh={refresh} />}
        </section>
        <ClassProgress rooms={stats.data.classes} />
      </div>
    </>
  )
}
