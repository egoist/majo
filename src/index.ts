import path from 'path'
import fs from 'fs-extra'
import { EventEmitter } from 'events'
import glob from 'fast-glob'
import isBinary from 'istextorbinary'
import slash from 'slash'

export interface File {
  path: string
  contents: Buffer
  cwd?: string
  base?: string
}

export interface Options {
  baseDir?: string
  onWrite?: (file: File, stream: Majo) => void | Promise<void>
  [key: string]: any
}

interface SourceEntry {
  patterns: string[]
  options: Options
}

type Middleware = (stream: Majo) => void | Promise<void>

export class Majo extends EventEmitter {
  files: { [filepath: string]: File }
  middlewares: Middleware[]
  sources: SourceEntry[]
  private _sourceOptions: Options

  constructor() {
    super()
    this.files = {}
    this.middlewares = []
    this.sources = []
    this._sourceOptions = {}
  }

  source(patterns: string | string[], options: Options = {}): this {
    const entry: SourceEntry = {
      patterns: Array.isArray(patterns) ? patterns : [patterns],
      options
    }
    this.sources.push(entry)
    this._sourceOptions = options
    return this
  }

  get sourceOptions(): Options {
    return this._sourceOptions
  }

  set sourceOptions(options: Options) {
    this._sourceOptions = options
    if (this.sources.length > 0) {
      this.sources[this.sources.length - 1].options = options
    }
  }

  use(fn: Middleware): this {
    this.middlewares.push(fn)
    return this
  }

  async process(): Promise<{ [filepath: string]: File }> {
    for (const fn of this.middlewares) {
      await fn(this)
    }
    return this.files
  }

  async dest(outDir: string, options: Options = {}): Promise<this> {
    const writtenFor = new Map<File, SourceEntry>()
    for (const entry of this.sources) {
      const baseDir = entry.options.baseDir || process.cwd()
      const filepaths = await glob(entry.patterns, {
        cwd: baseDir,
        dot: true
      })
      filepaths.sort()
      for (const filepath of filepaths) {
        const absolutePath = path.join(baseDir, filepath)
        const contents = await fs.readFile(absolutePath)
        const file: File = {
          path: filepath,
          contents,
          cwd: baseDir,
          base: baseDir
        }
        this.files[filepath] = file
        writtenFor.set(file, entry)
      }
    }
    for (const filepath of Object.keys(this.files)) {
      const file = this.files[filepath]
      const entry = writtenFor.get(file)
      const onWrite = (entry && entry.options.onWrite) || options.onWrite
      if (onWrite) {
        await onWrite(file, this)
      }
      const outPath = path.join(outDir, filepath)
      await fs.ensureDir(path.dirname(outPath))
      await fs.writeFile(outPath, file.contents)
      this.emit('write', file)
    }
    return this
  }

  create(options: Options = {}): Majo {
    const stream = new Majo()
    stream.sourceOptions = options
    return stream
  }

  isBinaryFile(file: File): boolean {
    return isBinary.isBinary(file.path, file.contents)
  }

  deleteFile(filepath: string): void {
    delete this.files[filepath]
  }

  renameFile(oldPath: string, newPath: string): void {
    if (this.files[oldPath]) {
      this.files[newPath] = this.files[oldPath]
      this.files[newPath].path = newPath
      delete this.files[oldPath]
    }
  }
}

const majo = new Majo()

export default majo
