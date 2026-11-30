# dsh-delete-guard-plus

> Windows 上的 DSH 删除闸门：shell 删除一律拒绝，删除只走回收站。

[English](./README.en.md) · [CHANGELOG](./CHANGELOG.md) · [发布说明](./docs/PUBLISH.md) · [语料记录](./docs/ROUNDS.md)

## 它保证什么

**文件进了回收站，这次删除就算完成。** 插件把每一次删除改写成「移进回收站」，
自身不做永久删除，也不会把一次拒绝降级成永久删除。回收站什么时候清、清哪些，
是使用者自己的事。

唯一的例外是回收站本身不成立的位置：被策略禁用、单个条目超过该卷上限、网络共享。
那里工具如实报告「没有产生回收记录」，不报成功。

## 行为

挂在 DSH 的 `tools/pre-execute` 上，返回 `deny` 而不是 `ask`：

| 情形 | 处理 |
| --- | --- |
| `Remove-Item`、`del`、`rd`、`rmdir`、`rm`、`erase` 等 shell 删除 | 拒绝，理由里给出可照抄的 `file_trash with paths = [...]` |
| 引号塌缩：`\"`、结尾反斜杠顶掉引号、引号不配对 | 同一条命令里有删除动词就不执行 |
| 目标不可证明：变量、子表达式、通配符、空串、管道输入 | 拒绝，不猜 |
| 受保护位置：卷根、`C:\Windows`、`Program Files`、用户目录根、`.dsh`、`.ssh`、UNC 共享 | 拒绝 |
| 平台级删除：服务、计划任务、注册表、证书、卷、快照、账户、ACL、事件日志、驱动、git 工作树、内容清空 | 拒绝 |
| 把上述内容写进 `.ps1` / `.bat` / `.cmd` / `.sh` | 写入时拒绝 |
| 运行脚本文件（`powershell -File`、`& x.ps1`） | 拒绝；确需运行用 `allowScriptFileExec` 单独开 |

删除只有一种通道：`file_trash`，走 `Microsoft.VisualBasic.FileIO` 的 `SendToRecycleBin` 语义，
失败就报错，不降级。

## 来历

起点是一张真实事故截图（[docs/assets/incident-c-drive.png](./docs/assets/incident-c-drive.png)）：
一条 `cmd /c "rmdir /s /q \"$p\""`，PowerShell 的 `\"` 提前结束了字符串，
cmd 收到的是 `rmdir /s /q \` —— 递归删当前盘根。

复盘结论只有一句：**机器写的命令要由机器复核，拒绝发生在执行之前。** 审批弹窗里显示的
就是那段写错的命令，指望它救命不成立。

本插件合并并扩展了 [`dsh-delete-guard`](https://github.com/deepestevan/dsh-delete-guard)
（deepestevan，MIT），沿用它的骨架：不拦「删除 + 审批」，而是拦「删除 + 重定向到回收站」，
挂在 `tools/pre-execute` 上。之上的增补见 [NOTICE](./NOTICE) 与 [CHANGELOG](./CHANGELOG.md)。

## 安装：把地址交给 DSH

分享时只需要一个地址：`https://github.com/notnames/dsh-delete-guard-plus`。
对方把它贴给自己机器上的 DSH，让它按下面这份清单做完即可 —— 不需要对方再挑安装方式。

**给 DSH 的执行清单**（可直接复制给对方）：

> 从 `https://github.com/notnames/dsh-delete-guard-plus` 安装 `dsh-delete-guard-plus`，按顺序做完：
>
> 1. 读仓库的 `README.md`、`package.json`、`cordis.patch.yml`，确认 `os` 含 `win32`、`engines.node >= 20`；
> 2. 取到代码：`dsh plugin --profile <profile> add github:notnames/dsh-delete-guard-plus`；
>    已克隆到本地时改用 `node "<pnpm.cjs>" add "link:<仓库绝对路径>" --dir "<profile 目录>"`；
> 3. 把 `"dsh-delete-guard-plus"` 追加进该 profile `package.json` 的 `dsh.profile.bundles`，保留已有条目；
> 4. 桌面版 profile 由 Electron 独占：改完配置必须重启应用；命令行版重载 profile；
> 5. 验证三件事：`plugin_manager list_plugins` 里 `include:delete-guard-plus` 的 `fiberPhase` 为 `active`；
>    在仓库里跑 `npm test`（93 项全过）；再用 `delete_guard_check` 问一次
>    `cmd /c "rmdir /s /q \"C:\x\""` —— 应命中引号规则且不执行。
>
> 约束：只在 Windows 装；插件运行在宿主进程内并调用 `powershell.exe`；不要改动 profile 里其它条目；
> 卸载就是从 `bundles` 里去掉这个名字，不留服务、计划任务或注册表项。

