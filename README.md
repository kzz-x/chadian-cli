# 差点后期 CLI Skill

在 AGY、Codex 或 OpenCode 里，用自己的飞书账号搜索团队资产、看预览、按版本取件和投稿。审核、上架和维护卡片由原站按角色核准。

**安装不等于开通。** 这是团队内部站点的客户端。仓库公开，站点数据、个人授权和内部地址不随包分发。请用自己的飞书 CLI 授权运行 `verify` 确认是否可用。不要使用别人的登录信息。

## Windows 快速安装

适用于 Windows x64。准备好 Node.js 22.12 或更高版本、已用自己账号授权的飞书 CLI（`lark-cli.cmd`）和 Git。在 PowerShell 里执行以下命令。使用 AGY 时保留最后一个参数。

```powershell
git clone --depth 1 --branch v1.2.0 https://github.com/kzz-x/chadian-cli.git
.\chadian-cli\install.ps1 -Target AGY
```

没有 Git 时，可从 [Releases](https://github.com/kzz-x/chadian-cli/releases) 下载 `chadian-cli-v1.2.0.zip`，完整解压后在包含 `install.ps1` 的目录运行 `.\install.ps1 -Target AGY`。

| 使用环境 | 安装参数 | 目标目录 |
| --- | --- | --- |
| AGY | `-Target AGY` | `~/.gemini/config/skills/chadian-cli` |
| 通用 | `-Target Shared` | `~/.agents/skills/chadian-cli` |
| Codex | `-Target Codex` | `~/.codex/skills/chadian-cli` |
| OpenCode | `-Target OpenCode` | `~/.config/opencode/skills/chadian-cli` |

选择一处安装即可。安装器校验文件摘要，保留已有目录，不会启动网页登录、登记后台任务或改账号权限。日常操作无需安装渲染工具。只有负责处理预览的获准工作站需要额外的 `-WithRenderer`。

## 第一次使用

重新加载 Agent 的技能后，可以直接提出下面的请求。

> 用 chadian-cli 检查我的身份和权限，搜索“芯片”，只展示前五条，不下载、不改数据。

也可以从 PowerShell 核对。使用其他安装位置时，请替换第一行路径。

```powershell
$cli = "$HOME\.gemini\config\skills\chadian-cli\scripts\chadian.mjs"
node $cli doctor
node $cli verify
node $cli search 芯片 --limit 5
```

首次连接会在本人可见的应用中匹配正式站，地址仅保存在自己的电脑上。若返回 `SITE`，向团队获取正式站首页地址，再运行 `node $cli setup "正式站首页地址"`。不接收任意服务器地址。

## 谁能用

- 已有站内投稿权限的同事可按原权限使用，管理员沿用原站权限。仅有浏览权限的账号不能使用 CLI。后台准备仍限原指定账号。
- 每人都要用本人的飞书 CLI 授权，并能在妙搭应用存储创建、查询和清理自己的临时校验文件。若飞书拒绝文件操作，保留错误码，请负责人核实，不要自行申请开发权限。
- `verify` 检查本人、角色、可见资产和审核队列，不会修改业务卡片。鉴权会写入一个 64 字节的短时摘要，调用结束后清理并回查。飞书令牌由飞书 CLI 保管。
- `writer: true` 表示有投稿权限，`admin: true` 表示有管理权限。遇到 `CLI_PILOT`、`CLI_ROLE`、`FEISHU` 或 `HTTP_403`，请把错误码和失败命令反馈给负责人，不要发送密钥、登录文件或完整诊断日志。
- 业务写入先预演。给 Agent 的明确授权只覆盖指定动作和对象。下载限制、审批和原投稿人署名继续遵循原站规则。

详见[操作手册](references/operations.md)和 [Agent 使用说明](SKILL.md)。可在仓库根目录运行 `node --test tests/*.test.mjs` 做离线测试。
