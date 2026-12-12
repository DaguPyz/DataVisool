# PostgreSQL存储设计

## 扩展数据存储

新增 PostgreSQL 作为 DataVisool 的应用数据库选项，用于保存项目、账号和应用设置。新部署时，在首次设置中选择 PostgreSQL，连接已创建的空库，并填写管理员初始密码。

### 首次初始化

- 在 `datavisool-server/datavisool-service/src/main/resources/migration/postgresql/` 提供一份 `V<首发版本>__baseline.sql`，一次性建立首发版本需要的全部表、索引和约束，并写入管理员、角色和权限等初始数据。
- 基线沿用现有的管理员密码占位符。执行脚本时，后端用首次设置填写的密码计算哈希，再写入认证表。基线执行结果记入 `migration_history`。

### 后续版本升级

发布包同时包含 MySQL 和 PostgreSQL 的脚本。用户启动新版服务时，后端根据当前应用数据库的 JDBC URL 自动识别类型，并从对应目录加载升级脚本。

| 应用数据库 | 发布包内的脚本路径 |
| --- | --- |
| MySQL | `migration/mysql/*.sql` |
| PostgreSQL | `migration/postgresql/*.sql` |

后端读取当前连接库里的 `migration_history`，按版本执行待升级脚本。最近一次执行成功时，从下一个版本开始。最近一次执行失败时，从失败的版本重试。

后续版本涉及表结构或初始数据变更时，按受影响的数据库类型分别编写升级脚本。PostgreSQL 从首发基线之后的版本开始积累自己的升级记录。

### 数据库读写兼容

- 复用现有驱动配置、连接测试和按数据库类型加载脚本的机制。业务读写按实际差异处理 SQL 方言和 MyBatis 表映射。
- 统一处理 `user` 表在 PostgreSQL 中的标识符引用，覆盖基线、首次设置校验、手写查询和 MyBatis 生成的 SQL。用户配置中「存在则更新，否则插入」的写入，在 PostgreSQL 中使用 `ON CONFLICT`。

### 验收

- 在真实 PostgreSQL 空库上走通「首次设置 → 管理员登录 → 新建并保存项目 → 重启后读回」，核对基线记录。
- 用同一个新版发布包分别升级已有的 MySQL 和 PostgreSQL 实例，核对实际执行的脚本和各自的 `migration_history`。重启后检查已执行的版本记录，再验证原账号可登录、原项目可打开。
