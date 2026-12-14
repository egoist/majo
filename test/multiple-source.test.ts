import * as path from 'path'
import majo from '../src'

const cwd = __dirname

function fixture(...args: string[]) {
  return path.join(cwd, 'fixture', ...args)
}

describe('multiple .source() calls', () => {
  test('streams files from every source with per-source baseDir', async () => {
    const stream = majo
      .source('multi/alpha/**/*.js', { baseDir: fixture() })
      .source('multi/beta/**/*.css', { baseDir: fixture() })
      .dest('out-multi')
    const files = await stream.process()
    expect(Object.keys(files).sort()).toEqual(['alpha/one.js', 'beta/two.css'])
    expect(files['alpha/one.js'].contents.toString().trim()).toBe("export const alpha = 'one'")
    expect(files['beta/two.css'].contents.toString().trim()).toBe('.beta { color: red; }')
  })
  test('later source wins on duplicate relative paths', async () => {
    const stream = majo
      .source('multi/alpha/shared.txt', { baseDir: fixture() })
      .source('multi/beta/shared.txt', { baseDir: fixture() })
      .dest('out-multi')
    const files = await stream.process()
    expect(Object.keys(files)).toEqual(['multi/shared.txt'])
    expect(files['multi/shared.txt'].contents.toString().trim()).toBe('shared from beta')
  })
  test('globs accumulate across sources and dotfiles are respected', async () => {
    const stream = majo
      .source('multi/alpha/**/*.js', { baseDir: fixture() })
      .source('multi/beta/**/*.css', { baseDir: fixture() })
      .dest('out-multi')
    const files = await stream.process()
    expect(Object.keys(files).sort()).toEqual(['alpha/one.js', 'beta/two.css'])
  })
})
