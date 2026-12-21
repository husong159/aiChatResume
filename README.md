# AI 对话助手 Demo（React + TypeScript + SSE）

一个可直接跑起来的流式 AI 对话应用，用于展示前端工程能力：真实流式输出、状态管理、本地持久化、Markdown 渲染、错误与中断处理，以及完整的工程化（ESLint / Prettier / Husky / Vitest / GitHub Actions / Vercel）。
模型接入智谱 GLM-4-Flash（OpenAI 兼容协议）。

## 功能

- 流式输出：逐字打字机效果（SSE），不是一次性返回
- 多会话：新建 / 切换 / 删除会话，自动用第一条提问作为标题，支持手动编辑会话名称（编辑后不再被自动标题覆盖）
- 本地持久化：刷新页面、关掉浏览器，历史对话仍在
- Markdown 渲染：代码块、列表、表格、引用都能正常显示
- 代码高亮与一键复制：marked + highlight.js 渲染代码块，带语言标签和「复制」按钮
- 消息时间：每条消息气泡上方显示发送时间 / AI 回复时间（年-月-日 时:分:秒）
- 生成中可中断：点「停止」立刻掐断前后端请求
- 上下文裁剪：每次请求最多只带最近 10 轮对话给模型（前后端各截断一次），本地历史完整保留，控制 token 消耗；可用环境变量 `MAX_CONTEXT_ROUNDS` 调整
- 导出会话：顶栏下载按钮一键把当前会话导出为 Markdown 文件（保留标题、时间、AI 回复中的代码块）
- 错误处理与重试：请求超时（20 秒无响应自动中断）、API Key 失效、断网、服务异常都会弹出错误提示条，带「重试」按钮一键重发；用户主动停止不算错误
- 细节体验：输入框随内容自动增高、中文输入法选词时按 Enter 不会误发送、自动滚动到底部
- 响应式 / 移动端适配：≤768px 时侧边栏变为抽屉（汉堡菜单唤出、点遮罩或选会话自动关闭）；输入框跟随软键盘弹起，底部适配安全区，触屏上 Enter 换行、靠按钮发送

## 技术栈

| 层       | 选型                                                                                      |
| -------- | ----------------------------------------------------------------------------------------- |
| 前端     | React 19、TypeScript、Vite                                                                |
| 状态管理 | Zustand                                                                                   |
| Markdown | marked + highlight.js + DOMPurify                                                         |
| 通信     | fetch + ReadableStream 解析 SSE                                                           |
| 持久化   | localStorage（订阅 store 变更写入）                                                       |
| 后端代理 | Node.js + Express（转发请求、解决跨域、隔离 API Key）；线上为 Vercel Serverless Functions |
| 模型     | 智谱 GLM-4-Flash，`stream: true`                                                          |
| 工程化   | ESLint + Prettier、Husky + lint-staged、Vitest、GitHub Actions、Vercel                    |

## 目录结构

```txt
aiChatResume/
├─ client/                       # 前端
│  ├─ src/
│  │  ├─ api/chat.ts             # SSE 请求封装与流解析
│  │  ├─ lib/markdown.ts         # marked + highlight.js 渲染与复制工具
│  │  ├─ lib/errors.ts           # 错误分类 → 界面提示文案
│  │  ├─ lib/context.ts          # 上下文裁剪（最近 10 轮）
│  │  ├─ lib/export.ts           # 会话导出 Markdown 并触发下载
│  │  ├─ lib/time.ts             # 消息时间格式化
│  │  ├─ hooks/useVisualViewportHeight.ts  # 软键盘弹起时同步可视高度
│  │  ├─ store/useChatStore.ts   # Zustand 状态 + localStorage 持久化
│  │  ├─ components/             # MessageList / InputArea / SessionList / EditTitleModal
│  │  ├─ types/chat.ts           # 领域类型
│  │  ├─ App.tsx                 # 页面组装与发送流程编排
│  │  ├─ index.css               # 样式（含 Markdown 排版）
│  │  └─ **/__tests__/           # Vitest 单元测试（工具函数、store、服务端裁剪逻辑）
│  ├─ eslint.config.js           # ESLint 扁平配置（含 eslint-config-prettier）
│  ├─ vitest.config.ts           # Vitest 配置（jsdom 环境）
│  └─ vite.config.ts
├─ server/
│  ├─ index.js                   # 本地 Express 入口（/api/models、/api/health、/api/chat/stream）
│  ├─ core.js                    # 代理核心逻辑（转发、超时、错误分类、上下文裁剪），本地与线上共用
│  └─ context.js                 # 上下文裁剪（服务端兜底）
├─ api/                          # Vercel Serverless Functions（线上替代 Express）
│  ├─ models.js                  # GET /api/models
│  ├─ health.js                  # GET /api/health
│  └─ chat/stream.js             # POST /api/chat/stream
├─ .github/workflows/
│  ├─ ci.yml                     # push / PR：lint + 格式检查 + 单测 + 构建
│  └─ deploy.yml                 # push main：自动部署到 Vercel 生产环境
├─ .husky/pre-commit             # 提交前执行 lint-staged
├─ vercel.json                   # Vercel 构建与函数配置
├─ .prettierrc.json / .prettierignore
├─ .env.example                  # 环境变量样例（复制为 .env 使用）
└─ package.json                  # 根脚本：dev / stop / lint / format / test / build
```

