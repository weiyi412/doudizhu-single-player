# 斗地主单机版（三人局 + AI 对手）

本地单机斗地主：1 名人类玩家与 2 名服务端 AI 对手，54 张牌、17+17+17+3 发牌、叫分、完整出牌/Pass/压制与胜负判定。

- 前端：Vite + React 18 + TypeScript + Zustand
- 后端：Node.js + Express，REST API + 内存状态
- 无数据库、无登录、无部署

## 目录

```text
.
├── server/   Express API、牌型与状态机、AI、后端单元测试
└── client/   React 单页牌桌、Zustand store、Vitest 测试、浏览器冒烟脚本
```

后端规则与 API 细节见 `server/README.md`。

## 环境要求

- Node.js >= 20
- npm
- 浏览器冒烟脚本使用本机 Chrome 或 Edge（可用 `CHROME_PATH` 指定可执行文件）

## 本地运行

首次运行先安装依赖：

```bash
cd server && npm install
cd ../client && npm install
```

启动后端（终端 1）：

```bash
cd server
npm start
```

后端默认监听 `http://localhost:3000`，API 前缀为 `/api`。

启动前端（终端 2）：

```bash
cd client
npm run dev
```

打开 `http://localhost:5173`。

可选配置：

- 后端：`PORT`（默认 `3000`）
- 前端：`VITE_API_BASE_URL`（默认 `http://localhost:3000/api`，示例见 `client/.env.example`）

## 测试与构建

```bash
cd server
npm test
```

```bash
cd client
npm test
npm run build
```

## 浏览器冒烟验证

保持后端 `http://localhost:3000` 与前端 `http://localhost:5173` 已启动，然后执行：

```bash
cd client
npm run smoke
```

脚本会通过本机 Chrome/Edge 无头模式访问页面，在 1024×768 视口下验证：

- 初始叫分：17 张手牌、3 张底牌牌背、无横向溢出
- 叫 3 分成为地主：底牌翻开、手牌 20 张、布局无横向溢出
- 选择不同点数牌出牌：展示 `INVALID_CARD_TYPE` 错误提示并保留选中态
- 完整对局到结束：结果弹层展示「胜利/惜败」、胜者与身份
- 查看牌桌、再来一局：新局重置为 17 张手牌与 3 张底牌牌背

可选环境变量：

- `SMOKE_URL`：前端地址，默认 `http://localhost:5173`
- `SMOKE_API_URL`：后端 API 地址，默认 `http://localhost:3000/api`
- `CHROME_PATH`：Chrome/Edge 可执行文件路径
- `SMOKE_SCREENSHOT_DIR`：截图输出目录，默认 `client/smoke-artifacts`

### 手动冒烟步骤

1. 打开页面，等待「正在洗牌…」结束后进入叫分。
2. 点击「3 分」，确认底牌翻开、身份变为地主、手牌显示 20 张。
3. 选中一张牌出牌；再尝试选两张不同点数牌出牌，确认出现错误提示且选中态保留。
4. 跟牌时点击「不出」，确认行动日志和 AI 动作更新；连续两人不出后确认回到首出。
5. 打到一方手牌出完，确认结果弹层与「查看牌桌 / 再来一局」可用。
6. 进行中点击「新开一局」，确认出现二次确认弹窗；取消不清空当前对局。

## 规则与限制

- 54 张牌，3 人局，每人 17 张、底牌 3 张；叫分后地主获得底牌并先出。
- 服务端是唯一权威：牌型识别、压制比较、轮转、AI 行动和胜负判定均由后端完成。
- 12 种牌型、详细压制规则、叫分与错误码见 `server/README.md`。
- 对局保存在服务端进程内存中，刷新前端或重启后端会新建/丢失对局。
- 暂不包含积分、倍数、春天、抢地主、明牌、花色、记牌器和出牌提示。
