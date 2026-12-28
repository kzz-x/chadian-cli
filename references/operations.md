# 安装与操作

> 单独执行先按 ../SKILL.md「调用前」核版，同次已查不重复，更新后重读本节。

按[仓库首页](../README.md)安装。使用的是公司飞书 CLI 的本人身份。安装包不含站点地址、人员列表或授权信息，安装不会加入团队或分配角色。

## 第一次使用

> 单独执行先按 ../SKILL.md「调用前」核版，同次已查不重复，更新后重读本节。

在 AGY、共享技能目录、Codex 或 OpenCode 中调用安装器输出的绝对路径。以下命令从已安装技能根目录运行，macOS 与 Windows 通用。

```sh
node scripts/chadian.mjs doctor
node scripts/chadian.mjs verify
node scripts/chadian.mjs whoami
```

首次运行 `verify` 会用飞书 CLI 查询本人可见的应用，只使用与预先固定的正式站摘要相符的 HTTPS 地址。若未能发现，执行 `node scripts/chadian.mjs setup "正式站首页地址"`。本机站点配置保存在 `~/.config/chadian-cli/site.txt`。也可设置 `CHADIAN_SITE`，同样须通过地址核验。卸载时移除自己安装的技能目录和这份本机配置即可。已经设置后台设备的用户须先按文末说明核对任务和设备授权。

## 访问失败时

> 单独执行先按 ../SKILL.md「调用前」核版，同次已查不重复，更新后重读本节。

| 提示 | 处理 |
| --- | --- |
| `LARK_PATH`、`larkCli: false` | 检查当前用户终端的 `lark-cli --version`。若桌面 Agent 未继承 PATH，可用 `CHADIAN_LARK_CLI` 指向本人安装的可执行文件绝对路径，macOS 用 `lark-cli`，Windows 用 `lark-cli.exe` 或 `lark-cli.cmd`。 |
| `feishu: false` | 本人授权不可用，请本人核对飞书 CLI 的当前身份。缺少 Chrome、Blender 或 FFmpeg 不影响日常使用。 |
| `KEYCHAIN`、`GRANT_STORAGE` | 核实当前系统用户的凭据保护与 `prepare status`。若站内已经登记，先核对原设备，不重复登记。 |
| `CHANNEL_REQUIRED`、`CHANNEL_MISMATCH` | 先请投稿人选择一个频道，核对清单。不要猜测或重写原单。 |
| `CHANNEL_RECEIPT` | 用返回的单号查原单和频道，不能再次提交。 |
| `SITE` | 请用内部提供的正式首页地址。确认没有复制预览站、短链或其他应用地址。 |
| `FEISHU` | 在本机检查 `lark-cli auth status`。若失败命令是应用文件操作，需确认当前飞书应用授权和账号本身是否具备对应的应用存储能力。站内投稿权限和应用文件权限分开核对。 |
| `CLI_ROLE` | 未能核实当前账号的投稿或管理员角色，请负责人核实原站角色。 |
| `CLI_PILOT` | 该后台操作仅限指定账号。普通投稿、检索和取件无需登记后台设备。 |
| `CLI_CLIENT` | 站点无法核对当前飞书应用下的本人身份。请负责人确认应用配置，不要借用他人的授权。 |
| `IDENTITY` 或其他 `CLI_*` | 停止当前操作，核对飞书 CLI 应用和当前账号。不要发送凭据、个人目录或完整诊断日志。 |
| `HTTP_403` | 请求已被拒绝，请核对具体业务权限。 |
| `CLEANUP`、超时或连接中断 | 身份文件清理或业务结果未确认。按原单核对，不能重复提交。 |

每次连接会在本应用存储上传一个 64 字节随机摘要，核验后在本次调用结束时按路径、文件名和大小确认并清理。校验凭据最多有效 15 分钟，绝不导出飞书令牌。`login` 只核验已有授权。`logout` 不退出飞书。个人账号须自行完成飞书 CLI 的必要授权。

以下示例均接在 `node scripts/chadian.mjs` 后。先读[投稿与审核规则](publishing.md)，用 `channels` 列出六项，请投稿人明确选择。尖括号替换为真实值，参数文件使用 UTF-8。

