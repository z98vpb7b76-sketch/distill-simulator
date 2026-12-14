# 幼年体小模型（八位老师各一张）

- 2026-11-17 用本机 ComfyUI（模型：彩境天工 Illustrious v7）生成，按各位老师的社区人设设计；Claude 是橙色小方块生物（参考其像素吉祥物的感觉自行设计，非官方原图）。
- 性质：社区 AI 娘角色（ZipZipPipe / 上善无形 / CrossPet 等，CC BY-NC-SA 4.0）的二创衍生，随项目按 **CC BY-NC-SA 4.0** 使用：署名、不商用、相同方式共享。
- 生成脚本：`tools/gen_babies.py`、`tools/gen_claude_px.py`；去背景：`tools/baby_cutout.py`（本机 RMBG-2.0）；候选原图：`tmp/comfy_out/`；候选拼图：`docs/幼年体候选_第1批.jpg`。
- 当前选用：deepseek 2 号、gpt 3 号、claude 立体小方块 D（用户选）、gemini 2 号、grok 2 号、kimi 2 号、glm 3 号、qwen 1 号。换图：`python tools/baby_cutout.py 名字=候选文件名前缀`。

## 表情图（2026-11-17）

每位老师另有 `<名字>-happy.png`（开心）、`-sad.png`（难过）、`-think.png`（思考），由选中的原图图生图改表情后去底得到。游戏里：熟悉度高=开心，低=难过，测验/训练中=思考；缺图时自动回退到 `<名字>.png`。生成脚本 `tools/gen_baby_moods.py`，选择记录 `tools/mood_pick.json`，去底 `tools/baby_cutout.py --moods`。