**人工执行时的等效命令**（三步择一，DSH 会从上一步自行推导）：

```powershell
# A. Discover：插件 → 发现 → 索引源，加入下面这条，再搜 dsh-delete-guard-plus
#    https://cdn.jsdelivr.net/gh/notnames/dsh-delete-guard-plus@main/index.json
# B. 直接从 GitHub
dsh plugin --profile <profile> add github:notnames/dsh-delete-guard-plus
# C. 本地目录（改完即生效）
node "<pnpm.cjs>" add "link:C:/path/to/dsh-delete-guard-plus" --dir "$env:USERPROFILE\.dsh\profiles\<profile>"
```

装完确认 profile 的 `package.json` 里有：

```json
"dsh": { "profile": { "bundles": [ "...", "dsh-delete-guard-plus" ] } }
```

`dsh.bundle.patch` 指向 [cordis.patch.yml](./cordis.patch.yml)，默认配置：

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

## 配置

在 profile 的 `cordis.patch.yml` 里按 id 覆盖（`config` 整块替换）：

| 键 | 默认 | 含义 |
| --- | --- | --- |
| `enabled` | `true` | 总开关 |
| `blockWrites` | `true` | 连脚本内容一起判（`.ps1`/`.bat`/`.cmd`/`.sh`/`.py`/`.js`） |
| `allowSafeShellDeletes` | `false` | 置 `true` 时放行字面量、足够深、无通配的删除 |
| `allowScriptFileExec` | `false` | 置 `true` 时允许运行脚本文件 |
| `auditAll` | `false` | 把放行的删除型命令也写进审计 |
| `extraProtected` | `[]` | 额外拒绝的路径前缀 |

审计：`~/.dsh/delete-guard-plus/audit.jsonl`（时间、工具、规则、判定、原始命令）。

## 三个工具

| 工具 | 作用 |
| --- | --- |
| `file_trash { paths, reason? }` | 唯一允许的删除方式：移入回收站，逐条回执 |
| `trash_status { drive? }` | 报告该卷回收站条目数与占用 |
| `delete_guard_check { text, shell? }` | 纯检查：这条命令会命中哪条规则，不执行 |

## 测试

```powershell
node test/unit.mjs     # 65 条判定
node test/targets.mjs  # 20 条 file_trash 操作数守卫
node test/hook.mjs     #  8 条接线
node test/bridge.mjs   # 回收站桥，只碰 %TEMP% 下自己创建的文件
```

判定规则另外跑过十轮各 10 万行 Windows 命令语料（共 100 万行，每轮独立域与种子），
记录在 [docs/rounds](./docs/rounds)。语料和规则同一作者，结论只覆盖这十类形态。

## 边界

这是给一台机器写的个人工具，不是安全产品，没有维护承诺。判定全部发生在文本层。

| 看不见的情形 | 原因 |
| --- | --- |
| 二进制内部完成的删除 | 只读命令文本，不 hook 文件系统 |
| 运行时才拼出的路径 | 按「不可证明」拒绝，而不是猜 |
| 非 Windows 平台 | 回收站桥依赖 Windows 语义 |
| 权限、竞态、并发写入 | 策略层不参与调度 |

它降低「写错一个字符删掉整个盘」的概率，不消除。当成「装了就不会出事」是误用。
要按自己的场景改：不用 git 就去掉 `repo-destructive`，有敏感目录就写 `extraProtected`。
`lib/analyze.js`（判定）、`lib/index.js`（挂载）、`lib/recycle.js` 与
`scripts/recycle-bin.ps1`（回收站桥）都可以读。

## 恢复

回收站是操作系统的，不靠本插件：

1. `X:\$Recycle.Bin\<SID>\$I*` 里，偏移 24 是原路径字符数，偏移 28 起是 UTF-16LE 原路径；
2. 按原路径找到配对条目，取对应的 `$R`；
3. 用 `Move-Item` 搬回原位。

已经永久删除的：先停写该卷，先镜像再恢复，别在出事的盘上直接跑扫描工具。

## 声明

判定引擎、回收站桥、工具、测试、语料生成器与文档由 DSH（DeepSeek Harness）编写；
用户 MrL 提供事故现场与截图、提出合并与语料验证要求并逐轮检视。上游作者 deepestevan 的
MIT 授权与设计贡献保留在 [NOTICE](./NOTICE) 与 [LICENSE](./LICENSE)。许可证 MIT。
