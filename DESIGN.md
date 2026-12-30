---
version: alpha
name: 影语集
description: 明日方舟集成战略工具站的界面规范：深灰底、直角、一种强调色，用标签、数字和状态说话，少写句子。
last-verified: 2026-12-30
sources:
  - app/modules/Tool/DamageCalculator/layout/Setup.tsx
  - app/modules/Tool/DamageCalculator/layout/PhoneNavbar.tsx
  - app/modules/Tool/DamageCalculator/RelicSection/RelicPage.tsx
  - app/modules/Tool/DamageCalculator/RelicSection/relic-use.ts
  - app/styles/variable.css
  - app/styles/app.css
  - app/styles/yyj-fonts.css
  - app/styles/v41-controls.css
  - app/modules/RelicFree/Selector/SelectorBanner.tsx
  - app/modules/Tool/DamageCalculator/EnemySection/EnemyCard.tsx
  - app/modules/Tool/DamageCalculator/OperatorSection/OperatorConfig.tsx
  - app/routes/RootLayout.tsx
  - app/components/Icons/Svg.tsx
  - app/components/Loading.tsx
  - app/components/Modal/index.tsx
  - app/components/ui/Collapse.tsx
  - app/components/ui/HelpTip.tsx
  - app/components/ui/SegmentedControl.tsx
  - app/components/ui/Stepper.tsx
  - app/components/ui/Tag.tsx
  - app/components/ui/focus-ring.ts
  - app/modules/Tool/components/Shared.tsx
  - app/modules/Tool/components/SourceTip.tsx
  - app/modules/Tool/components/ToolButton.tsx
  - app/modules/Tool/components/ToolInput.tsx
  - app/modules/Tool/components/ToolSelect.tsx
  - app/modules/Tool/Autochess/components/BondTable.tsx
  - app/modules/Tool/BlackFlowMap/index.tsx
  - app/modules/Tool/DamageCalculator/utils.ts
  - app/modules/Tool/DamageCalculator/layout/CalculatorLayout.tsx
  - app/modules/Tool/DamageCalculator/layout/media.ts
  - app/modules/Tool/DamageCalculator/layout/parts.tsx
  - app/modules/Tool/DamageCalculator/use-live-text.ts
  - app/modules/Tool/DamageCalculator/OperatorSection/DamageResult.tsx
  - app/modules/Tool/DamageCalculator/OperatorSection/OperatorPicker.tsx
  - app/modules/Tool/DamageCalculator/OperatorSection/ResultSimple.tsx
  - app/modules/Tool/DamageCalculator/OperatorSection/ScenarioOptions.tsx
  - app/modules/Tool/DamageCalculator/OperatorSection/result-parts.tsx
  - app/modules/Tool/DamageCalculator/RelicSection/FooterPanel.tsx
  - app/modules/Tool/DamageCalculator/RelicSection/RelicCard.tsx
  - app/modules/Tool/DamageCalculator/RelicSection/RelicLibrary.tsx
  - app/modules/Tool/DamageCalculator/RelicSection/ResetButton.tsx
  - app/modules/Tool/DamageCalculator/RelicSection/Shared.tsx
  - app/modules/Tool/DamageCalculator/TopicSpecSection/TopicSpecSelector.tsx
  - app/modules/TopNav/LoginModal.tsx
  - app/utils/date.ts
  - docs/glossary.md
colors:
  # primary 就是 --ak-blue；on-primary、white 是黑和白。
  # 其余的名字和 app/styles/variable.css 里的变量名相同
  primary: "#18D1FF"
  on-primary: "#000000"
  white: "#FFFFFF"
  black-gray: "#181818"
  black-gray-70: "rgba(24, 24, 24, 0.7)"
  dark-gray: "#242424"
  mid-gray: "#4E4E4E"
  light-mid-gray: "#9A9A9A"
  light-gray: "#D9D9D9"
  ak-deep-blue: "#0691CD"
  ak-red: "#EB3333"
  ak-dark-red: "#C21619"
  ak-purple: "#D533EB"
  ak-dark-purple: "#B116BF"
  warning-yellow: "#FACC15"
  damage-true: "#FADD00"
  damage-element: "#3DBE63"
typography:
  display:
    fontFamily: Inter, ui-sans-serif, system-ui, sans-serif
    fontSize: 2.5rem
    fontWeight: 700
    lineHeight: 1.1
  headline:
    fontFamily: Inter, ui-sans-serif, system-ui, sans-serif
    fontSize: 1.5rem
    fontWeight: 700
    lineHeight: 1.33
  title:
    fontFamily: Inter, ui-sans-serif, system-ui, sans-serif
    fontSize: 1.25rem
    fontWeight: 700
    lineHeight: 1.4
  body:
    fontFamily: Inter, ui-sans-serif, system-ui, sans-serif
    fontSize: 1rem
    fontWeight: 400
    lineHeight: 1.5
  body-strong:
    fontFamily: Inter, ui-sans-serif, system-ui, sans-serif
    fontSize: 1rem
    fontWeight: 700
    lineHeight: 1.5
  label:
    fontFamily: Inter, ui-sans-serif, system-ui, sans-serif
    fontSize: 0.875rem
    fontWeight: 400
    lineHeight: 1.43
  label-strong:
    fontFamily: Inter, ui-sans-serif, system-ui, sans-serif
    fontSize: 0.875rem
    fontWeight: 700
    lineHeight: 1.43
  caption:
    fontFamily: Inter, ui-sans-serif, system-ui, sans-serif
    fontSize: 0.75rem
    fontWeight: 400
    lineHeight: 1.33
  numeral-hero:
    fontFamily: YYJ Digits, sans-serif
    fontSize: 4rem
    fontWeight: 450
    lineHeight: 1.1
  numeral-lg:
    fontFamily: YYJ Digits, sans-serif
    fontSize: 1.75rem
    fontWeight: 450
    lineHeight: 1.2
  numeral-md:
    fontFamily: YYJ Digits, sans-serif
    fontSize: 1.25rem
    fontWeight: 450
    lineHeight: 1.4
  numeral-sm:
    fontFamily: YYJ Digits, sans-serif
    fontSize: 0.875rem
    fontWeight: 450
    lineHeight: 1.43
