# 斗地主单机版后端（server）

Node.js + Express REST 服务，内存保存对局状态（无数据库、无登录）。实现 JOCE-5 冻结契约中的 5 个端点、12 种牌型识别与压制、叫分/出牌/Pass 状态机、AI 对手与胜负判定。

## 运行与测试

```bash
cd server
npm install
npm start          # 监听 http://localhost:3000（可用 PORT 覆盖）
npm test           # node --test，覆盖牌型、状态机、AI 多局模拟、HTTP 契约
```

后端允许 `http://localhost:5173` 与 `http://127.0.0.1:5173` 的 CORS（含 `OPTIONS` 预检）。

## 目录

| 文件 | 职责 |
|---|---|
| `src/cards.js` | 54 张牌、点数大小、洗牌（可注入种子）、排序、手牌移除 |
| `src/patterns.js` | 12 种牌型识别、规范解释选择、压制比较 |
| `src/ai.js` | AI 叫分与合法出牌生成/选择 |
| `src/game.js` | 对局状态机：发牌、叫分、出牌、Pass、轮转、重新发牌、胜负、公开状态序列化 |
| `src/store.js` | 内存 `Map` 对局存储 |
| `src/app.js` | Express 应用、路由、CORS、统一错误处理 |
| `src/index.js` | 启动入口 |

## API 契约（与 Leader 冻结口径一致）

Base URL：`http://localhost:3000/api`，JSON 请求/响应。

- 成功：`{ ok: true, game: GameState }`；创建对局 `201`，其余成功 `200`。
- 失败：`{ ok: false, error: "中文可读信息", code: "ERROR_CODE" }`；业务错误仍返回统一错误体。
- 人类固定 `player-0`，AI 为 `player-1`（电脑A）/`player-2`（电脑B），轮转 `player-0 → player-1 → player-2 → player-0`。

| 端点 | 请求体 | 说明 |
|---|---|---|
| `POST /api/games` | 无 | 洗牌发牌 17+17+17+3；`phase=bidding`、`round=1`、`currentPlayerId=player-0` |
| `GET /api/games/:id` | 无 | 返回当前 `GameState` |
| `POST /api/games/:id/bid` | `{ "score": 0 \| 1 \| 2 \| 3 }` | 人类叫分，随后服务端同步执行 AI 叫分与必要的 AI 出牌，返回稳定状态 |
| `POST /api/games/:id/play` | `{ "cards": string[] }` | 人类出牌（非空、必须在手牌中、合法牌型、跟牌需压过 `lastPlay`），随后同步 AI |
| `POST /api/games/:id/pass` | 无 | 人类过牌（仅跟牌时可用），随后同步 AI |

### 错误码

| HTTP | code | 触发条件 |
|---|---|---|
| 400 | `INVALID_REQUEST` | 请求体不是 JSON 对象、缺少字段、字段类型错误、JSON 非法 |
| 400 | `INVALID_BID` | 叫分不是 0/1/2/3 的整数，或正分不高于 `currentBid` |
| 400 | `INVALID_CARDS` | `cards` 为空或牌不在手牌中（含重复次数超过持有数量） |
| 400 | `INVALID_CARD_TYPE` | 所选牌不构成合法牌型 |
| 400 | `CANNOT_BEAT` | 合法牌型但压不过 `lastPlay` |
| 400 | `CANNOT_PASS_WHEN_LEADING` | 首出（`lastPlay === null`）时 Pass |
| 404 | `GAME_NOT_FOUND` | 对局不存在 |
| 409 | `NOT_YOUR_TURN` | 当前不是 `player-0` 行动 |
| 409 | `WRONG_PHASE` | 叫分阶段出牌/Pass、出牌阶段叫分、结束后继续操作 |

### 返回状态要点

- `players[0].hand` 仅人类返回且按点数升序；AI 只返回 `handCount`，不返回 `hand`。
- `bottomCards` 在 `bidding` 阶段为 `[]`；确定地主后返回 3 张（升序）。
- 地主获得底牌后 20 张、农民各 17 张，地主先出。
- `lastPlay === null` 表示当前为首出（含连续两人 Pass 后由上一手出牌者重新首出）。
- `events` 为本局完整日志，`seq` 从 1 递增，包含 `bid` / `play` / `pass` / `redeal` / `finish`。
- `bid` / `play` / `pass` 返回的稳定状态满足：`phase === 'finished'` 或 `currentPlayerId === 'player-0'`。

## 规则实现口径

- 牌面字符串：`3 4 5 6 7 8 9 10 J Q K A 2 小王 大王`；大小王固定 `小王` / `大王`。
- 12 种 `PatternType`：`SINGLE`、`PAIR`、`TRIPLE`、`TRIPLE_SINGLE`、`TRIPLE_PAIR`、`STRAIGHT`、`PAIR_STRAIGHT`、`AIRPLANE`、`FOUR_TWO_SINGLES`、`FOUR_TWO_PAIRS`、`BOMB`、`ROCKET`。
- 顺子 ≥5 张、连对 ≥3 对、飞机 ≥2 组三张；主序列不允许 `2` 与大小王，`A` 为最大，不跨 `2` 回绕。
- 飞机 `wingType`：`none`（3n 张）/ `single`（4n 张，副牌不能使用主序列点数，副牌之间可同点数）/ `pair`（5n 张，n 个互不相同且不含主序列点数的对子）。
- 多解处理：首出取最长主序列作为规范解释（长度相同取 `mainRank` 较小者）；跟牌时只要存在一种合法解释能压过 `lastPlay` 即可，返回其中最长主序列的解释。
- 压制：`火箭 > 炸弹 > 普通牌型`；炸弹压任意普通牌型，炸弹之间比点数，火箭不可被任何牌压（包括另一火箭）；普通牌型必须同 `type`、同 `totalCards`（飞机再要求同 `wingType`）后比较 `mainRank`。
- 四带二为普通牌型，不是炸弹；炸弹可压四带二，四带二不能压炸弹。
- 叫分：`player-0 → player-1 → player-2` 每人一次；`0` 不叫，正分严格高于 `currentBid`，叫 `3` 立即结束；三家都不叫则重发并 `round + 1`；第 3 轮轮到电脑A且仍无人叫分时电脑A强制叫 1 分。
- AI：叫分只选 `0` 或大于 `currentBid` 的 1/2/3，基于手牌强度（王、2、A、K、炸弹、火箭）决策；出牌首出必出合法牌且不 Pass，跟牌能压则出最小压制牌、否则 Pass；候选出牌在落子前都会经过与人类相同的牌型/压制校验。

## 部署与配置

- 无需数据库或环境变量；仅可选 `PORT`（默认 `3000`）。
- 对局保存在进程内存，服务重启后清空（符合契约）。
