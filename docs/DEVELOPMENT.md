# 从源码构建

[返回项目](../README.md) · [测试和发布检查](VERIFICATION.md)

## 环境

项目使用 Vue 3、TypeScript、Vite、Tauri 2、Rust 和 SQLite。桌面桥接分别使用 Objective-C 与 Win32 C。需要 Node.js 22.12 或更新的兼容运行时、npm 和稳定版 Rust。请保留 `package-lock.json` 与 `src-tauri/Cargo.lock`。

平台依赖见 [Tauri 先决条件](https://v2.tauri.app/start/prerequisites/)。macOS 需要 Xcode 命令行工具。Windows 原生开发使用 MSVC、C++ 桌面工具、Windows SDK 和 [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。当前源树只提供 Mac 和 Windows 原生实现。

```sh
npm ci
npm run desktop
```

桌面开发模式会自行启动本地 Vite 服务。只看界面可运行 `npm run dev`。自包含浏览器版使用 `npm run preview:file` 构建，输出到 `dist/DeskScene.html` 和 `dist/DeskScene-Pets.html`。后者通过单独的内存构建加载 [试玩入口](../scripts/pets-showroom.mjs)，首次启动即进入伙伴时光，不会覆盖普通预览的存储。只构建试玩文件可用 `npm run preview:pets`。每次正式打包会重新生成 dist，请将需要保留的单文件预览复制到其他位置。

## 更新 Agent Skill

[技能说明](../skills/deskscene/SKILL.md)和[夜航专注](../skills/deskscene/assets/night-shift.json)独立于应用构建。修改后运行 `python3 scripts/pack-skill.py` 重新生成供客户端下载的 ZIP，再用 `python3 scripts/pack-skill.py --check` 检查一致性。新增技能资源时同步更新打包脚本的文件清单。用下方单元测试和离线界面测试检查真实导入、存取和宠物联动。

## 测试

```sh
npm test
npm run build
npx playwright install chromium
npm run test:ui
cd src-tauri
cargo test --locked
cargo clippy --all-targets --locked -- -D warnings
cargo fmt --check
```

安装了 Chrome 的机器也可以用 `DESKSCENE_TEST_BROWSER=chrome npm run test:ui`。测试使用独立上下文。Mac 可在项目根目录运行 `npm run test:mac`。该脚本生成独立标识的测试程序，临时打开工作台和桌面层，在 `.smoke/` 中创建隔离数据库，验证双向更新后退出。它不会主动请求 Finder、辅助功能或音乐控制权限。若已有访问权限，首次备份会读取允许获取的位置信息。用 `python3 scripts/check-applescript.py` 可单独进行 Finder 处理程序语法检查。

测试包由 Rust 的 `smoke` 特性和前端的 `VITE_SMOKE` 标志共同启用。不要把测试包作为正式应用分发。

### Windows 原生集成测试

在 Mac 上准备好下文的 Windows 交叉构建工具后，执行 `bash scripts/smoke-windows.sh arm64`。测试 x64 可换用 `x64` 参数。脚本在 `.smoke/` 内生成一个独立的文件夹，打印程序和加载器的 SHA-256。将整个文件夹放到 Windows 的可写目录。在交互式桌面启动 `probe.exe`，稍后会自动退出。只运行自己构建并校验过的测试包。

报告位于程序旁边的 `QA-results/<本次运行标识>/results.log`。预期末行为 `SMOKE main PASS`，且没有 `FAIL`。超时退出、缺少报告或仅显示启动画面都不能判为通过。测试包使用独立的应用标识、数据库与文件样本，跳过全局快捷键注册。它按真实工作区换算一次时钟位移，核对桌面回显、工作台和保存后重新读取的坐标，再检查折叠、增加便签和关闭桌面层。此步骤验证原生数据传递。鼠标按下、指针捕获和释放由界面测试及实机操作分别验证。

### Windows 原始桌面还原回归

常规和主题回归只读取位置。还原回归会在**专用测试虚拟机**中创建两个临时图标和两个窗口，并把它们重新排列。请先确认工作区没有需要保护的未保存任务。测试程序拒绝使用现有的同名文件，不会自行关闭系统自动排列。所有命令从项目根目录执行。

```sh
VITE_RECOVERY_QA=yes bash scripts/smoke-windows.sh arm64
aarch64-w64-mingw32-clang -std=c17 -Wall -Wextra -Wno-unused-parameter -Werror \
  -O2 -s -DUNICODE -D_UNICODE -municode -mwindows -I src-tauri/native \
  tests/windows-recovery.c -o .smoke/dsorigin.exe \
  -lole32 -loleaut32 -luuid -luser32 -lshell32 -lgdi32 -ldwmapi -lshlwapi
```

1. 在默认输出目录下，将 `.smoke/dsorigin.exe` 放入上一步打印的 Windows 测试目录。使用 x64 兼容模式时，将第一条命令的参数改为 `x64`，保留运行于 ARM64 Windows 的核对程序。校验各文件摘要。
2. 复现环境为 UTM Windows 11 ARM64、单屏 1024 × 768、工作区 1024 × 720、100% 缩放，桌面为用户目录下的本地 Desktop。测试使用固定网格与两个预留名称，检测到图标过多、自动排列或路径不合适时会拒绝或退出。
3. 在 Windows 当前用户的临时目录建一个全新文件夹，命名为 `dsrestore140-a`，末尾可用 a 到 z 任一小写字母。复制整个测试目录的内容，在来宾的交互式桌面启动 `dsorigin.exe`。请不要单独运行恢复测试版的 `probe.exe`。
4. 控制程序在独立的测试数据库中连续启动六次，真实重排只针对它拥有的对象。最后一次还会最小化并重新显示第二个测试窗口。确认 `recovery.log` 中的 `controller status=0`、`original shell layout exact=1` 和内部报告末尾的 `SMOKE main PASS` 同时成立。报告不能含有 `FAIL`。临时图标的文件句柄随控制程序关闭而删除。测试结束后检查图标位置，在确认没有测试进程后清理本轮专属目录。测试库可能含有本机路径，勿上传。
5. 主题与组件全组合通过 `VITE_MATRIX_QA=yes bash scripts/smoke-windows.sh arm64` 另行构建。像普通集成测试一样在独立文件夹启动该版 `probe.exe`。检查 `matrix total=154`、三组出门与返程、专注与锁定测试和最后的 `PASS`。主题、还原及性能套件互斥，正式包不使用测试入口。

### 启动与后台

正式 Windows 版使用当前用户的 [Run 登录项](https://learn.microsoft.com/windows/win32/setupapi/run-and-runonce-registry-keys)，只接受本机程序的完整路径和固定参数 `--login`。不更改 Windows 启动应用审批策略。macOS 通过 [SMAppService.mainApp](https://developer.apple.com/documentation/servicemanagement/smappservice/mainapp) 登记，根据 [登录事件](https://developer.apple.com/documentation/coreservices/keyaelaunchedasloginitem) 区分登录启动和手动打开。设置界面使用命令白名单，桌面层不能调用登录项管理接口。

执行 `VITE_STARTUP_QA=yes bash scripts/smoke-windows.sh arm64`，将输出放入 Windows 的独立测试目录。用 `probe.exe --login` 验证静默启动，另用 `probe.exe` 验证手动启动。期望日志含 `surface denied` 和 `SMOKE main PASS`，且不含 `FAIL`。这个构建目标只写入进程专属、易失的测试项，正常结束清理，不访问真实登录项。它不会重启或注销系统。检查真实登录与系统审批请在获得授权的独立账户中另测。

多次启动测试使用 [windows-startup.c](../tests/windows-startup.c) 和同一份独立测试数据库。在 Windows 11 ARM64 测试机对应的新建目录 `%TEMP%\dsaccept141-qa\startup-arm64`（或 `startup-x64`）放入上一步的启动测试程序和加载器。按下方命令编译并把 `start-cycle.exe` 放到相同目录，在该测试机里直接运行。控制程序只从固定的独立目录启动自己的测试副本。已有同名数据时拒绝复用。

```sh
aarch64-w64-mingw32-clang -std=c17 -O2 -s -DUNICODE -D_UNICODE -municode -mwindows tests/windows-startup.c -o start-cycle.exe
```

检查 `start-cycle.log` 最后一行包含 `phase=36 child=0 code=0`，新目录内 `results.log` 的六次 `PASS cold` 完整且没有 `FAIL`。工作台在登录启动、手动启动、第二次启动之间切换，检查指定场景、默认回退、收起工作台、关闭即退出和静默登录。

用 `makensis -DOUTPUT=/绝对路径/login-cleanup.exe tests/login-cleanup.nsi` 构建 Windows 卸载规则测试。在虚拟机中运行测试程序，退出码 0 表示缺失值、路径中有中文和空格、不同路径、额外参数和其他值的保护均通过。和正式卸载器共用 `scripts/login-cleanup.nsh`，只读写并清理临时易失测试键。

### 性能回归

- 使用 `VITE_PERF_QA=yes bash scripts/smoke-windows.sh arm64` 生成测试版，按上方相同方法运行。依次测工作台、散步、静止、关闭宠物、收起桌面层，再测试托盘唤醒。每阶段起止、出行和回执时间见该轮 `results.log`。
- 使用 `VITE_PERF_QA=yes VITE_IDLE_QA=yes bash scripts/smoke-windows.sh arm64` 测试保留宠物预览、三轮收起与唤醒。测试使用独立数据库，无需创建测试图标。
- 使用 `VITE_PERF_QA=yes VITE_STRESS_QA=yes bash scripts/smoke-windows.sh arm64` 测五分钟自然散步、隐藏状态收发、十轮开关桌面和前后两段托盘。以 `probe.exe --login` 运行会额外先测 80 秒静默启动，之后在工作台仍隐藏时加载带宠物的测试场景。测量每次动作后等后台稳定。
- 设 `VITE_MATRIX_QA=yes VITE_GLASS_QA=yes` 可生成单独的画面对照程序，在全屏预览里分别保留实时、缓存两种渲染约 11 秒。使用程序内置样例，不需要导入个人壁纸。
- 正式程序可用 `scripts/measure-windows.ps1` 查看进程树资源消耗。脚本按 DeskScene 主进程选择目标，测试版的进程名为 probe，两者分开测量。[数据和方法](PERFORMANCE.md)。

源码中的 `src/recovery.ts` 负责备份、待还原范围、队列、坐标回读和重试。`src/studio.ts` 串行处理系统排列、恢复和正常退出。`src-tauri/src/store.rs` 把记录置于单独的 `original_desktop` 表，使用修订号防止过期写入。位置变更前持久化范围，恢复时只处理原有标识且屏幕条件相符的项目。新窗口记录进程启动标识，避免同名应用重启后误匹配。`tests/recovery.cases.ts` 的用例同时提供给 Vitest 和 Windows WebView2 测试包。

### 桌面宠物的交互回归

[布局测试](../tests/pets.test.ts)覆盖三档尺寸、全部模板和六种自动布局，共 240 组位置组合。另有整屏挤满时的标题区回退测试。[界面用例](../tests/ui/pets.e2e.ts)检查三只角色、十一套装扮、十一类组件、取消、节奏和输入焦点。[桌面层用例](../tests/ui/surface.e2e.ts)检查拖放只提交一次、丢失事件时复位及可点击区域。[离线用例](../tests/ui/offline.e2e.ts)会直接打开两个单文件版本。

在 Mac 上可针对已生成的 `dist/DeskScene.html` 运行[离屏 WebKit 检查](../tests/webkit-companions.m)。它不启动桌面应用。离屏页面没有合成器时钟，所以用例会在浏览器上下文内模拟可见状态并提供帧时间，驱动原有的散步控制器。

```sh
mkdir -p .smoke
clang -fobjc-arc -Wall -Wextra -Werror -framework Cocoa -framework WebKit tests/webkit-companions.m -o .smoke/webkit-qa
.smoke/webkit-qa
```

[Windows 测试程序](../tests/windows-friends.c)与应用分开编译，不随产品安装。它会注入真实鼠标事件。此用例针对空闲的专用 Windows 11 ARM64 测试环境，默认当前用户安装、100% 缩放、单屏 1024 × 768、工作区 1024 × 720。应用一份全新的「伙伴时光」，保持默认位置和 112 px 尺寸，先关闭「自由散步」以便按固定坐标测试，再收起工作台，确保桌面层无遮挡。

```sh
mkdir -p .smoke
aarch64-w64-mingw32-clang -mwindows -municode -Os -s -Wall -Wextra -Werror tests/windows-friends.c -o .smoke/friendqa.exe -luser32 -lgdi32
```

把 `friendqa.exe` 放到测试系统一个可写的空目录。分别在开启、关闭主题壁纸时，从已登录的图形桌面无参数运行一次。已存在同名日志时会拒绝重复执行。每轮都要先检查原始座位，核对图像变化，再从工作台撤销最后一次拖动。透明模式的日志是 `friendqa-bare.log`，壁纸模式为 `friendqa-glass.log`。输入结果和画面须分别检查。完整过程见 [1.2.0 回归记录](UTM-1.2.0.md)。

### 自主散步和原生区域

[路线测试](../tests/trails.test.ts)会在 14 个内置模板和 6 个自动布局中采样往返路径，另行验证接触点、抛物线顶点、落地缓冲、伙伴回应和原生范围的整数边界。[浏览器回归](../tests/ui/roaming.e2e.ts)使用受控时钟验证真实预览、主题、活动节奏和抓取中断。

[只读 Windows 检查](../tests/windows-roaming.c)使用同一台单屏测试机。保持「伙伴时光」三只默认宠物，**开启**自由散步和伙伴互动，关闭「应用主题壁纸」，应用桌面并收起工作台。与上一项鼠标测试分开进行。

```sh
mkdir -p .smoke
aarch64-w64-mingw32-clang -std=c17 -O2 -Wall -Wextra -Werror -Wformat=2 -municode -mwindows -s tests/windows-roaming.c -luser32 -lgdi32 -o .smoke/roamqa.exe
```

在可写的空目录中运行自己编译的 `roamqa.exe`。程序只查询指定标题、进程路径和尺寸的 DeskScene 桌面层，不发送键盘或鼠标事件。它检查原位置让出、间隙与上方出现移动区域、回到初始状态，以及两个背景点和一个卡片点一直保持正确状态。超过 82 秒即停止。读取同目录内新建的 `roamqa.log`，确认末行 `status=0`、`vacated=1`、`airborne=1`、`restored=1`。测试后恢复主题壁纸。动作外观仍应单独核对，详见 [Windows 11 回归记录](UTM.md)。

### 浮光看板的交互回归

先阅读 [1.1.0 的 Windows 11 实测记录](UTM-1.1.0.md)。[windows-prism.c](../tests/windows-prism.c) 是用于专用 Windows 11 ARM64 虚拟机的可选测试。它会发送真实鼠标输入，只在无人使用的测试桌面运行。测试二进制独立于产品，不随应用安装。先用默认路径安装应用。使用单屏 1024 × 768，工作区 1024 × 720，缩放 100%。应用开启了主题壁纸和吸附的「浮光看板」，收起工作台。请保持原始时钟和月历位置，确认没有窗口或菜单遮挡。

在 Mac 上用 LLVM-MinGW 编译两种变体。将两种输出分别放入不同的空目录，各自在目标机命名为 `prismqa.exe`，在交互式会话中无参数启动。在独立目录中保存每一轮输出。

```sh
mkdir -p .smoke/first .smoke/settled
aarch64-w64-mingw32-clang -DUNICODE -D_UNICODE -Wall -Wextra -Werror -Os -s -municode -mwindows tests/windows-prism.c -o .smoke/first/prismqa.exe
aarch64-w64-mingw32-clang -DUNICODE -D_UNICODE -DPRISM_SETTLED -Wall -Wextra -Werror -Os -s -municode -mwindows tests/windows-prism.c -o .smoke/settled/prismqa.exe
```

1. 在新建的浮光看板上运行第一种。音乐卡片移至底部居中，时钟折叠再展开，接着从左上方移到中间。核对工作台并撤销最后一次拖动。退出并重启应用，检查音乐卡片位置，再应用这个场景。
2. 在音乐已居中、时钟已归位的同一布局运行第二种。它先翻至下月再返回，然后折叠、展开、拖动时钟。核对参考线、落点和工作台位置，撤销最后的拖动。
3. 两个程序都核对桌面层标题、进程路径和工作区。它们只创建同目录下的 `prismqa.log`，若文件已经存在则停止。日志中的 `status=0` 表示鼠标输入完成，还需要检查界面结果。

### 枫色书桌的拖动回归

原始验收数据见 [1.0.2 回归记录](UTM-1.0.2.md)。

[windows-tide.c](../tests/windows-tide.c) 在 Windows 测试桌面上发送一次鼠标拖动，单独编译，不随应用安装。只在空闲的专用虚拟机中运行。测试使用单屏 1024 × 768，工作区 1024 × 720，缩放 100%。用当前用户安装到默认路径 `%LOCALAPPDATA%\Programs\DeskScene\DeskScene.exe`。

1. 导入[枫色书桌](../community/scenes/maple-notes.json)和[潮汐时刻](../community/extensions/tide.json)，把时钟添加到这个场景，开启吸附和主题壁纸并应用到桌面。确认时钟仍在[初始位置](images/utm-before.png)。
2. 在项目根目录用 LLVM-MinGW 编译。将生成的 `tideqa.exe` 放到虚拟机独立的可写空目录。在 Windows 登录用户的交互式会话中无参数启动，确保桌面层无遮挡。运行中不要操作鼠标。

```sh
aarch64-w64-mingw32-clang -DUNICODE -D_UNICODE -Wall -Wextra -Werror -Os -s -municode -mwindows tests/windows-tide.c -o tideqa.exe
```

3. 程序先核对窗口标题、进程路径、工作区和拖动轨迹上的窗口，再从 (442, 273) 拖至 (393, 55)。它在同一目录新建 `tideqa.log`，已有同名日志时会退出。日志中的 `status=0` 仅表示完成了鼠标输入。
4. 对照[松开后的截图](images/utm-after.png)。预期时钟左上角为 (336, 38)，尺寸为 244 × 185。检查工作台，退出整个应用并重新启动，确认位置保留，其余四个组件没有移动。可在退出后读取 SQLite 最新的工作区快照复核。

### 调整交互时的约束

- 拖动中让坐标直接跟随指针，装饰性的抬起和落下只作用在卡片内容层。不要给原生命中框、拖动手柄或画布坐标加缓动。
- 折叠耗时 220 毫秒，取消拖动回位耗时 240 毫秒，重排、切换和撤销耗时 300 毫秒。如果上一次过渡尚未结束，从当前显示的位置继续。锁定、卸载或开启减少动态效果时停止未完成的动画。
- 快捷试色延迟 190 毫秒。移出、失焦或按 Esc 时撤回。预览不得写入持久化状态或新增历史。应用主题后再更新当前场景。
- 生产构建必须保留标准 `backdrop-filter`。用 [界面回归](../tests/ui/finish.e2e.ts) 和 [桌面画布测试](../tests/ui/surface.e2e.ts) 检查计算样式与实际输入行为。

### 录制项目演示

用 `npm run preview:file` 生成离线编辑器后，确保 PATH 内有支持 H.264 的 FFmpeg，并为 Playwright 安装 Chromium。执行 `node scripts/tour.mjs` 可用全新的离线上下文录制操作。也可通过 FFMPEG 环境变量指定编码器，或用 DESKSCENE_TEST_BROWSER=chrome 指定已安装的测试浏览器。画面来自示例文件模式，脚本仅截取被测页面。三只宠物的影片使用 `node scripts/tour.mjs dist/DeskScene.html DeskScene-tour.mp4 --pets`。录制脚本从普通离线编辑器创建一个新场景，并控制演示时钟。

用下列命令复现 1.3.0 的三段散步演示。脚本在断网的单文件试玩页点击实际预览按钮，隐藏预览控件并改变镜头缩放，按每秒 30 帧写入视频。真实的虚拟机实录需在 Windows 桌面另外采集。

```sh
node scripts/stroll.mjs dist/DeskScene-Pets.html DeskScene-Stroll.mp4
```

## 发布构建

在目标机器上运行 `npm run package` 可调用 Tauri 的平台打包流程。Windows 本机构建可用 `npm run tauri -- build --bundles nsis`。更多选项见 [Tauri Windows 安装程序](https://v2.tauri.app/distribute/windows-installer/)。

本次交付的跨架构和跨平台脚本均在 Mac 上运行。它们默认在项目的 `release/` 写入本地构建，可用 `DESKSCENE_RELEASE_DIR` 指定其他位置。请使用空目录，保留每次生成的包和校验信息。

### macOS 通用镜像

```sh
rustup target add aarch64-apple-darwin x86_64-apple-darwin
bash scripts/package-macos.sh
```

脚本创建通用应用，拷入许可信息，进行临时签名，用 lipo 验证架构，再生成和校验 DMG。用于自己测试的临时签名无法提供发布者身份认证。公开分发应使用自己的 Apple Developer ID 及公证流程，参见 [Tauri macOS 打包](https://v2.tauri.app/distribute/macos-application-bundle/)。

### 从 Mac 生成 Windows x64 和 ARM64 安装包及便携包

在 PATH 中准备 LLVM-MinGW 的 `clang` 和 `ar`，命令前缀为 `x86_64-w64-mingw32-` 或 `aarch64-w64-mingw32-`，与目标架构保持一致。还需要 NSIS 3 的 `makensis`、`zip`、`unzip` 和 Python 3。脚本按 Cargo.lock 找到当前 WebView2 加载器，不把浏览器运行时打进包。Windows 原生 MSVC 打包不依赖这条路径。

```sh
rustup target add x86_64-pc-windows-gnullvm aarch64-pc-windows-gnullvm
cargo fetch --manifest-path src-tauri/Cargo.toml --locked --target x86_64-pc-windows-gnullvm
cargo fetch --manifest-path src-tauri/Cargo.toml --locked --target aarch64-pc-windows-gnullvm
bash scripts/package-windows.sh x64
bash scripts/package-windows.sh arm64
```

不带架构参数时默认生成 x64 包。两次构建需依次执行，共用的前端输出目录会在构建时刷新。脚本验证安装包 CRC、应用与 WebView2 加载器的 PE 架构，并将安装包的数据与 ZIP 中的六个文件逐一比对。`arm64` 安装程序会检查系统架构。可用 `python3 scripts/verify-windows.py <安装包> <便携包> <x64 或 arm64>` 复核。手动回归步骤见 [Windows 11 测试记录](UTM.md)。安装程序按当前用户安装，不需要修改系统级目录。缺少运行时时，脚本先询问用户是否打开微软的下载页。参见 [Microsoft 的 WebView2 分发说明](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution)。

### 依赖与素材

`python3 scripts/notices.py` 从已准备好的本地依赖缓存中生成第三方许可索引。在 npm 或 Rust 依赖更新后请重新生成，并随 WebView2 SDK 对应版本核查 `docs/WebView2-LICENSE.txt`。原始应用标识保存在 `public/mark.svg`，平台图标保存在 `src-tauri/icons`。

## 代码路径

| 位置 | 职责 |
| --- | --- |
| `src/model.ts`、`src/studio.ts` | 工作区模型、编辑历史、保存队列、场景激活和多屏更新 |
| `src/pets/` | 三个原创 SVG 角色、像素造型和主题饰品，停靠、运动、指针捕获与组件反馈 |
| `src/pets/trails.ts` | 按卡片边缘选路，检查整条抛物线和同伴让位，寻找中途落脚点 |
| `src/pets/choreography.ts`、`src/pets/gait.ts` | 分配时间，按行走距离计算步态，联动目光、身体和手脚 |
| `src/pets/outing.ts` | 计划下一次散步，处理暂停、自动回家和透明区域。本次动作不写入用户设置 |
| `src/components/Pets.vue` | 当前屏幕的成员管理、昵称、动作预览、活动节奏和自动归位 |
| `src/geometry.ts` | 归一化坐标、拖拽吸附、布局、窗口分配和图标网格 |
| `src/motion.ts`、`src/finish.css` | 卡片过渡、中断续接、参考线、玻璃和低动态模式 |
| `src/themes.ts`、`src/artwork.ts`、`src/components/Landscape.vue` | 内置模板、材质、场景插画和主题预览 |
| `src/organizer.ts`、`src/references.ts` | 自动分类和分区间的快捷引用 |
| `src/transfer.ts` | 公开场景的白名单字段、导入校验、主题与组件清单 |
| `src/shortcuts.ts` | 两套全局快捷键的说明和冲突提示，与 Rust 注册逻辑配合 |
| `src/bridge.ts` | 原生 IPC、浏览器示例、合并同一目录的重复读取 |
| `src/components/Board.vue`、`src/Surface.vue` | 共用画布、原生桌面层与命中区域 |
| `src-tauri/src/main.rs` | 单实例、菜单栏或托盘、热键、IPC 和桌面窗口生命周期 |
| `src-tauri/src/store.rs` | SQLite 快照、图片与本地引用 |
| `src-tauri/src/files.rs` | 文件列表、选择器、快捷引用、预览与导出 |
| `src-tauri/src/native.rs`、`src-tauri/native/` | Rust FFI、显示器、原生图标与窗口、音乐控制 |

工作台是编辑状态的唯一持久化入口。桌面层只接收当前显示器的布局和显示偏好，编辑通过事件回传。系统窗口采用工作区绝对坐标，画布用相对框，显示器可位于主屏左侧或上方。对原生位置的操作会先尝试写入还原记录，保存失败时不会继续发送位置变更。

扩展只使用本地变量和文本模板。避免给清单增加可执行代码、任意路径、网络入口或能隐式触发系统动作的字段。
