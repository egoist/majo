import path from 'path'
import { majo, glob, remove } from '../src'

test('main', async () => {
  const outputDir = path.join(__dirname, 'output/main')
  await remove(outputDir)
  const stream = await majo()
    .source('**', { baseDir: path.join(__dirname, 'fixture/source') })
    .dest('./output/main', { baseDir: __dirname })
  expect(
    await glob('**/*', { cwd: outputDir }).then(result => result.sort())
  ).toEqual(stream.fileList)
})

test('middleware', async () => {
  const stream = majo()
    .source('**', { baseDir: path.join(__dirname, 'fixture/source') })
    .use(({ files }) => {
      const contents = files['tmp.js'].contents.toString()
      files['tmp.js'].contents = Buffer.from(contents.replace(`'a'`, `'aaa'`))
    })

  await stream.process()

  expect(stream.fileContents('tmp.js')).toMatch(`const a = () => 'aaa'`)
})

test('filter', async () => {
  const stream = majo()

  stream
    .source('**', { baseDir: path.join(__dirname, 'fixture/source') })
    .filter(filepath => {
      return filepath !== 'should-filter.js'
    })

  await stream.process()

  expect(stream.fileList).toContain('tmp.js')
  expect(stream.fileList).not.toContain('should-filter.js')
})

test('stats', async () => {
  const stream = majo()

  stream.source('**/*.md', { baseDir: path.join(__dirname, 'fixture/stats') })

  await stream.process()

  expect(typeof stream.files['foo.md'].stats).toBe('object')
})

test('multiple sources', async () => {
  const stream = majo()

  stream
    .source('*.js', { baseDir: path.join(__dirname, 'fixture/source') })
    .source('*.md', { baseDir: path.join(__dirname, 'fixture/stats') })

  await stream.process()

  expect(stream.fileList).toEqual(['foo.md', 'should-filter.js', 'tmp.js'])
  // Each file remembers the base directory it was sourced from
  expect(stream.file('tmp.js').baseDir).toBe(
    path.resolve(__dirname, 'fixture/source')
  )
  expect(stream.file('foo.md').baseDir).toBe(
    path.resolve(__dirname, 'fixture/stats')
  )
})

test('multiple sources with dest', async () => {
  const outputDir = path.join(__dirname, 'output/multiple-sources')
  await remove(outputDir)

  const written: [string, string][] = []
  const stream = await majo()
    .source('*.js', {
      baseDir: path.join(__dirname, 'fixture/source'),
      onWrite: (from, to) => written.push([from, to])
    })
    .source('*.md', { baseDir: path.join(__dirname, 'fixture/stats') })
    .dest('./output/multiple-sources', { baseDir: __dirname })

  expect(stream.fileList).toEqual(['foo.md', 'should-filter.js', 'tmp.js'])
  expect(
    await glob('**/*', { cwd: outputDir }).then(result => result.sort())
  ).toEqual(stream.fileList)
  // onWrite only applies to files from the source call that set it
  expect(written.sort()).toEqual([
    ['should-filter.js', path.join(outputDir, 'should-filter.js')],
    ['tmp.js', path.join(outputDir, 'tmp.js')]
  ])
})

test('the last onWrite only receives its own files after renaming', async () => {
  const written: string[] = []
  await majo()
    .source('*.js', { baseDir: path.join(__dirname, 'fixture/source') })
    .source('*.md', {
      baseDir: path.join(__dirname, 'fixture/stats'),
      onWrite: name => written.push(name)
    })
    .use(ctx => {
      ctx.rename('tmp.js', 'renamed.js')
      ctx.rename('foo.md', 'notes.md')
    })
    .dest('./output/last-handler', { baseDir: __dirname })

  expect(written).toEqual(['notes.md'])
})

test('renamed generated files keep the default write handler', async () => {
  const written: string[] = []
  await majo()
    .source('*.md', {
      baseDir: path.join(__dirname, 'fixture/stats'),
      onWrite: name => written.push(name)
    })
    .use(ctx => {
      const { path, stats, contents } = ctx.file('foo.md')
      ctx.createFile('draft.md', { path, stats, contents })
      ctx.rename('draft.md', 'generated.md')
    })
    .dest('./output/generated', { baseDir: __dirname })

  expect(written.sort()).toEqual(['foo.md', 'generated.md'])
})

test('rename keeps the source base directory of each file', async () => {
  const stream = majo()

  stream
    .source('*.txt', { baseDir: path.join(__dirname, 'fixture/rename') })
    .source('*.md', { baseDir: path.join(__dirname, 'fixture/stats') })

  stream.use(ctx => {
    ctx.rename('a.txt', 'b/c.txt')
    ctx.rename('foo.md', 'notes/foo.md')
  })

  await stream.process()

  expect(stream.fileList).toEqual(['b/c.txt', 'notes/foo.md'])
  expect(stream.file('b/c.txt').path).toBe(
    path.resolve(__dirname, 'fixture/rename', 'b/c.txt')
  )
  expect(stream.file('notes/foo.md').path).toBe(
    path.resolve(__dirname, 'fixture/stats', 'notes/foo.md')
  )
})

test('rename', async () => {
  const stream = majo()

  stream.source('**/*', { baseDir: path.join(__dirname, 'fixture/rename') })

  stream.use(ctx => {
    ctx.rename('a.txt', 'b/c.txt')
  })

  await stream.process()

  expect(stream.fileList).toEqual(['b/c.txt'])
})
