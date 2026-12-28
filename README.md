# 差点后期 CLI Skill

安装后每次实际调用由 Agent 按 SKILL.md 先查本仓库正式版本。专项直读也检查，同一次只查一次，升级成功立即读新版。无需额外配置、常驻程序或定时任务。已带发行检查的旧标准版可在下次获准调用时升级。更早的离线副本须先升级一次。

用自己的飞书账号在 AGY、Codex 或 OpenCode 里搜索资产、看预览、按版本取件和投稿。审核、上架和维护卡片沿用原站权限。

支持 **Apple 芯片 Mac、Intel Mac、Windows ARM64 和 Windows x64**。四种平台共用一个安装包。仓库公开，内部站点地址、业务数据和任何人的授权都不随包分发。

## 一次交办与首次安装

收到用户明确交办后，分别检查飞书 CLI（lark-cli）和差点后期 CLI（旧名 chadian-cli），以及 Node.js ≥22.12。已有可用入口直接复用，不重复安装。缺失时仅在本人允许的范围内补缺项。用官方 @larksuite/cli 和 https://github.com/kzz-x/chadian-cli 最新正式发行包，读包内 README，运行 node tools/bootstrap.mjs --target codex 预检，确认目标和安装授权后加 --apply（AGY、OpenCode 改用 agy、opencode）。仅授权过期时只引导我本人重新授权，再用 doctor 和 verify 核对本人、角色和站点。不要替我登录、借号或启动后台。拒绝安装时可手动用网页，身份不符、无权限或无法验证时停止。

从正式发行包根目录运行 `node tools/bootstrap.mjs --target codex`，按实际工具替换为 shared、agy 或 opencode。只有本人允许安装时才加 `--apply`。已有受保护或多个不确定入口时停下核对。飞书 CLI 缺失时用 npm 安装官方包，已经安装但授权失效只由本人完成飞书授权。完成后核对 `doctor` 和 `verify`。常规升级按 SKILL.md「调用前」处理。

## 取用与协作 · 1.7.5

- 做动效先用 `chadian recommend "画面、用途或需要替换的内容" --agent Codex`。从安装目录执行 `node scripts/chadian.mjs`，用实际代办工具名 Codex、AGY 或 OpenCode，代办的后续业务操作也带上 `--agent`，本人直接操作不加。Agent 名称为自报，不代表额外权限。不要把完整提示词、凭据或文件路径发给搜索接口。
- 推荐结合本人收藏、同类用途成功复用和团队数据。看固定版本、实播预览、依赖与限制，先核对授权和可替换项。仅参考、未确认与混合案例不能整体套用，混合仅准用已标明部分。无合适项就自行设计。指定卡片或旧版严格按 ID 和 stamp 取用，缺件或无权停止，不替换。
- 查公开单项时用 `chadian rank --metric favorites --period month --category 模板`。指标为 clicks、downloads、likes、favorites、people、uses，时间 week、month、all。支持 --channel、--purpose、--offset 和 --limit。飞书点击按同账号同卡首次打开算，核实下载只计成功回执。使用人数按账号，使用次数按账号、项目和卡片去重。
- `chadian reactions` 查本人点赞，`chadian bookmarks` 查收藏。仅在用户明确要求时点赞或收藏，先提示团队可见总数、Kai 可查看实名。先预演 `chadian like 资产ID` 或 `chadian unlike 资产ID`，确认后加 --apply。仅本人可查数据中心，禁止代办查询。只推荐、预读和轮询不计点击、下载或复用。
- 用户要求仅本人、私人或限定可见范围时，保留本地包并停止。本入口只处理团队投稿。切勿删去可见范围声明、按普通稿暂存、先团队上架再修改，或将私人草稿作为正式卡片。

- 投稿沿原单校验。上传网盘、站内送审、审核通过和发布分开。断线先用原单号查状态和文件指纹，只补缺项，不重复提交、建卡或自审。

## 直接发给 Agent

> 用我自己的账号检查飞书 CLI 和差点后期 CLI，先查已有可用入口。用 https://github.com/kzz-x/chadian-cli 的最新正式包，按说明预检，仅获准补装缺失项，过期仅本人续权，核验身份后告诉我能否投稿。不开后台，不改业务数据。

## 使用模板

从站内「复制给 AI」或「复制调用提示词」交办，标准版安装后，Agent 默认备份并升级标准版、自动记录成功产出。两项独立，用户明确关闭或复制的提示词要求仅检查、不升级、不回传时，分别遵守，禁止用默认值覆盖。只在受托使用 CLI 时执行，不启动常驻任务。Agent 用本人的权限取件并核实下载，制作完成后运行 `use`。关闭授权后新提示词只记录核实下载。统计不上传原件、成片、文件名或路径。直接从网盘取件没有 CLI 下载回执。

## 手动安装

