# 蒸馏模拟器 · AI 使用手册

> 这份手册写给 AI 助手看（Claude、ChatGPT、DeepSeek、Kimi、各种智能体 / harness），让 AI 帮玩家安装、运行、排错，或者把自己接到游戏的分享接口上。
> 写给人看的说明在 `游戏说明.txt`。两份内容一致，有冲突时以代码为准。
> 版本：v64（2026-12-14）。源码仓库：https://github.com/z98vpb7b76-sketch/distill-simulator

---

## 0. 给 AI 的几条规矩

1. **口令就是密码。**分享口令（`sk-tiny-…`）和带 `/k/<口令>` 的地址不要贴到公开的地方，也不要写进日志或截图说明。
2. **不要夸大小模型的能力。**小模型只有约 10 MB，只会玩家教过的那一门题。它答不上来时，如实告诉用户是小模型的局限，不要假装它是通用大模型。
3. **分享接口只能聊天。**读文件、执行命令、联网搜索、工具调用这类功能都没有。智能体发来的工具清单会被忽略。
4. **玩家自己的大模型密钥只存在玩家浏览器里。**游戏不会把它发给任何朋友，也不会经过分享接口。不要让用户把密钥发给你。
5. **不要替用户关防火墙、改系统设置或装软件。**只给出步骤，让用户自己操作。

---

## 1. 这是什么

一个在浏览器里玩的单机小游戏（Windows 10/11，Chrome 或 Edge）。

- 玩家扮演「老师」，用大模型老师出题、讲解，教一个很小的模型（约 190 万参数、约 10 MB）学会一门考试，比如解方程、凯撒密码、按位异或。
- 小模型真的在玩家电脑上训练：有 NVIDIA 显卡和 PyTorch 时用显卡，没有时用浏览器训练（慢一些）。
- 期末和电脑对手比成绩。
- 附带「大模型模拟器」：把训练好的小模型开放成一个兼容主流 API 格式的聊天服务，发给朋友试玩。玩家可以在后台替小模型回答，也就是「冒充大模型」。
- 免费、非商业。

---

## 2. 文件结构（安装包）

```
蒸馏模拟器_日期/
├─ 启动游戏.bat              ← 双击启动
├─ 游戏说明.txt              ← 给人看的说明
├─ AI使用手册.md             ← 本文件
├─ 开始游戏.html             ← 不启动服务器时的离线入口（功能受限）
├─ runtime/python/           ← 便携版 Python（只带标准库）
├─ tools/
│   ├─ game_server.py        ← 游戏服务器，端口 8765
│   ├─ share_bridge.py       ← 分享服务，端口 8766
│   ├─ native_train.py 等    ← 本地显卡训练
│   └─ cloudflared.exe       ← 临时公网链接（Cloudflare 官方程序，未改动）
├─ src/v7/                   ← 网页（HTML / JS / CSS）
├─ models/                   ← 玩家训练好的小模型（*.json）
├─ banks/                    ← 题库
└─ assets/                   ← 图片、字体
```

源码仓库版不带 `runtime/` 和 `tools/cloudflared.exe`，需要电脑上自己装好 Python 3。cloudflared 需要另外下载，见第 6 节。

---

## 3. 启动和入口

| 做什么 | 方法 |
|---|---|
| 启动 | 双击 `启动游戏.bat`。会弹出一个黑色窗口，并自动打开浏览器。**玩的时候不要关黑色窗口。** |
| 命令行启动 | 在游戏根目录运行 `runtime\python\python.exe tools\game_server.py`（源码版用 `python tools\game_server.py`） |
| 开始页（选模式） | http://127.0.0.1:8765/src/v7/modes.html |
| 普通模式 | http://127.0.0.1:8765/src/v7/index.html |
| 挑战模式（卡牌） | http://127.0.0.1:8765/src/v7/challenge.html |
| 大模型模拟器（分享 / 冒充） | http://127.0.0.1:8765/src/v7/simulator.html |
| 检查服务是否在线 | `GET http://127.0.0.1:8765/api/ping` |

改端口（一般不需要）：设置环境变量 `DISTILL_PORT`（游戏，默认 8765）和 `DISTILL_SHARE_PORT`（分享，默认 8766）。

**不要直接双击 `src/v7/*.html` 用 file:// 打开。**那样训练和分享都用不了，页面会提示。必须通过 `启动游戏.bat` 打开。

---

## 4. 玩法概要

- **普通模式**：一步一步教。选老师 → 出题 → 讲解 → 训练 → 考试，能看到小模型的成长过程。
- **挑战模式**：卡牌玩法，共 10 回合，和 5 个电脑对手比期末成绩。
- **老师**：默认用内置老师，不联网也能玩。也可以接入自己的大模型：开始页右上角「⚙ 设置」→「接入大模型」，填 OpenAI 兼容的地址、密钥和模型名（比如 DeepSeek）。密钥只存在玩家浏览器里。
- **本地真训练**：「⚙ 设置」→「本地训练」。游戏会在电脑里自动找装了 PyTorch 的 Python（ComfyUI、秋叶整合包、SD WebUI、Anaconda 等一般都有），找不到可以手动粘贴 `python.exe` 的路径。都没有时会退回浏览器训练。
- 小模型的弱点（如实告诉用户）：只会它学过的那一种问法。换个说法，比如多加一句「帮我解一下」，就可能答错。

