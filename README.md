# AxieBlog

自主开发的个人博客与私人知识库。站主使用微信小程序速记，在网页工作台整理文档，将选定版本发布到公开博客。

## 当前进度

**先部署网页端**请参阅[单机部署指南](docs/deploy-web/README.md)，包含 Ubuntu、PostgreSQL、systemd、Nginx、HTTPS 和已有面板接入方式。无需配置微信凭证。

M3 已实现小程序公开阅读、微信站主绑定、图文速记、私人文档浏览和安全追加。微信真机联调与正式部署尚未完成。

| 文档 | 内容 |
| --- | --- |
| [产品与系统设计方案](docs/design.md) | 双端页面、编辑体验、公开与私密边界、验收场景 |
| [开发文档](docs/development.md) | 工程结构、数据库、API、并发控制、测试、部署和回滚 |
| [开发进度](docs/progress.md) | 里程碑、实际测试结果、待验证项 |
| [微信联调手册](docs/wechat.md) | 服务端配置、微信工程打包、首次绑定和真机验收 |

## 技术路线

网页使用 Nuxt、Vue 3 和 Tiptap，小程序使用 uni-app。两端共用 NestJS API 与 PostgreSQL，通过 Docker Compose 部署到自有服务器。

## 本地启动

使用 Node 24.24.0、pnpm 10.32.1、PostgreSQL 17。在根目录复制 `.env.example` 为 `.env`，将两处示例密码换为同一个随机字母数字串。已有本机开发库时仅需设置正确的 DATABASE_URL，跳过 Docker 命令。

```sh
pnpm install --frozen-lockfile
docker compose --env-file .env -f infra/compose.dev.yml up -d --wait db
pnpm db:generate
pnpm db:migrate
pnpm owner:create
pnpm dev
```

首次运行 `pnpm owner:create` 时交互设置唯一站主账号和密码，后续启动跳过该步。浏览器访问地址需与 .env 中 SITE_URL 完全一致。通过 HTTPS 部署时，将 Web 与 API 的 SITE_URL 都设为实际 HTTPS 来源。

### 发布一篇文章

1. 进入[私人工作台](http://localhost:3000/studio)，打开一篇有标题和正文的笔记，点击「发布」。
2. 填写永久链接、分类、标签及摘要，点击「生成预览」。链接发布后固定。留空摘要时自动截取公开正文，更新时请核对原有摘要。
3. 检查预览并逐张确认允许公开的图片，点击「确认发布」。可在[博客首页](http://localhost:3000/)查看。不会自动发布子文档。
4. 原稿后续编辑保持私密。通过「已发布 → 发布管理」重新预览、更新或撤回。撤回会停用文章与公开图片地址，保留私人笔记，无法收回已下载的副本。

从 M1 升级需先备份数据库和 UPLOAD_ROOT，重新执行生成客户端和迁移命令。已有私人笔记不会因升级而公开。

[工程预览](http://localhost:3000/preview) 只验证服务与临时输入，不保存内容。[API 就绪检查](http://127.0.0.1:3001/api/v1/health/ready) 会检测数据库与上传目录。在另一终端运行 `pnpm dev:mini`，将 `apps/mini/dist/dev/mp-weixin` 导入微信开发者工具。真机联调见开发进度。

运行 `pnpm check` 构建、检查类型和小程序产物，再运行 `pnpm test:e2e` 验证真实数据库及浏览器交互。微信身份交换由独立测试进程模拟。仅使用有建表和创建 schema 权限的开发测试库。测试自动建立独立 schema 和临时站主，结束时清理。端到端测试使用 18300 至 18303 端口，Windows 默认使用 Edge，其他平台使用 Chrome，可用 BROWSER_CHANNEL 覆盖。

真机体验包在上述测试之后执行 `pnpm build:mini`。该命令要求配置真实的 WECHAT_APP_ID 和 HTTPS 的 VITE_API_BASE，输出至 `apps/mini/dist/build/mp-weixin`。普通 `pnpm check` 会重新生成此目录。
