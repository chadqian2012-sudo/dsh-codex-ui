/**
 * Decorate the active composer's native model and effort rows.
 * Keep host menu items and keyboard handlers. Only an explicit Persistent
 * selection may put a Goal chip in an empty editor. Sending stays with DSH.
 */
window.__ModuleLoader__.load({
  id: "dsh-codex-ui",
  factory: function (require) {
    var module = { exports: {} };
    var exports = module.exports;

    var React = require("react");
    var ReactDOM = require("react-dom");

    var PACKAGE_ID = "dsh-codex-ui";
    /** 仍然注册一个（不可见的）插槽条目：它是**每会话**拿到 sessionId 与 ctx 的立足点。 */
    var SLOT_NAME = "conversation.input.right";
    var ENTRY_ID = "dsh-codex-ui";
    var ENTRY_ORDER = 40;
    // 官方模型菜单的前两行。附加选项继续由宿主渲染。
    var EFFORT_ROW_LABELS = ["推理等级", "Effort", "強度", "Esfuerzo", "Aufwand", "Усилие", "Рассуждения", "Esforço"];
    var MODEL_ROW_LABELS = ["模型", "Model", "モデル", "modelo", "Modèle", "Modell", "Модель", "Modelo"];
    /** 提交后等宿主真实回报的上限；超时回滚并提示，不继续假装已生效。 */
    var COMMIT_DEADLINE_MS = 10000;
    /** 目录解析失败时的退避重试序列（毫秒，累计约 9 秒）。 */
    var RETRY_DELAYS = [60, 240, 540, 960, 1500, 3000, 3000];
    var STYLE_MARKER = PACKAGE_ID;

    /* ── 尺寸与速率常量：**必须声明在 CSS 数组之前**，因为样式表要插值它们 ──
       （踩过一次：CSS 数组先于常量求值，样式里写进去的是 `height:undefinedpx`，
       真机上轨道会塌成 0 高。测试里对轨道高/旋钮直径的断言就是为这个加的。） */
    /** Codex 几何：旋钮比轨道高 4px，裁切只放在视觉层，不能裁切旋钮。 */
    var TRACK_HEIGHT = 24;
    var KNOB_SIZE = 28;
    /** 旋钮半径。圆心在两端各留出这个半径，圆圈才不会顶出轨道被菜单裁掉。 */
    var KNOB_RADIUS = KNOB_SIZE / 2;
    var STARFIELD_BOOST = 3.5;
    var REDUCED_MOTION_SLOWDOWN = 2.6;

    /* ════════════════════════════ 样式 ════════════════════════════ */

    var CSS = [
      /* 只装饰由本会话 aria-controls 确认的两个原生面板；原生定位和事件保持原样。 */
      "button[aria-haspopup='menu']:has(> [data-ces-caption]){border-radius:999px!important;corner-shape:round!important}",
      "button[aria-haspopup='menu'][aria-expanded='true']:has(> [data-ces-caption]){background:rgba(128,128,128,.14)!important}",
      // Keep the hidden native text out of the line box. Only the alias sets its height.
      "button[aria-haspopup='menu'] > [data-ces-caption]{display:var(--dsh-composer-model-text-display,block);font-size:0!important;line-height:0!important;color:#666!important}",
      "button[aria-haspopup='menu'] > [data-ces-caption]::after{display:block;content:attr(data-ces-caption);font-size:13px;line-height:20px}",
      "button[aria-haspopup='menu'] > [data-ces-caption='Ultra']{color:#7638ce!important}",
      "button[aria-haspopup='menu'] > [data-ces-caption='Persistent']{color:#7847a0!important}",
      "body[data-ds-dark-theme] button[aria-haspopup='menu'] > [data-ces-caption]{color:#bdbdbd!important}",
      "body[data-ds-dark-theme] button[aria-haspopup='menu'] > [data-ces-caption='Ultra']{color:#bf96ff!important}",
      "body[data-ds-dark-theme] button[aria-haspopup='menu'] > [data-ces-caption='Persistent']{color:#d3b6fb!important}",
      "button[aria-haspopup='menu']:has(> [data-ces-fast])::before{content:'';display:var(--dsh-composer-model-text-display,block);width:12px;height:13px;flex:none;background:currentColor;clip-path:polygon(56% 1%,68% 1%,62% 35%,95% 35%,95% 44%,39% 99%,28% 99%,36% 65%,5% 65%,5% 55%)}",
      "[data-ces-menu]{--ces-ink:#242424;--ces-muted:#696969;--ces-blue:#185bb8;--ces-purple:#7638ce;--ces-plum:#7847a0;--ces-hover:rgba(127,127,127,.10);--ces-track:#e6e6e6;--ces-accent:#4084f2;--ces-surface:#ffffff;box-sizing:border-box!important;width:254px!important;min-width:0!important;max-width:min(calc(100vw - 24px),var(--dsh-anchored-max-width,100vw))!important;background:var(--ces-surface)!important;color:var(--ces-ink);border:1px solid rgba(0,0,0,.09)!important;border-radius:16px!important;corner-shape:round!important;box-shadow:0 6px 22px #00000010,0 1px 4px #00000007!important;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','Microsoft YaHei UI',sans-serif}",
      "body[data-ds-dark-theme] [data-ces-menu]{--ces-surface:#252525;--ces-ink:#ededed;--ces-muted:#bfbfbf;--ces-hover:#ffffff14;--ces-track:#3c3c3c;--ces-blue:#badbff;--ces-purple:#ae75ff;--ces-plum:#d3b6fb;border-color:#ffffff0d!important;box-shadow:0 6px 24px #0003!important}",
      "@container(max-width:420px){button[aria-haspopup='menu']:has(> [data-ces-caption]){max-width:54cqw;gap:3px;padding-inline:5px 3px;font-size:12px}button[aria-haspopup='menu'] > [data-ces-caption]{flex:none!important}button[aria-haspopup='menu'] > [data-ces-caption]::after{font-size:12px}}",
      "body[data-ds-dark-theme] [data-ces-menu='root'] .ces-cost{color:#aaa}",
      "body[data-ds-dark-theme] [data-ces-menu='root'] .ces-reset{color:#999}",
      "body[data-ds-dark-theme] [data-ces-menu='root'] [data-ces-row='model']{color:#d3d3d3!important}",
      "body[data-ds-dark-theme] .ces-header:has([data-tone='ultra']) .ces-status[aria-pressed='true']{color:#9562f6}",
      "body[data-ds-dark-theme] .ces-header:has([data-tone='persistent']) .ces-status[aria-pressed='true']{color:#b798f0}",
      "@media(prefers-reduced-motion:no-preference){[data-ces-menu='root']{animation:ces-reveal .09s ease-out}}",
      "@keyframes ces-reveal{from{opacity:0}to{opacity:1}}",
      "@supports (position-area:top span-all){@media(max-width:400px){[data-ces-menu][data-model-menu][style*='--dsh-model-anchor']{position-area:top span-all;justify-self:center;margin-inline:12px;position-try-fallbacks:flip-block,--dsh-model-viewport}}}",
      "[data-ces-menu][data-menu-material] > div[aria-hidden='true']:first-child{background:transparent!important;backdrop-filter:none!important}",
      "[data-ces-menu='root'] [data-model-menu-pane='agent-team']{height:32px!important;padding:0 4px!important;border-radius:9px!important}",
      "[data-ces-menu='root'] [data-model-menu-pane='agent-team'] > span{font-size:12px!important;font-weight:400!important}[data-ces-menu] [data-model-menu-pane=agent-team] > span+span{color:var(--ces-muted)!important}",
      "[data-ces-menu='root']{display:flex!important;flex-direction:column!important;padding:0 11px!important;gap:0!important;max-height:min(calc(100dvh - 24px),var(--dsh-anchored-max-height,100dvh))!important;overflow:auto!important;overscroll-behavior:contain}",
      "[data-ces-menu='root'] [data-ces-native='root-list']{display:contents!important}",
      "[data-ces-menu='root'] [data-ces-row='effort']{order:-2;flex:none!important;width:100%!important;min-height:0!important;line-height:20px!important;height:calc(2.5lh + 9px)!important;padding:0!important;margin:0!important;border:0!important;background:transparent!important;box-shadow:none!important;transition:height .24s cubic-bezier(.2,.8,.2,1)}",
      "[data-ces-menu='root']:has([data-ultra='1']) [data-ces-row='effort']{height:calc(3.5lh + 13px)!important}",
      "[data-ces-menu='root'] [data-ces-row='model']{position:absolute!important;top:1.5lh!important;left:25px!important;right:25px!important;width:calc(100% - 50px)!important;min-width:0!important;height:calc(1lh + 3px)!important;min-height:0!important;padding:0!important;margin:0!important;display:flex!important;align-items:center!important;justify-content:center!important;gap:2px!important;border:0!important;background:transparent!important;border-radius:7px!important;color:var(--ces-muted)!important;font:400 12px/18px 'Segoe UI','Microsoft YaHei UI',sans-serif!important;z-index:2}",
      "[data-ces-menu='root'] [data-ces-row='model']:hover{color:var(--ces-ink)!important}",
      "[data-ces-menu='root'] [data-ces-native='label'],[data-ces-menu='root'] [data-ces-row='effort'] [data-ces-native]{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip-path:inset(50%)!important;white-space:nowrap!important}",
      "[data-ces-menu='root'] [data-ces-row='model'] [data-ces-native='value']{flex:0 1 auto!important;min-width:0!important;max-width:100%!important;font:inherit!important;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:inherit!important}",
      "[data-ces-row='model'] [data-model-id]{font:inherit!important;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      "[data-ces-row='model'] [data-ces-native='value'] span{font-size:inherit;line-height:inherit}",
      "[data-ces-menu='root'] [data-ces-row='model'] > [data-ces-native]{transition:opacity .16s ease}",
      "[data-ces-menu='root'] [data-ces-row='model']:has([data-ces-notice]:not([data-ces-notice='idle'])) > [data-ces-native]{opacity:0}",
      "[data-ces-part='model-notice-host']{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none}",
      ".ces-model-notice,.ces-cost{font:400 12px/18px 'Segoe UI','Microsoft YaHei UI',sans-serif;white-space:nowrap;color:var(--ces-muted);opacity:0;transition:opacity .15s ease;pointer-events:none}",
      ".ces-model-notice[data-ces-notice='show-hint']{opacity:1}",
      ".ces-cost{position:absolute;display:block;top:calc(2.5lh + 3px);left:0;right:0;text-align:center}",
      "[data-ces-menu='root']:has([data-ultra='1']) .ces-cost{opacity:1;transition-delay:.1s}",
      "[data-ces-menu='root'] [data-ces-row='model'] [data-ces-native='chevron']{width:10px!important;height:10px!important;flex:0 0 10px!important;margin:0!important;color:inherit}",
      "[data-ces-menu='root'] [data-ces-part='host']{order:-1;flex:none;min-width:0;padding-bottom:11px}",
      "[data-ces-menu='root'] [data-ces-part='header-host']{position:absolute;left:3px;right:5px;top:6px;height:28px;pointer-events:none;z-index:3}",
      ".ces-header{position:relative;width:100%;height:28px;font-family:inherit;pointer-events:none}",
      ".ces-level{display:block;margin:0 auto;width:fit-content;max-width:calc(100% - 58px);text-align:center;font-size:14px;font-weight:600;line-height:28px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--ces-blue);transition:color .14s}",
      ".ces-level[data-tone='off']{color:var(--ces-muted)}.ces-level[data-tone='ultra']{color:var(--ces-purple)}.ces-level[data-tone='persistent']{color:var(--ces-plum)}",
      ".ces-level__actual{font-size:11px;font-weight:400}",
      ".ces-status,.ces-reset{position:absolute;top:0;display:flex;align-items:center;justify-content:center;width:27px;height:27px;box-sizing:border-box;color:var(--ces-muted);pointer-events:auto;border:0;background:transparent;border-radius:8px;corner-shape:round;padding:0;cursor:pointer;transition:color .16s,background .16s}",
      ".ces-status{left:0}.ces-reset{right:0}.ces-status svg,.ces-reset svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.55;stroke-linecap:round;stroke-linejoin:round}",
      ".ces-status[aria-pressed='true']{color:var(--ces-plum)}.ces-header:has([data-tone='ultra']) .ces-status[aria-pressed='true']{color:var(--ces-purple)}.ces-status[aria-pressed='true'] svg{fill:currentColor}",
      ".ces-status:hover,.ces-reset:not(:disabled):hover{background:var(--ces-hover)}.ces-reset:disabled{opacity:.4;cursor:default}",
      ".ces-status:focus-visible,.ces-reset:focus-visible,.ces-infinity:focus-visible,[data-ces-menu='root'] [data-ces-row='effort']:focus-visible{outline:2px solid var(--ces-accent);outline-offset:1px}",
      "[data-ces-menu='models']{width:288px!important;border-radius:16px!important;corner-shape:round!important;padding:6px!important;overflow:hidden!important;max-height:min(calc(100vh - 24px),var(--dsh-anchored-max-height,100vh))!important}",
      "[data-ces-menu='models']::before{content:attr(data-ces-title);display:block;flex:none;padding:4px 9px 6px;font-size:13px;line-height:20px;color:var(--ces-muted)}",
      "[data-ces-menu='models'] [role='menu']{min-width:0!important;min-height:0!important;flex:1 1 auto;max-height:calc(100vh - 100px);overflow-y:auto;overscroll-behavior:contain}",
      "[data-ces-menu='models'] [role='searchbox']{box-sizing:border-box;max-width:100%;border-radius:12px!important;corner-shape:round!important;font-size:14px;line-height:20px;color:var(--ces-ink)}[data-ces-menu='models'] [role='searchbox'] input{font:inherit;color:inherit;min-width:0}[data-ces-menu='models'] input::placeholder{color:var(--ces-muted)}[data-ces-menu='models'] [role='searchbox']:focus-visible{outline:2px solid var(--dsw-focus-ring-color,#4d7ff7);outline-offset:-2px}",
      "[data-ces-menu='models'] [role='menuitemradio']{box-sizing:border-box!important;display:flex!important;align-items:center!important;width:100%!important;min-height:32px!important;padding:5px 9px!important;border:0!important;border-radius:999px!important;corner-shape:round!important;gap:7px!important;background:transparent!important;color:var(--dsw-alias-label-primary,#303033)!important;font-size:13px!important;line-height:20px!important}",
      "[data-ces-menu='models'] [role='menuitemradio']:hover:not(:disabled),[data-ces-menu='models'] [role='menuitemradio']:focus-visible:not(:disabled),[data-ces-menu='models'] [role='menuitemradio'][data-highlighted]:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,var(--dsw-alias-interactive-hover,rgba(127,127,127,.08)))!important}",
      "[data-ces-menu='models'] [role='menuitemradio'] > :first-child{flex:1;min-width:0}[data-ces-menu='models'] [role='menuitemradio'] > :first-child > span{font-size:inherit;line-height:inherit}",
      "[data-ces-menu='models'] [role='menuitemradio']:disabled{opacity:.45;cursor:default}[data-ces-menu='models'] [role='menuitemradio']:focus-visible{outline:2px solid var(--dsw-focus-ring-color,#4d7ff7);outline-offset:-2px}",
      "[data-ces-menu='root'] [data-ces-row='model']:focus-visible{outline:2px solid var(--dsw-focus-ring-color,#4d7ff7);outline-offset:2px}",
      "[data-ces-menu='models'] [role='menuitemradio'] [data-provider-id]{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      "[data-ces-menu='models'] [data-ces-native='heading']{padding:4px 10px!important;font-size:13px!important;line-height:20px!important;color:var(--ces-muted)!important}",
      "body[data-ds-dark-theme] [data-ces-menu='models'] [role='menuitemradio']{color:var(--ces-ink)!important}",
      ".ces-inline{box-sizing:border-box;width:100%;min-width:0}",
      ".ces-rail{display:flex;align-items:center;gap:6px;height:" + TRACK_HEIGHT + "px;position:relative;isolation:isolate;touch-action:none;user-select:none;-webkit-user-select:none}",
      ".ces-track{contain:layout style;position:relative;box-sizing:border-box;flex:1 1 auto;min-width:0;height:" + TRACK_HEIGHT + "px;margin:0;border-radius:999px!important;corner-shape:round!important;background:var(--ces-track);cursor:pointer;touch-action:none}",
      ".ces-track:focus-visible{outline:2px solid var(--ces-accent);outline-offset:2px}",
      ".ces-visuals,.ces-motion{position:absolute;inset:0;pointer-events:none}",
      ".ces-motion{z-index:2;will-change:transform}",
      ".ces-inline[data-join] :is(.ces-motion,.ces-visuals){transition:transform .14s cubic-bezier(.2,.8,.3,1),clip-path .14s cubic-bezier(.2,.8,.3,1)}",
      ".ces-fill,.ces-energy,.ces-stars{position:absolute;inset:0 -20px 0 0;overflow:hidden;pointer-events:none}",

      ".ces-fill{background:var(--ces-accent)}",
      ".ces-inline[data-off='1'] .ces-fill{background:var(--ces-track)}",
      ".ces-energy{opacity:var(--ces-energy,0);background:linear-gradient(108deg,#3040c9,#7140d9 52%,#843ce9)}",
      ".ces-energy__sweep{position:absolute;inset:-100% -50%;animation:ces-nebula 9s cubic-bezier(.42,0,.58,1) infinite;will-change:transform;background:radial-gradient(ellipse 22% 76% at 50% 55%,#bb91fe,#a46bfbbe 41%,transparent 100%),radial-gradient(ellipse 23% 98% at 37% 41%,#a1aaff,transparent),radial-gradient(ellipse 22% 77% at 70% 49%,#6c2ed9,transparent)}",
      ".ces-energy__sweep::after{position:absolute;inset:0;content:'';background:radial-gradient(ellipse 24% 85% at 50% 50%,#865fbc,#69449b 50%,transparent),radial-gradient(ellipse 20% 140% at 71% 42%,#260852,transparent),linear-gradient(114deg,#714f92,#492774 56%,#624080);opacity:0;transition:opacity .18s ease-in-out}",
      ".ces-inline[data-energy='0'] .ces-energy__sweep{animation-play-state:paused;will-change:auto}",
      ".ces-inline[data-persistent='1'] .ces-energy__sweep::after{opacity:1}",
      "@keyframes ces-nebula{0%,100%{transform:translate3d(9%,8%,0)}22%{transform:translate3d(4%,-8%,0)}56%{transform:translate3d(-17%,7%,0)}78%{transform:translate3d(-3%,-13%,0)}}",
      ".ces-stars{contain:strict;opacity:var(--ces-energy,0);isolation:isolate}",
      ".ces-stars[data-field='dust']{opacity:.64}",
      ".ces-stars canvas{display:block;width:100%;height:100%}",
      ".ces-tick{position:absolute;top:50%;width:4px;height:4px;margin:-2px;border-radius:50%;corner-shape:round!important;background:#80808080;pointer-events:none}",
      ".ces-tick[data-on='1']{background:#ffffff66}",
      ".ces-inline[data-energy='1'] .ces-tick{opacity:calc(1 - var(--ces-energy))}",
      ".ces-knob,.ces-infinity{box-sizing:border-box!important;flex:0 0 auto;padding:0!important;width:28px!important;height:28px!important;border-radius:50%!important;corner-shape:round!important;background:#fff;box-shadow:0 1px 3px #0002,0 0 0 1px #0000000a;transition:transform .16s cubic-bezier(.25,.85,.3,1.18),box-shadow .15s;z-index:2}",
      ".ces-knob{position:absolute;left:0;top:50%;margin:-14px;pointer-events:none}",
      ".ces-inline[data-drag='1'] .ces-knob{transform:scale(1.13)}",
      ".ces-infinity{display:grid;place-items:center;border:0!important;position:relative;color:#777;cursor:pointer;touch-action:none}",
      ".ces-infinity svg{width:16px;height:16px;stroke:currentColor;stroke-width:1.65;fill:none;pointer-events:none;transition:color .14s ease}",
      ".ces-infinity[aria-pressed='true']{color:#704596}",
      "@media(hover:hover){.ces-infinity[aria-pressed='false']:hover{transform:scale(1.035)}}.ces-infinity:active{transform:scale(1.1)}",
      ".ces-infinity::after{content:attr(aria-label);position:absolute;bottom:calc(100% + 4px);right:-9px;border-radius:999px;corner-shape:round;background:var(--ces-surface);color:var(--ces-ink);border:1px solid #8882;box-shadow:0 2px 8px #0001;font:500 12px/18px 'Segoe UI',sans-serif;padding:4px 8px;opacity:0;pointer-events:none;transition:opacity .12s}",
      "body[data-ds-dark-theme] .ces-infinity::after{background:#1d1d1f;color:#fff}",
      ".ces-inline[data-ultra='1'] .ces-infinity::after{bottom:calc(100% + 1px)}",
      "@media(hover:hover){.ces-inline[data-drag='0'] .ces-infinity[aria-pressed='false']:hover::after{opacity:1;transition-delay:.4s}}",
      ".ces-inline[data-link] .ces-knob,.ces-inline[data-link] .ces-infinity,.ces-inline[data-persistent='1'] .ces-knob{box-shadow:none}",
      ".ces-inline[data-link] .ces-infinity{color:#704596}",
      ".ces-inline[data-link] .ces-knob::after{content:'';position:absolute;top:1px;left:14px;width:18px;height:26px;background:#fff;clip-path:path('M0 0 C7 0 9 3 18 1 L18 25 C9 23 7 26 0 26 Z');animation:ces-merge .14s ease-out}",
      "@keyframes ces-merge{from{transform:scale(1.45,.5)}to{transform:scale(1)}}",
      ".ces-inline[data-persistent='1'] .ces-knob{transform:none}",
      ".ces-level[data-hold='1']{background:linear-gradient(to right,var(--ces-plum) 50%,var(--ces-muted) 50%) 100% 0/200% 100% no-repeat;color:transparent;background-clip:text;animation:ces-hold .95s linear forwards}",
      "@keyframes ces-hold{to{background-position:0 0}}",
      ".ces-error{margin-top:8px;font-size:12px;line-height:17px;white-space:normal;overflow-wrap:anywhere;color:var(--dsw-alias-state-error-primary,#c84543)}",
      "@media(prefers-reduced-motion:reduce){[data-ces-menu='root'] *,[data-ces-menu='root'] ::after{transition:none!important}.ces-energy__sweep{animation:none}.ces-inline[data-link] .ces-knob::after{animation:none}.ces-level[data-hold='1']{animation:none;color:var(--ces-plum)}}",
      /* 设置面板（挂在 body 上，样式必须是全局的） */
      ".ces-set{position:fixed;z-index:2147483000;min-width:252px;max-width:min(340px,calc(100vw - 16px));max-height:calc(100dvh - 16px);overflow:auto;padding:12px 14px;border-radius:16px;corner-shape:round;box-sizing:border-box;background:var(--dsw-alias-bg-base,#fff);color:var(--dsw-alias-label-pri,#1b1c20);border:1px solid rgba(127,127,127,.28);box-shadow:0 12px 32px rgba(0,0,0,.24);font:13px/1.5 system-ui,-apple-system,'Segoe UI',sans-serif}",
      ".ces-set__title{font-weight:600;margin:0 0 6px 0}",
      ".ces-set__row{font-size:12px;opacity:.72;margin-bottom:8px}",
      ".ces-set__group{display:flex;flex-direction:column;gap:6px;margin-bottom:10px}",
      ".ces-set__group label{display:flex;gap:6px;align-items:center;cursor:pointer}",
      ".ces-set__actions{display:flex;justify-content:space-between;gap:8px}",
      ".ces-set button{cursor:pointer;font:inherit;color:inherit;padding:4px 10px;border-radius:6px;border:1px solid rgba(127,127,127,.35);background:transparent}",
      ".ces-set button:hover{background:rgba(127,127,127,.14)}",
      "body[data-ds-dark-theme] .ces-set{background:var(--dsw-alias-bg-base,#24262c);color:var(--dsw-alias-label-pri,#e8e9ec)}",
      /* 「已到达档位的刻度点」：dim = 与未到达同色；hidden = 隐藏 */
      ".ces-inline[data-reached-ticks='dim'] .ces-tick[data-on='1']{background:rgba(128,128,128,.30);background:color-mix(in srgb,var(--dsw-alias-label-primary,#0f1115) 26%,transparent)}",
      ".ces-inline[data-reached-ticks='hidden'] .ces-tick[data-on='1']{display:none}",
    ].join("\n");

    /** 把样式挂进文档。加载器会把它认领为「本插件产出的 style」（HMR 卸载时一并清理）。 */
    function installStyles() {
      try {
        if (typeof document === "undefined" || !document.head) return null;
        var existing = document.querySelector('style[data-plugin-css="' + STYLE_MARKER + '"]');
        if (existing) {
          if (existing.textContent !== CSS) existing.textContent = CSS;
          return existing;
        }
        var style = document.createElement("style");
        style.setAttribute("data-plugin-css", STYLE_MARKER);
        style.textContent = CSS;
        document.head.appendChild(style);
        return style;
      } catch (error) {
        /* 样式失败只影响观感，绝不影响功能 */
        return null;
      }
    }

    // Preferences and per-instance diagnostics.
    var __cesInstanceSeq = 0;
    // Shared preference key from the upstream slider.
    var SETTINGS_KEY = "dsh-codex-effort-slider.settings";
    var SETTINGS_EVENT = "dsh-codex-effort-slider:settings";
    var SETTINGS_VERSION = 3;

    var SETTINGS_SCHEMA = [
      {
        key: "motion",
        kind: "radio",
        group: "动画效果",
        label: "动画效果",
        default: "full",
        options: [
          { value: "fast", label: "快速动画" },
          { value: "quick", label: "简洁动画" },
          { value: "full", label: "完整动画" },
        ],
      },
      {
        key: "reachedTicks",
        kind: "radio",
        group: "已到达档位的刻度点",
        label: "刻度点",
        default: "highlight",
        options: [
          { value: "highlight", label: "亮白显示" },
          { value: "dim", label: "与未到达同色" },
          { value: "hidden", label: "隐藏" },
        ],
      },
    ];

    function schemaDefaults() {
      var schema = SETTINGS_SCHEMA;
      var out = {};
      for (var i = 0; i < schema.length; i += 1) {
        var item = schema[i];
        if (item.default !== undefined) { out[item.key] = item.default; continue; }
        if (item.kind === "radio") out[item.key] = item.options[0].value;
        else if (item.kind === "switch") out[item.key] = true;
        else if (item.kind === "range") out[item.key] = (item.scale || 1);
        else out[item.key] = null;
      }
      return out;
    }

    /** schema 驱动的校验：非法/缺失值回退默认，永远返回完整设置。 */
    function normalizeSettings(raw) {
      var schema = SETTINGS_SCHEMA;
      var out = schemaDefaults();
      var source = (raw && typeof raw === "object") ? raw : {};
      for (var i = 0; i < schema.length; i += 1) {
        var item = schema[i];
        var value = source[item.key];
        if (value === undefined) continue;
        if (item.kind === "radio") {
          for (var j = 0; j < item.options.length; j += 1) {
            if (item.options[j].value === value) { out[item.key] = value; break; }
          }
        } else if (item.kind === "switch") {
          if (typeof value === "boolean") out[item.key] = value;
        } else if (item.kind === "range") {
          var n = typeof value === "number" ? value : parseFloat(value);
          var scale = item.scale || 1;
          if (isFinite(n)) {
            var lo = item.min / scale, hi = item.max / scale;
            out[item.key] = n < lo ? lo : (n > hi ? hi : n);
          }
        }
      }
      return out;
    }

    var settingsCache = null;
    var settingsUiState = { panel: null, anchorEl: null };

    function readSettings() {
      if (settingsCache !== null) return settingsCache;
      var raw = null;
      try {
        if (typeof localStorage !== "undefined" && localStorage) raw = localStorage.getItem(SETTINGS_KEY);
      } catch (error) { /* 读不到用默认 */ }
      var parsed = null;
      try { parsed = raw ? JSON.parse(raw) : null; } catch (error) { parsed = null; }
      var expected = SETTINGS_VERSION;
      // 版本不符 → **不丢弃值**，只按当前 schema 规范化（保留仍合法的项）并盖上版本号。
      var out = normalizeSettings(parsed);
      out.v = expected;
      if (parsed && typeof parsed === "object" && parsed.v !== expected) {
        try {
          if (typeof localStorage !== "undefined" && localStorage) localStorage.setItem(SETTINGS_KEY, JSON.stringify(out));
        } catch (error) { /* 写盘失败也无妨：值已保住 */ }
      }
      settingsCache = out;
      return out;
    }

    function writeSettings(patch) {
      var cur = readSettings();
      var merged = {};
      for (var k in cur) if (Object.prototype.hasOwnProperty.call(cur, k)) merged[k] = cur[k];
      if (patch && typeof patch === "object") {
        for (var k2 in patch) if (Object.prototype.hasOwnProperty.call(patch, k2)) merged[k2] = patch[k2];
      }
      var next = normalizeSettings(merged);
      next.v = SETTINGS_VERSION;
      settingsCache = next;
      try {
        if (typeof localStorage !== "undefined" && localStorage) localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
      } catch (error) { /* 存不下只影响"下次还记不记得" */ }
      try {
        if (typeof window !== "undefined" && typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
          window.dispatchEvent(new CustomEvent(SETTINGS_EVENT));
        }
      } catch (error) { /* 广播失败无妨 */ }
      return next;
    }

    /** 当前动画模式：'quick' 简洁 / 'full' 完整 / 'fast' 快速（Codex 手感）。**与系统设置无关**。 */
    function motionMode() {
      var mode = readSettings().motion;
      return mode === "quick" || mode === "fast" ? mode : "full";
    }

    /** 当前模式对应的运动参数组（不读取任何系统偏好）。 */
    function motionParamsForMode() {
      var mode = motionMode();
      if (mode === "quick") return MOTION_REDUCED;
      if (mode === "fast") return MOTION_FAST;
      return MOTION;
    }

    /** 系统是否要求「减少动态效果」。 */
    function subscribeMotion(notify) {
      var query = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
      if (!query || !query.addEventListener) return noSubscription();
      query.addEventListener("change", notify);
      return function () { query.removeEventListener("change", notify); };
    }

    function systemReducedMotion() {
      try {
        return typeof window !== "undefined" && typeof window.matchMedia === "function" &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches === true;
      } catch (error) { return false; }
    }

    /* ───────────── 诊断记录（排查"松手抽搐"这类真机时序问题）───────────── *
     * 推理到极限时的办法：把每一帧的"显示值 / 已生效档位 / 草稿"记下来，
     * 复现后一键复制，就能直接看到**到底是哪一帧、哪个值跳了**。
     */
    var traceBuf = [];
    function tracePush(entry) {
      try {
        traceBuf.push(entry);
        if (traceBuf.length > 400) traceBuf.splice(0, traceBuf.length - 400);
      } catch (error) { /* 诊断失败绝不影响功能 */ }
    }
    function traceClear() {
      try { traceBuf.length = 0; } catch (error) { /* 忽略 */ }
    }
    /** 生成可直接粘贴的诊断文本：突出"单帧跳变"与"松手事件"。 */
    function dumpTrace() {
      try {
        var buf = traceBuf.slice();
        if (buf.length === 0) return "（还没有记录：请先在滑条上拖动/松手几次，再点这里）";
        var samples = buf.filter(function (e) { return e && e.k === "s"; });
        var jumps = [];
        for (var i = 1; i < samples.length; i += 1) {
          var d = Math.abs((samples[i].shown || 0) - (samples[i - 1].shown || 0));
          if (d > 0.02) jumps.push({ at: i, d: Math.round(d * 1000) / 10, from: samples[i - 1], to: samples[i] });
        }
        jumps.sort(function (a, b) { return b.d - a.d; });
        var lines = [];
        lines.push("=== 滑条诊断 " + new Date().toISOString() + " ===");
        lines.push("记录 " + buf.length + " 条（采样 " + samples.length + "）");
        lines.push("动画模式 = " + readSettings().motion + " ; 系统减少动态 = " + systemReducedMotion());
        lines.push("单帧跳变(>2%) 次数: " + jumps.length);
        for (var j = 0; j < Math.min(8, jumps.length); j += 1) {
          var x = jumps[j];
          lines.push("  跳 " + x.d + "%  " + JSON.stringify({ from: x.from, to: x.to }));
        }
        var rel = buf.filter(function (e) { return e && e.k === "release"; });
        lines.push("松手事件 " + rel.length + " 次，最后 3 次:");
        for (var r = Math.max(0, rel.length - 3); r < rel.length; r += 1) lines.push("  " + JSON.stringify(rel[r]));
        // 事件计数：一眼看出 endDrag / settle-clear / release 各发生了几次
        var evCounts = {};
        for (var ci = 0; ci < buf.length; ci += 1) { var kk = buf[ci] && buf[ci].k; if (kk) evCounts[kk] = (evCounts[kk] || 0) + 1; }
        lines.push("事件计数: " + JSON.stringify(evCounts));
        // 每个非采样事件的上下文（前 2 条 + 后 6 条）
        var marks = [];
        for (var mi = 0; mi < buf.length; mi += 1) { if (buf[mi] && buf[mi].k && buf[mi].k !== "s") marks.push(mi); }
        for (var mj = Math.max(0, marks.length - 5); mj < marks.length; mj += 1) {
          var mIdx = marks[mj];
          lines.push("=== 事件 " + JSON.stringify(buf[mIdx]));
          for (var mb = Math.max(0, mIdx - 2); mb < mIdx; mb += 1) lines.push("  前 " + JSON.stringify(buf[mb]));
          for (var ma = mIdx + 1; ma < Math.min(buf.length, mIdx + 7); ma += 1) lines.push("  后 " + JSON.stringify(buf[ma]));
        }
        lines.push("--- 最后 120 条原始记录 ---");
        var tail = buf.slice(-120);
        for (var k = 0; k < tail.length; k += 1) lines.push(JSON.stringify(tail[k]));
        return lines.join("\n");
      } catch (error) {
        return "诊断生成失败: " + String(error && error.message ? error.message : error);
      }
    }

    /* ───────────── 面板：全部由 SETTINGS_SCHEMA 生成 ───────────── */

    function renderKind(item, value, esc) {
      var key = item.key;
      if (item.kind === "radio") {
        var opts = "";
        for (var i = 0; i < item.options.length; i += 1) {
          var o = item.options[i];
          opts += '<label><input type="radio" name="ces-' + esc(key) + '" data-ces-key="' + esc(key) + '" value="' + esc(o.value) + '"' +
            (value === o.value ? " checked" : "") + '> ' + esc(o.label) + '</label>';
        }
        return '<div class="ces-set__group" role="radiogroup" aria-label="' + esc(item.group || item.label) + '">' +
          (item.group ? '<div class="ces-set__row">' + esc(item.group) + '</div>' : "") + opts + '</div>';
      }
      if (item.kind === "switch") {
        return '<div class="ces-set__group"><label><input type="checkbox" data-ces-key="' + esc(key) + '"' +
          (value === true ? " checked" : "") + '> ' + esc(item.label) + '</label></div>';
      }
      if (item.kind === "range") {
        var shown = Math.round((value || 0) * (item.scale || 1));
        return '<div class="ces-set__group"><label class="ces-set__range">' + esc(item.label) +
          ' <input type="range" data-ces-key="' + esc(key) + '" data-ces-scale="' + esc(item.scale || 1) + '"' +
          ' min="' + esc(item.min) + '" max="' + esc(item.max) + '" step="' + esc(item.step || 1) + '" value="' + esc(shown) + '">' +
          ' <span data-ces-val="' + esc(key) + '"></span></label></div>';
      }
      return "";   // 未知 kind：安静跳过（旧版本遇到新控件不崩）
    }

    function disposeSettingsPanel() {
      var panel = settingsUiState.panel;
      if (!panel) return;
      document.removeEventListener("pointerdown", dismissSettings, true);
      panel.remove();
      settingsUiState.panel = null;
      settingsUiState.anchorEl = null;
    }

    function dismissSettings(event) {
      if (!settingsUiState.panel.contains(event.target)) disposeSettingsPanel();
    }

    function buildSettingsPanel() {
      disposeSettingsPanel();   // 插件可能被加载多次：每次清掉旧面板再建，保证唯一且最新
      var esc = function (v) {
        return String(v === undefined || v === null ? "" : v)
          .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
      };
      var s = readSettings();
      var schema = SETTINGS_SCHEMA;
      var body = "";
      for (var i = 0; i < schema.length; i += 1) body += renderKind(schema[i], s[schema[i].key], esc);

      var panel = document.createElement("div");
      panel.className = "ces-set";
      panel.setAttribute("role", "dialog");
      panel.setAttribute("aria-label", "推理等级滑条 · 设置");
      panel.setAttribute("tabindex", "-1");
      panel.style.display = "none";
      panel.innerHTML =
        '<div class="ces-set__title">滑条设置</div>' +
        '<div class="ces-set__row" data-ces-system></div>' +
        body +
        '<div class="ces-set__actions">' +
        '<button type="button" data-ces-trace>复制诊断</button>' +
        '<button type="button" data-ces-reset>恢复默认</button>' +
        '<button type="button" data-ces-close>关闭</button>' +
        '</div>';

      // 事件完全由 data-ces-key 驱动：加新设置不用改这里；只监听 input（挂 change 会写两次）
      var applyFromInput = function (input) {
        var key = input.getAttribute("data-ces-key");
        if (!key) return;
        var schema = SETTINGS_SCHEMA;
        var item = null;
        for (var i = 0; i < schema.length; i += 1) if (schema[i].key === key) { item = schema[i]; break; }
        if (item === null) return;
        var patch = {};
        if (item.kind === "switch") patch[key] = input.checked === true;
        else if (item.kind === "range") patch[key] = parseFloat(input.value) / (item.scale || 1);
        else patch[key] = input.value;
        writeSettings(patch);
        syncSettingsPanel();   // 任何改动都刷新：让依赖联动立刻生效
      };
      panel.addEventListener("input", function (event) { applyFromInput(event.target); });
      panel.addEventListener("click", function (event) {
        var el = event.target;
        if (!el || typeof el.hasAttribute !== "function") return;
        if (el.hasAttribute("data-ces-trace")) {
          var txt = dumpTrace();
          var btn = el;
          try {
            if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(txt);
              btn.textContent = "已复制 ✓";
            } else {
              btn.textContent = "无法复制";
            }
          } catch (error) { btn.textContent = "无法复制"; }
          setTimeout(function () { btn.textContent = "复制诊断"; }, 1500);
        }
        if (el.hasAttribute("data-ces-reset")) { writeSettings(schemaDefaults()); syncSettingsPanel(); }
        if (el.hasAttribute("data-ces-close")) closeSettingsPanel();
      });
      panel.addEventListener("keydown", function (event) {
        if (event.key === "Escape") { event.preventDefault(); closeSettingsPanel(); }
      });
      document.addEventListener("pointerdown", dismissSettings, true);

      document.body.appendChild(panel);
      settingsUiState.panel = panel;
      return panel;
    }

    function syncSettingsPanel() {
      var panel = settingsUiState.panel;
      if (!panel) return;
      var s = readSettings();
      var schema = SETTINGS_SCHEMA;
      for (var i = 0; i < schema.length; i += 1) {
        var item = schema[i];
        var input = panel.querySelector('[data-ces-key="' + item.key + '"]');
        if (item.kind === "radio") {
          var radios = panel.querySelectorAll('[data-ces-key="' + item.key + '"]');
          for (var r = 0; r < radios.length; r += 1) radios[r].checked = (radios[r].value === s[item.key]);
        } else if (item.kind === "switch" && input) {
          input.checked = s[item.key] === true;
        } else if (item.kind === "range" && input) {
          var shown = String(Math.round((s[item.key] || 0) * (item.scale || 1)));
          if (input.value !== shown) input.value = shown;
          input.disabled = item.dependsOn ? (s[item.dependsOn] !== true) : false;
          var label = panel.querySelector('[data-ces-val="' + item.key + '"]');
          if (label) label.textContent = input.disabled ? "已关闭" : (shown + (item.unit || ""));
        }
      }
      var sys = panel.querySelector("[data-ces-system]");
      if (sys) sys.textContent = "系统减少动态效果时星尘静止，滑块手感保持所选模式";
    }

    function closeSettingsPanel() {
      var trigger = settingsUiState.anchorEl;
      disposeSettingsPanel();
      if (trigger && trigger.isConnected) trigger.focus();
    }

    function openSettingsPanel(rect, anchorEl) {
      try {
        if (typeof document === "undefined" || !document.body) return;
        var panel = buildSettingsPanel();
        syncSettingsPanel();
        panel.style.display = "block";
        settingsUiState.anchorEl = anchorEl || null;
        var width = panel.offsetWidth || 280;
        var height = panel.offsetHeight || 200;
        var x = rect ? rect.left : 40;
        var y = rect ? rect.bottom + 6 : 80;
        var maxX = (window.innerWidth || 1024) - width - 8;
        var maxY = (window.innerHeight || 768) - height - 8;
        panel.style.left = Math.max(8, Math.min(x, maxX)) + "px";
        panel.style.top = Math.max(8, Math.min(y, maxY)) + "px";
        try { panel.focus(); } catch (error) { /* 无所谓 */ }
      } catch (error) { /* 面板失败不影响滑条 */ }
    }

    /* ════════════════════════ 纯函数（可离线单测）════════════════════════ */

    var EMPTY_SNAPSHOT = Object.freeze({
      current: null,
      groups: [],
      failures: [],
      status: "idle",
      pending: null,
      error: null,
      retainedEffort: undefined,
    });

    /** 在目录快照里找到当前模型条目（groups[].models[]）。 */
    function modelOf(state) {
      var current = state && state.current;
      if (!current || typeof current.provider !== "string" || typeof current.model !== "string") return null;
      var groups = state && Array.isArray(state.groups) ? state.groups : [];
      for (var i = 0; i < groups.length; i += 1) {
        var group = groups[i];
        if (!group || group.id !== current.provider) continue;
        var models = Array.isArray(group.models) ? group.models : [];
        for (var j = 0; j < models.length; j += 1) {
          if (models[j] && models[j].id === current.model) return models[j];
        }
      }
      return null;
    }

    /** 当前模型真实可用的档位列表（官方 id + 官方显示名，按目录顺序）。 */
    function nativeLevelsOf(state) {
      var model = modelOf(state);
      var efforts = model && model.reasoning && Array.isArray(model.reasoning.efforts) ? model.reasoning.efforts : [];
      var out = [];
      for (var i = 0; i < efforts.length; i += 1) {
        var effort = efforts[i];
        if (!effort || typeof effort.id !== "string" || effort.id.length === 0) continue;
        out.push({
          id: effort.id,
          name: typeof effort.name === "string" && effort.name.length > 0 ? effort.name : effort.id,
        });
      }
      return out;
    }

    /** 只有完整且精确的四个 native 能力才展示七档 UI；提交仍使用每项的 native id。 */
    function levelsOf(state) {
      var native = nativeLevelsOf(state);
      var required = ["off", "low", "high", "max"];
      if (native.length !== required.length) return native;
      var byId = Object.create(null);
      for (var i = 0; i < native.length; i += 1) byId[String(native[i].id).toLowerCase()] = native[i];
      for (var r = 0; r < required.length; r += 1) if (!byId[required[r]]) return native;
      return [
        { id: byId.off.id, name: "Off", nativeName: byId.off.name, displayKey: "off" },
        { id: byId.low.id, name: "Light", nativeName: byId.low.name, displayKey: "low" },
        { id: byId.low.id, name: "Medium", nativeName: byId.low.name, displayKey: "medium" },
        { id: byId.high.id, name: "High", nativeName: byId.high.name, displayKey: "high" },
        { id: byId.high.id, name: "Extra High", nativeName: byId.high.name, displayKey: "xhigh" },
        { id: byId.max.id, name: "Max", nativeName: byId.max.name, displayKey: "max" },
        { id: byId.max.id, name: "Ultra", nativeName: byId.max.name, displayKey: "ultra" },
      ];
    }

    /**
     * 解析"本次渲染真正可用的档位列表"：
     *   活列表非空 → 更新缓存并返回它；
     *   活列表为空 → 若缓存属于同一模型（或身份未知），用缓存兜底；否则返回空。
     * 纯函数 + 显式传入缓存，便于单测（见 test/client.test.mjs 第 49 节）。
     */
    function resolveLevels(liveLevels, liveKey, cache) {
      if (liveLevels.length > 0) {
        cache.key = liveKey;
        cache.levels = liveLevels;
        return liveLevels;
      }
      var sameModel = liveKey === null || cache.key === null || liveKey === cache.key;
      if (cache.levels.length > 0 && sameModel) return cache.levels;
      return liveLevels;
    }

    /**
     * 当前**生效**的档位 id：显式设置优先；没设置过就是模型的默认档
     * （与官方 `syncInputs()` 的 `effort = intended.reasoningEffort ?? reasoning.defaultEffort` 同款）。
     */
    function effectiveEffortId(state) {
      var current = state && state.current;
      if (current && typeof current.reasoningEffort === "string" && current.reasoningEffort.length > 0) {
        return current.reasoningEffort;
      }
      var model = modelOf(state);
      var fallback = model && model.reasoning && model.reasoning.defaultEffort;
      return typeof fallback === "string" && fallback.length > 0 ? fallback : null;
    }

    function defaultEffortId(state) {
      var model = modelOf(state);
      var id = model && model.reasoning && model.reasoning.defaultEffort;
      return typeof id === "string" && indexOfLevel(levelsOf(state), id) >= 0 ? id : null;
    }

    function effectsEnabled(level) {
      if (!level || isOffLevel(level)) return false;
      return level.displayKey === "ultra" || (!level.displayKey && String(level.id || "").toLowerCase() === "ultra");
    }

    /** Stable Max stays blue; the last detent blends into Ultra while the knob moves. */
    function displayEnergyFor(level, pct) {
      if (!level || isOffLevel(level)) return 0;
      if (level.displayKey) {
        var progress = clamp01((clamp01(pct) - 5 / 6) * 6);
        return progress * progress * (3 - 2 * progress);
      }
      return effectsEnabled(level) ? 1 : 0;
    }

    function displayIdText(level) {
      return level ? level.name + " (" + String(level.id).toLowerCase() + ")" : "";
    }

    function indexOfLevel(levels, id) {
      if (typeof id !== "string") return -1;
      for (var i = 0; i < levels.length; i += 1) if (levels[i].id === id) return i;
      return -1;
    }

    function clamp01(value) {
      if (!(value > 0)) return 0; // 同时挡住 NaN
      return value > 1 ? 1 : value;
    }

    /** 百分比 → 最近档位下标（滑条连续，档位离散，所以必须吸附）。 */
    function indexFromPct(pct, count) {
      if (count <= 1) return 0;
      return Math.max(0, Math.min(count - 1, Math.round(clamp01(pct) * (count - 1))));
    }

    /** 档位下标 → 该档位在轨道上的百分比（刻度点与旋钮永远对齐）。 */
    function pctFromIndex(index, count) {
      // ⚠️ 只有一档时**直接拉满**（issue #7）：那一档就是"最大"，不是"最左/off"。
      //    count === 0（档位还没就绪）仍返回 0 —— 否则空列表会把旋钮甩到最右。
      if (count <= 0) return 0;
      if (count === 1) return 1;
      var safe = Math.max(0, Math.min(count - 1, index));
      return safe / (count - 1);
    }

    /** 「一档一格」的判定阈值：向前只越过 1/3 档距，向后要退回 2/3（滞回，防抖）。 */
    var DETENT_THIRD = 1 / 3;

    /**
     * 快速动画（Codex 手感）的档位判定（纯函数，便于单测）：
     *   pos   —— 指针在「档位坐标」上的连续位置，0 … count-1（不是百分比）
     *   cur   —— 当前停在第几格
     *   count —— 档位数
     * 规则：pos ≥ cur + 1/3 才向上（拖得快可一次跨多格）；pos ≤ cur − 2/3 才向下；否则不动。
     */
    function detentTargetIndex(pos, cur, count, third) {
      if (count <= 1) return 0;
      var th = (typeof third === "number" && third > 0 && third < 0.5) ? third : 1 / 3;
      var lo = Math.max(0, Math.min(count - 1, typeof cur === "number" ? cur : 0));
      var p = Math.max(0, Math.min(count - 1, pos));
      if (p >= lo + th) return Math.min(count - 1, Math.max(lo + 1, Math.round(p)));
      if (p <= lo - (1 - th)) return Math.max(0, Math.min(lo - 1, Math.round(p)));
      return lo;
    }

    /* ══════════════ 连续运动引擎（刹车预测 + 速度跟踪）══════════════
     *
     * 核心不变量：**目标可以突变，运动状态（位置 x / 速度 v / 加速度 a）不可以。**
     * 用户操作（按下 / 拖动 / 松手 / 键盘）只改 `m.target`，**绝不碰 x / v / a**。
     *
     * 早先几版都在"时长 + 缓动曲线"里打转（200ms ease-in-out → 80ms ease-out →
     * 追赶窗口），怎么调都不对。根因是：CSS transition 在目标变化时**必然重播
     * 一条固定曲线**，做不到"只换目标、不换运动状态"，于是永远在"取消旧动画 →
     * 播新动画"之间切换，视觉上就是"本来在减速突然又开始加速"的割裂感。
     *
     * ── 运动律：两步 ──
     *
     *   第 1 步：**由位置误差算出"期望速度"**（两个映射取小）
     *       v期望 = sign(e) · min( K·|e| , √(2·A·|e|) , vmax )
     *
     *   第 2 步：**由速度差算出加速度**（连续跟踪，不是 bang-bang）
     *       a = clamp(k · (v期望 − v), ±amax)
     *       v = clamp(v + a·dt, ±vmax);   x = x + v·dt
     *
     * ⚠️ **必须同时有那两项，只留刹车曲线会抖振**（实测定论，别重犯）：
     *   `√(2A|e|)` 是 **bang-bang 的切换曲线**，含义是"在**恒力 A 减速**下还能
     *   刹停的速度上限"，它和 `a = ±A` 是**一对**。一旦力律换成连续的
     *   `a = k(v期望 − v)`，就丢掉了"力恒定为 A"这个前提：
     *     · v期望 自身随 e→0 而下降，v 永远追不上一条持续下降的曲线
     *     · 到目标时仍有残速 → 冲过去 → e 变号 → v期望 反向 → 又冲回来
     *   实测只留 `√(2Ae)` 当速度目标：目标 0.5 时 **v 符号翻转 973 次、永不收敛**。
     *
     *   所以 `K·|e|` 才是**为连续力律设计的**位置→速度映射；`√(2A|e|)` 降级为
     *   **上限**（"别快过刹得住的速度"）。两者取小后实测零抖振、全部精确落点。
     *
     * ── 参数（四个旋钮）──
     *   K    = 位置→速度映射增益（1/s）。决定"离目标多远时想跑多快"。
     *   A    = 刹车斜率，只作速度上限。同时决定反向滑行距离 ≈ v²/(2A)。
     *   k    = 速度跟踪增益（1/s）。越大越接近 bang-bang（力陡），越小越柔和。
     *   vmax = 速度上限。
     *
     * 实测标定（真实事件率 125Hz + 帧 60Hz，行程 = 1.0）—— K=20 A=120 k=40 vmax=6：
     *
     *     指标                        本版      弹簧阻尼版   纯 bang-bang
     *     小幅动 10px 后的"弹"        0.28px    7.11px      0.00px
     *     召唤到 1%                   ~200ms    333ms       217ms
     *     过冲（各距离）              ≤0.2px    0.00px      0.00px
     *     各距离精确落点              全部 ✓    全部 ✓      全部 ✓
     *     抖振（v 符号翻转）          0         0           需要 16 子步抑制
     *
     * ⚠️ 两个实测确认"别加"的东西：
     *   1) **不要加加加速度(jmax)限幅**：会拖慢力对"预测切换时机"的响应，
     *      反而把弹从小到大（在 bang-bang 版上实测 0.32 → 1.40px）。
     *   2) **不要加指针速度前馈**：本律只看 x 与 v；叠前馈会把拖动领先放大
     *      （在 bang-bang 版上实测 1.0 → 4.6px）。
     *
     * ⚠️ 边界处理：位置夹住时必须同时把朝外的速度停住，否则会在端点"顶住"抖动。
     */
    var MOTION = {
      K: 20,       // 位置→速度映射增益（1/s）
      A: 120,      // 刹车斜率（pct/s²）：只作速度上限；反向滑行 ≈ v²/(2A)
      k: 40,       // 速度跟踪增益（1/s）
      amax: 240,   // 加速度上限（pct/s²，安全阀）
      vmax: 6,     // 速度上限（pct/s）
      epsX: 0.0015, // 到位判定：位置误差阈值
      epsV: 0.02,   // 到位判定：速度阈值
    };
    /** 「简洁动画」：比完整更干脆，但**必须稳定**（见下方警告）。 */
    var MOTION_REDUCED = {
      K: 40, A: 300, k: 40, amax: 200, vmax: 7,
      epsX: 0.0015, epsV: 0.02,
    };
    /* ⚠️⚠️ 参数稳定性硬约束（issue #12 的真因，别再犯）：
     *
     *   旧参数 { K:120, A:600, k:200, amax:1200, vmax:20 } 会**自激振荡** ✗：
     *   `amax × 每帧时长 = 1200 ÷ 60 = 20`，**正好等于 vmax** →
     *   速度能在一帧内从 +20 翻到 -20 → 位置每帧摆动 ±20/60 = **±0.333** ✗
     *   → 实测就是 issue #12 里"33.6% 前后跳、215 次单帧跳变" ✓（eff 却恒为 0.5 ✗）。
     *
     *   判据：**`amax × (1/60) ≤ 0.5 × vmax`**（60fps 下速度一帧最多变半档），
     *   否则控制器退化成 bang-bang（全速正反打），小幅调整也会抖。
     *   下面三组都满足：
     *     MOTION        amax 240 / 60 = 4    ≤ 0.5 × 6  = 3   ≈ 临界（够用）
     *     MOTION_REDUCED amax 200 / 60 = 3.3 ≤ 0.5 × 7  = 3.5 ✓
     *     MOTION_FAST   amax 300 / 60 = 5    ≤ 0.5 × 10 = 5   ✓
     */
    /**
     * 「快速动画」(fast) —— 复刻 Codex 桌面版的手感（2026-10-17 从 60fps 录屏逐帧量得）：
     *   · **不跟手**：旋钮停在档位格上，不随指针连续移动（见 moveTo 的 fast 分支）；
     *   · 越过「当前格 + 1/3」才切下一格、越过「当前格 − 2/3」才回上一格（滞回，见 detentTargetIndex）；
     *   · 吸附**很快**：实测半条轨道约 67ms（≈4 帧 @60fps）；
     *   · **无回弹**：落点后只留极小残差（视频实测 ≈±1%）。
     * 参数是手算+测试校出来的：vmax 10 / A 500 的刹车距离刚好覆盖，k·amax 让速度一帧最多变 5，
     * 所以小幅移动（0.2→1/3）3 帧到位、半条轨道 4~5 帧到位，**都不过冲**。
     * ⚠️ 别再把 amax/k 调大：a·dt 会接近 vmax，变成 bang-bang → 小幅移动会来回振荡（实测过）。
     */
    var MOTION_FAST = {
      K: 60, A: 500, k: 60, amax: 300, vmax: 10,
      epsX: 0.0015, epsV: 0.02,
    };
    /** 松手落点外推时长（秒）：带着动量滑向它正要去的档位（"快滑跳过中间点"）。
     *  实测：这是指针速度的**连续函数**（v→0 时外推量→0），所以**不需要任何门槛**；
     *  1489 组样本中外推改变落点时 100% 顺着运动方向。速度抖动用 EMA 平滑即可。 */
    /** 松手外推时长（秒）。
     *  ⚠️ 实测诊断结论（两份 trace）：**任何非零外推都可能把落点推到另一档** ——
     *    指针可以停在档位区间内的任何位置（例如 31.3% 属于档位 1），
     *    而 0.04s × 最大指针速度(6/s) = 0.24，远大于"到区间边界的距离"，
     *    于是 releaseIndexFor 落到**档位 0**：滑条滑到 0% 后再跳回本体的 33.3% = 抽搐。
     *    预览页手感好，正是因为它的 vPtr 基本为 0（= 不外推）。
     *    故置 0（灵敏度关闭）；要重新启用惯性，必须先解决"外推不得跨档"。 */
    var RELEASE_PROJECT_S = 0;
    /** 指针速度 EMA 系数：防抖（松手瞬间鼠标微抖会让 vPtr 跳变）。非门槛。 */
    var POINTER_SPEED_EMA = 0.4;
    /**
     * 指针速度的"保鲜期"（秒）：超过这段时间没有新的 pointermove，就认为指针已停。
     * 2 帧 ≈ 33ms —— 足够容忍 60Hz 的 pointermove 间隔，又能及时判定"停住"。
     */
    var POINTER_STALE_S = 2 / 60;
    /** 指针速度陈旧后的衰减时间常数（秒）。30ms 实测：停住后偏移从 13.33% 降到 0.08%。 */
    var POINTER_SPEED_TAU = 0.03;
    /** 单帧 dt 上限（秒）：切标签/卡顿后回来时不要一帧跳一大段。 */
    var MAX_FRAME_DT = 0.05;

    function clampAbs(value, limit) {
      if (value > limit) return limit;
      return value < -limit ? -limit : value;
    }

    /**
     * 运动引擎单步演化（纯函数，原地修改 m，返回 m）。
     * 抽成纯函数是为了让测试能**注入固定 dt 精确断言**（零过冲/精确落点/收敛），
     * 不依赖真实时钟。
     *
     * @param m  { x, v, a, target } —— a 只是"本帧算出的加速度"，便于断言与调试
     * @param dt 秒
     * @param p  参数组（MOTION / MOTION_REDUCED）
     */
    function motionStep(m, dt, p) {
      // 1) 由**位置误差**算出「期望速度」——两个映射取小：
      //    · K·|e|        ：线性"位置→速度"映射，**这是为连续力律设计的**
      //    · √(2·A·|e|)   ：刹车预测上限（"以当前距离最多还能多快"）
      //    · vmax         ：硬上限
      var e = m.target - m.x;
      var vAbs = p.K * Math.abs(e);
      var brake = Math.sqrt(2 * p.A * Math.abs(e));
      if (brake < vAbs) vAbs = brake;
      if (vAbs > p.vmax) vAbs = p.vmax;
      var vDesired = e > 0 ? vAbs : (e < 0 ? -vAbs : 0);
      // 2) 由**速度差**算出加速度（连续跟踪）
      m.a = clampAbs(p.k * (vDesired - m.v), p.amax);
      // 3) 积分
      m.v = clampAbs(m.v + m.a * dt, p.vmax);
      // 3b) **防过冲**（issue #12 的另一半）：这一帧按速度要走出的位移如果已经 ≥ 剩余距离，
      //     说明目标就在这一帧之内 —— 直接精确落在目标上。
      //     否则帧量化会让人冲到目标外侧再弹回来（实测快速档回弹 3.33%，视频里只有 ±1%）。
      if (e !== 0 && Math.abs(m.v * dt) >= Math.abs(e)) {
        m.x = m.target;
        m.v = 0;
        m.a = 0;
        return m;
      }
      var xRaw = m.x + m.v * dt;
      var xClamped = xRaw < 0 ? 0 : (xRaw > 1 ? 1 : xRaw);
      // 4) 边界：位置夹住时**必须同时停住朝外的速度**，否则会在端点顶住抖动
      if (xClamped !== xRaw && ((xClamped === 0 && m.v < 0) || (xClamped === 1 && m.v > 0))) {
        m.v = 0;
        m.a = 0;
      }
      m.x = xClamped;
      // 5) 收口：到位时对齐目标（消除浮点残差，否则帧循环会为 1e-6 一直转）
      if (motionSettled(m, p)) { m.x = m.target; m.v = 0; m.a = 0; }
      return m;
    }

    /** 是否已到位（位置与速度都足够小）→ 可以停掉帧循环，不空转。 */
    function motionSettled(m, p) {
      return Math.abs(m.target - m.x) < p.epsX && Math.abs(m.v) < p.epsV;
    }

    /**
     * 指针速度的**陈旧衰减**（纯函数）。
     *
     * 为什么还需要它：`vPtr` 只在 `pointermove` 里更新，而**指针停下后不再有事件** ——
     * 它会永久冻结在最后一个速度值上。`vPtr` 现在**不参与运动演化**
     * （本版运动律只看 x 与 v，没有前馈项），但**松手落点外推**仍在用它：
     *
     *     落点 = 松手位置 + vPtr × 0.08s
     *
     * 若 vPtr 陈旧，指针明明已经停住，松手却会按旧速度多推一段（实测残留 vPtr=2
     * 会多推 16% 行程、vPtr=3 多推 24%）—— 4 档模型间距 33%，足以**落错档**。
     *
     * 修法：距上次 pointermove 超过 `staleS` 后按 `tau` 指数衰减到 0。
     *
     * ⚠️ 历史：在更早的"弹簧阻尼 + 前馈"版里，陈旧的 vPtr 危害**大得多** ——
     * 前馈项 `2ζω(vPtr − v)` 会变成一个**恒定的力**，把滑块永久推到鼠标一侧
     * （实测停在右侧 13.33%），而且让到位判定永不成立、帧循环空转烧 CPU
     * （实测 2 万帧仍未收敛）。本版运动律不含前馈项，那一整类问题从机理上消失。
     *
     * @param vPtr    上次算出的指针速度
     * @param sinceS  距上次 pointermove 的秒数
     */
    function decayPointerSpeed(vPtr, sinceS, staleS, tau) {
      if (!(sinceS > staleS)) return vPtr;
      return vPtr * Math.exp(-(sinceS - staleS) / tau);
    }

    /**
     * 松手落点：目标位置 + 指针速度 × 外推时长 → 最近档位。
     * 无门槛 —— 外推量随速度连续趋于 0，慢拖天然不受影响。
     */
    function releaseIndexFor(targetPct, vPtr, count) {
      return indexFromPct(clamp01(targetPct + vPtr * RELEASE_PROJECT_S), count);
    }

    /** rAF 适配：真机走 requestAnimationFrame；测试台/无 rAF 环境降级到 setTimeout。
     *  ⚠️ 降级**必须用裸 setTimeout**：实测测试台的 window 桩里没有 setTimeout
     *  （写 window.setTimeout 会 TypeError）；也不能写裸 requestAnimationFrame
     *  （Node 没有这个全局，直接 ReferenceError 让整包挂掉）。 */
    function scheduleFrame(cb) {
      if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
        return { raf: true, id: window.requestAnimationFrame(cb) };
      }
      return { raf: false, id: setTimeout(function () { cb(nowMs()); }, 16) };
    }
    function cancelFrame(handle) {
      if (!handle) return;
      if (handle.raf) {
        if (typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") {
          window.cancelAnimationFrame(handle.id);
        }
      } else {
        clearTimeout(handle.id);
      }
    }
    /** 单调时钟（performance.now 在真机与测试台都可用；退回 Date.now）。 */
    function nowMs() {
      return (typeof performance !== "undefined" && typeof performance.now === "function")
        ? performance.now() : Date.now();
    }

    function errorText(error) {
      if (error === null || error === undefined) return "档位切换失败";
      if (typeof error === "string") return error;
      if (typeof error.message === "string" && error.message.length > 0) return error.message;
      if (typeof error.code === "string" && error.code.length > 0) return error.code;
      return String(error);
    }

    /* ─────────────────── 最高档能量层：参数与强度曲线 ─────────────────── */

    /**
     * 是不是"关闭推理"那一档。
     *
     * DeepSeek 的档位表是 id `off` / name `Off`（见 `dsh-llm-deepseek/lib/index.js` 的
     * `REASONING_EFFORTS`），但 id 是 provider 自己的字符串，所以 id 和 name 都认一遍，
     * 并额外接受几个同义写法。认不出就是普通档位（照常着色）。
     */
    function isOffLevel(level) {
      if (!level) return false;
      var candidates = [level.id, level.name];
      for (var i = 0; i < candidates.length; i += 1) {
        if (typeof candidates[i] !== "string") continue;
        var flat = candidates[i].replace(/\s+/g, "").toLowerCase();
        if (flat === "off" || flat === "none" || flat === "关闭" || flat === "无") return true;
      }
      return false;
    }

    // The renderer receives only geometry and visual settings. It can run unchanged
    // on a worker or a browser without OffscreenCanvas. Nothing reads the editor.
    function createStarfield(canvas, schedule, cancel) {
      var ctx = canvas.getContext("2d");
      if (!ctx) return null;
      var tau = 2 * Math.PI;
      var stars = [];
      var state, frame, last, due;
      var period = 1000 / 60;
      var travel = 0, spin = 0, turn = 0, gather = 0, fast = 0;
      var pulse = 1;

      function configure(count) {
        // Stagger the background stream independently of the rotating tick lights.
        stars = Array.from({ length: 29 + count }, function (_, i) {
          var phase = ((i + 1) * .61803398875) % 1;
          var wave = Math.sin(i * tau * 5 / 24);
          return {
            phase: phase, lane: 6.6 * wave, rate: .74 + .25 * wave,
            radius: .91 + .32 * Math.sin(i * 2.05),
            width: .72 + .235 * Math.cos(i * 4.38), height: 8.4 + 2.8 * wave,
            angle: tau * (i + .32 * Math.sin(phase * tau)) / (29 + count),
          };
        });
      }

      // Pair the points from left to right only at the start of a merge. Sorting
      // a second time halfway through a reversal would swap visible trajectories.
      function gatherPoints() {
        var angles = stars.map(function (s) { return s.angle; });
        angles.sort(function (a, b) { return Math.cos(a) - Math.cos(b); });
        var order = stars.map(function (s, i) {
          return { star: s, x: i < 29 ? 1 - (s.phase + travel) % 1 : (i - 29) / state.count };
        });
        order.sort(function (a, b) { return a.x - b.x; });
        order.forEach(function (p, i) { p.star.angle = angles[i]; });
        turn = 0;
      }

      function draw(dt) {
        var dust = state.mode === "dust", locked = state.mode === "persistent";
        var target = locked ? 1 : state.mode === "hold" ? .48 : 0;
        if (state.still) gather = target;
        else gather += (target - gather) * Math.min(1, dt / .08);
        if (Math.abs(target - gather) < .002) gather = target;
        fast += (Number(state.fast) - fast) * (1 - Math.exp(-10 * dt));
        var step = dt / state.slowdown;
        var rate = 1 + fast * (state.boost - 1);
        spin += step * (1 + .8 * fast);
        if (!target && !gather) travel = (travel + step * (dust ? .12 : .15 * rate)) % 1;
        else turn += step * (locked ? .82 : .56) * rate;
        pulse += dt;
        var height = 24, width = state.width, stream = width - 34;
        if (dust) stream = 14 + (stream - 14) * state.fraction;
        var edge = stream + 34 * gather;
        ctx.clearRect(0, 0, width, height);
        ctx.fillStyle = dust ? "#d8e0ee" : locked ? "#f6edff" : "#fff";
        var n = dust ? 7 : gather ? stars.length : 17 + state.count;
        for (var j = 0; j < n; j++) {
          var i = !gather && j >= 17 ? j + 12 : j;
          var star = stars[i], phase = tau * star.phase;
          var x = (1 - (star.phase + travel) % 1) * stream;
          var y = star.lane, radius = star.radius;
          var alpha = .72 + .24 * Math.sin(phase + spin * 2.46);
          if (i >= 29) {
            var local = phase + spin * tau / 3;
            x = 14 + (i - 29) * (stream - 14) / state.count + 7 * Math.sin(local);
            y = 6.85 * Math.cos(local);
            radius = 1.13 + .14 * Math.sin(local);
            alpha = .9;
          } else if (i >= 17) alpha *= gather;
          if (gather) {
            var angle = star.angle + turn * star.rate;
            var mix = gather + .32 * Math.cos(phase) * gather * (1 - gather);
            x += (edge * .46 * (1 + star.width * Math.cos(angle)) - x) * mix;
            y += (star.height * Math.sin(angle) - y) * mix;
            // A short travelling highlight accompanies the final join.
            var wave = Math.max(0, 1 - Math.abs(pulse - .06 - .32 * (1 - x / width)) / .095);
            x -= 3.5 * wave;
            radius *= 1 + .36 * wave;
            alpha += .25 * wave;
          }
          var fade = Math.min(1, x / 5, (edge - x) / 8, 12 - Math.abs(y));
          if (fade <= 0) continue;
          ctx.globalAlpha = Math.min(1, alpha * fade);
          ctx.beginPath();
          ctx.arc(x, y + height / 2, radius, 0, tau);
          ctx.fill();
        }
      }

      function tick(now) {
        if (due === undefined || now + .75 >= due) {
          var dt = last === undefined ? 0 : Math.min(.05, Math.max(0, (now - last) / 1000));
          last = now;
          due = (due === undefined || now - due >= period ? now : due) + period;
          draw(dt);
        }
        frame = schedule(tick);
      }

      return function update(next) {
        if (frame !== undefined) cancel(frame);
        frame = last = due = undefined;
        if (!next) { state = null; return; }
        var previous = state;
        state = next;
        if (stars.length !== 29 + state.count) configure(state.count);
        if (!previous || state.mode === "dust") {
          gather = state.mode === "persistent" ? 1 : 0;
          fast = Number(state.fast);
        }
        if (state.mode === "persistent" && previous?.mode !== state.mode) pulse = !previous || state.still ? 1 : 0;
        if (!gather && (state.mode === "hold" || state.mode === "persistent")) gatherPoints();
        var scale = state.scale, width = Math.round(state.width * scale), height = Math.round(24 * scale);
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        draw(0);
        if (!state.still) frame = schedule(tick);
      };
    }

    function starWorker(render) {
      var update;
      self.onmessage = function (event) {
        if (event.data?.canvas) {
          update = render(event.data.canvas, requestAnimationFrame, cancelAnimationFrame);
          if (!update) self.postMessage("unavailable");
        } else if (update) update(event.data);
      };
    }

    // Create at most one surface for this open panel. Keep its clock when
    // switching strength, stop it off screen and release it when the panel closes.
    function mountField(layer) {
      var doc = layer.ownerDocument, win = doc.defaultView;
      var canvas, worker, update, settings, width = 0, visible = true;
      function local() {
        if (worker) {
          worker.onerror = worker.onmessage = null;
          worker.terminate();
        }
        worker = null;
        if (canvas.parentNode) canvas = doc.createElement("canvas");
        layer.replaceChildren(canvas);
        update = createStarfield(canvas, win.requestAnimationFrame.bind(win), win.cancelAnimationFrame.bind(win));
      }
      function start() {
        canvas = doc.createElement("canvas");
        if (!win.Worker || !canvas.transferControlToOffscreen || settings.still) { local(); return; }
        // DSH loads a single client bundle. Build the worker from these same
        // two self-contained functions, with no fetch or additional entry point.
        var url = URL.createObjectURL(new Blob(["(", starWorker.toString(), ")(", createStarfield.toString(), ")"], { type: "text/javascript" }));
        try {
          worker = new win.Worker(url, { name: "dsh-codex-ui-stars" });
          worker.onerror = worker.onmessage = function () { local(); sync(); };
          layer.replaceChildren(canvas);
          var target = canvas.transferControlToOffscreen();
          worker.postMessage({ canvas: target }, [target]);
          update = function (state) { worker.postMessage(state); };
        } catch (error) {
          // A web host may disallow blob workers. The same renderer can draw locally.
          local();
        } finally { URL.revokeObjectURL(url); }
      }
      function sync() {
        var enabled = settings && width > 0 && visible && !doc.hidden;
        if (enabled && !canvas) start();
        if (update) update(enabled ? Object.assign({ width: width, scale: Math.min(2, win.devicePixelRatio || 1) }, settings) : null);
      }
      var size = new win.ResizeObserver(function (entries) {
        width = entries[0].contentRect.width;
        sync();
      });
      size.observe(layer);
      var view = win.IntersectionObserver && new win.IntersectionObserver(function (entries) {
        var next = entries[entries.length - 1].isIntersecting;
        if (visible === next) return;
        visible = next;
        sync();
      });
      view?.observe(layer);
      doc.addEventListener("visibilitychange", sync);
      return {
        set: function (value) { settings = value; sync(); },
        dispose: function () {
          doc.removeEventListener("visibilitychange", sync);
          size.disconnect();
          settings = null;
          view?.disconnect();
          if (worker) {
            worker.onerror = worker.onmessage = null;
            worker.terminate();
          } else if (update) update(null);
          update = null;
          layer.replaceChildren();
        },
      };
    }

    /**
     * 旋钮中心 / 填充终点 / 刻度的水平位置：`半径 + pct × (100% − 直径)`。
     * 这样 pct=0 时圆心正好落在左端圆角内、pct=1 时落在右端圆角内 —— 圆圈永远是完整的圆。
     */
    function knobOffsetOf(pct, join = 0) {
      var t = Math.round(clamp01(pct) * 10000) / 10000;
      return "calc(" + (KNOB_RADIUS + join) + "px + " + t + " * (100% - " + KNOB_RADIUS * 2 + "px))";
    }

    /* ═════════════════ 官方目录访问（每会话一个，永不抛错）═════════════════ */

    /**
     * 每个会话一个访问器。它解决两件真实存在的事：
     *  1. `directoryFor(sessionId)` 在会话作用域/绑定尚未就绪时**按设计抛错**；
     *  2. 目录实例可能被重建（换模型代、连接重置），"抓一次揣着用"会变成永久坏的控件。
     * 所以每次读写都重新解析，解析失败就退避重试；订阅在一次成功解析后建立。
     */
    function createDirectoryAccess(ctx, sessionId, timers) {
      var listeners = new Set();
      var directory = null;
      var unsubscribe = null;
      var last = EMPTY_SNAPSHOT;
      var retryIndex = 0;
      var retryTimer = null;
      var closed = false;
      var lastLoadAt = 0;

      function notify() {
        var current = [];
        listeners.forEach(function (listener) { current.push(listener); });
        for (var i = 0; i < current.length; i += 1) {
          try { current[i](); } catch (error) { /* 单个订阅者抛错不影响其它订阅者 */ }
        }
      }

      function scheduleRetry() {
        if (closed || retryTimer !== null || retryIndex >= RETRY_DELAYS.length) return;
        var delay = RETRY_DELAYS[retryIndex];
        retryIndex += 1;
        retryTimer = timers.set(function () {
          retryTimer = null;
          // 解析成功后要主动通知一次：调用方（uSES）正等着 store 出现。
          if (resolve() !== null) {
            notify();
            return;
          }
          // 还没就绪就继续退避 —— 少了这一句，第一次重试失败后自愈链就永久断掉，
          // 控件会静默失效（这正是要防的那种"一次启动期抖动变成永久坏控件"）。
          scheduleRetry();
        }, delay);
      }

      /** 重新解析一次目录；实例变化时重挂订阅。返回当前目录（可能为 null）。 */
      function resolve() {
        if (closed) return null;
        var fresh = null;
        try {
          fresh = ctx.modelDirectories.directoryFor(sessionId);
        } catch (error) {
          fresh = null;
        }
        if (!fresh || !fresh.store || typeof fresh.store.getSnapshot !== "function") fresh = null;
        if (fresh === directory) return directory;
        if (unsubscribe !== null) {
          try { unsubscribe(); } catch (error) { /* 退订失败不影响新订阅 */ }
          unsubscribe = null;
        }
        directory = fresh;
        if (directory !== null) {
          retryIndex = 0;
          try {
            unsubscribe = typeof directory.store.subscribe === "function" ? directory.store.subscribe(notify) : null;
          } catch (error) {
            unsubscribe = null;
          }
          kickLoad();
        }
        return directory;
      }

      /** 主动拉一次目录（不 load 的话 store 停在 idle，档位列表是空的）。 */
      function kickLoad() {
        if (closed || directory === null || typeof directory.load !== "function") return;
        var now = Date.now();
        if (now - lastLoadAt < 400) return;
        lastLoadAt = now;
        var target = directory;
        try {
          Promise.resolve(target.load()).catch(function () { /* 失败原因由 store 的 error 字段呈现 */ });
        } catch (error) {
          /* load 同步抛：同样交给 store 状态 */
        }
      }

      return {
        getSnapshot: function () {
          if (closed) return EMPTY_SNAPSHOT;
          if (directory === null) {
            resolve();
            if (directory === null) scheduleRetry();
          }
          if (directory !== null) {
            try {
              var value = directory.store.getSnapshot();
              if (value && typeof value === "object") last = value;
            } catch (error) {
              /* 保留上一次快照，绝不把渲染打崩 */
            }
          }
          return last;
        },
        subscribe: function (listener) {
          if (closed) return function () {};
          listeners.add(listener);
          if (directory === null) {
            resolve();
            if (directory === null) scheduleRetry();
          }
          // StrictMode 会订阅/退订各跑一次；退订只清订阅，不永久关闭访问器。
          return function () {
            listeners.delete(listener);
          };
        },
        /** 取当前真正可写的目录（load/select 在调用时重新解析，避免用失效实例）。 */
        directory: function () {
          var fresh = resolve();
          return fresh !== null ? fresh : directory;
        },
        load: kickLoad,
        dispose: function () {
          closed = true;
          listeners.clear();
          if (retryTimer !== null) {
            try { timers.clear(retryTimer); } catch (error) { /* 忽略 */ }
            retryTimer = null;
          }
          if (unsubscribe !== null) {
            try { unsubscribe(); } catch (error) { /* 忽略 */ }
            unsubscribe = null;
          }
          directory = null;
        },
      };
    }

    /* ══════════ 官方菜单那一行的 DOM 桥（只动那一行，fail-open）══════════ */

    function firstSpanText(row) {
      try {
        var spans = row.querySelectorAll("span");
        for (var i = 0; i < spans.length; i += 1) {
          var text = spans[i].textContent;
          if (typeof text === "string" && text.length > 0) return text;
        }
      } catch (error) {
        /* 认不出就算了，调用方会退到结构判定 */
      }
      return "";
    }

    /**
     * 官方那一行右侧的**数值文字**（"Max" / "High"）—— 就是 `.cellValue` 那个 span。
     * 找不到 class 时退到结构：行内最后一个非空文字的 span（数值在标签之后、箭头之前）。
     * 只改它的颜色，文字内容一律不碰。
     */
    function findValueElement(row) {
      if (!row || typeof row.querySelectorAll !== "function") return null;
      try {
        var byClass = row.querySelectorAll("span[class*='cellValue']");
        if (byClass.length > 0) return byClass[byClass.length - 1];
        var spans = row.querySelectorAll("span");
        var found = null;
        for (var i = 0; i < spans.length; i += 1) {
          var text = spans[i].textContent;
          if (typeof text === "string" && text.replace(/\s+/g, "").length > 0) found = spans[i];
        }
        return found;
      } catch (error) {
        return null;
      }
    }

    /**
     * **收起的模型席按钮**（"DeepSeek-V41-Flash  High  ⌄"）里只显示档位名的那一小段文字。
     *
     * 官方渲染它用的是哈希 class（`wq12jW_triggerEffort`，前缀随构建变），靠 class 认迟早会失效，
     * 所以按**文字**认：官方 trigger 里的档位文字就是档位的 `name`，和我们从目录读到的是同一份数据。
     *
     * 传**全部档位名**（而不是只要当前那个）：档位刚切换、官方还没重渲染席按钮时，
     * 文字还是旧档位名 —— 只认当前名字会在那一瞬间"放手"，颜色闪一下。
     * 认不出任何已知档位名就返回 null（fail-open，绝不动别的文字）。
     */
    function findSeatEffort(doc, composer, expectedLabels) {
      if (!doc || !composer || typeof doc.querySelectorAll !== "function") return null;
      var list = typeof expectedLabels === "string" ? [expectedLabels] : expectedLabels;
      if (Object.prototype.toString.call(list) !== "[object Array]") return null;
      var wanted = [];
      for (var n = 0; n < list.length; n += 1) {
        var name = typeof list[n] === "string" ? list[n].replace(/\s+/g, "") : "";
        if (name.length > 0 && wanted.indexOf(name) < 0) wanted.push(name);
      }
      if (wanted.length === 0) return null;
      try {
        var seats = composer.querySelectorAll('button[aria-haspopup="menu"]');
        for (var i = 0; i < seats.length; i += 1) {
          var spans = seats[i].children;
          for (var j = spans.length - 1; j >= 0; j -= 1) {
            if (spans[j].tagName !== "SPAN" || spans[j].children.length) continue;
            var text = spans[j].textContent;
            if (typeof text === "string" && wanted.indexOf(text.replace(/\s+/g, "")) >= 0) return spans[j];
          }
        }
      } catch (error) {
        return null;
      }
      return null;
    }

    /**
     * 在自己所属的 composer 里，找到"打开的那颗官方模型席"对应的菜单，再找到推理等级那一行。
     * 全部用官方**语义属性**（aria-haspopup / aria-expanded / aria-controls / role）定位，
     * 不依赖哈希 class —— 官方改样式不会影响这里，改语义才会（那种改动会先在我的测试里炸掉）。
     */
    function findEffortRow(doc, composer) {
      if (!doc || !composer || typeof doc.querySelectorAll !== "function") return null;
      var opened = openedMenu(doc, composer);
      return opened && opened.row || null;
    }

    function openedMenu(doc, composer) {
      var pending = null;
      var seats = composer.querySelectorAll('button[aria-haspopup="menu"][aria-expanded="true"]');
      for (var i = 0; i < seats.length; i += 1) {
        var id = seats[i].getAttribute("aria-controls");
        var menu = id && doc.getElementById(id);
        if (id && !menu) return { id: id, trigger: seats[i] };
        if (menu && menu.getAttribute("role") === "group") return { menu: menu, id: id, trigger: seats[i] };
        var row = menu && effortRowOf(menu);
        if (row) return { menu: menu, id: id, row: row, trigger: seats[i] };
        // A native subpanel may replace the rows in place before returning.
        if (menu) pending = { menu: menu, id: id, trigger: seats[i] };
      }
      return pending;
    }

    function effortRowOf(menu) {
      var rows = menu.querySelectorAll('button[role="menuitem"]');
      if (rows.length < 2 || MODEL_ROW_LABELS.indexOf(firstSpanText(rows[0])) < 0) return null;
      return EFFORT_ROW_LABELS.indexOf(firstSpanText(rows[1])) < 0 ? null : rows[1];
    }

    /**
     * 监听输入卡片和当前菜单，把滑条容器挂进官方那一行。
     *
     * @param options.doc      宿主 document
     * @param options.win       宿主 window
     * @param options.anchor    () => 本会话在 composer 里的锚点元素（用来判定"哪颗席是我的"）
     * @param options.active    () => boolean，当前是否值得注入（没有档位就不注入，免得白加高）
     * @param options.onChange  (host | null) => void
     */
    function createMenuBridge(options) {
      var doc = options.doc;
      var win = options.win;
      var anchor = options.anchor;
      var active = options.active;
      var onChange = options.onChange;
      if (!doc || typeof doc.createElement !== "function") return null;

      var current = null;
      var seat = null;
      var caption = "", fast = false;
      var observer = null;
      var timer = null;
      var disposed = false;
      var seatLabels = options.seatLabels; // () => string[]，全部已知档位名
      var skin = null;
      var menuEnglish = null;

      function restoreSkin() {
        if (skin === null) return;
        for (var i = skin.marks.length - 1; i >= 0; i -= 1) {
          var mark = skin.marks[i];
          try {
            if (mark.before === null) mark.el.removeAttribute(mark.name);
            else mark.el.setAttribute(mark.name, mark.before);
          } catch (error) { /* 原生面板可能已被卸载 */ }
        }
        skin = null;
      }

      function markElement(el, name, value) {
        if (!el || typeof el.getAttribute !== "function") return;
        skin.marks.push({ el: el, name: name, before: el.getAttribute(name) });
        el.setAttribute(name, value);
      }

      function markRow(row, kind) {
        markElement(row, "data-ces-row", kind);
        var value = findValueElement(row);
        var children = row.children || [];
        for (var i = 0; i < children.length; i += 1) {
          var child = children[i];
          if (child.tagName === "SPAN") markElement(child, "data-ces-native", child === value ? "value" : "label");
          else if (child.tagName === "SVG" || String(child.tagName).toLowerCase() === "svg") markElement(child, "data-ces-native", "chevron");
        }
      }

      function decorate(menu, pane, modelRow, effortRow) {
        if (skin !== null && skin.menu === menu && skin.pane === pane && skin.modelRow === modelRow && skin.effortRow === effortRow) return;
        restoreSkin();
        skin = { menu: menu, pane: pane, modelRow: modelRow, effortRow: effortRow, marks: [] };
        markElement(menu, "data-ces-menu", pane);
        if (pane === "root") {
          menuEnglish = firstSpanText(effortRow) !== "推理等级";
          if (modelRow.parentNode === effortRow.parentNode && effortRow.parentNode !== menu) markElement(effortRow.parentNode, "data-ces-native", "root-list");
          markRow(modelRow, "model");
          markRow(effortRow, "effort");
        } else {
          var english = menuEnglish === null ? !/[\u3400-\u9fff]/.test(menu.getAttribute("aria-label") || "") : menuEnglish;
          markElement(menu, "data-ces-title", english ? "Select model" : "选择模型");
          var headings = menu.querySelectorAll("div");
          for (var i = 0; i < headings.length; i += 1) {
            var el = headings[i];
            if (el.getAttribute("role") === "heading" || /(?:sectionLabel|groupLabel|groupTitle|paneTitle)/i.test(el.className || "")) markElement(el, "data-ces-native", "heading");
          }
        }
      }

      function isModelsPane(opened) {
        var menu = opened.menu;
        if (menu.getAttribute("role") !== "group") return false;
        var list = doc.getElementById(opened.id.replace(/-menu$/, "-models"));
        if (list && menu.contains(list) && list.getAttribute("role") === "menu") return true;
        var spans = menu.querySelectorAll("span");
        for (var i = 0; i < spans.length; i += 1) {
          if (spans[i].getAttribute("data-provider-id") !== null && spans[i].getAttribute("data-model-id") !== null) return true;
        }
        return false;
      }

      /** 本会话的 composer 容器：从锚点往上找官方给 composer 卡片打的标记。 */
      function composerOf() {
        var node = anchor();
        if (!node) return null;
        var el = node;
        while (el && el.nodeType === 1) {
          if (typeof el.getAttribute === "function" && el.getAttribute("data-composer-card") !== null) return el;
          el = el.parentNode;
        }
        return null;
      }

      function detach() {
        if (current === null) return;
        current.row.removeEventListener("keydown", focusTrack);
        var container = current.container;
        try {
          if (container && container.parentNode) container.parentNode.removeChild(container);
          if (current.headerContainer && current.headerContainer.parentNode) current.headerContainer.parentNode.removeChild(current.headerContainer);
          if (current.modelNoticeContainer && current.modelNoticeContainer.parentNode) current.modelNoticeContainer.parentNode.removeChild(current.modelNoticeContainer);
        } catch (error) { /* 行可能已经被官方卸载 */ }
        current = null;
        onChange(null);
      }

      // The native text, title and accessible name keep the real provider effort.
      // CSS displays the alias on the existing span, preserving DSH compact mode.
      function paintSeat() {
        if (!seat) return;
        if (caption && seat.getAttribute("data-ces-caption") !== caption) {
          if (seat.hasAttribute("data-ces-caption") && seat.animate && !systemReducedMotion()) {
            seat.animate([{ opacity: .45, filter: "blur(1px)" }, { opacity: 1, filter: "blur(0)" }], { duration: 125, easing: "ease-out" });
          }
          seat.setAttribute("data-ces-caption", caption);
        }
        if (!caption) seat.removeAttribute("data-ces-caption");
        if (fast && caption) seat.setAttribute("data-ces-fast", "");
        else seat.removeAttribute("data-ces-fast");
      }

      function releaseSeat() {
        if (!seat) return;
        seat.removeAttribute("data-ces-caption");
        seat.removeAttribute("data-ces-fast");
        seat = null;
      }

      function syncSeat(composer) {
        if (seat && composer.contains(seat)) return;
        releaseSeat();
        seat = findSeatEffort(doc, composer, seatLabels && seatLabels());
        paintSeat();
      }

      function focusTrack(event) {
        if (event.key !== "ArrowRight" && event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
        var track = current.container.querySelector('[role="slider"]');
        if (!track) return;
        event.preventDefault();
        event.stopPropagation();
        track.focus();
        if (event.key !== "ArrowRight") options.settings();
      }

      // Keep observation local to the composer and its mounted menu.
      // An expanded trigger can precede the portal by one React commit.
      function watch(composer, opened) {
        if (!observer) return;
        observer.disconnect();
        if (!composer) return;
        observer.observe(composer, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-expanded", "aria-controls", "role"] });
        if (!opened) return;
        var menu = opened.menu;
        if (!menu) {
          observer.observe(doc.body, { childList: true, subtree: true });
        } else if (!composer.contains(menu)) {
          observer.observe(menu, { childList: true, subtree: true, attributes: true, attributeFilter: ["role"] });
          // Listen for removal of the portal or its wrapper, not their siblings' contents.
          for (var node = menu.parentNode; node && node !== doc; node = node.parentNode) {
            observer.observe(node, { childList: true });
            if (node === doc.body) break;
          }
        }
      }

      function scan() {
        if (disposed) return;
        try {
          var composer = composerOf();
          // On hot reload the first mounted anchor owns this composer. Its
          // removal wakes the next copy without a permanent window singleton.
          if (!composer || !active() || composer.querySelector('[data-ces-part="anchor"]') !== anchor()) {
            watch(composer, null); releaseSeat(); detach(); restoreSkin(); return;
          }
          syncSeat(composer);
          var opened = openedMenu(doc, composer);
          watch(composer, opened);
          if (!opened || !opened.menu) { detach(); restoreSkin(); return; }
          if (isModelsPane(opened)) {
            detach();
            decorate(opened.menu, "models", null, null);
            return;
          }
          // 已经挂好且那一行还在 → 什么都不做
          if (current !== null && current.menu === opened.menu && current.row && opened.menu.contains(current.row)) return;

          var row = opened.row;
          if (!row) { detach(); restoreSkin(); return; }
          detach();

          var rows = opened.menu.querySelectorAll('button[role="menuitem"]');
          var modelRow = rows[0];
          if (!modelRow) { restoreSkin(); return; }
          decorate(opened.menu, "root", modelRow, row);

          var container = doc.createElement("div");
          container.className = "ces-inline";
          container.setAttribute("data-ces-part", "host");
          opened.menu.appendChild(container);
          var headerContainer = doc.createElement("div");
          headerContainer.setAttribute("data-ces-part", "header-host");
          opened.menu.appendChild(headerContainer);
          var modelNoticeContainer = doc.createElement("span");
          modelNoticeContainer.setAttribute("data-ces-part", "model-notice-host");
          modelNoticeContainer.setAttribute("aria-hidden", "true");
          modelRow.appendChild(modelNoticeContainer);

          row.addEventListener("keydown", focusTrack);
          current = { row: row, trigger: opened.trigger, menu: opened.menu, container: container, headerContainer: headerContainer, modelNoticeContainer: modelNoticeContainer, english: firstSpanText(row) !== "推理等级" };
          onChange(current);

        } catch (error) {
          try { detach(); restoreSkin(); } catch (inner) { /* 兜到底 */ }
        }
      }

      function start() {
        var MO = win && win.MutationObserver;
        if (MO) {
          observer = new MO(function (changes) {
            // Ignore our own portal updates, including Canvas creation.
            if (current && changes.length && changes.every(function (change) {
              return current.container.contains(change.target) || current.headerContainer.contains(change.target)
                || current.modelNoticeContainer.contains(change.target);
            })) return;
            scan();
          });
        } else if (win && win.setInterval) timer = win.setInterval(scan, 400);
        scan();
      }

      return {
        scan: scan,
        start: start,
        setSeat: function (name, boosted) {
          caption = name;
          fast = boosted;
          paintSeat();
        },
        dispose: function () {
          disposed = true;
          if (observer !== null) {
            try { observer.disconnect(); } catch (error) { /* 忽略 */ }
            observer = null;
          }
          if (timer !== null) {
            try { win.clearInterval(timer); } catch (error) { /* 忽略 */ }
            timer = null;
          }
          releaseSeat();
          detach();
          restoreSkin();
        },
        host: function () { return current; },
      };
    }

    /* ════════════════════════════ 组件 ════════════════════════════ */

    // The editor owns the draft. Retain only the revision of our own empty chip.
    var ownedGoals = new WeakMap();

    function goalTools(binding) {
      if (!binding || !binding.ctx || typeof binding.ctx.get !== "function") return null;
      var session = binding.session;
      if (!session || !session.projections || typeof session.projections.faceOf !== "function") return null;
      var scope = binding.ctx;
      var conversation = scope.get("conversation");
      var triggers = scope.get("inputTriggers");
      if (!conversation || !conversation.input || typeof conversation.input.for !== "function" || !triggers || typeof triggers.sessionOf !== "function") return null;
      var input = conversation.input.for(scope);
      if (!input || !input.state || typeof input.beginCommand !== "function" || typeof input.canInsertReferences !== "function") return null;
      var goal = session.projections.faceOf("goal");
      var plan = session.projections.faceOf("plan");
      if (!goal || !plan || typeof goal.subscribe !== "function") return null;
      return {
        binding: binding, input: input, triggers: triggers, goal: goal, plan: plan,
        subscribe: function (notify) {
          var offInput = input.state.subscribe(notify);
          var offGoal = goal.subscribe(notify);
          return function () { offInput(); offGoal(); };
        },
        selected: function () {
          var state = input.state.getSnapshot();
          var projected = goal.getSnapshot();
          return !!((state.claim && state.claim.name === "goal") || (projected && projected.goal.phase === "active"));
        },
      };
    }

    function noSubscription() { return function () {}; }
    function inactive() { return false; }

    function CodexEffortSlider(props) {
      var sessionId = typeof props.sessionId === "string" && props.sessionId.length > 0 ? props.sessionId : null;
      var locked = props.locked === true;
      var ctx = props.__ctx;

      /** 本组件实例的编号（诊断）。 */
      var __cesInstanceId = React.useMemo(function () { return ++__cesInstanceSeq; }, []);
      var reduceParticles = React.useSyncExternalStore(subscribeMotion, systemReducedMotion, inactive);
      /** 只用于观感（星尘放缓 / 提示文案 / data-motion），取值来自设置。 */
      var effectiveReducedMotion = motionMode() === "quick";

      var settingsTick = React.useState(0);
      React.useEffect(function () {
        var bump = function () { settingsCache = null; settingsTick[1](function (n) { return n + 1; }); };
        if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
          window.addEventListener(SETTINGS_EVENT, bump);
        }
        return function () {
          if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
            window.removeEventListener(SETTINGS_EVENT, bump);
          }
        };
      }, []);

      /** 拖动安全网用的按键状态（pointerup 只挂在轨道上，轨道外松开时会丢事件）。 */
      var buttonDownRef = React.useRef(false);
      /** 只允许发起本次拖动的指针更新或结算；同时保存实际捕获节点供清理。 */
      var activePointerRef = React.useRef(null);
      /** 最近一次**有效**档位下标：档位列表暂时为空时的显示兜底（绝不用 0）。 */
      var lastValidIndexRef = React.useRef(0);
      /** 本次渲染解析出的档位列表：`endDrag` 这类"长寿闭包"必须读 ref，不能读闭包变量。 */
      var levelsRef = React.useRef([]);
      /**
       * 最新一版的 `endDrag`。
       * 窗口级 pointerup 安全网只在**挂载时**绑定一次；如果它直接调用闭包里的 `endDrag`，
       * 用的就永远是**首次渲染**的那份闭包 —— 而首渲染时 `levelCount` 还是 0 ✗，
       * 于是每次松手都走 `release-abort` → 不写回 → 显示交还旧档位 = 用户说的"点一下顿一下"。
       * 诊断证据：`{"k":"endDrag-enter","inst":1,…}` 后面紧跟 `release-abort levelCount=0`。
       */
      var endDragRef = React.useRef(null);
      var discardDragRef = React.useRef(null);
      /** 快速动画的"当前停在第几格"（-1 = 还没对齐过）。 */
      var detentIndexRef = React.useRef(-1);
      React.useEffect(function () {
        if (typeof window === "undefined" || typeof window.addEventListener !== "function") return undefined;
        var stopDrag = function (event) {
          // ⚠️ 必须调用**最新**的 endDrag：这个监听只绑定一次，闭包里的 endDrag 是首渲染的旧版本。
          if (draggingRef.current && typeof endDragRef.current === "function") endDragRef.current(event);
        };
        var escapeDrag = function (event) {
          if (event.key === "Escape" && (draggingRef.current || infinityPress.current)) discardDragRef.current();
        };
        window.addEventListener("pointerup", stopDrag, true);
        window.addEventListener("pointercancel", stopDrag, true);
        window.addEventListener("keydown", escapeDrag, true);
        return function () {
          window.removeEventListener("pointerup", stopDrag, true);
          window.removeEventListener("pointercancel", stopDrag, true);
          window.removeEventListener("keydown", escapeDrag, true);
        };
      }, []);

      var access = React.useMemo(
        function () {
          if (sessionId === null || !ctx) return null;
          return createDirectoryAccess(ctx, sessionId, {
            set: function (fn, delay) { return setTimeout(fn, delay); },
            clear: function (handle) { clearTimeout(handle); },
          });
        },
        [ctx, sessionId],
      );

      React.useEffect(function () {
        return function () {
          if (access !== null) access.dispose();
        };
      }, [access]);

      var subscribe = React.useCallback(
        function (onChange) { return access === null ? function () {} : access.subscribe(onChange); },
        [access],
      );
      var getSnapshot = React.useCallback(
        function () { return access === null ? EMPTY_SNAPSHOT : access.getSnapshot(); },
        [access],
      );
      var state = React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
      var aliasRef = React.useRef(null);
      var setAliasRevision = React.useState(0)[1];
      var boostState = React.useState(false);
      var boost = boostState[0];
      var setBoost = boostState[1];
      React.useEffect(function () { setBoost(false); }, [access, sessionId]);
      var noticeSequenceState = React.useState(0);
      var noticeSequence = noticeSequenceState[0];
      var setNoticeSequence = noticeSequenceState[1];
      var noticeScopeRef = React.useRef(null);
      var noticeStepState = React.useState("idle");
      var noticeStep = noticeStepState[0];
      var setNoticeStep = noticeStepState[1];

      var levelCacheRef = React.useMemo(function () { return { current: { key: null, levels: [] } }; }, [access]);
      var cacheHitRef = React.useRef(false);
      var liveLevels = levelsOf(state);
      // 模型身份：缓存的有效性判断（provider + model 变了就不复用缓存）。
      var liveLevelKey = (state && state.current && typeof state.current.provider === "string" && typeof state.current.model === "string")
        ? state.current.provider + "\u0000" + state.current.model
        : null;
      var nativeCapabilityKey = nativeLevelsOf(state).map(function (level) { return String(level.id); }).sort().join("\u0000");
      var capabilityRef = React.useRef({ access: access, sessionId: sessionId, key: liveLevelKey, signature: "" });
      if (capabilityRef.current.access !== access || capabilityRef.current.sessionId !== sessionId || capabilityRef.current.key !== liveLevelKey) {
        capabilityRef.current = { access: access, sessionId: sessionId, key: liveLevelKey, signature: "" };
      }
      // 目录可能在一次刷新中暂时没有能力项。空列表不是能力变化；同一模型、会话和
      // access 下继续使用最后一次权威的非空签名，等新目录到达后再比较。
      if (nativeCapabilityKey !== "") capabilityRef.current.signature = nativeCapabilityKey;
      var authoritativeCapabilityKey = capabilityRef.current.signature;
      var levels = resolveLevels(liveLevels, liveLevelKey, levelCacheRef.current);
      // 只在"活列表为空、靠缓存兜底"时记一笔（正常渲染不刷屏）
      var levelsCacheUsed = liveLevels.length === 0 && levels.length > 0;
      if (levelsCacheUsed !== cacheHitRef.current) {
        cacheHitRef.current = levelsCacheUsed;
        tracePush({ k: "levels-cache", hit: levelsCacheUsed, n: levels.length, emptyLive: liveLevels.length === 0 });
      }
      var effectiveId = effectiveEffortId(state);
      var committedIndex = indexOfLevel(levels, effectiveId);
      var levelCount = levels.length;
      var interactionLocked = locked || levelCount <= 1;

      var setMotionState = React.useState(null)[1];
      var optimisticState = React.useState(null);
      var optimistic = optimisticState[0];
      var setOptimistic = optimisticState[1];
      var optimisticTokenSequenceRef = React.useRef(0);
      var activeOptimisticTokenRef = React.useRef(null);
      function publishOptimistic(value) {
        var token = ++optimisticTokenSequenceRef.current;
        activeOptimisticTokenRef.current = token;
        setOptimistic({ id: value.id, index: value.index, key: value.key, access: value.access, token: token });
        return token;
      }
      function clearOptimistic(token) {
        if (token !== undefined && activeOptimisticTokenRef.current !== token) return;
        activeOptimisticTokenRef.current = null;
        setOptimistic(function (latest) {
          return latest !== null && (token === undefined || latest.token === token) ? null : latest;
        });
      }
      var errorState = React.useState(null);
      var errorText_ = errorState[0];
      var setError = errorState[1];
      var busyState = React.useState(false);
      var busy = busyState[0];
      var setBusy = busyState[1];
      var hostState = React.useState(null);
      var host = hostState[0];
      var setHost = hostState[1];
      var topLevel = levels[levelCount - 1];
      // Keep the caption in sync with the native Goal while the menu is closed.
      var supportsGoal = topLevel && topLevel.displayKey === "ultra" && (host || effectiveId === topLevel.id);
      var binding = supportsGoal && ctx.sessions && typeof ctx.sessions.binding === "function" ? ctx.sessions.binding(sessionId) : null;
      var tools = React.useMemo(function () { return goalTools(binding); }, [binding]);
      var inGoal = React.useSyncExternalStore(tools ? tools.subscribe : noSubscription, tools ? tools.selected : inactive, inactive);
      var goalRef = React.useRef(null);
      var goalState = React.useState(null);
      var goalRequest = goalState[0];
      var setGoalRequest = goalState[1];
      var holdState = React.useState(null);
      var hold = holdState[0];
      var setHold = holdState[1];
      var holdRef = React.useRef(null);

      function cancelGoal() {
        var pending = goalRef.current;
        if (!pending) return;
        pending.controller.abort();
        var queue = commitRef.current;
        if (queue.queued && queue.queued.goal === pending) {
          queue.queued = null;
          clearOptimistic();
        }
        clearTimeout(pending.timeout);
        goalRef.current = null;
        setGoalRequest(null);
      }

      function removeUntouchedGoal() {
        if (!tools || ctx.sessions.binding(sessionId) !== tools.binding) return;
        var input = tools.input;
        var rev = ownedGoals.get(input);
        if (rev === undefined) return;
        var snap = input.state.getSnapshot();
        ownedGoals.delete(input);
        if (snap.phase !== "claimed" || snap.draftRev !== rev || !snap.claim || snap.claim.name !== "goal"
          || snap.draft.trim() !== "/goal" || snap.attachmentIds.length || snap.occurrences.length) return;
        var scope = tools.binding.ctx;
        return scope.bail(scope, "slash/input-consume-token", { guard: { kind: "bare-token", token: "/goal" } });
      }

      function canStartGoal(request) {
        if (request.controller.signal.aborted || ctx.sessions.binding(sessionId) !== tools.binding
          || host.container.isConnected === false || !bridgeRef.current || bridgeRef.current.host() !== host) return false;
        var editor = tools.input;
        var snap = editor.state.getSnapshot();
        var session = tools.binding.session.getSnapshot();
        if (session.running || session.removed || snap.draftRev !== request.rev) return false;
        if (request.existing) return tools.selected();
        var goal = tools.goal.getSnapshot();
        var plan = tools.plan.getSnapshot();
        return !(plan && plan.active) && (!goal || goal.goal.phase === "complete")
          && editor.canInsertReferences() && snap.phase === "plain"
          && !snap.draft && !snap.attachmentIds.length && !snap.occurrences.length;
      }

      function goalError(message) {
        cancelGoal();
        setError(message);
      }

      function choosePersistent() {
        if (!tools || locked || goalRef.current || ctx.sessions.binding(sessionId) !== binding) return;
        var request = {
          controller: new AbortController(), rev: tools.input.state.getSnapshot().draftRev,
          existing: tools.selected(),
          changed: host.english ? "Composer changed. Your draft was kept." : "输入框已变化，已保留你的草稿。",
          check: function () { return canStartGoal(request); },
        };
        goalRef.current = request;
        var unavailable = host.english ? "Goal is unavailable in this session." : "当前会话暂时无法启用 Goal。";
        var occupied = host.english ? "Finish the current task and start with an empty draft." : "请先完成当前任务，并在输入框为空时启用。";
        if (!canStartGoal(request)) { goalError(occupied); return; }
        setError(null);
        request.timeout = setTimeout(function () { goalError(unavailable); }, COMMIT_DEADLINE_MS);
        function selectGoal() {
          setGoalRequest(request);
          requestCommit(topLevel.id, false, levelCount - 1, request);
        }
        if (request.existing) { selectGoal(); return; }
        var controller = tools.triggers.sessionOf(tools.binding.ctx);
        if (!controller || typeof controller.resolveClaim !== "function") { goalError(unavailable); return; }
        controller.resolveClaim("/goal", request.controller.signal).then(function (claim) {
          if (request.controller.signal.aborted) return;
          if (!claim || claim.name !== "goal") { goalError(unavailable); return; }
          if (!canStartGoal(request)) { goalError(occupied); return; }
          request.claim = claim;
          selectGoal();
        }, function () {
          if (!request.controller.signal.aborted) goalError(unavailable);
        });
      }

      React.useEffect(function () { return cancelGoal; }, [tools, host, liveLevelKey, locked]);

      React.useEffect(function () {
        var scope = noticeScopeRef.current;
        if (!noticeSequence || !host || !host.modelNoticeContainer || !scope || scope.container !== host.modelNoticeContainer || scope.access !== access || scope.model !== liveLevelKey) { setNoticeStep("idle"); return undefined; }
        setNoticeStep(scope.immediate ? "show-hint" : "hide-model");
        var timers = [
          scope.immediate ? null : setTimeout(function () { setNoticeStep("show-hint"); }, 180),
          setTimeout(function () { setNoticeStep("hide-hint"); }, 1380),
          setTimeout(function () { setNoticeStep("idle"); }, 1560),
        ];
        return function () { for (var i = 0; i < timers.length; i += 1) clearTimeout(timers[i]); };
      }, [noticeSequence, host && host.modelNoticeContainer, access, liveLevelKey]);

      var anchorRef = React.useRef(null);
      var trackRef = React.useRef(null);
      var railRef = React.useRef(null);
      var visualsRef = React.useRef(null);
      var thumbRef = React.useRef(null);
      var starsLayerRef = React.useRef(null);
      var fieldRef = React.useRef(null);
      /** 拖动的"最新位置"放 ref：React 会把同一 tick 的多次 setState 合并，
       *  松手那一帧若从 state 读位置，可能读到上一次渲染的旧值，从而写错档位。 */
      var draftRef = React.useRef(null);
      var commitRef = React.useMemo(function () {
        return { current: { inFlight: null, queued: null, disposed: false, flightSequence: 0 } };
      }, [access]);
      var draggingRef = React.useRef(false);
      var levelCountRef = React.useRef(0);
      var seatNamesRef = React.useRef([]); // 全部已知档位名（认官方席按钮上的那段文字用）
      var bridgeRef = React.useRef(null);
      levelCountRef.current = levelCount;
      // 每次渲染都把"最新"的档位列表与 endDrag 放进 ref（供窗口安全网等长寿闭包读取）
      levelsRef.current = levels;
      endDragRef.current = endDrag;
      discardDragRef.current = discardPointerDrag;

      /* 桥：找到官方菜单那一行，把滑条容器挂进去 */
      React.useEffect(function () {
        if (sessionId === null || !ctx) return undefined;
        var composer = anchorRef.current?.closest?.("[data-composer-card]");
        var bridge = createMenuBridge({
          doc: typeof document === "undefined" ? null : document,
          win: typeof window === "undefined" ? null : window,
          anchor: function () { return anchorRef.current; },
          settings: showSettings,
          active: function () { return levelCountRef.current > 0; },
          onChange: function (next) {
            if (!next) { cancelGoal(); setError(null); }
            setHost(next);
          },
          // 收起态那一行显示的档位名（官方 trigger 里的文字就是它）；给全部名字更抗"官方还没重渲染"
          seatLabels: function () { return seatNamesRef.current; },
        });
        if (bridge === null) return undefined;
        bridgeRef.current = bridge;
        bridge.start();
        return function () {
          var trigger = settingsUiState.anchorEl;
          if (trigger && (!trigger.isConnected || (composer && composer.contains(trigger)))) disposeSettingsPanel();
          bridgeRef.current = null;
          bridge.dispose();
        };
      }, [ctx, sessionId]);

      /**
       * 档位是**后到**的（目录 load 完才有 efforts）。那时 DOM 没有任何变化，
       * MutationObserver 不会响，所以这里在档位数变化时主动重扫一次 ——
       * 少了这一句，"目录晚到"会让滑条永远挂不上去（起步期抖动变永久失效）。
       */
      React.useEffect(function () {
        if (bridgeRef.current !== null) bridgeRef.current.scan();
      }, [levelCount]);

      // 乐观值：提交后先按用户选的那一档显示，直到宿主真实回报（或超时回滚）。
      var optimisticId = optimistic !== null && optimistic.access === access && optimistic.key === liveLevelKey && typeof optimistic.id === "string" ? optimistic.id : null;
      var optimisticToken = optimisticId === null ? null : optimistic.token;
      var optimisticIndex = optimisticId === null ? -1 : indexOfLevel(levels, optimisticId);

      // **已生效**的档位（乐观值优先，其次真实值）：收起态那一行显示的是它，不是拖动中的草稿。
      // ⚠️ 兜底**绝不能用 0**：档位列表暂时为空/未就绪时，用"最近一次有效档位"。
      //    用 0 会让显示瞬间跳到最左（实测就是"闪回最左边"那一下）。
      if (committedIndex >= 0) lastValidIndexRef.current = committedIndex;
      // 兜底优先级：①最近一次有效档位（且仍落在当前列表范围内）②当前档位数的正中（issue #6 的约定）。
      // 绝不默认 0（0 = 最左 / off，看起来就是"显示错档位"）。
      var midIndex = Math.max(0, Math.min(Math.max(0, levelCount - 1), Math.floor((levelCount - 1) / 2)));
      var lastIdx = lastValidIndexRef.current;
      var fallbackIndex = (typeof lastIdx === "number" && lastIdx >= 0 && lastIdx < levelCount) ? lastIdx : midIndex;
      var effectiveIndex = committedIndex >= 0 ? committedIndex : fallbackIndex;
      if (optimisticIndex >= 0) effectiveIndex = optimisticIndex;
      var currentAlias = aliasRef.current;
      var queuedAlias = commitRef.current.queued !== null && commitRef.current.queued.id === (currentAlias && currentAlias.id);
      var optimisticAlias = optimisticId !== null && currentAlias !== null && optimisticId === currentAlias.id;
      if (currentAlias !== null && (currentAlias.access !== access || currentAlias.sessionId !== sessionId || currentAlias.key !== liveLevelKey || currentAlias.capability !== authoritativeCapabilityKey || (currentAlias.id !== effectiveId && !queuedAlias && !optimisticAlias))) {
        aliasRef.current = null;
        currentAlias = null;
      }
      if (currentAlias !== null && currentAlias.index >= 0 && currentAlias.index < levels.length && (levels[currentAlias.index].id === effectiveId || levels[currentAlias.index].id === optimisticId)) effectiveIndex = currentAlias.index;
      // Returning to a retained Goal restores the right endpoint even if an
      // intervening session cleared the local Max/Ultra display alias.
      if (inGoal && !currentAlias && !optimisticId && effectiveId === topLevel.id) effectiveIndex = levelCount - 1;
      var goalSelected = inGoal && effectiveId === topLevel.id && effectiveIndex === levelCount - 1;
      var effectivePct = levelCount === 1 && isOffLevel(levels[0]) ? 0 : pctFromIndex(effectiveIndex, levelCount);
      var effectiveLevel = levels[effectiveIndex] || null;

      // Wait for both the selection result and the host snapshot before claiming the editor.
      React.useEffect(function () {
        if (!goalRequest || goalRef.current !== goalRequest || !tools || !host) return;
        if (busy || optimisticId || commitRef.current.inFlight || commitRef.current.queued) return;
        if (errorText_) { cancelGoal(); return; }
        if (effectiveId !== levels[levelCount - 1].id) return;
        if (!goalRequest.check() || (!goalRequest.existing && !tools.input.beginCommand(goalRequest.claim, { start: 0, end: 0, draftRev: goalRequest.rev }))) {
          goalError(goalRequest.changed);
          return;
        }
        if (!goalRequest.existing) ownedGoals.set(tools.input, tools.input.state.getSnapshot().draftRev);
        cancelGoal();
        showNotice(true);
      }, [goalRequest, tools, host, errorText_, busy, optimisticId, effectiveId]);
      // Trigger text always comes from the provider, including Low for Light and Medium.
      var seatNames = [];
      for (var n = 0; n < levels.length; n += 1) {
        seatNames.push(levels[n].nativeName || levels[n].name);
      }
      seatNamesRef.current = seatNames;

      // Keep continuous motion in a ref. React only owns changes of state.
      var draft = draftRef.current;
      var draftLevel = draft !== null ? levels[draft.index] : null;
      var draftIsCurrentIntent = !!draftLevel && (draggingRef.current || draft.index === effectiveIndex || (aliasRef.current !== null && aliasRef.current.id === draftLevel.id) || optimisticId === draftLevel.id);
      var shownIndex = draftIsCurrentIntent ? draft.index : effectiveIndex;
      var shownPct = draftIsCurrentIntent && typeof draft.pct === "number" ? draft.pct : effectivePct;
      var shownLevel = levels[shownIndex] || null;
      var persistent = !!tools && (hold === "ready" || (!draggingRef.current && (goalRequest !== null || goalSelected)));
      var holding = !!tools && hold === "hold";
      var ultra = effectsEnabled(shownLevel) && !persistent && !holding;
      var labelLevel = persistent || holding ? { id: levels[levelCount - 1].id, name: "Persistent" } : shownLevel;

      var energy = persistent || holding ? 1 : displayEnergyFor(shownLevel, shownPct);
      var energyOn = energy > 0;

      var seatLevel = optimisticId && optimisticId !== effectiveId ? levels[committedIndex] : effectiveLevel;
      var caption = goalSelected ? "Persistent" : seatLevel && seatLevel.displayKey ? seatLevel.name : "";
      React.useEffect(function () {
        if (bridgeRef.current) bridgeRef.current.setSeat(caption, boost);
      }, [caption, boost, access]);

      // 宿主追上乐观值 → 撤掉乐观态（此后以真实目录为准）。
      React.useEffect(function () {
        if (optimisticId !== null && effectiveId === optimisticId) clearOptimistic(optimisticToken);
      }, [effectiveId, optimisticId, optimisticToken]);

      // Promise 完成不代表目录快照已经确认了选择。独立 deadline 保留原有回滚兜底；
      // token 检查确保同一 native ID 的旧计时器不能清掉更新操作的乐观显示。
      React.useEffect(function () {
        if (optimisticId === null || optimisticToken === null || optimisticToken === undefined) return undefined;
        var handle = setTimeout(function () {
          if (activeOptimisticTokenRef.current !== optimisticToken) return;
          clearOptimistic(optimisticToken);
          setError("档位切换超时，宿主未回报结果（已回滚显示）");
        }, COMMIT_DEADLINE_MS);
        return function () { clearTimeout(handle); };
      }, [optimisticId, optimisticToken]);

      // 离开会话时取消旧提交的超时计时和排队操作。
      React.useEffect(function () {
        var pending = commitRef.current;
        return function () {
          pending.disposed = true;
          if (pending.inFlight !== null && pending.inFlight.watchdogTimer !== null) clearTimeout(pending.inFlight.watchdogTimer);
          pending.inFlight = null;
          pending.queued = null;
        };
      }, [commitRef]);

      function currentState() {
        return access === null ? EMPTY_SNAPSHOT : access.getSnapshot();
      }

      function flush(preserveError) {
        var pending = commitRef.current;
        if (pending.disposed || pending.inFlight) return;
        var intent = pending.queued;
        pending.queued = null;
        if (!intent || access === null) { setBusy(false); return; }
        var snapshot = currentState();
        var current = snapshot && snapshot.current;
        // 请求绑定发起时的模型。原生模型切换后，旧操作绝不能写入新模型。
        if (!current || current.provider !== intent.provider || current.model !== intent.model) { clearOptimistic(); setBusy(false); return; }
        if (intent.goal && !intent.goal.check()) {
          clearOptimistic();
          setBusy(false);
          if (intent.goal === goalRef.current) goalError(intent.goal.changed);
          return;
        }
        var levelId = intent.reset ? defaultEffortId(snapshot) : intent.id;
        if (levelId === null || indexOfLevel(levelsRef.current, levelId) < 0) {
          clearOptimistic();
          setError("模型目录尚未就绪，无法写入档位");
          setBusy(false);
          return;
        }
        tracePush({ k: "flush", id: levelId, reset: intent.reset });
        if (!intent.reset && !intent.awaiting && effectiveEffortId(snapshot) === levelId) {
          // A display-only change (e.g. Max -> Ultra) has no directory update.
          setAliasRevision(function (value) { return value + 1; });
          tracePush({ k: "flush-skip", id: levelId, why: "dedupe" });
          clearOptimistic();
          // 超时后若最新排队目标已经是宿主快照值，目标已确认，不保留不确定提示。
          setError(null);
          setBusy(false);
          return;
        }
        var directory = access.directory();
        if (directory === null || typeof directory.select !== "function") {
          clearOptimistic();
          setError("模型目录不可用，档位未写入");
          setBusy(false);
          return;
        }
        var flight = { token: ++pending.flightSequence, intent: intent, watchdogTimer: null, optimisticToken: null, uncertainPrevious: preserveError === true };
        pending.inFlight = flight;
        flight.optimisticToken = publishOptimistic({ id: levelId, index: intent.index, key: intent.provider + "\u0000" + intent.model, access: access });
        if (preserveError !== true) setError(null);
        setBusy(true);
        // reset 特意省略 reasoningEffort，由 Host 解析所选模型的默认值。
        var selection = { provider: intent.provider, model: intent.model };
        if (!intent.reset) selection.reasoningEffort = levelId;
        var result;
        try { result = directory.select(selection); }
        catch (error) { result = Promise.reject(error); }
        flight.watchdogTimer = setTimeout(function () {
          if (pending.disposed || pending.inFlight !== flight) return;
          flight.watchdogTimer = null;
          pending.inFlight = null;
          tracePush({ k: "commit-timeout", token: flight.token, id: levelId, queued: pending.queued !== null });
          if (pending.queued !== null) {
            // 旧请求没有取消；发出用户后来明确选定的最新档位，让目录 generation
            // 忽略旧响应。每个请求各自只发一次，不因超时自动重试同一意图。
            setError("档位切换超时，宿主尚未确认结果；正在提交最后一次选择");
            flush(true);
            return;
          }
          clearOptimistic(flight.optimisticToken);
          setError("档位切换超时，宿主尚未确认结果；请检查当前档位后重试");
          setBusy(false);
        }, COMMIT_DEADLINE_MS);
        function finish(outcome, error, rejected) {
          if (pending.disposed || pending.inFlight !== flight) return;
          if (flight.watchdogTimer !== null) { clearTimeout(flight.watchdogTimer); flight.watchdogTimer = null; }
          pending.inFlight = null;
          var failed = rejected === true || (outcome && outcome.ok === false);
          if (failed) {
            tracePush({ k: "commit-fail", token: flight.token });
            if (!pending.queued) {
              clearOptimistic(flight.optimisticToken);
              setError(errorText(rejected === true ? error : outcome.error));
            }
          } else {
            tracePush({ k: "commit-ok", token: flight.token });
            if (flight.uncertainPrevious && !pending.queued) setError(null);
          }
          if (pending.queued !== null) {
            pending.queued.awaiting = !failed && effectiveEffortId(currentState()) !== levelId;
            flush();
          } else setBusy(false);
        }
        Promise.resolve(result).then(function (outcome) {
          finish(outcome, null, false);
        }, function (error) { finish(null, error, true); });
      }

      /** 同一提交队列串行处理拖动、键盘和重置；最后一次明确操作胜出。 */
      function requestCommit(levelId, reset, displayIndex, goalIntent) {
        if (levelId === null || levelId === undefined || locked) return;
        if (!goalIntent) {
          cancelGoal();
          removeUntouchedGoal();
        }
        setError(null);
        var pending = commitRef.current;
        if (pending.disposed) return;
        var snapshot = currentState();
        var current = snapshot && snapshot.current;
        if (!current || typeof current.provider !== "string" || typeof current.model !== "string") return;
        pending.queued = {
          id: levelId, index: reset ? -1 : displayIndex, reset: reset === true, goal: goalIntent,
          provider: current.provider, model: current.model,
          // The old snapshot is not authoritative until the last select is observed.
          awaiting: !pending.inFlight && optimisticId !== null && optimisticId !== levelId,
        };
        // A native pointerup can render synchronously. Publish the alias with
        // its selection, never before it is queued.
        if (!reset && typeof displayIndex === "number" && levelsRef.current[displayIndex] && levelsRef.current[displayIndex].id === levelId) {
          aliasRef.current = { access: access, sessionId: sessionId, key: liveLevelKey, capability: authoritativeCapabilityKey, id: levelId, index: displayIndex };
        }
        // Keep the latest visible intent while the serialized request waits for an older one.
        if (pending.inFlight) {
          publishOptimistic({ id: levelId, index: displayIndex, key: current.provider + "\u0000" + current.model, access: access });
        }
        tracePush({ k: "req", id: levelId, inFlight: pending.inFlight !== null });
        if (!pending.inFlight) flush();
      }

      function resetEffort(event) {
        if (event && typeof event.stopPropagation === "function") event.stopPropagation();
        if (interactionLocked) return;
        infinityPress.current = null;
        var id = defaultEffortId(currentState());
        var index = indexOfLevel(levelsRef.current, id);
        if (index < 0) return;
        aliasRef.current = null;
        publishOptimistic({ id: id, index: index, key: liveLevelKey, access: access });
        clearPointerDrag();
        var m = ensureMotion();
        m.target = pctFromIndex(index, levelsRef.current.length);
        m.vPtr = 0;
        snapIndexRef.current = index;
        publishMotion(m);
        startFrames();
        requestCommit(id, true);
      }

      function resetKeyDown(event) {
        if (event.key === "Tab" && !event.shiftKey && event.currentTarget.getAttribute("data-ces-part") === "reset") {
          event.preventDefault();
          host.row.focus();
        }
        if (event.key === "Tab") event.stopPropagation();
        // 按钮自行处理 Enter/Space，避免原生菜单把它当成当前高亮的模型行。
        if (event && ["Enter", " ", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].indexOf(event.key) >= 0 && typeof event.stopPropagation === "function") event.stopPropagation();
      }

      function showNotice(immediate) {
        noticeScopeRef.current = { immediate: immediate, container: host && host.modelNoticeContainer, access: access, model: liveLevelKey };
        setNoticeSequence(function (value) { return value + 1; });
      }

      function toggleBoost(event) {
        if (event && typeof event.stopPropagation === "function") event.stopPropagation();
        var nextBoost = !boost;
        setBoost(nextBoost);
        if (nextBoost && !ultra) {
          showNotice();
        } else {
          noticeScopeRef.current = null;
          setNoticeSequence(0);
          setNoticeStep("idle");
        }
      }

      /*
       * ── 引擎接线 ──
       * 四个入口（按下 / 拖动 / 松手 / 键盘）**只改 m.target 与 m.vPtr**，
       * 绝不写 m.x / m.v / m.a —— 这是整套模型的命门：
       * 一旦谁重置了运动状态，就退化成"取消旧动画播新动画"，割裂感立刻回来。
       */
      var motionRef = React.useRef(null);
      var frameRef = React.useRef(null);
      var lastTsRef = React.useRef(0);
      var lastPtrPctRef = React.useRef(null);
      /**
       * **上次 pointermove 的时刻**。单独用一个 ref，不能复用 lastTsRef ——
       * 后者是"上一帧的时刻"（帧循环每帧都改它），拿它算指针速度会得到错的 dt；
       * 而衰减判定要的正是"距上次真实指针事件过了多久"。
       */
      var lastPointerAtRef = React.useRef(0);
      /** 松手后"决定的档位"：吸附过程中档位标签要冻结在它上面，不能跟着中间位置跳。 */
      var snapIndexRef = React.useRef(null);
      var modelIdentityRef = React.useRef({ key: liveLevelKey, access: access });
      React.useEffect(function () {
        if (modelIdentityRef.current.key === liveLevelKey && modelIdentityRef.current.access === access) return;
        modelIdentityRef.current = { key: liveLevelKey, access: access };
        var pending = commitRef.current;
        pending.queued = null;
        if (pending.inFlight !== null && pending.inFlight.watchdogTimer !== null) clearTimeout(pending.inFlight.watchdogTimer);
        pending.inFlight = null;
        clearOptimistic();
        setBusy(false);
        setError(null);
        discardPointerDrag();
        lastValidIndexRef.current = Math.max(0, committedIndex);
      }, [liveLevelKey, commitRef]);

      /** 懒建引擎：以当前显示位置为起点（**不是**从 0 或从档位点）。 */
      function ensureMotion() {
        if (motionRef.current === null) {
          var x0 = (draftRef.current !== null && typeof draftRef.current.pct === "number")
            ? draftRef.current.pct : shownPct;
          motionRef.current = { x: x0, v: 0, a: 0, target: x0, vPtr: 0 };
        }
        return motionRef.current;
      }

      /** 吸附过程中：档位冻结在决定的那个；拖动中：档位跟着位置走。 */
      function draftIndexFor(m) {
        if (draggingRef.current) return indexFromPct(m.x, levelCount);
        return snapIndexRef.current !== null ? snapIndexRef.current : indexFromPct(m.x, levelCount);
      }

      function publishMotion(m) {
        var index = draftIndexFor(m);
        var dragging = draggingRef.current;
        var prev = draftRef.current;
        if (prev && prev.pct === m.x && prev.index === index && prev.dragging === dragging) return;
        var level = levelsRef.current[index];
        var energy = displayEnergyFor(level, m.x);
        var next = { pct: m.x, index: index, dragging: dragging, energy: energy };
        draftRef.current = next;
        if (!prev || prev.index !== index || prev.dragging !== dragging || !!prev.energy !== !!energy) {
          setMotionState(next);
          return;
        }
        if (!holdRef.current) paintMotion(m.x, energy);
      }

      // One writer for continuous frames, settled positions and host rollbacks.
      // React may skip an unchanged style prop even when a drag moved the knob.
      function paintMotion(pct, amount, join) {
        var rail = railRef.current;
        if (!rail) return;
        var x = knobOffsetOf(pct, join);
        thumbRef.current.style.transform = "translateX(" + x + ")";
        visualsRef.current.style.clipPath = "inset(0 calc(100% - " + x + ") 0 0 round 12px 0 0 12px)";
        rail.style.setProperty("--ces-energy", String(amount));
        tracePush({ k: "s", inst: __cesInstanceId, t: Math.round(nowMs()), shown: Math.round(pct * 10000) / 10000 });
      }

      React.useLayoutEffect(function () {
        // Joining the Goal button takes ownership of the thumb, even if the
        // preceding animation was moving towards the same native "max" ID.
        if (draft && !draggingRef.current && (persistent || !draftIsCurrentIntent)) discardPointerDrag();
        paintMotion(persistent || hold ? 1 : shownPct, energy, persistent ? 34 : hold ? KNOB_RADIUS : 0);
      });

      /**
       * 启动帧循环（幂等：已在跑就直接返回）。
       * dt 用**真实帧间隔**并夹到 MAX_FRAME_DT，避免切标签回来时一帧跳一大段。
       */
      function startFrames() {
        if (frameRef.current !== null) return;
        lastTsRef.current = nowMs();
        var step = function (ts) {
          frameRef.current = null;   // 诊断：能走到这里通常是卸载/重挂载
          var m = motionRef.current;
          if (m === null) return;
          var p = motionParamsForMode();
          var dt = Math.min(MAX_FRAME_DT, Math.max(0.001, (ts - lastTsRef.current) / 1000));
          lastTsRef.current = ts;
          // ⚠️ 每帧先让**陈旧的指针速度**衰减（见 decayPointerSpeed 的注释）：
          // 指针停下后不再有 pointermove，vPtr 若不衰减就会冻结成一个恒定的力，
          // 而且让下面的到位判定永远不成立（循环空转）。
          // 注意这里用**距上次 pointermove 的实际时长**（不是帧间隔 dt）——
          // dt 每帧都被重置成 ~16ms，永远跨不过 33ms 的保鲜期，等于没衰减。
          var sincePointer = (ts - lastPointerAtRef.current) / 1000;
          m.vPtr = decayPointerSpeed(m.vPtr, sincePointer, POINTER_STALE_S, POINTER_SPEED_TAU);
          // The short release in the reference takes ~160 ms between 10% and 90%.
          motionStep(m, !draggingRef.current && p === MOTION ? dt * .48 : dt, p);
          if (motionSettled(m, p)) {
            // 到位：精确落到目标（消除浮点残差）
            m.x = m.target;
            m.v = 0;
            m.a = 0;
            if (!draggingRef.current) {
              // The visible selection already includes the queued intent. Never
              // keep an old spring alive after the host has rejected that intent.
              tracePush({ k: "settle-clear", inst: __cesInstanceId });
              motionRef.current = draftRef.current = snapIndexRef.current = null;
              setMotionState(null);
              return;
            }
            // Keep sampling a held pointer so a slow move does not lose its first frame.
          }
          publishMotion(m);
          frameRef.current = scheduleFrame(step);
        };
        frameRef.current = scheduleFrame(step);
      }

      function dragRect() {
        var track = trackRef.current;
        if (!track) return null;
        var owner = activePointerRef.current || infinityPress.current;
        if (!owner.rect) owner.rect = track.getBoundingClientRect();
        return owner.rect;
      }

      function pctAt(clientX) {
        var rect = dragRect();
        if (!rect) return null;
        // 与视觉几何一致：指针落点映射到"旋钮圆心能到的那一段"，所以拖到最左/最右必定命中端点档位。
        var usable = rect.width - KNOB_RADIUS * 2;
        if (!(usable > 0)) return null;
        return clamp01((clientX - rect.left - KNOB_RADIUS) / usable);
      }

      /** 吞掉事件：滑条在官方的 <button> 里，不能让拖动触发那一行的 onClick（会跳进等级列表）。 */
      function swallow(event) {
        if (event && typeof event.stopPropagation === "function") event.stopPropagation();
      }

      /** 拖动落点：只改 target（**不碰 x/v/a**），并按指针速度更新前馈。 */
      function moveTo(clientX) {
        if (levelCount === 0) return;
        var pct = pctAt(clientX);
        if (pct === null) return;
        var m = ensureMotion();
        // 指针速度（EMA 平滑防抖）：用于前馈 + 松手外推。
        // ⚠️ 时间基准必须用**上次 pointermove 的时刻**（lastPointerAtRef），
        // 不能用 lastTsRef —— 后者是帧循环的帧时刻，两次 pointermove 之间可能夹着
        // 若干帧，拿它算 dt 会把速度算错（实测偏低，导致前馈失效）。
        var now = nowMs();
        var dtPtr = (now - lastPointerAtRef.current) / 1000;
        if (lastPtrPctRef.current !== null && dtPtr > 0.001) {
          var raw = (pct - lastPtrPctRef.current) / dtPtr;
          m.vPtr = m.vPtr * (1 - POINTER_SPEED_EMA) + clampAbs(raw, MOTION.vmax) * POINTER_SPEED_EMA;
        }
        lastPtrPctRef.current = pct;
        lastPointerAtRef.current = now; // ← 记录真实事件时刻（衰减判定也用它）
        // 三种模式的分岔点：只有「快速动画」是**不跟手**的（复刻 Codex，实测如此）。
        var fastMode = motionMode() === "fast";
        if (fastMode) {
          // 不跟手：目标永远是"档位格"，指针只在**越过判定线**时才把档位推进一格
          // （前进 1/3、后退 2/3，滞回；见 detentTargetIndex）。
          // 于是观感 = 旋钮停在格子上，一格一格跳，与 Codex 录屏一致。
          var pos = pct * Math.max(1, levelCount - 1);
          var curDetent = detentIndexRef.current;
          if (!(curDetent >= 0)) curDetent = indexFromPct(m.target, levelCount);
          curDetent = detentTargetIndex(pos, curDetent, levelCount, DETENT_THIRD);
          detentIndexRef.current = curDetent;
          m.target = pctFromIndex(curDetent, levelCount);
        } else {
          m.target = pct; // ← 唯一被改的东西
        }
        // Dragging is preview only. Release, keyboard and reset own the write.
        startFrames();
      }

      function ownsPointer(event) {
        return activePointerRef.current !== null && event && event.pointerId === activePointerRef.current.id;
      }

      function clearHold() {
        if (!holdRef.current) return;
        clearTimeout(holdRef.current.timer);
        holdRef.current = null;
        setHold(null);
      }

      // A short pull connects the circles. A sustained pull arms Goal, only release commits.
      function pullToInfinity(clientX) {
        if (!tools || !trackRef.current) return;
        var right = dragRect().right;
        if (clientX < right + 3) { clearHold(); return; }
        if (holdRef.current) return;
        var link = { stage: "pull" };
        holdRef.current = link;
        setHold(link.stage);
        link.timer = setTimeout(function () {
          link.stage = "hold";
          setHold(link.stage);
          link.timer = setTimeout(function () {
            link.stage = "ready";
            setHold(link.stage);
          }, 950);
        }, 150);
      }

      function showSettings(event) {
        if (event) {
          event.preventDefault(); event.stopPropagation();
          if (event.isPrimary === false || holdRef.current || (draggingRef.current && event.pointerId > 0 && !ownsPointer(event))) return;
        }
        var mounted = bridgeRef.current && bridgeRef.current.host();
        if (!mounted || !trackRef.current) return;
        cancelGoal();
        discardPointerDrag();
        openSettingsPanel(trackRef.current.getBoundingClientRect(), mounted.trigger);
      }

      function clearPointerDrag() {
        clearHold();
        var active = activePointerRef.current;
        if (active) clearTimeout(active.timer);
        // 先清除状态，再释放捕获：同步触发的 lostpointercapture 不得重复结算。
        activePointerRef.current = null;
        draggingRef.current = false;
        buttonDownRef.current = false;
        try {
          if (active && active.target && typeof active.target.releasePointerCapture === "function") {
            active.target.releasePointerCapture(active.id);
          }
        } catch (error) { /* 指针已被浏览器释放或节点已移除 */ }
      }

      function discardPointerDrag() {
        infinityClick.current = null;
        infinityPress.current = null;
        clearPointerDrag();
        cancelFrame(frameRef.current);
        frameRef.current = null;
        draftRef.current = null;
        snapIndexRef.current = null;
        motionRef.current = null;
        setMotionState(null);
      }

      function endDrag(event) {
        if (!draggingRef.current || !ownsPointer(event)) return;
        // Native slider capture loss settles, but it must never opt into a Goal.
        if (holdRef.current && event.type !== "pointerup") { discardPointerDrag(); return; }
        var armed = holdRef.current && holdRef.current.stage === "ready";
        var m = ensureMotion();
        // A popup can translate without a resize or scroll. Reconcile once at
        // release, without treating a layout shift as pointer velocity.
        if (event.type === "pointerup" && Number.isFinite(event.clientX) && trackRef.current) {
          var old = activePointerRef.current.rect;
          activePointerRef.current.rect = null;
          var rect = dragRect();
          if (!old || old.left !== rect.left || old.width !== rect.width) {
            m.target = pctAt(event.clientX) ?? m.target;
            m.vPtr = 0;
            detentIndexRef.current = -1;
          }
          if (event.clientX < rect.right + 3) armed = false;
        }
        tracePush({ k: "endDrag-enter", inst: __cesInstanceId, dragging: draggingRef.current, buttonDown: buttonDownRef.current });
        clearPointerDrag();
        // ⚠️ 这里**必须**读 ref，不能读闭包变量：
        //    窗口级 pointerup 安全网是"挂载时绑定一次"的长寿闭包，直接读闭包里的
        //    levelCount/levels 会永远停在**首次渲染**（那时 levelCount 还是 0）✗ → 每次松手都
        //    release-abort → 不写回 → 显示交还旧档位 = "点一下顿一下"。
        var levelCountNow = levelCountRef.current;
        var levelsNow = levelsRef.current;
        // 档位列表真的为空（从未就绪）时仍然不能落点：indexFromPct(pct, 0) 恒返回 0。
        if (!(levelCountNow > 0) || !levelsNow || levelsNow.length < levelCountNow) {
          tracePush({ k: "release-abort", why: "levelCount=0", mTarget: Math.round(m.target * 10000) / 10000 });
          return;
        }
        tracePush({ k: "pre-release", mTarget: Math.round(m.target * 10000) / 10000, mX: Math.round(m.x * 10000) / 10000, vPtr: Math.round(m.vPtr * 1000) / 1000, levelCount: levelCountNow, projS: (typeof RELEASE_PROJECT_S === "undefined" ? "undef" : RELEASE_PROJECT_S), idxNow: indexFromPct(m.target, levelCountNow) });
        // 落点决策**与动画无关**：一律按指针速度外推。
        // （曾经让 reduced 分支跳过外推 —— 那是错的：无障碍设置只该改"怎么动"，
        //   不该改"落在哪一档"，否则同一个拖动在两种设置下结果不同。）
        var idx;
        if (motionMode() === "fast") {
          // 快速动画：拖动中目标已经推到格子上，松手不再外推。
          idx = detentIndexRef.current >= 0 ? detentIndexRef.current : indexFromPct(m.target, levelCountNow);
          idx = Math.max(0, Math.min(levelCountNow - 1, idx));
        } else {
          idx = releaseIndexFor(m.target, m.vPtr, levelCountNow);
        }
        m.vPtr = 0;
        m.target = pctFromIndex(idx, levelCountNow);
        snapIndexRef.current = idx;
        // 写回与视觉无关（档位已由指针决定），所以**松手瞬间就发**。
        if (armed) choosePersistent();
        else if (idx >= 0 && idx < levelCountNow) requestCommit(levelsNow[idx].id, false, idx);
        tracePush({ k: "release", idx: idx, x: Math.round(m.x * 10000) / 10000, target: Math.round(m.target * 10000) / 10000, eff: Math.round(effectivePct * 10000) / 10000, showIdx: snapIndexRef.current });
        publishMotion(m);
        startFrames();
      }

      function onTrackPointerDown(event) {
        if (interactionLocked || event.isPrimary === false || draggingRef.current || (infinityPress.current && infinityPress.current.id !== event.pointerId) || typeof event.pointerId !== "number" || (event.type !== "pointermove" && event.button !== undefined && event.button !== 0)) return;
        swallow(event);
        cancelGoal();
        var active = activePointerRef.current = { id: event.pointerId, target: event.currentTarget, x: event.clientX, y: event.clientY, rect: infinityPress.current?.rect };
        if (event.type === "pointerdown") active.timer = setTimeout(showSettings, 600);
        draggingRef.current = true;
        buttonDownRef.current = true;
        // 快速动画：按下即把"当前格"对齐到指针所在格（点击远处 = 直接跳到那一档）。
        detentIndexRef.current = -1;
        if (motionMode() === "fast") {
          var p0 = pctAt(event.clientX);
          if (p0 !== null && levelCount > 0) detentIndexRef.current = indexFromPct(p0, levelCount);
        }
        snapIndexRef.current = null;
        try {
          if (event.currentTarget && typeof event.currentTarget.setPointerCapture === "function" && event.pointerId !== undefined) {
            event.currentTarget.setPointerCapture(event.pointerId);
          }
        } catch (error) { /* 指针捕获失败不影响拖动 */ }
        // 按下 = **召唤**：目标改成指针位置，但 x/v/a 全部保留（不是"抓住滑块"，没有抓取偏移）。
        lastPtrPctRef.current = null;
        moveTo(event.clientX);
      }

      function onTrackPointerMove(event) {
        if (!draggingRef.current || !ownsPointer(event)) return;
        // 没按着键 ⇒ 不是拖动（松手瞬间的合并事件 / pointerup 丢失的残留状态）。
        // 只忽略、不结束：在这里 endDrag() 会导致"先往左再回正"那种抽搐。
        if (event && event.buttons === 0 && buttonDownRef.current !== true) return;
        swallow(event);
        pullToInfinity(event.clientX);
        var active = activePointerRef.current;
        if (holdRef.current || Math.abs(active.x - event.clientX) > 6 || Math.abs(active.y - event.clientY) > 6) clearTimeout(active.timer);
        moveTo(event.clientX);
      }

      var infinityPress = React.useRef(null);
      // The fixed popup follows the composer. Only geometry changes invalidate a gesture.
      React.useEffect(function () {
        var track = trackRef.current;
        if (!track || !host) return;
        function invalidate(event) {
          if (event.type === "scroll" && event.target !== document
            && !event.target.contains?.(track) && !event.target.contains?.(host.trigger)) return;
          if (activePointerRef.current) activePointerRef.current.rect = null;
          if (infinityPress.current) infinityPress.current.rect = null;
        }
        var resize = window.ResizeObserver && new window.ResizeObserver(invalidate);
        resize?.observe(track);
        window.addEventListener("resize", invalidate);
        window.addEventListener("scroll", invalidate, true);
        return function () {
          resize?.disconnect();
          window.removeEventListener("resize", invalidate);
          window.removeEventListener("scroll", invalidate, true);
        };
      }, [host]);
      var infinityClick = React.useRef(null);
      function onInfinityDown(event) {
        if (draggingRef.current || infinityPress.current || event.button !== 0 || interactionLocked || event.isPrimary === false) return;
        swallow(event);
        infinityClick.current = null;
        infinityPress.current = { id: event.pointerId, moved: false };
        if (event.currentTarget.setPointerCapture) event.currentTarget.setPointerCapture(event.pointerId);
      }
      function onInfinityMove(event) {
        var press = infinityPress.current;
        if (!press || press.id !== event.pointerId || !event.buttons || !trackRef.current) return;
        if (!press.moved && event.clientX < dragRect().right) {
          press.moved = true;
          onTrackPointerDown(event);
        }
        if (press.moved) onTrackPointerMove(event);
      }
      // Only a matched, unmoved press or an accessible keyboard click can toggle.
      function onInfinityEnd(event) {
        var press = infinityPress.current;
        if (!press || press.id !== event.pointerId) return;
        infinityPress.current = null;
        if (press.moved) endDrag(event);
        else if (event.type === "pointerup") {
          var box = event.currentTarget.getBoundingClientRect();
          if (event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom) {
            // A touch synthesizes click after release. Wait for it before
            // resizing the card so it cannot land on a different native row.
            infinityClick.current = event.pointerId;
          }
        }
      }
      function onInfinityClick(event) {
        swallow(event);
        var id = infinityClick.current;
        infinityClick.current = null;
        if (!draggingRef.current && (!event.detail || (id !== null && (event.nativeEvent.pointerId == null || id === event.nativeEvent.pointerId)))) togglePersistent();
      }
      function togglePersistent() {
        if (interactionLocked) return;
        if (goalRef.current) { cancelGoal(); return; }
        if (!persistent) { choosePersistent(); return; }
        if (!removeUntouchedGoal()) {
          setError(host.english ? "Edit the command or stop the current Goal in DSH." : "请在输入框编辑命令，或在 DSH 中结束当前目标。");
          return;
        }
        requestCommit(topLevel.id, false, levelCount - 1);
      }

      function onKeyDown(event) {
        if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) { showSettings(event); return; }
        if (event.key === "Tab" && event.shiftKey) {
          event.preventDefault(); event.stopPropagation(); host.row.focus(); return;
        }
        if (event.key === "Escape") {
          cancelGoal();
          discardPointerDrag();
          return;
        }
        if (interactionLocked) return;
        var key = event.key;
        var index = draftRef.current !== null ? draftRef.current.index : shownIndex;
        var next = null;
        if (key === "ArrowLeft" || key === "ArrowDown") next = Math.max(0, index - 1);
        else if (key === "ArrowRight" || key === "ArrowUp") next = Math.min(levelCount - 1, index + 1);
        else if (key === "Home") next = 0;
        else if (key === "End") next = levelCount - 1;
        else return; // Escape / Enter / Tab 交给官方菜单自己处理
        swallow(event);
        if (typeof event.preventDefault === "function") event.preventDefault();
        infinityPress.current = null;
        if (draggingRef.current) clearPointerDrag();
        // 键盘改档沿用同一个运动状态。
        var m = ensureMotion();
        var targetPct = pctFromIndex(next, levelCount);
        snapIndexRef.current = next;
        m.target = targetPct;
        m.vPtr = 0;
        publishMotion(m);
        startFrames();
        requestCommit(levels[next].id, false, next);
      }

      // Discard captures and motion with the panel, including a switch to the model list.
      React.useEffect(function () { return discardPointerDrag; }, [host && host.container]);

      var tickNodes = [];
      for (var t = 0; t < levelCount; t += 1) {
        tickNodes.push(React.createElement("span", {
          key: "tick-" + (levels[t].displayKey || levels[t].id) + "-" + t,
          className: "ces-tick",
          "data-ces-part": "tick",
          "data-on": t <= shownIndex ? "1" : "0",
          style: { left: knobOffsetOf(pctFromIndex(t, levelCount)) },
        }));
      }

      var field = persistent ? "persistent" : holding ? "hold" : energyOn ? "ultra"
        : boost && shownLevel && !isOffLevel(shownLevel) ? "dust" : null;
      var dustFraction = field === "dust" ? pctFromIndex(shownIndex, levelCount) : 1;
      React.useEffect(function () {
        if (!host || !starsLayerRef.current || !window.ResizeObserver) return;
        var renderer = fieldRef.current = mountField(starsLayerRef.current);
        return function () {
          renderer.dispose();
          fieldRef.current = null;
        };
      }, [host, access]);

      React.useEffect(function () {
        // Only mode changes cross the worker boundary. Clipping and opacity
        // follow the thumb in CSS, with no cross-thread round trip per move.
        fieldRef.current?.set(field && {
          mode: field, fast: boost, boost: STARFIELD_BOOST, still: reduceParticles,
          slowdown: effectiveReducedMotion ? REDUCED_MOTION_SLOWDOWN : 1,
          count: Math.max(1, levelCount - 1), fraction: dustFraction,
        });
      }, [host, access, field, boost, levelCount, dustFraction, reduceParticles, effectiveReducedMotion]);

      var ui = null;
      var headerUi = null;
      var modelNoticeUi = null;
      if (host !== null && host.container && levelCount > 0) {
        var costLabel = host.english ? (persistent ? "Consumes usage limits faster" : "Consumes usage faster") : "使用额度消耗更快";
        var holdLabel = host.english ? "Keep holding to enable" : "继续按住即可启用";
        var tone = persistent || holding ? "persistent" : ultra ? "ultra" : isOffLevel(shownLevel) ? "off" : "normal";
        if (host.modelNoticeContainer) modelNoticeUi = ReactDOM.createPortal(
          React.createElement("span", { className: "ces-model-notice", "data-ces-part": "model-notice", "data-ces-notice": holding ? "show-hint" : ultra ? "idle" : noticeStep, "aria-hidden": "true" }, holding ? holdLabel : costLabel),
          host.modelNoticeContainer);
        if (host.headerContainer) {
          var resetDisabled = interactionLocked || defaultEffortId(state) === null;
          headerUi = ReactDOM.createPortal(
            React.createElement("div", { className: "ces-header" },
              React.createElement("button", { type: "button", className: "ces-status", "data-ces-part": "boost", "aria-label": host.english ? (boost ? "Disable fast visual mode" : "Enable fast visual mode") : (boost ? "关闭快速动效" : "开启快速动效"), "aria-pressed": boost ? "true" : "false", onPointerDown: swallow, onKeyDown: resetKeyDown, onClick: toggleBoost },
                React.createElement("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, React.createElement("path", { d: "M13.4 2.3a1 1 0 0 1 1.7.9l-2 6.1h5.6a1.2 1.2 0 0 1 .9 2L9.9 21.7a1 1 0 0 1-1.7-.9l2.1-6.1H4.7a1.2 1.2 0 0 1-.9-2L13.4 2.3Z" }))),
              React.createElement("span", { className: "ces-level", "data-ces-part": "level", "aria-hidden": "true", "data-tone": tone, "data-hold": holding ? "1" : "0" },
                labelLevel ? labelLevel.name : "", labelLevel && !holding ? React.createElement("span", { className: "ces-level__actual" }, " (" + String(labelLevel.id).toLowerCase() + ")") : null),
              React.createElement("span", { className: "ces-cost", "aria-hidden": !ultra }, costLabel),
              React.createElement("button", { type: "button", className: "ces-reset", "data-ces-part": "reset", disabled: resetDisabled, "aria-label": host.english ? "Restore model default effort" : "恢复模型默认推理等级", title: host.english ? "Restore model default effort" : "恢复模型默认推理等级", onPointerDown: swallow, onKeyDown: resetKeyDown, onClick: resetEffort },
                React.createElement("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, React.createElement("path", { d: "M4 8a9 9 0 1 1-1 7M4 3v5h5" })))),
            host.headerContainer);
        }
        ui = ReactDOM.createPortal(
          React.createElement(
            "div",
            {
              ref: railRef,
              className: "ces-inline",
              "data-ces-part": "root",
              "data-energy": energyOn ? "1" : "0",
              "data-drag": draggingRef.current ? "1" : "0",
              "data-ultra": ultra ? "1" : "0",
              "data-link": hold === "pull" || holding ? hold : undefined,
              "data-join": persistent || hold || !draft ? "" : undefined,
              "data-persistent": persistent ? "1" : "0",
              "data-off": !persistent && isOffLevel(shownLevel) ? "1" : "0",
              "data-motion": effectiveReducedMotion ? "concise" : "full",
              "data-boost": boost ? "1" : "0",
              "data-reached-ticks": readSettings().reachedTicks,
              "data-busy": busy ? "1" : "0",
            },
            React.createElement("div", { className: "ces-rail" },
            React.createElement(
              "div",
              {
                ref: trackRef,
                className: "ces-track",
                "data-ces-part": "track",
                role: "slider",
                tabIndex: interactionLocked ? -1 : 0,
                "aria-label": host.english ? "Reasoning effort" : "推理等级",
                "aria-valuemin": 0,
                "aria-valuemax": Math.max(0, levelCount - 1),
                "aria-valuenow": persistent || holding ? levelCount - 1 : shownIndex,
                "aria-valuetext": holding ? holdLabel : displayIdText(labelLevel),
                "aria-disabled": interactionLocked ? "true" : undefined,
                "aria-keyshortcuts": "Home End ArrowLeft ArrowRight Shift+F10",
                onContextMenu: showSettings,
                onPointerDown: onTrackPointerDown,
                onPointerMove: onTrackPointerMove,
                onPointerUp: endDrag,
                onPointerCancel: endDrag,
                onLostPointerCapture: endDrag,
                onKeyDown: onKeyDown,
                onClick: swallow,
              },
              React.createElement("div", { className: "ces-visuals", "data-ces-part": "visuals", ref: visualsRef },
                React.createElement("div", {
                  className: "ces-fill", "data-ces-part": "fill",
                  "data-fill": isOffLevel(shownLevel) ? "gray" : energyOn ? "energy" : "blue",
                }),
                React.createElement("div", { className: "ces-energy", "data-ces-part": "energy" },
                  React.createElement("div", { className: "ces-energy__sweep", "data-ces-part": "sweep" })),
                React.createElement("div", {
                  className: "ces-stars", "data-ces-part": "stars", "data-field": field, ref: starsLayerRef, "aria-hidden": "true",
                })
              ),
              tickNodes,
              React.createElement("div", { className: "ces-motion", "data-ces-part": "motion", ref: thumbRef },
                React.createElement("div", { className: "ces-knob", "data-ces-part": "knob" })),
            ),
            tools ? React.createElement("button", {
              type: "button", className: "ces-infinity", "data-ces-part": "persistent", disabled: interactionLocked,
              "aria-label": "Persistent", "aria-pressed": persistent ? "true" : "false",
              "aria-description": host.english ? "Prepare a Goal. Enter a target and send it to start." : "准备持续目标，填写目标并发送后开始。",
              onPointerDown: onInfinityDown, onPointerMove: onInfinityMove,
              onPointerUp: onInfinityEnd, onPointerCancel: onInfinityEnd, onLostPointerCapture: onInfinityEnd,
              onKeyDown: resetKeyDown, onClick: onInfinityClick,
            }, React.createElement("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" },
              React.createElement("path", { d: "M12 12C9.9 9.2 8.7 6.9 5.9 6.9a5.1 5.1 0 0 0 0 10.2c2.8 0 4-2.3 6.1-5.1s3.3-5.1 6.1-5.1a5.1 5.1 0 0 1 0 10.2c-2.8 0-4-2.3-6.1-5.1Z" }))) : null,
            ),
            errorText_ !== null
              ? React.createElement("div", { className: "ces-error", "data-ces-part": "error", role: "status" }, errorText_)
              : null,
          ),
          host.container,
        );
      }

      // 锚点：不可见、不占位，只用来(1)拿住插槽给的 sessionId 上下文 (2)反查自己的 composer。
      return React.createElement("span", {
        ref: anchorRef,
        hidden: true,
        "data-ces-part": "anchor",
        "aria-hidden": "true",
      }, ui, headerUi, modelNoticeUi);
    }

    /* ════════════════════════════ 插件接线 ════════════════════════════ */

    /**
     * 三个服务都是官方客户端插件已经在用的（slots 不必说；sessions 与 modelDirectories
     * 是 client-ui-model-selection / client-ui-workspace 的既有注入面）。
     * 这里刻意**不**注入 locale / theme：多声明一个可能不存在的服务会让 fiber 停在
     * PENDING，代价远大于省下两行文案。
     *
     * ⚠️ 补充 `remote` / `remote.session`（参考实现的事故 #2）：
     *    接管官方那一席之后，本插件成了 `directoryFor()` 的**唯一调用方** —— Cordis 的服务访问
     *    跟着**调用方 ctx** 走，少声明这两个服务时，目录解析会在"会话作用域/绑定尚未就绪"时长期
     *    失败 → `modelDirectories.directoryFor(sessionId)` 拿不到目录 → **档位列表为空**
     *    （实测 `levelCount = 0`）→ 于是：拖动不开始 / 落点算成第 0 档 / 松手写回被放弃
     *    → 显示交还时跳一大截（用户看到的"松手抽搐 / 乱跳"就是这个）。
     *    诊断证据：`{"k":"release-abort","why":"levelCount=0"}` 出现 4 次。
     */
    var inject = ["slots", "sessions", "modelDirectories", "remote", "remote.session"];

    function apply(ctx) {
      installStyles();
      try {
        ctx.slots.inject(SLOT_NAME, function () {
          return ctx.slots.register(
            {
              name: SLOT_NAME,
              id: ENTRY_ID,
              order: ENTRY_ORDER,
              label: function () { return "Reasoning effort"; },
              // 会话 id 的第二条来路（标准 props 一般已经带了；两条都走 props.sessionId）。
              inject: function (sessionId) { return { sessionId: sessionId }; },
            },
            function SlotComponent(props) {
              return React.createElement(CodexEffortSlider, Object.assign({}, props, { __ctx: ctx }));
            },
          );
        });
      } catch (error) {
        // 注册失败只意味着这块控件不出现，绝不能连累宿主输入区。
        try { console.error("[dsh-codex-ui] 插槽注册失败，控件不会出现：", error); } catch (e) { /* 忽略 */ }
      }
    }

    installStyles();

    exports.apply = apply;
    exports.inject = inject;
    // 离线测试用的接缝（纯函数 + 桥 + 组件本身）。运行时无副作用。
    exports.__internals = {
      CSS: CSS,
      SLOT_NAME: SLOT_NAME,
      ENTRY_ID: ENTRY_ID,
      EFFORT_ROW_LABELS: EFFORT_ROW_LABELS,
      CodexEffortSlider: CodexEffortSlider,
      createMenuBridge: createMenuBridge,
      findEffortRow: findEffortRow,
      firstSpanText: firstSpanText,
      levelsOf: levelsOf,
      resolveLevels: resolveLevels,
      modelOf: modelOf,
      effectiveEffortId: effectiveEffortId,
      defaultEffortId: defaultEffortId,
      effectsEnabled: effectsEnabled,
      displayEnergyFor: displayEnergyFor,
      indexOfLevel: indexOfLevel,
      indexFromPct: indexFromPct,
      pctFromIndex: pctFromIndex,
      detentTargetIndex: detentTargetIndex,
      DETENT_THIRD: DETENT_THIRD,
      createStarfield: createStarfield,
      STARFIELD_BOOST: STARFIELD_BOOST,
      REDUCED_MOTION_SLOWDOWN: REDUCED_MOTION_SLOWDOWN,
      readSettings: readSettings,
      writeSettings: writeSettings,
      normalizeSettings: normalizeSettings,
      schemaDefaults: schemaDefaults,
      motionMode: motionMode,
      motionParamsForMode: motionParamsForMode,
      tracePush: tracePush,
      dumpTrace: dumpTrace,
      traceClear: traceClear,
      openSettingsPanel: openSettingsPanel,
      SETTINGS_SCHEMA: SETTINGS_SCHEMA,
      SETTINGS_VERSION: SETTINGS_VERSION,
      SETTINGS_KEY: SETTINGS_KEY,
      SETTINGS_EVENT: SETTINGS_EVENT,
      isOffLevel: isOffLevel,
      findValueElement: findValueElement,
      findSeatEffort: findSeatEffort,
      knobOffsetOf: knobOffsetOf,
      KNOB_RADIUS: KNOB_RADIUS,
      KNOB_SIZE: KNOB_SIZE,
      TRACK_HEIGHT: TRACK_HEIGHT,
      clamp01: clamp01,
      installStyles: installStyles,
      // ── 连续运动引擎（导出是为了让测试能注入固定 dt 精确断言）──
      MOTION: MOTION,
      MOTION_REDUCED: MOTION_REDUCED,
      MOTION_FAST: MOTION_FAST,
      RELEASE_PROJECT_S: RELEASE_PROJECT_S,
      POINTER_SPEED_EMA: POINTER_SPEED_EMA,
      POINTER_STALE_S: POINTER_STALE_S,
      POINTER_SPEED_TAU: POINTER_SPEED_TAU,
      motionStep: motionStep,
      motionSettled: motionSettled,
      decayPointerSpeed: decayPointerSpeed,
      releaseIndexFor: releaseIndexFor,
      clampAbs: clampAbs,
    };

    return module.exports;
  },
});
