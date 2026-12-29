# 维护流程与参与记录

[公开问题](https://github.com/Easitor/Fit_studio/issues) · [合并记录](https://github.com/Easitor/Fit_studio/pulls?q=is%3Apr+is%3Amerged) · [CI](https://github.com/Easitor/Fit_studio/actions/workflows/ci.yml) · [发布记录](https://github.com/Easitor/Fit_studio/releases)

## 从问题到回归

先查相同版本与平台的报告。安全、账号、隐私或真实个人资料走[私密渠道](../SECURITY.md)。数据丢失、不能恢复、同步覆盖和会误导用户的提示优先。其他报告按离线、记录、计划、导出等模块分流。

在原问题中写出最短复现、预期与实际结果、涉及的版本、仍缺的条件。采用合成备份，避免上传个人数据。修复时关联原问题和失败用例。合并后注明首次包含修复的提交以及实际部署状态。报告者可在同一条件下复测。

### 可以独立完成的第一次贡献 / First contributions

|任务|验收方式|
|---|---|
|旧档案单位 / Legacy units|在 tests/export-sets.cjs 补一个混合计时和无单位记录的合成档案，验证两种记录不串用单位|
|键盘路径 / Keyboard navigation|在全新浏览器中仅用键盘完成示例、记录与撤销。报告第一个丢失焦点的控件、浏览器与视口，附可复现步骤|
|离线恢复 / Offline recovery|在手机实际浏览器上加载示例，切断网络，刷新并恢复训练，再导出虚构数据。记录设备、浏览器、缓存版本与未能恢复的步骤|

## Verification

Run from the repository root with Node.js 22.13+ and no production credentials. Core tests use isolated storage. Playwright is a test-only install.

```sh
npm test
node tests/release.cjs
npm run check:release
npm install --no-save --package-lock=false playwright@1.62.1
npx playwright install chromium firefox webkit
node tests/browser.cjs
node tests/updates.cjs
node tests/portability.cjs
```

The portability check records one synthetic set offline in Firefox. It imports the resulting JSON in WebKit and compares CSV output from both browsers with the Node converter, including after a reload. It does not cover Safari on an Apple device.

## 从提交构建两个独立包

运行 `npm run pack:release`。需要 Git 和 Node。Windows 读取 ZIP 使用系统 tar，Linux 和 macOS 使用 unzip。输入固定为 **HEAD**，工作区未提交的文件不参与。输出在 dist 下以完整提交号命名的目录。只使用可信、干净的本地构建目录。

- server 包包含服务端运行文件和 Service Worker 资源清单指定的网页文件。解压后执行 `node server.js`。新建数据库、自托管配置与迁移请看[部署清单](DEPLOYMENT_CHECKLIST.md)。
- exporter 包只包含转换器、校验器、合成示例、字段说明和 MIT 许可，解压后照[示例](SET_CSV.md)运行。
- 两个包逐项核对归档路径，SHA256SUMS 记录本次构建的哈希。Linux 在输出目录运行 `sha256sum --check SHA256SUMS`。Windows 使用 `Get-FileHash -Algorithm SHA256 *.zip` 对照清单。哈希用于文件完整性核对，来源仍需核实。
- CI 在 Node 24 上将两个包解压到源码树外。先启动服务端，核对可选服务默认关闭，并逐个比对网页响应与包内资源。随后单独运行转换器，核对样例输出。可在仓库根目录运行 `node tests/package.cjs 解压后的服务端目录` 复现服务端检查。只对可信的本项目构建执行该命令。
- 构建不会发布版本或部署网站。发布前核对[素材授权](../CREDITS.md)、版本、变更日志、回滚包与数据迁移条件。部署后分别检查静态版和云版。第三方复核状态以[逐项清单](PROFESSIONAL_REVIEW.md)为准。

## 使用证据

在有网络的环境运行 `npm run --silent report:maintenance`，生成带统计时间和来源链接的 Markdown 快照。它只请求 Easitor/Fit_studio 的公开 GitHub 接口和 Fit Studio 试点汇总，不需要凭据，不发帖，也不读取本机训练记录。日常测试使用模拟响应。复制到其他仓库时，先核对脚本中的仓库和试点来源。

默认分支提交按 GitHub 返回的提交时间计算，活跃日以 UTC 划分。PR 根据合并时间统计，单列作者为非仓库所有者的个人账号，无法藉此判断是否独立于维护团队。问题按创建时间和当前关闭时间统计。发布数排除草稿和预发布，下载次数仅针对这些版本附加的 ZIP 文件，排除校验和与自动生成的源码包。

任何一项请求失败、超过分页上限或试点计数不一致时，工具保留其余项目，将该项标为数据不可用并以非零状态退出。公开接口可能限流，勿在每次提交时联网生成报告。

按时间段记录实际解决的问题、合并贡献、发布与升级回归，可附公开链接。其他项目如使用了本项目的模块，欢迎在[功能反馈](https://github.com/Easitor/Fit_studio/issues/new/choose)中说明用到的接口和可公开验证的集成链接，避免披露用户或组织内部资料。仅在获得授权后引用案例。

[试点进度](https://easitor-fit-studio.azurewebsites.net/?pilot=stats)仅代表自愿加入的浏览器。[观察口径](PRIVACY.md#首组试用)与发布资产下载次数、关注数、分叉数分别记录。避免将重复下载、测试或同一维护者的提交次数当作新增用户。