## 检索和下载

> 单独执行先按 ../SKILL.md「调用前」核版，同次已查不重复，更新后重读本节。

```text
search 芯片 --limit 10
show 72
cards <ID1> <ID2>
history <ID>
edition <ID> <revision>
guide <ID>
poster <ID> --out ./cover.jpg
preview <ID> --out ./preview.mp4
download <ID> --out ./project.blend
download <ID> --stamp <stamp> --out ./project.blend --apply
```

先按站号确认 ID。`history` 返回的版本与来源中的 `stamp` 分开使用。受限取件需先核准范围再追加 `--ack`，它不会扩大授权。飞书按已有版本号或经核对的摘要取件。已准备的投稿由妙搭再次核准后取同版工程。输出已存在时不会覆盖。若返回 `receiptPending`，保留文件，只将该对象保存为 JSON 并核对 `activity`，缺回执再用 `receipt --data "@回执.json" --apply`。产出凭证必须来自真实成品。

## 投稿与审核

> 单独执行先按 ../SKILL.md「调用前」核版，同次已查不重复，更新后重读本节。

```text
upload ./shot.blend --origin 原创 --channel "<投稿人所选频道>"
upload ./shot.blend --origin 原创 --channel "<投稿人所选频道>" --apply
pending
pending --all
inbox
review <原单号> --kind draft
file <附件ID> --out ./check.blend
approve <原单号> --kind draft
approve <原单号> --kind draft --revision <复核时的数字> --screened --apply
reject <原单号> --kind draft --revision <数字> --note "缺少同版贴图" --apply
```

通过和退回是二选一。预审未完成的极简稿不可直接发布。`--screened` 只用于已经核完同一版本的稿件。已准备的稿件通过后回读 `asset`。完整投稿用 `--kind package`，改版用 `--kind change`。审批和完成上架可能分步，仍待传输时查询 `package` 或 `change`，按原记录的 run、step 接口续作，直至回读已完成且卡片、作者、预览及来源匹配。请求超时先查原单。

用户要求仅本人、私人或限定可见范围时，保留本地包并停止。本入口只处理团队投稿。切勿删去可见范围声明、按普通稿暂存、先团队上架再修改，或将私人草稿作为正式卡片。

完整投稿用 `upload <目录> --channel "<投稿人所选频道>"`。清单的 channel 必须是与所选频道一致的单个字符串。`投稿清单.json` 需提供 category、channel、title、assetKey、version、uses、style、format、usage、prompt、origin、keywords、dependencies、files，案例另有 caseSource。用途、风格、格式、关键词、依赖为数组。files 使用相对路径 path 和 role。project、poster、preview 各一份，附加材料用 extra。`同版预览记录.json` 含制作方式 method 和三份主文件的 assets 数组，每项写 role、path、sha256。仅在核实材料和来源后填写。普通投稿按权限送审。管理员整包直发需另有明确上架指令，使用 `--publish --apply`。已有卡用改版流程。

## 属性、收藏和其他管理

> 单独执行先按 ../SKILL.md「调用前」核版，同次已查不重复，更新后重读本节。

```text
properties <ID>
edit <ID> --data "@字段.json"
edit <ID> --data "@字段.json" --etag <预演中的etag> --apply
edit <ID> --grade 复刻+原创 --parts "仅经确认的原创段落"
edit <ID> --grade 复刻+原创 --parts "仅经确认的原创段落" --stamp <stamp> --token <token> --apply
unpublish <ID>
unpublish <ID> --apply
publish <ID> --apply
bookmarks
bookmark <ID> --data "@收藏.json"
```

字段文件为 `{"values":{"字段键":"新值"}}`。按 `properties` 返回的字段键及类型填写。单独分级时的 token 是当前案例分级的并发标记，从预演的 after 原样取值，不能填登录凭据。下架保留工程。收藏文件可用 `{"folder":""}` 记录到未分组，用 `{"remove":true}` 取消。批量处理逐张回读。

