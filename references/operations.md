# 安装与操作

按[仓库首页](../README.md)安装。使用的是公司飞书 CLI 的本人身份。安装包不含站点地址、人员列表或授权信息，安装不会加入团队或分配角色。

## 第一次使用

在 AGY、共享技能目录、Codex 或 OpenCode 中调用已安装目录下的 `scripts/chadian.mjs`。例如，在 Windows 的 AGY 中运行下列命令。

```powershell
$cli = "$HOME\.gemini\config\skills\chadian-cli\scripts\chadian.mjs"
node $cli doctor
node $cli verify
node $cli whoami
```

首次直接运行 `verify` 会用飞书 CLI 查询当前账号可见的同名应用，只使用与预先固定的正式站摘要相符的 HTTPS 地址。若未能发现，执行 `node $cli setup "正式站首页地址"`。本机站点配置保存在 `~/.config/chadian-cli/site.txt`。也可设置 `CHADIAN_SITE`，同样须通过地址核验。卸载时移除自己安装的技能目录和这份本机配置即可。已经设置后台设备的用户须先按文末说明核对任务和设备授权。

## 访问失败时

| 提示 | 处理 |
| --- | --- |
| `SITE` | 请用内部提供的正式首页地址。确认没有复制预览站、短链或其他应用地址。 |
| `FEISHU` | 在本机检查 `lark-cli auth status`。若失败命令是应用文件操作，需确认当前飞书应用授权和账号本身是否具备对应的应用存储能力。站内投稿权限和应用文件权限分开核对。 |
| `CLI_ROLE` | 未能核实当前账号的投稿或管理员角色，请负责人核实原站角色。 |
| `CLI_PILOT` | 该后台操作仅限指定账号。普通投稿、检索和取件无需登记后台设备。 |
| `CLI_CLIENT` | 站点无法核对当前飞书应用下的本人身份。请负责人确认应用配置，不要借用他人的授权。 |
| `IDENTITY` 或其他 `CLI_*` | 停止当前操作，核对飞书 CLI 应用和当前账号。不要发送凭据、个人目录或完整诊断日志。 |
| `HTTP_403` | 请求已被拒绝，请核对具体业务权限。 |
| `CLEANUP`、超时或连接中断 | 身份文件清理或业务结果未确认。按原单核对，不能重复提交。 |

每次连接会在本应用存储上传一个 64 字节随机摘要，核验后在本次调用结束时按路径、文件名和大小确认并清理。校验凭据最多有效 15 分钟，绝不导出飞书令牌。`login` 只核验已有授权。`logout` 不退出飞书。个人账号须自行完成飞书 CLI 的必要授权。

以下示例均接在 `node $cli` 后。尖括号替换为真实值，参数文件使用 UTF-8。

## 检索和下载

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

```text
upload ./shot.blend --origin 原创
upload ./shot.blend --origin 原创 --apply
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

完整投稿用 `upload <目录>`。`投稿清单.json` 需提供 category、channel、title、assetKey、version、uses、style、format、usage、prompt、origin、keywords、dependencies、files，案例另有 caseSource。用途、风格、格式、关键词、依赖为数组。files 使用相对路径 path 和 role。project、poster、preview 各一份，附加材料用 extra。`同版预览记录.json` 含制作方式 method 和三份主文件的 assets 数组，每项写 role、path、sha256。仅在核实材料和来源后填写。普通投稿按权限送审。管理员整包直发需另有明确上架指令，使用 `--publish --apply`。已有卡用改版流程。

## 属性、收藏和其他管理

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

更多功能通过 `help` 列出的命名接口调用。查询参数用 `--query "@查询.json"`，请求对象用 `--data "@操作.json"`，只接收 JSON 对象。路径占位按列出的顺序传位置参数。先核对原记录、影响和必填项，预演出现 requiresConfirm 时按原值传 `--confirm`。文件分片通过 `stage` 或 `upload`。设备登记走 `prepare`。部分旧交办接口仍受原站配置约束。没有权限或缺少输入时返回原因，不自行猜测字段。

| 工作 | 常用入口 |
| --- | --- |
| 站内规则、草稿、上传 | rules、drafts、draft、draft-save、stage、organize、draft-state |
| 版本、分支、回退 | history、change-start、change-save、change-state、change-run、change-step |
| 飞书、说明和标签 | drive-status、upload-status、compare、drive-revision、packages、package、package-run、package-step |
| 反馈、收藏、筛选和统计 | feedback、feedback-add、reply、folder、bookmark、filters、filter-set、activity、card-activity |
| 管理、回收和审计 | admin-cards、uploads、archived、members、reviewers、removal-check、recovery、audit、checks |

## 工作站和第二层 AI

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

第二层默认 off，按明确许可选 codex、opencode 或 custom。指定模型例 `model model opencode <模型名> --apply`。也可用 `model path codex <可信程序绝对路径> --apply`。其他 Agent 可用 `model path custom <本机自有的.exe或.mjs或.cjs> --apply`，程序从标准输入收一行 JSON，包含 version、instructions、facts、schema、image。仅输出符合 schema 的 JSON 对象。也可用 `model local <本机端口> <视觉模型名> --apply` 连接本机兼容服务，选择 custom。模型收到缩小的 JPEG 与特征摘要，可能计费。缓存命中、无新稿或关闭第二层时不发起模型分析。模型只提供卡片文字建议，不能决定原创性、许可、署名或上架。

后台自启动仅在另获授权后使用 `scripts/review-service.ps1 -Mode Check` 和 `-Mode Enable`。它在当前 Windows 用户登录时启动，该用户的电脑需开机且联网。用 Status、Pause、Resume、Remove 管理本地任务。最近工作结果保存在 `%LOCALAPPDATA%\ChadianCatalog\Terminal\cli-worker.json`。移除任务不会撤回站内设备。确认后 `prepare stop --apply` 会撤回该账号的后台准备授权，包括其他已关联工作站。先停工作进程、核对设备，再撤回或退出。
