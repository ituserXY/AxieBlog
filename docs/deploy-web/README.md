# AxieBlog 网页端部署指南

适用于一台 Ubuntu 24.04 LTS 服务器，使用 Bash、systemd、PostgreSQL 17 和宿主机 Nginx。支持 x86_64 与 arm64。首次部署按第 1 至 7 节执行。已在运行的实例请直接看第 8 节。

**无需微信 AppID、AppSecret 或微信开发者工具。** 网页端包括公开博客和私人工作台，需要同时运行 Nuxt、NestJS 与数据库。仓库中的 infra/compose.dev.yml 只提供开发数据库。这里采用原生进程部署，未要求安装 Docker。

| 入口 | 用途 |
| --- | --- |
| https://blog.example.com/ | 公开博客，首次打开没有文章属于正常情况 |
| https://blog.example.com/studio | 站主登录、写笔记、发布文章 |
| https://blog.example.com/api/v1/health/ready | 检查数据库和附件目录 |
| https://blog.example.com/sitemap.xml | 检查站点地图中的域名 |

请求路径为 HTTPS → Nginx → 127.0.0.1:3000 → 127.0.0.1:3001 → PostgreSQL。Nuxt 已提供同源 API 代理，反向代理只需指向 3000。不要把仓库或上传目录设置为公开网站根目录。

## 1. 先检查服务器

将域名 A 记录指向服务器公网 IPv4。只有配置了可用 IPv6 时才添加 AAAA 记录。保留现有 SSH 通道，安全组及防火墙允许公网访问 TCP 80 和 443，禁止公网直连 3000、3001、5432。中国内地服务器先向接入商确认网站备案要求。

以下命令在服务器的同一个 Bash 会话执行。使用有 sudo 权限的普通用户，遇到报错先停止并排查。**把下面的域名换成自己的，不带协议和路径。**

```bash
DOMAIN=blog.example.com
APP=/srv/axieblog/app
ax() {
  sudo -Hu axieblog env PATH="/opt/axie-node/bin:/usr/local/bin:/usr/bin:/bin" NUXT_TELEMETRY_DISABLED=1 "$@"
}
cat /etc/os-release
uname -m
free -h
df -h /
getent ahosts "$DOMAIN"
sudo ss -lntp | grep -E ':(80|443|3000|3001|5432) ' || true
```

建议预留至少 4 GB 可用内存用于构建，磁盘还要容纳上传和备份。重新连接 SSH 后重设 DOMAIN、APP 和 ax 函数。已有面板、网站或 PostgreSQL 时不要重复安装相同服务。已有宿主机反向代理请走 6B。若现有数据库不在宿主机，请按实际接入地址调整第 3 节及备份命令。若 3000 或 3001 已占用，见第 9 节。

## 2. 安装工具并获取代码