更多功能通过 `help` 列出的命名接口调用。查询参数用 `--query "@查询.json"`，请求对象用 `--data "@操作.json"`，只接收 JSON 对象。路径占位按列出的顺序传位置参数。先核对原记录、影响和必填项，预演出现 requiresConfirm 时按原值传 `--confirm`。文件分片通过 `stage` 或 `upload`。独立暂存、新建草稿、建整包和新投稿都传 `--channel "已选频道"`，补件先核对原单选项。用 `import` 关联极简投稿时提交 `intakeId`，由原单提供频道，不附加其他频道。设备登记走 `prepare`。部分旧交办接口仍受原站配置约束。没有权限或缺少输入时返回原因，不自行猜测字段。

| 工作 | 常用入口 |
| --- | --- |
| 站内规则、草稿、上传 | rules、drafts、draft、draft-save、stage、organize、draft-state |
| 版本、分支、回退 | history、change-start、change-save、change-state、change-run、change-step |
| 飞书、说明和标签 | drive-status、upload-status、compare、drive-revision、packages、package、package-run、package-step |
| 反馈、收藏、筛选和统计 | feedback、feedback-add、reply、folder、bookmark、filters、filter-set、activity、card-activity |
| 管理、回收和审计 | admin-cards、uploads、archived、members、reviewers、removal-check、recovery、audit、checks |

## 工作站和第二层 AI

> 单独执行先按 ../SKILL.md「调用前」核版，同次已查不重复，更新后重读本节。

后台需已批准的审核工作站、审核人本人和应用可用的独立飞书待审目录。先独立核实共享链接、继承权限、协作者和应用实际访问范围。`storageReady` 仅表示服务端已配置。权限未核实或不符时停止，不新建目录、不改权限、不登记设备。普通站内功能不要求后台设备。当前自动制备仅支持不超过 256 MiB 的自包含 HTML 或单文件 Blender，其他格式单独报告并保留原单。准备需要本机 Chrome、Blender、FFmpeg 和 FFprobe，非默认路径可以指定 CHADIAN_BLENDER、CHADIAN_CHROME。HTML 只在本地受限环境渲染，Blender 禁用自动脚本并使用副本。

```text
prepare status
model check
prepare enable --provider off --apply
prepare list
prepare once <原单号> --apply
prepare retry <失败原单号> --apply
prepare provider --provider codex --apply
prepare watch --apply
```

首次登记只覆盖登记后新交的稿件。已有设备时先查实际归属，替换需明确授权和 `--replace`。watch 每轮结束后等约 15 秒，断网退避，登录失效停止。空队列不调用模型，生成预览会占用本机资源。失败只在原单重试。不要同时运行两个工作进程。设备授权不会替代站内登录。

第二层默认 off，按明确许可选 codex、opencode 或 custom。指定模型例 `model model opencode <模型名> --apply`。也可用 `model path codex <可信程序绝对路径> --apply`。其他 Agent 可用 `model path custom <可信本机程序绝对路径> --apply`（macOS 可执行程序、Windows `.exe` 或两端的 `.mjs`、`.cjs`），程序从标准输入收一行 JSON，包含 version、instructions、facts、schema、image。仅输出符合 schema 的 JSON 对象。也可用 `model local <本机端口> <视觉模型名> --apply` 连接本机兼容服务，选择 custom。模型收到缩小的 JPEG 与特征摘要，可能计费。缓存命中、无新稿或关闭第二层时不发起模型分析。模型只提供卡片文字建议，不能决定原创性、许可、署名或上架。

### 可选的后台工作站

仅限已单独批准的指定账号。先在发行包目录用安装参数 `--with-renderer` 安装锁定的依赖。核对待审区和原设备后再登记，普通投稿用户无需执行这一步。Windows 的设备凭据由当前系统用户的 DPAPI 保护，macOS 使用登录钥匙串。首次使用时可能会有系统访问提示。设备授权和飞书 CLI 登录各自独立。

| 环境 | 仅检查依赖 | 本机任务状态 | 登录后自动启动（需单独授权） |
| --- | --- | --- | --- |
| macOS | `node scripts/review-service-mac.mjs check` | `node scripts/review-service-mac.mjs status` | `node scripts/review-service-mac.mjs enable --apply` |
| Windows | `./scripts/review-service.ps1 -Mode Check` | `./scripts/review-service.ps1 -Mode Status` | `./scripts/review-service.ps1 -Mode Enable` |

