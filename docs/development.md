# AxieBlog 开发文档

版本 0.5 · 配套[产品与系统设计](design.md)。本文保留完整目标方案，当前 M3 的验收范围及差异见[开发进度](progress.md)。

## 1. 工程初始化

采用 TypeScript 严格模式、pnpm workspace、Node.js LTS、Nuxt + Vue 3、NestJS、Prisma、PostgreSQL、uni-app Vue 3 和 Tiptap。先验证 Nuxt SSR、Tiptap 客户端加载、uni-app 微信编译及共享类型兼容性，再把实际通过的 Node 和 pnpm 版本写入 .node-version 和 packageManager，提交 pnpm-lock.yaml。小程序独立构建，禁止导入 DOM、服务端依赖和密钥。

```text
apps/
  web/                 Nuxt 公开页面、登录、studio 工作台
  api/                 NestJS 模块及 prisma 迁移
  mini/                uni-app 页面、微信会话和节点渲染
packages/
  contracts/           OpenAPI 生成类型、错误码
  document/            节点校验、纯文本提取、能力判断、测试样本
infra/                 Dockerfile、Compose、Nginx、备份与恢复脚本
docs/                  设计及开发文档
```

后端模块依赖方向为控制器 → 业务服务 → 数据访问层。public 模块只查询公开快照和站点资料。publish 模块负责从 notes 读取已确认的版本并写入快照。媒体授权由 media 模块统一判断。

### M3 本地命令

| 顺序 | 命令 | 成功条件 |
| --- | --- | --- |
| 1 | `pnpm install --frozen-lockfile` | 依赖版本与锁文件一致 |
| 2 | `docker compose --env-file .env -f infra/compose.dev.yml up -d --wait db` | 本机测试库健康 |
| 3 | `pnpm db:generate` | Prisma Client 生成 |
| 4 | `pnpm db:migrate` | 已提交的迁移全部应用 |
| 4a | `pnpm owner:create` | 首次创建唯一站主，密码长度 12 至 128 字符 |
| 5 | `pnpm dev` | Web 3000，API 3001，Web 同源代理 /api/v1 |
| 6 | `pnpm dev:mini` | 导入 apps/mini/dist/dev/mp-weixin 到微信开发者工具 |
| 6a | `pnpm build:mini` | 使用配置的 AppID 与 HTTPS 域名生成真机联调工程，详见[微信联调手册](wechat.md) |
| 7 | `pnpm check` 和 `pnpm test:e2e` | 静态检查、单测、构建与端到端测试通过 |

第 2 步前从 .env.example 创建根目录 .env，详见 [README](../README.md)。VITE_API_BASE 是编译进小程序的公开地址，禁止写入密钥。

### M1 实际接口约定

- 站主使用同源网页会话。写请求需匹配 SITE_URL 的 Origin 并携带 X-Axie 值 studio。笔记和图片写请求另需 UUID 格式的 Idempotency-Key。会话 Cookie 有效期 7 天，HTTPS 来源启用 Secure。
- GET /api/v1/notes 返回所有笔记元数据数组，含回收站，网页按标题过滤。正文通过单条 GET 获取。创建、保存、移动和收藏仅返回元数据。移动传 parentId，收藏传 favorite。恢复指定历史版本时传 baseRevision。
- POST /api/v1/assets 使用 multipart 的 file 字段，支持 PNG、JPEG、WebP，单图不超过 10 MiB 和 2400 万像素。响应中的 src 为鉴权相对路径。当前文档仅支持同源图片。部署时需同时备份 PostgreSQL 与 UPLOAD_ROOT。
- 工作台正文只接受支持的 Tiptap 节点，JSON 请求上限 2 MiB。第一版使用同一站主行锁串行处理写入，通过 revision 冲突检查避免覆盖其他会话。回收和恢复按整棵子树执行，删除与恢复接口返回受影响的 count。

### M2 实际接口约定

以下路径统一加 /api/v1。管理接口沿用工作台会话、来源校验和写请求键。浏览器通过 Nuxt 同源代理访问。站点地图位于 /sitemap.xml，生产环境需设置 Web 进程的 SITE_URL。

