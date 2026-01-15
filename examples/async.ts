import { LogCaskAsync } from "../src"

const db = await LogCaskAsync("example.logcask")

await db.set("name", "LogCask")
await db.set("version", "1.0.0")
await db.set("author", "Anikait")

console.log("name:", await db.get("name"))
console.log("version:", await db.get("version"))
console.log("author:", await db.get("author"))
console.log("missing:", await db.get("missing"))

await db.close()

// Reopen to verify persistence
const db2 = await LogCaskAsync("example.logcask")

console.log("\nAfter reopen:")
console.log("name:", await db2.get("name"))
console.log("version:", await db2.get("version"))

await db2.close()
