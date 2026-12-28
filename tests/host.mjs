import { spawn } from 'node:child_process'
import { once } from 'node:events'

export async function hostGame() {
  const proc = spawn(process.execPath, ['build/host.cjs'], {
    env: { ...process.env, PORT: '0', HOST: '127.0.0.1' },
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const close = async () => {
    if (proc.exitCode === null && proc.signalCode === null) {
      const exited = once(proc, 'exit')
      proc.kill()
      await exited
    }
  }
  let timer
  try {
    const url = await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(Error('Waiting for a game host timed out. Did you build?')), 30000)
      proc.once('error', reject)
      proc.once('exit', (code) => reject(Error('Game server exited with ' + code)))
      proc.stdout.on('data', (chunk) => {
        const link = chunk.toString().match(/http:\/\/127\.0\.0\.1:\d+\//)
        if (link) resolve(link[0])
      })
    })
    return { url, close }
  } catch (error) {
    await close()
    throw error
  } finally {
    clearTimeout(timer)
  }
}
