# Mogu 蘑菇图鉴 · Android App + Web 管理端

本项目在原有 Android App（Kotlin + Room）基础上增加了 **Node.js 后端** 和 **Web 管理端**，
用来管理用户与蘑菇图鉴。管理端的修改会通过 App 的同步接口真正反映到手机上。

```
┌─────────────────┐        HTTP/JSON        ┌──────────────────────┐
│  Android App    │ ──────────────────────▶ │  Node.js 后端        │
│  Room 本地缓存  │ ◀────────────────────── │  node:sqlite 数据库  │
└─────────────────┘     /api/sync 全量同步   └──────────┬───────────┘
                                                       │
                       浏览器 http://localhost:3000 ◀──┘
                              Web 管理端（Vue 3 + Element Plus）
```

- 服务端 SQLite 是**唯一权威数据源**。
- App 启动、进入图鉴页时拉取 `/api/sync` 并覆盖本地 Room；断网时继续使用本地缓存。
- **识别在服务端完成**：App 只上传图片，后端调用 DeepSeek（或本地模拟）并把识别记录落库。
  手机上不再保存 DeepSeek API Key，识别记录也会同步到服务端（Room 作为离线缓存）。
- 登录、注册、改密、个人资料走后端；已在本机登录过的账号支持离线登录兜底（见文末常见问题）。

## 目录结构

```
app/      Android 客户端（原有）
server/   后端：Express + Node 内置 SQLite + 图片上传
admin/    管理端页面：Vue 3 + Vite + Element Plus
docs/     课程文档
start.bat Windows 一键启动脚本
```

## 快速启动

### 方式一：双击 `start.bat`

首次运行会自动安装依赖、构建管理端并启动服务。
之后每次启动只需几秒。

### 方式二：手动命令

```bash
# 1. 后端
cd server
npm install
node src/index.js

# 2. 管理端（另开终端，仅开发时需要）
cd admin
npm install
npm run build     # 构建后由后端托管到 http://localhost:3000
# 或 npm run dev  # 开发模式，http://localhost:5173，自动代理后端
```

启动后：

- 管理端：<http://localhost:3000>
- 默认管理员：`admin / admin123`
- 演示用户：`demo / 123456`
- 控制台会打印手机访问地址，例如 `http://192.168.31.144:3000`

### 配置服务端识别（可选）

不配置 Key 时后端使用 `mock` 模拟识别，方便课程演示。要用 DeepSeek：

```bat
set DEEPSEEK_API_KEY=sk-你的Key
set IDENTIFY_ENGINE=deepseek
set DEEPSEEK_MODEL=deepseek-flash
node src/index.js
```

| 环境变量 | 默认值 | 说明 |
| --- | --- | --- |
| `DEEPSEEK_API_KEY` | 空 | 配置后自动启用在线识别 |
| `IDENTIFY_ENGINE` | 有 Key 为 `deepseek`，否则 `mock` | `deepseek` / `mock` |
| `DEEPSEEK_MODEL` | `deepseek-flash` | 需要账号支持多模态 |
| `DEEPSEEK_BASE_URL` | `https://api.deepseek.com` | OpenAI 兼容地址 |
| `IDENTIFY_TIMEOUT_MS` | `60000` | 视觉推理超时 |
| `MIN_EDIBLE_CONFIDENCE` | `0.6` | 可食结论的安全置信度阈值 |

在线识别失败、Key 未配置或模型不可用时，后端会按**未识别**处理并保留记录，不会编造可食结论。

## 手机如何连接

1. **手机和电脑连接同一个 Wi-Fi。**
2. 启动后端，记下控制台打印的 `192.168.x.x` 地址（不是 `localhost`）。
3. 打开 App 登录页，点击底部的「服务器：…（点击修改）」，
   填写 `http://192.168.x.x:3000` 并保存。
4. 用 `demo / 123456` 登录，或先浏览图鉴。

> **Android 模拟器**：优先在电脑执行 `adb reverse tcp:3000 tcp:3000`，
> 再把 App 服务器地址填成 `http://127.0.0.1:3000`。
> 模拟器访问宿主机的局域网 IP（192.168.x.x）通常会被 NAT/防火墙挡住，不要填局域网 IP。
> 部分环境也可以直接用 `http://10.0.2.2:3000`，但 `adb reverse` 更稳定。
> `adb reverse` 在模拟器重启或 adb 断开后需要重新执行。

### Windows 防火墙

如果手机提示「无法连接服务器」，通常是防火墙拦截了 3000 端口。
第一次启动 Node 时如弹出防火墙提示，请选择「允许访问」。
也可以用管理员 PowerShell 执行：

```powershell
netsh advfirewall firewall add rule name="Mogu Dev 3000" dir=in action=allow protocol=TCP localport=3000
```

## 编译安装 App

> `local.properties` 记录的是**本机** SDK 路径，已从版本库移除（`.gitignore` 里也有）。
> 新克隆下来后：
> - 用 Android Studio 打开项目，它会自动生成该文件；或
> - 手动在项目根目录创建，写入 `sdk.dir=<你的 Android SDK 路径>`（Windows 注意反斜杠转义，如 `C\:\\Android\\Sdk`）。
>
> 命令行构建还需要 JDK 17 以上（Android Studio 自带的 JBR 即可）。

