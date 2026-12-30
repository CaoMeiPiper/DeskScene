<p align="center"><img src="public/mark.svg" width="76" alt="DeskScene"></p>

<h1 align="center">DeskScene</h1>
<p align="center">把常用文件放在手边，让三只小伙伴陪你专注。</p>
<p align="center"><a href="docs/README.en.md">English</a> · <a href="#agent-一键导入">Agent 一键导入</a> · <a href="docs/GUIDE.md">使用说明</a> · <a href="docs/COMPANIONS.md">桌面宠物</a> · <a href="community/README.md">分享模板</a> · <a href="docs/DEVELOPMENT.md">本地开发</a></p>

![Windows 11 实录，小栖从待办经随手记跳上时钟，和栗栗蹭蹭再回家](docs/images/steps.gif)

[林间踏石](docs/images/windows-terraces.png) · [击掌](docs/images/windows-high-five.png) · [传星星](docs/images/windows-starlight.png) · [十一套装扮](docs/images/windows-friend-themes.png) · [宠物设置](docs/images/windows-stroll-settings.png) · [拖动与吸附演示](docs/images/tour.gif)

把下载目录放进六个自动刷新的分区，再给阅读、编程和演示各留一套桌面。切换时，分区、组件和主题一起切换。原始文件留在原来的目录里。

DeskScene 面向 **macOS 和 Windows**。应用本地运行，不需要账号、订阅、云端服务或大模型密钥。当前工作台提供简体中文界面。开头的动图来自 Windows 11 ARM64 虚拟机中实际运行的桌面层。

## Agent 一键导入

用一句话描述桌面，让 Agent 生成可导入的场景文件。[预览「夜航专注」](docs/images/night-shift.jpg) · [获取示例 JSON](skills/deskscene/assets/night-shift.json) · [查看 Skill 内容](skills/deskscene/SKILL.md)

**在 Codex 里安装**，把这句话发给它即可。

```text
请用 $skill-installer 从 https://github.com/CaoMeiPiper/DeskScene/tree/main/skills/deskscene 安装 deskscene 技能。
```

