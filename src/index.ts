import fs from "node:fs/promises"
import { openSync, readSync, writeSync, fsyncSync, closeSync, fstatSync } from "node:fs"

/**
 * Entry format on disk:
 *   [timestamp: 4 bytes][key_size: 4 bytes][value_size: 4 bytes][key][value]
 */
const HEADER_SIZE = 12

function encodeEntry(key: string, value: string): { buffer: Buffer; keySize: number; valueSize: number; timestamp: number } {
  const timestamp = Math.floor(Date.now() / 1000)
  const keySize = Buffer.byteLength(key)
  const valueSize = Buffer.byteLength(value)

  const buffer = Buffer.alloc(HEADER_SIZE + keySize + valueSize)

  buffer.writeUInt32LE(timestamp, 0)
  buffer.writeUInt32LE(keySize, 4)
  buffer.writeUInt32LE(valueSize, 8)
  buffer.write(key, HEADER_SIZE, "utf-8")
  buffer.write(value, HEADER_SIZE + keySize, "utf-8")

  return { buffer, keySize, valueSize, timestamp }
}

function decodeValue(buffer: Buffer): string {
  return buffer.toString("utf-8")
}

interface KeyDirEntry {
  fileId: string
  valueSize: number
  valuePosition: number
  timestamp: number
}

export type OpenMode = "read" | "write"

export interface OpenOptions {
  mode?: OpenMode
  syncOnPut?: boolean
}

export class LogCaskReadOnlyError extends Error {
  constructor(operation: string) {
    super(`Cannot ${operation} in read-only mode`)
    this.name = "LogCaskReadOnlyError"
  }
}

export class LogCaskInvalidExtensionError extends Error {
  constructor(path: string) {
    super(`Invalid file extension: "${path}" must end with .logcask`)
    this.name = "LogCaskInvalidExtensionError"
  }
}

export interface LogCaskAsyncHandle {
  get(key: string): Promise<string | null>
  set(key: string, value: string): Promise<void>
  sync(): Promise<void>
  close(): Promise<void>
}

export interface LogCaskSyncHandle {
  get(key: string): string | null
  set(key: string, value: string): void
  sync(): void
  close(): void
}

function LogCask(path: string, options: OpenOptions = {}) {
  if (!path.endsWith(".logcask")) {
    throw new LogCaskInvalidExtensionError(path)
  }

  const { mode = "write", syncOnPut = false } = options
  const isReadOnly = mode === "read"
  const keyDir = new Map<string, KeyDirEntry>()
  let writePosition = 0

  async function loadKeyDir() {
    const file = Bun.file(path)
    const fileSize = file.size

    if (fileSize === 0) return

    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)
    let position = 0

    while (position < fileSize) {
      const timestamp = buffer.readUInt32LE(position)
      const keySize = buffer.readUInt32LE(position + 4)
      const valueSize = buffer.readUInt32LE(position + 8)

      const key = buffer.toString("utf-8", position + HEADER_SIZE, position + HEADER_SIZE + keySize)

      keyDir.set(key, {
        fileId: path,
        valueSize,
        valuePosition: position + HEADER_SIZE + keySize,
        timestamp,
      })

      position += HEADER_SIZE + keySize + valueSize
    }

    writePosition = position
  }

  function loadKeyDirSync(fd: number) {
    const stat = fstatSync(fd)
    const fileSize = stat.size

    if (fileSize === 0) return

    const buffer = Buffer.alloc(fileSize)
    readSync(fd, buffer, 0, fileSize, 0)
    let position = 0

    while (position < fileSize) {
      const timestamp = buffer.readUInt32LE(position)
      const keySize = buffer.readUInt32LE(position + 4)
      const valueSize = buffer.readUInt32LE(position + 8)

      const key = buffer.toString("utf-8", position + HEADER_SIZE, position + HEADER_SIZE + keySize)

      keyDir.set(key, {
        fileId: path,
        valueSize,
        valuePosition: position + HEADER_SIZE + keySize,
        timestamp,
      })

      position += HEADER_SIZE + keySize + valueSize
    }

    writePosition = position
  }

  function getEntry(key: string): { buffer: Buffer; valuePosition: number } | null {
    const entry = keyDir.get(key)
    if (!entry) return null
    return { buffer: Buffer.alloc(entry.valueSize), valuePosition: entry.valuePosition }
  }

  function prepareSet(key: string, value: string) {
    if (isReadOnly) {
      throw new LogCaskReadOnlyError("set")
    }
    return encodeEntry(key, value)
  }

  function commitSet(key: string, keySize: number, valueSize: number, timestamp: number, bufferLength: number) {
    keyDir.set(key, {
      fileId: path,
      valueSize,
      valuePosition: writePosition + HEADER_SIZE + keySize,
      timestamp,
    })
    writePosition += bufferLength
  }

  function checkSync() {
    if (isReadOnly) {
      throw new LogCaskReadOnlyError("sync")
    }
  }

  return {
    isReadOnly,
    syncOnPut,
    loadKeyDir,
    loadKeyDirSync,
    getEntry,
    prepareSet,
    commitSet,
    checkSync,
    decodeValue,
  }
}

export async function LogCaskAsync(path: string, options: OpenOptions = {}): Promise<LogCaskAsyncHandle> {
  const cask = LogCask(path, options)
  const file = await fs.open(path, cask.isReadOnly ? "r" : "a+")

  await cask.loadKeyDir()

  async function get(key: string): Promise<string | null> {
    const entry = cask.getEntry(key)
    if (!entry) return null

    await file.read(entry.buffer, 0, entry.buffer.length, entry.valuePosition)
    return cask.decodeValue(entry.buffer)
  }

  async function set(key: string, value: string): Promise<void> {
    const { buffer, keySize, valueSize, timestamp } = cask.prepareSet(key, value)

    await file.write(buffer)

    if (cask.syncOnPut) {
      await file.sync()
    }

    cask.commitSet(key, keySize, valueSize, timestamp, buffer.length)
  }

  async function sync(): Promise<void> {
    cask.checkSync()
    await file.sync()
  }

  async function close(): Promise<void> {
    if (!cask.isReadOnly) {
      await file.sync()
    }
    await file.close()
  }

  return { get, set, sync, close }
}

export function LogCaskSync(path: string, options: OpenOptions = {}): LogCaskSyncHandle {
  const cask = LogCask(path, options)
  const fd = openSync(path, cask.isReadOnly ? "r" : "a+")

  cask.loadKeyDirSync(fd)

  function get(key: string): string | null {
    const entry = cask.getEntry(key)
    if (!entry) return null

    readSync(fd, entry.buffer, 0, entry.buffer.length, entry.valuePosition)
    return cask.decodeValue(entry.buffer)
  }

  function set(key: string, value: string): void {
    const { buffer, keySize, valueSize, timestamp } = cask.prepareSet(key, value)

    writeSync(fd, buffer)

    if (cask.syncOnPut) {
      fsyncSync(fd)
    }

    cask.commitSet(key, keySize, valueSize, timestamp, buffer.length)
  }

  function sync(): void {
    cask.checkSync()
    fsyncSync(fd)
  }

  function close(): void {
    if (!cask.isReadOnly) {
      fsyncSync(fd)
    }
    closeSync(fd)
  }

  return { get, set, sync, close }
}
