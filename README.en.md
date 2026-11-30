# dsh-delete-guard-plus

> A delete gate for DeepSeek Harness on Windows: shell deletes are refused, and the
> only way to delete is the Recycle Bin.

[简体中文](./README.md) · [CHANGELOG](./CHANGELOG.md) · [Publishing](./docs/PUBLISH.md) · [Corpus record](./docs/ROUNDS.md)

## What it guarantees

**A file in the Recycle Bin has already been deleted.** Every deletion the guard
allows is rewritten as a move into the OS Recycle Bin; the guard never performs a
permanent erase, and it never turns a refusal into one. When and how the bin is
emptied is the user's own maintenance.

The one exception is where a bin cannot exist: disabled by policy, an item above
that volume's quota, or a network share. There the tool reports that no recycle
record was produced instead of claiming success.

## Behaviour

It mounts on `tools/pre-execute` and answers `deny`, never `ask`:

| Case | Result |
| --- | --- |
| `Remove-Item`, `del`, `rd`, `rmdir`, `rm`, `erase` and friends | refused, with a copy-pasteable `file_trash with paths = [...]` |
| Damaged quoting: `\"`, a trailing backslash eating the closing quote, unbalanced quotes | refused when a delete verb is in the same command |
| Unprovable targets: variables, subexpressions, wildcards, empty strings, pipeline input | refused, not guessed |
| Protected locations: volume roots, `C:\Windows`, `Program Files`, profile roots, `.dsh`, `.ssh`, UNC shares | refused |
| Platform-level deletes: services, scheduled tasks, registry, certificates, volumes, shadow copies, accounts, ACLs, event logs, drivers, git working tree, content truncation | refused |
| Any of the above written into `.ps1` / `.bat` / `.cmd` / `.sh` | refused at write time |
| Running a script file (`powershell -File`, `& x.ps1`) | refused; enable `allowScriptFileExec` when a script genuinely has to run |

Deletion has exactly one channel: `file_trash`, a real Recycle Bin move through
`Microsoft.VisualBasic.FileIO` `SendToRecycleBin`. It fails loudly instead of
falling back to an erase.

## Background

It starts from a real incident ([screenshot](./docs/assets/incident-c-drive.png)):
one `cmd /c "rmdir /s /q \"$p\""` — PowerShell's `\"` ended the string early, so cmd
received `rmdir /s /q \`, a recursive delete of the current volume root.

The conclusion was one sentence: **a command written by a machine has to be reviewed
by a machine, and the refusal has to happen before dispatch.** An approval prompt
shows the broken command itself, so it cannot save you.

This plugin merges and extends
[`dsh-delete-guard`](https://github.com/deepestevan/dsh-delete-guard)
(deepestevan, MIT) and keeps its skeleton: not "block and ask", but "block and
redirect to the Recycle Bin", mounted on `tools/pre-execute`. Additions are listed in
[NOTICE](./NOTICE) and [CHANGELOG](./CHANGELOG.md).

## Install: hand the URL to DSH

Sharing takes one URL: `https://github.com/notnames/dsh-delete-guard-plus`. The
recipient pastes it into their own DSH, and DSH runs the checklist below — no
installation mode has to be chosen by a human.

**Checklist for DSH** (paste this to the other agent):

> Install `dsh-delete-guard-plus` from `https://github.com/notnames/dsh-delete-guard-plus`, in order:
>
> 1. read the repository `README.md`, `package.json` and `cordis.patch.yml`; confirm `os` includes
>    `win32` and `engines.node >= 20`;
> 2. fetch it: `dsh plugin --profile <profile> add github:notnames/dsh-delete-guard-plus`; for a
>    local clone use `node "<pnpm.cjs>" add "link:<absolute repo path>" --dir "<profile dir>"`;
> 3. append `"dsh-delete-guard-plus"` to `dsh.profile.bundles` in that profile's `package.json`,
>    leaving existing entries in place;
> 4. a desktop profile is owned by the Electron app: restart the app after editing; a CLI profile
>    only needs a reload;
> 5. verify three things: `plugin_manager list_plugins` shows `include:delete-guard-plus` with
>    `fiberPhase: active`; `npm test` passes in the repo (93 checks); and `delete_guard_check` on
>    `cmd /c "rmdir /s /q \"C:\x\""` reports a quoting rule and executes nothing.
>
> Constraints: Windows only; the plugin runs in the host process and calls `powershell.exe`; do not
> touch other entries in the profile; uninstalling means removing the name from `bundles` — no
> service, scheduled task or registry entry is installed.