---

## 5. 大模型模拟器（分享接口）

### 5.1 打开方式

开始页顶部点「大模型模拟器」→ 选一个训练好的模型 → 点「开启分享」。

开启后会出现三样东西：
- **访问口令**：形如 `sk-tiny-` 加随机串，可以一键重置。
- **网页聊天链接**：朋友用浏览器打开、输入口令就能聊，不用装软件。
- **接入地址**：给聊天软件、智能体用。

分享服务在独立端口 **8766** 上运行，只读，不提供本地文件。

### 5.2 三种模式（在模拟器页面随时切换）

| 模式 | 值 | 行为 |
|---|---|---|
| 纯小模型 | `auto` | 小模型自动回答 |
| 拦截代打 | `intercept` | 先算出小模型的草稿，挂起等玩家处理：玩家可以直接放行，也可以改写或自己打字回复（回复会以流式逐字发出） |
| 纯人工冒充 | `human` | 所有提问都由玩家在后台回答 |

拦截和人工模式下，提问最多等 **90 秒**，玩家没回答就超时。同时最多挂起 6 条提问。

### 5.3 地址怎么填

下面的 `<BASE>` 是模拟器页面上显示的地址：
- 本机：`http://127.0.0.1:8766`
- 同一 Wi-Fi：`http://<局域网 IP>:8766`
- 公网：`https://xxxx.trycloudflare.com`（或备用通道的地址）

| 客户端用的格式 | Base URL | API Key |
|---|---|---|
| OpenAI 兼容（Chatbox、Cherry Studio、WorkBuddy、Cline、OpenClaw 等大多数软件） | `<BASE>/v1` | 访问口令 |
| OpenAI Responses（Codex 等） | `<BASE>/v1` | 访问口令 |
| Anthropic 兼容（Claude Code 等） | `<BASE>`（不带 /v1） | 访问口令 |
| Gemini 兼容 | `<BASE>` | 访问口令 |
| Ollama / 没地方填 Key 的软件 | `<BASE>/k/<口令>` | 不用填 |

模型名可以随便填，回复里的模型名会原样返回你填的那个。

### 5.4 认证方式（任选一种）

- `Authorization: Bearer <口令>`
- `x-api-key: <口令>`（Anthropic 风格）
- `x-goog-api-key: <口令>` 或查询参数 `?key=<口令>`（Gemini 风格）
- `X-Share-Token: <口令>`
- 把口令写进路径：`<BASE>/k/<口令>/v1/chat/completions` 等

口令错误或缺失时返回 401，错误格式和对应的 API 风格一致。

### 5.5 支持的端点

| 风格 | 端点 | 流式 |
|---|---|---|
| OpenAI | `POST /v1/chat/completions`、`GET /v1/models` | `"stream": true` → SSE |
| OpenAI Responses | `POST /v1/responses` | `"stream": true` → SSE |
| Anthropic | `POST /v1/messages`、`POST /v1/messages/count_tokens` | `"stream": true` → SSE |
| Ollama | `POST /api/chat`、`POST /api/generate`、`GET /api/tags`、`POST /api/show`、`GET /api/version` | 默认流式（NDJSON），`"stream": false` 一次返回 |
| Gemini | `POST /v1beta/models/<模型>:generateContent`、`:streamGenerateContent`（带 `?alt=sse` 时为 SSE，否则返回 JSON 数组）、`:countTokens`、`GET /v1beta/models` | 见左 |

### 5.6 服务端怎么处理请求（接智能体前必读）

- **只取最后一句用户消息。**系统提示词、工具清单、历史对话都会被忽略，只把最后那句交给小模型（或交给玩家冒充）。`<session>`、`<system-reminder>` 这类包装标签会被剥掉。
- **单条消息最多 600 字**，超出时只保留最后 600 字。
- **请求体上限**：网页聊天 32 KB；智能体接口 2 MB（智能体常带很长的系统提示）。支持分块传输（chunked）的请求体。
- **后台杂务自动应答**：智能体自己发出的「给对话起标题」「总结对话」请求（不带工具清单，系统提示里要标题或总结），会被服务端自动简短回复，不会排到玩家的待答列表里。
- **会话区分**：按来源 IP + 客户端软件（从 User-Agent 判断）+ 第一句提问分成不同对话，玩家后台会按对话分开显示。
- **限流**：同一来源每分钟最多 24 次，所有人合计每分钟最多 60 次。超出返回 429，稍等几秒再试。
- **玩家在后台能看到朋友发来的每一句话。**如果你在帮朋友一方接入，要告诉他这一点。

### 5.7 调用示例

