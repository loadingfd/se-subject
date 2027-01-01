import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Plus, RotateCcw, Search } from 'lucide-react'
import { type Assignment, type Classroom, classLabel, priorities, statuses, useResource } from './api'
import AssignmentForm from './AssignmentForm'
import AssignmentList from './AssignmentList'
import { DeleteDialog } from './FormDialog'
import { Empty, Loading } from './Feedback'

function Filters({ rooms, isTeacher }: { rooms: Classroom[]; isTeacher: boolean }) {
  const [params, setParams] = useSearchParams()

  const query = params.get('q') ?? ''
  const [draft, setDraft] = useState(query)
  const [composing, setComposing] = useState(false)
  const [previousQuery, setPreviousQuery] = useState(query)
  if (query !== previousQuery) {
    setPreviousQuery(query)
    setDraft(query)
  }

  const update = useCallback((key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }, [params, setParams])

  useEffect(() => {
    if (composing || draft === query) return
    const timer = window.setTimeout(() => update('q', draft), 300)
    return () => window.clearTimeout(timer)
  }, [composing, draft, query, update])

  return (
    <div className="grid grid-cols-2 gap-3 border-b border-line p-4 sm:p-5 md:grid-cols-[2fr_1fr_1fr_1fr_auto]">
      <label className="relative col-span-2 flex items-center md:col-span-1">
        <Search size={18} className="absolute left-3.5 text-muted" />
        <input type="search" className="control pl-10" placeholder="搜索作业标题" aria-label="搜索作业标题"
          value={draft} onChange={event => setDraft(event.target.value)}
          onCompositionStart={() => setComposing(true)}
          onCompositionEnd={event => {
            setDraft(event.currentTarget.value)
            setComposing(false)
          }} />
      </label>
      <select className="control" aria-label="筛选教学班" value={params.get('class_id') ?? ''}
        onChange={event => update('class_id', event.target.value)}>
        <option value="">全部教学班</option>
        {rooms.map(c => <option key={c.id} value={c.id}>{classLabel(c, rooms)}</option>)}
      </select>
      <select className="control" aria-label="筛选状态" value={params.get('status') ?? ''}
        onChange={event => update('status', event.target.value)}>
        <option value="">全部状态</option>
        <option value="pending">{isTeacher ? '待收齐' : '待上交'}</option>
        {Object.entries(statuses(isTeacher)).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      <select className="control" aria-label="筛选优先级" value={params.get('priority') ?? ''}
        onChange={event => update('priority', event.target.value)}>
        <option value="">全部优先级</option>
        {Object.entries(priorities).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      <button className="btn text-muted hover:bg-canvas" disabled={!params.size && !draft} onClick={() => {
        setDraft('')
        setParams({}, { replace: true })
      }}>
        <RotateCcw size={16} />重置
      </button>
    </div>
  )
}

export default function Assignments({ isTeacher }: { isTeacher: boolean }) {
  const [deleting, setDeleting] = useState<Assignment>()
  const [editing, setEditing] = useState<Assignment | 'new'>()
  const [params] = useSearchParams()
  const rooms = useResource<Classroom[]>('/classes')
  const tasks = useResource<Assignment[]>(params.size ? `/assignments?${params}` : '/assignments')

  function results() {
    if (!rooms.data || !tasks.data) {
      return <Loading error={rooms.error || tasks.error} retry={() => { rooms.reload(); tasks.reload() }} />
    }
    if (!rooms.data.length) {
      return <Empty title={isTeacher ? '先新建教学班' : '先加入教学班'}><Link className="text-brand" to="/classes">前往班级页</Link></Empty>
    }
    if (!tasks.data.length) {
      return params.size
        ? <Empty title="没有匹配的作业">试试其他关键词，或重置筛选条件。</Empty>
        : <Empty title="还没有作业">{isTeacher ? '发布作业后可在这里查收学生文件。' : '老师发布后，作业会按截止时间排列在这里。'}</Empty>
    }
    return <AssignmentList refresh={tasks.reload} items={tasks.data} rooms={rooms.data}
      isTeacher={isTeacher} onEdit={setEditing} onDelete={setDeleting} />
  }

  return (
    <>
      <div className="page-heading">
        <h1>{isTeacher ? '已发布作业' : '我的作业'}</h1>
        {isTeacher && !!rooms.data?.length &&
          <button className="btn primary" onClick={() => setEditing('new')}><Plus size={18} />发布作业</button>}
      </div>
      <section className="panel">
        {!!rooms.data?.length && <Filters rooms={rooms.data} isTeacher={isTeacher} />}
        {results()}
      </section>
      {editing && rooms.data &&
        <AssignmentForm item={editing === 'new' ? undefined : editing} rooms={rooms.data}
          initialClassId={rooms.data.find(room => room.id === Number(params.get('class_id')))?.id}
          close={() => setEditing(undefined)} refresh={tasks.reload} />}
      {deleting && <DeleteDialog kind="作业" name={deleting.title} path={`/assignments/${deleting.id}`}
        close={() => setDeleting(undefined)} refresh={tasks.reload} />}
    </>
  )
}