下面以全新服务器为例。使用专属目录和低权限账号运行程序。Node 安装在 /opt/axie-node，不替换系统 Node。若这些路径或账号已存在，先检查用途。

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl git xz-utils openssl
sudo useradd --system --create-home --user-group --home-dir /srv/axieblog --shell /usr/sbin/nologin axieblog
sudo chmod 711 /srv/axieblog
sudo install -d -o axieblog -g axieblog -m 700 /var/lib/axieblog/uploads
sudo install -d -o root -g axieblog -m 750 /etc/axieblog
cd /srv/axieblog || exit 1
ax git clone --branch main https://github.com/ituserXY/AxieBlog.git "$APP"
cd "$APP" || exit 1
ax git rev-parse --short HEAD
```

上面为新建的服务账号目录设置了 711 权限，允许管理员进入已知路径。上传目录仍保持 700。以下命令需从 /srv/axieblog/app 执行。

```bash
(
  set -eu
  VERSION=$(cat .node-version)
  case "$(uname -m)" in
    x86_64) ARCH=x64 ;;
    aarch64) ARCH=arm64 ;;
    *) echo "请核对 Node 架构"; exit 1 ;;
  esac
  FILE="node-v$VERSION-linux-$ARCH.tar.xz"
  cd "$(mktemp -d)"
  curl -fSLO "https://nodejs.org/dist/v$VERSION/$FILE"
  curl -fSLO "https://nodejs.org/dist/v$VERSION/SHASUMS256.txt"
  grep -F "  $FILE" SHASUMS256.txt | sha256sum -c -
  sudo install -d /opt/axie-node
  sudo tar -xJf "$FILE" --strip-components=1 --no-same-owner -C /opt/axie-node
  sudo env PATH="/opt/axie-node/bin:/usr/bin:/bin" npm install -g --prefix /opt/axie-node pnpm@10.32.1
)
ax node -v
ax pnpm -v
```

本版使用 Node 24.24.0 和 pnpm 10.32.1，版本分别来自 .node-version 和 package.json。参考 [Node 官方发行目录](https://nodejs.org/dist/latest-v24.x/)。

## 3. 创建数据库和生产配置

全新 Ubuntu 使用 [PostgreSQL 官方 Ubuntu 仓库](https://www.postgresql.org/download/linux/ubuntu/)。已有 PostgreSQL 17 则跳过安装，使用 pg_lsclusters 确认集群状态和端口。

```bash
sudo apt-get install -y postgresql-common
sudo /usr/share/postgresql-common/pgdg/apt.postgresql.org.sh
sudo apt-get update
sudo apt-get install -y postgresql-17
sudo systemctl enable --now postgresql
pg_lsclusters
```

以下假设 PostgreSQL 17 监听本机 5432，数据库和角色均为新建的 axieblog。若已有同名库或角色，先确认归属，勿覆盖原配置。创建时在终端提示中输入密码管理器生成的 32 位以上随机字母数字密码，随后再输入一次用于生成配置。不要使用站主密码。

```bash
sudo -u postgres createuser -p 5432 --pwprompt --no-superuser --no-createdb --no-createrole axieblog
sudo -u postgres createdb -p 5432 -O axieblog axieblog
```

以下命令仅首次执行。配置保存在仓库外，systemd 在启动时注入环境。请勿在开启命令追踪的终端中处理密码。

```bash
(
  set -eu
  set +x
  test "$DOMAIN" != blog.example.com || { echo "请先修改 DOMAIN"; exit 1; }
  [[ "$DOMAIN" =~ ^[a-zA-Z0-9.-]+$ ]]
  sudo -v
  sudo test ! -e /etc/axieblog/api.env
  sudo test ! -e /etc/axieblog/web.env
  read -rsp '再次输入刚创建的数据库密码：' DBPASS
  echo
  [[ "$DBPASS" =~ ^[a-zA-Z0-9]{32,}$ ]] || { echo "请使用至少 32 位字母数字密码"; exit 1; }
  PGPASSWORD="$DBPASS" psql -h 127.0.0.1 -U axieblog -d axieblog -w -c 'SELECT current_database();'
  sudo install -o root -g axieblog -m 640 /dev/null /etc/axieblog/api.env
  sudo install -o root -g axieblog -m 640 /dev/null /etc/axieblog/web.env
  sudo tee /etc/axieblog/api.env >/dev/null <<EOF
DATABASE_URL=postgresql://axieblog:$DBPASS@127.0.0.1:5432/axieblog?connect_timeout=5
UPLOAD_ROOT=/var/lib/axieblog/uploads
API_PORT=3001
SITE_URL=https://$DOMAIN
EOF
  sudo tee /etc/axieblog/web.env >/dev/null <<EOF
HOST=127.0.0.1
PORT=3000
NUXT_API_BASE=http://127.0.0.1:3001
SITE_URL=https://$DOMAIN
EOF
)
```

## 4. 只构建网页及 API

在仓库根目录执行。安装阶段保留开发依赖供 TypeScript 和 Prisma 使用。编译只运行 API 和 Web 两个构建，不需要小程序配置。不要将 Windows 的 node_modules 上传到 Linux。

```bash
cd "$APP" || exit 1
ax pnpm install --frozen-lockfile &&
ax pnpm db:generate &&
ax pnpm --filter @axie/api build &&
ax pnpm --filter @axie/web build &&
ax test -f apps/api/dist/main.js &&
ax test -f apps/web/.output/server/index.mjs
```

构建成功后应用迁移。以下命令显式读取服务器配置，不依赖项目根目录 .env。

```bash
ax bash -c 'set -a; source /etc/axieblog/api.env && pnpm db:migrate'
```

确认迁移成功，首次建站再创建站主。交互输入站主账号及 12 至 128 字符的独立密码，请保存到密码管理器。没有默认账号，已有站主时跳过。

```bash
ax node --env-file=/etc/axieblog/api.env apps/api/dist/owner.js
```

## 5. 配置开机启动

先查看 [API 服务模板](axieblog-api.service) 和 [Web 服务模板](axieblog-web.service)。Web 使用 [Nuxt 的 Node 生产入口](https://nuxt.com/docs/4.x/getting-started/deployment)。不要同时运行 pnpm dev。

```bash
cd "$APP" || exit 1
sudo install -m 644 docs/deploy-web/axieblog-{api,web}.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now axieblog-api axieblog-web
sudo systemctl is-active axieblog-api axieblog-web
curl -fsS --retry 8 --retry-connrefused --retry-delay 2 http://127.0.0.1:3001/api/v1/health/ready
curl -fsS --retry 8 --retry-connrefused --retry-delay 2 http://127.0.0.1:3000/api/v1/health/ready
curl -fsS http://127.0.0.1:3000/api/v1/public/posts
```

两个健康检查都应返回 ready 且 database、storage 为 true。最后一条查询应返回文章列表，新站 total 为 0。先通过本机检查再配置入口。

## 6A. 新服务器配置 Nginx 和 HTTPS

已有面板请跳到 6B。先只启用 [HTTP 验证模板](http-challenge.conf)，避免证书还未签发时 Nginx 启动失败。以下假设系统支持 IPv6，若已禁用，从两个配置中删除含 [::] 的 listen 行。

```bash
cd "$APP" || exit 1
sudo apt-get install -y nginx certbot
sudo install -d -m 755 /var/www/axie-acme/.well-known/acme-challenge
sed "s/blog.example.com/$DOMAIN/g" docs/deploy-web/http-challenge.conf | sudo tee /etc/nginx/sites-available/axieblog >/dev/null
sudo ln -s /etc/nginx/sites-available/axieblog /etc/nginx/sites-enabled/axieblog
sudo nginx -t && sudo systemctl enable --now nginx && sudo systemctl reload nginx
sudo certbot certonly --webroot -w /var/www/axie-acme -d "$DOMAIN"
```

按提示完成证书申请。确认 certbot 显示的证书路径与 [HTTPS 模板](nginx.conf) 替换域名后的路径一致。如果目录带 -0001 等后缀，先改成真实路径。验证阶段根路径返回 404 属于预期。

```bash
sed "s/blog.example.com/$DOMAIN/g" docs/deploy-web/nginx.conf | sudo tee /etc/nginx/sites-available/axieblog >/dev/null
sudo nginx -t && sudo systemctl reload nginx
sudo install -d /etc/letsencrypt/renewal-hooks/deploy
printf '%s\n' '#!/bin/sh' '/usr/sbin/nginx -t && /usr/bin/systemctl reload nginx' | sudo tee /etc/letsencrypt/renewal-hooks/deploy/axieblog >/dev/null
sudo chmod 755 /etc/letsencrypt/renewal-hooks/deploy/axieblog
sudo systemctl enable --now certbot.timer
sudo certbot renew --dry-run
```

参考 [Certbot 证书验证说明](https://certbot.eff.org/instructions?ws=nginx&os=snap) 和 [Nginx 代理配置](https://nginx.org/en/docs/http/ngx_http_proxy_module.html)。完成后跳到第 7 节。

## 6B. 已有宝塔、1Panel 或其他入口

不再安装第二个 Nginx。使用面板创建反向代理站点，绑定域名，申请证书并开启 HTTPS 跳转。

| 参数 | 值 |
| --- | --- |
| 代理路径 | /，保留原始路径和查询参数 |
| 上游 | http://127.0.0.1:3000，前提是代理进程在宿主机网络内 |
| 请求头 | 保留 Host、Origin、Cookie、Authorization、X-Axie 和 Idempotency-Key，转发 X-Forwarded-Proto 为 https |
| 上传与缓存 | 请求体上限至少 12 MB，关闭整站缓存、API 缓存和图片缓存 |
| 验证 | 从代理所在网络请求上游 /api/v1/health/ready，确认能收到 ready |

**若面板的 OpenResty 在独立容器网络内，容器里的 127.0.0.1 指向容器自己。** 本指南默认 Web 仅在宿主机回环监听，不能直接套用这个地址。可使用已有宿主机网络代理，或把 Web 的 HOST 改为专用网桥的宿主机地址并只允许代理容器访问该端口。API 仍保持回环监听。不要直接对公网开放应用端口。

## 7. 上线验收

```bash
curl -fsS "https://$DOMAIN/api/v1/health/ready"
curl -fsS "https://$DOMAIN/api/v1/public/posts"
curl -fsS "https://$DOMAIN/sitemap.xml"
curl -sS -o /dev/null -w '%{http_code}\n' "https://$DOMAIN/api/v1/notes"
```

最后一条匿名请求应返回 401。站点地图不得包含 localhost。然后用浏览器做一次实际验收。

1. 打开 /studio，登录站主账号，新建不含敏感信息的测试笔记，上传一张图，看到已保存后刷新。
2. 在无痕窗口确认首页尚无这篇笔记，私人图片地址也不可访问。
3. 在工作台生成预览、确认图片并发布。无痕窗口检查正文、搜索与图片。修改原稿后，访客仍应看到旧版本。
4. 撤回测试文章，刷新原公开链接和图片地址，应返回 404。私人原稿应仍可编辑。
5. 确认首页署名和关于页文案适合公开展示，再使用真实内容。

## 8. 备份、更新与回退

**数据库和上传目录缺一不可。** 私人图片保存在 UPLOAD_ROOT，公开图片副本与文章在 PostgreSQL。生产配置需另外加密保存。以下为原生本机数据库的一次手动备份，执行时会短暂停站，建议低峰操作。先确认两个服务均正常运行，备份后把文件加密复制到另一台机器。

```bash
cd "$APP" || exit 1
BACKUP="/var/backups/axieblog/$(date +%Y%m%d-%H%M%S)"
sudo install -d -m 700 "$BACKUP"
(
  set -euo pipefail
  ax git rev-parse HEAD | sudo tee "$BACKUP/revision" >/dev/null
  trap 'sudo systemctl start axieblog-api axieblog-web' EXIT
  sudo systemctl stop axieblog-web axieblog-api
  sudo -u postgres pg_dump -p 5432 -Fc axieblog | sudo tee "$BACKUP/db.dump" >/dev/null
  sudo tar -C /var/lib/axieblog -czf "$BACKUP/uploads.tgz" uploads
  sudo pg_restore --list "$BACKUP/db.dump" >/dev/null
  sudo tar -tzf "$BACKUP/uploads.tgz" >/dev/null
  echo "备份文件已生成：$BACKUP"
)
```

检查归档可读不等于恢复演练。可在另一台测试机或全新独立库验证，绝不直接覆盖生产库。下面使用全新库名，要求当前会话仍有 BACKUP 变量。

```bash
(
  set -euo pipefail
  RESTORE_DB="axieblog_verify_$(date +%Y%m%d%H%M%S)"
  sudo -u postgres createdb -p 5432 -O axieblog "$RESTORE_DB"
  sudo cat "$BACKUP/db.dump" | sudo -u postgres pg_restore -p 5432 --exit-on-error --no-owner --role=axieblog -d "$RESTORE_DB"
  sudo -u postgres psql -p 5432 -d "$RESTORE_DB" -c 'SELECT count(*) FROM notes; SELECT count(*) FROM posts;'
  sudo install -d -m 700 "$BACKUP/verify"
  sudo tar -xzf "$BACKUP/uploads.tgz" -C "$BACKUP/verify"
  echo "恢复验证库：$RESTORE_DB"
)
```

验证库和解压目录也含私人数据，核对后按服务器的数据保留策略清理。参考 [PostgreSQL 17 备份说明](https://www.postgresql.org/docs/17/backup-dump.html)。

**更新流程**：先完成备份并记录旧提交。执行 `ax git status --short`，工作区应为空。确认要部署的版本和迁移后，在维护窗口停止两个服务，执行 `ax git pull --ff-only origin main`，重复第 4 节的安装、构建和迁移，跳过创建站主。若服务模板改变，重新安装并 daemon-reload。执行 `sudo systemctl start axieblog-api axieblog-web`，重复第 7 节。

**回退流程**：如果新迁移兼容旧代码，在停止服务后用 `ax git switch --detach "$(sudo cat "$BACKUP/revision")"` 切回已验证提交，重新安装和构建，再启动服务。若数据库不兼容，先保留故障现场及新增数据，用独立库和独立上传目录恢复，验证后再调整 api.env 指向恢复副本。切勿对生产库运行 prisma migrate reset、开发测试或自动清库脚本。手动备份不会自动定期运行。

## 9. 常见问题

| 现象 | 优先检查 |
| --- | --- |
| 502 | 先测 3001，再测 3000。确认面板代理是否与应用共享网络，检查 systemd 日志 |
| 登录 403 或登录后掉线 | SITE_URL 必须是浏览器实际 HTTPS 来源，核对 www、端口及代理 Origin，改完重启两个服务 |
| 503 且 database 为 false | 检查 pg_lsclusters、连接串、迁移是否全部成功。健康检查只探测 users 表，还需测试公开列表 |
| storage 为 false | 检查上传绝对路径、目录属主和 API 服务 ReadWritePaths 是否一致 |
| 上传 413 | Nginx 允许 12 MB；应用单张图片最多 10 MiB、2400 万像素，支持 PNG、JPEG、WebP |
| 端口冲突 | Web 修改 web.env 的 PORT 并同步更新代理。API 修改 api.env 的 API_PORT 并同步修改 web.env 的 NUXT_API_BASE |
| 页面更新不生效 | 确认执行过 Web 生产构建、重启了服务、未启用代理缓存。原稿修改后还要确认更新公开快照 |
| 构建被系统终止 | 检查可用内存与磁盘，必要时增加内存或在兼容的 Linux 环境构建 |

```bash
sudo journalctl -u axieblog-api -u axieblog-web -n 100 --no-pager
sudo systemctl restart axieblog-api axieblog-web
sudo systemctl status axieblog-api axieblog-web --no-pager
```

排查时先查看日志，修改配置后再重启。分享日志前遮盖连接串、Cookie、令牌和个人信息。
