# LogCask

A TypeScript implementation of [Bitcask](https://riak.com/assets/bitcask-intro.pdf) - a log-structured hash table for fast key/value storage.

This is a learning project to understand how databases work under the hood.

## Features

- **Append-only writes** - Fast sequential writes with no disk seeking
- **In-memory keydir** - O(1) key lookups pointing to disk locations
- **Persistence** - Data survives restarts by rebuilding keydir from disk
- **Sync & Async APIs** - Both `LogCaskSync` and `LogCaskAsync` available

## Installation

```bash
bun install
```

## Usage

### Async API

```typescript
import { LogCaskAsync } from "./src"

const db = await LogCaskAsync("data.logcask")

await db.set("key", "value")
console.log(await db.get("key")) // "value"

await db.sync()  // force fsync
await db.close() // flush and close
```

### Sync API

```typescript
import { LogCaskSync } from "./src"

const db = LogCaskSync("data.logcask")

db.set("key", "value")
console.log(db.get("key")) // "value"

db.sync()  // force fsync
db.close() // flush and close
```

### Options

```typescript
// Read-only mode
const db = await LogCaskAsync("data.logcask", { mode: "read" })

// Sync on every write
const db = await LogCaskAsync("data.logcask", { syncOnPut: true })
```

## Running Tests

```bash
bun test
```

## Running Examples

```bash
bun examples/async.ts
bun examples/sync.ts
```

## Implementation Paper

- [Bitcask: A Log-Structured Hash Table for Fast Key/Value Data](https://riak.com/assets/bitcask-intro.pdf)

## References

- [node-caskdb](https://github.com/JayJamieson/node-caskdb) - Node.js implementation
- [py-caskdb](https://github.com/avinassh/py-caskdb) - Python implementation

## License

MIT
