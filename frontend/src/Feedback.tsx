import { CircleAlert, LoaderCircle, RefreshCw } from 'lucide-react'
import type { ReactNode } from 'react'

export function Loading({ error, retry }: { error?: string; retry: () => void }) {
  return error ? (
    <div role="alert" className="flex flex-wrap items-center justify-center gap-3 py-12 text-sm text-red-700">
      <CircleAlert size={19} />{error}
      <button onClick={retry} className="btn secondary"><RefreshCw size={15} />重试</button>
    </div>
  ) : (
    <div role="status" className="flex items-center justify-center gap-2 py-12 text-sm text-muted">
      <LoaderCircle size={20} className="animate-spin text-brand" />加载中…
    </div>
  )
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-5 py-12 text-center">
      <img src="/organize.svg" alt="" width="148" height="104" />
      <p className="mt-4 font-semibold">{title}</p>
      {children && <div className="mt-2 text-sm leading-6 text-muted">{children}</div>}
    </div>
  )
}
