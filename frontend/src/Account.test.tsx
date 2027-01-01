import { screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { http, teacher, visit } from './test-utils'

it('未登录时只显示登录表单，登录失败后保留账号', async () => {
  http.onGet('/auth/session').reply(200, null)
  http.onPost('/auth/login').reply(401, { error: { message: '账号或密码不正确' } })
  const user = visit('/assignments')
  await user.type(await screen.findByLabelText('账号'), 'xiaolin')
  await user.type(screen.getByLabelText('密码'), 'wrong-password')
  await user.click(screen.getByRole('button', { name: '登录' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('账号或密码不正确')
  expect(screen.getByLabelText('账号')).toHaveValue('xiaolin')
  expect(http.history.get.map(req => req.url)).toEqual(['/auth/session'])
  expect(JSON.parse(http.history.post[0].data)).toEqual({ username: 'xiaolin', password: 'wrong-password' })
})

it('注册时选择老师身份，成功后显示登录身份并可退出', async () => {
  http.onGet('/auth/session').replyOnce(200, null).onGet('/auth/session').replyOnce(200, teacher)
    .onGet('/auth/session').reply(200, null)
  http.onPost('/auth/register').reply(201, teacher)
  http.onPost('/auth/logout').reply(204)
  const user = visit('/classes')
  await user.click(await screen.findByRole('button', { name: '注册账号' }))
  await user.click(screen.getByLabelText('老师'))
  await user.type(screen.getByLabelText('姓名'), ' 林老师 ')
  await user.type(screen.getByLabelText('账号'), 'lin')
  await user.type(screen.getByLabelText('密码'), 'pass-2027')
  await user.click(screen.getByRole('button', { name: '创建账号' }))
  expect(await screen.findByText('林老师')).toBeVisible()
  expect(JSON.parse(http.history.post[0].data)).toEqual({
    username: 'lin', name: '林老师', password: 'pass-2027', role: 'teacher',
  })
  await user.click(screen.getByRole('button', { name: '退出登录' }))
  expect(await screen.findByRole('button', { name: '登录' })).toBeVisible()
  expect(http.history.post[1].url).toBe('/auth/logout')
})

it('业务请求遇到会话过期时返回登录页', async () => {
  http.onGet('/auth/session').replyOnce(200, teacher).onGet('/auth/session').reply(200, null)
  http.onGet('/classes').reply(401, { error: { message: '请先登录' } })
  visit('/classes')
  expect(await screen.findByRole('button', { name: '登录' })).toBeVisible()
  expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
})
