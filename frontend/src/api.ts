import axios from 'axios'
import { useCallback, useEffect, useState } from 'react'

export const api = axios.create({ baseURL: '/api', timeout: 10000 })

export type User = { id: number; username: string; name: string; role: 'teacher' | 'student' }

export type Student = Omit<User, 'role'>
export type Classroom = {
  id: number; name: string; color: string; teacher_name: string; student_count: number; code?: string
}

export function classLabel(room: Classroom, rooms: Classroom[]) {
  return rooms.some(other => other.id !== room.id && other.name === room.name)
    ? `${room.name} · ${room.teacher_name}` : room.name
}

export function errorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    return error.response?.data?.error?.message ?? '请求失败，请检查连接后重试'
  }
  return error instanceof Error ? error.message : '操作失败，请重试'
}

export function useResource<T>(path: string) {
  const [version, setVersion] = useState(0)
  const [result, setResult] = useState<{ path: string; data?: T; error?: string }>()

  useEffect(() => {
    const controller = new AbortController()
    api.get<T>(path, { signal: controller.signal })
      .then(({ data }) => setResult({ path, data }))
      .catch(error => {
        if (!controller.signal.aborted) setResult({ path, error: errorMessage(error) })
      })
    return () => controller.abort()
  }, [path, version])

  return {
    data: result?.path === path ? result.data : undefined,
    error: result?.path === path ? result.error : undefined,
    reload: useCallback(() => setVersion(value => value + 1), []),
  }
}

export const priorities = { low: '低', medium: '中', high: '高' }
export function statuses(isTeacher: boolean) {
  return { in_progress: '进行中', due_soon: '即将截止', overdue: '已逾期', submitted: isTeacher ? '已收齐' : '已上交' }
}

export type Receipt = {
  id: number
  filename: string
  size: number
  submitted_at: string
  late: boolean
}

export type Assignment = {
  id: number
  class_id: number
  title: string
  description: string
  due_at: string
  priority: keyof typeof priorities
  submission?: Receipt | null
  student_count?: number
  submitted_count?: number
  status: keyof ReturnType<typeof statuses>
}

export type ClassProgress = Classroom & { total: number; submitted: number; submission_rate: number }

export type Statistics = {
  total: number
  submitted: number
  pending: number
  submission_rate: number
  by_status: Record<Assignment['status'], number>
  by_priority: Record<keyof typeof priorities, number>
  classes: ClassProgress[]
}
