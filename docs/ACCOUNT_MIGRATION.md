# 账号服务升级

升级将使旧 Cookie 失效，用户需重新登录。请先同步并导出各设备的未同步记录。原有密码散列、文档和 revision 保留。先在隔离副本验证注册、同步、恢复和回滚，再决定生产变更时间。

- SQLite 在首次使用时检查 fit_accounts，事务内只补缺失的 auth_version、sessions 和 recovery_hash 列。内存测试不触碰磁盘库。
- 新 Supabase 项目用 accounts.sql。已有库由管理员审核并手动执行 migrations/001-account-security.sql。确认当前 schema 和 REST 实际租户一致、列名未冲突、服务角色可删除账号、未对客户端开放表。服务端不自动执行 SQL。
- auth_version 是认证状态乐观锁，与训练 revision 分开。sessions 为 JSON 编码的文本，保存最多 12 个随机会话编号与到期时间。recovery_hash 保存一次性恢复码摘要。旧客户端可重新登录使用原数据接口。
- 升级前备份，停止旧服务写入后迁移。不要混跑新旧服务。回滚保留新增列和现有记录，轮换 FIT_AUTH_SECRET 以使历史签名失效。旧程序不支持撤销或恢复，请限制访问直到修复。不要用历史快照覆盖新记录或恢复已注销账号。
