import { act, fireEvent, waitFor, screen, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { asStudent, asTeacher, assignment, classroom, ownedClass, published, http } from './test-utils'

it('作业行展示教学班、本地截止时间、服务端状态和中文优先级', async () => {
  http.onGet('/classes').reply(200, [classroom])
  http.onGet('/assignments').reply(200, [assignment])
  asStudent('/assignments')
  expect(await screen.findByText('索引实验')).toBeVisible()
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', {name: /发布|编辑|删除|收件/})).not.toBeInTheDocument()
  const row = screen.getByRole('listitem')
  expect(within(row).getByText('即将截止')).toBeVisible()
  expect(within(row).getByText('高')).toBeVisible()
  expect(within(row).getByText('软件工程一班')).toBeVisible()
  const time = row.querySelector('time')
  expect(time).toHaveAttribute('datetime', assignment.due_at)
  expect(time).toHaveTextContent(/\d{2}:\d{2}/)
})

it('发布作业时提交教学班、标题、描述、带时区截止时间和优先级', async () => {
  http.onGet('/classes').reply(200, [ownedClass])
  http.onGet('/assignments').replyOnce(200, []).onGet('/assignments').reply(200, [published])
  http.onPost('/assignments').reply(201, published)
  const user = asTeacher('/assignments')
  await user.click(await screen.findByRole('button', { name: '发布作业' }))
  const form = within(screen.getByRole('dialog'))
  await user.type(form.getByLabelText('作业标题'), ' 索引实验 ')
  await user.selectOptions(form.getByLabelText('所属教学班'), '1')
  fireEvent.change(form.getByLabelText('截止时间'), { target: { value: '2026-09-10T08:00' } })
  await user.selectOptions(form.getByLabelText('优先级'), 'high')
  await user.type(form.getByLabelText('作业描述'), '第 4 章')
  await user.click(form.getByText('确认发布'))
  expect(await screen.findByText('索引实验')).toBeVisible()
  expect(JSON.parse(http.history.post[0].data)).toEqual({
    title: '索引实验', class_id: 1, priority: 'high', description: '第 4 章',
    due_at: new Date(2026, 8, 10, 8, 0).toISOString(),
  })
})

it('编辑作业沿用表单，失败时保留输入和原截止时间', async () => {
  const item = { ...published, due_at: '2026-09-10T00:00:27+00:00' }
  http.onGet('/classes').reply(200, [ownedClass])
  http.onGet('/assignments').reply(200, [item])
  http.onPatch('/assignments/3').reply(400, { error: { message: '请检查作业内容' } })
  const user = asTeacher('/assignments')
  await user.click(await screen.findByRole('button', { name: '编辑索引实验' }))
  const form = within(screen.getByRole('dialog'))
  expect(form.getByLabelText('所属教学班')).toBeDisabled()
  expect(form.getByLabelText('作业描述')).toHaveValue('第 4 章')
  await user.type(form.getByLabelText('作业标题'), '修订')
  await user.selectOptions(form.getByLabelText('优先级'), 'low')
  await user.click(form.getByText('保存修改'))
  expect(await form.findByRole('alert')).toHaveTextContent('请检查作业内容')
  expect(form.getByLabelText('作业标题')).toHaveValue('索引实验修订')
  expect(form.getByLabelText('优先级')).toHaveValue('low')
  expect(JSON.parse(http.history.patch[0].data)).not.toHaveProperty('class_id')
  expect(JSON.parse(http.history.patch[0].data)).toMatchObject({ priority: 'low', due_at: item.due_at })
})

it('删除作业可取消，确认后重新拉取列表', async () => {
  http.onGet('/classes').reply(200, [ownedClass])
  http.onGet('/assignments').replyOnce(200, [published]).onGet('/assignments').reply(200, [])
  http.onDelete('/assignments/3').reply(204)
  const user = asTeacher('/assignments')
  const remove = await screen.findByRole('button', { name: '删除索引实验' })
  await user.click(remove)
  await user.click(screen.getByText('取消'))
  expect(http.history.delete).toHaveLength(0)
  await user.click(remove)
  await user.click(screen.getByText('确认删除'))
  expect(await screen.findByText('还没有作业')).toBeVisible()
  expect(http.history.delete).toHaveLength(1)
})

it('没有教学班时引导先入班，不出现不可提交的表单', async () => {
  http.onGet('/classes').reply(200, [])
  http.onGet('/assignments').reply(200, [])
  asStudent('/assignments')
  expect(await screen.findByRole('link', { name: '前往班级页' })).toHaveAttribute('href', '/classes')
  expect(screen.queryByRole('button', { name: '发布作业' })).not.toBeInTheDocument()
})

it('标题、教学班、状态与优先级组合筛选并可重置', async () => {
  http.onGet('/classes').reply(200, [classroom])
  http.onGet('/assignments').reply(200, [assignment])
  http.onGet(/^\/assignments\?/).reply(200, [])
  const user = asStudent('/assignments')
  await screen.findByText('索引实验')
  await user.type(screen.getByRole('searchbox'), '索引')
  await user.selectOptions(screen.getByLabelText('筛选教学班'), '1')
  await user.selectOptions(screen.getByLabelText('筛选状态'), 'due_soon')
  await user.selectOptions(screen.getByLabelText('筛选优先级'), 'high')
  expect(await screen.findByText('没有匹配的作业')).toBeVisible()
  await waitFor(() => {
    const url = new URL(http.history.get.at(-1)!.url!, 'http://localhost')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      q: '索引', class_id: '1', status: 'due_soon', priority: 'high',
    })
  })
  await user.click(screen.getByRole('button', { name: '重置' }))
  expect(await screen.findByText('索引实验')).toBeVisible()
  expect(screen.getByRole('searchbox')).toHaveValue('')
})