电脑须开机、联网且本人已登录。macOS 使用当前用户 LaunchAgent，Windows 使用当前用户计划任务。管理命令用 `pause`、`resume`、`remove` 替换上表中的 `enable`，Mac 写操作保留 `--apply`。Mac 的 `status` 显示登记状态，需结合 `cli-worker.json` 的最新时间和状态判断是否仍在执行。Windows 的状态文件在 `%LOCALAPPDATA%\ChadianCatalog\Terminal`，macOS 在 `~/Library/Application Support/ChadianCatalog/Terminal`。

升级准备工作站前先停工作进程，核对设备和路径。移除自动启动不会撤回站内设备。确认后 `prepare stop --apply` 会撤回该账号的后台准备授权，包括其他已关联工作站。

## 一次交办与首次安装

> 单独执行先按 ../SKILL.md「调用前」核版，同次已查不重复，更新后重读本节。

收到用户明确交办后，分别检查飞书 CLI（lark-cli）和差点后期 CLI（旧名 chadian-cli），以及 Node.js ≥22.12。已有可用入口直接复用，不重复安装。缺失时仅在本人允许的范围内补缺项。用官方 @larksuite/cli 和 https://github.com/kzz-x/chadian-cli 最新正式发行包，读包内 README，运行 node tools/bootstrap.mjs --target codex 预检，确认目标和安装授权后加 --apply（AGY、OpenCode 改用 agy、opencode）。仅授权过期时只引导我本人重新授权，再用 doctor 和 verify 核对本人、角色和站点。不要替我登录、借号或启动后台。拒绝安装时可手动用网页，身份不符、无权限或无法验证时停止。

从正式发行包根目录运行 `node tools/bootstrap.mjs --target codex`，按实际工具替换为 shared、agy 或 opencode。只有本人允许安装时才加 `--apply`。已有受保护或多个不确定入口时停下核对。飞书 CLI 缺失时用 npm 安装官方包，已经安装但授权失效只由本人完成飞书授权。完成后核对 `doctor` 和 `verify`。常规升级按本版 SKILL.md「调用前」处理，不跨渠道。

## 取用与协作 · 1.7.5

> 单独执行先按 ../SKILL.md「调用前」核版，同次已查不重复，更新后重读本节。

- 做动效先用 `chadian recommend "画面、用途或需要替换的内容" --agent Codex`。从安装目录执行 `node scripts/chadian.mjs`，用实际代办工具名 Codex、AGY 或 OpenCode，代办的后续业务操作也带上 `--agent`，本人直接操作不加。Agent 名称为自报，不代表额外权限。不要把完整提示词、凭据或文件路径发给搜索接口。
- 推荐结合本人收藏、同类用途成功复用和团队数据。看固定版本、实播预览、依赖与限制，先核对授权和可替换项。仅参考、未确认与混合案例不能整体套用，混合仅准用已标明部分。无合适项就自行设计。指定卡片或旧版严格按 ID 和 stamp 取用，缺件或无权停止，不替换。
- 查公开单项时用 `chadian rank --metric favorites --period month --category 模板`。指标为 clicks、downloads、likes、favorites、people、uses，时间 week、month、all。支持 --channel、--purpose、--offset 和 --limit。飞书点击按同账号同卡首次打开算，核实下载只计成功回执。使用人数按账号，使用次数按账号、项目和卡片去重。
- `chadian reactions` 查本人点赞，`chadian bookmarks` 查收藏。仅在用户明确要求时点赞或收藏，先提示团队可见总数、Kai 可查看实名。先预演 `chadian like 资产ID` 或 `chadian unlike 资产ID`，确认后加 --apply。仅本人可查数据中心，禁止代办查询。只推荐、预读和轮询不计点击、下载或复用。
- 投稿沿原单校验。上传网盘、站内送审、审核通过和发布分开。断线先用原单号查状态和文件指纹，只补缺项，不重复提交、建卡或自审。
