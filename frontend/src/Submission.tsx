import { useState } from 'react'
import { Download, FileCheck2, Inbox, RefreshCw, Upload } from 'lucide-react'
import { api, type Assignment, type Receipt, type Student, useResource } from './api'
import { Loading } from './Feedback'
import FormDialog, { Dialog } from './FormDialog'

function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MiB`
}

function FileReceipt({ file }: { file: Receipt }) {
  return (
    <div className="mt-3 rounded-xl bg-canvas p-4 text-sm">
      <p className="font-semibold">{file.filename}</p>
      <p className="mt-1 text-xs leading-6 text-muted">
        {fileSize(file.size)} · {new Date(file.submitted_at).toLocaleString('zh-CN')}
      </p>
      <div className="mt-2 flex items-center justify-between">
        <span className={file.late ? 'text-amber-700' : 'text-emerald-700'}>{file.late ? '迟交' : '按时上交'}</span>
        <a className="text-link" href={`/api/submissions/${file.id}/file`} download>
          <Download size={15} />下载文件
        </a>
      </div>
    </div>
  )
}

export function StudentSubmission({ item, roomName, refresh }: { item: Assignment; roomName: string; refresh: () => void }) {
  const [open, setOpen] = useState(false)
  const [file, setFile] = useState<File>()
  const [receipt, setReceipt] = useState<Receipt>()
  const shown = receipt ?? item.submission
  const close = () => { setOpen(false); setFile(undefined) }

  function dismissReceipt() {
    if (receipt) {
      setReceipt(undefined)
      refresh()
    }
    close()
  }

  async function upload() {
    if (!file) throw new Error('请先选择文件')
    if (!file.size) throw new Error('不能上交空文件')
    if (file.size > 20 * 1024 * 1024) throw new Error('文件不能超过 20 MiB')
    const form = new FormData()
    form.append('file', file)
    const { data } = await api.post<Receipt>(`/assignments/${item.id}/submissions`, form, { timeout: 60000 })
    setReceipt(data)
  }

  return (
    <>
      <button className={item.submission ? 'btn secondary' : 'btn primary'} onClick={() => setOpen(true)}>
        {item.submission ? <><FileCheck2 size={16} />查看回执</> : <><Upload size={16} />上交文件</>}
      </button>
      {(open || receipt) && (shown
        ? <Dialog title={receipt ? '上交成功' : '上交回执'} onClose={dismissReceipt}>
            <p className="font-medium">{item.title}</p>
            <p className="mt-1 text-sm text-muted">{roomName}</p>
            <FileReceipt file={shown} />
          </Dialog>
        : <FormDialog title="上交作业" submitText="确认上交" onSubmit={upload} onClose={close}>
            <div>
              <p className="text-base font-semibold">{item.title}</p>
              <p className="mt-1 text-sm text-muted">{roomName}</p>
              <p className="mt-1 text-sm text-muted">截止于 {new Date(item.due_at).toLocaleString('zh-CN')}</p>
            </div>
            {item.status === 'overdue' && <p className="text-sm text-amber-700">已过截止时间，本次上交将记为迟交。</p>}
            <label className="field">作业文件
              <input type="file" aria-required="true" className="control cursor-pointer file:mr-3 file:cursor-pointer file:font-semibold file:text-brand"
                onChange={event => setFile(event.target.files?.[0])} />
            </label>
            <p className="text-sm leading-6 text-muted">限一个非空文件，最大 20 MiB。上交后无法替换。</p>
          </FormDialog>)}
    </>
  )
}

type InboxEntry = { student: Student; submission: Receipt | null }

function InboxDialog({ item, close }: { item: Assignment; close: () => void }) {
  const { data, error, reload } = useResource<InboxEntry[]>(`/assignments/${item.id}/submissions`)
  return (
    <Dialog title="收件情况" onClose={close}>
      <p className="mb-4 font-semibold">{item.title}</p>
      {!data && <Loading error={error} retry={reload} />}
      {data && <>
        <div className="mb-2 flex items-center justify-between text-sm text-muted">
          <span>已收 {data.filter(row => row.submission).length} / {data.length} 份</span>
          <button type="button" className="text-link" onClick={reload}><RefreshCw size={14} />刷新</button>
        </div>
        {!data.length && <p className="py-5 text-sm text-muted">还没有学生加入该班。</p>}
        <ul className="divide-y divide-line">
          {data.map(({ student, submission }) => (
            <li key={student.id} className="py-4">
              <div className="flex items-center justify-between gap-3">
                <div><p className="font-medium">{student.name}</p><p className="text-sm text-muted">{student.username}</p></div>
                {!submission && <span className="badge bg-amber-50 text-amber-700">未上交</span>}
              </div>
              {submission && <FileReceipt file={submission} />}
            </li>
          ))}
        </ul>
      </>}
    </Dialog>
  )
}

export function TeacherInbox({ item, refresh }: { item: Assignment; refresh: () => void }) {
  const [open, setOpen] = useState(false)
  return <>
    <button className="btn secondary text-brand" onClick={() => setOpen(true)}>
      <Inbox size={16} />收件 {item.submitted_count} / {item.student_count}
    </button>
    {open && <InboxDialog item={item} close={() => { setOpen(false); refresh() }} />}
  </>
}