| 路径 | 请求与结果 |
| --- | --- |
| POST /notes/:id/preview | 传 baseRevision、generation（首次为 0）、slug、category、tags、pinned、summary。返回经过筛选的正文树、图片清单 images 和预览摘要 token，仅供站主使用 |
| POST /notes/:id/publish | 重传相同设置并附 token 与 approved 数组，后者须包含清单中全部路径。成功返回 slug、sourceRevision |
| POST /posts/:id/withdraw | 传当前 generation。撤回使公开查询返回 404，重发沿用原链接 |
| GET /public/posts | q 搜索标题、摘要和正文，tag 与 category 精确过滤。按置顶和首次发布时间排序，page 从 1 起，每页 12 篇，返回 items、total、page |
| GET /public/archive | 仅返回已发布条目的基础信息，供归档、标签导航及站点地图使用 |
| GET /public/posts/:slug | 返回公开元数据、白名单正文树和相邻文章，不返回笔记 ID 或私人图片路径 |
| GET /public/posts/:slug/assets/:id | 同时验证当前发布状态、slug 与随机公开图片 ID，响应为 WebP |

永久链接限制为 72 位以内的小写字母、数字与连接用的短横线。分类和标签长度最多 32，每篇最多 8 个标签。摘要最多 240 字符。正文中的链接仅展示可见文字，图片不保留原始地址及编辑器属性。发布前仍须人工检查正文、截图和链接文字本身的隐私。

### M3 实际接口约定

路径均以 /api/v1 为前缀。站主网页沿用原会话，微信端使用独立的 Bearer 会话。服务端默认拒绝微信会话，仅允许标记为 MiniAllowed 的私人接口。笔记及上传写操作沿用 UUID 请求键。

| 路径 | 身份及语义 |
| --- | --- |
| GET /auth/binding | 网页，检查配置和绑定状态，不返回 OpenID |
| POST /auth/bind-codes | 网页，再次验证 password，生成 12 位十六进制绑定码。传 unlink 为 true 时解除绑定、清除未消费的绑定码并撤销全部小程序会话 |
| POST /auth/wechat | 提交微信临时 code 和可选 bindCode。由 API 向微信交换身份，首次绑定须有有效绑定码。仅返回 token 与 expires |
| GET /auth/me、POST /auth/logout | 当前客户端查看站主账号、注销当前会话 |
| GET /notes、GET /notes/:id | 微信只看未回收的笔记，详情 editable 标识能否整篇编辑 |
| POST /notes、PUT /notes/:id | 小程序创建或保存简单文档。保存带 baseRevision，复杂文档整篇覆盖返回 409 |
| POST /notes/:id/append | 提交 baseRevision 和仅包含新增内容的 doc，后端保留原始标题和节点后再追加，旧版本返回 409 |
| POST /notes/:id/favorite | 微信客户端传 favorite 布尔值，网页原有 PATCH 路径仍可用 |
| POST /assets、GET /assets/:id | 上传和下载私人图片，鉴权头不写入图片 URL |

数据表增加 wechat_bindings、wechat_challenges 与 sessions.mini。绑定按 AppID 与 OpenID 组合摘要唯一，站主行锁保护一次性消费。微信会话有效 12 小时，新登录撤销以前的微信会话，网页会话保持独立。测试替身仅由 scripts/smoke.mjs 在测试子进程内预加载。

## 2. 数据模型

主键默认 UUID，时间为 timestamptz，统一使用 UTC。表名采用 snake_case。数据库迁移带唯一约束、外键和检查条件。

| 表 | 关键字段与约束 |
| --- | --- |
| users | login 唯一、password_hash、role、created_at。首版仅一个 owner |
| identities | user_id、app_id、openid，唯一 (app_id, openid) |
| sessions | user_id、client、token_hash 唯一、expires_at、revoked_at |
| bind_codes | user_id、code_hash、expires_at、used_at，一次性消费 |
| notes | owner_id、parent_id 自引用、position、title、doc JSONB、plain_text、schema_version、revision、favorite、updated_at、deleted_at、trash_batch_id |
| note_versions | note_id、revision、title、doc、schema_version、reason、created_at，唯一 (note_id, revision) |
| posts | note_id 唯一、slug 唯一、state、source_revision、title、summary、public_doc、plain_text、tags、pinned、published_at、updated_at |
| assets | owner_id、storage_key 唯一、mime、bytes、sha256、state、created_at |
| asset_refs | asset_id、note_id 或 version_id，二者恰有一个非空，随引用更新 |
| public_images | M2 使用 id、postId、data，独立 WebP 副本与文章同事务写入 PostgreSQL，每篇合计最多 24 MiB |
| mutations | user_id、request_id、payload_hash、result、expires_at，唯一 (user_id, request_id) |

为 notes(owner_id, parent_id, position)、notes(owner_id, updated_at)、posts(state, pinned, published_at, id) 建索引。中文检索首版采用参数化子串匹配，评估 pg_trgm 的 GIN 索引加速，短词回退到限定范围扫描。私人查询先限定 owner_id 和未删除状态，公开查询只使用已发布 posts。标签从公开快照聚合。

