# Fit Studio · 健身焚诀

[English quick start & contributions](docs/ENGLISH.md) · [训练组 CSV / CSV specification](docs/SET_CSV.md) · [维护与发布](docs/MAINTENANCE.md)

[![CI](https://github.com/Easitor/Fit_studio/actions/workflows/ci.yml/badge.svg)](https://github.com/Easitor/Fit_studio/actions/workflows/ci.yml)

**[打开 Fit Studio 云同步版](https://easitor-fit-studio.azurewebsites.net/)** · [打开本机版](https://easitor.github.io/Fit_studio/) · [上次打包版本 1.1.1](https://github.com/Easitor/Fit_studio/releases/tag/v1.1.1)

Fit Studio 是一个中文健身 PWA。两个版本首次完整加载后都支持离线训练和本地计划助手。当前网站未启用联网 AI。

- **云同步版**支持个人账号。登录同一账号即可在不同设备间同步训练记录。伙伴空间从访客模式进入，持有空间码的成员可以查看共享档案。使用前请阅读[数据和隐私说明](docs/PRIVACY.md)。
- **本机版**使用 GitHub Pages，记录保存在当前浏览器。两个网址的本机数据相互独立。要迁移已有记录，请先从本机版导出 JSON，在云同步版以访客身份导入，首次注册时选择合并访客记录。

### 首组体验招募中

邀请 **5–8 位年满 18 岁的宿舍短训或篮球爱好者**。花 3 分钟用篮球示例试记一组，告诉我们最难找的一步。无需注册或实际运动，请用虚构数据。

**[打开试用入口](https://easitor-fit-studio.azurewebsites.net/?pilot=1)** · [反馈卡点](https://github.com/Easitor/Fit_studio/issues/4) · [查看试点进度](https://easitor-fit-studio.azurewebsites.net/?pilot=stats)

自愿加入统计的体验者，请在第一次记组后第 7–13 天用同一浏览器再次打开。统计单位是浏览器，样本少于 5 个完整观察窗口时不展示回访率。[统计口径和退出方式](docs/PRIVACY.md#首组试用)

运动医学医师、物理治疗师及运动营养专业人员可[认领一项复核](https://github.com/Easitor/Fit_studio/issues/3)。[专业复核清单](docs/PROFESSIONAL_REVIEW.md)目前全部待审。请勿在公开讨论区提交任何个人健康信息或联系方式。

### 试做第一组

1. 选择篮球示例，或填写自己的训练条件。宿舍短训可在计划助手输入“下周五只能在宿舍练 25 分钟”，先把参考日期选到下周，核对器材和预计用时再应用。
2. 点选有动作的训练日，进入「沉浸训练」。确认实际重量和次数，计时动作填实际秒数，无额外负重填 0 kg。计划组数达标后，休息结束时自动切换动作。无休息的动作会留出 5 秒供撤销。退出、编辑、保存失败或本次标记疼痛时不会自动切换。也可用「开始训练」手动控制。
3. 点首页的恢复参考、近 28 天突破和连续训练，分别查看用力与不适记录、个人纪录和日历。连续天数统计截至今天或昨天的连续正式训练日。周历左右箭头可切换上周、下周，点「回到今天」返回当天。
4. 当天或过去的日期只要记过正式组，就可点「分享成绩」预览小红书竖图（3:4）或朋友圈方图（1:1）。整课完成后，首页会自动在本机生成竖图，点「预览分享」后可保存或主动分享。未来日期的记录到当天才计入成绩。

组织小范围试用时，下载 [首组体验观察表](tools/pilot.html) 并在浏览器中打开。表内有宿舍和篮球两条任务、匿名人数统计、次周反馈和汇总导出。该工具独立离线运行，训练应用不会向它发送记录。

篮球示例采用 [USDA 的能量换算口径](https://www.nal.usda.gov/programs/fnic)粗估三项宏量营养素的热量。疼痛提示参考 [AAOS 膝部练习说明](https://orthoinfo.aaos.org/en/recovery/knee-conditioning-program/)和 [NHS 膝痛就医指引](https://www.nhs.uk/symptoms/knee-pain/)。示例与训练分析不能替代个体评估。

**What is this?** A local-first workout planner and training log with a Chinese interface.  
**Features** include personalized plans, timers, progress charts and 43 animated exercise guides.  
**Offline** training is available after the first successful load.  
**Optional services** include account sync, shared spaces and an OpenAI-compatible plan assistant.  
**Quick start** with Node.js 22.13+ by running `node server.js` and opening http://127.0.0.1:8081.  
**License** is [MIT](LICENSE). See [asset credits](CREDITS.md).

![训练主页，桌面浏览器](docs/images/training.png)

[查看 390 像素宽的手机动作库截图](docs/images/library.png)

## 先试一次训练

1. 使用 Node.js 22.13+。解压后在包含 package.json 的目录运行 `node server.js` 或 `npm start`。无需安装 npm 包或构建前端。
2. 打开 [http://127.0.0.1:8081](http://127.0.0.1:8081)。不要直接双击 HTML。首次打开选「创建我的计划」进入个人问卷，或选「先看篮球示例」试用。个人档案和示例分别保存训练记录。问卷未提交时，在当前页面切换栏目或档案会保留输入，手动刷新或关闭页面后会丢失草稿。
3. 点周历里的力量日，试用「示范」「记组」和休息计时。在「数据记录」查看热力图、体重和力量趋势，导出 JSON 留底。备份是明文，请放在私密位置。
4. 「训练计划助手」可先输入“周五只能在宿舍练 20 分钟”，再补充“改成周六，只有 15 分钟”。本地助手根据最近三条需求估算热身、动作和休息时间。确认预览后才改计划，已应用建议可撤销。
5. 首次联网加载完成后可断网重载。支持安装的浏览器可使用安装菜单或添加到主屏幕。后台和锁屏可能延迟提醒。请先完成记录，再刷新或切换版本。

**检查更新**　手机点「更多 → 应用更新」，电脑打开「使用指南」。可从这里检查离线资源版本，有更新时点「现在更新」，也可选「稍后」。训练或填写问卷期间请先完成记录，待计时结束、保存或放弃修改后再更新。旧版本尚无更新入口时，联网打开一次，关闭该站点的所有页面和已安装的应用后重新打开即可。无需重新扫码或清除站点数据。

在「数据记录 → 动作历史」选择动作，点柱形条或选择训练日期，可将当天正式组与前一次训练逐组对照。柱形条展示最近六个有记录的训练日，日期菜单保留更早记录。记组时展开「对照前两次训练」，可查看所选日期之前的重量、完成量、RPE、不适标记和当天备注。历史数据只读，不包含单独录入的主项力量或热身组。旧记录没有单位时按当前动作处方推断。

**手机记组**　重量步长可选 0.5、1、2.5（默认）或 5 kg，浏览器会记住选择。重量和完成量可分别点两侧的加减键或直接输入。数字键盘的下一项切到完成量，完成键只收起键盘。上次训练有同序号、同单位的记录时，可点「沿用上次」填入重量和完成量。不会复制 RPE 或自动保存。计时动作保留实测流程。

**正式组计时**　同一标签页刷新后，从训练首页点带动作名的计时按钮返回原训练日。计时到点后仍需确认记组。已达计划组数时，从首页返回可直接确认完成或选择加练。重置、记组、切换档案会清除相应计时。浏览器限制临时存储、关闭标签页或超过 24 小时后可能无法恢复。

**组间休息**　点底部记组按钮保存本组并按计划开始休息。休息中可准备下一组数值、暂停、继续、增减 15 秒或提前结束。撤销同一动作当天的最后一组会取消对应休息。关闭面板后计时条保留在导航上方。同一标签页刷新会尝试恢复当前档案的计时，切换档案会清除计时。后台和锁屏时提醒受系统限制，返回前台会按截止时间校准。

**个人成绩**　在「数据记录」切换近 7 天或 28 天，查看正式组、训练日、容量、每日组数和个人突破。点突破记录直达对应动作和日期。肌群参与组数会分别计入每个相关肌群，负重容量按标注肌群均分。仅作训练记录对比，无法反映实际肌肉受力。

**疲劳线索**　固定回顾最近 7 天的逐组 RPE 和不适标记，显示样本覆盖率。点击高用力或不适日期可查当天明细。样本不足时不推断身体状态。分析在本地完成，无需模型或账号。

**训练日历**　点日期查看当前课表、已记训练与备注，点击「查看当天训练」打开训练页。可翻至 12 周后所在月份，用「今天」返回。跨日时首页跟随设备的本地日期，正在记录的训练仍归入原先选中的日期。历史课表按目前的排程展示。

**本地趋势**　在「数据记录 → 动作历史」中切换近 7 天或 28 天。统计截至所选日期的连续自然日，并和紧邻的上一等长周期对比。训练天数按有正式组的日期去重。重量取单组最高外部负重，容量按每组记录的重量乘次数再求和。单侧记录按每侧统计，秒数和米数单列。标记不适时优先提示回看，记录不足时不推断进退。无需登录或联网。

**渐进分析与个人最佳**　在「数据记录 → 动作历史」选择动作与日期。按当前计划的目标组数和次数对照，连续两次在相同负重下全组达到次数上限、每组有 RPE 且均不超过 7，才考虑加重。训练页的建议需要手动采纳。疑似平台期提示只描述相近训练条件下的记录变化，不代表生理诊断。展开「个人最佳 PR」可看截至所选日的最高重量、单日容量、同重量单组最佳和最近十项突破。首次记录作为基线，追平保留首次日期。单独录入的主项按相同动作和次数比较重量，与正式组分开。

**多设备冲突**　登录同一账号后，若两端离线修改同一字段，打开「账号与同步」核对本机和云端差异。一次选择适用于所列全部冲突，其他改动合并。处理前会在当前浏览器保存另一种合并结果，替换该账号上一份备用版本。若记录随后没有再变，可点「改用备用版本」并同步。若有新改动，先导出备用 JSON 手动核对，直接导入可能覆盖现有档案。退出账号仍会保留本机副本，可手动清除备用版本。

**导入与同步**　若提示「logs 第 2 条」，表示档案中第 2 条训练记录未通过检查。保留原文件和设备副本，先核对日期、动作标识、组内数值与单位。确认资料来自可信来源后，用副本修正并重新导入。遇到同步暂停时请先导出，不要清除站点数据。

还包括热身组、配重、恢复、伤病调整、运动日、器械教学、动作替换、周期复盘及饮食模板。43 个动作各有三个视角和两个姿势，支持暂停、拖动和变速。默认显示连续关节示意。先用 0.5× 慢放观察轨迹，再点高亮栏中的动作阶段停看，拖动进度或切换三视角 AI 分解图对照。动作轨迹为教学近似，未经逐帧专业校验。[查看手机端示范](docs/images/motion.png)。训练、营养和伤病内容仅作记录和参考，不替代专业评估。

## 离线导出训练组

打开「数据记录 → 数据备份 → 导出训练组 CSV」，用表格工具按日期、动作和单位分析当前档案。文件只含正式组，仍有个人训练信息，请妥善保存。换机或恢复档案请导出 JSON。

其他开源工具可直接使用 [Node 转换器](tools/export-sets.cjs)，无需启动服务或安装依赖。在仓库根目录运行下面的命令，用[虚构样本](examples/training.json)查看三条记录。

```sh
node tools/export-sets.cjs examples/training.json
```

[字段、缺失值和多档案处理](docs/SET_CSV.md) · [校验及转换源码](js/backup.js) · [反馈集成与兼容问题](https://github.com/Easitor/Fit_studio/issues/new?template=integration.md)

## 本地开发

原生 HTML、CSS、经典 JS、Canvas、localStorage、Service Worker 和 Node HTTP。服务端只使用内置模块。修改代码后重启服务，前端开发可在浏览器开发者工具中临时绕过 Service Worker。更新静态资源时同步递增 index.html、js/figure.js 与 sw.js 中的缓存版本，离线测试会自动读取 sw.js。

```sh
node --version
npm test
```

核心测试也可直接运行 `node tests/run.cjs`。每次使用随机本机端口、内存 SQLite 和模拟上游。本地可单独运行浏览器测试，CI 要求 Chromium 回归与 Firefox → WebKit 迁移测试通过。复现命令见 [测试报告](docs/TEST_REPORT.md)。目录、接口和存储模型见 [架构说明](docs/ARCHITECTURE.md)。选取贡献任务请看 [工程路线图](docs/ENGINEERING_ROADMAP.md)。

发布前在干净的源码目录运行 `npm run check:release`。它按文件和行号列出仓库及邮箱占位符、错误缓存号和已删除文档的引用。还会核对 Markdown 行内相对链接中的文件路径和大小写，跳过外部网址和锚点。发现问题时退出码为 1。它独立于 `npm test`，不修改文件，也不检查真实服务配置或密钥。

### 启用本机账号

仅在没有 .env 时将 [.env.example](.env.example) 复制为 .env。用下列命令每次生成一个独立随机值，分别填写需要的签名配置。保存好配置，不要把值提交到版本库或聊天。

```sh
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

在 .env 中将 `FIT_ACCOUNT_FILE` 设为 `./fit-local.sqlite`，填写 `FIT_AUTH_SECRET`，保留 Supabase 变量为空。使用 `node --env-file=.env server.js` 启动。首次注册会自动创建表。生产建议使用应用目录外持久卷。默认启动命令只读进程环境，不自动读取 .env。环境变量已存在时优先于 .env。

|配置|说明|
|---|---|
|HOST、PORT|默认 127.0.0.1 和 8081。容器按需设 0.0.0.0，并限制外部直连|
|FIT_AUTH_SECRET|账号独立签名密钥，至少 32 字符。更换后需重新登录|
|FIT_ACCOUNT_FILE|SQLite 文件路径。不要与完整 Supabase 配置混用|
|SUPABASE_URL|项目 HTTPS 根地址，服务端从 /rest/v1 读写|
|FIT_SUPABASE_SECRET_KEY|仅服务端使用。旧式 SUPABASE_SERVICE_ROLE_KEY 可替代，前者优先|
|SYNC_SECRET|独立于账号、数据库和模型的随机密钥，至少 32 字符。配合 Supabase 开启伙伴空间|
|FIT_AI_API_KEY、OPENAI_API_KEY|两个选一个，前者优先。需同时开启账号|
|FIT_AI_MAX_CALLS_24H|每进程固定 24 小时窗口最多调用次数，默认 100，0 关闭联网，失败也计数。重启重置，多实例不共享。详见 [助手设计](docs/AI_ARCHITECTURE.md)|
|FIT_AI_BASE_URL、FIT_AI_MODEL|默认 https://api.openai.com/v1 和 gpt-4.1-mini。只配置可信 HTTPS 兼容服务|

### 在 Render 上部署完整版

1. 在 [Supabase](https://supabase.com/dashboard) 新建独立项目，选定数据区域。确认 Data API 已启用且暴露 public schema。在空库的 SQL Editor 中依次运行 [accounts.sql](accounts.sql) 和 [spaces.sql](spaces.sql)。已有数据库请先看下方迁移说明。
2. [在 Render 打开部署模板](https://render.com/deploy?repo=https://github.com/Easitor/Fit_studio)，核对仓库、区域和 Free 实例。填写项目根地址 `SUPABASE_URL` 与服务端密钥 `FIT_SUPABASE_SECRET_KEY`（在 Supabase 的 API Keys 创建专用 `sb_secret_` 密钥）。不要填写数据库密码或公开密钥。[模板](render.yaml) 分别生成两个签名密钥，重部署时要保留它们。使用平台分配的端口，无需磁盘或 SQLite。
3. 在模型服务商处设置独立项目、用量限制和费用上限后，在 Render 服务的 Environment 添加 `FIT_AI_API_KEY` 并重新部署。使用其他兼容服务时同时设置 `FIT_AI_BASE_URL` 与 `FIT_AI_MODEL`。本站允许公开注册，每个登录账号都可使用联网助手。每账号限流不能代替全站预算控制。不填密钥仍可用本地建议。
4. 打开 Render 分配的 HTTPS 根网址。在同一网址的 `/api/ping` 检查 accounts、cloud、ai，然后按[部署检查](docs/DEPLOYMENT_CHECKLIST.md)验证实际读写。GitHub Pages 和新网址各自保存本机数据。迁移前先导出 JSON，在新站导入后首次注册时选择合并访客记录。个人账号登录后自动同步，伙伴空间入口位于访客模式。
5. [免费实例](https://render.com/docs/free)闲置后会休眠，唤醒时可能需稍候再重试。此模板关闭代码推送自动部署，更新时请核对变更并在 Render 手动部署。不要把密钥写进仓库、前端或日志。

### Supabase 与部署

1. 用隔离项目预演，备份后验证还原。新建账号库时确认 SQL 当前 schema 是 public，再执行 [accounts.sql](accounts.sql)。需要伙伴空间时，先确定 public.spaces 与 public.profiles 都不存在，再执行 [spaces.sql](spaces.sql)。不要对已有库自动执行，尤其要核对同名 profiles 表。自定义 schema 需另行配置 PostgREST 与服务端访问方式。
2. 服务器设置上表变量。只开个人账号时无需 SYNC_SECRET。只开空间时无需 FIT_AUTH_SECRET。不再使用匿名密钥。检查 RLS、授权、数据隔离和服务角色最小权限，见 [安全审查](docs/SECURITY_AUDIT.md)。
3. 将解压目录部署到独立域名根路径，通过进程管理器运行 `node server.js`，平台注入配置。使用 HTTPS 反向代理并保留原始 Host，关闭 API 缓存，限制请求体和访问频率。不要用静态目录服务直接公开整个仓库。代理日志避免记录空间码、Cookie、请求头和正文。
4. 访问 [/api/ping](http://127.0.0.1:8081/api/ping)，核对 accounts、cloud、ai。它们只表示配置条件满足。用两个独立浏览器和合成数据验证跨端同步、离线重连、冲突和回滚，完成部署检查。
5. 登录后可勾选联网 AI。服务端 OpenAIProvider 调用 Chat Completions，需要 JSON 输出和 max_completion_tokens 支持。未配置、未同意或服务失败时使用本地建议。无 Gemini，也没有拍照识别。不要把密钥放进 js/、HTML 或浏览器存储。

### 账号安全与找回

1. 登录后在「账号与同步 → 账号安全与注销」输入当前密码，选择生成恢复码。将它单独存到密码管理器。换发立即停用旧码。不要把恢复码发给维护者。
2. 忘记密码时，在「忘记密码？用恢复码重置」输入邮箱、恢复码和新密码，再次输入新密码确认。成功后旧码失效，所有设备需重新登录。重新登录后请生成新的恢复码。
3. 账号使用有服务端记录的签名 Cookie。每个账号最多 12 个会话，期限 30 天。普通退出吊销本次会话；修改密码、恢复密码或选择「退出所有设备」会吊销全部会话。改密需要当前密码和两次一致的新密码，同时停用恢复码。
4. 注销前先导出。提交当前密码、输入 DELETE 并确认后永久删除服务端个人账号行及其中的训练文档。浏览器离线副本、伙伴空间、独立备份和导出文件需要单独处理。

### 同步容量与备份

每次同步按完整请求的 UTF-8 字节数计算。达到 3,200,000 字节时提示，超过 4,000,000 字节时停止发送这份数据。账号同步按合并后的全部自有档案计算，伙伴空间按每个自有档案单独计算，超限档案会跳过，其他档案继续上传。服务商可能另有更低的上限。

出现提示时，点「前往备份」或打开「数据记录」导出全量 JSON，先核对文件，再精简过长的备注并重试同步。请保留原浏览器数据直至核对完成。导出 CSV 只保存训练组。浏览器存储占用包含本机副本，和单次上传大小分开估算。

### 已知限制

旧版采用无状态签名 Cookie，退出只清除浏览器 Cookie，未提供找回密码或自助注销。升级后旧 Cookie 失效，需要重新登录。当前版本支持服务端撤销会话、一次性恢复码和自助注销。

限流计数只保存在当前 Node 进程，重启会重置，多实例间不共享。服务端按连接地址（`req.socket.remoteAddress`）计数，账号相关操作还按邮箱或账号 ID 限制。反向代理后的多个用户可能共用同一地址配额。公网部署前请在可信入口配置跨实例限流并验证代理拓扑。

未提供邮箱验证、邮件链接或短信找回。既无密码又无事先保存的恢复码时无法自助恢复。多人公网部署前请审阅 [部署检查](docs/DEPLOYMENT_CHECKLIST.md) 与 [隐私说明](docs/PRIVACY.md)。

### Docker 单机示例

安装 Docker Compose 后，在根目录运行 `docker compose up --build -d`。默认不启用账号，仅映射到本机 8081。用 `docker compose down` 停止。镜像以非 root 用户运行，示例根文件系统只读。若启用 SQLite，另挂载允许容器 node 用户写入的持久目录并在运行时提供配置。不要将密钥复制到镜像。

如需启用 SQLite 账号，可将下面的设置合并到本机 Compose 文件的 `services.fit` 下。默认示例仍只提供离线功能。

```yaml
services:
  fit:
    env_file: [.env]
    environment:
      HOST: "0.0.0.0"
      PORT: "8081"
      FIT_ACCOUNT_FILE: /data/fit.sqlite
    volumes:
      - ./data:/data:rw
```

在宿主机预先创建 `./data`，允许容器内的 `node` 用户（UID 1000）写入目录及 SQLite 辅助文件。按「启用本机账号」在本机 `.env` 配置独立的 `FIT_AUTH_SECRET`，保留 Supabase 配置为空。仅在运行时注入密钥，勿将密钥或数据目录提交到仓库或打入镜像。保留只读根文件系统和本地端口映射。

### 旧版升级

- 先阅读 [账号迁移说明](docs/ACCOUNT_MIGRATION.md)。已有 Supabase 账号表需管理员手动迁移，SQLite 首次使用时自动补列。旧版 Cookie 需重新登录。

- 保留旧压缩包、服务配置和库快照。每台设备先导出。保持原域名、协议、端口才能沿用同源存储。跨站迁移用 JSON。全量导入会替换档案列表，单档案按 ID 合并覆盖。仅导入可信备份。
- 个人账号沿用原表及存储键。新浏览器直接登录。首次注册时可勾选合并设备访客记录。多端使用同一账号时先确认第一台已同步。退出后浏览器仍有离线副本。
- 伙伴空间协议为 3，新建和加入改用设备随机种子。保持原有独立强 SYNC_SECRET 时，原签名令牌仍可用。若曾使用匿名密钥作后备，必须新设随机密钥。重新加入会生成新设备标识，可能产生并列档案，无法自动恢复原创建者权限。先在隔离副本确认历史归属与管理员处置方案，保留旧行，禁止直接覆盖上线。
- 更新后确认缓存 fitstudio-v44。回滚时切回备份代码和对应配置，重新发布带新缓存标识的静态资源。先核对变更期间新增记录，再决定如何合并，避免用旧库覆盖当前数据。

## 常见问题

|现象|处理|
|---|---|
|地址打不开|确认工作目录和端口，检查终端启动信息。端口冲突时更换 PORT|
|账号按钮不可用|确认启动时加载 .env、签名值长度、Node 版本和 SQLite 文件夹写权限|
|同步暂缓|保留本机记录并导出，检查网络、登录状态、库授权和配额。不要直接清空站点数据|
|动作图或更新版本不对|联网完成首次安装，关闭旧标签后重开，检查 SW 版本与静态资源响应|
|改动静态资源后如何更新离线缓存|同步递增 `sw.js` 的 CACHE 与 ASSETS、`index.html` 的 CSS 和脚本、`js/figure.js` 的图集版本。离线测试自动推导旧缓存列表。运行 `npm test` 检查一致性|
|模型不可用|确认已登录并勾选联网，检查服务端配置、模型权限及兼容格式|

[贡献指南](CONTRIBUTING.md) · [行为准则](CODE_OF_CONDUCT.md) · [安全反馈](SECURITY.md) · [隐私说明](docs/PRIVACY.md) · [变更记录](CHANGELOG.md) · [部署检查](docs/DEPLOYMENT_CHECKLIST.md)

## 许可

代码采用 [MIT](LICENSE)。素材信息和权利确认事项见 [CREDITS](CREDITS.md)。
