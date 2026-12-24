import { writeFile } from 'node:fs/promises'

const port = process.argv[2] ?? '9224'
const outputPrefix = process.argv[3] ?? 'papertex-windows'
const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
const target = targets.find((item) => item.type === 'page')
if (!target) throw new Error('PaperTeX renderer target was not found')

const socket = new WebSocket(target.webSocketDebuggerUrl)
const pending = new Map()
let nextId = 0

await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve, { once: true })
  socket.addEventListener('error', reject, { once: true })
})

socket.addEventListener('message', (event) => {
  const message = JSON.parse(event.data)
  if (!message.id || !pending.has(message.id)) return
  const { resolve, reject } = pending.get(message.id)
  pending.delete(message.id)
  if (message.error) reject(new Error(message.error.message))
  else resolve(message.result)
})

function command(method, params = {}) {
  const id = ++nextId
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject })
    socket.send(JSON.stringify({ id, method, params }))
  })
}

async function evaluate(expression) {
  const result = await command('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text)
  return result.result.value
}

async function screenshot(suffix) {
  const result = await command('Page.captureScreenshot', { format: 'png' })
  await writeFile(`${outputPrefix}-${suffix}.png`, Buffer.from(result.data, 'base64'))
}

await command('Page.enable')
await command('Runtime.enable')
await screenshot('before')

const initial = await evaluate(`({
  title: document.title,
  project: document.querySelector('.project-switcher strong')?.textContent,
  compiler: document.querySelector('.compiler-settings')?.getAttribute('title'),
  editorVisible: Boolean(document.querySelector('.monaco-editor')),
  fatalText: document.body.innerText.includes('应用初始化失败')
})`)

await evaluate(`document.querySelector('.compile-button')?.click()`)
await new Promise((resolve) => setTimeout(resolve, 1_200))

for (let attempt = 0; attempt < 90; attempt += 1) {
  const stillCompiling = await evaluate(`Boolean(document.querySelector('.compile-button--stop'))`)
  if (!stillCompiling) break
  await new Promise((resolve) => setTimeout(resolve, 1_000))
}

await new Promise((resolve) => setTimeout(resolve, 1_000))
const final = await evaluate(`({
  result: document.querySelector('.result-status')?.textContent?.trim(),
  summary: document.querySelector('.compile-summary strong')?.textContent?.trim(),
  pdfVisible: Boolean(document.querySelector('.pdf-page canvas')),
  toast: document.querySelector('.toast span')?.textContent?.trim()
})`)
await screenshot('after')

console.log(JSON.stringify({ initial, final }, null, 2))
socket.close()