移动目录时在同一事务中串行化站主目录变更，递归检查祖先环、目标所有者、整棵子树深度。恢复按 trash_batch_id 操作，原父级已删除时恢复到根目录。历史版本随文档保留，彻底删除前核对发布引用。清理附件须排除当前文档、历史版本和处理中任务的引用。

## 3. 文档协议与并发

持久化使用带 schemaVersion 的 Tiptap JSON。正文存储资源 ID，不存带时效的 URL。纯文本由服务端提取。示例保存请求如下。

```json
{
  "baseRevision": 7,
  "schemaVersion": 1,
  "title": "部署笔记",
  "doc": {
    "type": "doc",
    "content": [
      {"type": "paragraph", "content": [{"type": "text", "text": "已完成备份"}]}
    ]
  }
}
```

- 服务端限制节点类型、属性、链接协议、嵌套深度和文档大小。拒绝未知版本。网页与小程序用同一批 JSON 样本验证渲染。不能无损编辑时禁止整篇覆盖。
- 写操作携带 Idempotency-Key。事务内先查请求记录，再按 owner_id、id、revision 和未删除条件更新。并发重复请求由唯一约束串行化，相同请求返回原结果，同键不同内容返回 409。请求结果保留 7 天，超期离线任务须先核对服务器版本。
- 追加接口只接收新增节点。锁定原行、核对版本、拼接并校验完整文档，递增 revision，按设计规则保存历史。更新正文、附件引用和请求结果同事务提交。
- Web 使用 IndexedDB，小程序使用本地存储保存待提交草稿，按用户和文档隔离。重试沿用请求键。遇到 409 保留本机内容并显示差异，严禁直接替换版本号重试。

## 4. HTTP 接口

统一前缀 `/api/v1`。JSON 使用 camelCase，时间使用 ISO 8601。列表返回 items 和 nextCursor，limit 默认 20、上限 50。公开列表以置顶、发布时间、ID 倒序构造游标。以 NestJS 生成 OpenAPI，CI 校验生成类型与客户端一致。

| 方法与路径 | 权限 | 行为 |
| --- | --- | --- |
| POST /auth/login、POST /auth/logout、GET /auth/me | 网页登录或当前会话 | 建立、撤销和读取会话 |
| POST /auth/bind-codes | 网页站主 | 重新验证后生成 5 分钟有效绑定码 |
| POST /auth/wechat | 小程序 | 提交微信临时 code，首次绑定另需一次性绑定码 |
| GET /public/posts、GET /public/posts/:slug | 公开 | q、tag、cursor 查询或读取快照 |
| GET /public/posts/:slug/assets/:publicId | 公开 | 校验当前发布状态及资源关联后返回文件 |
| GET /notes、POST /notes | 站主 | 按 parentId、q、favorite、trash 查询或新建 |
| GET /notes/:id、PUT /notes/:id | 站主 | 获取或保存文档，返回 revision、updatedAt |
| POST /notes/:id/append、PATCH /notes/:id/favorite | 站主 | 追加节点、更新收藏 |
| PATCH /notes/:id/move、DELETE /notes/:id、POST /notes/:id/restore | 网页站主 | 移动、软删除、恢复 |
| GET /notes/:id/versions、POST /notes/:id/versions/:rev/restore | 网页站主 | 历史列表、恢复为新版本 |
| GET /notes/:id/export | 网页站主 | 导出 Markdown 或 JSON 和附件包 |
| POST /assets、GET /assets/:id | 站主 | multipart 上传、鉴权读取 |
| POST /notes/:id/preview、POST /notes/:id/publish | 网页站主 | 预览及确认发布，首次和更新共用 |
| POST /posts/:id/withdraw | 网页站主 | 撤回并停止公开资源访问 |
| GET /health/ready | 运维 | 数据库、文件目录就绪，无敏感配置 |

统一错误体示例为 `{"code":"REVISION_CONFLICT","currentRevision":8,"requestId":"req-42"}`。400 参数错误，401 会话过期，403 客户端能力不足，404 无权查看或不存在，409 版本或 slug 冲突，413 超限，422 节点不支持，429 限流。禁止原样返回数据库异常。

### 登录与资源保护

网页密码使用 Argon2id 存储。网页会话使用 Secure、HttpOnly、SameSite Cookie，写请求验证来源及 CSRF 令牌。小程序由后端用临时 code 换取身份，未绑定用户不得自动成为站主。绑定码仅存摘要，限制尝试次数，成功后原子失效。小程序使用独立可撤销的短期 Bearer 会话。退出、改密和解绑时撤销对应会话。

