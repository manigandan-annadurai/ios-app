import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const all = (text, find) => [...new Set([...text.matchAll(find)].map(m => m[1]))]
test('the iPhone and Android apps carry the same version, name and ID', async () => {
  const ios = read('../ios/App/App.xcodeproj/project.pbxproj'), android = read('../android/app/build.gradle')
  const config = JSON.parse(read('../capacitor.config.json'))
  const { brand } = await import('../src/overrides/config/brand.js')
  assert.deepEqual(all(ios, /MARKETING_VERSION = ([\d.]+)/g), all(android, /versionName "([\d.]+)"/g))
  assert.deepEqual(all(ios, /CURRENT_PROJECT_VERSION = (\d+)/g), all(android, /versionCode (\d+)/g))
  assert.deepEqual(all(ios, /PRODUCT_BUNDLE_IDENTIFIER = ([\w.]+)/g), [config.appId, `${config.appId}.widget`])
  for (const path of ['../ios/App/Shared/Semippom.entitlements', '../ios/App/Shared/WidgetStore.swift']) assert.deepEqual(all(read(path), /(group\.[\w.]+)/g), [`group.${config.appId}`])
  assert.ok(read('../ios/App/SemippomWidget/Info.plist').includes(`<string>${brand.name}</string>`))
  assert.deepEqual(all(android, /applicationId "([\w.]+)"/g), [config.appId])
  assert.equal(config.appName, brand.name)
  assert.deepEqual(all(read('../android/app/src/main/res/values/strings.xml'), /name="app_name">([^<]+)/g), [brand.name])
  assert.ok(read('../ios/App/App/Info.plist').includes(`<string>${brand.name}</string>`))
})
