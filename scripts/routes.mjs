// Explicit list. No arbitrary API paths, headers, redirects, cookies or SQL.
import {site} from './site.mjs';
export {site};
export const routes=Object.create(null);
function section(prefix,commands){
  for(const spec of commands.trim().split('\n')){
    const [name,verb,suffix,...summary]=spec.trim().split(/\s+/);
    const path=prefix+(suffix==='.'?'':suffix);
    if(routes[name])throw Error('重复命令 '+name);
    routes[name]={name,verb:verb==='FILE'?'GET':verb,path,binary:verb==='FILE',params:Array.from(path.matchAll(/:(\w+)/g),m=>m[1]),summary:summary.join(' ')};
  }
}
section('',`
index GET directory/index 可见目录和筛选字段
revision GET directory/revision 目录修订
search GET directory/search 站内检索
cards GET directory/cards 回读卡片，可指定多个 id
edition GET directory/editions/:id/:revision 固定版本
uploaders GET directory/uploaders 投稿人索引
preview-asset FILE art/:asset/:file 站内媒体
file FILE studio-file/:id 审核附件
preview FILE studio-preview/:asset/:stamp 固定版预览
prepared-file FILE studio-approved/:asset/:kind/:digest 通过后取回原版文件
`);
section('api/studio/',`
whoami GET terminal/native/identity 本人身份与权限
session GET session 站内角色
drafts GET drafts 私人草稿和待审投稿
draft GET drafts/:id 收稿单与同版材料
file-begin POST files 登记文件指纹
file-put PUT files/:id/:part 上传原始分片
file-finish POST files/:id/finish 核验分片
intake POST intake 极简投稿
draft-save POST drafts 创建或保存草稿
organize POST drafts/:id/organize 整理依赖
draft-state POST drafts/:id/state 草稿送审、退回、归档或恢复
prefetch POST drafts/:id/prefetch 预读待审核文件
publish-ready POST drafts/:id/publish-ready 发布已准备的收稿单
news GET prepared-news 等待待审更新
members GET members 角色成员
people GET people 检索可见人员
member-set POST members 更改成员角色
`);
section('api/studio/team/',`
recommend GET recommend 任务推荐，按贴题程度与本人收藏等选卡
rank GET rank 团队排行榜，可选指标与时间
reactions GET mine 本人点赞
like POST likes/:key 点赞，团队看总数，Kai可查看姓名
unlike POST likes/:key 取消点赞
insights GET insights 仅本人数据中心，默认排除本人
`);
section('api/studio/library/',`
grade POST case-grade/:key 案例分级和可用范围
listing POST listing/:key 上架或下架
history GET history/:key 历史版本与分支
source GET source/:key 工程来源及固定版本
bookmarks GET bookmarks 收藏夹和收藏
folder POST folders 保存收藏夹
bookmark POST bookmarks/:key 更新收藏关系
activity GET activity 取用、贡献和排行
card-activity GET activity/:key 单卡使用明细
request POST requests 记录取用请求
receipt POST receipts 核验下载或实际产出回执
`);
section('api/studio/changes',`
pending GET . 审核队列
inbox GET /inbox-status 红点与进度
adopt POST /account-ready 关联本人提交
guide GET /guide/:key 使用说明
compare GET /properties/:key/drive 对照网盘说明和标签
drive-revision POST /properties/:key/drive 处理说明修订
properties GET /properties/:key 所有可编辑字段
patch POST /properties/:key 修改指定字段
change-start GET /for-card/:key 取得改版、分支、回退的底稿
change-files POST /for-card/:key/drive-files 从网盘取改版材料
reviewers GET /reviewers 频道审核人
reviewer-set POST /reviewers 调整频道审核人
change GET /:id 改版详情
change-save POST . 保存改版、分支或回退
change-state POST /:id/state 提交或审核改版
change-run POST /:id/run 执行已批准的改版
change-step POST /:id/drive 续传改版
`);
section('api/studio/drive/',`
upload-status GET upload-status 上传准备情况
drive-status GET status 关联状态
reviewer-status GET reviewer-status 审核网盘状态
drive-connect POST connect 本人网盘授权地址
drive-disconnect POST disconnect 解除网盘关联
suggest POST suggest 投稿字段建议
packages GET packages 完整投稿记录
package-create POST packages 从暂存文件建立完整投稿
import POST packages/existing 从已核对的飞书项目建卡
import-check POST packages/check 检查已有工程
package GET packages/:id 完整投稿详情
package-state POST packages/:id/state 审核完整投稿
package-run POST packages/:id/run 执行已批准的投稿
package-step POST packages/:id/step 原单续传
`);
section('api/studio/admin/',`
recovery GET recovery/:key 单卡恢复信息
handoff GET developer-handoff 开发交接
archive POST submissions/:kind/:id/archive 归档投稿
archived GET submissions/archived 已归档
verified-preview POST cards/:asset/verified-preview 绑定已核验预览
attribution POST cards/:asset/intake-attribution 纠正投稿关联
admin-listing POST cards/:asset/listing 管理员调整上架
admin-cards GET cards 含下架项目的目录
uploads GET uploads 提交总览
`);
section('api/studio/removals',`
removals GET . 移除记录
removal-check GET /card/:key 移除影响
removal-authorize POST /card/:key/authorize 按站内流程申请移除
remove POST /card/:key 移除卡片
removal-status POST /:id/status 查询处置进度
reconcile POST /:id/reconcile 对账与恢复
`);
section('api/studio/web/',`
web-guide GET guide 本人工作区
rules GET rules 现行入库规范
web-task POST tasks 创建网页代办
web-tasks GET tasks 网页代办列表
web-revoke POST tasks/:id/revoke 撤回网页代办
manifest POST manifest 项目清单
download-file FILE download/:key 固定版本取件
filters GET filters 保存的筛选
filter-set POST filters 保存或移除筛选
feedback GET feedback 反馈列表
feedback-add POST feedback 提交反馈
reply POST feedback/:id/reply 处理反馈
audit GET activity 操作记录
checks GET status 验收记录
verify-feature POST status/:feature 记录已完成的本人验收
`);
section('api/studio/agent/',`
agent-hint POST hint 旧交办提示
tasks GET tasks 旧交办记录
task GET tasks/:id 交办详情
task-decision POST tasks/:id/decision 确认或撤回旧交办
`);
section('api/studio/terminal/',`
terminal-access GET access 核对试用资格
background GET background 后台设备与分析方式
analysis POST background/analysis 切换分析方式
background-revoke POST background/revoke 停止后台准备
revoke POST revoke 撤回终端授权
_pair POST native/pair 登记本人设备
_prepare POST native/:link/prepare 处理新收稿单
`);
export function address(name,args=[],query={}){
  if(!site)throw Error('请先运行 setup 核对正式站。');
  const entry=routes[name];
  if(!entry||entry.params.length!==args.length)throw Error('操作或位置参数不正确，请运行 chadian help '+name);
  const parts=entry.path.split('/');let n=0;
  const url=new URL(parts.map(part=>{
    if(!part.startsWith(':'))return part;
    const key=String(args[n++]??'');
    if(!key||key.length>320||/[/\\?#%\x00-\x1F]/.test(key)||key==='.'||key==='..')throw Error('无效的资产编号、文件名或版本。');
    return encodeURIComponent(key);
  }).join('/'),site);
  if(!url.href.startsWith(site))throw Error('请求已拒绝。');
  for(const [k,v] of Object.entries(query))if(v!==undefined)
    for(const item of [].concat(v))url.searchParams.append(k,String(item));
  return url.href;
}
