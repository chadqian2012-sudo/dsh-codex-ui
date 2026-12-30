# 1.3.1-rc.4 修正拖动方向和取消时的跳档

2026-12-31 在 Windows 用 1.3.1-rc.3 做对照。测试使用本机 Chromium 159 和独立的模拟会话。

- **快速拖动。** 在宽 196 个 CSS 像素的轨道上，分别从前六个刻度右侧 12 像素的位置按下，向左移 1 像素再松手。桌面鼠标、平板和手机触控模拟共 18 次。旧版每次都会升一格，新版均保持原档。正反向拖过整条轨道仍能到达 Ultra 和 Off。
- **绘制开销。** 用 60 到 240 Hz 的六组模拟时钟对照约 72 万个星点样本。位置、半径和透明度的最大差异小于 0.000001。Persistent 稳定后，每秒 60 次绘制合计的正弦和余弦计算从 8,040 次降至 5,940 次。这个比例只反映星点计算量。
- **长记录。** 在约八千个页面元素的窗口中，连续发出 500 次内容相同的模型目录通知。High 和 Ultra 的滑块颜色写入均从 500 次降到 0 次。另用 1,800 条模拟记录交替复测新旧版，均能在输出时拖动和取消。整页耗时的波动不足以证明整体帧率提升。
- **取消操作。** 延迟 DSH 确认后，先选 Off 再点击两次 ∞，或先选 Medium 后点击 ∞ 并关闭再打开。桌面和两种触屏模拟均保留原选择。测试了拒绝、延迟回报、已有草稿、切会话和超时，原请求的 10 秒期限保持不变。

# 1.3.1-rc.3 让滑块在 Ultra 停稳

2026-12-30 在 Windows 复测。1.3.1-rc.2 是对照版。所有对话、模型响应和草稿均来自独立测试环境。

- **到达 Ultra。** 在 Chromium 桌面、平板和手机窗口里，滑出轨道右侧 4 像素，停 1.25 秒再松手。旧版三次都插入了目标指令，新版三次都停在 Ultra。快速经过 ∞ 保持原位。拖到 ∞ 中心按住后，在原地松手只放入一次指令，撤回或触控取消均不写入。
- **中途回拉。** 从 35 到 1360 毫秒选取八个撤回时点。旧版向右反弹最多 22.86 个 CSS 像素。新版八次都单向退回。数据来自浏览器逐帧读取的旋钮位置。
- **已有目标。** 测试手写、编辑后、活动目标、切会话、切模型、拒绝切档和延迟确认。普通选档不会自动选择 ∞。原生 Goal 仍由 DSH 管理。
- **桌面和触控。** 浏览器在 26 种配置中操作了 151 个界面状态。覆盖 1440×900、1280×720、768×1024 和 390×844、窄屏、缩放及减少动效。平板和手机为浏览器模拟。独立 Electron 44.11.5 加载本机 Harness Desktop 0.4.0-rc.1。用本机模拟模型检查 480 节长回复、流式拖动、停止和续聊。发现模型名在弹窗刚打开时曾短暂遮住滑轨，调好行高和位移后，12 次拖动全部选中 Ultra。开发模式仍有宿主查询更新状态的提示。

# 1.3.1-rc.2 减少了菜单伸缩时的排版，修正松手和切档错误

以下为 2026-12-29 在 Windows 对 1.3.1-rc.1 与本次候选版的对照。测试数据由本地生成。