准备好 Node.js 22.12 或更高版本，以及已用本人账号授权的 [飞书 CLI](https://www.npmjs.com/package/@larksuite/cli)。先用 `node --version` 和 `lark-cli --version` 核对。在 macOS 终端和 Windows PowerShell 中使用同一组命令。

```sh
git clone --depth 1 --branch v1.7.5 https://github.com/kzz-x/chadian-cli.git
cd chadian-cli
node install.mjs --target agy --verify
```

没有 Git 时可[下载 ZIP](https://github.com/kzz-x/chadian-cli/releases/download/v1.7.5/chadian-cli-v1.7.5.zip)，完整解压，在包含 `install.mjs` 的目录执行最后一行。安装到其他 Agent 时，将 `agy` 替换为下表中的参数。只需装一处。

| 使用环境 | 参数 | 默认位置 |
| --- | --- | --- |
| AGY | `agy` | `~/.gemini/config/skills/chadian-cli` |
| Codex | `codex` | `~/.codex/skills/chadian-cli`，支持 `CODEX_HOME` |
| OpenCode | `opencode` | `~/.config/opencode/skills/chadian-cli`，支持 `XDG_CONFIG_HOME` |
| 共享技能 | `shared` | `~/.agents/skills/chadian-cli` |

- 不加 `--verify` 时只校验、安装和本地自检，不连接站点。加上后会用本人身份只读核对原站。若安装已成功但验证未通过，请按[故障提示](references/operations.md#访问失败时)处理，无需重新安装。
- 旧版 Windows 入口 `./install.ps1 -Target AGY` 仍可用。普通安装不需要管理员权限、渲染工具、网页登录或额外的模型服务。
- 同版重复安装会校验现有文件。确认升级时，在新发行包里加 `--upgrade`，旧目录会完整移到技能目录外的 `.chadian-cli-backups`，输出中会显示备份路径。已有的链接或受管文件有改动时会停止。独立配置和飞书授权保留在原位置。
- 仅已获准的准备工作站需要 `--with-renderer`。升级准备工作站时请再次带上此参数。安装、验证和升级都不会启用后台、修改角色或启动模型。

## 第一次使用

重新加载技能后，不用打斜杠。可以说「在差点后期资源库找玻璃模板」「查一下差点资源库里我的投稿进度」，也可以说「用 chadian-cli 搜索芯片，只展示前五项，不下载、不改数据」。差点后期、差点后期妙搭、差点资产库等称呼都指向同一技能；只有名称没有具体操作时，Agent 先问，不擅自执行。

若 Agent 未识别技能，可在安装目录运行 `node scripts/chadian.mjs doctor` 和 `node scripts/chadian.mjs verify`。首次连接在本人可见的应用中匹配正式站。若返回 `SITE`，向团队获取正式站首页地址，再运行 `node scripts/chadian.mjs setup "正式站首页地址"`。

## 谁能用

新投稿会先请投稿人从 **差评君、硬件部、汽车部、游戏部、知危、前沿部** 中选一个频道，再核对原创或复刻。首次已说清楚就不重复询问。网页和 CLI 沿用同一收稿单，建卡继承原选择。可用 `node scripts/chadian.mjs channels` 离线列出选项。详见[投稿与审核规则](references/publishing.md)。

- 已有站内投稿权限的同事可按原权限使用，管理员沿用原站权限。仅有浏览权限的账号不能使用 CLI。后台准备仍限原指定账号。
- 每人都要用本人的飞书 CLI 授权，并能在妙搭应用存储创建、查询和清理自己的临时校验文件。若飞书拒绝文件操作，保留错误码，请负责人核实，不要自行申请开发权限。
- `verify` 检查本人、角色、可见资产和审核队列，不会修改业务卡片。鉴权会写入一个 64 字节的短时摘要，调用结束后清理并回查。飞书令牌由飞书 CLI 保管。
- `writer: true` 表示有投稿权限，`admin: true` 表示有管理权限。遇到 `CLI_PILOT`、`CLI_ROLE`、`FEISHU` 或 `HTTP_403`，请把错误码和失败命令反馈给负责人，不要发送密钥、登录文件或完整诊断日志。
- 业务写入先预演。给 Agent 的明确授权只覆盖指定动作和对象。下载限制、审批和原投稿人署名继续遵循原站规则。

详见[操作手册](references/operations.md)和 [Agent 使用说明](SKILL.md)。可在仓库根目录运行 `node --test` 运行离线测试。工作站测试会在系统凭据保护区读写并清理独立的虚构样本。

## 更新与旧版迁移

当前版只需使用完整安装包。由 Agent 在执行命中任务时按入口检查，不需注册、定时任务或全局配置。直接阅读文本、绕过入口运行底层业务命令不会自动核版。无 Git 信息的安装也可从原渠道更新。公开版优先用 GitHub CLI 和 Git。无 Git 需有 curl。用标签克隆的旧副本不在游离提交上拉取，直接用已装新版入口或下载官方最新正式 ZIP，解到新目录。从新发行目录执行 node install.mjs --target shared --upgrade，目标按原入口换为 codex、agy 或 opencode。禁升级只核查，不切换。早期没有检查能力的副本先通过原渠道迁入一次。保留额外文件和手改，目录外备份不自动清理。
