# AxieBlog 开发进度

## M0 · 工程验证 · 2026-12-28

代码提交 [23a36c9](https://github.com/ituserXY/AxieBlog/commit/23a36c9)。本地与 GitHub Actions 自动化已通过，真机联网待验收。启动方式见 [README](../README.md)。

| 工作项 | 状态 | 验收依据 |
| --- | --- | --- |
| 工作区 | 通过 | Node 24.24.0、pnpm 10.32.1，冻结锁文件离线安装成功，三端共用 Readiness 类型 |
| 数据层 | 通过 | 临时 PostgreSQL 17.12 上执行 Prisma 迁移，重复执行无待处理项。事务内插入第二名站主触发 P2002，已回滚 |
| API | 通过 | 正常返回 200。模拟数据库断连和存储不可写均返回 503，对应检查项为 false，临时探测文件清理成功 |
| Web | 通过 | Nuxt SSR 首屏含就绪状态。Playwright 驱动 Edge 在 375px 宽度输入中文并重新请求接口成功 |
| 微信编译 | 通过 | uni-app 生成 mp-weixin，自动检查入口、页面模板和请求路径。尚未在微信环境运行 |
| 自动化 | 本地及 CI 通过 | pnpm check 与 pnpm test:e2e 均成功。远端见 [Actions 运行记录](https://github.com/ituserXY/AxieBlog/actions/runs/52289240728) |
| Docker Compose | 待验证 | 本机无 Docker，提供开发库配置，本次使用原生临时实例，结束后已停止 |

### 仍需验证

1. 为小程序准备实际 AppID、可访问的 HTTPS 测试地址和微信后台 request 域名配置。测试地址需将 /api/v1/health/ready 代理到 API。手机上的 127.0.0.1 无法访问开发电脑。
2. 设置根目录 .env 的 VITE_API_BASE，运行 pnpm dev:mini，导入 apps/mini/dist/dev/mp-weixin，在微信开发者工具中使用对应 AppID 预览。
3. 在手机上确认就绪提示，断网重试后恢复连接，记录设备、微信版本、结果。通过后再关闭 M0 真机验收项。

构建仍有 Nuxt/Vite 的 CSS 源映射弃用和服务端占位组件分包提示，未影响测试。M0 输入内容不持久化，不应录入私人资料。

下一阶段 M1 实现站主创建与登录、文档目录、编辑和保存。
