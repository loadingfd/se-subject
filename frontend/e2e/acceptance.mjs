import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright'

const base = 'http://127.0.0.1:18085'
const env = { ...process.env, COMPOSE_PROJECT_NAME: 'taskflow_demo', WEB_PORT: '18085', DB_PORT: '15435' }
const compose = (...args) => execFileSync('docker', ['compose', ...args], { env, encoding: 'utf8' })
assert.equal(compose('port', 'web', '80').trim(), '127.0.0.1:18085')
assert.equal(compose('port', 'db', '5432').trim(), '127.0.0.1:15435')
assert.equal(compose('exec', '-T', 'db', 'psql', '-U', 'taskflow', '-Atc',
  'select count(*) from users').trim(), '0', '请使用空白的 taskflow_demo 演示库')

const browser = await chromium.launch({ channel: 'chrome' })
const desktop = { width: 1366, height: 900 }
const errors = []
const button = (scope, name) => scope.getByRole('button', { name, exact: true })
const dialog = page => page.getByRole('dialog')
const nav = (page, name) => page.getByRole('navigation').getByRole('link', { name, exact: true }).click()
const row = (page, title) => page.locator('.task-row').filter({ hasText: title })
const card = (page, name) => page.getByRole('article').filter({ hasText: name })
const text = (scope, value) => scope.getByText(value, { exact: true }).waitFor()
async function capture(page, name) {
  const size = page.viewportSize()
  const height = await page.evaluate(() => document.documentElement.scrollHeight)
  await page.mouse.move(0, 0)
  if (height > size.height) await page.setViewportSize({ ...size, height })
  await page.screenshot({ path: `frontend/test-results/s11-${name}.png`, animations: 'disabled' })
  await page.setViewportSize(size)
}
const url = path => base + '/api/' + path

async function get(page, path) {
  const response = await page.request.get(url(path))
  assert.equal(response.status(), 200, path)
  return response.json()
}

async function checkStatus(response, status) {
  const result = await response
  assert.equal(result.status(), status, new URL(result.url()).pathname)
  console.log(status, new URL(result.url()).pathname)
}

async function fits(page, width) {
  await page.setViewportSize({ width, height: 840 })
  const overflow = await page.evaluate(() => {
    const tooWide = element => element.scrollWidth > element.clientWidth + 1
    return [...document.querySelectorAll('html, dialog[open], .task-row')].filter(tooWide)
      .map(node => [node.tagName, node.clientWidth, node.scrollWidth])
  })
  assert.deepEqual(overflow, [], `${page.url()} at ${width}px: ${JSON.stringify(overflow)}`)
}

async function account(name, username, role) {
  const context = await browser.newContext({ locale: 'zh-CN', viewport: desktop })
  const page = await context.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror', error => errors.push(error.message))
  page.on('response', response => {
    if (response.status() >= 500) errors.push(response.status() + ' ' + response.url())
  })
  await page.goto(base)
  await button(page, '登录').waitFor()
  if (username === 'lin') {
    await capture(page, 'login')
    await fits(page, 320)
    await checkStatus(page.request.get(url('assignments')), 401)
    await page.setViewportSize(desktop)
  }
  const password = randomUUID()
  await button(page, '注册账号').click()
  await page.getByLabel(role).check()
  await page.getByLabel('姓名').fill(name)
  await page.getByLabel('账号').fill(username)
  await page.getByLabel('密码').fill(password)
  await button(page, '创建账号').click()
  await page.getByRole('heading', { name: '工作台' }).waitFor()
  await text(page.locator('header'), role)
  assert.equal((await get(page, 'auth/session')).username, username)
  return { page, password }
}

async function createClass(page, name, color) {
  await button(page, '新建教学班').click()
  await dialog(page).getByLabel('教学班名称').fill(name)
  await dialog(page).locator('label').filter({ has: page.getByRole('radio', { name: color }) }).click()
  await button(page, '创建教学班').click()
  const code = await card(page, name).locator('strong').innerText()
  assert.match(code, /^[A-Z0-9]{8}$/)
  const room = (await get(page, 'classes')).find(item => item.name === name)
  assert.equal(room.code, code)
  return room
}

async function join(page, room) {
  await nav(page, '班级')
  await button(page, '加入教学班').click()
  await dialog(page).getByLabel('班级码').fill(room.code.toLowerCase())
  await button(page, '确认加入').click()
  await card(page, room.name).waitFor()
  const details = await get(page, 'classes/' + room.id)
  assert(!('code' in details || 'students' in details))
  assert.equal(await page.getByText('班级码').count(), 0)
  assert.equal(await page.getByRole('button', { name: /新建|编辑|删除|学生名单/ }).count(), 0)
}