rounded:
  none: 0px
  tag: 4px
  full: 9999px
spacing:
  xs: 0.25rem
  sm: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  2xl: 2rem
  3xl: 4rem
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: ease
  expand:
    duration: 200ms
    delay: 0ms
    timingFunction: ease-in-out
  surface-enter:
    duration: 300ms
    delay: 0ms
    timingFunction: ease-in-out
components:
  section-title:
    textColor: "{colors.white}"
    typography: "{typography.headline}"
    height: 3rem
  text-toggle:
    textColor: "{colors.white}"
    typography: "{typography.label-strong}"
  text-toggle-selected:
    textColor: "{colors.primary}"
  tab-bar:
    backgroundColor: "{colors.black-gray}"
    textColor: "{colors.white}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.none}"
    height: 2.5rem
  tab-bar-selected:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
  segmented-control:
    backgroundColor: "{colors.black-gray}"
    textColor: "{colors.light-gray}"
    typography: "{typography.label-strong}"
    rounded: "{rounded.none}"
    height: 2.5rem
  segmented-control-selected:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
  panel:
    backgroundColor: "{colors.black-gray-70}"
    textColor: "{colors.white}"
    rounded: "{rounded.none}"
    padding: "{spacing.lg}"
  stat-cell:
    backgroundColor: "{colors.black-gray}"
    textColor: "{colors.white}"
    typography: "{typography.label-strong}"
    rounded: "{rounded.none}"
    padding: "{spacing.sm}"
    height: 2.75rem
  stat:
    textColor: "{colors.white}"
    typography: "{typography.numeral-lg}"
  stat-hero:
    textColor: "{colors.primary}"
    typography: "{typography.numeral-hero}"
  damage-mark-physical:
    backgroundColor: "{colors.ak-red}"
    textColor: "{colors.on-primary}"
    size: 1rem
  damage-mark-arts:
    backgroundColor: "{colors.ak-purple}"
    textColor: "{colors.on-primary}"
    size: 1rem
  damage-mark-true:
    backgroundColor: "{colors.damage-true}"
    textColor: "{colors.on-primary}"
    size: 1rem
  damage-mark-element:
    backgroundColor: "{colors.damage-element}"
    textColor: "{colors.on-primary}"
    size: 1rem
  tag:
    backgroundColor: "{colors.mid-gray}"
    textColor: "{colors.white}"
    typography: "{typography.caption}"
    rounded: "{rounded.tag}"
    padding: "{spacing.sm}"
    height: 1.25rem
  tag-warning:
    backgroundColor: "{colors.warning-yellow}"
    textColor: "{colors.on-primary}"
  tag-red:
    backgroundColor: "{colors.ak-dark-red}"
    textColor: "{colors.white}"
  tag-purple:
    backgroundColor: "{colors.ak-dark-purple}"
    textColor: "{colors.white}"
  help-tip:
    textColor: "{colors.light-mid-gray}"
    size: 1rem
  select:
    backgroundColor: "{colors.black-gray}"
    textColor: "{colors.white}"
    typography: "{typography.label-strong}"
    rounded: "{rounded.none}"
    padding: "{spacing.md}"
    height: 3rem
  select-option-hover:
    backgroundColor: "{colors.ak-deep-blue}"
    textColor: "{colors.on-primary}"
  text-field:
    backgroundColor: "{colors.black-gray}"
    textColor: "{colors.white}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    padding: "{spacing.md}"
    height: 3rem
  number-field:
    backgroundColor: "{colors.black-gray}"
    textColor: "{colors.white}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.none}"
    padding: "{spacing.md}"
    height: 3rem
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.none}"
    padding: "{spacing.lg}"
    height: 2.5rem
  button-secondary:
    backgroundColor: "{colors.black-gray}"
    textColor: "{colors.white}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.none}"
    padding: "{spacing.lg}"
    height: 2.5rem
  button-danger:
    backgroundColor: "{colors.ak-dark-red}"
    textColor: "{colors.white}"
    typography: "{typography.body-strong}"
    rounded: "{rounded.none}"
    padding: "{spacing.lg}"
    height: 2.5rem
  dialog:
    backgroundColor: "#000000"
    textColor: "{colors.white}"
    rounded: "{rounded.none}"
    padding: "{spacing.xl}"
  drawer:
    backgroundColor: "rgba(68, 68, 68, 0.85)"
    textColor: "{colors.white}"
  collapse:
    backgroundColor: "{colors.black-gray}"
    textColor: "{colors.white}"
    typography: "{typography.label-strong}"
    rounded: "{rounded.none}"
    padding: "{spacing.lg}"
    height: 2.75rem
  data-table:
    backgroundColor: "{colors.black-gray-70}"
    textColor: "{colors.white}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "{spacing.md}"
  data-table-header:
    backgroundColor: "{colors.black-gray}"
    textColor: "{colors.light-mid-gray}"
    typography: "{typography.caption}"
  data-table-total:
    backgroundColor: "{colors.dark-gray}"
    textColor: "{colors.white}"
  empty-state:
    textColor: "{colors.light-gray}"
    typography: "{typography.body}"
  loading:
    textColor: "{colors.primary}"
    typography: "{typography.headline}"
    size: 3rem
