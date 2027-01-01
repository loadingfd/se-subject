import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import MockAdapter from 'axios-mock-adapter'
import { MemoryRouter } from 'react-router-dom'
import { afterEach } from 'vitest'
import { api } from './api'
import App from './App'

export const http = new MockAdapter(api)
afterEach(() => http.reset())

export function visit(path: string) {
  const user = userEvent.setup()
  render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)
  return user
}

const task = {
  id: 3, class_id: 1, title: '索引实验', description: '第 4 章',
  due_at: '2026-09-10T00:00:00+00:00', priority: 'high', status: 'due_soon',
}

export const assignment = { ...task, submission: null }
export const published = { ...task, student_count: 1, submitted_count: 0 }

export const teacher = { id: 1, name: '林老师', username: 'lin', role: 'teacher' as const }
export const student = { id: 2, name: '小陈', username: 'chen', role: 'student' as const }

export const classroom = { id: 1, name: '软件工程一班', color: '#6658D3', teacher_name: '林老师', student_count: 1 }
export const ownedClass = { ...classroom, code: 'ABC23456' }

export function asTeacher(path: string) {
  http.onGet('/auth/session').reply(200, teacher)
  return visit(path)
}

export function asStudent(path: string) {
  http.onGet('/auth/session').reply(200, student)
  return visit(path)
}

export const statistics = {
  total: 4, submitted: 1, pending: 3, submission_rate: 25,
  by_status: { in_progress: 1, overdue: 1, due_soon: 1, submitted: 1 },
  by_priority: { high: 2, medium: 1, low: 1 },
  classes: [{ ...classroom, total: 4, submitted: 1, submission_rate: 25 }],
}

