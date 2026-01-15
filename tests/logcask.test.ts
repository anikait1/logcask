import { test, expect, afterEach } from "bun:test"
import { LogCaskAsync, LogCaskReadOnlyError, LogCaskInvalidExtensionError } from "../src"
import { unlink } from "node:fs/promises"

const TEST_DB = "test.logcask"

afterEach(async () => {
  try {
    await unlink(TEST_DB)
  } catch {
    // ignore if file doesn't exist
  }
})

test("put and get a value", async () => {
  const db = await LogCaskAsync(TEST_DB)
  
  await db.set("key1", "value1")
  const result = await db.get("key1")
  
  expect(result).toBe("value1")
  await db.close()
})

test("get non-existent key returns null", async () => {
  const db = await LogCaskAsync(TEST_DB)
  
  const result = await db.get("missing")
  
  expect(result).toBeNull()
  await db.close()
})

test("put overwrites existing key", async () => {
  const db = await LogCaskAsync(TEST_DB)
  
  await db.set("key", "first")
  await db.set("key", "second")
  const result = await db.get("key")
  
  expect(result).toBe("second")
  await db.close()
})

test("multiple keys", async () => {
  const db = await LogCaskAsync(TEST_DB)
  
  await db.set("a", "1")
  await db.set("b", "2")
  await db.set("c", "3")
  
  expect(await db.get("a")).toBe("1")
  expect(await db.get("b")).toBe("2")
  expect(await db.get("c")).toBe("3")
  await db.close()
})

test("sync flushes to disk", async () => {
  const db = await LogCaskAsync(TEST_DB)
  
  await db.set("key", "value")
  await db.sync()
  
  expect(await db.get("key")).toBe("value")
  await db.close()
})

test("syncOnPut option", async () => {
  const db = await LogCaskAsync(TEST_DB, { syncOnPut: true })
  
  await db.set("key", "value")
  expect(await db.get("key")).toBe("value")
  await db.close()
})

test("read mode throws on put", async () => {
  const db = await LogCaskAsync(TEST_DB)
  await db.set("key", "value")
  await db.close()

  const readDb = await LogCaskAsync(TEST_DB, { mode: "read" })
  expect(readDb.set("key", "new")).rejects.toBeInstanceOf(LogCaskReadOnlyError)
  await readDb.close()
})

test("read mode throws on sync", async () => {
  const db = await LogCaskAsync(TEST_DB)
  await db.set("key", "value")
  await db.close()

  const readDb = await LogCaskAsync(TEST_DB, { mode: "read" })
  expect(readDb.sync()).rejects.toBeInstanceOf(LogCaskReadOnlyError)
  await readDb.close()
})

test("persists data across restarts", async () => {
  const db = await LogCaskAsync(TEST_DB)
  await db.set("key1", "value1")
  await db.set("key2", "value2")
  await db.close()

  const db2 = await LogCaskAsync(TEST_DB)
  expect(await db2.get("key1")).toBe("value1")
  expect(await db2.get("key2")).toBe("value2")
  await db2.close()
})

test("latest value wins on reload", async () => {
  const db = await LogCaskAsync(TEST_DB)
  await db.set("key", "first")
  await db.set("key", "second")
  await db.set("key", "third")
  await db.close()

  const db2 = await LogCaskAsync(TEST_DB)
  expect(await db2.get("key")).toBe("third")
  await db2.close()
})

test("throws on invalid file extension", async () => {
  expect(LogCaskAsync("test.db")).rejects.toBeInstanceOf(LogCaskInvalidExtensionError)
  expect(LogCaskAsync("test")).rejects.toBeInstanceOf(LogCaskInvalidExtensionError)
  expect(LogCaskAsync("test.logcask.bak")).rejects.toBeInstanceOf(LogCaskInvalidExtensionError)
})
