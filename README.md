# AxieBlog

自主开发的个人博客与私人知识库。站主可在微信小程序速记，在网页工作台整理文档，并将选定版本发布到公开博客。

## 当前进度

M1 已提供网页私人工作台。登录后可管理多级笔记、编辑图文、恢复历史版本及回收文档。公开发布计划在 M2 实现，微信小程序目前仅用于联通测试。

| 文档 | 内容 |
| --- | --- |
| [产品与系统设计方案](docs/design.md) | 双端页面、编辑体验、公开与私密边界、验收场景 |
| [开发文档](docs/development.md) | 工程结构、数据库、API、并发控制、测试、部署和回滚 |
| [开发进度](docs/progress.md) | 里程碑、实际测试结果、待验证项 |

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

首次运行 `pnpm owner:create` 时交互设置唯一站主账号和密码，后续启动跳过该步。打开 [私人工作台](http://localhost:3000/studio)。根路径在 M2 上线前也进入工作台。浏览器访问地址需与 .env 中 SITE_URL 完全一致。通过 HTTPS 部署时设为实际 HTTPS 来源。

[工程预览](http://localhost:3000/preview) 只验证服务与临时输入，不保存内容。[API 就绪检查](http://127.0.0.1:3001/api/v1/health/ready) 会检测数据库与上传目录。在另一终端运行 `pnpm dev:mini`，将 `apps/mini/dist/dev/mp-weixin` 导入微信开发者工具。真机联调见开发进度。

运行 `pnpm check` 构建、检查类型和小程序产物，再运行 `pnpm test:e2e` 验证真实数据库及浏览器交互。仅使用有建表和创建 schema 权限的开发测试库。测试自动建立独立 schema 和临时站主，结束时清理。端到端测试使用 18300 至 18303 端口，Windows 默认使用 Edge，其他平台使用 Chrome，可用 BROWSER_CHANNEL 覆盖。
