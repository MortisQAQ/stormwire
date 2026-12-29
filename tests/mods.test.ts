import test from 'node:test'
import assert from 'node:assert/strict'
import { ModHost } from '../src/client/mod-host.ts'
import streak from '../src/mods/streak.mod.ts'
import type { ClientMod } from '../src/mods/api.ts'
import schema from '../schema/pack.v1.schema.json'
import { corrections, formats, defaults } from '../src/core/rules.ts'

test('the public schema advertises the same formats, corrections and defaults as the engine', () => {
  const fields = schema.properties.rules.properties
  assert.deepEqual(fields.format.enum, Object.keys(formats))
  assert.deepEqual(fields.onError.enum, Object.keys(corrections))
  assert.equal(fields.format.default, defaults.format)
  assert.equal(fields.onError.default, defaults.onError)
  assert.equal(fields.maxErrors.default, defaults.maxErrors)
})
test('the streak mod responds to correct keys, mistakes, countdowns and disabling it', () => {
  let hint = ''
  const host = new ModHost({} as HTMLElement, (text) => (hint = text), assert.fail)
  const flags = { streak: true }
  host.configure([streak], flags)
  const strike = (wrong = false) => host.dispatch({ type: 'key', key: 'a', wrong })
  for (let i = 0; i < 6; i++) strike()
  assert.match(hint, /6/)
  strike(true)
  assert.equal(hint, '')
  for (let i = 0; i < 7; i++) strike()
  assert.match(hint, /7/)
  host.dispatch({ type: 'count', remaining: 3 })
  assert.equal(hint, '')
  host.dispatch({ type: 'key', key: '我在', wrong: false })
  host.dispatch({ type: 'key', key: '这里等你', wrong: false })
  assert.match(hint, /6/)
  host.dispatch({ type: 'key', key: '错了', wrong: true })
  assert.equal(hint, '')
  host.configure([streak], { streak: false })
  for (let i = 0; i < 10; i++) strike()
  assert.equal(hint, '')
})
test('one faulty local effect cannot cancel dispatch to healthy extensions', () => {
  let called = 0,
    reported = 0,
    disposed = 0
  const host = new ModHost(
    {} as HTMLElement,
    () => {},
    (id) => {
      assert.equal(id, 'fault')
      reported++
    },
  )
  const bad: ClientMod = {
    id: 'fault',
    name: 'fault',
    enabledByDefault: false,
    activate: () => ({
      onEvent() {
        throw Error('illustrative fault')
      },
      dispose() {
        disposed++
      },
    }),
  }
  const good: ClientMod = {
    ...bad,
    id: 'healthy',
    activate: () => ({
      onEvent(e) {
        assert.ok(Object.isFrozen(e))
        called++
      },
    }),
  }
  host.configure([bad, good], { fault: true, healthy: true })
  host.dispatch({ type: 'reset' })
  host.dispatch({ type: 'start' })
  assert.equal(reported, 1)
  assert.equal(called, 2)
  assert.equal(disposed, 1)
  host.dispose()
  host.dispatch({ type: 'start' })
  assert.equal(called, 2)
})
