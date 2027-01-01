import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { api, errorMessage } from './api'

type DialogProps = {
  title: string
  onClose: () => void
  children: ReactNode
}

export function Dialog({ title, onClose, children, busy }: DialogProps & { busy?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { dialog.current?.showModal() }, [])
  return (
    <dialog ref={dialog} aria-labelledby="dialog-title" className="form-dialog"
      onCancel={event => busy ? event.preventDefault() : onClose()}>
      <div className="mb-6 flex items-center justify-between gap-4">
        <h2 id="dialog-title" className="text-xl">{title}</h2>
        <button type="button" className="icon-btn shrink-0" onClick={onClose} disabled={busy} aria-label="关闭">
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  )
}

type Props = DialogProps & {
  submitText: string
  danger?: boolean
  onSubmit: () => Promise<void>
}

export default function FormDialog({ title, submitText, danger, onSubmit, onClose, children }: Props) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await onSubmit()
      onClose()
    } catch (error) {
      setError(errorMessage(error))
      setBusy(false)
    }
  }

  return (
    <Dialog title={title} busy={busy} onClose={onClose}>
      <form onSubmit={submit} onChange={() => setError('')}>
        <fieldset disabled={busy} className="grid min-w-0 gap-5">{children}</fieldset>
        {error && <p className="mt-4 text-sm text-red-700" role="alert">{error}</p>}
        <footer className="mt-7 flex justify-end gap-3">
          <button className="btn secondary" type="button" onClick={onClose} disabled={busy}>取消</button>
          <button className={danger ? 'btn bg-red-600 text-white hover:bg-red-700' : 'btn primary'} disabled={busy}>{busy ? '提交中…' : submitText}</button>
        </footer>
      </form>
    </Dialog>
  )
}

type DeleteProps = {
  kind: '教学班' | '作业'
  name: string
  path: string
  refresh: () => void
  close: () => void
}

export function DeleteDialog({ kind, name, path, refresh, close }: DeleteProps) {
  async function remove() {
    await api.delete(path)
    refresh()
  }

  return (
    <FormDialog title={`删除${kind}`} submitText="确认删除" danger onSubmit={remove} onClose={close}>
      <p className="text-sm leading-6 text-slate-600">确定删除{kind}“{name}”吗？删除后无法恢复。
        {kind === '教学班' ? '有学生或作业的教学班不可删除。' : '已有学生上交的作业不可删除。'}
      </p>
    </FormDialog>
  )
}