- Chromium 159 的常规向上弹窗中，从 Ultra 长按进入 Persistent 再退出。桌面排版次数从 79 次降至 15 次，平板与手机模拟窗口从 121 次降至 15 次。新版本滑轨和 ∞ 中心纵向漂移为 0。极短窗口、下方弹窗和不支持相关 CSS 的浏览器保留原来的高度过渡。
- 用 DSH 自带的 React 19 和模拟输入区刷新父组件 1,000 次，关闭状态下滑块执行从 1,000 次降至 1 次，未显示的刻度创建从 7,000 个降至 0 个。这只比较无关输入刷新。宿主仍负责绘制消息。
- 在 60、90、120、144、165、240 Hz 六组模拟时钟中，反复改变画布尺寸一秒，星点从停住恢复至正常的 27.3 像素等效位移。持续模式停留五秒后退出，可见星点最大单次位移从约 32–40 像素降至约 2.5–3.3 像素。使用宽 216 CSS 像素的画布。数值表示绘制坐标，显示器的实际帧率受系统负载影响。
- 检查切档超时与拒绝、快速拖动、指针丢失、异步确认、草稿和附件变化、跨模型和跨会话操作。覆盖模型列表、短窗口、长档位名、键盘和复制权限拒绝。平板与手机是浏览器触控模拟。
- 画布跟随宿主报告的缩放、窗口尺寸及系统动效偏好更新。浏览器调试协议单独改像素比且不发送任何窗口或媒体查询通知时，画布保留原清晰度，收到下一次尺寸或动效变化后刷新。没有为这个模拟情况加入轮询。
- 本地复测使用 README 中的命令。已移除原先乘以零的指针速度外推，相关内部计算断言改为检查实际松手坐标、近距离反向、停住后首帧和重复调整画布尺寸。

# 1.3.1-rc.1 减少了长会话中的强制重排

Windows 本地对照，2026-12-29。比较 1.3.0 与本次候选版。使用 Chromium 159 和 DSH 0.4.0-rc.1 的模型菜单样式。测试内容均为本地生成。

## 主要改善发生在拖动和星点绘制

在同一页面放入 1,800 条混合段落、列表和代码的模拟消息。新旧版本交替运行三轮。下列数值取每个版本三轮的中位数。

- 150 帧内往返拖动三次，每帧派发两次指针移动。历史内容静止时，滑轨位置读取由 601 次降至 2 次，组件渲染由 154 次降至 22 次，页面排版由 150 次降至 16 次。按下和松手各量一次，缩放或滚动改变位置时重新测量。
- 每隔一帧更新末尾文本。用 Chromium 性能追踪筛选调用栈含插件脚本的同步 Layout 事件，三轮均从每轮 150 次降为 0 次。这里统计被插件强制提前执行的排版，页面自行排版仍然存在。
- 在相同的持续更新场景中，每轮记录约 2.3 秒。Persistent 旧版记录首颗星点样式变化，新版记录画布开始重绘的时间。95% 的绘制间隔从不超过 57.8 毫秒降至不超过 16.8 毫秒。超过 25 毫秒的间隔从每轮 29 次降至 0 次。后台画布按最高每秒 60 次绘制。
- 限制页面 CPU 速度为四分之一，在静止的长记录上连续采样 180 帧。Persistent 的页面帧间隔第 95 百分位由 15.8 毫秒降至 4.5 毫秒。这是浏览器模拟负载。

这些记录分别衡量脚本、排版和绘制，无法代替显示器实测。连续改写长文本时，新旧两版在 150 帧拖动中仍各有约 25 个页面帧间隔超过 25 毫秒。插件没有修改 DSH 的消息列表。

## 交互与兼容检查

- 分别在 1440×900、1280×720、768×1024、390×844 渲染并操作。后两者使用触控模拟。复测深浅主题、窄屏横竖向、键盘焦点、缩放、直接拖到 Ultra、闪电、长按吸合、重置和模型切换。检查拒绝切档后旋钮归位，以及菜单横向移动后能否正确松手。
- 切到模型列表和关闭菜单后，19 次创建的绘制线程均已退出。同时最多一个。窗口移出视口、减少动态效果及恢复后均检查画布内容。另测没有 Worker 和拒绝启动 Worker 的浏览器。
- 在独立用户目录中用 Electron 44.11.5 加载本机 Harness Desktop 0.4.0-rc.1。用仅本机可用的模拟模型返回含 480 节的长回复，验证原生 Goal 准备、保留用户草稿、流式回答、停止和带前文续聊。未替换日常插件或调用付费模型。

## 复测入口

运行 README 中的测试和预览命令。在浏览器 Performance 面板分别录制滑动与持续播放，按调用栈分辨插件和页面排版。自动检查还会在一次手势中移动弹窗，验证复用测量结果并在松手时重新定位。测量时不要同时开启两个版本的插件。

# 1.3.0 已核对两套 DSH 客户端

