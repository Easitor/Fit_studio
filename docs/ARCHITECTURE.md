# Fit Studio 架构

## 运行边界

浏览器使用 index.html、CSS、按顺序加载的经典脚本、Canvas 和 localStorage，不需要构建。Node HTTP 只提供公开前端资源和同源 API。默认无数据库；配置后个人账号使用 SQLite 或 Supabase PostgREST。伙伴空间只依赖 Supabase。模型凭据只进入服务端。

|模块|职责与依赖|
|---|---|
|js/figure.js、motion.js、exercises.js|43 项动作目录。Fig 按视角读取 6 帧图集。Motion 对姿势关键帧插值并绘制二维关节、器械、动作阶段和轨迹，与图片模式共享播放时钟|
|js/plan.js、coach.js|篮球示例、问卷计划、周期处方、负荷建议、饮食及伤病周替换。app 通过 PL 接口访问两类计划|
|js/training-tools.js、equipment.js|配重、热身、时长、周报、热力图、按动作比较等长周期和器械教学|
|js/account.js、sync.js、backup.js|个人账号本地命名空间和三方合并、访客伙伴空间、备份校验和导入回滚|
|js/experience.js|从按动作分组的有效记录计算连续训练天数和所选日的匿名组数分布。整课完成后用组数列表在首页生成本机竖图，预览时编码 PNG，忽略已过期的生成结果。沉浸训练的切换标记仅保留在当前记录窗内，刷新恢复计时不会自动完成动作|
|js/plan-advisor.js、app.js|本地助手和提案校验、视图、导航、训练与休息双时钟、记录、恢复、备份和计划应用|
|server.js、config.js|静态白名单、请求边界、空间授权、服务配置和路由|
|account-server.js|密码散列、恢复码、会话与账号文档、SQLite 迁移及 REST 适配|
|advisor-server.js、openai-provider.js|会话、限流、同意标记、消息校验和模型调用|
|manifest.json、sw.js|应用图标和启动设置。预缓存 v44 共 64 项，导航联网优先，离线回退首页。API 不缓存|
|js/pilot.js、pilot-server.js|可选试点。独立于账号与训练备份。单实例 Azure 使用 /home/data/fit-studio-pilot.sqlite，其他环境默认禁用，开发测试用 FIT_PILOT_FILE 指向独立文件或 :memory:。最多同时保留 200 行。GET /api/pilot 只返回汇总，POST 仅接收试点随机码和事件名|

## GitHub Pages 网页版

`gh-pages` 分支仅包含首页、manifest、Service Worker、样式、经典脚本、图标和图集，以及禁用 Jekyll 的空文件。页面使用相对资源路径，在 github.io 上不探测或调用自托管 API。个人记录保存在浏览器中。同一域名下的项目共享浏览器存储来源，敏感数据建议使用独立域名自托管。

## HTTP 接口

请求正文采用 JSON。账号 Cookie 仅在 /api 下使用。拒绝浏览器跨来源写入。响应中的配置状态不代表上游可达。

训练数据 PUT 共用 js/backup.js 的 syncLimit。账号先合并再序列化，伙伴空间按档案分别序列化。前端用 TextEncoder 计算最终请求正文的字节数，到 80% 提醒，超过 4,000,000 字节阻止对应 PUT。服务端仍独立累计请求块长度并返回 413。账号冲突在预检通过后才保存新的恢复副本，收到 409 或 413 会在副本未被其他标签页修改时还原原副本。伙伴空间拉取成功不清除上传超限提示。

本机占用按 Fit Studio 的 localStorage 键和值各 UTF-16 码元两字节估算，含各账号、伙伴缓存及备份副本。达到约 4 MB 时提醒备份。此估算不等于设备可用空间、实际浏览器配额或同步正文大小。未写入 localStorage 的内存修改仍需优先导出。

