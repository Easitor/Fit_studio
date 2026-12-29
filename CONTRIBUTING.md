# 贡献指南

[English contributor guide](docs/ENGLISH.md) · [分流、回归与发布](docs/MAINTENANCE.md)

1. 阅读 [README](README.md) 和 [架构清单](docs/ARCHITECTURE.md)。在个人副本或独立分支工作。使用 Node 22.13+ 和合成档案，勿使用生产数据库。
2. 运行 `npm test` 建立基线。按功能提交小改动，沿用各模块缩进、经典脚本顺序及 CommonJS 服务端。新增依赖说明用途、许可、离线影响和替代方案。
3. 保持 fitstudio 数据键、旧记录和备份读取兼容。数据库变更先写适用范围、备份、迁移和回滚方案。模型接入实现 propose 接口，密钥留在服务端。
4. 变更静态资源时同步更新 SW 清单和版本，验证离线刷新。更新测试、文档与 CHANGELOG。界面改动请提供 390 和 1440 像素宽的合成数据截图，检查键盘焦点及减少动画设置。
5. 提交前检查差异与归档内容。排除 .env、数据库、日志、用户备份和个人信息。PR 填明已通过、失败和未验证项目。安全反馈请走 [私密渠道](SECURITY.md)。

贡献者需拥有提交内容的授权，并同意在项目许可下分发。新图片、模型输出或第三方内容请附来源和可再分发依据。

## 第一个改动

用 Node 22.13+ 运行 `node server.js`，在浏览器打开 http://127.0.0.1:8081 。本机训练无需凭据或安装依赖。用示例档案复现，在分支里先写回归断言再做修复。测试从仓库根目录启动。

|改动|测试入口|
|---|---|
|课表、动作、历史与备份|tests/domain.cjs，计时和资源清单见 tests/verify.cjs|
|存储、断网、迟到响应|tests/sync.cjs，使用可控请求与内存键值表|
|身份、API、空间|tests/accounts.cjs、api.cjs、spaces.cjs，通过 tests/run.cjs 注入隔离配置|
|手机与 PWA|tests/browser.cjs、tests/updates.cjs，按 [测试报告](docs/TEST_REPORT.md) 设置临时工具|
|跨浏览器数据兼容|tests/portability.cjs，使用 Firefox 生成合成备份并在 WebKit 导入，核对两端与 Node 的 CSV|
|训练组 CSV|用 examples/training.json 复现，tests/export-sets.cjs 检查字段、档案隔离、单位和旧备份。改格式前请说明下游兼容策略|

提交前运行 `npm test`、`node tests/release.cjs`、`npm run check:release`。CI 的 core 矩阵、browser 和 portability 均会在失败时令工作流失败。分支保护由维护者另设。浏览器工具不加入运行依赖。需要首次任务可从 [路线图](docs/ENGINEERING_ROADMAP.md) 选一个验收点，先说明复现条件和预期行为。
