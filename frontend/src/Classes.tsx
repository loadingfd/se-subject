import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, Check, Pencil, Plus, Trash2 } from 'lucide-react'
import { api, type Classroom, type Student, useResource } from './api'
import { Empty, Loading } from './Feedback'
import FormDialog, { DeleteDialog, Dialog } from './FormDialog'

const colors = [
  ['紫色', '#6658D3'], ['蓝色', '#3477DB'], ['绿色', '#168769'], ['青色', '#0D889B'],
  ['橙色', '#DF731D'], ['粉色', '#D44B82'], ['红色', '#CF4B4B'], ['灰色', '#60708D'],
]

type FormProps = { room?: Classroom; close: () => void; refresh: () => void }

function ClassForm({ room, close, refresh }: FormProps) {
  const [name, setName] = useState(room?.name ?? '')
  const [color, setColor] = useState(room?.color ?? colors[0][1])

  async function save() {
    if (!name.trim()) throw new Error('请填写教学班名称')
    const data = { name: name.trim(), color }
    if (room) await api.patch(`/classes/${room.id}`, data)
    else await api.post('/classes', data)
    refresh()
  }

  return (
    <FormDialog title={room ? '编辑教学班' : '新建教学班'} submitText={room ? '保存修改' : '创建教学班'} onSubmit={save} onClose={close}>
      <label className="field">教学班名称
        <input className="control" required maxLength={80} placeholder="例如 软件工程一班" value={name}
          onChange={event => setName(event.target.value)} />
      </label>
      <fieldset>
        <legend className="mb-3 text-sm font-medium">教学班颜色</legend>
        <div className="flex flex-wrap gap-3">
          {colors.map(([label, value]) => (
            <label key={value} className="relative grid size-8 cursor-pointer place-items-center rounded-full"
              style={{ backgroundColor: value }}>
              <input type="radio" name="color" aria-label={label} value={value} className="peer sr-only"
                checked={color === value} onChange={() => setColor(value)} />
              <span className="absolute inset-0 rounded-full peer-focus-visible:ring-2 peer-focus-visible:ring-brand peer-focus-visible:ring-offset-2" />
              {color === value && <Check size={18} strokeWidth={3} color="white" />}
            </label>
          ))}
        </div>
      </fieldset>
    </FormDialog>
  )
}

function JoinClass({ close, refresh }: { close: () => void; refresh: () => void }) {
  const [code, setCode] = useState('')
  async function join() {
    await api.post('/classes/join', { code: code.trim() })
    refresh()
  }
  return (
    <FormDialog title="加入教学班" submitText="确认加入" onSubmit={join} onClose={close}>
      <label className="field">班级码
        <input className="control font-mono uppercase" autoComplete="off" required placeholder="输入老师分享的 8 位班级码"
          value={code} onChange={event => setCode(event.target.value)} />
      </label>
    </FormDialog>
  )
}

function Roster({ room, close }: { room: Classroom; close: () => void }) {
  const { data, error, reload } = useResource<{ students: Student[] }>(`/classes/${room.id}`)
  return (
    <Dialog title={room.name + ' · 学生名单'} onClose={close}>
      {!data && <Loading error={error} retry={reload} />}
      {data?.students.length === 0 && <p className="text-sm text-muted">尚无学生加入，请分享班级码。</p>}
      <ul className="divide-y divide-line">
        {data?.students.map(person => <li className="py-3" key={person.id}>
          <p className="font-medium">{person.name}</p><p className="text-sm text-muted">{person.username}</p>
        </li>)}
      </ul>
    </Dialog>
  )
}

export default function Classes({ isTeacher }: { isTeacher: boolean }) {
  const { data: rooms, error, reload } = useResource<Classroom[]>('/classes')
  const [deleting, setDeleting] = useState<Classroom>()
  const [editing, setEditing] = useState<Classroom | 'new'>()
  const [roster, setRoster] = useState<Classroom>()
  const [joining, setJoining] = useState(false)
  return (
    <>
      <div className="page-heading">
        <h1>我的教学班</h1>
        {isTeacher && <button className="btn primary" onClick={() => setEditing('new')}><Plus size={18} />新建教学班</button>}
        {!isTeacher && <button className="btn primary" onClick={() => setJoining(true)}><Plus size={18} />加入教学班</button>}
      </div>
      {!rooms && <Loading error={error} retry={reload} />}
      {rooms?.length === 0 && <div className="panel">
        <Empty title="还没有教学班">{isTeacher ? '新建教学班，再将班级码分享给学生。' : '向老师获取班级码，加入后即可查看作业。'}</Empty>
      </div>}
      <section className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {rooms?.map(room => (
          <article className="panel p-6" key={room.id}>
            <div className="flex items-center justify-between">
              <span className="grid size-12 place-items-center rounded-2xl"
                style={{ backgroundColor: room.color + '18', color: room.color }}>
                <BookOpen size={24} />
              </span>
              {isTeacher && <div className="flex gap-1">
                <button className="icon-btn" aria-label={`编辑${room.name}`} onClick={() => setEditing(room)}>
                  <Pencil size={17} />
                </button>
                <button className="icon-btn hover:text-red-600" aria-label={`删除${room.name}`} onClick={() => setDeleting(room)}>
                  <Trash2 size={17} />
                </button>
              </div>}
            </div>
            <h2 className="mt-5">{room.name}</h2>
            <p className="mt-2 text-sm text-muted">任课老师 · {room.teacher_name}</p>
            {isTeacher && <p className="mt-5 flex items-center justify-between rounded-xl bg-canvas px-4 py-3 text-sm text-muted">
              班级码<strong className="select-all font-mono text-base tracking-wider text-brand">{room.code}</strong>
            </p>}
            <div className="mt-5 flex items-center justify-between gap-3 border-t border-line pt-4">
              <span className="text-sm text-muted">{room.student_count} 名学生</span>
              {isTeacher && <button className="text-link" onClick={() => setRoster(room)}>学生名单</button>}
              <Link className="text-link" to={`/assignments?class_id=${room.id}`}>查看作业</Link>
            </div>
          </article>
        ))}
      </section>
      {roster && <Roster room={roster} close={() => setRoster(undefined)} />}
      {joining && <JoinClass close={() => setJoining(false)} refresh={reload} />}
      {deleting && <DeleteDialog kind="教学班" name={deleting.name} path={`/classes/${deleting.id}`}
        close={() => setDeleting(undefined)} refresh={reload} />}
      {editing && <ClassForm room={editing === 'new' ? undefined : editing}
        close={() => setEditing(undefined)} refresh={reload} />}
    </>
  )
}
