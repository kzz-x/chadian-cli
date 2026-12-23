# 差点后期 CLI Skill

用自己的飞书账号在 AGY、Codex 或 OpenCode 里搜索资产、看预览、按版本取件和投稿。审核、上架和维护卡片沿用原站权限。

支持 **Apple 芯片 Mac、Intel Mac、Windows ARM64 和 Windows x64**。四种平台共用一个安装包。仓库公开，内部站点地址、业务数据和任何人的授权都不随包分发。

## 直接发给 Agent

> 从 https://github.com/kzz-x/chadian-cli 的最新正式版安装 chadian-cli 到你自己的技能目录。用我这台电脑已有的飞书 CLI 本人授权运行 verify，告诉我能否投稿。已有版本先核对再升级，不动本地修改，不开后台，不改业务数据。

## 使用模板

从站内「复制给 AI」或「复制调用提示词」交办，标准版安装后，Agent 默认备份并升级标准版、自动记录成功产出。两项独立，用户明确关闭或复制的提示词要求仅检查、不升级、不回传时，分别遵守，禁止用默认值覆盖。只在受托使用 CLI 时执行，不启动常驻任务。Agent 用本人的权限取件并核实下载，制作完成后运行 `use`。关闭授权后新提示词只记录核实下载。统计不上传原件、成片、文件名或路径。直接从网盘取件没有 CLI 下载回执。

## 手动安装

准备好 Node.js 22.12 或更高版本，以及已用本人账号授权的 [飞书 CLI](https://www.npmjs.com/package/@larksuite/cli)。先用 `node --version` 和 `lark-cli --version` 核对。在 macOS 终端和 Windows PowerShell 中使用同一组命令。

```sh
git clone --depth 1 --branch v1.6.2 https://github.com/kzz-x/chadian-cli.git
cd chadian-cli
node install.mjs --target agy --verify
```

没有 Git 时可[下载 ZIP](https://github.com/kzz-x/chadian-cli/releases/download/v1.6.2/chadian-cli-v1.6.2.zip)，完整解压，在包含 `install.mjs` 的目录执行最后一行。安装到其他 Agent 时，将 `agy` 替换为下表中的参数。只需装一处。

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