Windows 本地验证，2026-12-27。以用户提供的 60 fps 录屏为参考，解码 9,201 帧。只记录轨道与控件的几何和时间数据。字体、光带和粒子分布为观测近似。录屏、桌面会话、测试配置和凭据不进入安装包。

- **画面**。普通卡片 254 × 96 CSS 像素，Ultra 增高 24 像素。旋钮直径 28 像素，滑轨高 24 像素。原生团队协作行另占 32 像素。录屏不包含的 Off 和实际强度标注已保留。
- **交互**。分别在 DSH 0.3.0-rc.5 和 0.4.0-rc.1 的独立 Web 实例使用 Chrome 159 验证。1440 × 900 和 1280 × 720 桌面窗口，768 × 1024 平板，390 × 844、320 × 568 和 568 × 320 手机窗口。使用浏览器触控模拟，未在实体移动设备运行。检查了鼠标、触摸、方向键、Home、End、Tab、Esc、重置、列表选择和减少动态效果。设备像素比包含 1、1.25、1.5。小窗口另测文字放大 200%。
- **修复后复测**。窄屏原先会把卡片推到视口顶部，切档后触摸可能落在原生行。调整了锚点和点击时机。两个版本各六种窗口展开 Ultra 时轨道纵向位移均为 0，未出现横向页面滚动。开启设置不再提交拖动，越过按钮划走不会启动 Goal。填充与旋钮共用位移，切回 Ultra 时不再留出空隙。
- **会话**。用 Electron 44.11.5 开发模式加载本机 0.3.0-rc.5 的未修改桌面应用，单独指定用户目录和模型地址。实测点击与长按、原生目标指令、重置、切换模型、键盘和设置。普通消息经本机模拟模型流式回复，第二轮途中停止，第三轮带前文续聊。开发模式中出现宿主更新状态查询缺少处理器的日志。未替换用户安装目录或使用真实账号付费推理。
- **自动检查**。核心检查 608 项。两个版本各 3 项原生接口测试和 11 项浏览器测试。另有 6 项 ASAR 读取测试。模拟编辑器覆盖等待中更改草稿、关闭菜单、取消指针、跨会话返回、重复选择和超时回滚。

在 Windows 150% 缩放下，收起按钮的原生文字仍占行高，导致 Persistent 比模型名高约 4 个物理像素。修复后原生标签与显示档位共用 20 CSS 像素行高。测试同时检查文字高度、位置和实际显示值。

以下为旧版验证记录。

# 0.2.2-rc.1 的菜单空间限制已适配（2026-11-12）

本机 Desktop 和官方模型菜单均确认是 `0.2.2-rc.1`。原有模型选择接口和四档 effort 无需更换。发现新版定位器会提供可用宽高，但插件的两条强制样式覆盖了它；现已直接修改这两条样式，由宿主继续负责定位。

在原有搜索场景加入 260×180px 可用区域时，修复前检查失败，修复后列表服从该上限。全部 6 个浏览器场景通过（无跳过），原有 626 项核心断言全部通过；新版菜单／目录／输入区接口的 3 项检查全部通过。现有七档映射、圆形旋钮和星尘参数未变。

官方 CLI 已在独立测试 profile 中安装当前本地源码，成功注册插件并解析配置；所装客户端与源码逐字节哈希一致。真实 Desktop profile 和消息未改动；本轮没有进行真实对话或桌面手感验收。本节保留发布前验收范围，历史版本记录保留原意。

English: two existing CSS limits now honor the native rc.1 available-space constraints. Existing 626 core assertions, six browser scenarios and three installed-package contracts pass. The official CLI installs/resolves the current source in a fresh test profile. Real Desktop conversations were not exercised.

附录：原始安装回执位于忽略目录 `.work/native-home/public-runs/0a721b2d-bf24-413c-a23d-3884d0970503/public-install-results.json`；浏览器检查截图位于 `.work/browser-layouts` 和 `.work/model-search-narrow.png`。安装包分析使用项目现有读取器，未使用未连接的 REA 服务，也不声称具有 REA Evidence。

# 1.2.2 发行准备验证（2026-11-02）

本次发行复用已合并 PR #1 的 UI／会话隔离修复，运行时代码与 `64adbc6` 一致，仅更新版本、发行说明及发布分支约束。历史 Unreleased 记录保留其当时含义。

