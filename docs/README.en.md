# DeskScene

[中文](../README.md) · [Agent quick start](#agent-quick-start) · [Building from source](DEVELOPMENT.md) · [Example scenes](../community/scenes)

DeskScene is a local desktop organizer for macOS and Windows. Arrange live views of your folders next to a clock, a to-do list or a timer. Save a different scene for each way you use the same display. No sign-in, subscription, model API or hosted service is required.

![The cat bounds across a note to the clock and nuzzles a red panda. Recorded on Windows 11 ARM64.](images/steps.gif)

[Stepped layout](images/windows-terraces.png) · [High five](images/windows-high-five.png) · [Passing a star](images/windows-starlight.png) · [All 11 costumes](images/windows-friend-themes.png) · [Companion controls](images/windows-stroll-settings.png) · [Panel movement](images/tour.gif)

## Agent quick start

Describe your desktop and have your agent create a scene file. [Preview Night Shift](images/night-shift.jpg) · [Try the sample JSON](../skills/deskscene/assets/night-shift.json) · [Read the skill](../skills/deskscene/SKILL.md)

**Codex** users can paste this request into a chat.

```text
Use $skill-installer to install the deskscene skill from https://github.com/CaoMeiPiper/DeskScene/tree/main/skills/deskscene
```

[Open the installation prompt in Cursor](https://cursor.com/link/prompt?text=Review%20https%3A%2F%2Fgithub.com%2FCaoMeiPiper%2FDeskScene%2Ftree%2Fmain%2Fskills%2Fdeskscene%20and%20install%20the%20deskscene%20skill%20for%20Cursor%20in%20this%20project.%20Ask%20before%20replacing%20an%20existing%20skill.) or [download the skill ZIP](https://raw.githubusercontent.com/CaoMeiPiper/DeskScene/main/skills/deskscene.zip) for Claude or another client that accepts custom skill archives. Review the prompt or archive before confirming.

**Terminal** users can install in the current project with Node.js 22.20+ and Git. Replace `codex` with `claude-code` or `cursor` as needed. The command skips the Skills CLI confirmation, so back up any local edits to a skill of the same name first.

```sh
npx skills@1.13.1 add CaoMeiPiper/DeskScene --skill deskscene -a codex -p -y
```

In a new chat, try this prompt.

> Use DeskScene to create a Night Shift scene JSON with a to-do list on the left, a clock in the middle and a 40-minute focus timer on the right. Use frosted glass under a night sky and give each panel a different pet.

Open **模板与扩展 → 导入场景** in DeskScene and choose the generated `.json`. Confirm **导入** to add it as a separate scene. Select **应用到桌面** when you want it on your desktop. The optional skill leaves your desktop and the application installation untouched. To try the example without an agent, download the sample JSON above and import it the same way.

## Login and background

Choose **偏好设置 → 启动与后台**. Automatic launch for the current account is opt-in. Keep **静默启动** checked to hide the editor at login. Enable **启动时显示桌面组件** and pick a scene for widgets and companions. A manual launch opens the editor. Startup never runs native window or icon placement rules. Windows can disable a registered entry in system settings. macOS may require approval. Disable login before moving a portable copy or removing the Mac app.

## Energy saver

Version 1.4.1 enables **偏好设置 → 常规 → 节能模式** by default. Hover the clock to see seconds. A running focus timer still updates each second. Automatic walks are spaced further apart. On Windows, hiding or minimizing the editor stops its preview and polling. The live desktop remains interactive.

## Meet the companions

Open **桌面宠物 → 新建伙伴时光** to create a separate scene with a cat, a red panda and a robot. Try tapping one, checking off a task and starting the focus timer. The pets nap until the last running focus timer stops. Press Escape to cancel a drag, or hold Alt or Option as you release to leave a pet unattached. You can choose members for each screen, rename them or switch off widget reactions. Nicknames stay local. Scenes without pets keep them turned off.

For a two-hop visit, choose **模板与扩展 → 林间踏石**. **桌面宠物 → 预览散步** plays one outing. Pets roam on the live desktop and in full-screen previews. Edit mode keeps their positions stable. A guest can nuzzle a friend, offer a high five or pass a star. Each pet returns to its saved spot. A trip adds no undo history.

Automatic walks (**自由散步**) and social reactions (**伙伴互动**) are enabled by default for existing companions. Disable either independently. A position lock, calm mode or reduced motion keeps everyone at home. With widget reactions enabled, a focus session sends companions to sleep once they land.

All eleven widget types have local reactions. The optional [Blossom journal](../community/showcases/blossom.json) adds a note, a declarative clock, a load monitor, an activity graph and a countdown. Import it under **模板与扩展 → 导入场景**. Open the [companion guide](COMPANIONS.md) for movement and keyboard controls.

## Try it

The current interface is in Simplified Chinese. Start with **一键整理** to create six filtered views of the desktop, downloads directory or another folder. **外观主题** opens the theme editor. Choose **应用到桌面** to show the selected scene. Turn off **应用主题壁纸** to leave the existing desktop visible around the panels.

- Under **模板与扩展**, choose **浮光看板** to start with six widgets. Other options include **像素小屋** and **观星台**. There are fourteen built-in templates in all.
- Drag a title bar to move a panel, drag its edges to resize it and hold Alt or Option to suspend snapping. Press Escape mid-drag to cancel. Alignment guides leave the clock and controls unobstructed.
- Hover over a theme below the canvas to preview it. Move away or press Escape to return. Click to apply. **组件材质** offers theme defaults, frosted glass, clear glass and matte. Wallpaper blur operates on the app’s own background, including an image you choose. Use **界面过渡动画** or the system reduced-motion setting to limit animations.
- Drag a file from a folder view to a shortcut panel to pin it. Drag within a shortcut panel to reorder. Hold Alt or Option while moving shortcuts between panels to keep the original shortcut.
- Press Ctrl + Alt + D to open the editor and Ctrl + Alt + H to toggle the overlay. On macOS use Control + Option. Digits 1–9 activate scenes in sidebar order. For a VM or a shortcut conflict, select **偏好设置 → 全局快捷键 → 功能键**. Hold Ctrl + Shift and press F10 for the editor, F11 for the overlay or F1–F9 for a scene.
- Use **模板与扩展** to import a scene or declarative widget. Shared scenes omit local bindings and private content by default.

## Return to the original desktop

On first launch, DeskScene 1.4.0 and later save accessible icon positions and open window frames locally. The snapshot excludes window titles and is separate from scene history. New items are recorded immediately before their first move. Choose **恢复原始桌面** from the sidebar or tray to remove the overlay and restore positions changed by DeskScene. Your files and saved scenes stay in place.

Turn on **偏好设置 → 原始桌面 → 退出时自动还原** to restore on normal quit. This option is off by default. Closing to the tray keeps the current layout. Reconnect the original display or unminimize a window to retry an incomplete restore. A closed app will never be relaunched. A forced termination cannot run the quit handler. Earlier positions from before upgrading are unavailable unless you saved them separately.

**Native placement is independent of the overlay.** Under **窗口与图标**, window tiling and system icon positioning change actual locations. Bind a layout only if you want scene activation to repeat those moves. Use the matching restore action to undo a move. Some apps, full-screen windows, system sorting or grid settings may restrict placement.

## Development

Use a compatible Node.js version starting at 22.12, recent stable Rust and the native platform build tools described in [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

```sh
npm ci
npm run desktop
```

Run `npm run preview:file` to build two offline pages. `dist/DeskScene-Pets.html` opens the companions playground. Press Escape to return to the editor and switch to the stepped layout or the Blossom journal. `dist/DeskScene.html` starts with the regular editor. Both pages use sample data and isolated local storage. They cannot operate your desktop. Run `npm test` for logic tests and `npm run test:ui` for Playwright tests with Chromium installed.

Choose arm64 on Windows on ARM or x64 on Intel and AMD. The unsigned Windows packages use the [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). The per-user installer and the unpacked ZIP share the same data. [Windows 11 testing for 1.4.0](UTM.md) covered an in-place upgrade preserving all six scenes, first-run backup, manual and automatic restoration, retry after unminimizing a window and pet interactions. We tested x64 recovery in Windows on ARM compatibility mode. The macOS 14+ universal build is ad-hoc signed and has no Apple notarization. We verified the package without launching the app. See [1.4.1 measurements and test scope](PERFORMANCE.md) and [1.4.0 verification](VERIFICATION.md).

## Data

The desktop app stores its SQLite database in its per-user application data directory. It retains twelve distinct saved revisions. Folder references, local images, shortcut targets, note contents and snapshots can be sensitive. Quit the application before backing up the directory. Scene exports intentionally omit personal content and are unsuitable as a backup.

Examples for [themes](../community/themes), [widgets](../community/extensions) and [scenes](../community/scenes) are included. Contributions are welcome under the [MIT license](../LICENSE).