**其他客户端**可选择[在 Cursor 打开安装提示](https://cursor.com/link/prompt?text=%E8%AF%B7%E6%A3%80%E6%9F%A5%20https%3A%2F%2Fgithub.com%2FCaoMeiPiper%2FDeskScene%2Ftree%2Fmain%2Fskills%2Fdeskscene%EF%BC%8C%E4%B8%BA%E5%BD%93%E5%89%8D%E9%A1%B9%E7%9B%AE%E7%9A%84%20Cursor%20%E5%AE%89%E8%A3%85%20deskscene%20Skill%E3%80%82%E5%A6%82%E6%9E%9C%E5%B7%B2%E6%9C%89%E5%90%8C%E5%90%8D%E6%8A%80%E8%83%BD%EF%BC%8C%E8%AF%B7%E5%85%88%E6%8F%90%E7%A4%BA%E6%88%91%E3%80%82)，或[下载 Skill ZIP](https://raw.githubusercontent.com/CaoMeiPiper/DeskScene/main/skills/deskscene.zip) 上传到 Claude 等支持自定义技能的客户端。

**也可以在项目目录运行一条命令**，需要 Node.js 22.20+ 和 Git。将 `codex` 换成 `claude-code` 或 `cursor` 可指定其他 Agent。`-y` 会跳过安装确认，已有同名技能时请先备份。

```sh
npx skills@1.13.1 add CaoMeiPiper/DeskScene --skill deskscene -a codex -p -y
```

装好后，在新对话里试试这句话。

> 用 DeskScene 生成「夜航专注」场景 JSON。左边是待办，中间是时钟，右边是 40 分钟番茄钟。用星夜毛玻璃主题，三只桌宠各守一张卡片。

在 DeskScene 打开 **模板与扩展 → 导入场景**，选择生成的 `.json`。确认后会新增独立场景，满意再点 **应用到桌面**。Skill 供 Agent 使用，桌面应用需单独安装。也可以直接导入上方的示例 JSON。[详细步骤与双屏示例](docs/GUIDE.md#用-agent-生成场景)

## 节能与启动

**1.4.1 默认开启节能模式。** 时钟悬停时才显示秒数，番茄钟保留秒级计时，宠物在散步之间多休息一会儿。Windows 工作台收起后暂停预览和轮询。可在 **偏好设置 → 常规** 切换。[使用说明](docs/GUIDE.md#节省常驻资源) · [测量与回归](docs/PERFORMANCE.md)

**想让宠物登录时就出现？** 在 [偏好设置 → 启动与后台](docs/GUIDE.md#开机自动启动) 打开「开机自动启动」，保持「静默启动」，再打开「启动时显示桌面组件」，选中带宠物的场景。自启默认关闭，可随时取消。

## 在组件之间散步

在 **模板与扩展** 里点 **林间踏石**。小栖会沿着待办卡片走，借随手记跳到时钟上。栗栗先挪出位置，等它站稳才靠过去。点点会跟着看，有时也会飞过来传一颗星星。

打开 **桌面宠物 → 预览散步** 可以马上试一次。应用到桌面后，它们会自己轮流出门、串门、回家。关闭 **伙伴互动** 只留下独自散步。关闭 **自由散步** 可以保留原地反应。位置锁定或启用减少动态效果时，伙伴会留在原位。

## 伙伴时光

打开 **桌面宠物 → 新建伙伴时光**。小栖坐在待办上方，栗栗陪你翻月历，点点守着专注计时器。勾掉一项待办，看看谁先庆祝。开始专注，三只伙伴会一起睡着。暂停或重置计时，就能看到它们醒来。

| 冰川玻璃 · Windows 11 | 一起小憩 · Windows 11 |
| --- | --- |
| ![三只伙伴正在等你](docs/images/windows-friends.png) | ![专注计时中](docs/images/windows-rest.png) |
| 花间手记 · 离线试玩 | 伙伴换装 · 离线试玩 |
| ![另一个可以导入的场景](docs/images/blossom.png) | ![各自设置昵称、活动节奏与大小](docs/images/wardrobe.png) |

也可以在已有场景中选一只或多只。按住拖到组件边缘，松开后它会停在卡片旁。想要安静，选择 **安静** 或 **全部休息**。伙伴和组件共享 DeskScene 桌面层。未启用宠物的旧场景保持原样。已有宠物的场景默认开启散步和伙伴互动。

[试试 11 类组件的反应](docs/COMPANIONS.md) · [下载花间手记场景](community/showcases/blossom.json)

## 试试浮光看板

打开 **模板与扩展 → 浮光看板**，左右两边分别是时间、日程、快捷入口和待办、计时、音乐控制。按住时钟标题拖向中间，卡片会轻轻抬起。对齐线只画在卡片之间，松开就收起。按住 Alt 或 Option 暂停吸附，拖动中按 Esc 取消。

在 **桌面布局** 下方的主题缩略图上稍停，移开就能回到原样，点按才会应用。**外观主题 → 组件材质** 提供随主题、雾面、透晶和哑光。想让卡片透出背景的颜色，开启「应用主题壁纸」。关掉后可以看到系统桌面，此时 DeskScene 无法模糊窗口外的内容。可以关闭「界面过渡动画」，也可以沿用系统的减少动态效果设置。

| 真实桌面 · Windows 11 ARM64 | 拖动时的吸附线 · Windows 11 ARM64 |
| --- | --- |
| ![安装后的浮光看板](docs/images/windows-prism.png) | ![与音乐卡片对齐的时钟](docs/images/windows-snap.png) |
| 像素小屋 · 离线预览 | 观星台 · 离线预览 |
| ![像素小屋](docs/images/arcade.png) | ![观星台](docs/images/observatory.png) |

## 不用了，怎么回到原来的桌面

点工作台左侧或系统托盘的 **恢复原始桌面**。分区、宠物和桌面层会一起收起。DeskScene 会把自己挪过的系统图标、仍可识别的应用窗口放回原位。文件和场景都保留。

从 1.4.0 起，首次运行会自动在本机备份。新出现的项目在第一次移动前补记。可在 **偏好设置 → 原始桌面** 查看备份、重试未还原的项目，或打开默认关闭的 **退出时自动还原**。工作台收回托盘时保持当前排列。详见[还原范围和重试](docs/GUIDE.md#想回到原来的桌面)。

## 用一分钟搭好桌面

1. 打开工作台，点 **一键整理**。选择桌面、下载目录或自选文件夹。点击 **创建分类场景** 后才会读取所选目录。
2. 拖动标题栏移动分区，拖动边缘改变大小。用 **自动布局** 试试网格、两侧、两排、侧栏、层叠或瀑布布局。锁定组件可以保留它的位置。
3. 在 **外观主题** 里挑选配色。想保留系统图标和原有壁纸，就关闭 **应用主题壁纸**。
4. 点 **应用到桌面**。用 `Ctrl + Alt + H` 收起或显示桌面层，`Ctrl + Alt + D` 打开工作台。Mac 上用 Option 代替 Alt。若虚拟机占用组合键，在 **偏好设置 → 全局快捷键** 中选择 **功能键**，改用 `Ctrl + Shift + F10` 打开工作台，`Ctrl + Shift + F11` 切换桌面层。

| 整理同一目录 | 调整主题和图标 |
| --- | --- |
| ![按类型创建文件分区](docs/images/tidy.png) | ![编辑主题、配色、图标和材质](docs/images/themes.png) |
| 自定义窗口分区 | 导入多屏模板 |
| ![选择窗口布局](docs/images/system.png) | ![本地共享模板](docs/images/community.png) |

## 场景里能放什么

| 功能 | 已实现 |
| --- | --- |
| 文件 | 映射文件夹、固定快捷引用、跨区拖动、手动排序、文件名与扩展名规则、按多种类型筛选、搜索和定位 |
| 布局 | 自由拖拽、八方向缩放、边缘吸附、折叠、锁定、撤销重做、独立多屏布局 |
| 外观 | 11 套内置主题与各自的背景构图、4 种材质设置、本地壁纸取色、字体、透明度、圆角、模糊、阴影和图标包 |
| 组件 | 世界时钟、日历、便签、待办、倒计时、番茄钟、系统监测、音乐控制、离线贡献日历 |
| 系统整合 | 8 个窗口预设、自定义区域、读取当前摆位、图标快照与自由排列、场景绑定、首次备份、一键恢复和可选退出还原 |
| 桌面宠物 | 小猫、小熊猫和机器人，支持 11 套主题、11 类组件、分屏选择、停靠、自动散步、连跳、伙伴互动和减少动态效果 |
| 分享和扩展 | 14 套内置模板、4 套共享示例、脱敏 JSON、PNG 示意图、可验证的声明式组件 |

**原生排列会改变系统位置。** 初始场景没有绑定原生操作。只有在「窗口与图标」执行排列，或主动将规则绑定到场景并应用它时，程序才会修改对应位置。收起桌面层保留这些操作。可以撤销最近一次排列，也可以一键恢复首次备份。

## 本地运行

使用 Node.js 22.12 或更新的兼容版本、稳定版 Rust 和平台开发工具。Mac 需要 Xcode 命令行工具，Windows 需要 C++ 构建工具、Windows SDK 和 WebView2 Runtime。完整安装与打包说明见[开发文档](docs/DEVELOPMENT.md)。

```sh
npm ci
npm run desktop
```

运行 `npm run preview:file` 生成两个离线文件。打开 `dist/DeskScene-Pets.html` 直接试玩伙伴时光，按 Esc 回工作台就能切到林间踏石或花间手记。`dist/DeskScene.html` 打开普通布局编辑器。二者只使用示例文件、窗口和图标，各自保存数据。

## 构建状态

| 平台 | 本次交付的验证范围 |
| --- | --- |
| macOS 14+ | 已检查通用应用、临时签名和 DMG，本版未操作 Mac 真实桌面 |
| Windows 11 ARM64 | UTM 里验证节能、工作台显隐、桌面联动和 154 个布局主题组合。独立测试副本与 1.4.0 做了资源对照。桌面备份与还原见 [1.4.0 专项记录](docs/UTM.md) |
| Windows x64 | 生成 Intel / AMD 适用的安装版与便携包，校验架构、加载器和分发文件。在 Windows on ARM 兼容环境完成相同的 154 个组合和节能回归，未在 x64 实机测试 |
| 浏览器 | 已生成两个自包含预览，位置操作使用示例数据。本轮主题、宠物与组件回归在 Windows WebView2 中执行 |

Mac 本地包使用临时签名，未做 Apple 公证。Windows 包未做 Authenticode 签名。详见[本版测量与回归](docs/PERFORMANCE.md)、[上版备份还原专项](docs/UTM.md)和 [1.4.0 验证记录](docs/VERIFICATION.md)。

## 一起做模板

可以从[双屏星轨](community/scenes/dual-orbit.json)或[潮汐时刻](community/extensions/tide.json)开始。场景包默认排除本地路径、固定项目、宠物昵称、笔记、待办、图片和原生位置。扩展是纯 JSON，通过 `{{time}}`、`{{cpu}}` 等变量生成内容。详细格式和示例见[社区目录](community/README.md)。

代码按 [MIT](LICENSE) 许可。第三方依赖说明见 [THIRD_PARTY_NOTICES](docs/THIRD_PARTY_NOTICES.txt) 和 [WebView2 许可](docs/WebView2-LICENSE.txt)。