- 发布在独立 worktree 的 `release/1.2.2-publish` 功能分支中进行；发布器只推送当前分支和版本 tag，拒绝 main／detached HEAD，不使用 force。
- 本地重跑核心 626 项、发布模拟 17 项、发行包消费及 ZIP 4 项；结果以本次命令输出与 PR CI 为准。模型对话验证范围仍为下方明确标注的既往版本。
- GitHub 与 npm 发布完成后，另从公开地址下载工件并核对 SHA-256；未完成的外部步骤不计为通过。

English: release 1.2.2 retains the reviewed runtime bytes. Publishing uses a feature worktree and pushes only that branch and the version tag. Historical validation records retain their original scope; public download verification follows publication.

# Unreleased UI／DSH rc3 适配验证（2026-10-24）

当前开发分支在已有审查修复上精修两个弹窗；包版本仍为 1.2.1，npm 和既有 tag 未被替换。

- 本机只读核对：DSH Desktop、官方 model-selection 与 DeepSeek provider 均为 `0.2.1-rc.3`。原生菜单／目录契约 **3 项通过**，确认根菜单两行、ARIA 关联、模型列表与搜索入口、busy／generation 防护、四个真实 effort ID 和默认值委托仍成立。
- 浏览器 fixture 从实际安装包的 CSS Modules 导出中解析类名，使用 rc3 原生样式，不再硬编码 rc2 哈希。搜索能力同时检查类导出与原生 searchbox 源码契约；早期包不提供时基本 fixture 仍能启动，专属搜索场景明确跳过。Provider 分组与搜索输入仍为测试替身，没有宣称复现 primitives 内部 DOM。
- Chromium + React **6 个场景通过，0 失败、0 跳过**：原有七档／映射别名／双会话隔离／指针捕获／提示清理保持；新增大于四模型时的搜索、空结果保留菜单装饰、返回列表、键盘选择、右侧选中标记及窄窗口布局。浅深色、320／1280 CSS px、DPR 1／1.25／1.5 矩阵继续通过。
- 核心回归 **626 项通过、0 失败**。滑块运动、Ultra 平滑渐变与 1.8 倍闪电速度参数没有修改。仅调整两面板局部 CSS；没有新增会话／消息／请求代码。
- 在独立临时 `DSH_HOME` 中，**rc3 官方 Desktop CLI 实际完成当前本地目录安装与 `--dump-config` 解析**；依赖和 bundle 注册正确，所装客户端 SHA-256 与源码一致。没有向该 profile 复制账号凭据。原始回执保存在忽略的 `.work/native-home/public-runs/c25f5670-de11-48fc-be1b-ed00fe9c0906/public-install-results.json`。
- ASAR 解析 **6 项通过**；当前源码 tarball／目录／本地 Git 消费通过；发行资源包含新的开发预览总览。JavaScript 语法与 diff 空白检查通过。
- 预览由 `node test/capture-ui-refinement.mjs` 可复现，见 `preview/screenshots/rc3/overview.png`。测试矩阵截图输出到 `.work/browser-layouts`，不会覆盖历史发行截图。
- 本轮没有更新真实 Desktop profile、重启 DSH 或发送模型请求。真实发送／流式／停止／续聊的既往验收记录仍仅适用于下面明确记录的版本；本轮证据是静态契约、浏览器替身与隔离官方 CLI 安装，不将它们写成 rc3 真实对话验收。

English: the unreleased UI refinement passed 626 core assertions, six browser scenarios, three installed rc3 contracts and six bounded-ASAR tests. Dynamic CSS Module exports prevent stale hashes from invalidating the preview; optional search exports do not block basic fixtures on earlier builds. The official rc3 CLI installed the local source in a fresh isolated profile and resolved its bundle with matching client bytes. No real Desktop profile, credentials or conversation was changed. Preview screenshots come from a React fixture using native rc3 CSS, not the actual host component.

# Unreleased 审查修复验证（2026-10-24）

本节对应审查后的修复分支；未提升版本、创建 tag 或发布 npm。下面的既有 1.2.1／1.2.0 发行记录保持历史含义。