---

# 影语集界面规范

写界面之前先看这一份。数值以文件头里的 token 为准，正文说明怎么用。改 `app/styles/` 或公共组件的外观时，同一个 PR 里改这一份。

## Overview

影语集给玩集成战略的人查关卡、看记录、算伤害。来的人熟悉游戏，要的是尽快找到那个数。

- 深灰网格底，上面压一层半透明的黑；直角；强调色只有一种蓝。画面里的颜色来自头像、藏品和关卡图，界面自己不抢。
- 内容可以密，但要分得清：靠底色深浅、字号、位置分层，不靠阴影和线框。
- **界面自己说话。** 能用标签、数字、颜色、位置、状态说清的，不写句子。拿不准时以这一条为准。

## Colors

灰分深浅，蓝色只给能点的、选中的和最要紧的一个数。

写样式用变量（`var(--ak-blue)`）或对应的类名（`bg-ak-blue`），不手写色值。`primary` 就是 `--ak-blue`，`on-primary` 是黑色；除了它们和 `white`，token 名就是变量名。

| token | 用在 |
| --- | --- |
| `primary` | 选中、主要按钮、区块标题下的线、链接、一块里唯一的主数 |
| `black-gray-70` | 底板 |
| `black-gray` | 底板里的格子、输入框、页签条，顶栏和底栏 |
| `dark-gray` | 格子里再分一层，表格的合计行，成片的选择按钮 |
| `mid-gray` | 1px 的线和描边、灰标签 |
| `white`、`light-gray`、`light-mid-gray` | 依次是正文和标题、标签名和次要文字、单位和占位字 |
| `ak-dark-red` | 铺底：危险按钮、红标签 |
| `ak-red` | 物理伤害；攻击力的数、关卡卡片和记录上的「紧急」、填错的框 |
| `ak-dark-purple` | 铺底：紫标签 |
| `ak-purple` | 法术伤害；关卡卡片和记录上的「带船」 |
| `damage-true`、`damage-element` | 真实伤害、元素伤害，不作别用 |
| `warning-yellow` | 要人留意的标签和图标 |
| `ak-deep-blue` | 只用在下拉选项悬停时的底 |

- 亮底（蓝、黄、伤害类型的四色）配黑字，深底（灰、`ak-dark-red`、`ak-dark-purple`）配白字。蓝底上不写白字。
- `light-mid-gray` 的字只放在底板和格子上，不直接放在页面背景上。
- 页面背景是 `app/routes/RootLayout.tsx` 里的两张网格图，新页面不另外铺底色。
- 不用 HeroUI 的 `default-*`、`danger`，不用 Tailwind 自带的 `gray-*`、`red-*`。

**伤害类型**用一个色块加名字表示，数字紧跟在右边。

| 类型 | 色块 |
| --- | --- |
| 物理 | `ak-red` |
| 法术 | `ak-purple` |
| 真实 | `damage-true` |
| 元素 | `damage-element` |

- 色块直角，主数下面的 10px，明细里的 6px。名字一定要写，不能只靠颜色分辨。
- 几种类型各占多少，用一条色带表示：按占比分段、段间不留缝，顺序固定是物、法、真、元。主数下面的色带高 6px，其余 4px。
- 实现：`app/modules/Tool/DamageCalculator/OperatorSection/result-parts.tsx` 的 `DamageType`（色块加名字）、`DamageBar`（色带）。

## Typography

正文、导航和普通表单沿用界面字体。只在原有展示字体的位置设置数字、英文或混排字形，保留同一控件内其余文字的字体顺序。

| token | 大小 | 类名 | 用在 |
| --- | --- | --- | --- |
| `display` | 2.5rem 粗 | `text-[2.5rem] font-bold` | 页面大标题：关卡名、赛事名 |
| `headline` | 1.5rem 粗 | `text-2xl font-bold` | 区块标题、弹窗标题 |
| `title` | 1.25rem 粗 | `text-xl font-bold` | 块里的小标题 |
| `body`、`body-strong` | 1rem | `text-base` | 正文、输入框；加粗的给按钮、页签、卡片上的名字 |
| `label`、`label-strong` | 0.875rem | `text-sm` | 标签名、表格、次要文字；加粗的给文字切换、数值格的名字 |
| `caption` | 0.75rem | `text-xs` | 状态标签、单位、表头、备注 |
| `numeral-hero` | 4rem | `yyj-digits text-[4rem]` | 一块里唯一的主数 |
| `numeral-lg` | 1.75rem | `yyj-digits text-[1.75rem]` | 其余大数 |
| `numeral-md` | 1.25rem | `yyj-digits text-xl` | 能改的属性、表格里要突出的数 |
| `numeral-sm` | 0.875rem | `yyj-digits text-sm` | 数值格、表格 |

