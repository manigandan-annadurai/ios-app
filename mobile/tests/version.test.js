import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
test('the iPhone and Android apps carry the same version', () => {
  const ios = read('../ios/App/App.xcodeproj/project.pbxproj')
  const android = read('../android/app/build.gradle')
  const [names, builds] = [/MARKETING_VERSION = ([\d.]+)/g, /CURRENT_PROJECT_VERSION = (\d+)/g].map(find => new Set([...ios.matchAll(find)].map(m => m[1])))
  assert.deepEqual([...names], [/versionName "([\d.]+)"/.exec(android)[1]])
  assert.deepEqual([...builds], [/versionCode (\d+)/.exec(android)[1]])
})
