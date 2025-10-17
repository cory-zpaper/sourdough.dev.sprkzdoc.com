# Bun CLI Commands Reference

Complete reference guide for Bun CLI commands. Bun is an incredibly fast JavaScript runtime, bundler, test runner, and package manager – all in one.

**Official Documentation:** https://bun.sh/docs

---

## Table of Contents

- [Runtime Commands](#runtime-commands)
- [Package Management](#package-management)
- [Test Runner](#test-runner)
- [Build & Bundle](#build--bundle)
- [Package Execution](#package-execution)
- [Project Initialization](#project-initialization)
- [Utilities](#utilities)

---

## Runtime Commands

### `bun run`

Execute JavaScript/TypeScript files or package.json scripts.

**Usage:**
```bash
# Run a file
bun run index.ts
bun index.ts              # 'run' keyword is optional

# Run a package.json script
bun run start
bun start                 # 'run' keyword is optional

# Run from stdin
echo "console.log('hi')" | bun run -

# List all available scripts
bun run
```

**Supported File Extensions:**
- `.js`, `.jsx`, `.ts`, `.tsx`
- On-the-fly transpilation (no build step required)

**Key Flags:**

| Flag | Description |
|------|-------------|
| `--watch` | Re-run on file changes (hot reload) |
| `--smol` | Reduce memory usage (low-memory environments) |
| `--bun` | Override shebang to run Node.js CLIs with Bun |
| `--no-addons` | Disable native addons |
| `--console-depth <n>` | Set console.log inspection depth |
| `--user-agent <string>` | Set User-Agent for fetch requests |
| `--unhandled-rejections <mode>` | Handle promise rejections: `throw`, `strict`, `warn`, `none` |

**Monorepo Flags:**

| Flag | Description |
|------|-------------|
| `--filter <pattern>` | Run script in matching workspace packages |
| `--workspaces` | Run script in all workspaces |

**Examples:**
```bash
# Watch mode for development
bun run --watch index.ts

# Run with custom user agent
bun run --user-agent "MyApp/1.0" server.ts

# Run script in workspace packages
bun run --filter "@myorg/*" build
```

**Performance:** ~4x faster startup than Node.js on Linux

---

## Package Management

### `bun install`

Install all dependencies listed in `package.json`.

**Usage:**
```bash
bun install
bun i              # Alias
```

**What it installs:**
- ✅ `dependencies`
- ✅ `devDependencies`
- ✅ `optionalDependencies`
- ✅ `peerDependencies` (by default)

**Key Flags:**

| Flag | Description |
|------|-------------|
| `--production` | Skip devDependencies |
| `--frozen-lockfile` | Don't update lockfile (CI mode) |
| `--no-save` | Don't update package.json |
| `--dry-run` | Preview changes without installing |
| `--lockfile-only` | Generate lockfile without installing |
| `--force` | Reinstall all packages |
| `--verbose` | Show detailed logs |
| `--silent` | Suppress all logs |
| `--ignore-scripts` | Don't run lifecycle scripts |
| `--linker isolated` | Use strict isolation (pnpm-style) |

**Security:**

| Flag | Description |
|------|-------------|
| `--minimum-release-age <seconds>` | Reject packages newer than N seconds |

**Examples:**
```bash
# Production install (skip devDependencies)
bun install --production

# CI install (fail if lockfile needs update)
bun install --frozen-lockfile

# Supply chain protection (packages must be 3+ days old)
bun install --minimum-release-age 259200

# Preview what would be installed
bun install --dry-run
```

**Performance:** Up to 80x faster than `npm install`

**Lockfile:** Generates `bun.lock` (binary format, faster than JSON)

---

### `bun add`

Add packages to your project.

**Usage:**
```bash
bun add <package>           # Add to dependencies
bun add <package> --dev     # Add to devDependencies
bun add <package> --optional # Add to optionalDependencies
bun add <package> --peer    # Add to peerDependencies
```

**Version Specifiers:**
```bash
bun add react               # Latest version
bun add react@18.2.0        # Specific version
bun add react@^18.0.0       # Caret range
bun add react@~18.2.0       # Tilde range
bun add react@latest        # Latest tag
bun add react@next          # Next tag
bun add react@beta          # Beta tag
```

**Alternative Sources:**
```bash
# Git repository
bun add git+https://github.com/user/repo.git
bun add git+ssh://git@github.com:user/repo.git
bun add github:user/repo
bun add user/repo#branch-name

# Tarball URL
bun add https://registry.npmjs.org/pkg/-/pkg-1.0.0.tgz

# Local path
bun add ./local-package
bun add ../other-package
bun add file:../other-package
```

**Flags:**

| Flag | Alias | Description |
|------|-------|-------------|
| `--dev` | `-d` | Add to devDependencies |
| `--optional` | `-o` | Add to optionalDependencies |
| `--peer` | | Add to peerDependencies |
| `--global` | `-g` | Install globally |
| `--exact` | `-E` | Pin to exact version |
| `--dry-run` | | Preview changes |

**Examples:**
```bash
# Add multiple packages
bun add react react-dom

# Add dev dependencies
bun add -d typescript @types/node @types/react

# Add exact version (no caret)
bun add --exact lodash

# Add from git with specific branch
bun add github:facebook/react#main

# Global install
bun add -g typescript
```

---

### `bun remove`

Remove packages from your project.

**Usage:**
```bash
bun remove <package>
bun rm <package>           # Alias
```

**Examples:**
```bash
# Remove a single package
bun remove lodash

# Remove multiple packages
bun remove lodash moment axios

# Remove global package
bun remove -g typescript
```

**Behavior:**
- Removes from `package.json`
- Removes from node_modules
- Updates `bun.lock`

---

### `bun update`

Update dependencies to their latest compatible versions.

**Usage:**
```bash
bun update                 # Update all packages
bun update <package>       # Update specific package
```

**Examples:**
```bash
# Update all dependencies
bun update

# Update specific packages
bun update react react-dom

# Update to latest (ignore semver range)
bun update react@latest
```

---

### `bun ci`

CI-optimized install command (frozen lockfile).

**Usage:**
```bash
bun ci
```

**Equivalent to:**
```bash
bun install --frozen-lockfile
```

**Behavior:**
- Installs exact versions from `bun.lock`
- Fails if `package.json` doesn't match lockfile
- Perfect for CI/CD pipelines

---

### `bun pm`

Package manager utilities and introspection.

**Subcommands:**

| Command | Description |
|---------|-------------|
| `bun pm bin` | Print the path to the `bin` directory |
| `bun pm bin -g` | Print global bin directory |
| `bun pm ls` | List installed dependencies |
| `bun pm ls --all` | List all dependencies (including transitive) |
| `bun pm hash` | Generate hash of installed dependencies |
| `bun pm hash-string` | Generate hash string for lockfile |
| `bun pm hash-print` | Print lockfile hash |
| `bun pm cache` | Print cache directory |
| `bun pm cache rm` | Clear the cache |
| `bun pm migrate` | Migrate from another package manager |
| `bun pm pack` | Create a tarball from a package |
| `bun pm trust` | Add a package to trusted list |
| `bun pm untrust` | Remove a package from trusted list |
| `bun pm whoami` | Print the current npm registry username |

**Examples:**
```bash
# Check where bins are installed
bun pm bin

# List all dependencies
bun pm ls --all

# Clear package cache
bun pm cache rm

# Create tarball
bun pm pack

# Migrate from npm/yarn/pnpm
bun pm migrate
```

---

## Test Runner

### `bun test`

Run tests using Bun's built-in test runner.

**Usage:**
```bash
bun test                   # Run all tests
bun test ./test/file.test.ts  # Run specific file
bun test --watch           # Watch mode
```

**Test File Patterns:**
Automatically discovers files matching:
- `*.test.{js,jsx,ts,tsx}`
- `*_test.{js,jsx,ts,tsx}`
- `*.spec.{js,jsx,ts,tsx}`
- `*_spec.{js,jsx,ts,tsx}`

**Key Flags:**

| Flag | Description |
|------|-------------|
| `--watch` | Re-run tests on file changes |
| `--timeout <ms>` | Per-test timeout (default: 5000ms) |
| `--concurrent` | Run tests in parallel |
| `--max-concurrency <n>` | Max concurrent tests (default: 20) |
| `--bail` | Stop after first failure |
| `--bail <n>` | Stop after N failures |
| `--rerun-each <n>` | Run each test N times |
| `--randomize` | Run tests in random order |
| `--seed <value>` | Seed for test randomization |
| `--only` | Only run tests marked with `.only()` |
| `--todo` | Include tests marked with `.todo()` |
| `--coverage` | Generate code coverage report |
| `--preload <file>` | Run setup file before tests |

**Filtering:**

| Flag | Description |
|------|-------------|
| `--test-name-pattern <pattern>` | Filter by test name (regex) |
| Path argument | Run specific test file |

**Reporting:**

| Flag | Description |
|------|-------------|
| `--reporter=junit` | Generate JUnit XML report |
| `--reporter-outfile <path>` | Output file for reports |

**Examples:**
```bash
# Run all tests
bun test

# Watch mode for TDD
bun test --watch

# Run tests with timeout
bun test --timeout 10000

# Run tests in parallel
bun test --concurrent

# Filter by name
bun test --test-name-pattern "user.*login"

# Generate coverage
bun test --coverage

# Run specific file
bun test ./src/utils.test.ts

# CI mode with JUnit report
bun test --reporter=junit --reporter-outfile=./junit.xml

# Stop after 3 failures
bun test --bail 3

# Run each test 10 times (flaky test detection)
bun test --rerun-each 10

# Preload setup file
bun test --preload ./test/setup.ts
```

**Test API:**
```typescript
import { describe, test, expect, beforeAll, afterAll } from "bun:test";

describe("My Suite", () => {
  beforeAll(() => {
    // Setup before all tests
  });

  afterAll(() => {
    // Cleanup after all tests
  });

  test("my test", () => {
    expect(1 + 1).toBe(2);
  });

  test.only("run only this", () => {
    // Only this test runs
  });

  test.skip("skip this", () => {
    // This test is skipped
  });

  test.todo("implement later", () => {
    // Marked as TODO
  });
});
```

---

## Build & Bundle

### `bun build`

Bundle JavaScript/TypeScript for production.

**Usage:**
```bash
bun build ./index.tsx --outdir ./out
```

**Key Flags:**

| Flag | Description |
|------|-------------|
| `--outdir <path>` | Output directory |
| `--outfile <path>` | Output file (single bundle) |
| `--target <target>` | Target environment: `browser`, `node`, `bun` |
| `--format <format>` | Output format: `esm`, `cjs`, `iife` |
| `--splitting` | Enable code splitting |
| `--minify` | Minify output |
| `--sourcemap` | Generate sourcemaps |
| `--external <pkg>` | Mark package as external |
| `--watch` | Watch mode |

**Examples:**
```bash
# Basic bundle
bun build ./index.ts --outdir ./dist

# Minified bundle for browser
bun build ./app.tsx --outdir ./dist --target browser --minify

# Library bundle (CommonJS)
bun build ./lib.ts --outfile ./dist/lib.cjs --format cjs

# Bundle with sourcemaps
bun build ./src/index.ts --outdir ./dist --sourcemap

# External dependencies
bun build ./app.ts --outdir ./dist --external react --external react-dom
```

---

## Package Execution

### `bunx`

Execute a package (like `npx` but faster).

**Usage:**
```bash
bunx <package>             # Run package
bunx <package>@<version>   # Run specific version
```

**Examples:**
```bash
# Run package from npm
bunx cowsay "Hello Bun!"

# Run specific version
bunx typescript@5.0.0 --version

# Run local script
bunx ./my-script.ts

# Create new project from template
bunx create-react-app my-app
```

**Behavior:**
- Downloads and caches package
- Runs the package's binary
- Much faster than `npx`

---

## Project Initialization

### `bun init`

Initialize a new Bun project.

**Usage:**
```bash
bun init
```

**Interactive prompts:**
- Project name
- Entry point
- Package manager

**Creates:**
- `package.json`
- `tsconfig.json`
- `.gitignore`
- `index.ts` (entry point)
- `README.md`

---

### `bun create`

Create a project from a template.

**Usage:**
```bash
bun create <template> [destination]
```

**Popular templates:**
```bash
# React app
bun create react my-app

# Next.js app
bun create next-app my-app

# Elysia API
bun create elysia my-api
```

**Note about GitHub repositories:**

`bun create github:owner/repo` only works with **officially registered templates**, not arbitrary GitHub repos. To use a custom GitHub repo as a template:

```bash
# Option 1: Use GitHub's "Use this template" feature
# Click the button on the repo's GitHub page

# Option 2: Clone manually
git clone https://github.com/owner/repo.git my-project
cd my-project
bun install

# Option 3: Clone without history
git clone --depth 1 https://github.com/owner/repo.git my-project
cd my-project
rm -rf .git
git init
bun install
```

---

## Utilities

### `bun upgrade`

Upgrade Bun to the latest version.

**Usage:**
```bash
bun upgrade                # Latest stable
bun upgrade --canary       # Latest canary build
```

---

### `bun --version`

Print Bun version.

**Usage:**
```bash
bun --version
bun -v
```

---

### `bun --help`

Get help for any command.

**Usage:**
```bash
bun --help
bun <command> --help
```

---

## Environment Variables

Bun respects these environment variables:

| Variable | Description |
|----------|-------------|
| `BUN_INSTALL` | Global install directory |
| `BUN_CONFIG_DIR` | Config directory |
| `BUN_INSTALL_CACHE_DIR` | Package cache directory |
| `BUN_TMPDIR` | Temporary directory |
| `BUN_LOG_LEVEL` | Logging level: `debug`, `info`, `warn`, `error` |
| `BUN_RUNTIME_TRANSPILER_CACHE` | Runtime transpiler cache |
| `HUSKY` | Set to `0` to disable Husky hooks |
| `CI` | Set to `true` in CI environments |

**Examples:**
```bash
# Increase log verbosity
BUN_LOG_LEVEL=debug bun install

# Custom cache directory
BUN_INSTALL_CACHE_DIR=/tmp/bun-cache bun install

# Disable Husky in CI
HUSKY=0 bun install
```

---

## Common Workflows

### Development Workflow

```bash
# Install dependencies
bun install

# Run dev server with hot reload
bun run --watch index.ts

# Run tests in watch mode
bun test --watch

# Lint and format (if configured)
bun run lint
bun run format
```

### Production Build

```bash
# Install production dependencies only
bun install --production

# Run tests
bun test

# Build for production
bun build ./src/index.ts --outdir ./dist --minify

# Run production build
bun ./dist/index.js
```

### CI/CD Pipeline

```bash
# Install exact versions from lockfile
bun ci

# Run tests with JUnit report
bun test --reporter=junit --reporter-outfile=./junit.xml

# Build
bun build ./src/index.ts --outdir ./dist --minify

# Run production checks
bun run lint
bun run type-check
```

---

## Performance Tips

1. **Use `bun.lock` in CI**: Much faster than recreating it
2. **Enable `--frozen-lockfile` in CI**: Prevent unexpected updates
3. **Use `--production` in production**: Skip dev dependencies
4. **Cache `~/.bun/install/cache`**: Speed up CI builds
5. **Use `--concurrent` for tests**: Parallel test execution
6. **Use `--filter` in monorepos**: Run only affected packages

---

## Comparison with npm/yarn/pnpm

| Feature | npm | yarn | pnpm | Bun |
|---------|-----|------|------|-----|
| **Install speed** | Slow | Fast | Fast | Fastest (80x npm) |
| **Disk space** | High | High | Low | Medium |
| **Node.js required** | Yes | Yes | Yes | No |
| **Native TypeScript** | No | No | No | Yes |
| **Built-in test runner** | No | No | No | Yes |
| **Built-in bundler** | No | No | No | Yes |

---

## Troubleshooting

### Package installation fails

```bash
# Clear cache
bun pm cache rm

# Reinstall
bun install --force
```

### Tests not discovered

Ensure files match the pattern:
- `*.test.{js,jsx,ts,tsx}`
- `*_test.{js,jsx,ts,tsx}`
- `*.spec.{js,jsx,ts,tsx}`
- `*_spec.{js,jsx,ts,tsx}`

### Command not found

Check global bin path:
```bash
bun pm bin -g
```

Add to PATH:
```bash
export PATH="$HOME/.bun/bin:$PATH"
```

---

## Additional Resources

- **Official Docs:** https://bun.sh/docs
- **GitHub:** https://github.com/oven-sh/bun
- **Discord:** https://bun.sh/discord
- **Blog:** https://bun.sh/blog

---

**Last Updated:** October 2025
**Bun Version:** 1.3+