- 字号只用这几档，不写 0.8rem、0.9rem 这类中间值，最小 0.75rem。
- 根字号会变：窗口 920px 以下是 14px，1120px 以上是 16px。字号、间距、尺寸一律写 rem；只有 1px、2px 的线和 4px 的圆角写 px。
- 没写字号的字固定是 16px，不跟着根字号变，所以正文也要写 `text-base`。
- 数字与数值符号用 `yyj-digits`（YYJ Duo 450，宽度轴 110，尺寸补偿 107%），英文用 `yyj-latin`（Outfit 500）。含两者的字段如难度水印、赛事名次用 `yyj-mixed`，由字体的字符范围分配标点。按字段选择，内容变化时保留同一套样式。数字宽度不等，动态数值靠左或靠右对齐。
- 无藏六主题英文副标题用 `yyj-topic-title`（Outfit 700，字距 1px，电脑 20px、手机 17.5px）。按词组自然换行。银凇止境的 Ǫ 使用内嵌的 YYJ Ogonek，复制和读屏时保留原文。
- `app/styles/app.css` 先载入 `yyj-fonts.css`，再载入 `v41-controls.css`。字号、变轴和宽度仅补偿一次。YYJ Duo 基于 League Spartan 修改，YYJ Ogonek 基于 Outfit 修改。随站点保留 [YYJ Duo 许可](public/licenses/OFL-YYJDuo.txt) 和 [Outfit 与补字许可](public/licenses/OFL-Outfit-latin.txt)。
- `HanSans`、`HanSerif` 是裁剪过的字体，缺字会变样，只留给导航、横幅和记录卡片上已有的字，新界面不用。

## Layout

页面一栏到底，每个区块占满整栏。

| 间距 | 大小 | 类名里的数 | 用在 |
| --- | --- | --- | --- |
| `xs` | 0.25rem | 1 | 图标和字、标签和它的框 |
| `sm` | 0.5rem | 2 | 格子之间、格子和状态标签的左右内边距 |
| `md` | 0.75rem | 3 | 输入框的内边距、表格单元格 |
| `lg` | 1rem | 4 | 底板的内边距、底板之间、标题到内容 |
| `xl` | 1.5rem | 6 | 弹窗、大段文字的内边距 |
| `2xl` | 2rem | 8 | 区块之间 |
| `3xl` | 4rem | 16 | 赛事详情这类长页面的区块之间 |

- 内容放进 `container`（在 `app/styles/app.css`），最大宽度和左右留白由它管，页面里不另写。
- 断点只用 Tailwind 的四个：640、768、1024、1280px。styled-components 里写 `@media (width < 768px)`，不写 `max-width: 767px`，系统缩放时窗口宽度会带小数。
- 同类控件排成等宽的栅格，每列 15rem，密的地方 10rem，放不下就换行。
- 同一行的控件一样高：输入和下拉 3rem，和它们排在一行的按钮也用 3rem。
- 窄屏上控件一行一到两个，页签换行，表格在自己的框里横着滚。页面本身不能横着滚。

## Elevation & Depth

平的，靠底色分层，不靠阴影。

| 层 | 底色 |
| --- | --- |
| 页面 | 背景图 |
| 底板 | `black-gray-70` |
| 格子、输入框、页签条 | `black-gray` |
| 格子里的小块 | `dark-gray` 或 `mid-gray` |

- 相邻两层的底色必须不同。`black-gray` 的块里再放 `black-gray` 的输入框，边就看不见了。
- 线都是 1px：区块标题下面用 `primary`，其余用 `mid-gray`。
- 发光只有两种：贴底的条朝上发蓝光 `0 -5px 10px 0 #18d1ff80`；选中的卡片描边外面 `0 0 4px 0 var(--ak-blue)`。
- 投影只有一种，给叠在背景图上的图片卡片：`4px 4px 6px 0 rgba(0, 0, 0, 0.25)`。
- `z-index` 只用这几个数：页面内的浮层和固定表头 10，顶栏 40，弹窗和下拉 50，抽屉 101，计算器底栏 105。

## Shapes

全部直角。

- HeroUI 的组件默认带圆角。`Button`、`Input`、`Select`、`Modal`、`Tooltip` 都要写 `radius="none"`，弹出的列表加 `rounded-none`。
- 例外只有两种：`Tag` 用 4px；攻略者、主办方、登录用户的头像和首页横幅的翻页圆点用 `full`。干员、敌人、队伍的头像都是方的。
- 盖在图上的状态可以用角标：右上角一个切角三角形，里面放一个数或一个字。

## Motion & Micro-interaction

动得少，动得快。

- 变色、变淡用 `state-change`，展开和箭头转动用 `expand`，整块淡入淡出用 `surface-enter`。
- 悬停：按钮降到 90% 不透明度，能点的文字和图标变 `primary`，列表里的一行换成 `mid-gray` 底（下拉的选项见 `Select`）。
- 键盘聚焦：描一圈 2px 的 `primary`。`app/styles/app.css` 去掉了浏览器自带的那一圈，组件要自己加，styled-components 里用 `app/components/ui/focus-ring.ts` 的 `focusRing`。
- 禁用：50% 不透明度，鼠标变成 `not-allowed`。
- 重新计算时留着旧的数，等得久了再降到 40% 不透明度，不清空、不闪。
- 会自己动的只有首页横幅和「进行中」的赛事，5 秒一张。其余不自动动，不做装饰动画。
- 用户设了 `prefers-reduced-motion` 时去掉过渡。

## Voice & Content Strategy

平白、短、准，写给熟悉游戏的人。

