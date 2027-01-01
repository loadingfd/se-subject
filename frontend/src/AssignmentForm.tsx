import { useState } from 'react'
import { api, type Assignment, type Classroom, priorities } from './api'
import FormDialog from './FormDialog'

function localInput(iso: string) {
  const date = new Date(iso)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

type Props = { item?: Assignment; initialClassId?: number; rooms: Classroom[]; close: () => void; refresh: () => void }

export default function AssignmentForm({ item, initialClassId, rooms, close, refresh }: Props) {
  const originalDue = item ? localInput(item.due_at) : ''
  const [title, setTitle] = useState(item?.title ?? '')
  const [room, setClassroom] = useState(item?.class_id ?? initialClassId ?? rooms[0].id)
  const [due, setDue] = useState(originalDue)
  const [priority, setPriority] = useState<string>(item?.priority ?? 'medium')
  const [description, setDescription] = useState(item?.description ?? '')

  async function save() {
    if (!title.trim()) throw new Error('请填写作业标题')
    const data = {
      title: title.trim(), priority, description,
      due_at: item && due === originalDue ? item.due_at : new Date(due).toISOString(),
    }
    if (item) await api.patch(`/assignments/${item.id}`, data)
    else await api.post('/assignments', { ...data, class_id: room })
    refresh()
  }

  return (
    <FormDialog title={item ? '编辑作业' : '发布作业'} submitText={item ? '保存修改' : '确认发布'} onSubmit={save} onClose={close}>
      <label className="field">作业标题
        <input className="control" value={title} required placeholder="输入作业标题"
          onChange={event => setTitle(event.target.value)} />
      </label>
      <div className="grid min-w-0 grid-cols-[3fr_2fr] gap-3">
        <label className="field">所属教学班
          <select className="control" disabled={!!item} value={room} onChange={event => setClassroom(Number(event.target.value))}>
            {rooms.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="field">优先级
          <select className="control" value={priority} onChange={event => setPriority(event.target.value)}>
            {Object.entries(priorities).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
      </div>
      <label className="field">截止时间
        <input className="control" type="datetime-local" value={due} required
          onChange={event => setDue(event.target.value)} />
      </label>
      <label className="field">作业描述
        <textarea className="control resize-y" rows={3} placeholder="可选，说明作业要求和文件格式"
          value={description} onChange={event => setDescription(event.target.value)} />
      </label>
    </FormDialog>
  )
}
