# dsh-codex-ui 1.3.1-rc.4

DeepSeek Harness 的模型与推理等级弹窗。拖动时预览，松手后才应用。点模型名仍打开 DSH 自带的模型列表。

![浅色与深色下的 High、Ultra 和 Persistent](preview/screenshots/v1.3.1-rc.4/overview.png)

图中使用模拟会话。DSH 可能在滑轨下方显示团队协作等额外选项。

## 试用拖动和星尘优化版

快速动画下，向左微调不会升档。等待新档位生效时，取消排队中的 ∞ 会保留之前的选择和原来的等待期限。

拖到轨道尽头会停在 Ultra。越过一点或快速划过 ∞ 也不会启动持续模式。会话已有目标时，选 Ultra 不会暂停原生目标或改动已编辑的草稿。

Ultra 和 Persistent 的星点优先在后台画布绘制。切到模型列表或关掉弹窗会释放画布。浏览器不允许后台绘制时改用普通画布。两者都不读取对话内容。

试用时，在 DSH 的「安装第三方插件」里选择本地目录，指向解压后包含 `package.json` 的 `dsh-codex-ui` 文件夹。要恢复稳定版，请在会话空闲时切回下方来源。

## 安装稳定版 1.3.0

打开 DSH「插件 → 安装第三方插件」，任选一种来源。

- npm 包填入 `dsh-codex-ui@1.3.0`。
- Git 仓库填入 `https://github.com/chadqian2012-sudo/dsh-codex-ui.git#v1.3.0`。
- 本地目录请解压 [ZIP 安装包](https://github.com/chadqian2012-sudo/dsh-codex-ui/releases/download/v1.3.0/dsh-codex-ui-1.3.0.zip)，选择直接包含 `package.json` 的目录。请保留该文件夹。

已有旧版时请等会话空闲后再更新。请勿同时启用本插件和上游 `dsh-codex-effort-slider`，两者使用同一个弹窗。需要恢复前一版时，见 [安装与回滚](INSTALL.md)。

## 一条滑轨对应四个真实档位

- Off 对应 `off`，关闭推理。
- Light 和 Medium 对应 `low`。
- High 和 Extra High 对应 `high`。
- Max 和 Ultra 对应 `max`。Ultra 额外显示蓝紫渐变和星尘。

括号里是模型实际收到的强度。相邻两档共享一个值时，切换显示名称不会重复请求。模型只提供部分档位时按实际能力展示。按钮上的别名只在当前界面保留，重新打开应用后按 DSH 返回的实际值显示。

## Persistent 会准备原生目标指令

在空白输入框中点击 **∞**，或将旋钮拖到 **∞ 中心**，按住约一秒再松手。松手前移出中心即可取消。插件等待最高档确认后，在当前会话放入原生 `/goal` 指令。**填写目标并手动发送后**，DSH 才会开始按目标继续执行。

已有草稿、附件、活动任务或计划时，插件不会替换输入内容。再次点击 ∞ 或切回普通档位，只会移除插件自己刚插入、未经编辑的空指令。已编辑的命令请在输入框中处理。已启动的目标用 DSH 目标栏暂停或清除。缺少兼容的命令接口时保留普通滑轨。

## 闪电只改动效

开启闪电后，蓝色档位出现灰色星点。Ultra 的直线星点和 Persistent 的椭圆运动约快 3.5 倍，Ultra 的小圈星点约快 1.8 倍。星云继续以原来的速度移动。闪电不改变模型速度或计费。提示「使用额度消耗更快」是界面文案，实际用量取决于选择的模型、推理强度和目标执行轮次。

右上角重置恢复当前模型的默认档位。右键或长按滑轨打开动画和刻度设置。键盘用户可在原生推理行按 → 聚焦滑轨，使用方向键、Home 和 End 切档，Tab 移动到 ∞，Shift+F10 打开设置，Esc 退出。系统开启减少动态效果时保留静态星点。

## 开发与验证

插件直接加载 `lib/client.js`，没有运行时依赖和安装脚本。宿主入口只检查客户端是否可用。插件不会发送消息、修改提示词或拦截模型请求。当前测试版本与边界见 [验证记录](VALIDATION.md)。

需要 Node.js 22 或更新版本。独立预览使用模拟编辑器，不需要 DSH 或模型账号。

```powershell
npm.cmd ci --ignore-scripts
npm.cmd test
npm.cmd run test:asar
npm.cmd run test:distribution
npm.cmd run preview:offline
```

安装 DSH 后可以运行以下检查。用 `DSH_APP_ASAR` 指向桌面版的 `app.asar`，用 `BROWSER_EXECUTABLE` 指向 Chromium 系浏览器。也可将 `DSH_NEXT_ROOT` 指向包含 `client-ui-model-selection`、`client-ui-conversation` 和 `llm-deepseek` 的解包目录。

```powershell
npm.cmd run test:native
npm.cmd run test:browser
npm.cmd run preview
npm.cmd run preview:capture
npm.cmd run test:install
npm.cmd run test:publish
npm.cmd run test:zip
npm.cmd run pack
```

`preview` 启动本机预览服务器，按 Ctrl+C 结束。Windows 打包脚本只生成文件。公开发布另见 [维护说明](PUBLISHING.md)。

本项目基于 [Microqian2th/dsh-codex-effort-slider 1.1.2](https://github.com/Microqian2th/dsh-codex-effort-slider/tree/d1bb67b20bc19d44be7d7694ffca92a6f2fcbe9b)。保留原 MIT 许可与 [第三方声明](THIRD_PARTY_NOTICES.md)。

## English

A Codex-style model and effort picker for DeepSeek Harness. Seven display positions map to the four native effort IDs. Ultra and Max both select `max`. The lightning button changes visual motion only. Select ∞ to prepare a native `/goal` in an empty editor, then enter the objective and send it yourself. Use DSH to pause an active goal. The 1.3.1-rc.4 preview fixes reverse drags in fast mode, reduces particle calculations and preserves pending effort selections when cancelling a queued Goal. Click ∞ or drag to its center, hold for about a second and release. The stable installation instructions above are pinned to 1.3.0.