| 规则 | 不要这样 | 这样 |
| --- | --- | --- |
| 能用标签、数字、颜色、位置、状态说清的，不写句子 | 头像格子上面写「点击选择敌人」 | 标题「敌人」，选中的描蓝边 |
| 一个控件只有一个短标签，说清它是什么；不写怎么用、影响什么、不影响什么 | 「输出条件」后面写「只影响伤害结果，不改局内面板」 | 「输出条件」 |
| 标签写成名词，不带「选择」「是否」 | 「选择精英化阶段」「是否为伺烛客」 | 「精英化」「伺烛客」 |
| 用不上的、没做好的控件不显示 | 「按干员」点了没反应，提示「开发中，敬请期待」 | 做好之前不放 |
| 非解释不可的放标签旁的 `HelpTip`，一句话；正文里不放说明段落 | 上传框旁边用九十个字讲截图的要求 | 「整张地图界面的截图」加「示例」，其余进 `HelpTip` |
| 状态用 `Tag`，不用句子 | 「伤害计算器仍在内测快速迭代阶段，可能出现错误，请……」；「该藏品暂未生效」 | 「内测」；「未计入」 |
| 算不了、连不上：一句话说发生了什么，加一个按钮 | 「游戏数据加载失败，请刷新页面重试」 | 「游戏数据加载失败」，按钮「重试」 |
| 默认给简洁的一版，细节放「详细」里，两样不混 | 结果下面接着写「50.87 秒，造成伤害 121.26 次，单击 物理 1376.25、……」 | 简洁版只有 DPS 和总伤，时长、次数、单击在「详细」里 |
| 按钮写动作 | 「发现本地草稿，是否继续编辑？」配「否」「是」 | 「继续编辑」「重新开始」 |

**数字**

- 展示数值用 `yyj-digits`。单位跟在数字后面，隔一个空格，用 `caption`、`light-mid-gray`：`50.87 秒`。`%` 紧贴数字。
- 伤害、总量这类结果数，一千起加逗号。简洁版取整（`121,551`），详细版最多两位小数、去掉末尾的 0（`121,550.5`，不写成 `121550.50`）。
- 干员、敌人面板上的属性照游戏里的写法，不加逗号：攻击力 `1101`。
- 占比写整数百分比，不到 1% 的写 `<1%`。范围用「～」连接，没有数的格子写 `-`，不写 0。
- 日期写 `2026/12/25`，带时间的用 `app/utils/date.ts` 的 `formatDateTime`。

**用词**

| 用 | 不用 |
| --- | --- |
| 局外面板、局内面板、技能面板 | 面板（没说是哪一种） |
| 普攻期、技能期、周期 | 普攻、技能（当阶段名用的时候） |
| 物理、法术、真实、元素（伤害类型） | 真伤 |
| 藏品 | 收藏品 |
| 主题；难度，写成 `N18` | 肉鸽主题；难度选择、难度等级 |
| 敌人 | 敌方（「敌方情报」除外） |
| 生命上限、防御力、部署费用、再部署时间 | 最大生命值、防御、费用、再部署 |
| 思维负荷 | 思绪负荷 |
| 未计入（整件没有算）；部分计入（只算了一部分）；已停用（自己关掉的） | 暂未生效、没有算进结果 |

- 上面没写到的，属性名以 `app/modules/Tool/DamageCalculator/utils.ts` 的 `allowedBlackboardKeyMap` 为准，其余以 `docs/glossary.md` 为准。游戏里的原文照抄，不改词。
- 伤害结果叫 DPS 和总伤。无藏的记录有「攻略者」和「提交人」两种人，作战类型分普通、紧急、带船。
- 标签、按钮、状态末尾不加标点，不用感叹号。省略号写「…」，只用在正在做的事上：「识别中…」。

## Components

一个名字只对应一种样子。「实现」是能直接用的那一处；写着「还没有单独的组件」的，先照它给的那一处做。尺寸和颜色有出入时，以这里写的为准。

选中只有三种表示：文字变 `primary`；一格一格的按钮整块变成 `primary` 底黑字；带图或多行字的卡片描 1px `primary` 边。

图标用 `app/components/Icons/` 里的，一般 1rem 见方，颜色跟着字走；没有的照 `app/components/Icons/Svg.tsx` 加。

### SectionTitle 区块标题

- 用在：每个大块的开头，一块一个。
- 样子：高 3rem，`headline` 白字靠底，下面一条 1px 的 `primary` 线，离内容 1rem。名字后面可以跟 `Tag`，最右边可以放 `TextToggle` 或一个文字按钮。不写副标题。
- 实现：`app/modules/Tool/components/Shared.tsx` 的 `StyledTitle`。

### TextToggle 文字切换

- 用在：同一块内容换一种看法，2～4 项，比如「简洁、详细」「局外面板、局内面板、技能面板」。只有一项时不显示。
- 样子：`label-strong`，间隔 1rem，没有底色和下划线。选中 `primary`，没选中白色。每一项是真按钮，带 `aria-pressed`。
- 实现：在区块标题上的，用 `app/modules/Tool/components/Shared.tsx` 的 `StyledTitle`，选项传给 `modes`；别处用同一个文件的 `StyledModeSelector`、`StyledModeOption`，每一项外面包一个 `button`。

### TabBar 页签条

