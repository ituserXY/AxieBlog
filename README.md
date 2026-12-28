# AxieBlog

自主开发的个人博客与私人知识库。站主可在微信小程序速记，在网页工作台整理文档，并将选定版本发布到公开博客。

## 当前进度

M0 已搭建网页、微信小程序和 API 工程。当前网页提供临时输入体验，刷新即清空。登录、保存和发布在后续迭代实现。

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
pnpm dev
```

打开 [Web 预览](http://localhost:3000) 或 [API 就绪检查](http://127.0.0.1:3001/api/v1/health/ready)。在另一终端运行 `pnpm dev:mini`，将 `apps/mini/dist/dev/mp-weixin` 导入微信开发者工具。真机联调见开发进度。

运行 `pnpm check` 构建、检查类型和小程序产物，再运行 `pnpm test:e2e` 验证真实数据库及浏览器交互。端到端测试使用 18300 至 18303 端口，Windows 默认使用 Edge，其他平台使用 Chrome，可用 BROWSER_CHANNEL 覆盖。
