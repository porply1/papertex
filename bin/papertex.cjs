#!/usr/bin/env node
const { existsSync } = require('node:fs')
const entry = require('node:path').join(__dirname, '../dist-electron/cli.js')
if (existsSync(entry)) {
  require(entry)
} else {
  const message = 'Run npm run build:electron before using the CLI.'
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify({ schemaVersion: 1, ok: false, code: 'NOT_BUILT', message }))
  } else {
    console.error(message)
  }
  process.exitCode = 4
}
