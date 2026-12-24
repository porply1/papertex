import { runCli, formatResult } from './lib/cli'

const argv = process.argv.slice(2)
void runCli(argv).then(({ exitCode, result }) => {
  process.exitCode = exitCode
  if (argv.includes('--json')) {
    console.log(JSON.stringify(result))
  } else {
    const print = exitCode === 0 ? console.log : console.error
    print(formatResult(result))
  }
})