|方法|路径|参数和结果|
|---|---|---|
|GET、HEAD|/、/index.html、/sw.js、/manifest.json、/js、/css、/icons 下的白名单文件|公开静态资源|
|GET|/api/ping|ok、accounts、cloud、ai、sync|
|POST|/api/account/register、/api/account/login|email、password。返回 id、email、revision、document 并设置会话|
|POST|/api/account/logout|撤销当前会话，清 Cookie|
|POST|/api/account/recovery|当前会话、accountId、password。返回仅展示一次的 recoveryCode|
|POST|/api/account/reset|email、recoveryCode、password（新密码）。消费恢复码并撤销全部会话|
|POST|/api/account/password|当前会话、accountId、password、newPassword。使恢复码和所有会话失效|
|POST|/api/account/revoke|当前会话、accountId、password。退出所有设备|
|POST|/api/account/delete|当前会话、accountId、password、confirm 值为 DELETE。删除个人账号行|
|GET、PUT|/api/account/data|按会话读取。更新需 accountId、revision、document，版本冲突返回 409|
|POST|/api/plan-advisor|有效会话、consent 为 true、messages、context。返回 reply、changes|
|POST|/api/spaces、/api/join|deviceSeed，创建可带 nickname，加入需 code。返回 code、deviceId、role、token|
|GET|/api/spaces/:code/profiles|成员读取共享档案|
|PUT|/api/spaces/:code/profiles/:pid|仅当前设备前缀，写入 data、name、kind、owner|
|DELETE|/api/spaces/:code|仅创建者，可删除空间及档案|

## 数据与合并

个人账号表 fit_accounts 以 UUID 为主键。邮箱唯一，password_hash 存盐和 scrypt 结果，recovery_hash 存高熵恢复码的摘要，sessions 存会话列表，auth_version 保护认证状态并发更新。训练文档 document 在 Supabase 为 JSONB，SQLite 为 JSON 文本，revision 用于版本比较。详见 [账号迁移](ACCOUNT_MIGRATION.md)。

- 记组重量步长 fitstudio_weight_step_v1 是浏览器偏好。组间休息 fitstudio_rest_v1 只写入 sessionStorage，按账号和档案匹配。运行时使用截止时间，暂停时使用剩余毫秒数。两项均不参与云同步。
- 访客主档案 fitstudio_v1、档案列表 fitstudio_profiles 和其他 fitstudio_data_* 使用原键。账号以 fit-account、账号 ID 和冒号作前缀。逐组记录兼容旧 w/r 和 sets，计时轮次保存在 stepSeconds。
- 个人账号约每 12 秒拉取，保存后防抖。上次同步基线与本地、远端做三方合并。单端变化取变化方，对象递归，列表按 ID、记录标识和出现次数合并，体重按日期识别，逐组按 uid 匹配，合并后重算顶组。两端同时重做的 planData 整体选择。写冲突时重新读取，最多尝试五轮。每轮从本机读取基线，若其他标签已写入更新版本则重试。按账号前缀响应存储事件。档案、基线与登录标记通过 Backup.commit 批量写入，null 表示删除，失败时逆序恢复。大文档会增加带宽和存储压力。
- 访客伙伴空间用 spaces.code 及 profiles 的 space_code、profile_id 联合主键，后者由设备 ID 与本地档案 ID 组成。签名绑定空间、设备和角色。约 30 秒轮询，伙伴副本只读，自己按整份档案推送。个人账号模式不启动此轮询。联网事件重新探测服务。拉取和推送在响应后核对空间配置，退出时移除已登记的只读缓存。上传期间的新保存留到下轮推送。
- 当前备份格式为 app=fit-studio、version=1，旧 fitstudio/entries 走合并导入。导入前保存快照，写入中失败尝试恢复原值。浏览器存储不提供跨标签事务。

## 个人账号冲突恢复

- 自动同步使用同步基线、本机文档和最新云端文档。对象忽略字段顺序，数组保留顺序。标量分歧及一端删除、另一端编辑时暂停本轮写入。重新登录后保留已有基线供同步检测。访客导入与伙伴整档共享不使用此冲突界面。
- 冲突预览暂存在内存，刷新后重新计算。用户可按本机或云端优先统一处理冲突字段。提交前重新核对账号、基线、云端版本和本机快照。若版本变化则重新比较。没有稳定标识的旧数组仍按内容和出现次数匹配，有可能保留相近重复项。
- 选择时，先把预期文档、备选文档和预期版本写入账号前缀下的 sync-recovery，存储不足时不发送。仅保留最近一次。撤销要求两端文档和版本仍匹配，否则只允许导出备选或清除。导出使用既有备份格式，不包含令牌、密码、基线或偏好。浏览器中断、多标签及服务器响应丢失仍可能需要手动核对。

## 本地分析和写入检查