- `npm test`：**626 项通过，0 项失败**。新增同模型空能力表时 Medium／XHigh／Ultra 别名保留、真实 off-only 能力变化失效、永不返回的选择请求恢复、仅转发最后一个排队选择一次、迟到成功／拒绝隔离，以及 Promise 已完成但快照未确认时的独立 deadline 与同 native ID 新意图保护。模型切换会取消旧节流 timer，新操作获得完整的 120 ms 窗口。
- `npm run test:asar`：**6 项通过**。用很小的归档声明超大条目，分配守卫确认在大 Buffer 分配前拒绝；覆盖无效 size／offset、归档越界、截断头部／数据、短读、标准十进制字符串与数值偏移、pickle padding、空条目和原有 unavailable 错误。
- `npm run test:native`：**3 项通过**。新解析器成功读取本机官方 ASAR 中的模型选择客户端、CSS、包信息和 DeepSeek 能力定义；原生目录的 generation 防护契约保持成立。该防护不代表取消已发送的宿主操作。
- `npm run test:browser`：**5 个 Chromium + React 场景通过**。覆盖模型列表、七档与别名、双 composer 会话隔离、键鼠／触屏、捕获丢失和 Escape、闪电提示清理、浅深色与视口／缩放矩阵；fixture 没有向会话发送消息。
- `npm run test:install`：**27 项通过**。在隔离 fixture profile 中验证插件范围的回滚，保留后续其他依赖、bundle 顺序和 profile 元数据；保留无漂移时的原清单字节；兼容旧 state 文件；拒绝 reparse ancestry 与重复消费备份，失败时当前清单及链接不变。
- `npm run test:distribution`：**1 个集成测试通过**，覆盖实际 tarball、目录与本地 Git tag 消费，校验发行包入口与移除 RC semver 门槛。`npm run test:publish`：**17 项通过**；`npm run test:zip`：**4 项通过**。
- JavaScript 语法、`git diff --check` 通过。ASAR 修补完成一次独立的绕过／回归审阅，没有留下已确认的问题。
- 本轮没有安装到用户真实 Desktop profile，也没有发送真实模型请求；当前改动的对话隔离证据来自源码、原生契约和浏览器 fixture，既往真实对话记录见下文。
- 审查指出的 npm OIDC 受保护发布环境需要 GitHub／npm 外部配置，本分支未更改发布工作流或外部账号设置。

English: the unreleased branch passed 626 core assertions, 6 bounded-ASAR tests, 3 native contracts, 5 browser scenarios, 27 installer checks, distribution consumption, 17 publisher checks and 4 ZIP checks. Oversized malformed archives fail before entry allocation, while the installed official archive remains readable. No real Desktop profile or model conversation was changed.

## 已发布 1.2.1 的独立 npm 下载核对

2026-10-24 从官方 registry 实际执行 `npm pack dsh-codex-ui@1.2.1` 成功，包名／版本正确，26 个文件。tarball SHA-256 为 `47a6674dc53cc553726bd7bb71ea808826587b1d31c0a8382ea248cc8d0e4152`，与已发布 GitHub Release 原始工件一致；shasum 为 `621858a356bb085f774e6a2c20194043749f76ab`。此下载的是既有 1.2.1，尚不包含本节 Unreleased 修复。

# 1.2.1 验证记录（2026-10-23）

- 核心回归：**567 项通过，0 项失败**。新增不同指针的移动／按下／结束干扰、捕获丢失结算、重复结束、迟到事件、捕获失败后的窗口安全网，以及 Esc／关闭／卸载／模型切换／重置清理；起手首帧尚未生成时也保留新拖动目标。
- Chromium + React：**5 个场景通过**。使用浏览器真实 `setPointerCapture`／`releasePointerCapture` 验证捕获丢失提交一次；额外注入不同 ID 的事件验证隔离，验证焦点离开滑块后的 Esc 取消。保留原有模型列表、键盘／触屏、会话隔离、提示、布局和主题缩放矩阵测试。
- 本机 DSH 原生菜单契约：**3 个测试通过**；JavaScript 语法与 Git diff 空白检查通过。
- 此次验证运行在本机 Chromium 与隔离宿主 fixture，没有在 Windows 10 实机上重现原始偶发问题。以下 1.2.0 条目是既往发行记录。