## 本地启动

首次安装依赖（根目录、前端、后端各装一次）：

```bash
npm install
npm --prefix server install
npm --prefix client install
```

复制环境变量样例并填入自己的智谱 API Key：

```bash
copy .env.example .env        # Windows
cp .env.example .env          # macOS / Linux
```

日常开发在**项目根目录**一条命令同时起前后端：

```bash
npm run dev
```

- 后端占 4000，前端占 5173；浏览器打开 `http://localhost:5173`
- 确认后端是否正常：`http://localhost:4000/api/health` 返回 `{"ok":true,"model":"glm-4-flash"}`
- 后端代码（`server/` 或根目录 `.env`）改动后需要重启 `npm run dev` 才生效

### 遇到 command-lock / 端口被占用

说明有上次没正常退出的残留进程占着 5173。先在根目录执行清理：

```bash
npm run stop
```

它会结束占用 4000 / 5173 的进程，并清掉 vite 缓存和命令锁；再重新 `npm run dev` 即可。

> 注意：不要在多个终端里重复执行 `npm run dev`；退出项目前先在终端按 `Ctrl + C` 正常停止，避免产生孤儿进程。

## 配置 API Key

代码里不再写死 Key。本地开发时 `server/index.js` 启动会用 Node 内置的 `process.loadEnvFile` 读取根目录 `.env`（`.env` 已在 `.gitignore` 中，不会提交）；线上部署时由 Vercel 的环境变量注入。

```env
# .env
ZHIPU_API_KEY=你的智谱 API Key
# 可选
# PORT=4000
# MODELS=glm-4-flash,glm-4-air,glm-4-zero
# MODEL=glm-4-flash
# MAX_CONTEXT_ROUNDS=10
```

## 工程化与质量保障

### 常用脚本（项目根目录）

| 命令                   | 作用                                                                 |
| ---------------------- | -------------------------------------------------------------------- |
| `npm run dev`          | 同时启动后端 4000 与前端 5173                                        |
| `npm run stop`         | 清理占用 4000 / 5173 的进程和 vite 缓存                              |
| `npm run lint`         | ESLint 检查前端代码（TypeScript + React Hooks + React Refresh 规则） |
| `npm run format`       | Prettier 格式化全仓库代码                                            |
| `npm run format:check` | 只检查格式不修改（CI 用）                                            |
| `npm test`             | 运行 Vitest 单元测试（只跑一次）                                     |
| `npm run build`        | 类型检查 `tsc -b` + Vite 生产构建                                    |

### ESLint + Prettier

- ESLint 使用扁平配置 `client/eslint.config.js`，通过 `eslint-config-prettier` 关闭与 Prettier 冲突的格式类规则，**代码质量交给 ESLint，代码格式交给 Prettier**
- Prettier 配置在根目录 `.prettierrc.json`：不加分号、单引号、行宽 100、尾逗号

### Husky + lint-staged（提交前自动检查）

- 根目录 `npm install` 时会执行 `prepare: husky` 安装 Git 钩子（需要本机已安装 Git）
- `.husky/pre-commit` 在每次 `git commit` 前调用 `lint-staged`，只对**暂存区**的文件执行：
  - `client/src/**/*.{ts,tsx}`：`eslint --fix` + `prettier --write`
  - 其余 `ts/tsx/js/json/css/md/html/yml`：`prettier --write`
- 如果检查不通过，提交会被拦下，修好再提交即可（被自动修复的文件需要重新 `git add`）
- 若在 macOS / Linux 上钩子没有执行，给钩子文件加可执行权限：`chmod +x .husky/pre-commit`

### 单元测试（Vitest）

- 配置见 `client/vitest.config.ts`，使用 `jsdom` 环境，测试文件统一放在各模块的 `__tests__` 目录下
- 覆盖范围：
  - `lib/context.ts`：上下文裁剪（最近 10 轮、空 assistant 过滤、非法轮数回退、不修改原数组）
  - `server/context.js`：服务端兜底裁剪逻辑与前端保持一致
  - `lib/time.ts`：消息时间格式化与补零
  - `lib/export.ts`：导出 Markdown（标题、消息数、角色区分、代码块保留、空标题回退）
  - `lib/errors.ts`：错误分类到中文提示的映射、可重试标记
  - `lib/markdown.ts`：Markdown 渲染、代码高亮与复制按钮、XSS 净化
  - `store/useChatStore.ts`：会话创建 / 删除、自动标题、手动编辑标题后不再被覆盖、localStorage 持久化

