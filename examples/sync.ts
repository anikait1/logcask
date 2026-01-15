import { LogCaskSync } from "../src"

const db = LogCaskSync("example-sync.logcask")

db.set("name", "LogCask")
db.set("version", "1.0.0")
db.set("author", "Anikait")

console.log("name:", db.get("name"))
console.log("version:", db.get("version"))
console.log("author:", db.get("author"))
console.log("missing:", db.get("missing"))

db.close()

// Reopen to verify persistence
const db2 = LogCaskSync("example-sync.logcask")

console.log("\nAfter reopen:")
console.log("name:", db2.get("name"))
console.log("version:", db2.get("version"))

db2.close()
