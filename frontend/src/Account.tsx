import { useState, type FormEvent } from 'react'
import { api, errorMessage } from './api'

export default function Account({ onSuccess }: { onSuccess: () => void }) {
  const [register, setRegister] = useState(false)
  const [role, setRole] = useState('student')
  const [name, setName] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const credentials = { username: username.trim(), password }
      if (register) await api.post('/auth/register', { ...credentials, name: name.trim(), role })
      else await api.post('/auth/login', credentials)
      onSuccess()
    } catch (error) {
      setError(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-canvas px-4 py-8">
      <section className="panel grid w-full max-w-5xl overflow-hidden md:grid-cols-2">
        <div className="account-art">
          <div className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <img src="/mark.svg" alt="" width="38" height="38" />TaskFlow
          </div>
          <img className="mx-auto hidden w-72 md:block" src="/organize.svg" alt="" />
          <div className="hidden md:block">
            <p className="mb-3 text-3xl font-bold">教学班作业平台</p>
          </div>
        </div>
        <form className="flex flex-col justify-center gap-6 p-6 sm:p-12 lg:p-16" onSubmit={submit}>
          <h1>{register ? '注册账号' : '欢迎回来'}</h1>
          {register && (
            <>
              <fieldset className="grid grid-cols-2 gap-2">
                <legend className="mb-2 text-sm font-medium">选择身份<span className="ml-2 text-xs text-muted">注册后不可切换</span></legend>
                {['student', 'teacher'].map(value => (
                  <label key={value} className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-line p-3 text-sm font-medium has-checked:border-brand has-checked:bg-indigo-50 has-checked:text-brand">
                    <input type="radio" name="role" className="accent-brand" checked={role === value}
                      onChange={() => setRole(value)} />{value === 'teacher' ? '老师' : '学生'}
                  </label>
                ))}
              </fieldset>
              <label className="field">姓名
                <input className="control" required autoComplete="name" maxLength={40} value={name}
                  placeholder="用于班级和上交记录" onChange={event => setName(event.target.value)} />
              </label>
            </>
          )}
          <label className="field">账号
            <input className="control" required autoComplete="username" value={username}
              placeholder="请输入账号" maxLength={40} onChange={event => setUsername(event.target.value)} />
          </label>
          <label className="field">密码
            <input className="control" type="password" required autoComplete={register ? 'new-password' : 'current-password'}
              minLength={8} maxLength={128}
              value={password} placeholder={register ? '至少 8 位' : '请输入密码'} onChange={event => setPassword(event.target.value)} />
          </label>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <button className="btn primary min-h-12" disabled={busy}>{register ? '创建账号' : '登录'}</button>
          <p className="text-center text-sm text-muted">
            {register ? '已有账号？' : '还没有账号？'}
            <button type="button" className="ml-1 font-semibold text-brand" disabled={busy}
              onClick={() => { setRegister(!register); setPassword(''); setError('') }}>
              {register ? '返回登录' : '注册账号'}
            </button>
          </p>
        </form>
      </section>
    </main>
  )
}