### CI（GitHub Actions）

`.github/workflows/ci.yml` 在每次 push 到 `main` 和 Pull Request 时依次执行：安装依赖 → ESLint → Prettier 格式检查 → Vitest 单元测试 → 类型检查 + 生产构建。

## 部署到 Vercel

线上结构与本地一致：前端静态文件发布到 CDN，`api/` 目录下的 Serverless Functions 复用 `server/core.js` 提供 `/api/models`、`/api/health`、`/api/chat/stream`（SSE 流式转发，`maxDuration: 60` 秒）。`vercel.json` 已配置好安装、构建和输出目录。

1. 把代码推送到 GitHub 仓库（确认 `.env` 没有被提交）
2. 在 [Vercel](https://vercel.com/new) 导入该仓库，Root Directory 保持仓库根目录，Framework 交给 `vercel.json` 接管
3. 在 Vercel 项目 Settings → Environment Variables 添加 `ZHIPU_API_KEY`（Production / Preview 都加）
4. 配置 GitHub Actions 自动部署所需的三个 Secrets（仓库 Settings → Secrets and variables → Actions）：
   - `VERCEL_TOKEN`：Vercel 账号 Settings → Tokens 新建
   - `VERCEL_ORG_ID`、`VERCEL_PROJECT_ID`：在本地项目里执行 `vercel link` 后，从 `.vercel/project.json` 中的 `orgId`、`projectId` 复制
5. 之后每次 push 到 `main`，`.github/workflows/deploy.yml` 会自动 `vercel pull → vercel build → vercel deploy --prebuilt --prod` 部署到生产环境（也可在 Actions 页面手动触发 `workflow_dispatch`）

> 本地开发仍用 `npm run dev`（Express 4000 + Vite 5173）；Vercel 上不运行 Express，而是走 `api/` 下的函数。

## 部署到 Netlify

`netlify.toml` 已配置好：构建时安装并构建 `client`，发布 `client/dist`；接口由 `netlify/functions/` 下的 Functions v2（`/api/models`、`/api/health`、`/api/chat/stream`）提供，同样复用 `server/core.js`，其中聊天接口通过 `ReadableStream` 做 SSE 流式返回。

1. 把代码推送到 GitHub 仓库（确认 `.env` 没有被提交）
2. 在 Netlify 导入该仓库即可，`netlify.toml` 会覆盖后台里的 Build command / Publish directory 设置（无需手动填）
3. 在 Netlify 项目 Site configuration → Environment variables 添加 `ZHIPU_API_KEY`（可选 `MODEL`、`MODELS`、`MAX_CONTEXT_ROUNDS`），然后 Trigger deploy

## 几个实现上的点（面试可讲）

1. **SSE 按行解析 + 缓冲区拼接**：一个网络 chunk 可能只给到半行 `data:`，所以每次把最后一行留到下一轮拼，避免丢字或 JSON 解析失败。
2. **增量回调传全量文本**：`onDelta` 每次回传「截至目前的完整内容」，组件层直接覆盖气泡内容，不用自己做字符串累加，流式渲染逻辑集中在 api 层。
3. **中断链路打通**：前端 `AbortController` → fetch 断开 → 后端 `res.on('close')` → `AbortController` 掐上游请求，避免用户点了停止还在继续烧 token。
   （注意监听的是 `res` 而不是 `req`：`req` 的 close 在请求体读完就会提前触发，会把正常请求误杀。）
4. **发消息前先取历史**：新消息还没进 store，若直接读 store 会漏掉刚发出的这句，所以先取历史再手动追加当前提问拼成 payload。
5. **持久化用订阅而不是手动保存**：`useChatStore.subscribe` 统一落盘，任何 action 改完状态都会自动存，不用在每个 action 里重复写。
6. **中文输入法兼容**：`Enter` 发送前判断 `e.nativeEvent.isComposing`，避免选词回车被当成发送。
7. **本地 / 线上共用一份代理核心**：转发、超时、错误分类、上下文裁剪都放在 `server/core.js`，本地 Express 与 Vercel Serverless Function 只是薄薄的入口层，逻辑不重复。
8. **工具函数与 store 都有单测兜底**：重构导出、裁剪、时间格式化等逻辑时，`npm test` 能立刻发现回归。

## 可以继续扩展的方向

- 流式过程中显示 token 消耗估算
- 会话导入 / 导出为 JSON
- 接第二种模型，做成模型切换下拉（后端 `MODELS` 环境变量已支持）
