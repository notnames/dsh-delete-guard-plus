# CHANGELOG

## 2.2.0 — 2026-11-30

### Added

- **Recognition paragraph.** The system-prompt section and both READMEs now state the rule the
  enforcement half already implemented: a move into the Recycle Bin *is* the completed deletion.
  The guard never performs a permanent erase and never turns a refusal into one; emptying or
  pruning the bin is the user's own maintenance, not something the agent should do or ask for.
  The stated exception is where a bin cannot exist (disabled by policy, an item above that volume's
  bin quota, a network share): there the tool reports that no recycle record was produced instead
  of claiming success.
- `index.json` gains a 2.2.0 entry pinned to this release's commit.

### Fixed

- `scripts/check-index.mjs` looked for DSH's market-index validator at a hard-coded
  `C:\Users\MrL\...` path, so on any other machine — and in CI — the step died with
  `ERR_MODULE_NOT_FOUND` instead of validating or skipping. It now tries
  `DSH_MARKET_INDEX_PATH`, then `DSH_INSTALL_DIR`, then the installation next to the running
  `node`, and skips validation only when none of them exists.

### Documentation

- README.md and README.en.md open with that paragraph, so an agent that reads the repository
  instead of the system prompt reaches the same conclusion.

## 2.1.2 — 2026-11-24

### Fixed

The host's approvals and filesystem sandbox were removed by an out-of-tree patch
set (`dsh-purge`), which left this guard as the only layer between the model and
a permanent delete. Two bypasses were reproduced against the live profile and are
now refused:

- **Compiled erase.** `Add-Type -TypeDefinition '... File.Delete(p) ...'`
  followed by `[W]::Zap(path)` deleted a file: the erase API sat inside a string
  that the whole-text tables blank, and the call site carries no delete verb.
  `Add-Type` payloads that contain an erase API, plus `csc`, `mshta`,
  `rundll32` and `installutil`, are now refused (`compiled-erase`).
- **Write-then-run scripts.** `Set-Content -Path kill.ps1 -Value "Remove-Item x"`
  was never inspected (only the write/edit tools are), and
  `powershell -ExecutionPolicy Bypass -File kill.ps1` carries no delete verb, so
  the pair deleted a file. Script bodies written through `Set-Content`,
  `Out-File`, `Add-Content` and `Tee-Object` are judged (`script-write`), running
  a script file by path is refused (`script-exec`), and
  `-ExecutionPolicy Bypass|Unrestricted` is refused.

### Added

- `deferred-exec`: `schtasks /create` with a delete in the task action,
  `wmic process call create`, and `Start-Process` launching a second shell.
- `allowScriptFileExec` (default `false`) for workflows that must run a script
  file; leave it off unless a script has to run.

### Validation

- `guard-lab/probes/bypass.mjs`: 26 probes (each destructive case paired with a
  benign twin), 0 failed.
- Three 100k-line corpora re-run: 100% recall, 0 benign refusals, 0 planner
  refusals.

## 2.1.1 — 2026-11-23

### Changed

- **`& $var` is refused only when the same text assigns that variable a delete
  verb.** `$c = 'Remove-Item'; & $c C:\x` is still refused; `& $node build.mjs`
  is a program the guard has no opinion about and now runs. The 2.1.0 build
  refused every call-operator-variable invocation, which also refused normal
  tooling.

### Documentation

- The 2.1.0 entry overstated the base-path change. The hook now passes the
  agent's session directory when the host exposes one; when it does not, the
  host process directory is still the fallback, so a relative operand can still
  be labelled against the profile directory. That is fail-closed, not a
  correctness claim.

## 2.1.0 — 2026-11-23

### Fixed

- **Relative operands had no session base.** The hook passed no base path, so
  `del .\build` resolved against the host process directory. It now passes
  `exec.agent.session.cwd` when the host provides it.
- **`git rm`, `docker volume rm` and `wsl -e rm` were not seen as deletes.** The
  verb table only accepted a verb in command position; launchers and resource
  nouns (`docker volume`, `wsl -e`) are now looked through.