# 1.2.0 验证记录

验证日期：2026-10-22（Asia/Shanghai）。独立发行包名：`dsh-codex-ui`。

- 上游基线：`d1bb67b20bc19d44be7d7694ffca92a6f2fcbe9b`（1.1.2）；保留 MIT 版权和许可原文。
- 本机 DSH：`0.2.1-rc.2`。只读核对官方 app.asar 的模型菜单、目录接口和全局 superellipse CSS，没有修改宿主程序文件。
- 客户端核心回归：**540 项通过，0 项失败**。覆盖七档显示到四个原生 ID 的映射、别名记忆、去重提交、重置竞态、超时回滚、会话隔离、连续相位和运动稳定性。Ultra 正常与快速模式的相位实际位移比为 1.8，速度不再被旧上限截断。
- 真实 Chromium + React 18：**4 个场景通过**。覆盖 native root/model 面板切换、七档键盘、触屏、双 composer 隔离、圆形几何、Ultra 渐显、开启时的文字提示、关闭和重开时的清理。提示动画期间原生模型行仍可点击；没有生成消息或额外的目录提交。
- 原生菜单契约：**3 个测试通过**。核对 aria-controls、root/model roles、模型 ID、pending/generation 防护、四个真实 effort ID 与默认值解析。
- Windows PowerShell 5.1 安装器：**20 项通过**。覆盖首次安装、实体目录和 junction 更新、重复安装、卸载、回滚、清单锁冲突恢复、旧版插件冲突拒绝。只有本插件目录和相关清单项可变更。
- 发布脚本模拟：**16 项通过**。包括 GitHub 和 npm 精确账号校验、干净工作树、已有版本/tag 保护、先测试后外部写入，以及发布失败中止。模拟通过不等于实际发布。
- ZIP：**4 项通过**。使用标准正斜杠 entry 路径；排除开发文件；入口可解析；客户端与源文件字节一致。
- 三来源隔离消费：实际 tgz、本地目录及从同一产物构造的固定 Git tag 安装通过。包内无运行时依赖或安装生命周期脚本。该 Git 来源为本地 Git URL，不代替公开 GitHub 下载验收。
- 官方 Desktop CLI：在隔离 DSH_HOME 的独立 profile 内，本地目录、tgz 和固定 Git 提交安装与 `--dump-config` 均已通过。依赖和 bundle 自动注册。早期沙箱 EPERM 后，获批的真实 Windows 环境重跑成功；未更改系统安全设置。
- 视觉：浅／深色、320／1280 CSS 像素宽度、DPR 1／1.25／1.5 的 12 张矩阵图，以及 100%／125%／150% 等效缩放检查通过。fixture 加载 DSH 的全局 `corner-shape:superellipse(1.5)`，旋钮和轨道显式覆盖为 round。
- 滑块运动：MOTION、MOTION_REDUCED、MOTION_FAST、motionStep、motionSettled、releaseIndexFor、detentTargetIndex、decayPointerSpeed 沿用原基线。仅改视觉能量和星尘相位速度。

## 本机 UI 和对话验证边界

Desktop profile 已备份并从旧的 `dsh-codex-effort-slider` 迁移到本发行目录。迁移前后比较，其他插件和 profile 配置值一致；未修改既有会话和用户草稿。

2026-10-21 使用 Windows MCP 在独立“DSH UI 插件验收测试”会话中，已观察到标准圆形旋钮、圆弧轨道、Max 蓝色／Ultra 紫色、闪电状态、重置默认 High，以及 Flash → Pro → Flash 的原生模型选择。普通消息返回 `DSH-UI-OK`，长回复完成到 `DSH-STREAM-1000`。这些是当时已加载客户端的实机结果。

2026-10-22 在上述独立测试会话中刷新加载最新客户端，并使用 Windows MCP 复验：Max 蓝色、Ultra 紫色、Off 灰色；圆形旋钮与轨道；开启闪电时显示“使用额度消耗更快”并自动恢复模型名称，关闭时不重播提示；High 蓝色区域开启闪电后出现灰色移动星尘；重置恢复 High；原生模型列表可打开，Esc 可返回并关闭。正常／快速速度比 1.8 由帧时钟测试定量确认，实机确认两种状态均持续显示星尘。