初始上传上限为图片 10 MiB、普通附件 30 MiB。校验扩展名、文件签名与实际大小，拒绝可执行文件和活动网页。使用随机存储键，原始文件名仅作显示。私有目录不配置静态访问。普通附件强制下载。图片重新编码并清除定位信息。

### 发布事务

1. 预览接口从指定 revision 构建公开文档和资源清单，返回与版本、slug、摘要、标签、资源清单绑定的预览摘要。
2. 发布时取得与笔记写操作相同的站主行锁，复核笔记版本、发布代数与预览摘要，检查图片归属、逐项授权及 slug。同一时刻只有一篇置顶文章。
3. 在事务内读取已转码的私人 WebP，生成随机公开 ID，写历史快照并原子替换 posts 和 public_images。事务失败保持旧发布内容可读。更新后旧图片 ID 立即失效。
4. 每次公开查询校验 live 状态。撤回时设为 false，同事务删除图片副本。私人文件不受影响。部署代理和 CDN 不应缓存公开页面或媒体响应。

## 5. 里程碑与测试门槛

| 迭代 | 交付与合并条件 |
| --- | --- |
| M0 工程骨架 | 三端空项目可构建，数据库迁移、健康检查、CI 通过，微信真机能请求测试接口 |
| M1 私人工作台 | 站主登录、目录、编辑、图片、自动保存、版本、回收站。两个浏览器并发写入不丢稿 |
| M2 公开博客 | 预览发布、撤回、搜索、归档、SSR。用唯一私密短语验证 HTML、接口、站点地图和附件均无泄漏 |
| M3 小程序 | 绑定、速记、浏览、追加、弱网重试。真机测试照片上传、会话失效、重复保存与复杂节点保真 |
| M4 上线 | 导出、备份恢复、权限回归、移动布局、域名及备案核验，完成真实功能提审准备 |

单测覆盖节点校验、目录环、快照脱敏和冲突逻辑。集成测试使用独立 PostgreSQL 与临时文件目录，模拟上传失败和发布事务失败。Playwright 覆盖 Web 主流程，微信开发者工具及 iOS、Android 真机记录版本与结果。测试环境禁止使用生产私密资料。

## 6. 部署与运行

1. 核实服务器系统、CPU 架构、可用内存、磁盘、端口占用、面板和现有反向代理。确认域名解析、HTTPS、网站及小程序备案适用性、主体服务类目。已有面板时复用入口，避免抢占 80/443。
2. 生产 Compose 包含 web、api、db。仅反向代理对公网提供站点服务。数据库只在内部网络可达。持久化数据库、私有原件和公开副本。分离测试库、生产库和密钥。
3. 同一 HTTPS 域名将 /api/ 转发到 API，其余转发到 Nuxt。配置上传限制、超时与日志脱敏。微信后台按实际调用配置 request、uploadFile、downloadFile 域名。验证正式证书及真机网络。
4. 以 Git 提交号标记镜像。发布前备份，先运行向后兼容的迁移，再替换服务。检查健康、登录、读写、公开页面与撤回。保留上一版镜像及小程序旧版 API 兼容期。
5. 应用故障回退镜像。数据库不兼容时停止写入，在独立实例验证恢复后切换，保留故障现场与新增数据。不得直接覆盖生产库。
6. 每日低峰统一暂停写入并等待在途任务结束，执行 pg_dump 与附件快照后恢复写入。备份加密异地保存，日备份保留 30 天、周备份保留 8 周。每月演练恢复，核对文档数、版本、资源哈希及匿名访问权限。初始目标为数据损失窗口不超过 24 小时，恢复时间不超过 4 小时，需经实测确认。
7. 监控磁盘余量、备份时效、健康检查、5xx 率和证书到期。告警渠道由站主部署时指定。

## 7. Git 约定

main 保存可交付版本，功能分支采用 feat/、fix/、docs/ 前缀。每次变更同时维护对应迁移、接口类型、测试与文档。提交前检查暂存差异，排除真实配置、数据库、上传文件、备份和小程序私有配置。发布使用带说明的版本标签。

## 8. 实施前核对入口

- [微信公众平台](https://mp.weixin.qq.com/) 与[小程序网络文档](https://developers.weixin.qq.com/miniprogram/dev/framework/ability/network.html)
- [工信部备案系统](https://beian.miit.gov.cn/)
- [uni-app 跨端原理](https://uniapp.dcloud.net.cn/frame.html)
- [Tiptap 文档序列化](https://tiptap.dev/docs/guides/output-json-html)