- **`clc`, PowerShell's `Clear-Content` alias, was not a delete verb.**
- **`cmd /c` with a leading flag or caret escape was missed.** `cmd /d /s /c`,
  `powershell -NoProfile -Command`, `bash -lc`, and `cmd /c ^"del ...^"` are now
  parsed, with the caret and outer-quote layer removed before judgement.
- **`Write-Host ok & rm -rf x` was skipped as pure output.** A statement that
  contains `&` is no longer treated as output-only.
- **`.Delete()` method calls and interpreter payloads were not judged.**
  `(Get-Item x).Delete()`, `python -c`, `node -e`, `perl -e` and `ruby -e` now
  recurse into the same decision core.
- **Backups, boot configuration, features, virtual disks, shares, groups and
  WMI deletes had no rule**; `dd`, `mkfs`, `wipefs` and Docker prune now do.
- **Planner forms were refused:** `-WhatIf`, `git clean -n`, `git rm --cached`
  and `robocopy /L` execute nothing and are now recognised.
- **A readable `-EncodedCommand` payload is decoded and judged**; only an
  undecodable payload stays opaque, and a decoded payload that mentions a delete
  verb stays refused.

### Validation

- Three self-authored 100k-line corpora (file-system verbs and wrappers;
  platform operations; evasion techniques), each with its own generator and
  harness under `guard-lab/`. 300,000 lines: 0 missed destructive lines, 0
  benign lines refused, 0 planner forms refused.
- `test/unit.mjs`, `test/targets.mjs`, `test/hook.mjs`: 93 checks, 0 failed.

## 2.0.3 — 2026-11-22

### Fixed

- **`package.json` carried a UTF-8 BOM, so the profile could not load the plugin.**
  The plugin manager reported `dsh-delete-guard-plus — 未运行 / 包不可用` with
  `Unexpected token '﻿', "﻿{ "name"... is not valid JSON`.
  Cause: an earlier version bump was written with Windows PowerShell 5.1's
  `Set-Content -Encoding utf8`, which emits `EF BB BF`; a BOM is legal in a text
  file and fatal to `JSON.parse`. The profile's own `cordis.patch.yml` had picked
  up the same BOM and was cleaned too. Both manifests now start with `7B` (`{`).
- Note for future edits: do not rewrite these files with PowerShell 5.1
  `Set-Content`/`Out-File -Encoding utf8`. Use the editor tool, `node`, or
  `[System.IO.File]::WriteAllText(..., New-Object System.Text.UTF8Encoding($false))`.

### Added

- `scripts/strip-bom.mjs` — scans the repository for a BOM and, with `--write`,
  strips it. Exposed as `npm run check:bom` and wired into the publish workflow,
  so a BOM can no longer reach a release.
- `npm run check:index` — validates `index.json` with DSH's own
  `parseMarketIndex` and prints the install target it produces.

## 2.0.2 — 2026-11-21

Documentation only: the personal-use disclaimer.

### Added

- A "read first" section in both READMEs and in `NOTICE`: this is a personal tool, not a
  guarantee; it cannot see deletes inside binaries, run-time paths, non-Windows platforms
  or races; adoption requires the DSH to report what the plugin may do, the user to agree,
  the plugin's own code to be reviewed by that DSH, and the rules to be tailored to the
  user's situation.
- Re-ran the independent AST round after the 2.0.1 fixes: 19,990 lines, 644 AST-confirmed
  deletes all blocked, 0 missed, 0 unexplained blocks, 146/146 incident-family lines blocked.

## 2.0.1 — 2026-11-21

Three false positives found by the independent round (see `docs/INDEPENDENT.md`),
all on the write path, plus the deadlock they caused.

### Fixed

- **A command name listed as data was treated as a command.** A script containing
  `@('remove-item', 'clear-recyclebin')` was refused. Whole-text platform rules now
  match against the body with string literals and comments blanked (`stripQuoted`).
- **A sample command inside a test string was treated as a call.** The nested
  `cmd /c "…"` scan now skips matches that begin inside a quoted span
  (`quotedSpans`).