同日实际发送独立的 2000 行流式测试请求，观察到持续输出后点击原生停止按钮，回复在约 `DSH-STOP-TEST-1059` 处中断且显示“已停止”；随后发送续聊请求，正常返回 `DSH-RESUME-OK`，状态显示“已完成”，输入框恢复可发送。没有调用模型工具或操作用户文件。测试结束保持会话空闲、闪电关闭、默认 High。

这些结果确认已覆盖的发送、流式、停止、续聊和菜单流程可用，不代表对所有宿主功能作无回归保证。方向键、Home/End、触屏与窄屏／缩放矩阵由上述 Chromium 场景覆盖，未将其全部记为真实桌面人工验收。

## 远端发布和下载验证

2026-10-22 已完成公开发布：GitHub 仓库 [chadqian2012-sudo/dsh-codex-ui](https://github.com/chadqian2012-sudo/dsh-codex-ui)，tag `v1.2.0` 指向 `6529a27d0e02abdfe1c815177da7c07d6a3558ff`，GitHub Release 和 npm `dsh-codex-ui@1.2.0` 均可用。npm shasum 为 `3f12d770adea4240e04b9f59a8057cdde791fd19`；registry integrity 为 `sha512-qvDKpRx0p4RnAHPLzvQy/u0ydt9zt2HqRjraTdIYNMoTSUkidZhKgotijHU0VND1UUwZXCr+6M/OSx95B02ywg==`。CI Windows/Linux 均成功：[GitHub Actions run 39778359166](https://github.com/chadqian2012-sudo/dsh-codex-ui/actions/runs/39778359166)。

官方 DSH CLI 在全新隔离 DSH_HOME/profile 中完成了公开来源安装验收：`dsh-codex-ui@1.2.0`、固定 Git URL `git+https://github.com/chadqian2012-sudo/dsh-codex-ui.git#v1.2.0`、本地发行目录、裸 Git URL `https://github.com/chadqian2012-sudo/dsh-codex-ui.git#v1.2.0` 和无版本号 npm 名称 `dsh-codex-ui`。所有来源均通过依赖和 bundle 注册、`--dump-config` 解析；已安装 `lib/client.js` SHA256 与发行源码相同，为 `2aaba8634bd27910566d9c02038c4695379136af7e209b2ed1df2373d47ecb05`。回执：`.work/native-home/public-runs/a05268af-cd90-46a8-936c-7a911f257ef3/public-install-results.json` 和 `.work/native-home/public-runs/341f4974-0b47-442b-8eeb-4579da946bdb/public-install-results.json`。

桌面 Git URL 验收补充：在全新隔离 Desktop profile 的原生“安装第三方插件”弹窗中，使用完整 `https://github.com/chadqian2012-sudo/dsh-codex-ui.git#v1.2.0` 地址和 npm 官方源。用户完成安装后，只读检查依赖记录为 `github:chadqian2012-sudo/dsh-codex-ui#v1.2.0`，包名／版本为 `dsh-codex-ui@1.2.0`，bundle 已注册，客户端 SHA256 与上述发行源码一致；安装后也观察到新的圆形滑块界面。本机回执为 `.work/gui-git-install-result.json`。

桌面 npm 验收补充：首次在已有 Git 插件的 profile 中尝试时，用户反馈“提示插件已经安装”。这是同名插件保护，该次没有完成 npm 重新下载，不能当作 npm 下载通过。随后用户另行明确确认“我用 npm 包名下载好了”，并要求停止继续验收；据此记录为用户确认 npm 包名下载完成。该次桌面操作的安装来源、文件和加载状态未独立复核，不将其写为代理自动化验收通过。公开 npm 包的实际下载、安装、bundle 注册、配置解析和哈希核对已由上面的独立官方 CLI 测试完成。

本地目录的原生弹窗操作未逐项重复验收，官方 CLI 的本地目录安装已通过。此前本地构造的 tgz／Git 验收仍保留为本地测试记录，不作为公开远端来源验收的替代。

预览截图来自隔离 React/DSH 样式 fixture，模型名为测试数据。总览为 `preview/screenshots/v1.2.0/overview.png`。
