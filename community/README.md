# 分享桌面和组件

这个目录直接为应用内的「模板与扩展 → 社区模板」供稿。当前四套布局是随项目提供的示例。应用在构建时打包这些文件，运行时不请求线上市场。新的模板可以在本地直接导入，或随源码提交供维护者审阅。

## 可导入的示例

| 文件 | 适合的场景 | 在哪里打开 |
| --- | --- | --- |
| [海湾晨间](scenes/coastline.json) | 居中时钟和三组随手工具 | 模板与扩展 → 导入场景 |
| [双屏星轨](scenes/dual-orbit.json) | 主屏开发，副屏看贡献、日历和任务 | 模板与扩展 → 导入场景 |
| [像素茶歇](scenes/pixel-desk.json) | 像素快捷栏和音乐控制 | 模板与扩展 → 导入场景 |
| [枫色书桌](scenes/maple-notes.json) | 书架、摘抄和截止日期 | 模板与扩展 → 导入场景 |
| [清晨海湾](themes/tide.json)、[红枫书页](themes/maple.json) | 只换外观 | 外观主题 → 导入 |
| [潮汐时刻](extensions/tide.json)、[系统一瞥](extensions/monitor.json)、[我的里程碑](extensions/launch.json) | 文本与设备数据组件 | 模板与扩展 → 扩展组件 → 导入扩展 |
| [模拟贡献记录](examples/contributions.json) | 体验日历的合成示例 | 添加「贡献日历」组件后导入 |

## 配套宠物场景

[花间手记](showcases/blossom.json) 是独立的导入示例。通过「模板与扩展 → 导入场景」添加。便签、花间时刻、系统监测、贡献日历和倒计时可以和三只桌面宠物联动。导入操作会创建新场景，示例没有文件夹、窗口或图标绑定。

同一屏幕的 `panels` 若需宠物，可以在同级添加可选的 `pets`。成员标识有 `cat`、`panda`、`bot`。停靠点的 `tile` 是按组件顺序从 `slot-0` 开始的编号，`edge` 可取 `top`、`left`、`right`、`bottom`。归一化坐标 `x`、`y` 提供备用落点。分享包不保留昵称。示例及对应测试见 [community.test.ts](../tests/community.test.ts)。

## 分享你的场景

1. 在工作台点「分享」，检查预览。默认导出会清除个人内容。要保留专门设计的标题或扩展文本，可勾选对应选项并检查输出。
2. 导出 JSON，在空白工作区重新导入。检查所有屏幕布局都在范围内，再用「示意图」生成 PNG 供预览。
3. 将文件放进 `community/scenes/`，文件名建议使用小写字母和短横线。运行 `npm test` 和 `npm run build`。
4. 需要发布给他人时，可以自己发送 JSON，或通过代码仓库提议收录。请勿提交真实路径、私人笔记、访问凭证、原始数据库或无权分享的壁纸。

场景顶层使用 `format = "deskscene"` 和 `version = 1`。每个 `layouts` 元素代表一块屏幕，每个组件在 `panels` 下用 x、y、w、h 保存相对比例。第一块屏幕优先映射到当前编辑的屏幕。最多 12 个布局，每个最多 48 个组件。导入时会重新生成本机标识。组件类型与导出白名单见 [model.ts](../src/model.ts) 和 [transfer.ts](../src/transfer.ts)。

## 写一个扩展

把以下内容贴进「创建扩展」文本框，点击「保存到扩展库」和「添加」。

```json
{
  "version": 1,
  "title": "日程提醒",
  "author": "DeskScene",
  "glyph": "coffee",
  "headline": "{{time}}",
  "caption": "{{weekday}} · {{date}}",
  "footer": "{{text}}",
  "alignment": "center",
  "color": "#16775a"
}
```

标题行、说明行和脚注行分别支持 80、120 和 120 个字符。组件内的 `{{text}}` 可在该组件的设置中单独填写。支持 `left` 和 `center` 两种对齐方式。图标可选 sparkles、chart、sun、flower、coffee 或 box。颜色使用六位十六进制值。

| 变量 | 内容 |
| --- | --- |
| `{{time}}`、`{{date}}`、`{{weekday}}` | 选定时区的时间、日期和星期 |
| `{{year}}`、`{{month}}`、`{{day}}`、`{{hour}}`、`{{minute}}` | 单个日期或时间字段 |
| `{{cpu}}`、`{{memory}}` | 桌面版的 CPU 和内存使用率 |
| `{{down}}`、`{{up}}` | 本机网络收发速率 |
| `{{remaining}}` | 从本机今天到组件目标日期的天数 |
| `{{text}}` | 组件设置里的个人文本 |

扩展使用纯文本替换。未知字段或未知变量会被拒绝。没有执行 JavaScript、任意读取文件或发起网络请求的扩展接口。参见[清单格式](widget.schema.json)和[验证测试](../tests/community.test.ts)。