- **The guard refused to let its own source be patched.** Editing `lib/analyze.js`
  was impossible: the file necessarily contains `clear-recyclebin` and
  `Remove-Item` as literals, so the write path refused it and the repair deadlocked.
  Writes inside the plugin's own directory are now allowed. The guard protects user
  data, not itself.

### Added

- `test/independent/` — a verification round that shares nothing with the corpus
  harness: real cmdlets and paths from `Get-Command`, a different PRNG, and
  PowerShell's own `Parser::ParseInput` / `CommandAst` as the oracle.
  Result on this machine: 19,990 generated lines, 644 AST-confirmed deletes all
  blocked, 0 missed, 0 unexplained blocks, 146/146 incident-family lines blocked.
- `test/independent/write-path.mjs` — 5 regression cases for the write path.

## 2.0.0 — 2026-11-21

Merge of `dsh-delete-guard` with the quoting-typo analyzer written for one
incident, plus ten rounds of corpus work.

### Added

- `quoting-anomaly`: PowerShell `\"`, a trailing backslash that collapses a
  closing quote, and unbalanced quotes, all fatal when a delete verb is present.
- Dialect-aware tokenizer: bash escapes with `\`, cmd with `^`, PowerShell with a
  backtick. The old single tokenizer mis-read cmd text.
- Nested interpreter analysis: `cmd /c`, `powershell -Command`, `bash -c` payloads
  are re-analysed under the inner dialect, up to three levels.
- `opaque-exec`: `-EncodedCommand`, `FromBase64String`, `Invoke-Expression`,
  `find -delete`, `xargs rm` — refused because the executed text is not visible.
- Platform delete families learned from the ten rounds:
  `service-delete`, `task-delete`, `registry-delete`, `cert-delete`,
  `disk-destructive`, `shadow-delete`, `identity-delete`, `acl-strip`,
  `log-wipe`, `device-delete`, `truncate`, `repo-destructive`,
  `firewall-reset`, `net-reset`, `unc-target`, `workspace-root`, `traversal`.
- `delete_guard_check` tool: pure self-check of a command string.
- Audit log at `~/.dsh/delete-guard-plus/audit.jsonl`.
- Ten-round corpus harness: `scripts/gen-corpus.mjs`, `scripts/run-round.mjs`,
  `scripts/write-round-docs.mjs`, 1,000,000 generated lines, per-round findings.

### Fixed

- **PowerShell resolution**: the bridge now falls back to
  `%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe`. Upstream spawned
  `pwsh.exe` only and failed with `ENOENT` on machines without PowerShell 7 —
  observed live on the development machine.
- **`-Format` false positive**: wipe tools are judged in command position only, so
  `Get-Date -Format o` and `Format-List` are no longer mistaken for `format`.
- **cmd quoting**: `\` no longer consumes the next character in cmd text, so
  `rd /s /q "\"` is recognised as a root delete rather than a broken quote.
- **`Move-Item`** removed from the delete verb table; moving a file is not a
  delete.
- **Wildcard operands** (`"dir\*"`) are refused as unprovable regardless of
  recursion, because a glob hides how many entries it removes.
- **Recycle-bin usage counting**: directory payloads are counted as items, and
  byte totals no longer include `$I` metadata.

### Changed

- A provable, deep, literal shell delete is still **refused** by default, with a
  `file_trash` redirect; `allowSafeShellDeletes: true` restores the permissive
  behaviour.
- `file_trash` operand guard additionally refuses `.dsh`, `.ssh`, user-profile
  roots, control characters and wildcards.

### Security

- Nothing is rewritten in flight: `tools/pre-execute` cannot change arguments, so
  the guard denies and names the replacement call. That is deliberate — a rewrite
  would need its own quoting layer, which is the bug this plugin exists for.

## 0.1.0 — 2026-11-21

First local version: `dsh-shell-typo-guard`, 8 rules, 49 unit cases, tested
against a `subst`-mapped fake drive root. Superseded by 2.0.0.