- 用在：换掉下面整页的内容，比如主题、区域、关卡分组。
- 样子：占满整栏，各项等宽、连在一起，高 2.5rem，`body-strong` 居中。`black-gray` 底白字，选中整块 `primary` 底黑字。放不下就换行。
- 实现：还没有单独的组件，照 `app/modules/Tool/BlackFlowMap/index.tsx` 最上面的区域条。

### SegmentedControl 分段按钮

- 用在：2～6 个互斥的短选项，比如「是、否」「1～6」。选项更多或更长用 `Select`；能同时选几个的不用它，用隔开 0.5rem 的选择按钮。
- 样子：标签在左边，`label-strong`、白色。各格连在一起，每格高 2.5rem（手机 2.75rem）、最窄 2.75rem，`black-gray` 底、`light-gray` 字；选中整块 `primary` 底黑字。选项是数字的用 `numeral-sm`。「紧急」选中时是 `ak-red` 底白字（选项写 `danger`）。
- 实现：`app/components/ui/SegmentedControl.tsx` 的 `SegmentedControl`，它不带标签；带标签、一排几个的，照 `app/modules/Tool/DamageCalculator/OperatorSection/ScenarioOptions.tsx`。

### Stepper 加减按钮

- 用在：档位多的连续整数，比如 0～10 层。6 档以内用 `SegmentedControl`。
- 样子：「− 数 / 上限 +」连成一条，高 30px，中间 `black-gray` 底，两头 `#393939` 底。到头的那一边置灰。没有上限的不写「/ 上限」。
- 中间的数能直接填：填的是整数就马上生效，超出的夹回边界；清空时还按原来的算，离开时换回来。
- 实现：`app/components/ui/Stepper.tsx` 的 `Stepper`。

### Panel 底板

- 用在：把一组控件或数字收在一起。
- 样子：`black-gray-70` 底，内边距 1rem（手机上可以收到 0.5rem），没有描边、圆角和阴影。里面的格子用 `black-gray`，隔 0.5rem。底板里不再套底板。
- 实现：还没有单独的组件。

### StatCell 数值格

- 用在：成排的属性，一个名字配一个数。
- 样子：高 2.75rem，`black-gray` 底，左右内边距 0.5rem。左边名字 `label-strong`，右边数字 `numeral-sm` 靠右。生命上限的数用 `primary`，攻击力的数用 `ak-red`，其余白色。
- 实现：还没有单独的组件。计算器的矮一些，见「伤害计算器」。

### Stat 大数

- 用在：一块里最要紧的结果。
- 样子：上面一行名字，`label`、`light-gray`；下面是数字。主数只有一个，`numeral-hero`、`primary`；其余 `numeral-lg`、白色。伤害数下面跟色带。数字不换行、不截断，放不下就降一档字号。
- 实现：还没有单独的组件，照 `app/modules/Tool/DamageCalculator/OperatorSection/ResultSimple.tsx` 的 `StyledNumber`：按所在的框宽算字号。

### Tag 状态标签

- 用在：跟在名字后面的状态，比如「内测」「计算中」「未计入」「3 个敌人合计」。不能点。
- 样子：`caption`，高 1.25rem，左右内边距 0.5rem，圆角 4px。平常灰底白字，要人留意的黄底黑字。关卡、敌人、赛事的类别另有两种：「紧急」「精英」「进行中」红底，「带船」「领袖」紫底，都是白字。
- 实现：`app/components/ui/Tag.tsx` 的 `Tag`，有灰、黄两种；红、紫两种还没有。

### HelpTip 标签旁的问号

- 用在：标签写不清、不解释就会选错的地方。一个标签最多一个，里面一句话。
- 样子：1rem 的圆圈问号，`light-mid-gray`，紧跟在标签后面。悬停、点一下、键盘聚焦都能打开。弹出的框是 `black-gray` 底、1px `mid-gray` 描边、直角、`caption`，最宽 18rem。
- 实现：`app/components/ui/HelpTip.tsx` 的 `HelpTip`。

### Select 下拉

- 用在：选项多于 6 个，或者名字长。
- 样子：标签在上面，`label`、`light-gray`。框高 3rem，`black-gray` 底、直角，值用 `label-strong`，右边一个箭头。弹出的列表也是直角，悬停的一项 `ak-deep-blue` 底黑字。选不了的项置灰，后面用小字写原因：「当前练度没有解锁」。
- 实现：`app/modules/Tool/components/ToolSelect.tsx` 的 `ToolSelect`。

### TextField 文本框

- 用在：填一行字。
- 样子：标签同 `Select`。框高 3rem，`black-gray` 底，左右内边距 0.75rem。占位字写格式或例子，`light-mid-gray`，不重复标签。填错时描 2px `ak-red`，下面用 `caption`、白色写错在哪。
- 实现：`app/modules/Tool/components/ToolInput.tsx` 的 `ToolInput`，它不带标签。

### NumberField 数字框

- 用在：填一个数。
- 样子：同 `TextField`，值加粗，单位或上限放在右边：`%`、`/ 90`。按回车或离开时才生效，超出范围的夹回边界，填的不是数字就恢复原来的值。计算器里的边填边生效，见「伤害计算器」。
- 实现：还没有单独的组件。

### Button 按钮