**Equivalent manual commands** (pick one; DSH derives them from step 2 above):

```powershell
# A. Discover: Plugins -> Discover -> index sources, add the URL below, then search the name
#    https://cdn.jsdelivr.net/gh/notnames/dsh-delete-guard-plus@main/index.json
# B. straight from GitHub
dsh plugin --profile <profile> add github:notnames/dsh-delete-guard-plus
# C. local directory (changes take effect immediately)
node "<pnpm.cjs>" add "link:C:/path/to/dsh-delete-guard-plus" --dir "$env:USERPROFILE\.dsh\profiles\<profile>"
```

Then confirm the profile `package.json` contains:

```json
"dsh": { "profile": { "bundles": [ "...", "dsh-delete-guard-plus" ] } }
```

`dsh.bundle.patch` points at [cordis.patch.yml](./cordis.patch.yml), whose defaults are:

```yaml
- insert:
    - id: delete-guard-plus
      name: dsh-delete-guard-plus
      config:
        enabled: true
        blockWrites: true
        allowSafeShellDeletes: false
        allowScriptFileExec: false
```

## Configuration

Override by id in the profile `cordis.patch.yml` (`config` is replaced wholesale):

| Key | Default | Meaning |
| --- | --- | --- |
| `enabled` | `true` | master switch |
| `blockWrites` | `true` | also judge script bodies handed to `write`/`edit` |
| `allowSafeShellDeletes` | `false` | allow literal, deep, wildcard-free deletes |
| `allowScriptFileExec` | `false` | allow running script files |
| `auditAll` | `false` | audit allowed delete-shaped commands too |
| `extraProtected` | `[]` | additional refused path prefixes |

Audit log: `~/.dsh/delete-guard-plus/audit.jsonl`.

## Tools

| Tool | Purpose |
| --- | --- |
| `file_trash { paths, reason? }` | the only permitted deletion; moves to the Recycle Bin with per-path receipts |
| `trash_status { drive? }` | bin item count and bytes |
| `delete_guard_check { text, shell? }` | pure check: which rule would fire; nothing runs |

## Tests

```powershell
node test/unit.mjs     # 65 verdict cases
node test/targets.mjs  # 20 operand-guard cases
node test/hook.mjs     #  8 wiring cases
node test/bridge.mjs   # recycle bridge; touches only files it creates under %TEMP%
```

The rules additionally ran against ten corpora of 100,000 Windows-shaped commands
each (one million lines, one domain and seed per round), recorded in
[docs/rounds](./docs/rounds). The corpus and the rules share an author, so the result
covers those ten families of shapes and nothing more.

## Limits

A personal tool for one machine, not a security product, with no maintenance
commitment. Every decision happens at the text layer.

| Out of sight | Why |
| --- | --- |
| A delete performed inside a binary | the guard reads command text; it does not hook the filesystem |
| A path assembled at run time | refused as unprovable rather than guessed |
| Non-Windows platforms | the recycle bridge relies on Windows semantics |
| Permissions, races, concurrent writers | a policy layer does not schedule anything |

It lowers the probability of "one wrong character deletes a whole volume"; it does
not remove it. Treating it as "installed, therefore safe" is misuse. Tailor it:
drop `repo-destructive` if you never use git, add your own directories to
`extraProtected`. `lib/analyze.js` (decisions), `lib/index.js` (wiring),
`lib/recycle.js` and `scripts/recycle-bin.ps1` (bridge) are all readable.

## Restoring

The Recycle Bin belongs to the OS; this plugin is not involved:

1. In `X:\$Recycle.Bin\<SID>\$I*`, offset 24 holds the original path length and
   offset 28 begins the UTF-16LE original path.
2. Find the matching entry and its paired `$R` payload.
3. Move it back with `Move-Item`.

For a permanent erase: stop writing to the volume, image it first, and never run a
recovery scan on the affected disk itself.

## Credits

The decision engine, recycle bridge, tools, tests, corpus generators and
documentation were written by DSH (DeepSeek Harness); the user MrL supplied the
incident and its screenshot and required the merge and the corpus rounds. Upstream
author deepestevan's MIT grant and design are preserved in [NOTICE](./NOTICE) and
[LICENSE](./LICENSE). MIT.