const start = Math.floor(Date.now() / 60000) * 60000
async function publish(page, room, title, hours, priority, description) {
  const due = new Date(start + hours * 3600000)
  const local = new Date(due.getTime() - due.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
  await button(page, '发布作业').click()
  const form = dialog(page)
  await form.getByLabel('作业标题').fill(title)
  await form.getByLabel('所属教学班').selectOption({ label: room.name })
  await form.getByLabel('截止时间').fill(local)
  await form.getByLabel('优先级').selectOption(priority)
  await form.getByLabel('作业描述').fill(description)
  if (hours === 48) {
    await fits(page, 320)
    await page.setViewportSize(desktop)
    await capture(page, 'publish')
  }
  await button(page, '确认发布').click()
  await row(page, title).waitFor()
  const item = (await get(page, 'assignments')).find(item => item.title === title)
  assert.equal(Date.parse(item.due_at), due.getTime())
  assert.equal(item.class_id, room.id)
  assert.equal(item.priority, priority)
  console.log('发布', title, hours, 'h', item.due_at)
  return item
}

async function download(scope, filename, bytes) {
  const [file] = await Promise.all([
    scope.page().waitForEvent('download'),
    scope.getByRole('link', { name: '下载文件' }).click(),
  ])
  assert.equal(file.suggestedFilename(), filename)
  assert(readFileSync(await file.path()).equals(bytes))
  console.log('下载原件一致', filename, bytes.length, 'bytes')
}

async function submit(page, task, file, late, retry = false) {
  await button(row(page, task.title), '上交文件').click()
  const form = dialog(page)
  const picker = form.getByLabel('作业文件')
  if (retry) {
    await fits(page, 320)
    await picker.setInputFiles({ ...file, buffer: Buffer.alloc(0) })
    await button(form, '确认上交').click()
    await text(form, '不能上交空文件')
    await page.setViewportSize(desktop)
  }
  await picker.setInputFiles(file)
  if (retry) {
    assert.equal(await form.getByRole('alert').count(), 0)
    await capture(page, 'upload')
  }
  await button(form, '确认上交').click()
  await text(form, '上交成功')
  await text(form, late ? '迟交' : '按时上交')
  await text(form, file.name)
  await button(form, '关闭').click()
  await button(row(page, task.title), '查看回执').waitFor()
  const receipt = (await get(page, 'assignments/' + task.id)).submission
  assert.equal(receipt.late, late)
  assert.equal(receipt.size, file.buffer.length)
  assert.equal(receipt.filename, file.name)
  console.log('上交', task.title, late ? '迟交' : '按时', file.name)
  return receipt
}

async function stats(page, rate, overdue) {
  await nav(page, '统计')
  const summary = page.getByRole('region', { name: '作业概览' })
  await text(summary, rate + '%')
  const counts = await summary.locator('a strong').allTextContents()
  assert.deepEqual(counts, [String(4 - rate / 25), '1', String(overdue)])
  assert.equal((await get(page, 'statistics')).submission_rate, rate)
  console.log('学生上交率', rate + '%', '待上交、即将截止、逾期', counts.join('/'))
}

async function refreshRoutes(page, role) {
  for (const [path, heading] of [
    ['/', '工作台'], ['/classes', '我的教学班'],
    ['/assignments', role === '老师' ? '已发布作业' : '我的作业'], ['/statistics', '作业统计'],
  ]) {
    await page.goto(base + path)
    await page.reload()
    await page.getByRole('heading', { name: heading, exact: true }).waitFor()
    await page.getByRole('status').waitFor({ state: 'hidden' })
    assert.equal(await page.getByRole('alert').count(), 0)
    await text(page.locator('header'), role)
    for (const width of [320, 390, 768, 1024, 1366]) await fits(page, width)
    if (path === '/assignments' && role === '学生') {
      await fits(page, 390)
      await capture(page, 'student-mobile')
    }
    await page.setViewportSize(desktop)
  }
  console.log(role, '四页刷新与宽度 320/390/768/1024/1366 检查通过')
}

try {
  console.log('Chrome', browser.version(), '独立项目 taskflow_demo')
  const { page: teacher } = await account('林老师', 'lin', '老师')
  await nav(teacher, '班级')
  const room = await createClass(teacher, '软件工程一班', '紫色')
  const other = await createClass(teacher, '软件工程二班', '绿色')
  assert.notEqual(room.code, other.code)
  await capture(teacher, 'classes')
  await nav(teacher, '作业')
  const later = await publish(teacher, room, '需求规格说明书', 48, 'medium', '提交 PDF，附用户故事与验收条件。')
  const soon = await publish(teacher, room, '用例图与用例说明', 12, 'low', '选取两个主要场景，标出参与者和系统边界。')
  const past = await publish(teacher, room, '测试用例设计', -1, 'medium', '整理边界值与异常输入，上传用例表格。')
  const older = await publish(teacher, room, '小组项目选题', -2, 'low', '用一页文档说明项目目标和分工。')
  const privateTask = await publish(teacher, other, '二班项目计划', 36, 'medium', '说明里程碑与负责人。')

  await button(teacher, '编辑' + soon.title).click()
  assert(await dialog(teacher).getByLabel('所属教学班').isDisabled())
  await dialog(teacher).getByLabel('优先级').selectOption('high')
  await button(teacher, '保存修改').click()
  await text(row(teacher, soon.title), '高')
  await teacher.getByRole('searchbox').fill('用例')
  await teacher.getByLabel('筛选教学班').selectOption(String(room.id))
  await teacher.getByLabel('筛选状态').selectOption('due_soon')
  await teacher.getByLabel('筛选优先级').selectOption('high')
  await row(teacher, soon.title).waitFor()
  assert.equal(await teacher.locator('.task-row').count(), 1)
  await button(teacher, '重置').click()
  await row(teacher, privateTask.title).waitFor()
  assert.equal(await teacher.locator('.task-row').count(), 5)
  console.log('老师按教学班发布、修改优先级、组合筛选和重置通过')

  const { page: student, password } = await account('陈晨', 'chen', '学生')
  const { page: peer } = await account('王宁', 'wang', '学生')
  const { page: outside } = await account('周老师', 'zhou', '老师')
  assert.deepEqual(await get(student, 'assignments'), [])
  await join(student, room)
  await join(peer, room)
  await checkStatus(peer.request.post(url('classes/join'), { data: { code: room.code } }), 409)
  await checkStatus(student.request.post(url('classes'), { data: { name: '无权限' } }), 403)
  await checkStatus(student.request.get(url('classes/' + other.id)), 404)
  await checkStatus(outside.request.get(url('classes/' + room.id)), 404)
  assert.deepEqual(await get(outside, 'assignments'), [])
  const hidden = 'assignments/' + privateTask.id
  await checkStatus(student.request.get(url(hidden)), 404)
  await checkStatus(student.request.post(url('assignments'), { data: {
    class_id: room.id, title: '无权限', due_at: later.due_at,
  } }), 403)
  const task = 'assignments/' + older.id
  await checkStatus(student.request.patch(url(task), { data: { title: '无权限' } }), 403)
  await checkStatus(student.request.delete(url(task)), 403)
  await checkStatus(student.request.get(url(task + '/submissions')), 403)
  await checkStatus(outside.request.get(url(task + '/submissions')), 404)
  await checkStatus(outside.request.patch(url(task), { data: { title: '无权限' } }), 404)

  await nav(teacher, '班级')
  await button(card(teacher, room.name), '学生名单').click()
  await text(dialog(teacher), '陈晨')
  await text(dialog(teacher), '王宁')
  await button(teacher, '关闭').click()
  await button(teacher, '删除' + room.name).click()
  await button(teacher, '确认删除').click()
  await text(dialog(teacher), '教学班仍有学生，不能删除')
  await button(teacher, '取消').click()
  await nav(student, '作业')
  await row(student, soon.title).waitFor()
  assert.deepEqual((await get(student, 'assignments')).map(item => item.id), [older.id, past.id, soon.id, later.id])
  assert.equal(await student.locator('.task-row').count(), 4)
  assert.equal(await row(student, privateTask.title).count(), 0)
  assert.equal(await student.getByRole('button', { name: /发布|编辑|删除|收件/ }).count(), 0)
  assert.equal(await student.getByRole('checkbox').count(), 0)
  console.log('两名学生同班，名单仅限本班老师，未入班和跨班均隔离')

  const report = { name: '项目选题.txt', mimeType: 'text/plain', buffer: Buffer.from('校园物品借用平台\n用户与权限设计\n') }
  const sheet = { name: '用例表.csv', mimeType: 'text/csv', buffer: Buffer.from('编号,预期\n1,通过\n2,失败\n') }
  await checkStatus(student.request.post(url(hidden + '/submissions'), { multipart: { file: report } }), 404)
  await checkStatus(student.request.post(url(task + '/submissions'), { data: { answer: '文本' } }), 400)
  for (const size of [20 * 1024 * 1024 + 1, 22 * 1024 * 1024]) {
    const result = await student.request.post(url(task + '/submissions'), {
      multipart: { file: { ...report, buffer: Buffer.alloc(size) } },
    })
    assert.equal(result.status(), 413)
    assert.match((await result.json()).error.message, /20 MiB/)
  }
  console.log('文件超出 20 MiB 和请求超出 21 MiB 均返回 413')
  const first = await submit(student, older, report, true, true)
  await button(row(student, older.title), '查看回执').click()
  await download(dialog(student), report.name, report.buffer)
  await button(student, '关闭').click()
  await checkStatus(student.request.post(url(task + '/submissions'), { multipart: { file: sheet } }), 409)
  const source = 'submissions/' + first.id + '/file'
  await checkStatus(peer.request.get(url(source)), 404)
  await checkStatus(outside.request.get(url(source)), 404)
  assert.equal((await get(peer, task)).submission, null)
  assert.equal((await get(peer, 'statistics')).submitted, 0)
  await stats(student, 25, 1)
  await nav(student, '作业')
  await submit(student, past, sheet, true)
  await stats(student, 50, 0)
  await capture(student, 'statistics')
  await nav(student, '工作台')
  await text(student, '50%')
  await row(student, later.title).waitFor()
  await capture(student, 'student')

  await nav(teacher, '作业')
  await button(row(teacher, older.title), '收件 1 / 2').click()
  await text(dialog(teacher), '未上交')
  await text(dialog(teacher), '迟交')
  await capture(teacher, 'inbox')
  await fits(teacher, 320)
  await teacher.setViewportSize(desktop)
  await download(dialog(teacher), report.name, report.buffer)
  await nav(peer, '作业')
  await submit(peer, older, { ...report, name: '王宁选题.txt', buffer: Buffer.from('第二份作业') }, true)
  await button(teacher, '刷新').click()
  await text(dialog(teacher), '已收 2 / 2 份')
  await button(teacher, '关闭').click()
  await text(row(teacher, older.title), '已收齐')
  await submit(peer, later, { ...report, name: '需求说明.txt' }, false)
  await button(teacher, '删除' + older.title).click()
  await button(teacher, '确认删除').click()
  await text(dialog(teacher), '已有学生上交，不能删除作业')
  await button(teacher, '取消').click()
  await teacher.reload()
  await button(row(teacher, later.title), '收件 1 / 2').waitFor()
  await capture(teacher, 'teacher')
  const counts = await get(teacher, 'statistics')
  assert.equal(counts.submitted, 1)
  assert.equal(counts.submission_rate, 20)
  console.log('老师收齐 1/5，收齐率 20%，已收件作业不可删除')

  const sharedTab = await student.context().newPage()
  await sharedTab.goto(base + '/assignments')
  await row(sharedTab, older.title).waitFor()
  await button(student, '退出登录').click()
  await button(sharedTab, '登录').waitFor({ timeout: 5000 })
  assert.equal(await sharedTab.locator('.task-row').count(), 0)
  await button(student, '登录').waitFor()
  await checkStatus(student.request.get(url(source)), 401)
  await student.getByLabel('账号').fill('chen')
  await student.getByLabel('密码').fill(password)
  await button(student, '登录').click()
  await text(student, '50%')
  await row(sharedTab, older.title).waitFor({ timeout: 5000 })
  await sharedTab.close()
  console.log('同一浏览器的另一个标签页随退出和重新登录刷新')
  const snapshot = await get(student, 'assignments')
  compose('restart')
  compose('up', '-d', '--wait')
  assert.deepEqual(await get(student, 'assignments'), snapshot)
  assert.deepEqual(await get(teacher, 'statistics'), counts)
  await teacher.reload()
  await button(row(teacher, older.title), '收件 2 / 2').click()
  const entry = dialog(teacher).getByRole('listitem').filter({ hasText: '陈晨' })
  await download(entry, report.name, report.buffer)
  await button(teacher, '关闭').click()
  console.log('重启后会话、作业、进度和文件内容一致')
  await refreshRoutes(teacher, '老师')
  await refreshRoutes(student, '学生')
  await nav(teacher, '班级')
  await button(teacher, '删除' + other.name).click()
  await button(teacher, '确认删除').click()
  await text(dialog(teacher), '教学班仍有作业，不能删除')
  await button(teacher, '取消').click()
  await nav(teacher, '作业')
  await button(teacher, '删除' + privateTask.title).click()
  await button(teacher, '确认删除').click()
  await row(teacher, privateTask.title).waitFor({ state: 'detached' })
  await nav(teacher, '班级')
  await button(teacher, '删除' + other.name).click()
  await button(teacher, '确认删除').click()
  await card(teacher, other.name).waitFor({ state: 'detached' })
  assert.equal((await get(teacher, 'classes')).length, 1)
  assert.deepEqual(await get(student, 'assignments'), snapshot)
  assert.deepEqual(errors, [])
  console.log('无收件作业与空班删除成功，另一班数据不变。多账号验收通过。')
} finally {
  await browser.close()
}