```bash
./gradlew :app:assembleDebug
# 产物：app/build/outputs/apk/debug/app-debug.apk
```

安装到手机/模拟器：

```bash
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

## 管理端功能

| 模块 | 功能 |
| --- | --- |
| 用户管理 | 搜索、分页、新增、编辑资料、重置密码、启用/禁用、删除 |
| 图鉴管理 | 搜索/筛选、新增、编辑、封面上传、上下架、删除、地区多选 |
| 分类管理 | 增删改、图鉴数量统计；改编码会同步更新图鉴 |
| 地区管理 | 省份增删改、城市列表维护、本区图鉴数量统计 |

图鉴的「分布地区」关联的是**大区**（西南、华南、华中、华东、华北、东北、西北、全国），
App 的本地菌讯会按用户所选省份的大区匹配；地区管理页面维护的是省份与城市。

## 主要接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/auth/login` | App 登录，返回 JWT |
| POST | `/api/auth/register` | App 注册 |
| GET | `/api/auth/me` | 当前用户资料 |
| PUT | `/api/auth/profile` | 修改资料 |
| POST | `/api/auth/change-password` | 修改密码 |
| GET | `/api/sync` | App 全量拉取图鉴/分类/地区 |
| POST | `/api/sync/view/{id}` | 图鉴浏览量 +1 |
| POST | `/api/identify` | App 上传图片，服务端识别并生成记录 |
| GET | `/api/records` | 我的识别记录（分页/筛选） |
| GET | `/api/records/{id}` | 识别记录详情 |
| PUT | `/api/records/{id}/favorite` | 收藏/取消收藏 |
| DELETE | `/api/records/{id}` | 删除识别记录 |
| POST | `/api/admin/login` | 管理员登录 |
| GET/POST/PUT/DELETE | `/api/admin/users…` | 用户管理 |
| GET/POST/PUT/DELETE | `/api/admin/mushrooms…` | 图鉴管理 |
| GET/POST/PUT/DELETE | `/api/admin/categories…` | 分类管理 |
| GET/POST/PUT/DELETE | `/api/admin/regions…` | 地区管理 |
| GET | `/api/admin/records` | 识别记录列表（按用户/审核状态/关键词筛选） |
| PUT | `/api/admin/records/{id}/review` | 审核记录（通过/驳回 + 备注） |
| POST | `/api/admin/upload` | 上传封面图（jpg/png/webp ≤5MB） |

后端冒烟测试：

```bash
cd server
node scripts/smoke-test.mjs
```

覆盖登录、图鉴/分类/地区/用户增删改查、禁用登录、同步接口等 27 项检查。

## 答辩演示脚本

1. 双击 `start.bat`，浏览器打开 <http://localhost:3000>，用 `admin / admin123` 登录。
2. 图鉴管理 → 新增图鉴「演示菇」，选择分类、类型、大区，上传一张封面，保存。
3. 手机上进入「图鉴」页（或重启 App），能看到「演示菇」及新封面。
4. 回到管理端把「演示菇」下架，手机重新进入图鉴页后消失。
5. 用户管理 → 新增用户 `student01`，手机上能直接登录。
6. 管理端把 `student01` 禁用，手机上再登录会提示「账号已被禁用」。
7. 个人中心修改资料/密码，管理端用户列表能看到变化。

## 常见问题

**Q：管理端页面空白或 404？**
先执行 `cd admin && npm run build`，再重启后端。

**Q：App 提示「无法连接服务器」？**
依次检查：服务器是否启动、手机与电脑是否同一 Wi-Fi、服务器地址是否为电脑局域网 IP、
Windows 防火墙是否放行 3000 端口。

**Q：端口 3000 被占用？**
改用其他端口：`set PORT=3001 && node src/index.js`（Windows）或 `PORT=3001 node src/index.js`，
同时把 App 的服务器地址改成新端口。

**Q：想重置所有数据？**
停止服务，删除 `server/data/mogu.db`，重启后会重新导入 40 个图鉴和演示账号。
管理端上传的图片在 `server/uploads/`。

**Q：App 离线还能用吗？**
图鉴、本地菌讯和已缓存的识别记录可以离线查看；但**识别需要连接服务端**（后端调用 DeepSeek），
离线时无法生成新的识别记录。

登录也支持离线兜底：账号**在这台手机上成功登录过一次**之后，本机会保存一份密码哈希副本；
服务器连不上时，用本地副本校验即可离线登录（演示账号 `demo` 首次启动就带有本地凭据）。
限制：

- 离线登录只能进入主界面和查看缓存数据，修改资料/密码需要联网并重新登录；
- 管理端在离线期间做的禁用、改密，对这台手机不生效，联网登录时才会被拒绝；
- 从未在本机登录过的账号，离线无法登录。

## 安全说明

- 这是课程/局域网演示项目，使用 HTTP 明文传输，请勿直接部署到公网。
- 上线前务必修改默认管理员密码和 JWT 密钥：
  - 首次启动前设置环境变量 `ADMIN_USERNAME`、`ADMIN_PASSWORD`；
  - 设置 `JWT_SECRET` 为足够长的随机字符串。
- 密码使用 scrypt + 随机盐保存，服务端不保存明文。
- DeepSeek API Key 只放在**服务端**环境变量，不进入 App，也不提交仓库。
- `.env`、数据库和上传文件已加入 `.gitignore`，不会提交到仓库。
