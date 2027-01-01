import { screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import { assignment, asStudent, asTeacher, http, published, statistics } from './test-utils'

it('学生工作台只显示本人上交入口', async () => {
  http.onGet('/statistics').reply(200, statistics)
  http.onGet('/assignments?status=pending').reply(200, [assignment])
  asStudent('/')
  expect(await screen.findByRole('heading', { name: '工作台' })).toBeVisible()
  expect(screen.getByText('TaskFlow')).toBeVisible()
  expect(screen.getByText('上交率')).toBeVisible()
  expect(screen.getByRole('button', { name: '上交文件' })).toBeVisible()
  expect(screen.queryByRole('button', { name: '发布作业' })).not.toBeInTheDocument()
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
})

it('工作台展示统计摘要，待上交、即将截止、已逾期可跳转到相应筛选', async () => {
  http.onGet('/statistics').reply(200, statistics)
  http.onGet('/assignments?status=pending').reply(200, [assignment])
  asStudent('/')
  expect(await screen.findByText('25%')).toBeVisible()
  expect(screen.getByRole('link', { name: /待上交/ })).toHaveTextContent('3')
  expect(screen.getByRole('link', { name: /即将截止/ })).toHaveAttribute('href', '/assignments?status=due_soon')
  expect(screen.getByRole('link', { name: /已逾期/ })).toHaveAttribute('href', '/assignments?status=overdue')
})

it('工作台只列最早的五份未上交作业，展示分班进度', async () => {
  const tasks = Array.from({ length: 6 }, (_, index) => ({ ...assignment, id: index + 1, title: `练习${index + 1}` }))
  http.onGet('/statistics').reply(200, { ...statistics, total: 8, submitted: 2, pending: 6,
    by_status: { in_progress: 0, overdue: 0, due_soon: 6, submitted: 2 },
    by_priority: { high: 8, medium: 0, low: 0 },
    classes: [{ ...statistics.classes[0], total: 8, submitted: 2 }],
  })
  http.onGet('/assignments?status=pending').reply(200, tasks)
  asStudent('/')
  expect(await screen.findByText('练习5')).toBeVisible()
  expect(screen.queryByText('练习6')).not.toBeInTheDocument()
  expect(screen.getByRole('progressbar', { name: '软件工程一班' })).toHaveAttribute('aria-valuenow', '25')
  expect(screen.getByText('2 / 8')).toBeVisible()
})

it('老师无班时引导建班，有班可发布作业', async () => {
  http.onGet('/statistics').replyOnce(200, {
    total: 0, submitted: 0, pending: 0, submission_rate: 0, classes: [],
    by_status: { submitted: 0, due_soon: 0, in_progress: 0, overdue: 0 },
    by_priority: { low: 0, medium: 0, high: 0 },
  }).onGet('/statistics').reply(200, statistics)
  http.onGet('/assignments?status=pending').reply(200, [])
  http.onGet('/classes').reply(200, [statistics.classes[0]])
  const user = asTeacher('/')
  await user.click(await screen.findByRole('link', { name: '新建教学班' }))
  expect(await screen.findByRole('heading', { name: '我的教学班' })).toBeVisible()
  await user.click(screen.getByRole('link', { name: '工作台' }))
  await user.click(await screen.findByRole('button', { name: '发布作业' }))
  expect(screen.getByRole('dialog')).toBeVisible()
  expect(screen.getByLabelText('所属教学班')).toHaveValue('1')
})

it('统计页按同一接口显示总量、分布和班级进度', async () => {
  http.onGet('/statistics').reply(200, statistics)
  asStudent('/statistics')
  expect(await screen.findByRole('heading', { name: '作业统计' })).toBeVisible()
  expect(screen.getByText('25%')).toBeVisible()
  expect(screen.getByText('已上交 1 / 4 份作业')).toBeVisible()
  const status = within(screen.getByRole('region', { name: '状态分布' }))
  expect(status.getByText('已逾期').parentElement).toHaveTextContent('1 份')
  expect(status.getByText('进行中').parentElement).toHaveTextContent('1 份')
  const priority = within(screen.getByRole('region', { name: '优先级分布' }))
  expect(priority.getByText('高').parentElement).toHaveTextContent('2 份')
  expect(priority.getByText('低').parentElement).toHaveTextContent('1 份')
  expect(screen.getByRole('progressbar', { name: '软件工程一班' })).toHaveAttribute('aria-valuenow', '25')
})

it('老师查看待收齐作业和班级进度时可以查收，不能替人上交', async () => {
  http.onGet('/statistics').reply(200, statistics)
  http.onGet('/assignments?status=pending').reply(200, [published])
  asTeacher('/')
  expect(await screen.findByRole('button', { name: '收件 0 / 1' })).toBeVisible()
  expect(screen.getByText('作业收齐率')).toBeVisible()
  expect(screen.getByRole('link', { name: /待收齐/ })).toHaveTextContent('3')
  expect(screen.getByRole('link', { name: /软件工程一班/ })).toHaveAttribute('href', '/assignments?class_id=1')
  expect(screen.queryByRole('button', { name: '上交文件' })).not.toBeInTheDocument()
})

it('老师统计的分母为作业总数，已收齐与待收齐按作业区分', async () => {
  http.onGet('/statistics').reply(200, statistics)
  asTeacher('/statistics')
  expect(await screen.findByText('已收齐 1 / 4 份作业')).toBeVisible()
  const status = within(screen.getByRole('region', { name: '状态分布' }))
  expect(status.getByText('已收齐').parentElement).toHaveTextContent('1 份')
  expect(screen.queryByText('已上交')).not.toBeInTheDocument()
})

it('旧版课程页书签回到工作台，未入班学生可前往加入教学班', async () => {
  http.onGet('/statistics').reply(200, { ...statistics, classes: [] })
  http.onGet('/assignments?status=pending').reply(200, [])
  asStudent('/courses')
  expect(await screen.findByRole('link', { name: '加入教学班' })).toHaveAttribute('href', '/classes')
  expect(screen.queryByRole('link', { name: '课程' })).not.toBeInTheDocument()
})