- 主要：`primary` 底黑字，一块最多一个。实现：还没有单独的组件，照顶栏的「登录」（在 `app/modules/TopNav/LoginModal.tsx`）。
- 次要：`black-gray` 底白字。放在弹窗或 `black-gray` 的块里时加 1px `mid-gray` 描边，不然看不出是按钮。实现：`app/modules/Tool/components/ToolButton.tsx` 的 `ToolButton`。
- 危险：`ak-dark-red` 底白字，只给清空、删除、覆盖。撤不回来的先用 `Dialog` 确认；能撤的不用确认，做完在 `Toast` 里给「撤销」。实现：`app/modules/Tool/DamageCalculator/RelicSection/Shared.tsx` 的 `StyledClearRelicsButton`。
- 高 2.5rem，左右内边距 1rem，`body-strong`，直角。文字写动作，二到四个字：清空、重试、上传图片。
- 「返回」「编辑」这类管整页的次要按钮贴着窗口右边。

### Dialog 弹窗

- 用在：要停下来确认，或者填几项就走。
- 样子：直角，黑底加网格图（`modal-background`），背后虚化。标题 `headline`，右上角关闭。按钮靠右，「取消」在左，主要按钮在右。确认用 `md`，表单和长文用 `3xl`，内容长了在弹窗里滚。
- 实现：`app/components/Modal/index.tsx` 的 `ModalTemplate`。

### Toast 提示条

- 用在：点了以后页面上看不出结果的，或者做完还能反悔的。
- 样子：深色，电脑上在右下角，手机上在顶部，3 秒后自己收起。一句话说发生了什么；能反悔的后面跟一个 `primary` 的文字按钮「撤销」，留 8 秒。页面有贴底的条时要停在它上面，不能盖住按钮。
- 实现：`react-toastify` 的 `toast`，容器在 `app/routes/RootLayout.tsx`。带「撤销」的照 `app/modules/Tool/DamageCalculator/RelicSection/ResetButton.tsx`；让开底栏照同目录 `FooterPanel.tsx` 的 `ToastAboveFooter`。

### Drawer 抽屉

- 用在：东西多、要边看边选，比如选藏品。
- 样子：铺满窗口，只露出底栏；半透明灰底，背后虚化；「返回」贴在右上角。选了立刻生效，不设「确定」。
- 实现：还没有单独的组件，照 `app/modules/Tool/DamageCalculator/TopicSpecSection/TopicSpecSelector.tsx` 的 `TopicSpecSelector`。藏品库另有样子，见「伤害计算器」。

### Collapse 折叠条

- 用在：多数人不看、但要查得到的内容。默认收起。
- 样子：整行是一个按钮，高 2.75rem，`black-gray` 底，左右内边距 1rem。左边名字 `label-strong`，后面可以跟 `Tag` 或条数（`numeral-sm`、`light-mid-gray`）；右边 1rem 的箭头，收起时朝下，展开时朝上。
- 实现：`app/components/ui/Collapse.tsx` 的 `Collapse`。

### DataTable 表格

- 用在：几行几列对着看的数据。
- 样子：表头 `black-gray` 底、`caption`、`light-mid-gray`；表身 `black-gray-70` 底、`label`，放在底板里时用 `black-gray`。行间 1px `mid-gray` 线，单元格内边距 0.75rem，靠左对齐，数字用 `numeral-sm`。合计行 `dark-gray` 底，要突出的行 `bg-ak-blue/10`。高过一屏时表头固定，宽过一屏时第一列固定。
- 实现：还没有单独的组件，照 `app/modules/Tool/Autochess/components/BondTable.tsx` 的 `BondTable`。

### EmptyState 空状态

- 用在：列表、表格、搜索没有内容的时候。
- 样子：在原来的位置写一行「暂无」加名词，比如「暂无参赛队伍」，`body`、`light-gray`。有下一步能做的，后面跟一个按钮。不放插图。
- 实现：还没有单独的组件，照 `app/modules/Tool/Autochess/components/BondTable.tsx` 的空表。

### Loading 加载

- 整页：过了 1 秒还没好才显示，3rem 的 `primary` 圆圈，下面一行「数据加载中…」。实现：`app/components/Loading.tsx` 的 `Loading`。
- 一块：旧的数留着变淡，标题后面放 `Tag`「计算中」，不显示圆圈。计算器的结果换成「—」，见「伤害计算器」。

### SourceTip 数字的来源

- 用在：算出来的数，想看是怎么加出来的。只给说得出来源的数。
- 样子：数字下面一条短虚线。悬停、键盘聚焦都能打开，手机上点一下打开、再点收起。同时只开一个。
- 实现：`app/modules/Tool/components/SourceTip.tsx` 的 `SourceTip`；算式用 `ExpressionDisplay`。

## 伤害计算器

伤害计算器（`/tool`）照自己的界面稿做，和上面的通用规则有这些出入。只在计算器里这样，别的页面不跟。没写到的仍照上面的。

**布局**

- 两栏：左边配置，右边结果。宽 881px 以上并且高 501px 以上，或者宽 1101px 以上时才分栏，写在 `layout/media.ts`。电脑内容最宽 1248px，不用 `container` 的宽度。
- 右栏和左栏顶边对齐，滚下去以后停在离窗口上沿 14px 的地方，超出的在它自己里面滚，标题和基准那一行留在上面。站点的导航跟着页面滚走。
- 不套底板：左栏直接放在页面背景上，只有属性条、敌人、说明有底色。右栏整块 `#202020`。

**手机与平板**