it('跨年截止时间在列表中显示年份', async () => {
  http.onGet('/classes').reply(200, [classroom])
  http.onGet('/assignments').reply(200, [{ ...assignment, due_at: '2099-02-02T00:00:00Z' }])
  asStudent('/assignments')
  const row = await screen.findByRole('listitem')
  expect(row.querySelector('time')).toHaveTextContent('2099')
})

const receipt = { id: 7, filename: '索引报告.pdf', size: 5, submitted_at: '2026-09-09T00:00:00Z', late: false }

it('学生仅能上交一个文件，请求失败保留选择，成功可以下载回执中的原件', async () => {
  http.onGet('/classes').reply(200, [classroom])
  http.onGet('/assignments').replyOnce(200, [assignment]).onGet('/assignments')
    .reply(200, [{ ...assignment, submission: receipt, status: 'submitted' }])
  http.onPost('/assignments/3/submissions').networkErrorOnce()
    .onPost('/assignments/3/submissions').reply(201, receipt)
  const user = asStudent('/assignments')
  await user.click(await screen.findByRole('button', { name: '上交文件' }))
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  const file = new File(['hello'], '索引报告.pdf')
  const picker = screen.getByLabelText('作业文件') as HTMLInputElement
  expect(picker.multiple).toBe(false)
  await user.upload(picker, file)
  expect(picker.files?.item(0)).toBe(file)
  await user.click(screen.getByRole('button', { name: '确认上交' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('请求失败')
  expect(picker.files?.item(0)).toBe(file)
  await user.click(screen.getByRole('button', { name: '确认上交' }))
  const data = http.history.post[1].data as FormData
  expect([...data.keys()]).toEqual(['file'])
  expect(data.get('file')).toBe(file)
  const success = await screen.findByRole('dialog', { name: '上交成功' })
  expect(within(success).getByText('按时上交')).toBeVisible()
  await user.click(within(success).getByRole('button', { name: '关闭' }))
  await user.click(await screen.findByRole('button', { name: '查看回执' }))
  expect(screen.getByText('索引报告.pdf')).toBeVisible()
  expect(screen.getByRole('link', { name: '下载文件' })).toHaveAttribute('href', '/api/submissions/7/file')
  expect(screen.queryByRole('button', { name: '上交文件' })).not.toBeInTheDocument()
})

it('未选文件、空文件或过大文件均在发送前提示', async () => {
  http.onGet('/classes').reply(200, [classroom])
  http.onGet('/assignments').reply(200, [{ ...assignment, status: 'overdue' }])
  const user = asStudent('/assignments')
  await user.click(await screen.findByRole('button', { name: '上交文件' }))
  expect(screen.getByText(/记为迟交/)).toBeVisible()
  const submit = screen.getByRole('button', { name: '确认上交' })
  await user.click(submit)
  expect(await screen.findByRole('alert')).toHaveTextContent('请先选择文件')
  const input = screen.getByLabelText('作业文件')
  await user.upload(input, new File([], 'empty.txt'))
  await user.click(submit)
  expect(await screen.findByRole('alert')).toHaveTextContent('空文件')
  await user.upload(input, new File(['替换空文件'], 'answer.txt'))
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  await user.upload(input, new File([new Uint8Array(20 * 1024 * 1024 + 1)], 'large.zip'))
  await user.click(submit)
  expect(await screen.findByRole('alert')).toHaveTextContent('20 MiB')
  expect(http.history.post).toHaveLength(0)
})

it('老师按名单查收，已交文件可下载，未交学生无下载入口', async () => {
  http.onGet('/classes').reply(200, [{ ...ownedClass, student_count: 2 }])
  http.onGet('/assignments').reply(200, [{ ...published, student_count: 2, submitted_count: 1 }])
  http.onGet('/assignments/3/submissions').reply(200, [
    { student: { id: 1, name: '小陈', username: 'chen' }, submission: { ...receipt, late: true } },
    { student: { id: 2, name: '小王', username: 'wang' }, submission: null },
  ])
  const user = asTeacher('/assignments')
  await user.click(await screen.findByRole('button', { name: '收件 1 / 2' }))
  const dialog = within(screen.getByRole('dialog'))
  expect(await dialog.findByText('小陈')).toBeVisible()
  expect(dialog.getByText('迟交')).toBeVisible()
  expect(dialog.getByText('小王')).toBeVisible()
  expect(dialog.getByText('未上交')).toBeVisible()
  expect(dialog.getAllByRole('link', { name: '下载文件' })).toHaveLength(1)
  expect(screen.queryByRole('button', { name: '上交文件' })).not.toBeInTheDocument()
})

it('老师按收件进度筛选，发布时默认选中当前查看的教学班', async () => {
  const otherClass = { ...ownedClass, id: 2, name: '软件工程二班' }
  http.onGet('/classes').reply(200, [ownedClass, otherClass])
  http.onGet('/assignments?class_id=2').reply(200, [])
  const user = asTeacher('/assignments?class_id=2')
  await user.click(await screen.findByRole('button', { name: '发布作业' }))
  expect(screen.getByLabelText('所属教学班')).toHaveValue('2')
  expect(screen.getByRole('option', { name: '已收齐' })).toHaveValue('submitted')
  expect(screen.getByRole('option', { name: '待收齐' })).toHaveValue('pending')
})

it('学生按任课老师区分同名教学班，核对作业归属后再上交', async () => {
  const sameName = { ...classroom, teacher_name: '周老师', id: 2 }
  http.onGet('/classes').reply(200, [classroom, sameName])
  http.onGet('/assignments').reply(200, [{ ...assignment, class_id: 2 }])
  const user = asStudent('/assignments')
  const row = await screen.findByRole('listitem')
  expect(row).toHaveTextContent('软件工程一班 · 周老师')
  expect(screen.getByRole('option', { name: '软件工程一班 · 林老师' })).toHaveValue('1')
  expect(screen.getByRole('option', { name: '软件工程一班 · 周老师' })).toHaveValue('2')
  await user.click(screen.getByRole('button', { name: '上交文件' }))
  expect(screen.getByRole('dialog')).toHaveTextContent('软件工程一班 · 周老师')
})

it('中文选词期间暂停搜索，最后一次输入后等待 300 毫秒才查询', async () => {
  http.onGet('/classes').reply(200, [classroom])
  http.onGet(/^\/assignments/).reply(200, [assignment])
  asStudent('/assignments')
  await screen.findByText('索引实验')
  const input = screen.getByRole('searchbox')
  http.resetHistory()
  vi.useFakeTimers()
  try {
    fireEvent.compositionStart(input)
    fireEvent.change(input, { target: { value: 'suo' } })
    await act(() => vi.advanceTimersByTimeAsync(500))
    expect(http.history.get).toHaveLength(0)
    fireEvent.compositionEnd(input, { target: { value: '索' } })
    await act(() => vi.advanceTimersByTimeAsync(200))
    fireEvent.change(input, { target: { value: '索引' } })
    expect(input).toHaveValue('索引')
    await act(() => vi.advanceTimersByTimeAsync(299))
    expect(http.history.get).toHaveLength(0)
    await act(() => vi.advanceTimersByTimeAsync(1))
    expect(http.history.get.map(req => req.url)).toEqual(['/assignments?q=' + encodeURIComponent('索引')])
  } finally {
    vi.useRealTimers()
  }
})
