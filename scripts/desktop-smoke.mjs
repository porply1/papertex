import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import electron from 'electron'
import { _electron } from 'playwright-core'

const root = fileURLToPath(new URL('../', import.meta.url))

async function openEditor(t) {
  const sandbox = await mkdtemp(path.join(os.tmpdir(), 'papertex-desktop-'))
  const project = path.join(sandbox, 'paper')
  const userData = path.join(sandbox, 'profile')
  const file = path.join(project, 'main.tex')
  let desktop
  t.after(async () => {
    if (desktop) {
      if (desktop.process().exitCode === null) {
        const exited = desktop.waitForEvent('close', { timeout: 3000 }).catch(() => {})
        await desktop.evaluate(({ app }) => app.exit(0)).catch(() => {})
        await exited
      }
    }
    await rm(sandbox, { recursive: true, force: true, maxRetries: 5 })
  })
  await mkdir(project)
  await mkdir(userData)
  await writeFile(file, 'old')
  await writeFile(path.join(userData, 'settings.json'), JSON.stringify({ recentProject: project }))

  const env = { ...process.env, XDG_CONFIG_HOME: sandbox, HOME: sandbox }
  delete env.VITE_DEV_SERVER_URL
  // Honor Xvfb even when the parent environment also advertises Wayland.
  const platformArgs = process.platform === 'linux' && env.DISPLAY ? ['--ozone-platform=x11'] : []
  desktop = await _electron.launch({
    executablePath: electron,
    args: [...platformArgs, '--disable-gpu', '--user-data-dir=' + userData, root],
    env,
  })
  assert.equal(await desktop.evaluate(({ app }) => app.getPath('userData')), userData)
  const page = await desktop.firstWindow()
  page.setDefaultTimeout(8000)
  const lines = page.locator('.monaco-editor .view-lines').first()
  await lines.click()
  await page.keyboard.press('Control+End')
  return { desktop, page, project, file }
}

for (const action of ['close', 'quit']) {
  test('pending text is saved on immediate ' + action, async (t) => {
    const { desktop, page, file } = await openEditor(t)
    await page.keyboard.type(' edit')
    const closed = page.waitForEvent('close')
    await desktop.evaluate(({ BrowserWindow, app }, action) => {
      if (action === 'quit') app.quit()
      else BrowserWindow.getAllWindows()[0].close()
    }, action)
    await closed
    assert.equal(await readFile(file, 'utf8'), 'old edit')
  })
}

test('F5 reloads clean tabs and uses the new text as the save baseline', async (t) => {
  const { desktop, page, file } = await openEditor(t)
  await desktop.evaluate(({ dialog }) => {
    dialog.showMessageBox = async () => ({ response: 0 })
  })
  await writeFile(file, 'agent')
  await page.keyboard.press('F5')
  await page.locator('.view-lines').getByText('agent', { exact: true }).waitFor()
  await page.keyboard.press('Control+End')
  await page.keyboard.type(' edit')
  await page.locator('.save-state--saving').waitFor()
  await page.locator('.save-state--saved').waitFor()
  assert.equal(await readFile(file, 'utf8'), 'agent edit')
})

test('cancel keeps both edits, then explicit confirmation saves a backup', async (t) => {
  const { desktop, page, project, file } = await openEditor(t)
  await desktop.evaluate(({ dialog }) => {
    dialog.showMessageBox = async () => ({ response: 0 })
  })
  await writeFile(file, 'agent')
  await page.keyboard.type(' edit')
  await page.keyboard.press('F5')
  await page.locator('.save-state--error').waitFor()
  assert.equal(await readFile(file, 'utf8'), 'agent')
  assert.deepEqual(await readdir(project), ['main.tex'])
  await desktop.evaluate(({ BrowserWindow, dialog }) => {
    dialog.showMessageBox = async () => ({ response: 1 })
    BrowserWindow.getAllWindows()[0].webContents.send('menu:action', 'save')
  })
  await page.locator('.save-state--saved').waitFor()
  assert.equal(await readFile(file, 'utf8'), 'old edit')
  const backup = (await readdir(project)).find((name) => name.endsWith('.bak'))
  assert.ok(backup)
  assert.equal(await readFile(path.join(project, backup), 'utf8'), 'agent')
})

test('failed save cancels close and allows retry', async (t) => {
  const { desktop, page, file } = await openEditor(t)
  await desktop.evaluate(({ dialog }) => {
    dialog.showMessageBox = async () => ({ response: 0 })
  })
  await rm(file)
  await page.keyboard.type(' edit')
  await desktop.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close())
  await page.locator('.save-state--error').waitFor()
  assert.equal(page.isClosed(), false)
  await writeFile(file, 'old')
  const closed = page.waitForEvent('close')
  await desktop.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close())
  await closed
  assert.equal(await readFile(file, 'utf8'), 'old edit')
})

test('Tab completes LaTeX commands, advances arguments and still indents blank lines', async (t) => {
  const { page, file } = await openEditor(t)
  await page.keyboard.press('Control+a')
  await page.keyboard.type('\\sec')
  await page.keyboard.press('Tab')
  await page.keyboard.type('Intro')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await page.keyboard.type('\\frac')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.type('x')
  await page.keyboard.press('Tab')
  await page.keyboard.type('y')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  await page.keyboard.type('done')
  await page.keyboard.press('Enter')
  await page.keyboard.type('\\begin{equ')
  await page.keyboard.press('Tab')
  await page.keyboard.type('E=mc^2')
  await page.locator('.save-state--saving').waitFor()
  await page.locator('.save-state--saved').waitFor()
  const text = await readFile(file, 'utf8')
  const lines = text.split(/\r?\n/)
  assert.deepEqual(lines.slice(0, 2), ['\\section{Intro}', '\\frac{x}{y}'])
  assert.match(lines[2], /^[ \t]+done$/)
  assert.deepEqual(lines.slice(3).map((line) => line.trim()), [
    '\\begin{equation}', 'E=mc^2', '\\end{equation}',
  ])
})