- 宽度小于 768px 的计算器用 54px 单行顶栏，菜单原位展开站点导航与搜索。干员、敌人、藏品三个标签右边留出重置，藏品数包含停用的。手机和平板都不用电脑底栏。
- 768～880px，或宽 768～1100px 且高不超过 500px，沿用站点导航，左侧三个配置标签，右侧结果栏单独滚动。
- 干员列表在配置下方，每行五人，职业筛选展开两行。精简时按当前、最近使用、列表顺序选六人，下面保留技能卡。搜索时展示所有匹配项。敌人列表在属性下方，每行四个，缺少头像时保留名字和位置。生命值等数字优先放在一行，空间不足时改为两列，木桩保持两行四列，点击或 Tab 聚焦时全选原始数字，回车或离开时恢复千位分隔。数字框唤起数字键盘，聚焦时给输入让位。
- 手机摘要默认贴底，也可以放到标签上方。并排显示主数、多目标时的主目标 DPS、技能期总伤。点数字可以换主指标，详情、基准和试选一起换，缺值不比较。锁定后在下方显示基准和操作。详情左上返回配置、右上复制结果，可切简洁和详细。
- 藏品页的常用按个人记录排列，无记录时留空。已选卡片点图标停用或恢复，移除单独放在右下方。主题机制和加成明细并排，机制页短名图标三列、有说明或控件两列、长说明一列。
- 藏品库和主题机制占满窗口，高度用 `dvh`，底边留出安全区。分类和已选图标各在自己的一行内横向滚动。

**尺寸和字号**

- 一律写 px，不跟着根字号变。
- 区块标题 22px 粗，下面没有蓝线；名字 16px；下拉和输入框高 37px，字 14px、15px；控件的名字 13px；说明和数值的名字 12px；对比里的表头 11px，手机辅助文字可用 10～11px。
- 下拉、输入框、标题、文字按钮用 `layout/parts.tsx` 的 `FieldSelect`、`TextInput`、`StyledHeading`、`StyledLink`。
- 展示数字用 `layout/parts.tsx` 的 `numeral`。主数字字距 −0.0037em，次级数字 0.022em。普通表单、等级前缀、手机藏品页签计数和结果的 DPS 标签沿用原界面字体。
- 手机三个配置页签均为 15px / 700，重置为 12px / 400，点击范围不变。收起的模组整段用原界面字体，手机 11px、电脑 14px，字重 700。等级输入值用表单字体，16px / 400。
- 技能下拉展开时按最长选项和选中标记排版，在视口内换行。收起时电脑一行，手机最多两行，可省略。萨卡兹与界园的电脑输出条件优先，同行能放下完整技能和模组摘要才显示。
- 目标数旁常显当前主题条件。萨卡兹显示思维状态，界园显示伺烛客和在化境地块上各自的是或否。简洁、详细、置顶、置底和对比沿用同一份当前方案。
- 主数最大 66px，放不下就缩小。

**颜色**

- 真实伤害用 `#FFBB3D`，在 `CalculatorLayout` 里盖掉 `damage-true`。
- 变多 `#59E6AC`，变少 `#FF8387`；换了场景、部分计入这类要留意的用橙色（`#FFC881`、`#FFB855`）；未计入、已停用用灰色。都要有字，不只靠颜色。

**生效和计算**

- 数字框边填边生效：停 0.4 秒、按回车、离开时交上去。清空了、只填了负号的不算，还按上一次的数，离开时换回来（`use-live-text.ts`）。
- 重新计算时先留着上一次的数；约半秒还没好，要更新的数都换成「—」，名字和摆法不动，只在主数的名字后面写一处「计算中」。真的是 0 就写 0。旧数字还在时禁用锁定、替换和复制。
- 没有算出来的写「计算失败 · 重试」；算不了的标「暂未支持」，原因放问号里，这时不能锁定、复制。只有公式的标黄色「公式估算」。发现新版后一直保留刷新入口，旧页面能算时继续用，不能算时明确提示先刷新。
- 换掉、恢复、还原、重置都不先确认，做完给「撤销」。
- 召唤物也打伤害的，详细版在伤害类型下面另起一行写「本体」「召唤物」各多少、占几成，不加色块；单击里召唤物的另起一段。全是一边打的不写。简洁版不分。

- 敌人连续数量用加减按钮，每次按一档调整。长于两行的紧急条件默认收起，原位展开。横屏较矮时缩减结果栏留白。

**藏品库**

- 电脑从底栏打开，铺满底栏以上的窗口，`#343434` 不透明底。上面一行写着试选前后差多少，按 Esc 或「返回配置」收起。
- 卡片点图和字是选上、取消，层数、触发条件在下面单独改。选中只描蓝边、不写「已选」；角上只写已停用、未计入、部分计入，三样只写一样。
- 已选的小图标点一下是停用、恢复，移除是角上的「×」。小图标上只写现在的层数，不写上限。点已选件数只看已选。列表展开说明与控件，集中模式用小图标和名称，手机每行四件，当前一件的完整说明与控件在下方。

## Do's and Don'ts

- 要：一块只突出一个数、一个主要按钮。
- 要：先找上面有没有现成的组件，再写新的样式。
- 要：在 375px 宽的窗口里看一遍，用键盘走一遍。
- 要：删掉一句话以后页面还看得懂，就删掉它。
- 不要：手写色值、写档位以外的字号和间距。
- 不要：在标题下面写副标题，在控件下面写说明。
- 不要：把次要的东西标成蓝色，那是留给选中和主数的。
- 不要：只靠颜色区分两样东西。
- 不要：用圆角、阴影、渐变让一块显得突出，换底色或字号。
- 不要：摆出不能用的按钮再解释为什么不能用。