- dashboard 复用逐日正式组历史，以本地当天为截止日期。训练日、组数、容量、突破和肌群分布支持 7 或 28 日窗口。动作的各标注肌群都增加一组参与记录，负重次数容量在标注肌群之间均分。未知动作归入未分类。计时、米数与徒手不增加负重容量。原八周图也复用 setVolume。
- 疲劳线索是记录筛选规则。优先提示近 7 天不适。要求至少 2 天有评分、共 4 个有效 RPE 且覆盖至少半数正式组。至少一半已评分组 RPE ≥ 9 时提示高用力。两个连续 7 日窗口都符合最低覆盖、组数未下降且平均 RPE 增加至少 1 时提示上升。未触发提示不代表已恢复。仅供回看，不给医疗结论或自动修改课表。
- 日历在原月度记录上叠加当前排程和标记，可查看至今天加 84 天所在月。仪表盘及日历仅从当前档案读取，不引入新的后端接口或持久化字段。

- Coach.progression 只用截至所选日的训练，按当前处方比较。最近两次间隔不超过 21 天才判断连续达标。计时、距离、混合负重、组数不符、RPE 缺失及不适时不提示加重。疑似平台期采用可复现的保守条件，最近四次跨度 14 至 42 天，组数、重量、单位、总次数、最佳单组次数一致，每组记录 RPE，各日最高 RPE 未低于首次。优先处理不适、减量和已达标情况。这是本地启发规则，无法推断睡眠、动作质量或历史计划变化。
- TrainingTools.personalRecords 按日归并后依次比较同单位最高重量、最高单日负重容量及相同重量下单组完成量。按日取最大值，避免同日多个组重复刷新。手工主项用 liftRecords 另算。PR 和平台期都不持久化，修正或删除源记录后重算。


- exerciseHistory 按动作和日期合并记录，exerciseTrend 接收同一动作的日记录、截止日期、周期长度和旧记录默认单位。两个等长窗口按日历日期计算，排除所选日之后的记录。不适标记单独计天，没有正式组时不增加训练天数。视图只读取当前档案，不生成新的存储键。
- js/backup.js 同时向经典脚本和 Node 提供校验逻辑。导入前校验备份与撤销快照，账号写入检查文档键、列表和各档案。自动同步先校验远端和合并结果，遇到格式问题不安装新快照。伙伴拉取先组装缓存、清理项和列表操作，再一次性调用 Backup.commit，失败尝试逆序恢复。
- 当前备份结构仍为第一版。未知显式版本或导入范围会被拒绝。该检查不覆盖所有历史自定义扩展，升级前用副本验证旧数据。服务端部署需同时带上 js/backup.js。无需 SQL 迁移。

## 离线与服务边界

问卷草稿只在当前页面内存中按档案暂存，切换页面或档案后可继续编辑。生成计划时先尝试保存，写入失败时继续使用原计划，保留问卷输入供重试。

应用更新先下载并缓存静态资源。首装由浏览器正常激活，后续版本在仍有旧页面时等待。用户确认后，页面通知等待中的 Service Worker 激活。发起更新的页面在控制器切换时复核输入、计时和待保存状态，安全时重载一次。其他标签页保留当前画面。关闭所有旧页面后，浏览器也可自行激活已安装的版本。应用更新不迁移个人数据。

浏览器离线时可以记组、看历史和退出伙伴空间。账号与伙伴轮询相互独立，恢复联网后重新探测伙伴服务。退出空间不会撤销服务器端设备权限或删除线上数据。服务端不依赖浏览器的只读标志，按会话或空间设备验证写入权限。

联网助手的会话、输入校验和进程额度集中在 advisor-server.js。提供方只负责协议转换与推理，浏览器保留本地规则和应用确认。参见 [助手设计](AI_ARCHITECTURE.md) 与 [工程路线图](ENGINEERING_ROADMAP.md)。

## 扩展点

新增动作时同步维护动作 ID、姿势、三视角图集、器械、缓存清单和测试。对特殊支撑姿势在 Motion.pose 中增加约束。在 Motion.lesson 定义阶段名称与停看位置，播放器和画布用 Motion.stepAt 显示当前阶段。新增模型适配器应在服务端实现 `propose({instructions, context, messages})`，返回 `{reply, changes}`，保留会话校验、用户选择、超时和应用前预览。
