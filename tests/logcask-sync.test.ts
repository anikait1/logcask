import { test, expect, afterEach } from "bun:test"
import { LogCaskSync, LogCaskReadOnlyError, LogCaskInvalidExtensionError } from "../src"
import { unlinkSync } from "node:fs"

const TEST_DB = "test-sync.logcask"

afterEach(() => {
  try {
    unlinkSync(TEST_DB)
  } catch {
    // ignore if file doesn't exist
  }
})

test("put and get a value", () => {
  const db = LogCaskSync(TEST_DB)
  
  db.set("key1", "value1")
  const result = db.get("key1")
  
  expect(result).toBe("value1")
  db.close()
})

test("get non-existent key returns null", () => {
  const db = LogCaskSync(TEST_DB)
  
  const result = db.get("missing")
  
  expect(result).toBeNull()
  db.close()
})

test("put overwrites existing key", () => {
  const db = LogCaskSync(TEST_DB)
  
  db.set("key", "first")
  db.set("key", "second")
  const result = db.get("key")
  
  expect(result).toBe("second")
  db.close()
})

test("multiple keys", () => {
  const db = LogCaskSync(TEST_DB)
  
  db.set("a", "1")
  db.set("b", "2")
  db.set("c", "3")
  
  expect(db.get("a")).toBe("1")
  expect(db.get("b")).toBe("2")
  expect(db.get("c")).toBe("3")
  db.close()
})

test("sync flushes to disk", () => {
  const db = LogCaskSync(TEST_DB)
  
  db.set("key", "value")
  db.sync()
  
  expect(db.get("key")).toBe("value")
  db.close()
})

test("syncOnPut option", () => {
  const db = LogCaskSync(TEST_DB, { syncOnPut: true })
  
  db.set("key", "value")
  expect(db.get("key")).toBe("value")
  db.close()
})

test("read mode throws on put", () => {
  const db = LogCaskSync(TEST_DB)
  db.set("key", "value")
  db.close()

  const readDb = LogCaskSync(TEST_DB, { mode: "read" })
  expect(() => readDb.set("key", "new")).toThrow(LogCaskReadOnlyError)
  readDb.close()
})

test("read mode throws on sync", () => {
  const db = LogCaskSync(TEST_DB)
  db.set("key", "value")
  db.close()

  const readDb = LogCaskSync(TEST_DB, { mode: "read" })
  expect(() => readDb.sync()).toThrow(LogCaskReadOnlyError)
  readDb.close()
})

test("persists data across restarts", () => {
  const db = LogCaskSync(TEST_DB)
  db.set("key1", "value1")
  db.set("key2", "value2")
  db.close()

  const db2 = LogCaskSync(TEST_DB)
  expect(db2.get("key1")).toBe("value1")
  expect(db2.get("key2")).toBe("value2")
  db2.close()
})

test("latest value wins on reload", () => {
  const db = LogCaskSync(TEST_DB)
  db.set("key", "first")
  db.set("key", "second")
  db.set("key", "third")
  db.close()

  const db2 = LogCaskSync(TEST_DB)
  expect(db2.get("key")).toBe("third")
  db2.close()
})

test("throws on invalid file extension", () => {
  expect(() => LogCaskSync("test.db")).toThrow(LogCaskInvalidExtensionError)
  expect(() => LogCaskSync("test")).toThrow(LogCaskInvalidExtensionError)
  expect(() => LogCaskSync("test.logcask.bak")).toThrow(LogCaskInvalidExtensionError)
})