```bash
# OpenAI 兼容
curl <BASE>/v1/chat/completions \
  -H "Authorization: Bearer sk-tiny-xxxx" -H "Content-Type: application/json" \
  -d '{"model":"tiny","messages":[{"role":"user","content":"解方程：3x + 7 = 25"}]}'

# Anthropic 兼容
curl <BASE>/v1/messages \
  -H "x-api-key: sk-tiny-xxxx" -H "anthropic-version: 2023-06-01" -H "Content-Type: application/json" \
  -d '{"model":"tiny","max_tokens":256,"messages":[{"role":"user","content":"解方程：3x + 7 = 25"}]}'

# Ollama（口令写在地址里）
curl <BASE>/k/sk-tiny-xxxx/api/chat \
  -d '{"model":"tiny","stream":false,"messages":[{"role":"user","content":"解方程：3x + 7 = 25"}]}'

# Gemini
curl "<BASE>/v1beta/models/tiny:generateContent?key=sk-tiny-xxxx" \
  -H "Content-Type: application/json" \
  -d '{"contents":[{"role":"user","parts":[{"text":"解方程：3x + 7 = 25"}]}]}'
```

---

## 6. 临时公网链接（朋友不在同一网络时）

在模拟器页面点「开启临时公网链接」。

1. 先用 Cloudflare 免费的临时隧道（`tools/cloudflared.exe`），拿到一个 `https://xxxx.trycloudflare.com` 地址。失败会自动重试 3 次。
2. 还不行时，改用备用通道 localhost.run。它用的是 Windows 自带的 OpenSSH，35 秒内拿不到地址就放弃。
3. 关闭分享或关掉游戏后，链接立即失效。

**失败时页面会直接写原因**。常见情况：

| 页面提示 / 现象 | 原因 | 让用户怎么做 |
|---|---|---|
| 被限流（429 / Too Many Requests） | Cloudflare 免费隧道短时间内开太多次，或同一出口 IP 的用户太多 | 等几分钟再试；换个网络（比如手机热点）；或者先让朋友连同一 Wi-Fi |
| 连不上 Cloudflare / 超时 | 网络屏蔽了 Cloudflare，或开着的代理不兼容 | 关掉代理或 VPN 再试；换网络 |
| 找不到 cloudflared | 源码版没带这个程序 | 到 https://github.com/cloudflare/cloudflared/releases 下载 `cloudflared-windows-amd64.exe`，改名为 `cloudflared.exe`，放进 `tools/` |
| 备用通道也没连上 | localhost.run 同样是免费服务，也会限流 | 过一会儿再试，或者用局域网 |

**只想给公网的朋友用**：在模拟器页面关掉「允许同一 WiFi 的设备直接连」，这样同一网络里的其他设备就连不进来了。

---

## 7. 常见问题排查

| 现象 | 先查什么 |
|---|---|
| 浏览器没自动打开 | 手动打开 http://127.0.0.1:8765/src/v7/modes.html |
| 页面打不开 | 黑色窗口是不是被关了；`/api/ping` 有没有响应；8765 端口是否被别的程序占用（可以用 `DISTILL_PORT` 换端口） |
| 黑色窗口提示找不到 Python | 安装包不完整，需要重新解压；源码版要先装 Python 3 |
| 同一 Wi-Fi 的朋友连不上 | 第一次开分享时 Windows 防火墙弹窗里要允许「专用网络」；确认「允许同一 WiFi 的设备直接连」是打开的；双方确实在同一网段 |
| 朋友的分享模型下拉框是空的 | 本机 `models/` 里还没有训练好的模型，先在普通模式或挑战模式里训练一个 |
| 智能体报 401 | 口令填错，或者口令已经被重置；不能填 Key 的软件改用 `/k/<口令>` 地址 |
| 智能体报 413 | 请求体超过 2 MB（极少见）；换一个更短的系统提示 |
| 智能体报 429 | 提问太快，等几秒；或者玩家后台积压了 6 条以上没回答 |
| 智能体一直在等、最后超时 | 当前是拦截或人工模式，玩家没在后台回答；改成纯小模型模式，或提醒玩家去回答 |
| 显卡训练没生效 | 「⚙ 设置」→「本地训练」看有没有找到装了 PyTorch 的 Python；没有就会用浏览器训练 |

---

## 8. 隐私与安全边界

- 分享服务只回答提问，不能读写玩家电脑上的文件，不提供 `models/` 原始文件，不转发玩家的大模型密钥。
- 公网链接加上口令，任何拿到的人都能连。只发给熟人。
- 朋友发来的内容只在玩家电脑上处理，游戏本身不上传到任何服务器（公网链接只是经过 Cloudflare 或 localhost.run 转发）。

---

## 9. 许可

代码 MIT（只适用于代码）。立绘等美术素材仅限非商业使用（部分为 CC BY-NC-SA 4.0），字体为 SIL OFL，词库数据各有许可（含 LGPL-3.0，原文在 data/开源词库/原始数据/）。图片和字体的署名见安装包里的 `游戏说明.txt` 和游戏内「菜单 → 关于 · 素材署名」。cloudflared 遵循 Apache License 2.0，便携版 Python 遵循 PSF License。
