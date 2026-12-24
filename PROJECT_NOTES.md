# Kirie 壁纸 — 项目现状 & 开发计划

**简体中文** | [English](PROJECT_NOTES.en.md)

> 最近更新：2026-12-24（阶段 26、27 打包成 v1.5.1，见阶段 27 末尾）；2026-12-24（修好三类问题：配置文件坏了不再把导入的素材删掉；资源管理器重启、页面或显卡进程崩溃后壁纸自己回来；空闲和被全屏程序挡住时真正停下来，见 4.10 和阶段 27）；2026-11-22（摆放窗口同样去掉圆角和描边；兜底模式的壁纸窗口实测本来就没有圆角，见阶段 26）；2026-11-21（解锁动画的四个角和边缘不再露出桌面：Windows 11 给窗口加了圆角和 1 像素描边，建窗口时关掉，见阶段 26）；2026-11-20（阶段 21–25 打包成 v1.5.0，安装包改叫 `Kirie-Setup-1.5.0.exe`，见阶段 25 末尾）；2026-11-20（改名：Windows 里显示"Kirie 壁纸"，exe 叫 `Kirie.exe`，安装包叫 `Kirie-Setup-<版本>.exe`，界面、提示、诊断报告里的名字都换了，见阶段 25）；2026-11-20（软件定名 Kirie，图标换成 K 字图标：黑底三个往右下错开的 K，16 到 256 每个尺寸单独画，安装包、任务栏、托盘、设置窗口标题栏都换了；改名还没做，见阶段 24）；2026-11-20（唱片机每首歌一张封面：优先用歌曲文件自带的封面，也能自己选图，切歌时跟着换；唱片机页加了能拖的进度条，见阶段 23）；2026-11-20（导入的文件挪了、改了名也能接着用：记住 NTFS 文件编号，同一个盘里挪动、改名后自动找回，找不回的点一下手动接上，同一个文件夹里的顺带接上，见 4.9 和阶段 22）；2026-11-20（元素页右边的调整面板改成分页：位置 / 颜色 / 播放 / 抠像，一次只显示一组；修好左边列表压到面板底下，见阶段 21）；2026-11-19（阶段 18–20 打包成 v1.4.0，安装包带上模型的 Apache-2.0 许可证，见阶段 20 末尾）；2026-11-18（诊断报告和问题反馈：设置页 / 托盘一键生成 txt 报告、到 GitHub 反馈、主进程出错时弹中文提示框、补记窗口和 GPU 进程崩溃，见阶段 20）；2026-11-14（界面按更新后的 `ark-style-ui` 重做：直角面板、中性灰配青色、色条加细框，去掉切角和磨砂，见阶段 19）；2026-11-13（删掉授权说不清的自带素材：默认壁纸只剩 2 张 CC0 的，自带视频特效和爆炸元素全删，见阶段 18；授权核对见 §9"公开分发相关"）；2026-11-10（收尾：补 `LICENSE`、整理 Python 依赖，见 §9 阶段 5；之前是 v1.3.1：挂不上桌面时不再挡住程序，见阶段 17；导入时裁剪，见阶段 16）
> 用途：后续开发的"地图"。改动代码后请顺手更新本文件，并同步英文版 `PROJECT_NOTES.en.md`（以中文版为准）。

**当前范围**
- 只做**电脑端**。Android 版是单独的仓库 [interactive-phone-wallpaper](https://github.com/ZihengMiao-Colin/interactive-phone-wallpaper)（本地 `C:\Users\24418\Desktop\2\Wallpaper3D phone`），2026-10-29 做到 1.1.0，移植了本项目的视差着色器（`renderer/shaders.js`）、视差数学、停帧、配置节流和深度图后处理（`src/depth/processing.js`）。改这些文件时记得两边同步，对应关系见安卓版的 `PROJECT_NOTES.md`。
- 2026-10-27：现有功能定为 **v1** 并完成打包（取代 10-25 的"暂不考虑打包"）：`npm run build` 出 NSIS 安装包，安装版已实测，同一天以 v1.0.0 发布到 GitHub Releases。过程和以后的发版步骤见 §9 阶段 6。
- 特效视频素材（`overlay/`、`elements/`）进 git。（2026-11-13 这些视频因为来源说不清全部删掉了，见阶段 18。）

---

## 1. 一句话概括

Electron 桌面应用：用户选一张图片 → 用 Depth Anything V2（ONNX，`onnxruntime-node` 推理）生成灰度深度图 → 渲染进程用 Pixi.js 自定义 2.5D 视差着色器全屏绘制 → 主进程轮询全局鼠标位置，画面随鼠标产生伪 3D 视差。窗口通过 `koffi` 直接调 user32 注入到 Windows 桌面 WorkerW 层，显示在桌面图标下方。

也可以把本地视频设成壁纸（2026-11-03）：不动 / 3D 视差（整段视频共用一张深度图）/ 整体平移三种效果，可以开声音。用户自己选过的图片和视频都留在壁纸页的「我的壁纸」里。只记路径，同一个盘里挪动、改名后会自动找回（2026-11-20，见 4.9）。

每次解锁电脑后还可以全屏放一段自己的视频（2026-11-05）：盖住任务栏，淡入淡出，放完回到桌面，见 4.6。

导入自己的图片、视频和解锁视频时可以手动裁剪（2026-11-05）：框的比例固定是屏幕比例，只记住区域，不生成新文件，见 4.7。

在此之上可以叠加：
- **自定义元素**：用户导入的图片 / GIF / 视频（含绿幕）。原来还有两个自带的爆炸元素，2026-11-13 删掉了，现在没有自带元素。元素在 Pixi 场景里渲染，和背景一样随鼠标视差，并被更近的背景物体遮挡。
- 黑胶唱片机（本地音乐）、全屏视频特效（滤色 / 绿幕）、Canvas 天气粒子。

---

## 2. 技术栈与运行环境

| 项 | 现状 |
|---|---|
| 桌面框架 | Electron ^28.3.3（Chromium 120），electron-builder ^24.9.1 |
| 渲染 | Pixi.js 7.4.2（npm 本地依赖，版本锁定），自定义 Filter / Mesh 着色器 |
| 动图解码 | Chromium 自带的 WebCodecs `ImageDecoder`（没有引入 `@pixi/gif`） |
| 深度模型 | Depth Anything V2 Small。应用里用 `onnxruntime-node`（1.31.1，版本锁定）在 utilityProcess 子进程里推理（`src/depth/`），前后处理从 `generate_depth_map.py` 移植，结果和 Python 版逐像素一致。ONNX 输入固定 518×518（不能保持原图比例）；输出深度图最长边 1920 |
| Win32 调用 | `koffi`（3.3.6，版本锁定）在主进程里直接调 user32.dll（`src/win32.js`）。程序运行时不启动 PowerShell，原因见 §9 阶段 12 |
| Python | 项目内 `venv/`（3.11.9），只装了 onnxruntime / numpy / pillow。应用本身不再用 Python，只给 `tools/` 下的素材脚本和 Python 测试用 |
| ONNX 模型 | 根目录（`.gitignore` 忽略）：`_ir9.onnx` 100MB（选最大的，实际用这个）、`_int8.onnx` 28MB、2MB 的空壳。打包时 `_ir9.onnx` 复制成 `resources/models/depth_anything_v2_small.onnx` |
| 打包 | electron-builder，只出 NSIS 安装包（`npm run build` → `dist/Kirie-Setup-<版本>.exe`，约 334MB；装好约 560MB）。素材和模型在 `resources/` 下（asar 外），onnxruntime 的 dll 解包到 `app.asar.unpacked` |
| 界面字体 | 自带在 `ui/fonts/`（SIL OFL，约 6.3MB）：思源宋体（中文大标题，按字切成 101 片按需加载）、Saira（英文小字和数字）。正文用系统的思源黑体 / 微软雅黑 |
| 测试 | Node 内置 `node --test`（`npm test`）；预处理脚本用 Python `unittest` |
| 平台 | 仅 Windows，仅主显示器 |

- 启动：`npm start`；`npm run dev` 会打开 DevTools。
- 打包：`npm run build`。日志在数据目录的 `logs/main.log`（主进程和各窗口的控制台输出都在里面，页面的错误带文件名和行号，打包后排查问题看这个）。别人电脑上出问题时让对方点设置页"设置"→"问题反馈"→"生成报告"，把桌面上的 txt 发过来（见阶段 20）。
- 测试：`npm test`；Python 用 `venv/Scripts/python.exe -m unittest tools/test_<名字>.py`（`test_generate_depth_map`、`test_prepare_wallpapers`、`test_prepare_builtin_element`、`test_make_icon`）。
- 浏览器预览（不用启动 Electron 就能看渲染效果）：`venv/Scripts/python.exe -m http.server 8765`，打开 `http://localhost:8765/index.html`；摆放模式加 `?mode=edit`。数据来自 `dev/dev-config.json`。

---

## 3. 文件地图

```
壁纸/
├── main.js                  主进程：窗口、WorkerW 注入、鼠标轮询、IPC、托盘、全屏/电源监听、摆放窗口
├── preload.js               contextBridge 暴露 window.electronAPI（含 elements / placement 命名空间）
├── index.html               壁纸页（也是摆放窗口，?mode=edit）
├── style.css                壁纸页样式（含摆放模式 UI）
├── ui/                      设置窗口和壁纸页共用的界面基础
│   ├── tokens.css           颜色（夜间 / 日间）/ 字体变量 + 面板 .panel、盖在壁纸上的浮层 .float、按钮、开关、分段按钮、滑块（含深度色带）、状态标签、键帽、警示斜纹 .hz、半调网点 .halftone
│   ├── fonts/               自带字体和 OFL 许可证（noto-serif-sc.css 由 tokens.css 引入）
│   └── icons.js             Lucide 图标雪碧图（Icons.svg）+ 滑块填充（UIControls.paintRange）
├── settings.html            设置窗口：只有结构（左侧导航 + 六个页面 + 提示条 + 挂不上桌面时的提示）
├── settings/
│   ├── settings.css         设置窗口布局
│   ├── main.js              入口：组装外壳和各页面，读一次配置分给各页面；壁纸没挂到桌面层时显示提示
│   ├── shell.js             导航切页、右下角提示条（setStatus）、"正在使用"卡片、导航角标
│   ├── controls.js          各页面共用的小工具：建节点、滑块、分段按钮、开关、按钮、问号说明（往上 / 往下弹）
│   ├── depth-preview.js     实时视差预览（WebGL，和壁纸同一个公式）+ 原图 / 深度图切换；也能播放视频、显示三种效果
│   ├── wallpaper-page.js    "壁纸"页：选图片或视频、视频的效果和声音、生成深度图（进度在操作栏）、应用、托盘转来的图片
│   ├── my-wallpapers-panel.js "壁纸"页的「我的壁纸」：第一格"从电脑选择…"（图片或视频）+ 自己选过的图片和视频、移除、找不到文件（点一下选它现在的位置）、补缩略图
│   ├── gallery-panel.js     "壁纸"页下方的默认壁纸图库（平铺）
│   ├── parallax-page.js     "视差"页：强度、跟手程度、对焦深度、恢复推荐值；当前是视频时提示哪些设置不起作用
│   ├── elements-tab.js      "元素"页：素材库 + 左右两栏（元素列表 / 分页的调整面板）
│   ├── effects-page.js      "特效"页：天气 + 视频特效
│   ├── music-page.js        "唱片机"页：播放控制和进度条、歌单（添加 / 删除 / 拖动排序 / 点一首播放 / 每首的封面）、播放顺序、外观
│   ├── unlock-page.js       "解锁动画"页：选视频、开关、淡入淡出时长、声音、预览
│   ├── crop-dialog.js       裁剪框：导入壁纸、解锁视频时弹出，只负责让用户选出区域，存到哪里由调用的页面决定
│   ├── system-page.js       "设置"页：开机自启、深度图缓存、卸载软件（确认框里选要不要删数据）
│   └── thumbnail.js         导入素材、选壁纸时生成缩略图（顺带检查能不能读、取视频时长）
├── renderer/                壁纸页脚本（普通全局脚本，按 index.html 里的顺序加载）
│   ├── shaders.js           背景着色器 + 元素着色器，共用 PARALLAX_GLSL 视差公式
│   ├── ui.js                加载遮罩 / Toast / 错误提示
│   ├── host.js              运行环境抽象：Electron 走 electronAPI，浏览器走 dev/ 下的假数据
│   ├── parallax-scene.js    Scene：Pixi 应用、背景视差滤镜、壁纸 / 深度图纹理；视频壁纸和三种效果（不动、整体平移用 1×1 白色深度图）
│   ├── video-wallpaper.js   视频壁纸：隐藏的 <video> 做纹理，每个新视频帧更新纹理并叫醒画面（requestVideoFrameCallback）
│   ├── weather.js           天气管理器：画布、按配置切换特效、每帧算风和视差
│   ├── weather/             五种天气：kit.js（离屏贴图、贴图矩阵、粒子基类）+ rain / snow / sakura / leaves / sunlight
│   ├── vinyl.js             唱片机：唱臂抬起 / 摆入 / 放下、唱片加减速（Web Animations）、音乐淡入淡出、每首歌的封面、进度和跳转、位置和大小
│   ├── video-overlay.js     全屏视频特效
│   ├── unlock-player.html / unlock-player.js 解锁动画的全屏播放页：放视频，把进度和操作报给主进程
│   ├── elements/
│   │   ├── sources.js       素材源：图片 / 动图（ImageDecoder）/ 视频 → Pixi 纹理
│   │   ├── element-shader.js 元素着色器实例
│   │   ├── elements-layer.js 元素渲染层：视差位移、深度遮挡、旋转 / 透视变形 / 变色、间隔播放、点击播放、排序
│   │   └── depth-sampler.js CPU 读深度图（自动贴地）
│   ├── edit-mode.js         摆放模式：拖动、角点缩放、边点拉伸、旋转手柄、自由变形、翻转、深度滑块、Enter / Esc
│   ├── vinyl-edit-mode.js   摆放唱片机（同一个摆放窗口）：拖动、角点缩放、复原
│   └── main.js              入口：配置、鼠标、动画循环、IPC
├── shared/                  纯逻辑（UMD，Node 测试和渲染进程共用，挂在 window.Shared）
│   ├── parallax-math.js     Cover 映射、视差位移、光线步进（着色器的 JS 版，测试用）、元素屏幕位移、整体平移的放大（panCover）和三种效果的参数换算（motionParams）
│   ├── elements-model.js    自定义元素数据结构与纯函数
│   ├── playback.js          动图取帧、间隔播放调度、点击播放状态机
│   ├── frame-pacing.js      空闲停帧判断；暂停时视频壁纸要不要接着放（keepVideoPlaying）
│   ├── config-sync.js       配置节流保存、只应用变化的配置段、换壁纸用的只认最后一次的串行队列
│   ├── vinyl-player.js      唱片机纯逻辑：唱片匀加减速、唱臂随进度的角度、桌面点击判断、位置和大小（normalizeLayout / clampCenter）、进度和跳转消息的检查（cleanProgress / cleanSeek）
│   ├── playlist.js          歌单纯逻辑：旧配置迁移、增删、排序、每首的自选封面（setTrackCover）、上一首 / 下一首、播完接哪首
│   ├── my-wallpapers.js     我的壁纸列表（加入、去重、排序、移除、迁移）、当前壁纸是图片还是视频（resolveCurrent）
│   ├── crop.js              裁剪区域的纯逻辑：整理配置里的值、框的默认位置、移动、缩放、换比例、比例文字、模糊判断、CSS 和网址格式
│   ├── unlock-animation.js  解锁动画纯逻辑：配置补全、时长换算、状态转换表（transition）
│   └── placement-math.js    摆放几何：框坐标 ↔ 屏幕、拖动、缩放、拉伸、旋转、自由变形、透视权重、点击命中、深度取样
├── src/
│   ├── elements/
│   │   ├── library.js       素材库：识别格式、读 manifest、导入复制、缩略图、file URL
│   │   ├── ipc.js           elements:* / placement:* IPC
│   │   ├── placement-controller.js 摆放会话（保证只有一个窗口，异常时按取消处理）
│   │   ├── placement-window.js 建铺满整个屏幕的窗口（构造参数会被裁到工作区，建好后要再 setBounds）
│   │   └── migrate.js       旧"自定义贴纸"配置迁移
│   ├── unlock-animation/
│   │   ├── controller.js    控制器：全屏窗口的一生、计时、跳过、各种出错情况
│   │   ├── player-window.js 全屏窗口的配置（都是真实解锁实测过的）
│   │   ├── files.js         导入视频、算出这次放什么、清理文件
│   │   ├── ipc.js           unlock:* IPC
│   │   └── preload.js       全屏窗口的 preload
│   ├── wallpaper-native.js  WorkerW 注入；挂不上时的兜底模式（放到所有程序后面，定时压回去）；桌面起来了没有
│   ├── wallpaper-recovery.js 壁纸没了自动弄回来：窗口没了重建，页面或显卡进程崩溃后重新加载，反复出事就停手（4.10）
│   ├── win32.js             用 koffi 调 user32.dll，注入、全屏检测、桌面点击共用
│   ├── fullscreen-detector.js 全屏检测
│   ├── desktop-click-watcher.js 桌面单击检测（有"点击播放"元素时才开，壁纸停着时不开）
│   ├── depth/
│   │   ├── generator.js     深度图生成入口：找模型、开推理子进程、收结果
│   │   ├── inference-process.js 推理子进程（utilityProcess）：缩放 → ONNX → 后处理 → PNG
│   │   ├── processing.js    数值处理（Pillow 兼容的 bicubic、外扩、三次均值模糊、量化）
│   │   └── png.js           8 位灰度 PNG 编码
│   ├── diagnostics/         诊断报告和问题反馈（阶段 20）
│   │   ├── index.js         生成报告（收集 → 拼 txt → 去掉用户名 → 存桌面 → 选中）、到 GitHub 反馈
│   │   ├── collect.js       收集各部分信息，每部分单独 try
│   │   ├── report.js        拼报告、GitHub 用的摘要、文件名、存文件（BOM + CRLF，桌面写不进去就换地方）
│   │   ├── redact.js        去掉路径里的 Windows 用户名
│   │   ├── logs.js          读日志末尾、挑最近的 error / warn
│   │   ├── software.js      从进程名认出安全软件、别的壁纸软件
│   │   ├── github.js        新建 issue 的地址（控制长度）
│   │   ├── error-prompt.js  主进程出错时的中文提示框（限频）
│   │   └── crash-log.js     窗口 / 子进程崩溃、窗口没响应、页面控制台输出（带行号）写进日志
│   ├── file-tracking/       导入的文件挪走、改名后自动找回（4.9、阶段 22）
│   │   ├── index.js         什么时候检查（启动 / 设置窗口获得焦点 / 每 60 秒）、换路径、手动接上、files:* IPC
│   │   ├── tracker.js       记编号（userData/file_ids.json）、按编号找回并确认是原来那个文件
│   │   ├── file-id.js       读 NTFS 文件编号、用 kernel32 的 OpenFileById 按编号查现在的路径
│   │   └── paths.js         纯逻辑：收集配置里的用户文件路径、批量换路径、顺带接上、是不是同一类文件
│   ├── audio-cover.js       唱片机每首歌的封面：读 mp3 / flac / m4a 自带的封面、找同名图片、缓存到 userData/vinyl_covers（阶段 23）
│   ├── store.js             config.json（安全写入 + 备份，见 4.5）/ 深度缓存（文件挪走后跟着改 key）/ custom_elements 目录 / 我的壁纸缩略图（wallpaper_thumbs）/ 卸载清单
│   ├── unused-files.js      启动时清理配置没引用的素材文件；配置和备份都坏过就不清理（4.5）
│   ├── uninstaller.js       设置页卸载：找安装目录里的卸载程序，带上删不删数据的参数打开它
│   ├── gallery.js           默认壁纸图库：读 manifest、按路径查找、旧路径迁移（含删掉的默认壁纸）
│   ├── removed-assets.js    删掉的自带视频特效和爆炸元素：启动时清理旧配置里的引用
│   └── tray-manager.js      托盘菜单（含"问题反馈"子菜单）
├── elements/                默认元素：只有 manifest.json，列表是空的（爆炸视频 2026-11-13 删掉了）
├── wallpapers/              默认壁纸图库：manifest.json + 图片 + depth/ + thumbs/
├── tools/prepare_builtin_element.py  默认绿幕元素预处理（裁剪 / 缩放 / 缩略图）
├── tools/desktop-diagnose.bat       壁纸挂不上桌面层时收集排查信息（系统、窗口层级、"显示桌面"前后的变化、日志），结果放在桌面的 txt 里。没打进安装包，一般情况用软件里的诊断报告就够了（阶段 20）
├── tools/prepare_wallpapers.py       默认壁纸图库素材生成（缩图 / 缩略图 / 深度图；`--depth-only` 只重算深度图）
├── tools/make_icon.py               软件图标生成：assets/icon.ico（九个尺寸）、icon.png、icon.svg、icon-20.svg（阶段 24）
├── dev/                     浏览器预览用的假配置和示例 GIF
├── build/installer.nsh      NSIS 自定义脚本：卸载向导的"同时删除我的数据"勾选框、删数据、删开机自启
├── docs/install/            给用户的安装注意事项：install-guide.html 是源文件，Kirie-Install-Guide.pdf 由 Edge 无头模式导出（命令写在 html 开头的注释里）。写着最新版的版本号和 SHA-256，发新版要改
├── test/                    Node 单元测试
├── generate_depth_map.py / export_onnx.py   Python 版深度图（tools/prepare_wallpapers.py 在用；应用里已换成 src/depth/）
├── requirements.txt         venv 里的 Python 依赖（版本锁定；第一行的编码声明不能删，见 §9 阶段 5）
├── LICENSE                  MIT，只管代码；素材、字体、模型的许可见 README"许可"一节
├── licenses/                随安装包分发的第三方许可证（深度模型的 Apache-2.0，打包时放进 resources/models/）
├── background.png / background2.png / depth_map.png   默认素材
└── default wallpaper/       （在 .gitignore 里）默认壁纸的原图，图库素材由它生成，可以删除
```

---

## 4. 核心流程

### 4.1 启动
1. `app.whenReady` → `new AppStore()` → **迁移旧贴纸配置** → 注册 IPC → 创建壁纸窗口 → 托盘 → 全屏检测 → 电源监听 → 打开设置窗口（开机自启带 `--autostart`，不打开）。
2. 壁纸窗口 `ready-to-show`：发 `config:load`，开始 30fps 鼠标轮询（壁纸停着时不轮询），异步注入 WorkerW，挂不上时走兜底模式（见 4.8）。窗口后来没了会重建，见 4.10。
3. 渲染进程 `start()`：读配置 → 有上次的壁纸就用它（图片用它的深度缓存，没有缓存时用占位深度图；视频见 4.2.1；文件找不到时退回 `background.png` 并提示）→ `Scene.load` / `Scene.loadVideo` → 加载自定义元素 → 启动 ticker。

### 4.2 换壁纸（设置窗口）
`选择壁纸`（默认壁纸，或者「我的壁纸」里的图片 / 视频；"从电脑选择…"选完先生成缩略图确认能读，再放进「我的壁纸」）→ `生成深度图`（preload 用 Chromium 解码成 RGBA，视频取时长 30% 处的一帧 → 主进程开推理子进程 → 存进深度缓存）→ `应用壁纸`（主进程按 `{ type, path, effect?, sound? }` 存当前壁纸，发 `wallpaper:show`）→ 壁纸窗口按顺序换（只认最后一次）：图片 `Scene.load`，视频 `createVideoWallpaper` + `Scene.loadVideo`，旧的纹理 / 视频都释放。

### 4.2.1 视频壁纸
- 三种效果：不动（强度 0）、3D 视差（整段视频共用一张深度图，和图片一样做光线步进）、整体平移（1×1 白色深度图 + 对焦 0，整张画面在深度 1，位移 = 鼠标 × 强度；画面按 `panCover` 放大，移到最边上也不露边）。参数换算都在 `Shared.parallax.motionParams`，壁纸和设置页预览共用。
- 元素：不动 / 整体平移时没有深度图，不遮挡（元素着色器的 `uOcclusion`），自动贴地不起作用；整体平移时元素也放到深度 1，和画面一起动。
- 停帧：视频纹理不让 Pixi 自己更新，`requestVideoFrameCallback` 每个新帧更新纹理；ticker 停着时只画这一帧，所以静止时按视频帧率重画，鼠标一动照常 60 帧。
- 暂停：`renderer:pause` 带原因（`covered` 被窗口挡住 / `system` 锁屏睡眠 / `placement` 摆放）。只有被挡住并且开了声音时视频继续放（声音不断），其余都停。全屏检测把最大化窗口也算全屏，所以要这样分开。解锁时如果还被挡着，主进程补发一次 `covered`。

### 4.3 视差渲染
- 位移公式：深度 t 的内容挪 `−parallaxUV(t)`，`parallaxUV = mouse × (t − focus) × strength`（软截断）。
- 背景：屏幕 UV 按 Cover 映射到图片 UV → **光线步进**（`rayMarchUV`）找出这个像素实际显示的图片位置：从最近一层往最远一层试，第一个碰到的表面就是挡在最前面的，再二分收准 → 取色。原来是"取该处深度、直接偏移一次"，前景挪动时会被拉扯、对折出重影（见阶段 8）。
- 自定义元素：整体按自身深度平移 `−parallaxUV / coverScale`，和同深度的背景移动完全一致。
- 遮挡：元素每个像素和"该像素上实际显示的背景内容"的深度比较（用同一个光线步进找到显示的位置再取深度），场景更近就挡住，边缘 `smoothstep` 过渡。
- `rayMarchUV` 在 `renderer/shaders.js`（GLSL）和 `shared/parallax-math.js`（JS，有单元测试）各有一份，算法和步数参数要一致；设置页预览（`settings/depth-preview.js`）也用它。
- 停着的时候什么都不动：空闲（鼠标没动、没有动画）时不请求出帧；被挡住、锁屏、摆放时，除了音乐和开了声音的视频壁纸都停：天气、元素、视频特效、唱片机的动画，主进程也不发鼠标位置、不查桌面点击。两件事要注意：
  - 暂停期间配置照样会变（歌单自动换到下一首就会），以后加会动的东西，这时候也不能让它动起来。`test/vinyl-pause.test.js`、`test/video-overlay.test.js` 管这个。
  - Pixi 自带的鼠标事件在 `parallax-scene.js` 里关掉了，别再打开：它按屏幕刷新率一直空转，画面停了也不停。

### 4.4 自定义元素
- 设置页点素材 → `elements:startPlacement` → 主进程开全屏置顶的摆放窗口（`index.html?mode=edit`，大小和壁纸一样，盖住任务栏，关掉了 Windows 11 的圆角和描边，见阶段 26），同时静默暂停壁纸。
- 摆放窗口里拖动 / 缩放 / 调深度（新元素默认"自动贴地"）→ Enter 或"确认"→ `placement:commit` → 写配置 → 关窗 → 恢复壁纸并广播配置。
- Esc、取消、窗口被关、渲染进程崩溃、无响应都按取消处理，不会留下置顶窗口。

### 4.5 配置同步
任何改动 → 主进程写 `config.json` → `broadcastConfig()` 同时推给壁纸窗口和设置窗口。

怎么保证配置不丢（2026-12-24）：
- 写：先写 `config.json.tmp`，确实存进磁盘后改名换上去，再抄一份 `config.backup.json`，所以什么时候断电都至少有一份是完整的。文件正被杀毒、备份软件占着改不了名时，退回直接写。
- 读：`config.json` 读不出来（空的、只有一半、全是 0、被删）就用备份。两份都没了才用默认设置，同时记下 `keepUnusedFiles: true`：素材列表空了不代表用户不要那些文件，以后启动都不清理 `custom_elements/` 和 `unlock_animation/`。
- 第一次运行（两份配置、两个素材文件夹都没有）直接用默认设置，不算出事。

### 4.6 解锁动画
- 锁屏（`lock-screen`）：功能开着、视频文件在，就建全屏窗口，黑底，视频预加载后停在开头，窗口藏在锁屏界面下面。必须这时候建：实测锁屏界面让开比 `unlock-screen` 还早 11 ~ 32 毫秒，解锁后才建窗口一定先露出桌面。
- 解锁（`unlock-screen`）：视频从透明淡入（黑底上就是从黑屏淡入），注册 Esc。壁纸继续暂停。唱片机锁屏时本来就不停，所以动画开着声音时单独让路：音量渐变到 0，只改音量，不碰播放状态（`vinyl:duck`）。
- 快放完或跳过：主进程改窗口透明度淡出，直接露出真实桌面，动画的声音跟着降下去，壁纸和唱片机同时恢复。淡出结束销毁窗口。
- 窗口要点：`BrowserWindow` 构造参数的大小会被裁到工作区，建好后要再 `setBounds` 才能盖住任务栏；显示前用 DWM 属性关掉 Windows 11 的圆角和 1 像素描边，否则四个角和边缘露出桌面（阶段 26）；`focusable: false` 加 `showInactive()` 不抢焦点；解锁时 `moveTop()`，否则任务栏是前台窗口时会盖在上面；Esc 走 `globalShortcut`，只在解锁后注册（锁屏界面也可能按 Esc）；鼠标跳过要监听 `mouseup`，窗口不能激活时 `mousedown` 可能被吞掉。
- 状态转换在 `shared/unlock-animation.js` 的 `transition`，窗口和计时在 `src/unlock-animation/controller.js`。保险：点鼠标在任何状态都能关窗口、解锁后 3 秒加载不好就关、看门狗、窗口崩溃或无响应、收不到解锁事件时查 `powerMonitor.getSystemIdleState`（读到过 `locked` 才生效，同时清掉主进程的锁屏状态，否则壁纸一直停着）。解锁时再查一次该不该放：可能是从远程桌面连进来解锁的。
- 视频复制到 `userData/unlock_animation/`：和我的壁纸只记路径（挪走后靠编号找回，见 4.9）不同，解锁时用户没法处理文件不见了（比如在拔掉的 U 盘上）。

### 4.7 导入时裁剪
- 裁剪区域 `{ x, y, w, h }` 都是相对原图的比例，不生成新文件，改裁剪不用重新生成深度图。框的比例固定是屏幕比例，默认放在自动裁切的位置。
- 入口：壁纸页"从电脑选择…"（点取消等于没导入）、「我的壁纸」格子上的裁剪按钮、解锁动画页选视频和"重新裁剪"。三处共用 `settings/crop-dialog.js`。
- 壁纸：`Shared.parallax.cropCover` 在区域内做 Cover 映射。只改映射不够，视差会取到屏幕外的内容，所以背景、元素、设置页预览的着色器都把取色限制在区域内（`uCropMin` / `uCropMax`，没有裁剪时是原来的 0.001 ~ 0.999）。强度乘 `cropZoom`，屏幕上的位移和不裁时一样。整体平移的 `panCover` 在区域内留余量。
- 点"确定"时框没动也记下来：否则水印刚好在自动裁切的范围外时，用户看到它被裁掉了，鼠标一动它又滑进来。
- 当前壁纸的裁剪在应用时抄一份（`currentVideo.crop`、`currentImageCrop`）：壁纸从「我的壁纸」移除后桌面上的裁剪要保留，重启、再点"应用壁纸"都一样。主进程 `applyWallpaper` 用 `withCrop` 取裁剪：先看「我的壁纸」，没有再看当前壁纸，所以托盘换壁纸也用得上。
- 改的是桌面上正在用的壁纸时马上更新，不用再点"应用壁纸"。这是例外：用户看到水印还在，会以为没成功。
- 解锁视频：播放页用 CSS `object-view-box` 配合现有的 `object-fit: cover`（Chromium 104 起支持，实测 Electron 28 对 `<video>` 有效）。
- 缩略图重新裁剪后要换文件名：地址不变的话，设置窗口会一直显示缓存里的旧图。

### 4.8 挂不上桌面层时（兜底模式）
- 注入失败时（比如被 360 拦下）`showBehindOtherWindows`（`src/wallpaper-native.js`）把壁纸当普通窗口显示：调大小、鼠标穿透、`HWND_BOTTOM`，最后 `showInactive()`。先放到底再显示，不会闪一下盖住程序。放不到底就不显示：宁可没有壁纸，也不能挡住用户。
- 系统把 Progman 钉在最底下，`HWND_BOTTOM` 落到它正上方，所以壁纸在所有程序后面，只盖住桌面图标（图标还能点）。
- 每秒看一次壁纸下面紧挨着谁，不是桌面窗口就压回去。最小化的窗口会沉到壁纸下面，"显示桌面"恢复它们时不激活，不压回去就全被盖住。
- 窗口比屏幕矮 1 DIP：盖满显示器的无边框窗口会被系统当成全屏程序，任务栏沉到壁纸下面。
- 不用去圆角：壁纸窗口建的时候用了 `thickFrame: false`，样式里没有 `WS_CAPTION`（`0x14000000`），Windows 11 本来就不加圆角和描边（2026-11-22 实测，见阶段 26）。
- 壁纸窗口不能当文件对话框的父窗口（`dialogParent`）：系统会把父窗口一起提上来。
- 设置窗口用 `app:isOnDesktopLayer` 取结果，没挂上就在内容区最上面显示提示。这个调用等注入结束才返回，设置窗口比注入先打开也没关系，不用另外推送。

### 4.9 导入的文件挪了以后（2026-11-20）
- 管的路径：「我的壁纸」、`currentImage` / `currentImageCrop.path` / `currentVideo.path` / `currentVideo.imageAtTime`、歌单（`vinyl.playlist[].path`、`vinyl.current`）、唱片封面、视频特效里自己的视频，还有深度图缓存。元素和解锁动画导入时复制了，不用管。字段列表在 `src/file-tracking/paths.js` 的 `collectPaths`。
- 记编号：`fs.stat`（`bigint: true`）的 `dev`（卷序列号）+ `ino`（NTFS 文件编号）+ 大小，存在 `userData/file_ids.json`。配置改动后 2 秒补记新加的文件。网络路径、默认壁纸、安装目录和数据目录里的文件不记。
- 什么时候检查：启动时（建窗口之前，所以壁纸窗口拿到的就是新路径）、设置窗口获得焦点、每 60 秒。存在判断用异步的 `fs.promises.access`。
- 找回：用原路径的盘符打开卷，`OpenFileById` + `GetFinalPathNameByHandleW` 取现在的路径。要同时满足才算：不在 `$Recycle.Bin` 里（实测扔进回收站编号不变）、同一类文件（`sameKind`：图片 / 视频 / 音频一样，能不能当壁纸也一样，「我的壁纸」不支持 gif）、大小一样、编号一样。
- 找回后：配置里所有引用一起换（歌名、视频特效名等于旧文件名时跟着换），深度图文件改名成新 key（不用重新生成），先给两个窗口发 `files:relocated`，再广播配置。唱片机、视频特效收到后只换掉记着的路径，不从头重放；设置页选中的那一格跟着换。不弹提示，只写日志 `[FileTracking] 找回`。
- 唱片机要放的歌文件不在：先 `files:locate` 找一下，找到了接着放，找不到才跳下一首。
- 找不回的：挪到别的盘（复制 + 删除，编号会变）、FAT32 / exFAT 的 U 盘、ReFS（开发驱动器）、网络路径、U 盘换了盘符、更新前就已经丢了的。「我的壁纸」的格子和歌单里的歌点一下弹出选文件（`files:relink`，主进程弹对话框，只能选同一类），接上后原来同一个文件夹（含子文件夹）里其它找不到的按相对位置顺带接上；壁纸重新生成缩略图；接上的是当前壁纸就马上重新应用。视频特效用"导入视频…"重选。
- 设置页开着时文件被挪走、又没找回：配置没变不会重画。主进程每次检查完发 `files:checked`（带 `{ checked, missing }`），设置页只拿它和上次画的比，变了才重画；设置页自己不再定时查文件（网络盘断了同步查会卡住窗口）。
- 外接硬盘拔掉、开机时还没挂上（这会儿不能检查）：配置里还在引用的路径，编号记录留着，插回来后照样找回。
- 列表外的扩展名（歌单、视频特效的对话框能选任何文件，比如 `.opus`）：扩展名一样就算同一类，手动接上时对话框按这个扩展名过滤。盘符根目录（U 盘根目录放歌）也能顺带接上。
- 正在播的大视频（实测 40MB）Windows 不让改名（文件正在使用）；小视频和歌是整个读进内存的，可以改名，照常播。

### 4.10 壁纸没了自动恢复（2026-12-24）
- `src/wallpaper-recovery.js`，`main.js` 里建一个。出事后等 1 秒再动手：显卡进程和页面常常一起崩，这样只恢复一次。
- 壁纸窗口没了（资源管理器重启时，挂在它里面的窗口会跟着没）：每秒看一次桌面，Progman 和图标层都在了（`isDesktopReady`）就重建窗口。流程和启动时一样，所以也是挂好了才显示，挂不上照样走兜底模式。
- 页面进程或显卡进程崩溃：主进程 `webContents.reload()`。显卡进程短时间里连崩两次后，Chromium 不再给页面 WebGL，页面自己刷新没用，要由主进程来。
- 10 分钟里最多自动恢复 3 次，超过就停手：万一是壁纸自己引起的，不能让桌面一直崩。停手后在设置里点"应用壁纸"会再试一次。
- 还没恢复好时点"应用壁纸"：照样存进配置，设置页提示正在恢复，恢复后显示的就是新选的那个。
- 重新加载的页面等不到 `ready-to-show`，所以每次 `renderer:ready` 都补发一次 `config:load`，再重发暂停、唱片机让路的状态。全屏期间崩溃的，恢复后仍然停着。
- 退出软件时先 `stop()`，不然关掉的壁纸窗口会又被建回来。

---

## 5. IPC 一览

| 通道 | 方向 | 作用 |
|---|---|---|
| `dialog:selectWallpaper` / `selectAudioFiles`（可多选）/ `selectCover` / `selectOverlayVideo` | R→M | 文件对话框，只返回路径（`selectWallpaper` 是 `{ path, type: 'image'|'video' }`；旧的 `selectImage` 已删，托盘直接在主进程里开对话框） |
| `settings:prepareImage` | M→R | 托盘选了一张没有深度图的图片：设置窗口生成深度图后自动应用 |
| `overlay:getPresets` | R→M | 全屏视频特效列表 |
| `gallery:list` | R→M | 默认壁纸图库列表 |
| `depth:generate` / `depth:progress` | R→M / M→R | 生成深度图（带 `{ imagePath, blurRadius, width, height, rgba }`）/ 进度 |
| `cache:*`、`depth:*CacheDir` | R→M | 深度图缓存与目录（`cache:getDepthMap` 对默认壁纸返回自带的深度图） |
| `config:save` / `config:get` / `config:load` | R→M / M→R | 配置读写 + 广播（壁纸窗口和设置窗口） |
| `wallpaper:apply` / `wallpaper:show` | R→M / M→R | 应用壁纸：`{ type: 'image', path }` 或 `{ type: 'video', path, effect, sound }`（`apply` 收到字符串当图片）。`apply` 返回桌面上换了没有，壁纸正在恢复时是 `false`（见 4.10）。原来的 `image:new` 换成了 `wallpaper:show` |
| `myWallpapers:add` / `remove` / `update` / `setThumb` / `setCrop` | R→M | 我的壁纸：加入（带缩略图 Data URL、时长和裁剪）/ 移除（删缩略图，不删原文件）/ 改视频的效果和声音 / 补缩略图 / 改裁剪并换缩略图；改完广播配置 |
| `mouse:move` | M→R | 全局鼠标坐标，壁纸停着时不发 |
| `desktop:click` | M→R | 桌面被单击（坐标相对主显示器）：点中唱片机就播放 / 暂停，否则触发"点击播放"的元素；壁纸暂停或摆放中不发 |
| `renderer:pause` / `renderer:resume` | M→R | 暂停 / 恢复；带 `{ silent: true }` 时不弹提示。暂停带 `reason`：`covered` 被窗口挡住 / `system` 锁屏睡眠 / `placement` 摆放（决定视频壁纸停不停） |
| `elements:getBuiltin` / `import` / `removeAsset` / `saveThumb` / `updateInstance` / `removeInstance` / `startPlacement` | R→M | 自定义元素 |
| `placement:getDraft` / `commit` / `cancel` | R→M | 摆放窗口（草稿是元素 `{ instance, asset }` 或唱片机 `{ kind: 'vinyl', vinyl }`） |
| `vinyl:startPlacement` | R→M | 打开摆放窗口拖动唱片机 |
| `vinyl:resolveCover` | R→M | 一首歌该显示哪张封面：`{ path, cover }` → `{ file, source: 'manual'|'embedded'|'sidecar'|'none' }`（壁纸、摆放窗口、设置页都用） |
| `vinyl:progress` | R→M→R | 壁纸 → 设置页的播放进度 `{ path, currentTime, duration, playing }`，主进程只在设置窗口显示着时转发 |
| `vinyl:seek` / `vinyl:requestProgress` | R→M→R | 设置页 → 壁纸：跳到 `{ path, time }`（path 不是正在放的那首就不跳）/ 要一次当前进度 |
| `unlock:selectVideo` / `setVideo` / `setCrop` / `remove` / `getInfo` / `preview` | R→M | 解锁动画：选视频 / 导入（复制文件、打开开关）/ 重新裁剪 / 移除 / 文件在不在、视频和缩略图地址 / 预览。开关、淡入淡出、声音走 `config:save` |
| `unlock:player-event` / `unlock:start` / `unlock:fade-out` | R→M / M→R / M→R | 全屏播放页上报 `ready`、`near-end`、`skip`、`error` / 主进程通知开始播放 / 开始淡出（带时长，声音跟着降） |
| `vinyl:duck` | M→R | 解锁动画开着声音时，唱片机音量降到 0 / 恢复 |
| `app:getUninstallInfo` / `app:uninstall` | R→M | 能不能卸载（开发版、找不到卸载程序时不能）/ 打开卸载程序（带 `{ deleteData }`）并退出 |
| `app:getScreenInfo` | R→M | 主显示器的宽高和缩放比例（裁剪框的比例和"可能会模糊"的提示用） |
| `app:isOnDesktopLayer` | R→M | 壁纸有没有挂到桌面层，注入结束才返回（没挂上时设置窗口显示提示） |
| `diagnostics:generateReport` / `openGitHubFeedback` / `openLogDir` | R→M | 问题反馈：生成诊断报告（`{ success, path, fileName }` 或 `{ success: false, error }`）/ 先生成报告再打开 GitHub 反馈页（报告失败也打开）/ 打开日志文件夹 |
| `files:locate` / `files:relink` | R→M | 导入的文件挪走后：按编号找一个文件（找到了顺带换掉配置）/ 弹对话框让用户选它现在的位置，同一个旧文件夹里的顺带接上（`{ to, count }`、`{ canceled: true }` 或 `{ error }`） |
| `files:relocated` / `files:checked` | M→R | 有文件换了路径 `[{ from, to }]`（在新配置之前到）/ 检查完一遍文件（设置页重新看哪些找不到） |
| `renderer:ready`、`app:*` | R→M | 就绪通知（主进程回发配置和暂停状态）、应用控制 |

---

## 6. 配置结构（`src/store.js`、`shared/elements-model.js`）

```js
{
  parallaxMultiplier: 10, smoothness: 0.08, focusDepth: 0.5, blurRadius: 5,   // 视差强度 5 ~ 30（旧配置超过 30 读出 30）
  blurRadiusVersion: 2,   // 边缘平滑默认值从 8 改成 5 的标记：没有它的旧配置里 blurRadius 还是 8 的读成 5
  autoLaunch, currentImage, depthCacheDir,   // hideDebugPanel 已随调试面板删除，旧配置里留着也不读
  keepUnusedFiles: true,  // 平时没有这个键。配置和备份都坏过才有：启动时不清理素材文件（见 4.5）
  // currentImage 只放图片（旧版本 1.1.0 会把它指向的文件整个读成 base64，指向视频会卡住）。当前视频另放：
  currentImageCrop: { path, x, y, w, h } | null,   // 当前图片的裁剪。currentImage 要保持字符串所以另放；path 对不上 currentImage 时不用
  currentVideo: { path, effect: 'none'|'depth'|'pan', sound, crop?, imageAtTime } | null,
                // imageAtTime：应用视频时的 currentImage。和现在的 currentImage 对不上，说明旧版本之后换过图片，
                // 以图片为准（启动时清掉 currentVideo）。规则在 shared/my-wallpapers.js 的 resolveCurrent
  myWallpapers: [{ path, type: 'image'|'video', addedAt, lastUsedAt, thumb, duration, effect?, sound?, crop? }],
                // 我的壁纸，按 lastUsedAt 从新到旧；只记路径；thumb 是 wallpaper_thumbs/ 里的缩略图；effect / sound 只有视频有；crop 是裁剪区域 { x, y, w, h }（相对原图的比例），没裁过时没有这个键
  myWallpapersVersion: 1, // 迁移标记（不写默认值）：没有它时把当前的用户图片放进我的壁纸，只做一次
  theme: 'dark',          // 设置窗口的界面主题 'dark'|'light'|'system'（不认识的值读成 dark），主进程写进 nativeTheme.themeSource
  vinyl:        { enabled, position, x, y, scale, volume, playing,
                  playlist: [{ path, name, cover? }], current, playMode: 'list'|'one'|'shuffle'|'once' },
                // 旧版本的 audioPath / audioName / loop 读配置时换成一首歌的歌单（shared/playlist.js 的 normalizeVinyl）
                // cover：用户给这首选的封面图；没选时用文件自带的封面或同名图片（src/audio-cover.js）。
                // 旧版本整台唱片机共用的 coverPath 读配置时去掉（阶段 23）
                // position：四个角或 'custom'（x / y 是唱盘中心在屏幕上的比例位置）；scale 0.5 ~ 2
  weather:      { type, density, speed, parallax },
  videoOverlay: { enabled, presetId, customPath, customName, blendMode, opacity, speed },
  unlockAnimation: { enabled, file, name, thumb, duration, fadeInMs, fadeOutMs, sound, crop },   // 时长 0 ~ 3000 毫秒，默认 500 / 700；file / thumb 是 unlock_animation/ 里的文件名；没有视频时 enabled 读成 false；crop 没裁过时是 null
  customElements: {
    library:   [{ id: 'user:<uuid>', name, type: 'image'|'animated'|'video', file, thumb, builtin: false, importedAt }],
    instances: [{ id, assetId, visible,
                  transform: { x, y, width, rotation, stretch, flipX, flipY, warp },   // warp：自由变形时四个角的偏移，null 为不变形
                  depth, depthAuto, opacity,
                  playback: { mode: 'static'|'loop'|'interval'|'click', intervalSec, jitterSec, followClick },
                  chroma: { enabled, strength },
                  effects: { hue, saturation, brightness, tint, tintAmount } }],      // 旧实例缺的字段用 transformOf / effectsOf 补齐
  },
}
```
- 存储位置：`%APPDATA%/interactive-desktop-wallpaper/`（`config.json`、`config.backup.json`（它的备份，见 4.5）、`cache_index.json`、`depth_cache/`、`custom_elements/`、`wallpaper_thumbs/`（我的壁纸的缩略图）、`unlock_animation/`（解锁动画的视频和缩略图）、`file_ids.json`（导入文件的编号，见 4.9）；深度图换到别的文件夹时还有卸载清单 `uninstall_extra_files.txt`，见 §9 阶段 9）。
- 默认元素不在配置里，来自 `elements/manifest.json`，id 为 `builtin:<id>`。

---

## 7. 功能完成度

| 功能 | 状态 | 说明 |
|---|---|---|
| 深度视差渲染 | ✅ | 背景着色器改为 highp，公式与元素共用 |
| WorkerW 注入 | ✅ | |
| 深度图生成（ONNX） | ✅ | onnxruntime-node，开发版和安装版都能用 |
| 深度图缓存 / 迁移目录 | ✅ | |
| 全屏 / 锁屏暂停 | ✅ | 自定义元素的视频和间隔计时也会暂停；2026-12-24 起唱片机的动画也停（音乐照放） |
| 壁纸没了自动恢复 | ✅ 2026-12-24 | 资源管理器重启、页面或显卡进程崩溃后自己回来，见 4.10 |
| 托盘、开机自启 | ✅ | 托盘"更换壁纸"：有缓存直接应用，没有就在设置窗口生成后自动应用 |
| 黑胶唱片机 / 视频特效 / 天气粒子 | ✅ | 天气 2026-10-26 重写（贴图预渲染、景深、真实形状和飘落方式）；唱片机 2026-11-20 起每首歌一张封面、设置页能拖进度条（阶段 23） |
| **自定义元素系统** | ✅ | 图片 / GIF / 动态 webp / apng / mp4 / webm（自带的两个爆炸 2026-11-13 删掉了）；摆放模式（缩放、拉伸、旋转、翻转、自由变形）；深度遮挡；间隔播放；点击播放；抠绿幕；变色 |
| 自定义贴纸 | ♻️ 已移除 | 被自定义元素取代，旧配置自动迁移 |
| 默认壁纸图库（`wallpapers/`） | ✅ | |
| 视频壁纸 + 我的壁纸 | ✅ 2026-11-03 | 不动 / 3D 视差 / 整体平移，可开声音；我的壁纸放自己选过的图片和视频，见 §9 阶段 11 |
| 解锁动画 | ✅ 2026-11-05 | 解锁后全屏放自己的视频，淡入淡出时长可调，见 §9 阶段 14 |
| 导入的文件挪走后自动找回 | ✅ 2026-11-20 | 「我的壁纸」、歌单和封面、视频特效：同一个盘里挪动、改名自动接上，找不回的点一下手动接上，见 4.9、§9 阶段 22 |
| 导入时裁剪 | ✅ 2026-11-05 | 自己的图片壁纸、视频壁纸、解锁视频都能手动裁，比例按屏幕锁定，裁掉的部分不会滑进画面，见 §9 阶段 16 |
| 设置窗口 / 壁纸页界面 | ✅ 2026-10-26 改版，10-31 换成战术终端风格，11-14 按更新后的 skill 重做 | 左侧导航分六页、统一控件和 Lucide 图标、实时视差预览；摆放模式、Toast 同一套样式。现在的样子（11-14）：直角面板、中性灰配青色、色条加细框、宋体页面标题配英文小字，见 §9 阶段 19；夜间 / 日间 / 跟随系统主题见阶段 10 |
| 打包后独立运行 | ✅ v1 | NSIS 安装包，见 §9 阶段 6 |
| 卸载 | ✅ 2026-10-31 | 设置页"卸载软件…"或 Windows 设置 → 应用，两边都能选要不要删数据，见 §9 阶段 9 |
| 诊断报告 / 问题反馈 | ✅ 2026-11-18 | 设置页和托盘一键生成 txt 报告（去掉用户名）、到 GitHub 反馈；主进程出错弹中文提示框；补记窗口和 GPU 进程崩溃，见 §9 阶段 20 |
| 多显示器 | ❌ 不支持 | |

---

## 8. 已知问题 / 风险

### 🔴 P0
1. ~~打包产物无法生成深度图、无法播放内置素材~~ ✅ 2026-10-27 解决（§9 阶段 6）
2. ~~Pixi.js 走 CDN~~ ✅ 改为 npm 本地依赖
3. ~~"选择"等于"应用"~~ ✅ 选择只返回路径，只有"应用壁纸"会换壁纸并保存 `currentImage`
4. ~~托盘"更换壁纸"流程不完整~~ ✅ 有缓存直接应用；没有缓存在设置窗口生成后自动应用

### 🟠 P1
5. ~~preload 的 `getUserDataPath` 必抛异常~~ ✅ 已删除
6. ~~换壁纸不释放旧纹理~~ ✅ `Scene.load` 会 `destroy(true)` 旧纹理
7. ~~一直满帧渲染~~ ✅ 空闲停帧：鼠标静止、视差收敛、没有天气粒子和播放中的视频 / 动图时停掉 ticker（实测静止 3 秒 0 帧）；有动画时帧率上限 60（这台机器屏幕约 240Hz，实测下雪时 2 秒 481 帧 → 118 帧）。2026-12-24 发现画面停了、Pixi 的鼠标事件还在按 240Hz 空转，关掉后才真的停下来（阶段 27）
8. ~~拖滑块时每次 input 都写盘并广播~~ ✅ 设置页和调试面板节流保存（首次立即发送，之后每 100ms 最多一次，实测 30 次拖动 → 5 次广播）；壁纸只重新应用变了的配置段
9. ~~注入失败的兜底模式 `moveTop()` 会把全屏窗口提到所有程序上面~~ ✅ 2026-11-05 壁纸放到所有程序后面并保持在那里，设置窗口有提示（见 4.8、阶段 17）
10. ~~单实例锁写在 `whenReady` 之后~~ ✅ 拿不到锁就不注册启动流程
11. ~~深度缓存只按文件大小判断~~ ✅ 改为大小 + 修改时间（旧索引没有修改时间的条目仍只比大小）
12. 只用 small 模型（用户决定）。`generateDepthMap` 已去掉 `modelSize` 参数。
26. ~~选中 3D 视差的视频时，默认 960 宽的窗口放不下操作栏，"应用壁纸"跑到窗口外~~ ✅ 2026-11-04 放不下时换到第二行（见阶段 13）

### 🟡 P2
13. ~~死代码~~ ✅ 拆分 `app.js` 时已清理
14. ~~README 过时~~ ✅ 已重写
15. ~~`hideDebugPanel` 没配置时默认隐藏~~ ✅ 2026-11-03 调试面板整个删了（`index.html`、`style.css`、`renderer/main.js`、默认配置）。原因：壁纸页里它默认是显示的，要等主进程发来配置才隐藏，刚打开软件时会在桌面右上角闪出来。视差参数在设置页"视差"页调；浏览器预览也不再有这个面板。
16. ~~天气 canvas 没按 DPR 缩放~~ ✅
17. ~~mediump 精度~~ ✅ 改为 highp
18. ~~视频素材都进了 git：`overlay/` 139MB（`old1.mp4` 53.7MB 推到 GitHub 会有警告）。素材继续增多的话考虑 Git LFS。~~ 2026-11-13 视频素材都删掉了，但 git 历史里还在，仓库体积不会变小。
19. ~~`生成深度图.bat`、`requirements.txt` 仍按 torch 路线写~~ ✅ 2026-11-10 bat 删了，`requirements.txt` 改成 venv 实际用的依赖（见阶段 5）。
22. 深度图后处理现在有两份实现：应用里的 `src/depth/processing.js` 和 `generate_depth_map.py`（`tools/prepare_wallpapers.py` 生成默认壁纸深度图时用）。改算法要两边一起改，`test/depth-processing.test.js` 里有 Pillow 生成的对照数据。
20. 自定义元素：摆放模式只处理主显示器；动图最多解码 600 帧；元素多了以后没有数量上限提示。
21. 天气粒子画在单独的 Canvas 2D 图层上，盖在整张壁纸上面，不会被近处的物体挡住（想要"雪落在树后面"得把天气挪进 Pixi 场景做深度遮挡）。光斑的光源固定在左上角，可能和壁纸里实际的光线方向不一致。
23. 视频壁纸的 3D 视差整段只用一张深度图（时长 30% 处那一帧）：镜头移动、画面里大幅移动的东西会和深度图对不上，挪动时有点变形。适合固定机位的视频，其他视频建议用整体平移。
24. 「我的壁纸」多行时没有折叠，条目很多时默认壁纸会被挤得很远（设计里留给实现时看，这一版没做）。
25. 视频壁纸一直在解码（开了声音、被窗口挡住时也是），比图片壁纸费电；4K 视频更明显，没有转码。
27. ~~注入失败的兜底模式没有调 `setBounds`~~ ✅ 2026-11-05 实测兜底时确实一直是 1708×1020，现在铺满屏幕，只比屏幕矮 1 DIP（1708×1066，原因见阶段 17），和摆放窗口最多差 1 像素。
28. 摆放窗口盖住任务栏，摆放时看不到任务栏在哪。拖到屏幕最下面那一条（这台电脑上 72 物理像素高）的东西，回到桌面后会被任务栏挡住。唱片机默认的右下角离屏幕底 36px，按工作区算底部有 13px 在任务栏下面，这是壁纸上本来的位置，只是以前摆放窗口里看不出来。
29. 裁剪后视差时区域的四条边可能有一点拉伸：区域外的内容不能用，只能重复边上的像素。原来图片的左右边本来就这样，裁剪后四条边都可能出现。默认强度下最多十几像素，强度 30、鼠标在屏幕边上时能看到竖条纹。这是在"水印不能滑进来"和"边缘好看"之间选了前者，嫌明显可以改成在区域内再放大一点。
30. 深度图还是按整张图生成。裁得很小时，屏幕上用到的深度图分辨率变低，视差细节会少一些。
31. 设置页的预览框比屏幕更扁，预览里看到的比实际桌面少一些（和裁剪之前一样），裁剪框才是准的。没有 WebGL 时的预览不跟裁剪走。
32. 没有写时长信息的 WebM（比如浏览器 MediaRecorder 录的）在裁剪框里没有时间滑块，只能看开头附近的一帧，裁剪本身不受影响。
33. 开着 360 安全卫士时，打包版挂不到桌面层（2026-11-05 发现，已证实）：`SetParent` 返回 0，错误码也是 0，走兜底模式（1.3.0 及以前壁纸盖在所有窗口上面，鼠标能穿过去；阶段 17 之后放在所有程序后面，设置窗口有提示，见第 34 项）。不是 1.3.0 引入的：11 月 4 日测试通过的 `dist/test-build` 现在也失败。对照实验（开发机，360 开着，全新数据目录，每种至少跑一次）：

    | 运行的 exe | 结果 |
    |---|---|
    | `electron.exe`（`.` 或打包目录里的内容都试过） | 成功 |
    | `electron.exe` 末尾加 1 字节 | 成功 |
    | `electron.exe` 用 rcedit 只改图标 | 失败 |
    | `electron.exe` 用 rcedit 只改版本信息 | 失败 |
    | 打包的 exe，改成 ASCII 文件名 | 失败 |
    | `dist/test-build`、`dist/unlock-test`、`dist/win-unpacked` | 都失败 |

    所以和程序代码、文件名无关，也不是 DPI（两边都是 per-monitor v2，hosting behavior 都是 0，改成 mixed 也没用）或签名（`electron.exe` 也没签名）的问题，只和 exe 被 rcedit 改写过有关。用户退出 360 后再跑，只改了这一个条件（`ZhuDongFangYu` 服务和 360 的驱动都还在）：`dist/win-unpacked`、`dist/test-build` 立刻都成功，证实是 360 拦的。猜测它认识原版 `electron.exe`（末尾的字节不影响 PE 映像），不让陌生程序把窗口挂到资源管理器的桌面窗口下。它只拦 `SetParent`，`SetWindowPos` 不拦（阶段 17 实测）。发布说明里写了处理办法，设置窗口也有提示；加入信任区有没有用还没实测。11 月 4 日能通过的原因不清楚，可能是 360 当时的规则或状态不同。
34. 兜底模式（第 33 项）的限制：
    - 桌面图标被壁纸盖住，看不见但还能点。
    - "显示桌面"开着时系统把桌面提到壁纸上面，看到的是系统原来的桌面，关掉就恢复。
    - 别的窗口最小化后、壁纸被压回去之前（最多 1 秒）如果窗口又恢复，会短暂被盖住。实测"显示桌面"开关隔 2.5 秒时没出现。
    - 只在这台电脑的桌面结构上实测过（Windows 11，图标层在 Progman 里）。Windows 10 和更早的 Windows 11 上图标层在单独的 WorkerW 里，`HWND_BOTTOM` 可能落到 WorkerW 下面，那样壁纸看不见（不挡程序），日志 `[WorkerW] Fallback:` 这一行写着壁纸下面紧挨着谁。
    - 没测重启资源管理器、换分辨率、多显示器。
35. 诊断报告（阶段 20）的限制：
    - 壁纸、音乐的文件名没去掉（报告开头提醒了用户）。
    - "到 GitHub 反馈"要 GitHub 账号，国内网络可能打不开，所以还留着直接发 txt 的办法。
    - 每次运行第一次生成要等 5 秒左右（收集完整显卡信息），慢的电脑最多 15 秒。
    - 页面里的错误只有文件名和行号，没有堆栈（`console-message` 事件不带）。
    - 程序完全打不开（还没跑到 JS）时用不了，只能让用户手动发 `%APPDATA%\interactive-desktop-wallpaper\logs\main.log`。
36. 壁纸自动恢复（4.10）没有真的重启资源管理器来试（会关掉正开着的文件夹窗口），是把壁纸挂到测试用的小窗口上、再结束那个窗口来模拟的。对壁纸窗口来说是一回事，但真的重启后桌面多久能挂上没实测。只在 Windows 11 上试过。

---

## 9. 开发计划

### ✅ 阶段 0 — WIP 落地（已完成）
### ✅ 阶段 2 — 自定义元素系统（已完成）
- 设计：[docs/superpowers/specs/2026-10-25-custom-elements-design.md](docs/superpowers/specs/2026-10-25-custom-elements-design.md)
- 计划：[docs/superpowers/plans/2026-10-25-custom-elements.md](docs/superpowers/plans/2026-10-25-custom-elements.md)

### ✅ 阶段 1 — 修核心流程（已完成）
- [x] Pixi 改成本地依赖，摆脱 CDN。
- [x] 把"选择图片"和"应用壁纸"分开。
- [x] 托盘"更换壁纸"走完整流程。
- [x] 修 `getUserDataPath`。
- [x] 换纹理时销毁旧纹理。
- [x] 缓存校验改成大小 + 修改时间。

### ✅ 阶段 3 — 性能（已完成）
- [x] 空闲停帧：鼠标静止、视差收敛、且没有天气粒子和播放中的视频 / 动图时停 ticker；鼠标移动、配置变化、窗口尺寸变化时唤醒；间隔播放的元素在等待期间也停帧，到点由定时器唤醒（`shared/frame-pacing.js`、`ElementsLayer.needsFrames / nextWakeMs`）。
- [x] 设置页和调试面板节流保存（`shared/config-sync.js` 的 `createConfigSaver`）；主进程仍广播完整配置，壁纸端用 `changedSections` 只重新应用变了的段。
- [x] 天气 canvas 按 DPR 缩放。
- [x] 视差 shader 改用 highp。
- [x] 帧率上限 60（`renderer/parallax-scene.js` 的 `MAX_FPS`），高刷新率屏幕上有动画时不再按刷新率满帧渲染。

### 阶段 4 — 其他新功能（2026-10-26 确定范围，按此顺序做）
1. [x] 默认壁纸图库：`wallpapers/`（17 张，2026-11-13 因授权问题删到 2 张，见阶段 18；带深度图和缩略图，`manifest.json` 记录中文名、来源和原文件名），设置页"壁纸管理"里可折叠的"默认壁纸"面板（默认收起；界面改版后改成"壁纸"页下方平铺）。素材由 `tools/prepare_wallpapers.py` 从原图生成，改进深度图算法后重跑即可。原图目录 `default wallpaper/` 未改动、未提交，可以删除；删掉后旧的当前壁纸路径会在启动时自动换成图库里的同一张。
2. [x] 深度图质量 + 设置页深度图预览。
   - 没有用保边滤波：壁纸是按深度挪像素的，深度图边缘越锐利，移动时越容易撕开；用原图引导的保边滤波试过，还会在深度图里留下斑点。
   - 现在的后处理（`generate_depth_map.py` 的 `postprocess_depth`）：模型输出用浮点放大到输出尺寸 → 近处轮廓向外扩"模糊影响半径"那么多 → 高斯平滑（三次均值滤波逼近）。过渡带整个落在背景一侧，主体轮廓移动时保持完整，拉伸落到背景上。"边缘平滑"滑块是高斯的 σ（按输出深度图像素计），外扩距离由它算出（`blur_support`）。
   - 输出深度图最长边 1920（原来是原图尺寸），6000px 的大图整个流程约 1.2 秒。
   - 设置页预览区右上角"原图 | 深度图"切换；有深度图时才出现，刚生成完自动切到深度图。
   - 17 张默认壁纸的深度图已用新算法重算（`prepare_wallpapers.py --depth-only`）。用户自己图片的旧缓存仍有效，重新点"生成深度图"才会换成新算法。
3. [x] 自定义元素进阶。
   - 变色（设置页"调整"里）：色相、饱和度、亮度、染色（颜色 + 强度，按亮度乘上染色颜色，白色元素也能染）、恢复原色。在元素着色器里做，放在抠像之后。
   - 旋转（摆放模式框上方的圆点，按住 Shift 每次 15°）、单向拉伸（边中点，`transform.stretch` 是高度相对原始比例的倍数）、水平 / 垂直翻转。
   - 自由变形：工具条"自由变形"后单独拖四个角，贴图按透视铺开（顶点带齐次权重 q，见 `projectiveWeights`）；拖成凹四边形时不接受。"复原"清掉旋转、拉伸、翻转和变形。
   - 点击播放（播放方式第三项）：平时停在第一帧，点中元素时播放一次；打开"在点击位置出现"后平时隐藏，点桌面哪里就在那里播放一次（自动深度时取点击处的深度）。
   - 桌面点击检测：主进程每 15ms 读左键状态，按下到松开 ≤500ms、移动 ≤6px 且松开处是桌面（根窗口类名 Progman / WorkerW）才算；只在有显示中的点击播放元素（或唱片机里有音乐，见第 6 项）时开启。和全屏检测共用 `src/win32.js`。
   - 实测：Electron 里渲染、摆放手柄、设置页调色、主进程转发点击都验证过；真实鼠标点桌面这一步要人工试（自动测试不能去点用户的桌面）。
4. [x] 前端界面改版（2026-10-26，用户把方案交给助手决定，看过 mockup 后确认）。
   - 设计：[docs/superpowers/specs/2026-10-26-ui-redesign-design.md](docs/superpowers/specs/2026-10-26-ui-redesign-design.md)；计划：[docs/superpowers/plans/2026-10-26-ui-redesign.md](docs/superpowers/plans/2026-10-26-ui-redesign.md)。
   - 设置窗口 960×660（最小 820×560），深色标题栏（`titleBarStyle: 'hidden'` + `titleBarOverlay`）。左侧导航：壁纸、视差、元素（角标是壁纸上的元素个数）、特效、唱片机，底部"正在使用"卡片和"设置"。操作结果改成右下角提示条（`setStatus` 签名没变）。
   - 实时视差预览：壁纸页和视差页共用一个 WebGL 预览（`mount` 挪到当前页面），着色器直接用 `renderer/shaders.js` 的 `PARALLAX_GLSL`，参数换算用 `Shared.parallax`，所以和桌面效果一致；纹理先缩到最长边 2048；鼠标不动、画面收敛后停帧；没有 WebGL 时退回 `<img>`。
   - 深度色带：所有调"深度"的滑块轨道画成左远右近的深度图渐变（对焦深度、元素深度、摆放工具条、调试面板）。
   - 用词：阻尼平滑度 → 跟手程度；天气名字缩短（细雨 / 落雪 / 落樱 / 枫叶 / 光斑）。功能、IPC、配置字段都没变。
   - 生成深度图期间图库不能点（原来只禁用了"选择壁纸"按钮，生成中换图会把结果记到别的图上）；清除缓存后默认壁纸仍可直接应用（它们的深度图不在缓存里）。
   - 摆放模式：提示条写"摆放「名称」"；深度数值和"自动"标签分开显示；翻转只留图标；自由变形开着时按钮和变形点都是琥珀色（`--warp`）。
   - 实测（Electron + CDP）：六个页面、图库选择并应用、托盘转来的图片生成深度图并自动应用、预览视差和深度图切换、元素页（拖滑块不重绘、切换选中、播放方式、隐藏、删除后选回第一个）、摆放窗口、壁纸页 Toast 和调试面板、窗口缩到 820×560 不出横向滚动条。没实测："清除缓存"按钮（会删用户的深度图缓存，留给人工试）；CDP 截图看不到系统标题栏按钮。
   - 实测窗口被别的窗口挡住时页面会变成 hidden，CDP 截图会卡住，启动时加 `--disable-features=CalculateNativeWinOcclusion --disable-backgrounding-occluded-windows`。
5. [x] 天气特效重写（2026-10-26，用户嫌形状太简单，交给助手按判断写）。
   - 配置字段、设置页、`WeatherParticleManager` 的接口（`setConfig` / `isActive` / `update`）都没变。
   - 形状全部用代码画（不用网络图片素材，没有版权问题），第一次用到时画成离屏贴图缓存，之后每帧只 `drawImage`。
   - 每个粒子有深度 z：越近越大、落得越快、视差越大；最近一层用模糊过的贴图（景深）。按 z 排序，重生时保留 z。
   - 细雨：竖直渐变雨丝（头亮尾淡），整帧共用一个风向。不画落地水花（不知道壁纸里地面在哪）。
   - 落雪：柔边雪粒 + 中近景的六角雪晶（慢慢转）+ 最近一层失焦雪团；两个频率叠加的飘摆。
   - 落樱：真实花瓣形状（基部窄、顶端 V 形缺口），粉到白的渐变和脉纹，翻到背面换背面贴图；侧对时保留三成宽度，不压成细线。
   - 枫叶：按裂片生成的七裂 / 五裂枫叶轮廓（带锯齿），五种配色、叶脉、叶柄、干边、斑点；"摆荡"和"翻滚"两种落法。
   - 光斑：左上方照进来的光柱（画在 1/4 分辨率离屏画布上再放大）+ 光柱里被照亮的浮尘 + 原地淡入淡出的失焦光圈；图层用 `mix-blend-mode: screen`。
   - 风 = 缓慢阵风 + 鼠标左右位置（`env.wind`），各天气按自己的比例吃风。
   - 实测（Electron，1708×1068 @1.5）：五种天气"适中"和"浓密"都跑满 60 帧上限，天气每帧 0.1~0.55ms。浏览器里和旧版对比，枫叶、樱花、光斑更省；雨和雪粒子数翻倍，每帧多几百微秒。
6. [x] 唱片机动画（2026-10-26，用户要求：点播放时唱臂先移到唱片上再开始转；停止时停转，唱臂可以留在唱片上）。
   - 播放：抬起唱针 → 唱臂摆到唱片上（1.1 秒）→ 放下唱针 → 唱片匀加速到 33⅓ 转（1.3 秒），音乐同时淡入。唱片在唱针落下之前不转。
   - 暂停：音乐淡出（0.3 秒），唱片匀减速停下，唱臂留在唱片上；再播放时不抬臂，直接加速。唱臂离进度位置超过 3° 才重新抬臂对位（换歌时）。（2026-10-30 改成暂停时唱臂回停靠位，见阶段 7）
   - 播放中唱臂随进度从最外圈（4°）移到最内圈（26°）；单曲循环回到开头时抬臂回到外圈；不循环时播完自动回到停靠位（-32°）。唱臂摆到一半被暂停会立刻掉头回停靠位。
   - 唱片旋转改用 Web Animations（合成器线程上跑，不需要壁纸每帧重绘）：每段加减速从当前角度、当前速度接着算，中途改主意也不会顿一下（`shared/vinyl-player.js`，有单元测试）。唱臂用 CSS transition。
   - 唱臂挪进唱盘里定位（原来相对整个组件，歌名长时唱臂会往右偏、够不到唱片）；高光挪到唱片外面不跟着转（真实唱片转动时反光不动）；加了很淡的沟槽纹。
   - 状态文字和波形条按音乐实际有没有在响来显示，唱臂摆动期间显示"放下唱针…"。
   - 实测（Electron + CDP，静音测试音频）：完整播放 / 暂停 / 继续 / 循环 / 长歌名 / 摆到一半暂停 / 播放中隐藏 / 快速连点都验证过；配置没有被改动。
   - 桌面上点唱片机播放 / 暂停（用户要求接到已有的桌面点击检测上）：
     - 唱片机显示中且导入了音乐时，主进程也开启桌面点击检测（`Shared.vinylPlayer.isClickable`）。
     - 壁纸页收到 `desktop:click` 先判断是否点中唱片圆盘或歌名胶囊（`hitTest`，按圆判断，外接方形的四个角不算），点中就由唱片机处理，不再传给点击播放元素。
     - 点中后唱盘轻轻按下一下，把 `vinyl.playing` 取反存进配置，再由配置广播回来执行播放 / 暂停，所以设置页的播放按钮也会跟着变（音乐页现在监听配置广播，只同步播放状态）。450ms 内的第二下忽略，双击不会播了又停；不循环且已播完时点一下从头放。
     - 设置页唱片机页的说明里加了一句"直接点桌面上的唱片也能播放 / 暂停"。
     - 实测：用单独的数据目录（`--user-data-dir`）启动 Electron，从主进程发 `desktop:click`，验证了点唱片、点胶囊、点角落、点别处、双击、设置页按钮同步。真实鼠标点桌面这一步没有自动测（不能去点用户的桌面）。
     - 限制：桌面图标压在唱片机上时，点那个图标也会切换播放（判断不了点的是不是图标）。
- ~~设置页模型选择~~：不做，只用 small 模型（用户决定）。
- ~~多显示器~~：不做（用户决定）。

### 阶段 7 — 用户反馈的优化（2026-10-30）
用户一次提了 7 条，说不用一起做完、顺序由助手定。
1. [x] **启动直接打开设置窗口**：原来启动后只有托盘图标（Windows 11 默认把新托盘图标收进折叠区），用户找不到入口。现在自己打开程序时会弹设置窗口（任务栏上也有图标，开发时窗口图标用 `assets/icon.ico`）；开机自启的命令带 `--autostart`，只显示壁纸。旧版本登记的开机自启没有这个参数，启动时 `migrateAutoLaunch` 会换成新命令（注册表里是同一项）。设置窗口最小化时再打开程序会还原它。
   - 实测（Electron，单独的数据目录）：正常启动有设置窗口和壁纸窗口；带 `--autostart` 只有壁纸窗口。没实测：真实的开机自启（会写注册表 Run 项）。
2. [x] **"从电脑选择"放到图库第一格**（原来在最后，不往下翻看不到）。
3. [x] **边缘平滑旁边加问号**：鼠标移上去（或 Tab 选中）立刻弹出说明——深度图是什么、太小 / 太大分别会怎样、建议值、改完要重新生成。默认往上弹盖在预览上，上面放不下才往下弹（`Controls.initHelpTips`）。去掉了原来 label 上的长 `title`。
4. [x] **视差强度最大 30**（原来 100）：设置页和调试面板的滑块；`AppStore.getConfig` 把旧配置里超过 30 的值读成 30。
5. [x] **唱片机拖动摆放**（"像元素的编辑功能一样"）：唱片机页"位置"一行加"拖动摆放…"，打开和摆放元素同一个摆放窗口（`PlacementController` 的草稿带 `kind: 'vinyl'`），只留角点和"大小 / 复原 / 取消 / 确认"。
   - 拖动移动；拖角点以唱盘中心为原点缩放（0.5 ~ 2，设置页"大小"滑块也放宽到 50% ~ 200%）；拖不出屏幕（`clampCenter`）；选框把伸出去的唱臂也框进去；"复原"回到右下角、100%。确认后存 `position: 'custom'`、`x`、`y`、`scale`，并顺手打开唱片机。
   - 位置记成唱盘中心在屏幕上的比例，换分辨率后还在差不多的地方；歌名变长、屏幕变了都会重新挪回屏幕里。自定义位置用 `left/top = 0` + transform 定位（用 left 定位时靠近右边可用宽度变窄，歌名胶囊会被挤扁）。
   - 设置页点四个角之一就回到角上；四个角的位置现在以那个角为原点缩放（原来以中心缩放，放大后会伸出屏幕）。设置页跟着配置广播同步开关、位置和大小（正在拖的大小滑块不同步）。
   - 摆放窗口里的唱片机只显示样子，不读音乐文件；摆放期间桌面上的音乐照常播放。
   - 实测：浏览器预览（`index.html?mode=edit&draft=vinyl`）拖动、角点缩放、拖到屏幕角、复原、确认；Electron 里从设置页打开摆放窗口、提交后壁纸上的位置 / 点击判断 / 设置页同步、四个角放大到 200% 离边 36px。元素摆放模式回归正常。
6. [x] **暂停时唱臂回停靠位**（改了 10-26 定的"唱臂留在唱片上"）：暂停 = 音乐淡出 + 抬臂回停靠位 + 唱片惯性停下；再播放时唱臂重新摆到当前进度对应的那一圈再放下。实测（Electron，静音测试音频）：播放 1 秒后暂停，唱臂回到 -32°；再播放摆回 7.9°（8 秒的歌放到 1.4 秒）后开始转。
7. [x] **歌单**（用户确认"播放模式和手动排序两个都要"）。
   - 配置：`vinyl.playlist: [{ path, name }]`（同一个文件只出现一次，path 兼作 id）、`current`（当前歌的 path）、`playMode`：列表循环 `list` / 单曲循环 `one` / 随机播放 `shuffle` / 顺序播放 `once`（放完最后一首停下）。旧配置的 `audioPath` 在 `AppStore.getConfig` 里换成一首歌的歌单，`loop: false` 换成顺序播放，下次保存时旧字段就从磁盘上去掉了。歌单字段不写在默认值里（有没有 `playlist` 用来判断是不是旧配置）。纯逻辑在 `shared/playlist.js`，有单元测试。
   - 设置页：播放器加上一首 / 下一首（暂停中切歌只换歌，不开始放）；"歌单"分组：添加歌曲（文件对话框可多选，已经在歌单里的跳过；歌单原来是空的就显示唱片机并开始放）、点一首直接放、悬停出现的删除按钮、拖动排序（插入位置画一条线）、找不到的文件标红；"播放顺序"一行四个选项带说明。设置页跟着配置广播刷新歌单（壁纸换歌时高亮跟着走），拖动中不重画。
   - 壁纸：一首播完按播放模式换下一首——存 `current` 进配置，广播回来后唱臂抬起回到外圈再放下（唱片不停）；顺序播放放完最后一首时唱臂回停靠位，`playing` 改成 false，`current` 回到第一首。单曲循环、或者只有一首歌且不是顺序播放时用 `<audio loop>`。读不出来的文件（被删、挪走）或放不了的格式：提示"放不了「歌名」，跳到下一首"，连着失败的数量够整张歌单就停下。
   - 去掉了"导入音乐…"按钮和 IPC `dialog:selectAudio`，换成 `dialog:selectAudioFiles`（返回路径数组）。桌面点击检测改成"歌单里有歌"才开。
   - 实测（Electron，单独的数据目录，3 秒静音测试音频）：旧配置迁移；列表循环 短歌二 → 跳过不存在的文件 → 短歌三 → 回到第一首；顺序播放放完最后一首停下、唱臂回停靠位、当前歌回到第一首；单曲循环；随机播放不会连着两次同一首；上一首 / 下一首循环；删除、拖动排序后配置里的顺序对；播放中删光歌单，壁纸停下显示"请添加歌曲"；窗口缩到 820×560 没有横向滚动条。没实测：文件对话框里多选（要人工点）、真实鼠标拖动排序（用合成的拖放事件测的）。

8. [x] 去掉唱片中心的白色轴孔（`.vinyl-spindle`）：它盖在封面图正中间。

以上作为 **v1.1.0** 发版（用户要求，2026-10-30）：`package.json` 版本号改为 1.1.0，`npm test` 157 个全过；打包后解出 `app.asar` 和源码逐个比对一致（只有 electron-builder 精简过的 `package.json` 不同，版本号是 1.1.0）；用全新数据目录跑了 `dist/win-unpacked` 里的程序：启动有设置窗口、图库第一格是"从电脑选择"、歌单播完自动换下一首、能打开摆放唱片机的窗口、正常退出，日志没有报错。发版仍按阶段 6 的步骤：先建草稿，发布说明给用户确认后再公开。2026-10-30 已公开并设为最新版：https://github.com/ZihengMiao-Colin/interactive-desktop-wallpaper/releases/tag/v1.1.0 ，tag `v1.1.0` 指向 `e0c1920`，附件 `Interactive3DWallpaper-Setup-1.1.0.exe`（SHA-256 和本地检查过的安装包一致）。发布说明在 v1.0.0 的基础上加了"v1.1.0 更新内容"和"从 v1.0.0 升级"（覆盖安装，设置和歌曲保留），中文在前、英文在后。

### 阶段 8 — 视差算法：光线步进 + 边缘平滑默认 5（2026-10-30）
用户反馈：分割的地方移动幅度大时有拉扯感。原因是旧算法每个像素只查自己位置的深度、挪一次：深度过渡带（σ=8 时三四十像素）要承接前后景的位移差（强度 30、鼠标在屏幕边上时约 50 像素），一侧被拉长，另一侧被压扁甚至对折出重影；把深度图模糊得更厉害只能把拉扯摊开。
- 参考：[depthy](https://github.com/panrafal/depthy)（MIT，也是 Pixi 滤镜）、[DepthFlow](https://github.com/BrokenSource/DepthFlow)（AGPL-3.0，只看思路不抄代码）都用光线步进；同类的 Lively 深度壁纸和我们原来一样。
- 做法：`rayMarchUV`，步数按位移在深度图上跨过的像素数定（每步最多 2.5 像素，最多 48 步，再二分 5 次）。深度图关掉 mipmap（循环里读纹理算不出 mipmap 级别）。
- 对比（浏览器预览，强度 30，鼠标在屏幕左右边缘；对比图在 `out/raymarch/`，已被 .gitignore 忽略）：
  - 同样用现在的深度图（σ=8）时，两种算法差别不大：光线步进少了对折，但前景外扩出去的那圈背景滑过其他背景时会留一道细缝。
  - 深度图更锐利（σ=3）时，旧算法会把马耳朵、马腿对折出很明显的重影；光线步进没有重影，前景边缘干净，被盖住一侧的背景也不再弯成波浪。
  - 没解决的：①前景挪开、露出原来被挡住的地方时，仍显示边缘像素拉成的横向条纹（那里本来就没有画面，要补背景，即第二步）；②深度图里没有的细东西（猫胡须、毛发）在 σ 小时会被切断——头部范围内的跟着头走，外面的留在背景上；σ=8 时和旧算法差不多是弯过去。σ=5 介于两者之间。
  - 性能：这台机器（RTX 5070 Laptop）上新旧算法每帧都约 0.19ms，看不出差别；最坏每像素读约 47 次深度图（原来 2 次）。集成显卡没测。
- 用户看过对比图后决定：用光线步进，边缘平滑默认值从 8 改成 5（σ=3 时胡须断得太多）。试做时的对比开关已删掉。
  - 默认值改了这些地方：`src/depth/processing.js` 的 `DEFAULT_BLUR`（主进程的兜底值也用它）、`generate_depth_map.py`、`tools/prepare_wallpapers.py`、`src/store.js` 默认配置、设置页滑块和"恢复推荐值"。问号说明改成"太小：毛发、胡须、细树枝容易在边缘被切断；太大：周围一圈背景跟着晃、被拉扯变形"。
  - 旧配置迁移：`saveConfig` 会把完整配置写进磁盘，所以老用户的 config.json 里都有 `blurRadius: 8`。`AppStore.getConfig` 在配置里没有 `blurRadiusVersion: 2` 时把 8 读成 5（当成没调过），下次保存时标记一起写进去，之后用户自己调回 8 不会再被改；调过别的值的不动。有单元测试。
  - 17 张默认壁纸的深度图已按 5 重算（`prepare_wallpapers.py --depth-only`），和单独用 `--blur 5` 生成的逐像素一致。用户自己图片的旧缓存仍是旧值生成的，重新点"生成深度图"才会换。
  - 验证：`npm test` 166 个、三组 Python 测试全过；浏览器预览里壁纸页正常渲染（含自定义元素）、设置页滑块默认 5 和新说明、预览着色器在 WebGL1 下能编译。没在 Electron 里跑（主进程只做了语法检查）。
- 安卓版已同步（2026-10-30）：着色器、`parallax-math.js`、边缘平滑默认 5 和旧配置迁移，详见安卓版 `PROJECT_NOTES.md` §5.2。单元测试和浏览器预览通过，还没上真机（要看手机上的帧数）。
- 第二步（分层补背景）：用户看过实验结果后决定先不接进应用（2026-10-30）。以后想做，折中办法是只给默认壁纸离线生成背景层、逐张检查，应用里不带模型。

#### 第二步实验：前景 / 背景两层，补出被挡住的背景（2026-10-30，只做了实验，没接进应用）
参考 [3D Photo Inpainting](https://github.com/vt-vl-lab/3d-photo-inpainting)、[SLIDE](https://arxiv.org/abs/2109.01068)。实验脚本和对比图在 `out/layered/`（被 .gitignore 忽略，没进仓库）；MI-GAN 模型 `out/models/migan_pipeline_v2.onnx`（26.8MB，MIT，来自 MI-GAN 官方 README 给的 HuggingFace 链接，SHA-256 `6f1f3530…c40b`）。
- 背景层怎么生成（`out/layered/make_bg_layer.py`，Python + numpy）：
  - 要补的区域：像素 p 比距离 d 处的像素近 Δ，且 Δ × 最大位移（鼠标在屏幕角、强度 30）≥ d，后面那块就可能露出来。在 1/4 大小的深度图上用迭代最小值滤波算，0.1 秒。马的图要补 8.7% 的面积，范围是前景深度轮廓内外各三四十像素。
  - 背景层深度：要补的地方换成"后面最深能露出来的那层"的深度。一开始一律取最远的背景，结果猫鼻子挡着的脸颊被补成了绿色背景。
  - 背景层颜色两种：平滑补（push-pull，只拿深度相近的像素当素材）；MI-GAN（官方 ONNX 管线，按 512 分块；按深度分档补，每档先把更近的内容擦掉，免得照着前景画）。
- 着色器（`out/layered/layered.js`，在浏览器预览里替换背景滤镜）：前景层照常光线步进；前景在这里被拉伸得越厉害（鼠标位移 × 深度梯度），就越多换成背景层（背景层用自己的深度再做一次光线步进）。鼠标不动时拉伸为 0，画面和原来逐像素一样（实测 0 个像素不同）。
- 结果（强度 30，鼠标在屏幕左右边缘）：
  - 花丛 / 草地这种有纹理的背景（白马）：MI-GAN 把露出来的那条补成了花和草，比单层的波浪条纹自然得多，效果明显。但偶尔会画出不存在的东西（马鬃上方一块白蓝色的斑、几个小黑点），块和块之间偶尔有接缝。
  - 平滑补：条纹变成一条糊掉的黄绿色带子，和条纹一样显眼，没用。
  - 虚化背景（猫、金刚鹦鹉）和没有明显前后景的风景（石桥）：单层本来就看不出条纹，两层没有改善；猫胡须附近反而多出断掉的胡须碎片和小块糊斑。
  - 胡须被切断的问题这个办法解决不了（要做抠图，SLIDE 用的是 U2Net + FBA matting）。
- 代价：生成时间从约 1 秒变成 10 秒（MI-GAN 不分档）到 70 秒（分档，这台机器 CPU）；安装包多 27MB 模型；每张壁纸多存一张背景颜色图和一张背景深度图；着色器在换背景层的地方多做一次光线步进；安卓版要在手机上跑 MI-GAN。

### ✅ 阶段 9 — 卸载软件（2026-10-31）
用户要求：设置页加卸载选项，卸载时可以选要不要一起删除自己的数据（除了软件自带的都算）；从 Windows"设置 → 应用"卸载时也要问。
- 设置页"设置"→"卸载"→"卸载软件…"：确认框里勾"同时删除我的数据"（默认不勾）→ 主进程找安装目录里的 `Uninstall 互动3D壁纸.exe`，带 `--delete-user-data` / `--keep-user-data` 打开（`src/uninstaller.js`），然后退出。开发版或找不到卸载程序时按钮变灰，说明里写原因。
- 真正删东西的是卸载程序（`build/installer.nsh`，electron-builder 自动包含）：
  - 卸载向导欢迎页加勾选框（简体系统显示简体，繁体系统显示繁体，其他语言显示英文），设置页带过来的选择预先勾好。NSIS 自带的简体语言包本来就把"卸载"叫"解除安装"。
  - 勾了：删 `%APPDATA%\interactive-desktop-wallpaper` 整个文件夹，以及卸载清单里放在别处的深度图（只删 `depth_*.png`，删完文件夹空了才删文件夹）。用户的原图、音乐、封面软件只记了路径，不删。没用 electron-builder 自带的 `--delete-app-data`：带了它不管向导里怎么勾都会删。
  - 不管勾没勾：删掉命令指向安装目录的开机自启项（`Run` 和 `StartupApproved\Run`）。Electron 写的名字是 `electron.app.互动3D壁纸`，命令不带引号；脚本按命令找，不依赖名字。用户在向导里点取消就什么都不动，所以软件里不提前关自启。
  - 顺手修了 electron-builder 卸载后留下空安装文件夹的问题（它在 `un.onInit` 里把当前目录设成了安装目录，`RMDir /r` 删不掉这一层）。
  - 升级时（新版安装程序带 `--updated` 在后台运行旧版卸载程序）以上都不做。
- 卸载清单 `uninstall_extra_files.txt`（数据文件夹里，UTF-16LE 带 BOM，一行一个路径，方便 NSIS 读中文路径）：`AppStore` 每次保存缓存索引时更新，只列数据文件夹以外的深度图，一张都没有就删掉清单；启动时也补写一次（旧版本里换过位置的用户）。
- 验证：`npm test` 176 个全过（新增卸载清单 6 个、找卸载程序 4 个）。打包后在这台电脑上实测（先备份数据文件夹，测完把数据和原来装的 1.0.0 都恢复了）：
  - 像 Windows 那样打开向导：勾选框默认不勾；从设置页的代码打开：已经勾好；两种都点取消后，安装、数据、自启项都没动。
  - 覆盖安装（升级）：数据和自启项都保留。
  - 用调试端口（`--remote-debugging-port`）在安装版的设置页里打开自启、勾选删除数据、点"继续卸载"→ 软件退出，向导里已勾好 → 走完向导：安装、数据文件夹、外部文件夹里的深度图、软件自己写的和测试加的两条自启项、快捷方式、卸载登记都删了；外部文件夹里另放的 `keep-me.txt`、`photo.png` 和文件夹本身都在；Steam 等其他自启项不动。
  - Windows 方式、不勾 → 走完向导：安装文件夹完全删掉，数据和备份逐字节一致，自启项删了。
  - 截图看过：向导里勾选框的位置、设置页"卸载"区块、确认框。
- 同一天修的已有问题：深度图位置改成一个本来就有别的文件的文件夹（比如"图片"）时，"清除缓存"会删掉那个文件夹里的所有文件（碰到子文件夹还会出错停下，索引也没清），"更改位置"会把里面所有 `.png` 一起搬走。现在两处都只处理 `depth_*.png`（深度图从第一个版本起就叫这个名字），用户自己的文件和子文件夹不动。有单元测试（`npm test` 179 个全过）；只跑了单元测试，没在应用里点。
- 测试时遇到的坑（以后测安装包会再遇到）：
  - 在受限的 shell（沙盒）里跑安装程序会一直不动（写不进 `%LOCALAPPDATA%\Programs`，报错框在看不见的桌面上），要在沙盒外跑。
  - 沙盒外也有一次静默安装停在检查"软件是否在运行"那一步（CPU 不动、没有子进程），结束后重装就好了。原因没查清，和这次改动无关（还没执行到卸载脚本）。
  - 屏幕缩放 150%，PowerShell 截窗口前要先调 `SetProcessDPIAware`，否则截偏；PowerShell 5.1 读不带 BOM 的 UTF-8 脚本会把中文读坏。
  - 本地的 `dist/Interactive3DWallpaper-Setup-1.1.0.exe` 现在是带卸载功能的测试包（版本号没改），和已发布的 v1.1.0 不是同一个文件。发版前先改版本号再打包。

### ✅ 阶段 10 — 界面改成战术终端风格（2026-10-31）
用户用自己写的个人 skill `ark-style-ui`（参考明日方舟 UI 的"战术终端 / 工业科幻"设计语言）让助手重做前端，看过截图后说"保留，继续完善"。设计：[docs/superpowers/specs/2026-10-31-tactical-ui-design.md](docs/superpowers/specs/2026-10-31-tactical-ui-design.md)。
> 2026-11-14：下面的外观规则（切角、磨砂、噪点、等宽字、每个标题配英文）已被阶段 19 取代；界面主题和自带字体的做法还在用。
- 只换外观：页面结构、类名、各页面 JS 和 IPC 沿用 10-26 改版，`tokens.css` 的变量名也没变（值换了），所以 `style.css` 的写法不用跟着改。
- 规则：卡片左上 + 右下切角、按钮只切右下角、不倒圆角（唱片和旋转手柄的圆点例外）；中文大标题用思源宋体，旁边配 Saira 宽体的英文大写小字（`.en`，只写模块名、天气名、眉题这类有意义的词）；数值和路径用等宽字；天蓝主色只给主要按钮、选中态、开关和数值；黄色只在卸载确认框顶边的警示条纹里；卡片和主按钮铺很淡的噪点底纹。
- 设置窗口：侧栏中英两行、选中项左边一条主色竖条；分组标题后面一条细线延伸到右边，数量用带框的等宽数字；分段按钮选中项反色；滑块是竖条；状态标签左侧色条；进度条分段；预览四角加 L 形角标框，壁纸名用宋体大字；天气按钮选中时右上角一个主色三角；Toast 改成反色条；卸载确认框是切角磨砂玻璃。
- 壁纸页浮层（摆放提示、工具条、Toast、加载提示、调试面板）：`.glass` 改成切角磨砂面板（模糊放在伪元素上，浮层本身不能加 filter / opacity / isolation，否则模糊读不到壁纸；也不加 box-shadow，方形阴影会在切角处露出亮三角）；加载改成转动的菱形；Toast 左侧一条主色竖条；缩放 / 拉伸手柄是方块，自由变形的点改成琥珀色菱形，旋转手柄保持圆点（提示文字里叫"圆点"）；工具条的"确认"是右下切角的主色按钮。唱片机组件、天气、元素本身的样子不变。
- 界面主题（新功能）："设置"页第一行"界面主题"：夜间（默认）/ 日间 / 跟随系统，存 `theme`。主进程 `applyTheme` 写进 `nativeTheme.themeSource`，设置页跟着 `prefers-color-scheme` 变色；系统按钮那一条（`titleBarOverlay`）和窗口底色在 `nativeTheme` 的 `updated` 里跟着换（`updateSettingsChrome`）。壁纸页在 `<html>` 上写死 `data-theme="dark"`，摆放工具条一直是深色。
- 字体：`ui/fonts/` 自带思源宋体（`@fontsource-variable/noto-serif-sc` 5.3.1，可变字重，101 片按需加载）、Saira 宽度轴版和 JetBrains Mono（Fontsource），共约 6.3MB，三份 OFL 许可证在同一目录。正文的思源黑体没打包（太大），没装的电脑用微软雅黑。
- 验证：Electron（复制真实配置到单独的数据目录，开调试端口截图）看过六个页面、带元素的元素页、问号说明、卸载确认框、Toast、图库选中态、夜间 / 日间、820×560 最小窗口（没有横向滚动条）；主题切换时直接截屏幕看了系统按钮那一条也跟着变色、壁纸窗口仍是深色，跟随系统读到这台电脑的深色；内置宋体确实加载了。浏览器预览看了摆放模式、加载提示、调试面板、Toast，控制台没有报错。`npm test` 180 个全过（新增主题默认值的测试）。
- 没测：没装思源字体的电脑；在 Electron 里真实拖动摆放元素（只在浏览器预览里看了样子）；打包后的安装版（字体在 `ui/**/*` 里，应该会带上）。

### ✅ 阶段 11 — 视频壁纸 + 我的壁纸（2026-11-03，在 `feature/video-wallpaper` 分支上做完后合并到 main）
用户想把视频直接设成壁纸（原来只能在"元素"里加视频）。设计：[docs/superpowers/specs/2026-11-02-video-wallpaper-design.md](docs/superpowers/specs/2026-11-02-video-wallpaper-design.md)；计划：[docs/superpowers/plans/2026-11-03-video-wallpaper.md](docs/superpowers/plans/2026-11-03-video-wallpaper.md)。
- 定位：单独加的功能，重点是"能用视频当壁纸"；跟鼠标的效果是附带的尝试。每个视频三种效果：不动（默认）、3D 视差、整体平移；声音开关默认关。效果和声音改了立刻存进这个视频的记录，点"应用壁纸"才影响桌面。
- 入口（看过五版示意图后用户定的）：壁纸页「我的壁纸」一直显示，第一格"从电脑选择… / 图片或视频"，后面是自己选过的图片和视频（最近用过的在前，视频带 ▶ 时长，悬停 × 移除，不删原文件；文件找不到显示"找不到文件"）。默认壁纸里不再有添加格。
- 被窗口挡住时声音继续放（用户定的）：现有全屏检测把最大化窗口也算全屏，所以暂停带原因，只有"被挡住 + 开了声音"时视频继续放；锁屏、睡眠、摆放时都停。和唱片机一致。
- 和旧版本共用配置：`currentImage` 只放图片，视频放 `currentVideo`（带 `imageAtTime`），旧版本换过图片时以图片为准。开发版和安装版图库路径不同，`imageAtTime` 和 `currentImage` 一起迁移。第一次运行补默认壁纸的条件加了"没有当前视频"。
- 实现时定的（设计里留给实现）：3D 视差取时长 30% 处的一帧（没做多帧合成）；整体平移的最大位移就是视差强度，画面按 `panCover` 放大；我的壁纸多行不折叠；不动 / 整体平移时摆放窗口里不显示"自动"、不改深度；视频的 3D 视差没有深度图（比如清了缓存）时按不动播放。
- 实测时发现并修掉的：连着换几次视频，加载慢的旧请求最后完成、盖掉新的（加了只认最后一次的串行队列 `createLatestQueue`）；销毁视频时清 `src` 触发 error，日志里多出"播放出错"；我的壁纸的添加格比别的格子低 15px。
- 验证：`npm test` 200 个全过（新增我的壁纸逻辑 9 个、整体平移 3 个、存储 5 个、暂停规则 1 个、串行队列 2 个）。Electron 实测（单独的数据目录 + 调试端口；文件对话框在主进程里临时替换成返回指定文件）：三种效果截图、静止时按视频帧率（30/s）重画而 ticker 停着、有声视频被挡住时继续放、摆放时停、10 次连续切换只留一个视频且最后一个生效、换回图片后视频释放、图片停帧正常；元素在三种效果下的移动和遮挡；天气 / 视频特效 / 唱片机叠加；mp4、webm、中文 + 空格 + # + % 路径；纯音频 mp4 和改名的文本文件被拒绝；清缓存后 3D 视差视频按不动播放；文件被删后重启有提示；预览视频切页面、最小化时暂停；我的壁纸的加入 / 移除 / 找不到文件 / 重启保留 / 旧配置迁移；视差页提示；820×560 无横向滚动；浏览器预览无报错。
- 整体审查后修的（2026-11-03）：①唤醒、解锁时 powerMonitor 把 Electron 的事件对象当参数传进来，原来直接转发给 IPC，序列化会失败（图片壁纸也受影响）；②锁屏期间全屏检测照常在跑，covered 会盖掉锁屏，开了声音的视频可能在锁屏界面出声。改成主进程分开记摆放 / 锁屏睡眠 / 被挡住三种状态，由 `shared/frame-pacing.js` 的 `nextWallpaperSignal` 合成一个暂停原因（有按事件顺序的单元测试），壁纸页重新加载时补发当前状态；③「我的壁纸」每次配置广播都整格重画、逐个查文件在不在（拖滑块时每秒好几次，文件在离线的网络盘上会卡），改成列表和当前壁纸变了才重画。修完实测：模拟锁屏 → 睡眠唤醒仍锁着不恢复 → 解锁恢复；锁屏期间打开最大化窗口不发消息、解锁后换成 covered（静默）、关掉窗口后恢复。
- 没测：真实的锁屏 / 睡眠（用主进程调试端口模拟的事件，最大化窗口是真的）；真实出声（测试视频没有音轨，只检查了没静音、在播放）；托盘"更换壁纸"（要点原生对话框）；打包后的安装版；集成显卡上的耗电。

### ✅ 阶段 12 — 程序不再启动 PowerShell（2026-11-04）

用户报告：另一台电脑（Windows 企业版 25H2，缩放 150%）上壁纸变成单独的窗口，盖住桌面图标，点"显示桌面"后消失。开发机上开发版和 1.1.0 打包版都复现不出来，于是写了 `tools/desktop-diagnose.bat`（双击后把系统信息、桌面窗口层级、"显示桌面"前后的变化和日志收集到桌面的一个 txt，只读），拿到那台电脑上跑。

- 现象：壁纸窗口是顶层窗口（`parent` 是桌面根窗口）、带 `WS_EX_TRANSPARENT`，也就是注入失败后走的兜底模式；WorkerW 底下是空的。
- 根因：程序启动不了 `powershell.exe`（`spawn EPERM` / `spawn UNKNOWN`），注入脚本一行都没执行。全屏检测和桌面点击的助手也一起失败。
- 时间线：10-31 14:07:19 两个助手在 74ms 内同时退出，程序还在正常运行（不是关机），之后每次启动 PowerShell 都失败，重启、重装、隔 4 天都一样。而诊断工具的 `.bat` 能正常启动 PowerShell，所以被拦的只是本程序启动 PowerShell 这个行为。
- 不是 1.1.0 引入的：1.1.0 在那台电脑上正常跑过一个多小时（10-31 13:05 起音频每隔三四分钟加载一次，这是歌单自动换歌，1.0.0 只有单曲循环），两个版本的注入代码也一样。用户觉得 1.0.0 没问题，是因为拦截恰好发生在升级之后。
- 谁拦的没有确认：只拦特定程序启动 PowerShell，最像安全软件；隐藏窗口的 PowerShell 加 `-ExecutionPolicy Bypass`、再轮询 `GetAsyncKeyState`，确实很像恶意软件。修法不依赖是哪一家。

改法：
- 新增 `src/win32.js`，用 `koffi`（3.3.6，版本锁定）在主进程里直接调 user32；注入、全屏检测、桌面点击都改成进程内调用，删掉 `src/ps-helper.js`，程序运行时不再启动 PowerShell。注入从 3 到 4 秒变成约 0.4 秒。
- 会给窗口发消息的调用（SetParent、SendMessage、RedrawWindow 等）走 koffi 的 `.async`，在工作线程上执行并限时，explorer 卡住时主进程不跟着卡，主线程也能处理发给壁纸窗口的消息。只读调用同步调。
- 删掉 `restoreFromWallpaperLayer`：退出时窗口直接关闭。以前的 PowerShell 要一秒多才启动，窗口早关了，实际没起作用；改成立刻执行反而会让壁纸闪成顶层窗口。
- 桌面点击的 6 像素按系统 DPI 换算：以前的助手不感知 DPI，读到的是缩放后的坐标，主进程读到的是物理像素。
- 打包：`asarUnpack` 加上 `node_modules/@koromix/koffi-win32-x64/**`。

验证：`npm test` 230 个全过（新增注入 14 个、桌面点击 9 个，全屏检测改成假 win32 接口）。开发机上用垫片让启动 `powershell.exe` 直接抛 EPERM：旧代码的日志和那台电脑一模一样；新代码 0 次尝试启动，窗口挂到 WorkerW 下，"显示桌面"后壁纸还在、图标在上面，全屏检测正常暂停和恢复。用真实鼠标点击测了桌面点击检测，用托盘菜单测了退出（退出码 0）。`dist/test-build` 打包版用全新数据目录跑过：`koffi.node` 在 asar 外面，程序名下没有非本程序的子进程，"显示桌面"正常。

用户在出问题的那台电脑上装了测试安装包 `Interactive3DWallpaper-Setup-1.1.1-test.exe`（代码和这次提交一样，版本号只在打包时覆盖），确认没问题（2026-11-04）。

限制：注入真的失败时（比如以后 Windows 又改桌面结构）仍然走兜底模式，壁纸会盖住图标。

阶段 8 到 12 合起来作为 **v1.2.0** 发版（2026-11-04）：`package.json` 版本号改为 1.2.0（有视频壁纸等新功能，所以不叫 1.1.1），`npm test` 230 个全过；打包后解出 `app.asar` 和源码比对没有差异，和用户在出问题的电脑上测过的测试包相比只有 `package.json` 不同；用全新数据目录跑了 `dist/win-unpacked`：注入成功，没有非本程序的子进程。

### ✅ 阶段 13 — 壁纸页一屏看到默认壁纸（2026-11-04）

用户反馈：设置窗口打开时，"默认壁纸"的标题刚好在窗口底边外面（960×660 下标题从第 661px 开始），不往下滑就不知道有默认壁纸。先试过把窗口加高到 960×840，用户觉得比例难看，于是窗口改回 960×660，改页面里面的比例。

- 预览区：比例还是 16:7.4，但最高 `100vh - 400px`（不低于 180px），默认窗口里从 318 变成 260。窗口变高时预览跟着变大，第一排一直在窗口里。`#preview-slot-wallpaper` 要写 `width: 100%`，不然 `aspect-ratio` 会按 `max-height` 把宽度也缩小。
- 缩略图（只改壁纸页）：最小宽度 124 → 100px，默认窗口一排从 5 张变 6 张，卡片高 106 → 92。"从电脑选择…"还在第一格（阶段 11 用户定的），里面的图标和间距收小了一点。
- 间距（只改壁纸页）：页面顶部 26 → 18，操作栏上下内边距 12 → 8、上边距 18 → 12，分组之间 34 → 18，分组标题下面 14 → 10。
- "我的壁纸"悬停时"使用中"让开 × 的距离 34 → 30，不然小卡片上会超出左边。

验证：Electron（单独的数据目录 + 调试端口）量过 960×660：标题在 531–550，第一排 6 张在 560–653，全新配置和"我的壁纸"有 4 个条目时都一样，没有横向滚动。其他尺寸（视口模拟）：1100×760 第一排 7 张、1707×1019 第一排 13 张都完整；820×560 最小窗口预览 180，第一排缩略图露出大半，没有横向滚动。视差页预览还是 16:6。`npm test` 230 个全过。

限制："我的壁纸"放满一排后（5 个以上条目）再多就换行，默认壁纸会被挤到窗口外（见 §8 第 24 项）。

测试时发现的旧问题（视频壁纸加进来时就有）：选中效果是 3D 视差的视频时，操作栏一行放不下，以前 900px 以下才换行，所以默认 960 宽的窗口里"生成深度图"被切掉，"应用壁纸"跑到窗口外，状态文字和"边缘平滑"叠在一起。现在这个状态带 `video-depth` 类（`settings/wallpaper-page.js`），放不下就换行：第一行效果、声音、深度图状态，第二行边缘平滑和按钮，按钮靠右。图片和"不动""整体平移"还是一行。

验证：Electron 里走了一遍选视频 → 切三种效果 → 点"生成深度图" → 点"应用壁纸"（提示已应用，`config.json` 的 `currentVideo` 写入了）→ 切回图片。两个按钮中心点都能点到，内容没有超出操作栏，状态文字不再重叠。操作栏高 85（两行），默认窗口里第一排缩略图露出 62/66px。820×560、1100×760、1300×760 换行，1707×1019 宽度够，还是一行，都没有横向滚动。主进程日志没有报错。`npm test` 230 个全过。

### ✅ 阶段 14 — 解锁动画（2026-11-05，在 `feat/unlock-animation` 分支上做）
设计：`docs/superpowers/specs/2026-11-05-unlock-animation-design.md`，计划：`docs/superpowers/plans/2026-11-05-unlock-animation.md`。

- 用户定的：只做解锁（开机第一次登录时程序还没启动，不放）、完全盖住任务栏、淡入淡出时长可调。
- 写设计前做了一次性实验（真实锁屏解锁）：解锁后才建窗口会先看到桌面（271 毫秒才有第一帧）；锁屏时摆好窗口就没闪（37 ~ 44 毫秒）；关掉 `CalculateNativeWinOcclusion` 没有额外好处；窗口要 `setBounds` 才能盖住任务栏；睡眠 25 秒后解锁也正常。
- GitHub 上没找到现成项目，最接近的 AutoBloom 只在登录时播放。
- 代码审查后修的：①唱片机锁屏时本来不停，动画开声音时会叠在一起，改成音量渐变到 0（只改音量，不碰播放状态，动画静音时音乐照常响）；②收不到解锁事件时壁纸一直停着；③从远程桌面连进来解锁时照放；④淡出时动画声音不降；⑤淡出加定时器兜底，不怕系统时钟往回跳。
- 实测发现的：①点鼠标没反应。合成事件 `sendInputEvent` 测不出来，要用系统级点击（`mouse_event`）。窗口对 `WM_MOUSEACTIVATE` 返回 4（不激活并吞掉），平时点击落在 Chromium 的子窗口上没事，子窗口隐藏时 `mousedown` 被吞，只收得到 `mouseup`，所以改成监听松开。手动隐藏子窗口能稳定复现，真实解锁时是不是这个原因是推断的，改完实测好了。②任务栏是前台窗口时盖在全屏窗口上面，解锁时 `moveTop()` 解决。
- 用户实测通过（2026-11-05）：Win+L 解锁、合盖或睡眠后解锁、Esc 和点鼠标跳过、先点任务栏再锁屏、淡入淡出 0 和 3 秒、开声音同时放唱片机。备用检测每次锁屏都读到了 `locked`。
- 没测：PIN、指纹、人脸解锁；外接显示器；独占全屏游戏；打包后的安装版没有做真实锁屏（用模拟事件测过 win-unpacked）。
- 已知小问题（审查时记下，没修）：放到一半再锁屏时壁纸先恢复再暂停，开声音的视频壁纸可能响一下；手改配置时 `true`、数组等读成合法但不是默认的值，`duration` 没有上限；播放页加载失败时解锁后黑屏 3 秒才关；只有 `createWindow` 有 try/catch。

### ✅ 阶段 15 — 摆放窗口铺满整个屏幕（2026-11-05）

做解锁动画实验时发现，`BrowserWindow` 构造参数里的大小会被裁到工作区（屏幕减去任务栏）。摆放窗口就是这样建的，实测确实矮一截；壁纸铺满整个屏幕，因为注入后 `nudgeWallpaperRepaint` 调了 `setBounds`。元素和唱片机的位置都是相对窗口大小的比例，所以同一个比例在两个窗口里落在不同的地方，背景的裁切也不一样（`cover` 不同）。

改法：新增 `src/elements/placement-window.js`，`createFullScreenWindow` 建好窗口后马上 `setBounds`，排在加载页面之前，页面第一次排版就是全屏大小。`createPlacementWindow` 改用它。`resizable: false` 不影响 `setBounds`。

实测（2560×1600、缩放 150%、任务栏在底部；真实程序 + 单独的数据目录 + 调试端口，用真实鼠标事件拖动后确认保存）：

| | 修复前 | 修复后 |
|---|---|---|
| 壁纸页面大小 | 1708×1068 | 1708×1068 |
| 摆放窗口页面大小 | 1708×1020 | 1708×1068 |
| 摆放窗口的 `cover.scaleY`（壁纸是 0.93794） | 0.89578 | 0.93794 |
| 元素拖到窗口高度 85% 处，壁纸上比摆放时偏下 | 61 物理像素 | 0.02 |
| 同一个元素相对背景的偏差 | 约 25 物理像素 | 0 |
| 唱片机拖到自定义位置，壁纸上比摆放时偏下 | 51 物理像素 | 0 |
| 唱片机默认右下角的底边（壁纸上是 1032） | 984 | 1032 |

偏差和位置有关：相对屏幕越靠下越大，到底边约 72 物理像素；相对背景上下两头最大（约 36 物理像素，这张 3840×2560 的壁纸），中间没有。壁纸截图和摆放窗口截图对过：元素框上边修复前差 41 DIP，修复后对齐；唱片机在壁纸截图上的位置和保存的比例算出来的一致。

- 旧数据不用迁移：以前摆好的东西在壁纸上的位置不变，只是再打开摆放窗口时看到的位置和壁纸上一样了（以前看起来偏上）。
- 全屏检测不受影响：这个窗口以前占屏幕 95.7%，已经超过 90% 的阈值，而且 `ignorePid` 排除了本程序。
- 摆放窗口现在盖住任务栏（`WindowFromPoint` 量到任务栏那一条是摆放窗口），见 §8 第 28 项。

`npm test` 233 个全过（新增 3 个，用会裁到工作区的假窗口测任务栏在底部和顶部）。没实测：任务栏在顶部或左边的真实窗口、其他分辨率和缩放比例、打包后的安装版。

### ✅ 阶段 16 — 导入时裁剪（2026-11-05）

设计：[docs/superpowers/specs/2026-11-05-import-crop-design.md](docs/superpowers/specs/2026-11-05-import-crop-design.md)，计划：[docs/superpowers/plans/2026-11-05-import-crop.md](docs/superpowers/plans/2026-11-05-import-crop.md)。做法见 4.7。

起因：网上下载的图片角落经常有水印，用户想裁掉；用别的软件裁又不知道屏幕比例，裁完还会被程序再裁一次。裁剪窗口看过两个可拖动的示意图后选了设置窗口弹框，没选全屏拖画面。

实测（2560×1600、缩放 150%；真实程序 + 单独的数据目录 + 调试端口，用真实鼠标事件操作。测试图右下角放一块纯洋红色当水印，直接读着色器输出的像素来数；视差强度 30，鼠标放到四个角和四条边，取最多的一次）：

| 情况 | 画面里的水印像素 |
|---|---|
| 图片，不裁（对照） | 10991 |
| 图片，框的下边紧贴水印 | 0 |
| 同样的框，把取色限制改回整张图（对照，等于只改 Cover 映射） | 6030 ~ 14610 |
| 视频，不裁（对照） | 45672 |
| 视频，框紧贴水印，不动 / 整体平移 | 0 |
| 视频，3D 视差（框离水印有一段距离） | 0 |
| 解锁动画预览，不裁（对照，截全屏窗口） | 45195 |
| 解锁动画预览，裁过 | 0 |

也都实测过：点取消、按 Esc 后列表不变；视频的时间滑块；重新导入同一个文件时框带着原来的裁剪；恢复默认；重新裁「使用中」的壁纸后桌面立刻更新、缩略图换成新文件、旧文件删掉；摆放窗口的 `cover` 和壁纸完全一致；带元素时元素着色器拿到裁剪范围；重启后裁剪还在；默认壁纸的 `cover` 和原来的公式一致、放大比例 1、范围 0.001 ~ 0.999；配置里的裁剪数据全部改坏后照常启动，按没裁过处理。

实测发现并修好的问题：把正在用的壁纸从「我的壁纸」移除后再点"应用壁纸"，裁剪会丢失，水印回来。`withCrop` 原来只看列表，现在列表里没有时看当前壁纸。

着色器和 `parallax-math.js` 只加了裁剪，视差算法没变，安卓版不用跟。

`npm test` 357 个全过（新增 44 个）。没实测：真实锁屏解锁（预览走的是同一个窗口和页面）、真实的系统文件对话框（测试时替换了 `dialog.showOpenDialog`，后面的流程是真的）、走安装程序装出来的版本、真的换显示器（比例变化只有单元测试）。

阶段 13 到 16 和没有公开过的 v1.2.0（阶段 8 到 12）一起打包成 **v1.3.0**（2026-11-05），只建了草稿，没有公开（见阶段 17 末尾）。`package.json` 版本号改为 1.3.0，`npm test` 357 个全过；打包后解出 `app.asar` 和源码比对没有差异；用全新数据目录跑 `dist/win-unpacked`：导入裁剪、打包版 ONNX 生成深度图、应用、解锁预览都正常，水印像素都是 0。开着 360 时打包版挂不到桌面层，退出 360 后正常，见 §8 第 33 项。

### ✅ 阶段 17 — 挂不上桌面时不再挡住程序（2026-11-05）

开着 360 时打包版挂不到桌面层（§8 第 33 项），原来的兜底模式 `moveTop()` 把壁纸盖在所有程序上面，鼠标能穿过去，但看不到下面的窗口。

调研：打包版真的走兜底，用 `--inspect` 在主进程里调 `SetWindowPos`，再开一个普通 Electron 程序当"别的窗口"。
- 360 不拦 `SetWindowPos`。`HWND_BOTTOM` 可行：窗口落到 Progman 正上方，不会压到桌面后面去。
- 别的窗口激活、新建、最大化、关闭时，Z 序都不变。
- 但只压一次不够，实测有三种情况会挡住程序：
  1. 最小化的窗口沉到 Progman 正上方，也就是壁纸下面。"显示桌面"恢复时不激活它们，全被壁纸盖住（截图确认）。改成每秒看一次壁纸下面紧挨着谁，不是桌面窗口就压回去。"显示桌面"开着时 Progman 被提上去，壁纸落到真正的最底下，关掉后窗口都在壁纸上面，不闪。
  2. 文件对话框的父窗口是壁纸时（托盘换壁纸、设置窗口没开），系统把壁纸一起提上来，关掉对话框也不回去。改成 `dialogParent()`：兜底模式下不给父窗口。
  3. 设置窗口和壁纸是同一个线程。设置窗口在前台、后面没有别的窗口时，系统把铺满屏幕的壁纸当成全屏程序：`SHQueryUserNotificationState` 变成 `QUNS_BUSY`，任务栏不再置顶，沉到壁纸下面。窗口比屏幕矮 1 DIP 就不算全屏（对照实验：同样操作，2 变成 5，任务栏保持置顶）。屏幕最下面这一条通常被任务栏挡着。
- 还发现注入失败时重试加上的 `WS_CHILD` 一直留在顶层窗口上（样式 `0x54000000`），改成失败后恢复原样式。

改法：`src/win32.js` 加 `getWindowBelow`、`sendToBottom`；`src/wallpaper-native.js` 加 `showBehindOtherWindows`（做法见 4.8）；`main.js` 删掉 `moveTop()`，加 `dialogParent()`、`app:isOnDesktopLayer`；设置窗口内容区最上面加提示，所有页面都看得到。提示说明可能是安全软件拦下了、电脑和文件不受影响、怎么恢复。

验证：`npm test` 371 个全过（新增 14 个）。开着 360 跑 `dist/win-unpacked`（全新数据目录，不加关遮挡检测的参数，打包内容和源码比对一致）：
- 启动：每 5 毫秒采样，两次共 2300 次采样，壁纸一次也没盖住别的窗口；窗口 1708×1066，样式 `0x14000000`，没有 `WS_CHILD`；设置窗口出现提示，其他页面排版正常，关掉再打开提示还在。
- 真实鼠标点标题栏激活别的窗口和设置窗口、新建、最大化、最小化后不激活地恢复、关闭：壁纸一直紧贴 Progman，所有可见窗口都在它上面。
- 全部最小化：壁纸铺满屏幕，任务栏在它上面；`WindowFromPoint` 取到的是 Progman（鼠标穿过去了）；点桌面后 Z 序不变。
- "显示桌面"开关：关掉 0.3 秒后 Z 序已经正确。
- 设置窗口关着时打开文件对话框，壁纸不再被提上来。
- 被窗口挡住时壁纸页 `visibilityState` 是 `hidden`，Chromium 自己停了渲染，露出来恢复。兜底时壁纸是顶层窗口才有这个效果。

开发版（`electron.exe`，360 不拦）：注入成功，提示不显示。

用户从托盘退出 360 后（`ZhuDongFangYu` 服务还在），同一个打包版、全新数据目录：窗口挂到 WorkerW 下面（WorkerW 的父窗口是 Progman），`app:isOnDesktopLayer` 返回 `true`，提示不显示（截图确认），窗口 1708×1068，设置窗口关着时文件对话框正常打开和关闭，日志 0 个错误。

没测：加入信任区有没有用（不改 360 的设置）；其余见 §8 第 34 项。

阶段 17 作为 **v1.3.1** 发版（2026-11-05）。v1.3.0 的草稿一直没有公开，和 v1.2.0 一样跳过，所以 v1.3.1 是 v1.1.0 之后第一个公开版本，发布说明写的是这段时间的全部更新，360 那段改成了新的表现。`package.json` 版本号改为 1.3.1，`npm test` 371 个全过；打包后解出 `app.asar` 和源码比对，只有 electron-builder 改写的 `package.json` 不同；用全新数据目录跑 `dist/win-unpacked`，开着 360 时版本号、兜底、提示和层级都正常。

这版是在 worktree 里打的包（先 `npm ci`，再把 `depth_anything_v2_small_ir9.onnx` 复制进来），和主目录上一次的打包逐个比对：除了上面的代码，只有换行符不同；少了 `resources/app-update.yml`，因为 worktree 的 `.git` 是文件，electron-builder 认不出仓库地址，程序没有自动更新，用不到；`app.asar` 里多了一段 940KB 没被引用的 `node_modules` 内容（Pixi 的许可证和 `punycode` 等开源代码，electron-builder 写重复了），不影响运行。

### ✅ 阶段 18 — 删掉授权说不清的自带素材（2026-11-13）
起因：用户发现图片网站的许可证不允许把图用在壁纸软件里。逐张核对后（见 §9"公开分发相关"），17 张默认壁纸里只有 2 张是 CC0。自带的 10 个视频查不到来源。用户决定把不符合的壁纸和全部视频都删掉，暂时不补新素材。

默认壁纸：
- [x] `wallpapers/` 删掉 15 张图和对应的深度图、缩略图，`manifest.json` 只剩雪山镜湖、银河。新用户第一次启动默认用雪山镜湖。
- [x] 老用户升级后，如果当前壁纸是删掉的那几张（文件已经不在了），启动时换成图库第一张，不会退回 `background.png` 再提示找不到文件。删掉的文件名列在 `src/gallery.js` 的 `REMOVED_FILES` 里；只处理 `wallpapers` 目录下、并且文件已经不在的情况，用户自己文件夹里的同名图片不受影响。
- [x] `tools/prepare_wallpapers.py` 本身是按 manifest 处理的，不用改，只把说明里的示例 id 换成了现有的。

视频：
- [x] 删掉 `overlay/` 的 8 个视频特效（细雨、暴雨、三种雪、老电影胶片、放映机划痕、复古光斑）和 `elements/` 的两个爆炸（原始视频、`*_cut.mp4`、缩略图）。`overlay/` 目录没了，`package.json` 的 `extraResources` 去掉它；`elements/manifest.json` 留着，列表为空，以后用 `tools/prepare_builtin_element.py` 加素材时还用它。
- [x] 主进程 `overlay:getPresets` 返回空列表（注释里写了以后怎么加回来）。视频特效只剩"自己的视频"：`videoOverlay.presetId` 默认值从 `snow2` 改成 `custom`；设置页没有预设时整块预设区收起来，没导入视频就打开开关时提示先导入。
- [x] `renderer/video-overlay.js` 找不到预设时不再退回 `snow2`（现在会是 `undefined`，原来的写法会报错），当作没有可播的视频；`_applyPlaybackProps`、`resume` 也处理了这种情况。
- [x] 老用户升级：`src/removed-assets.js` 的 `cleanupRemovedBuiltins` 在启动时检查配置。视频特效用的是删掉的预设时，导入过自己的视频就换成它，没有就关掉视频特效；壁纸上用 `builtin:bomb1` / `builtin:bomb2` 摆的元素直接去掉，免得列表里留着"素材已丢失"。
- [x] `dev/dev-config.json`（浏览器预览用的假配置）去掉爆炸元素，摆放草稿改用示例 GIF。

验证：`npm test` 377 个全过。用全新的数据目录启动开发版：
- 新用户的图库显示 2 张，当前壁纸是雪山镜湖。
- 预先在配置里写上已删除的 `wallpapers/lake-forest.jpg`，启动后换成了雪山镜湖，日志里也没有退回 `background.png`。
- 预先在配置里开着 `snow2`、壁纸上摆一个 `builtin:bomb1`：启动后视频特效变成 `custom` 并关掉，元素被去掉；特效页预设区收起（`display: none`），元素页只剩"添加素材"；在壁纸窗口里对视频特效依次开启、暂停、恢复、改透明度、切到不存在的预设，都没有报错，也没有设置视频源。

没做：git 历史里仍有删掉的图片和视频（GitHub 上各个旧 tag 的"Source code"压缩包也有）；没有补新素材。v1.3.1 及更早的安装包 2026-11-19 已从 GitHub Releases 撤下（见 §9"公开分发相关"）。

### ✅ 阶段 19 — 界面按更新后的 ark-style-ui 重做（2026-11-14）
用户更新了自己的 skill `ark-style-ui`（现在参考 PRTS Design 整理的游戏内和官网用色），让助手用新版改进界面。新版和阶段 10 用的那版差别很大：盒子一律直角，不用切角、磨砂、发光、叠加阴影和噪点；黑白灰为主，青色只给选中、主要操作和强调色条；英文小字是装饰，不能每个标题都配。阶段 10 设计文档里的外观规则不再适用。
- 只换外观：页面结构、各页面 JS、IPC 没变。类名改了三个：切角框 `.cf` → `.panel`，磨砂浮层 `.glass` → `.float`，弹窗 `.confirm` → `.dlg`。
- 颜色（`ui/tokens.css`）：变量名沿用原来的，值换成 skill 里的。夜间是中性灰（底色 `#0f0f10`、面板 `#1a1b1c`、控件 `#232425`）配青色 `#18d1ff`；日间是近白配蓝色 `#0075a9`。新增 `--inv`（反白块）、`--hover`、`--stripe`、`--halftone`、`--danger-solid`、`--bar` / `--bar-lg`（色条宽 4px / 8px）；去掉 `--grain`、`--cut` 这些。主进程 `settingsChromeColors` 里系统按钮那一条和窗口底色跟着换了。
- 形状和层级：面板是实底 + 1px 细框。强调只用四种：左边一条色条、黑白反转、左上角小三角（选中）、主色实底。阴影只给浮起来的东西（弹窗、提示条、问号说明、盖在壁纸上的工具条）。色条和细框用 `border-image` 直角拼接（直接写 `border-left: 4px` 加 `border: 1px`，角上会斜接出一道小斜边）。
- 按钮：`.contrast` 黑白反转，给"应用壁纸"、裁剪框"确定"、摆放工具条"确认"；`.primary` 主色实底，一个区域只放一个（"添加素材"、解锁动画"预览"、唱片机的播放）；`.danger` 深红实底白字（"清除…""卸载软件…""继续卸载"）；不能点的按钮降透明度，不再用斜纹。
- 文字：页面标题左边一条 8px 色条 + 宋体 24px + 一个英文小字；分组标题左边一条 4px 色条 + 黑体 15px。导航、分组标题、天气按钮上的英文小字都去掉了，只剩标题栏、页面标题、唱片机卡片和卸载确认框四处。英文小字是灰色（青色会被当成能点的）。数字、路径从 JetBrains Mono 换成 Saira，`ui/fonts/` 里的 JetBrains Mono 和它的许可证删了。
- 各处的样子：导航选中项左边色条 + 底色亮一档；分段按钮选中项主色实底（原来是反色）；状态标签是淡色底 + 同色文字 + 小方点（带图标时图标代替方点）；缩略图和天气按钮选中时主色框 + 左上角三角；歌单、元素列表改成一张卡片里一行一个、细线分隔；提示条是面板底 + 左边色条（普通青、成功绿、出错红）；弹窗分标题栏 / 正文 / 底栏三段，遮罩是纯色半透明；卸载确认框的标题栏左边、"壁纸没能挂到桌面上"提示的左边是黄黑警示斜纹；唱片机卡片右半边铺半调网点；加载提示是菱形涟漪。
- 压在图片上的东西（预览上的提示、切换按钮、壁纸名旁的标签、缩略图上的"使用中"和时长、裁剪框）固定用夜间的颜色和深色实底，不跟主题走。
- 没照 skill 做的地方（助手定的，用户还没确认）：①间距。skill 是给网页定的（分区 72px、正文 14px），设置窗口默认只有 960×660，壁纸页还要一屏放下预览、我的壁纸和第一排默认壁纸（阶段 13），所以保持原来的密度：正文 13px、按钮高 32 / 28px、分组间距 34px；行高改成了 1.7。②英文展示字 Montserrat 没加：设置窗口里没有大号英文标题，用不上。③唱片机组件（桌面上那个）、天气、元素本身的样子不动；旋转手柄还是圆点，自由变形的点还是菱形（要和方形的缩放点区分开）。
- 实现时碰到的：Electron 28（Chromium 120）的 `::backdrop` 读不到 `:root` 上的变量，遮罩颜色要写死，否则是透明的（原来的磨砂遮罩其实也只有模糊生效）；裁剪框的舞台宽度原来按弹窗的内边距算，弹窗改成三段后内边距在正文上，`fitStage` 改成按舞台的父元素算；初始化失败提示的标题去掉了 emoji。
- 验证：`npm test` 377 个全过。Electron 实测（复制真实配置到单独的数据目录，开调试端口截图）：夜间看了六个页面、选中壁纸后的预览、问号说明、卸载确认框、裁剪框（文件对话框在主进程里换成返回指定文件）、导入示例 GIF 后走了一遍"摆放 → 确认"、元素页的调整面板；日间看了壁纸、特效、唱片机页和卸载确认框；壁纸窗口里的 Toast 和加载提示；820×560 没有横向滚动；默认窗口下第一排默认壁纸连名字都在一屏内；模拟"减少动画"时换页动画和按钮过渡都没了；思源宋体和 Saira 确实加载了。浏览器预览看了摆放模式，控制台没有报错。
- 没测：系统按钮那一条的新颜色（调试截图截不到窗口外框）；选中视频时的操作栏（测试配置里没有视频壁纸）；视频特效的预设缩略图（现在没有自带预设）；没装思源字体的电脑；打包后的安装版。
- 顺带发现、没改的：问号说明在默认窗口里往下弹，底下几行超出窗口，要滚动才看得全（按尺寸算，改之前也是往下弹；没有回到旧版本实测）。

### ✅ 阶段 20 — 诊断报告和问题反馈（2026-11-18）
用户的问题：软件在别人电脑上出问题时拿不到报错信息。设计见 `docs/superpowers/specs/2026-11-18-diagnostics-design.md`（用户说"按你的判断来干"，里面的决定都是助手定的）。
- 入口：设置页"设置"→"问题反馈"（生成报告 / 打开反馈页… / 打开日志文件夹）；托盘"问题反馈"子菜单（设置窗口打不开时用）；主进程出错时的中文提示框。
- 报告（`src/diagnostics/`）：一个 txt（UTF-8 带 BOM、CRLF，老记事本也能看），放桌面，写不进去时退到"下载"、数据目录，生成后在资源管理器里选中。内容：版本、系统（Windows 11 的注册表里还写着 Windows 10，按版本号改）、处理器和内存、安装和数据目录；显示器的物理分辨率、缩放、刷新率（主显示器问系统，Electron 的换算会把 2560 算成 2561）；显卡（`getGPUInfo('complete')`，每次运行第一次要 5 秒左右，之后有缓存，超过 15 秒退回 basic）；桌面层状态和壁纸窗口的父窗口链（`describeWallpaperWindow`）、暂停原因、当前壁纸文件在不在；命中名单的安全软件和壁纸 / 桌面美化软件（koffi 调 `CreateToolhelp32Snapshot` 列进程，不启动外部程序）；最近 30 条 error / warn（去掉开 DevTools 时的安全警告）；`config.json`；日志最后 1500 行。每部分单独 try，失败只写一行原因。
- 去掉用户名：只换 `Users\<用户名>` 这种路径里的（反斜杠、正斜杠、JSON 转义、URL 编码、8.3 短名都换），不全文替换：用户名是 24418 这种数字时会误伤时间戳。壁纸、音乐的文件名不去，报告开头写了。
- GitHub 反馈：先生成报告，再打开 `issues/new?title=…&body=…`。正文有问题描述的位置、"把 xxx.txt 拖进来"、自动填的基本信息和最近 5 条错误；整个地址控制在 6000 字符内（中文编码后一个字占 9 个字符）。报告存不下来也打开，只是不提拖文件。
- 报错提示框（`error-prompt.js`）：替换 electron-log 默认的英文框（`showDialog: false`）。只对未捕获异常弹；同一时间一个，关掉后 10 分钟内不再弹，可以勾"本次运行不再提示"。`startApp` 出错是 rejection，原来连框都没有，现在单独 `.catch`，按钮只有生成报告 / 退出。
- 补记日志（`crash-log.js`）：窗口进程退出（`render-process-gone`）、GPU 等子进程退出（`child-process-gone`）、窗口没响应。正常退出、退出程序过程中、深度图子进程用完被 kill 的只记 info。页面的控制台输出改成自己记（`watchRendererConsole`，替代 electron-log 的 `spyRendererConsole`），错误和警告后面带"（文件名:行号）"。启动日志第一行带上版本、系统和 Electron 版本。
- 顺手修的：托盘"打开深度图文件夹..."点了没反应（`createTray` 只把一部分回调转给菜单，漏了它）；托盘"关于"写死的 v1.0.0 改成真实版本号。
- 试过没用的：在 preload 里监听 `window` 的 `error` 拿行号。开着 contextIsolation 时，页面脚本的异常只派发给页面自己的 world，preload 收不到。
- 验证：`npm test` 457 个全过（新增 80 个）。Electron 实测（单独的数据目录 + 调试端口；桌面路径指到临时目录，"在文件夹里选中"、打开浏览器、系统提示框都换成只记录）：设置页三个按钮、生成中按钮不能点、提示文字；报告内容（真实显卡、2560×1600 240Hz、挂上桌面层后的 WorkerW → Progman、认出 360 的 `ZhuDongFangYu.exe`、整份报告搜不到用户名）；GitHub 地址（1597 字符，标题、正文对）；主进程故意抛异常：中文框、选"生成诊断报告"真的生成了，3 秒后的第二个异常只记日志；壁纸窗口 `forcefullyCrashRenderer`、`chrome://gpucrash` 都记成 error；设置页加载一个会抛异常的脚本，日志带"（boom.js:3）"；820 宽没有横向滚动。
- 没测：托盘菜单的真实点击；真的弹出系统提示框、真的打开资源管理器和浏览器（都换成了记录）；GitHub 页面能不能正确填上（地址格式是 GitHub 文档里的）；启动失败的提示框（只有单元测试）；日间主题；打包后的安装版。

阶段 18–20 打包成 **v1.4.0**（2026-11-19）。v1.3.1 之后有新功能（问题反馈）和界面重做，所以升次版本号。
- `package.json` 版本号改为 1.4.0。补上 §9"公开分发相关"里欠着的模型许可证：`licenses/depth-anything-v2-small.txt`（来源、改动说明 + Apache-2.0 全文，全文和 apache.org 的 MD5 一致），`extraResources` 把它放到 `resources/models/LICENSE-depth-anything-v2-small.txt`。`findDepthModel` 只认 `depth_anything_v2_small*.onnx`，不会选到它。改动说明里的 IR 9、opset 18、PyTorch 导出是读模型文件头核对的。
- 安装包 190,251,699 字节（v1.3.1 是 357,361,544，少的是删掉的视频和壁纸），SHA-256 `fb690f2e430398689f3f32a38b4c394637bffef77fe89e550a49d6a045486bbc`。
- `npm test` 457 个全过；解出 `app.asar` 和源码比对，198 个文件只有 electron-builder 改写的 `package.json` 不同。
- 跑 `dist/win-unpacked`（单独的数据目录 + 调试端口，桌面路径和"在文件夹里选中"、打开浏览器都换成记录）：
  - 全新用户：版本 1.4.0、安装版；图库 2 张，默认雪山镜湖；用打包里的银河图生成深度图 0.95 秒成功；生成报告正常（UTF-8 带 BOM、CRLF、搜不到用户名），GitHub 地址 1753 字符；默认窗口没有横向滚动；日志 0 个 error / warn。
  - 模拟 v1.3.1 老用户（配置里写上已删的 `lake-forest.jpg`、开着 `snow2` 视频特效、壁纸上摆着 `builtin:bomb1`）：启动后壁纸换成雪山镜湖，视频特效变成 `custom` 并关掉，爆炸元素去掉，日志里两条迁移记录，0 个错误。
  - 这次 360 开着（`360tray.exe`、`ZhuDongFangYu.exe` 都在），打包版两次都挂上了 WorkerW（`app:isOnDesktopLayer` 为 `true`，提示不显示）。和 11-05 的结果不一样，原因没查；兜底模式的代码没变。
- 没测：真的安装和覆盖安装（没动本机的安装）；托盘菜单的真实点击；日间主题。
- 已发布（2026-11-19，用户确认公开）：https://github.com/ZihengMiao-Colin/interactive-desktop-wallpaper/releases/tag/v1.4.0 ，tag `v1.4.0` 指向 `0d3bac5`，是 Latest。附件的大小和 SHA-256 和上面一致；没登录也能打开页面和下载附件。发布说明沿用 v1.3.1 的结构，加了"v1.4.0 更新内容"、老用户升级后被删素材怎么处理，以及一小节"许可"。
- 撤下旧安装包（2026-11-19，用户要求）：v1.0.0、v1.1.0、v1.3.1 的安装包附件删掉了（删之前下载次数 4、5、4），发布页和说明还在，说明最上面加了中英两段提示：安装包已撤下、原因是部分自带素材授权不明确、请到最新版本下载。删之前的说明备份过，内容就是提示下面那部分。本地 `dist/` 里的 v1.3.1 安装包和删掉的附件 SHA-256 一致；v1.0.0、v1.1.0 本地那两个和当时上传的不是同一个文件（大小不同）。各个旧 tag 的"Source code"压缩包由 GitHub 按 git 历史生成，删不掉，里面仍有删掉的素材。

### ✅ 阶段 21 — 元素调整面板改成分页（2026-11-20，在 `feat/elements-panel-tabs` 分支上做）
用户反馈：元素页右边的调整面板在小窗口里看不全，全屏时又占一大块，而且和左边的元素列表有重叠。用户在"分页 / 压紧加宽屏两列 / 折叠分组"里选了分页。设计见 `docs/superpowers/specs/2026-11-20-elements-panel-tabs-design.md`，计划见 `docs/superpowers/plans/2026-11-20-elements-panel-tabs.md`。
- 面板标题栏（名称、类型、重新摆放、显示 / 隐藏、删除）不变，下面加一排标签：位置 / 颜色 / 播放 / 抠像，一次只显示一组；图片元素只有位置 / 颜色。选中的标签底下一条主色；左右方向键、Home / End 可以切换（`role=tablist / tab / tabpanel`）。
- 尺寸：面板最宽 520px（`.md` 第二列 `minmax(0, 520px)`），行高 36px → 30px。标签内容区按最高的"颜色"一组（4 行）给最小高度，切标签时面板高度不变。GIF / 视频元素的面板从约 566px 降到 220px。
- 当前标签存在 `elements-tab.js` 的 `activeTab` 里：切换元素、收到配置广播重绘时沿用；切到图片元素时如果当前是"播放"或"抠像"就退回"位置"。不存盘，关掉设置窗口后回到"位置"。
- "恢复原色"挪到标签栏右端，只在"颜色"标签下显示；抠像开关从小节标题挪到"抠像"标签的第一行。颜色调过时"颜色"标签带一个主色小点（`Shared.elements.effectsAdjusted`：色相、饱和度、亮度和默认不同或染色强度 > 0，只换染色颜色不算），抠像打开时"抠像"标签带小点。
- 重叠的原因：左边列表是一列的 grid，列宽按内容算，被最长的名字（不换行）撑到 266px，比列表本身（250px）宽 16px，伸到了右边面板底下。改成 `grid-template-columns: minmax(0, 1fr)`。
- 记住标签、"恢复原色"的位置、小点、最小高度是助手定的，用户确认了设计文档。
- 验证：`npm test` 458 个全过（新增 1 个）。Electron 实测（单独的数据目录 + 调试端口；测试数据有 GIF、图片、长名字、隐藏、素材丢失的元素）：960×660 下面板底边在 642px，不用滚动就能看全；全屏 1920×1080 面板宽 520px；820×560 没有横向滚动，标题栏按钮都在面板内；列表每行 249px，不再超出；四个标签切换时面板一直 220px 高；选"颜色"后切换元素仍是"颜色"；真实拖动饱和度滑块，拖动中和松手重绘后都还在"颜色"，数值保留；"恢复原色"后小点消失；在"抠像"时切到图片元素退回"位置"；素材丢失的元素不显示标签栏；方向键 / Home / End 切换；抠像开关一点小点马上同步；日间主题截图。日志没有错误。
- 没测：打包后的安装版；视频元素（测试数据里只有 GIF，视频和 GIF 用同一套标签）。
- 顺带发现、没改的：820×560 时素材库的"添加素材"格换到第二行，面板从 559px 才开始，要往下滚一次（滚过去后能整个放下）；这个宽度下面板只有约 300px，标题栏里的元素名会被省略成两三个字（改之前也一样）。

### ✅ 阶段 22 — 导入的文件挪了、改了名也能接着用（2026-11-20，在 `feat/file-relocation` 分支上做）
用户反馈：自己导入的文件挪了位置或改了名字，软件就找不到了。用户在"记住文件编号自动找回"和"导入时复制一份"里选了前者（不多占硬盘）。设计见 `docs/superpowers/specs/2026-11-20-file-relocation-design.md`，计划见 `docs/superpowers/plans/2026-11-20-file-relocation.md`，做法见 4.9。
- 新模块 `src/file-tracking/`（`paths.js`、`file-id.js`、`tracker.js`、`index.js`）；`store.moveDepthCache`；`main.js` 的 `startApp` 改成 `async`，建窗口前先检查一遍；preload 加 `files.locate / relink / onRelocated / onChecked`；唱片机、视频特效加 `applyRelocations`；「我的壁纸」、歌单的找不到的条目点一下手动接上；特效页显示"找不到文件"；`myWallpapers:setThumb` 换缩略图时删掉旧的。
- 助手定的：自动找回不弹提示；宁可显示找不到也不接错（回收站、类型、大小、编号都要对）；歌名 / 视频特效名等于旧文件名时跟着换；对话框默认打开原来的文件夹；`sameKind` 多加"能不能当壁纸也一样"（壁纸被接到 gif 上那一格会被当成坏数据删掉）；实机测试时发现设置页开着时文件不见了不重画，加了 `files:checked`。
- 最后请一个新助手审查了整个分支，按它的意见又修了四处（都先写了失败的测试）：外接硬盘拔掉时记录被删、盘符根目录不能顺带接上、设置页每分钟同步查文件（网络盘会卡）、列表外扩展名的歌找不回也接不上。没改的小问题记在下面"没测 / 没改"里。
- 验证：`npm test` 505 个全过（新增 47 个，`file-paths` / `file-id` / `file-tracker` / `file-tracking` 四个测试文件和 `store` 里的 3 个）。Electron 实测（单独的数据目录 + 调试端口，测试文件都在临时文件夹）：运行中给正在放的歌改名，歌接着放（30.6 → 34.6 秒）、歌名换成新的；视频特效改名不重新加载；挪走没在放的第二首再切过去，直接放、不提示跳过；关着软件改名当前壁纸、挪视频后重启，开窗口前就找回了，没有"找不到上次的壁纸"，深度图换了文件名、显示"深度图已就绪"；复制 + 删除整个文件夹（模拟挪到别的盘）后显示"找不到文件"，点一格接上，缩略图重新生成、旧的删掉；歌单点一首，同文件夹的另一首顺带接上（"另外还找回了 1 个"）；扔进回收站的不接回（实测回收站里编号不变，是校验挡住的），测试文件之后从回收站清掉了；特效页的视频不见了显示提示。日志没有错误。
- 审查后又实测：设置页开着时文件不见了，「我的壁纸」和歌单马上标出来；`.opus` 的歌点一下接上，对话框只让选 OPUS 文件。
- 没测：打包后的安装版；真的挪到另一个硬盘 / U 盘（用复制 + 删除模拟，效果一样是编号变了）；ReFS 开发驱动器。
- 没改的小问题（审查提出、影响小）：自动找回后缩略图文件名还是按旧路径算的（之后有人在旧位置放了别的图再导入，会盖掉它）；暂停时换到一首读不出来的歌、随后被找回，按播放时会被当成坏的跳过一次；启动检查期间再打开一次程序，设置窗口可能先于 IPC 打开；手动接上时旧文件夹里的路径逐个检查（网络盘断了会等得久）；唱片机 / 视频特效比路径用 `===`（同一个文件两种写法时会重新加载一次）；手动接上配置里没变也提示"已找回"；几个 `record()` 同时跑时刚改名的记录可能被删掉，2 秒后补回。

### ✅ 阶段 23 — 唱片机每首歌一张封面 + 进度条拖动（2026-11-20，在 `feat/vinyl-cover-seek` 分支上做）
用户要求：一首歌绑定一个封面，切歌时唱片封面跟着换；唱片机页加能拖的进度条。用户定的：歌曲文件自带封面时默认直接用；软件不带默认封面图和歌曲。设计见 `docs/superpowers/specs/2026-11-20-vinyl-cover-seek-design.md`，计划见 `docs/superpowers/plans/2026-11-20-vinyl-cover-seek.md`。
- 封面按顺序找：你给这首选的图（`playlist[i].cover`，文件还在）→ 歌曲文件自带的封面 → 同一个文件夹里同名的 jpg / jpeg / png / webp → 纯色标签。去掉了整台唱片机共用的 `coverPath`（旧配置读的时候丢掉，图片文件本身不动）。
- 新模块 `src/audio-cover.js`：自己写的解析器（没加依赖），按文件开头的字节认格式（不看扩展名）：ID3v2.2 / 2.3 / 2.4（含反同步、扩展头）、FLAC 的 PICTURE 块（前面带 ID3 的也行）、mp4 / m4a 的 `moov > udta > meta > ilst > covr`（`moov` 在文件末尾也能找到，只读盒子头）。几张图时优先"封面"类型。读出来的图存到 `userData/vinyl_covers/`，文件名由"路径 + 大小 + 修改时间"算出来；启动时删掉不在歌单里的。坏数据当作没有封面。
- 进度条在设置页唱片机卡片里（当前时间 + 滑块 + 总长）。音乐在壁纸窗口里放，壁纸在 `timeupdate` 等事件时把进度经主进程发给设置窗口（只在显示着时转）；拖动时不吃进度，松手发 `vinyl:seek`。进度不存进配置。
- 跳转：在响 → 声音马上跳过去，唱臂抬起、摆到对应的那一圈再放下（声音不停）；唱臂正从停靠位摆过来 → 改摆到新位置；暂停中 → 只改位置，下次播放时唱臂落到那里。path 对不上（刚切歌）、时长未知时不跳。
- 设置页：歌单每行加小封面（点它给这首换图，不会顺带播放）；"唱片封面"一行改成管当前这首，说明封面从哪来，"更换…"和有自选图时才出现的"不用这张"；窗口重新获得焦点时重新问一遍封面，有变化才重画（刚往文件夹里放了同名图片能马上看到）。文件找回功能（阶段 22）也会找回挪走的自选封面图。
- 助手定的：同名图片规则；不读 `cover.jpg` / `folder.jpg`；不读 ogg / wav 里的封面；拖进度条时声音不停；旧的共用封面不迁移到每首歌（会盖住自带封面）；进度 0.25 秒一跳，不做每帧动画。
- 验证：`npm test` 529 个全过（新增 24 个：`audio-cover` 18 个，`playlist` / `file-paths` / `store` / `vinyl-player` 6 个）。用 ffmpeg 从测试素材做了带自带封面的 mp3 / flac / m4a，解析器都读出来了。Electron 实测（单独的数据目录 + 调试端口，静音）：旧配置的 `coverPath` 启动后从磁盘上去掉；六首歌（自带封面 mp3 / flac / m4a、同名图片两首、没封面一首）在歌单、卡片、桌面上的唱片、摆放窗口里显示对；切歌两边一起换；播放中拖到 12 秒，声音立刻跳过去、唱臂从 23° 抬起摆到 17.4° 再放下；暂停中拖到 150 秒唱臂不动，再播放落到 20.1°；按播放后 0.3 秒内拖到 30 秒，唱臂改摆到 7.2°、从 30 秒出声；别的歌、空 path、NaN、负数的跳转都没生效；当前这首和别的歌的小封面手动选图、"不用这张"、自选图被删后回退到同名图片；放进同名图片后切回窗口小封面马上出来；820×560 没有横向滚动。日志没有错误。
- 测试素材里的两首 `.mp3` 其实是改了扩展名的 mp4 视频（没有自带封面，旁边有同名图片），`<audio>` 照常能放。
- 没测：打包后的安装版；真实鼠标拖动滑块（用合成的 input / change 事件测的）；有声音时的听感（测试时音量是 0）。

### ✅ 阶段 24 — 软件图标换成 Kirie 的 K 字图标（2026-11-20，在 `feat/app-icon` 分支上做）
用户定的：软件英文名 Kirie（日语"切り絵"，剪纸画：几层纸前后叠出纵深，和多层视差是一个道理）；图标用 K2：黑底 `#0f0f10`，三个 K 往右下错开，从远到近深青 `#0d5a6e`、青 `#18d1ff`、白 `#ffffff`；以后做宣传图、网站头图用"圆窗山景"。设计见 `docs/superpowers/specs/2026-11-20-app-icon-design.md`，计划见 `docs/superpowers/plans/2026-11-20-app-icon.md`。
- 选名经过：考虑过 Parallo、Diorama、Deepaper、Strata 等。P 字图标容易让人想到 pixiv（蓝底一个 p），最后用 Kirie。Kirie 也是伊藤润二《漩涡》女主角的名字，用户知道后仍然选它；它是普通词，不好搜，对外写全称（比如 "Kirie Wallpaper"）。
- `tools/make_icon.py`：每个尺寸一套整数参数（H 高、W 宽、S 竖笔宽、A 斜笔水平宽、o 每层错开），斜笔严格 45 度、顶点都在整像素上，超采样后 `BOX` 缩小。生成 `assets/icon.ico`（16、20、24、32、40、48、64、128、256 九张，每张单独画，存成 BMP 帧：NSIS 读不了 PNG 压缩的帧）、`icon.png`（256）、`icon.svg`、`icon-20.svg`。`tools/test_make_icon.py` 7 个测试，其中一个检查 `assets/` 里的文件和脚本现在生成的一样（改了参数忘了重新生成会失败）。
- 打包配置 `build.win.icon`、设置窗口的 `icon` 改用 `assets/icon.ico`。托盘也改用 `.ico`，去掉了强制缩成 16px（新函数 `loadTrayIcon`，文件不在或读出空图时用原来的兜底小圆点）。Electron 用 `.ico` 路径建的图，会按系统要的尺寸从文件里取对应那张。
- 设置窗口标题栏左上角的 logo 换成 `assets/icon-20.svg`，日间、夜间都用图标本来的颜色，和任务栏上一样。
- 宣传图：圆窗山景 1024 方图、1280×640 横幅（GitHub 仓库预览图的尺寸）和生成脚本放在没提交的 `promo/brand/`。横幅只有英文：界面自带的思源宋体拆成了很多按字符范围分的小文件，要先处理才能拿来画图。
- 改名见阶段 25。`package.json` 的 `name` 以后也不改，改了老用户的设置目录会变。
- 验证：`npm test` 534 个全过（新增 `test/app-icon.test.js` 5 个），`tools/test_make_icon.py` 7 个全过。开发版实测（单独的数据目录，屏幕缩放 150%）：任务栏上设置窗口是新图标；托盘折叠区里的图标截下来和手画的 24px 那张逐像素相同，说明 Windows 确实从 `.ico` 里挑了对应尺寸；标题栏 logo 夜间、日间截图都正常。打包：`npx electron-builder --win nsis --config.directories.output=dist/test-build`（不覆盖 `dist/` 里已发布的 1.4.0 安装包）成功；从打出来的程序和安装包里取出 16、20、24、32、48、256 的图标，都和手画的逐像素相同。打包出来的程序（单独的数据目录）启动后，托盘图标截下来也和手画的 24px 那张逐像素相同，说明图标放在 `app.asar` 里也读得到。
- 没测：100% / 125% / 200% 缩放（只靠单元测试保证每个尺寸都是手画的）；真的安装。

### ✅ 阶段 25 — 改名 Kirie 壁纸（2026-11-20，在 `feat/rename-kirie` 分支上做）
用户定的：Windows 里（开始菜单、桌面快捷方式、系统"应用"列表、安装向导）显示"Kirie 壁纸"，开始菜单搜"壁纸"也能搜到；exe 和安装包用英文名；不考虑旧版和老用户的任何相关事项。设计见 `docs/superpowers/specs/2026-11-20-rename-kirie-design.md`，计划见 `docs/superpowers/plans/2026-11-20-rename-kirie.md`。
- 打包配置：`productName` 改成 `Kirie 壁纸`，加 `executableName: "Kirie"`（exe 叫 `Kirie.exe`），安装包 `Kirie-Setup-<版本>.exe`。`name`（`interactive-desktop-wallpaper`）和 `appId` 没改：数据目录 `%APPDATA%\interactive-desktop-wallpaper` 和安装目录 `%LOCALAPPDATA%\Programs\interactive-desktop-wallpaper` 都由 `name` 决定（打包后的 `package.json` 里没有 `productName`，已核实），改了没好处。
- 界面和提示：设置窗口标题 `Kirie 壁纸 - 设置`，壁纸窗口标题 `Kirie 壁纸`；标题栏左上角 "Kirie"（Saira）加小字"互动 3D 壁纸"（新类名 `.sub`，不再用英文大写样式 `.en`）；托盘提示和"关于"、出错提示框、报告失败提示框、卸载说明和确认框都换成"Kirie 壁纸"。诊断报告文件名 `Kirie-诊断报告-<时间>.txt`，第一行 `Kirie 壁纸 诊断报告`。
- 没改：GitHub 仓库名和问题反馈链接、安卓版。历史记录里的旧名字、旧文件名保留原样。
- 验证：`npm test` 535 个全过（7 个测试文件里的名字跟着改，新增"打包配置"测试 1 个），`tools/test_make_icon.py` 7 个全过；代码里搜不到旧名字。开发版实测（单独的数据目录）：两个窗口的标题是 `Kirie 壁纸 - 设置` 和 `Kirie 壁纸`，标题栏夜间、日间截图正常。打包到 `dist/test-build`：生成 `Kirie-Setup-1.4.0.exe` 和 `win-unpacked/Kirie.exe`，exe 里记的产品名是"Kirie 壁纸"，程序和安装包的图标都和手画的逐像素相同。
- 没测：真的安装（本机装着正式版，没动它），所以开始菜单、桌面快捷方式、系统"应用"列表里的名字没亲眼看到；托盘提示文字。

阶段 21–25 打包成 **v1.5.0**（2026-11-20）。v1.4.0 之后有新功能（文件找回、每首歌的封面和进度条、元素面板分页），还改了名、换了图标，所以升次版本号。按用户要求，这次不考虑旧版本和老用户：发布说明没有升级说明，也没有模拟老用户的测试。
- `package.json` 版本号改为 1.5.0（单独一个提交）。安装包第一次用新名字：`dist/Kirie-Setup-1.5.0.exe`，190,547,005 字节，SHA-256 `2d6375845da73a3d76f4fdb0f8235362b1dbd070844e6ef545a6938c8ee10e85`。发布说明在 `dist/release-notes-v1.5.0.md`。
- `npm test` 535 个全过，`tools/` 下四组 Python 测试全过；解出 `app.asar` 和源码比对，206 个文件只有 electron-builder 改写的 `package.json` 不同，git 里该打包的文件一个不少。`dist/win-unpacked` 里只有 `Kirie.exe`，`resources/models/` 里有模型和许可证。
- 跑 `dist/win-unpacked/Kirie.exe`（全新的数据目录 + 调试端口，桌面路径、"在文件夹里选中"、打开浏览器、提示框、文件对话框都换成记录或指定文件）：
  - 版本 1.5.0、安装版；窗口标题 `Kirie 壁纸 - 设置` 和 `Kirie 壁纸`，标题栏 "Kirie / 互动 3D 壁纸"；图库 2 张，默认雪山镜湖；挂上了 WorkerW（360 开着）；用自己的图片生成深度图 0.98 秒成功。
  - 文件找回（阶段 22）：图片加进「我的壁纸」，改名后触发设置窗口的 `focus`，配置里的路径换成了新名字（打包版里 koffi 读 NTFS 文件编号正常）。
  - 封面（阶段 23）：ffmpeg 做的带封面 mp3，`vinyl:resolveCover` 返回 `embedded`，图存进 `vinyl_covers/`；唱片机页有进度条。
  - 元素面板（阶段 21）：导入图片 → 摆放窗口点确认 → 元素页选中它，显示"位置 / 颜色"两个标签（图片元素本来就只有这两个）；点真实的"添加素材"按钮，缩略图正常生成。
  - 诊断报告：文件名 `Kirie-诊断报告-<时间>.txt`，第一行 `Kirie 壁纸 诊断报告`，"软件版本：1.5.0（安装版）"，"桌面层：已挂上"，UTF-8 带 BOM、CRLF，搜不到用户名；GitHub 地址 1671 字符。默认窗口没有横向滚动。日志 0 个 error / warn。
- 没测：真的安装（开始菜单、桌面快捷方式、系统"应用"列表里的名字还是没亲眼看到）；托盘菜单的真实点击；日间主题；有声音时的唱片机。
- 已发布（2026-11-20，用户确认公开）：https://github.com/ZihengMiao-Colin/interactive-desktop-wallpaper/releases/tag/v1.5.0 ，标题"Kirie 壁纸 v1.5.0"（之前几版的标题是"互动3D壁纸 v1.x"，没改），tag `v1.5.0` 指向 `fab70af`，是 Latest。附件的大小和 SHA-256 和上面一致；没登录也能打开页面和下载附件，`releases/latest` 跳到 v1.5.0。

### ✅ 阶段 26 — 解锁动画和摆放窗口的边角不再露出下面的东西（2026-11-21 ~ 22）
- 用户反馈：动画播放时边角有一点缝隙，能看到桌面。
- 原因（本机 2560×1600、150% 缩放实测）：窗口大小没问题（2561×1601，比屏幕还大 1 像素），是 Windows 11 默认给顶层窗口加的圆角和 1 像素灰色描边。Electron 的无边框窗口还带着 `WS_CAPTION`（样式 `0x14C00000`），DWM 的圆角偏好是默认值 0，所以系统照样加圆角。用纯红测试视频截屏：四个角各露出几个像素，最外一圈整行整列都不是红色。
- 修法：建窗口后、显示之前用 `DwmSetWindowAttribute` 设 `DWMWA_WINDOW_CORNER_PREFERENCE = DWMWCP_DONOTROUND` 和 `DWMWA_BORDER_COLOR = DWMWA_COLOR_NONE`（`src/win32.js` 的 `setSquareCorners`，`main.js` 通过 `createPlayerWindow` 的 `squareCorners` 传进去）。设置失败（比如 koffi 加载不了）只打警告，动画照放；Windows 10 没有这两个属性，本来也没有圆角。Electron 28 的 `roundedCorners` 选项只管 macOS，所以要自己调。
- 验证：`npm test` 536 个全过（新增 1 个：去圆角出错时照样建窗口；原来的顺序测试加上了"显示前去圆角"）。开发版实测（单独的数据目录）：走真实的导入和"预览"，圆角偏好读出来是 1，四个角和四条边全是红色，放完正常淡出、关窗口。
- 没测：真实锁屏解锁（预览用的是同一个窗口）；Windows 10；外接显示器。
- 接着查了另外两个铺满屏幕的顶层窗口（2026-11-22，把页面盖成纯红截屏，跟画面中心的颜色比）：
  - 摆放窗口：一样有问题（样式 `0x14C00000`，圆角偏好 0，四条边整行整列都不同）。`createFullScreenWindow` 加了可选的 `squareCorners`，`main.js` 的 `squareWindowCorners` 给摆放窗口和解锁动画窗口共用。改完走真实的 `vinyl:startPlacement` 打开：圆角偏好 1，四条边 0 个像素不同；关掉窗口正常取消摆放。
  - 兜底模式的壁纸窗口：本来就没有圆角，不用改。用和 `createWallpaperWindow` 一样的选项、兜底时的大小建窗口（为了截屏临时置顶）：样式 `0x14000000`（`thickFrame: false`，没有 `WS_CAPTION`），和阶段 17 记下的真实兜底窗口一样；上边 0 个像素不同，左右各 1 个、下边整行不同，正好是故意留出来的最下面 1 像素。
  - `npm test` 538 个全过（又新增 2 个：摆放窗口铺满后去圆角、去圆角出错时照样返回窗口）。改成共用函数后解锁预览复测，四条边仍是 0。
  - 没测：真的在兜底模式下跑（开发版能挂上桌面层，用的是同样选项的窗口）。

### ✅ 阶段 27 — 配置坏了不删素材、壁纸自动恢复、空闲时真正停下来（2026-12-24）
先把整个软件检查了一遍，用户从查出来的问题里选了这三类先修，其余没动。
- 配置坏了会删素材：`config.json` 变空、只有一半、全是 0 时（写到一半断电会这样），原来悄悄换成默认设置，启动清理看到"没有元素引用"，就把导入的元素和解锁动画全删了，坏掉的配置也被盖掉，没有备份。现在安全写入、留备份，两份都坏了就不清理（见 4.5）。两处清理从 `main.js` 挪进 `src/unused-files.js`，方便测试。
- 壁纸没了不恢复：资源管理器重启后壁纸窗口跟着没了，要重开软件；页面崩溃只写日志；显卡进程连崩两次后一直空白。现在自动恢复（见 4.10）。设置页原来不管换没换成都提示"壁纸已应用"，现在按 `wallpaper:apply` 的返回值提示。
- 空闲和被挡住时没停：
  - Pixi 的鼠标事件系统按屏幕刷新率一直空转。项目用不到，`setTargetElement(null)` 关掉。
  - 唱片机被挡住、锁屏时照转。加了 `setPaused`：唱片用动画的 `pause()`，波形条和唱臂靠 `paused` 类停住，音乐照放。
  - 主进程每秒发约 22 次鼠标位置、查约 60 次鼠标左键，壁纸停着也照做。现在停着时都关掉。
  - 绿幕特效：暂停期间打开它，绘制循环会空转。现在等恢复时才开始。
- 占用（2560×1600、240Hz；占单个 CPU 核的百分比，按 `QueryProcessCycleTime` 算；同一个程序里来回切，各量两遍）：

    | 情况 | 进程 | 之前 | 之后 |
    |---|---|---|---|
    | 空闲：图片壁纸，鼠标不动 | 壁纸页 | 3.4%、9.6% | 0.01% |
    | | 显卡进程 | 2.5%、5.1% | 0.1% |
    | 放着歌，被全屏程序挡住 | 壁纸页 | 21%、33% | 1.4%、1.8% |
    | | 显卡进程 | 31%、32% | 0.1%、0.2% |

- 验证：`npm test` 574 个全过（新增 36 个，新文件 `unused-files`、`wallpaper-recovery`、`vinyl-pause`、`video-overlay`）。开发版实测（单独的数据目录）：
  - 配置变成一堆空字节、备份是好的：设置和素材都在。只有一半、备份也坏：用默认设置启动，四个素材文件一个没删。
  - 页面崩溃、显卡进程崩一次和连崩两次、桌面层没了（设置窗口开着和没开都试了）：都能恢复，壁纸、视差参数、唱片机和原来一样。重建用了 1.6 秒，期间每 5 毫秒看一次所有窗口，没有盖住别的程序。退出时没有又建回来。
  - 被挡住时自动换歌、开天气、开绿幕特效、加动图、换壁纸：都没有东西动起来，放开后全部恢复。锁屏解锁、点桌面上的唱片机、摆放窗口里拖动都正常。
  - 下雪 + 绿幕 + 动图 + 唱片机一起开，新旧代码都是 240 帧左右，没有变慢。
- 上面的锁屏、被全屏程序挡住、桌面层没了、点击桌面都是模拟的（发事件、替换 `getWin32()` 的返回值），没有真的锁屏、开全屏程序。没测：真的重启资源管理器（见 §8 第 36 项）、真的断电。

阶段 26、27 打包成 **v1.5.1**（2026-12-24）。只有修复，没有新功能，所以只升最后一位。
- `package.json` 版本号改为 1.5.1（单独一个提交）。安装包 `dist/Kirie-Setup-1.5.1.exe`，190,550,089 字节，SHA-256 `90443dd9299560d78316d6795a41885464714b0fd6b8ed2344a09ce3f474d65e`。发布说明在 `dist/release-notes-v1.5.1.md`，这次写上了安装包的 SHA-256。
- `npm test` 574 个全过，`tools/` 下四组 Python 测试全过；解出 `app.asar` 和源码比对，208 个文件只有 electron-builder 改写的 `package.json` 不同，该打包的文件一个不少。再把安装包里的 `app-64.7z` 拆出来解开，105 个文件和 `dist/win-unpacked` 逐个一致。安装脚本和打包配置从 v1.5.0 到现在只改了版本号。
- 跑 `dist/win-unpacked/Kirie.exe`（每组测试一个全新的数据目录 + 调试端口；360 开着，每次都挂上了 WorkerW；桌面路径、打开浏览器、提示框、文件对话框都换成记录或指定文件）：
  - 新用户流程（设置页里用鼠标事件真点）：版本 1.5.1、安装版；七个页面没有横向滚动和裂图；导入自己的图片 → 裁剪 → 生成深度图（约 0.95 秒）→ 应用；图片改名后自动找回；视频壁纸；歌曲自带的封面，第一次加歌自动放，暂停、接着放；导入图片元素 → 点素材 → 摆放 → 出现在壁纸上；诊断报告写着"1.5.1（安装版）""已挂上"，搜不到用户名；已经开着时再开一次，第二个 0.3 秒退出，设置窗口弹出来。日志 0 个 error / warn。
  - 去圆角（阶段 26）：摆放窗口和解锁动画窗口的圆角偏好都是 1；预览解锁动画时读屏幕上四个角、四条边共 40 个点，都是视频的颜色。
  - 阶段 27：开发版做过的那几组（两种配置损坏、页面和显卡进程崩溃、桌面层没了、锁屏解锁、被挡住时改各种设置、点桌面上的唱片机、摆放窗口拖动、退出）在打包版上重做一遍，都通过。重建壁纸窗口 1.56 秒，没有盖住别的程序。
- 和真的 v1.5.0 安装版比 CPU 占用（同时跑，各用单独的数据目录；软件所有进程加起来，占单个 CPU 核的百分比，按 `QueryProcessCycleTime` 算，每种情况量两遍；音量 0）：

    | 情况 | v1.5.0 | v1.5.1 |
    |---|---|---|
    | 空闲：图片壁纸，鼠标不动 | 11.9%、12.5% | 1.0%、0.7%（剩下的主要是主进程读鼠标位置） |
    | 放着歌，被全屏程序挡住 | 50.9%、50.7% | 1.0%、1.9% |

- 安装向导：打开到第一页（"Kirie 壁纸 安装"，版本 1.5.1）就取消，正常退出。
- 没测：走完安装（本机装着 v1.5.0，装了会替换掉；安装脚本和 v1.5.0 一样）。
- 已发布（2026-12-24，用户事先说了测试没问题就直接传）：https://github.com/ZihengMiao-Colin/interactive-desktop-wallpaper/releases/tag/v1.5.1 ，标题"Kirie 壁纸 v1.5.1"，tag `v1.5.1` 指向 `cb2eb34`，是 Latest。附件的大小和 SHA-256 和上面一致；没登录也能打开页面和下载附件，`releases/latest` 跳到 v1.5.1。123 云盘和夸克网盘上的安装包由用户自己更新。

### ✅ 阶段 5 — 收尾（2026-11-10）
- [x] 删掉 `生成深度图.bat`：应用自己能生成深度图，它还在选早就没有的 base / large 模型。
- [x] `requirements.txt` 改成 venv 实际装的 onnxruntime / numpy / pillow，版本锁定成和 venv 一样（`pip install --dry-run --no-index -r requirements.txt` 核对过）。第一行的 `# -*- coding: utf-8 -*-` 不能删：中文 Windows 上 pip 默认按 GBK 读这个文件，读到中文注释会报 `UnicodeDecodeError`（原来的文件也有这个问题）。ffmpeg 和 `export_onnx.py` 要的 torch 写在注释里。
- [x] 补 `LICENSE`（MIT，和 `package.json` 一致）。README 加了"许可"一节：默认壁纸、视频素材、字体、深度模型不在 MIT 范围内。

### ✅ 阶段 6 — v1 打包（2026-10-27 完成）
发布前检查：`npm test` 121 个全过，三组 Python 测试全过；用全新数据目录启动（模拟新用户）、打开设置窗口切完六个页面、正常退出，都没有报错，也没有残留 PowerShell 进程。功能上可以定为 v1，但当时的打包配置打不出能用的程序，于是做了下面这些。

打包阻断项：
- [x] `build.files` 补齐 `ui/`、`settings/`、`shared/`；只出 NSIS 安装包（portable 每次启动解压到临时目录，开机自启路径会变）。onnxruntime-node 只带 win32/x64，去掉用不到的 DirectML.dll / dxcompiler.dll（只用 CPU，实测去掉照常推理），省 36MB。
- [x] 深度图改用 `onnxruntime-node`，去掉 Python（`src/depth/`）：
  - 预处理和后处理从 `generate_depth_map.py` 移植，缩放照搬 Pillow 的 bicubic 算法。图片由设置窗口的 preload 用 Chromium 解码（不做色彩管理，和 Pillow 读到的一样；按 EXIF 方向摆正，和壁纸显示一致，原来 Python 版不管 EXIF）。
  - 实测 3 张图（1920 图、7952×5304 大图、PNG）开发版和安装版的结果和 Python 版**逐像素一致**，耗时 0.7~2.5 秒（大图多花在把像素传给主进程上）。webp、路径带 `#` 也测过。
  - 推理放在 Electron 的 `utilityProcess` 子进程里，不放 worker 线程：原生代码出问题时只会让子进程退出。实际遇到过：`onnxruntime.dll` 缺失时，加载器会找到 Windows 11 自带的 `C:\Windows\System32\onnxruntime.dll`（1.17），推理时原生中止，在 worker 线程里会把整个壁纸程序带崩。现在实测藏掉 dll 只会提示"生成失败"，壁纸照常运行。
- [x] 素材（`overlay/`、`elements/` 里运行时用到的、`wallpapers/`）和模型放进 `extraResources`，主进程用 `ASSET_DIR` / `MODEL_DIR`（打包后是 `process.resourcesPath`）。`renderer/video-overlay.js` 原来写死了 `overlay/xxx.mp4` 相对路径，打包后指到 asar 里，改成从主进程取预设（`Host.getOverlayPresets`）。
- [x] 配置里的绝对路径：`migrateLegacyImagePath` 会把"另一份图库里的同一张"换成当前图库的（那份图库还在时看它的 `manifest.json`，删了就按 `wallpapers` 目录名和文件名认），开发版和安装版来回切都能对上。用户自己 `wallpapers` 文件夹里的同名图片不受影响。

发布前顺手修：
- [x] 单实例锁：拿不到锁就不注册启动流程（实测第二个实例 0.4 秒退出，不建窗口、不注入桌面）。
- [x] 全屏应用退出、唤醒、解锁时统一走 `resumeWallpaper()`：全屏应用还开着、或正在摆放元素时不恢复渲染。
- [x] 开机自启：开发时带上项目目录（原来开机会打开 Electron 的默认页），查询和设置用同一组参数。
- [x] 日志：`electron-log` 写到数据目录的 `logs/main.log`，包括各窗口的控制台输出。删掉没用的 `electron-store`。
- [x] 新用户第一次启动默认用图库第一张（当时是湖光山色，2026-11-13 起是雪山镜湖），不再是 1366×768 的 `background.png`。
- [x] 自定义视频的 file URL 改用 `Host.fileUrl`（路径带 `#` 也能打开）。
- [x] `author` 改为 ZihengMiao；`dist/` 旧构建已清掉。

安装版实测（复制一份真实配置到单独的数据目录，用 `--user-data-dir` 启动，不动真实配置）：
- 静默安装 166 个文件，装在 `%LOCALAPPDATA%\Programs\interactive-desktop-wallpaper`，桌面和开始菜单都有快捷方式，"应用和功能"里能看到。覆盖安装（升级）也正常。
- 当前壁纸路径从开发目录换成安装目录的同一张；注入桌面成功；生成深度图和 Python 版逐像素一致；视频特效从 `resources/overlay` 播放并能循环；默认元素（爆炸）从 `resources/elements` 加载播放；设置页 21 张来自 `resources` 的缩略图都加载成功；防多开、正常退出都没问题。
- 没测：开机自启开关（会写注册表 Run 项）、托盘图标的显示和菜单（要人工看）、真实鼠标点桌面。

打包环境的坑（换电脑打包时会再遇到）：
- electron-builder 解压 `winCodeSign` 时要建 macOS 的符号链接，普通权限会失败。解决：手动把缓存里的 7z 解压到 `%LOCALAPPDATA%\electron-builder\Cache\winCodeSign\winCodeSign-2.6.0`，跳过 `darwin` 目录（或者打开 Windows 开发者模式）。
- 在受限的 shell 里下载的 nsis / nsis-resources 改名失败（"cannot move the file to a different disk drive"），手动把临时目录改成 `nsis-3.0.4.1`、`nsis-resources-3.4.1`。
- 在 Git Bash 里给安装程序传 `/D=路径` 时反斜杠会被吃掉，会装到一个奇怪的相对路径；用 PowerShell 的 `Start-Process` 传参。

发布到 GitHub Releases（v1.0.0，2026-10-27）：
- 地址：https://github.com/ZihengMiao-Colin/interactive-desktop-wallpaper/releases/tag/v1.0.0 。tag `v1.0.0` 指向 `c0b2be4`，附件 `Interactive3DWallpaper-Setup-1.0.0.exe`（和本地测试过的安装包 SHA-256 一致）。
- 原来的文件名 `互动3D壁纸 Setup 1.0.0.exe` 带中文和空格，GitHub 会把这些字符替换掉，v1.0.0 是手动复制改名后上传的。之后在 `nsis.artifactName` 里把文件名设成 `Interactive3DWallpaper-Setup-${version}.${ext}`，打包直接出英文名。装好后的程序名仍是 `productName`（互动3D壁纸）。
- 只传 exe。`latest.yml`、`.blockmap` 是给自动更新用的，应用没有自动更新，不传。
- 发布说明（中文在前、英文在后）写了功能、安装方法、SmartScreen 提示的处理（"更多信息"→"仍要运行"）和系统要求。系统要求是 Windows 10 / 11 x64，因为 Electron 28 不支持 Win7/8，onnxruntime 也只带了 x64。
- `gh` 用 ZihengMiao-Colin 账号登录（`gh auth login`，凭据存在系统钥匙串里）。

以后发版的步骤：
1. 改 `package.json` 的 `version`，跑 `npm test`，然后 `npm run build`。
2. 确认安装包是最新代码：`node node_modules/@electron/asar/bin/asar.js extract dist/win-unpacked/resources/app.asar <临时目录>`，解出来和源码逐个比对（`diff --strip-trailing-cr`）。打包后又改过代码就重新打。安装包本身也可以核对：electron-builder 把 `app-64.7z` 原样放在安装包里，按 7z 文件头（`37 7A BC AF 27 1C`）找到、截出来，用 `node_modules/7zip-bin/win/x64/7za.exe` 解开，和 `dist/win-unpacked` 逐个比对。
3. 改 `docs/install/install-guide.html` 里的版本号和 SHA-256，重新导出 PDF（保持 4 页）；提交并推送。123 云盘和夸克网盘上的安装包由用户自己传。
4. 先建草稿：`gh release create v<版本> dist/Kirie-Setup-<版本>.exe --draft --target <提交的完整 SHA> --title "Kirie 壁纸 v<版本>" --notes-file <说明文件>`。草稿只有自己看得到。用 `gh release view v<版本> --json assets` 核对附件的大小和 SHA-256，发布说明（中英两份）给用户确认。
5. 正式公开：`gh release edit v<版本> --draft=false --latest`。草稿阶段 tag 还不存在，公开时 GitHub 才创建；之后 `git fetch --tags` 同步到本地。

公开分发相关（v1.0.0 已公开，下面几条仍然成立）：
- 默认壁纸授权（2026-11-12 逐张核对了作品页，对照的是两家 2026-10-20 版条款）：原来 9 张来自 Pixabay、8 张来自 Pexels。两家条款都禁止把图片"原样"当壁纸分发（只缩放、裁剪、调色也算原样），Pexels 许可页还写明不能在其他壁纸平台上再分发，所以带在安装包和仓库里发出去不合规，不算灰色地带。2026-11-13 删掉了其余 15 张（阶段 18），只留下 CC0 的 2 张：
  - `milky-way`（Pixabay 2695569）：2017-08-30 发布。Pixabay 条款第 4 条规定 2019-01-09 之前发布的作品是 CC0。
  - `snowy-peaks-lake`（Pexels 459225）：Pexels 上叫 Pixabay 的账号 2017 年上传，页面数据里 license 是 CC0，但页面上只显示 Free。
  - 删掉的 15 张（Pixabay 8 张是 2020–2025 年发布的，Pexels 7 张用的是 Pexels 许可）还在 git 历史里；v1.3.1 及更早的安装包 2026-11-19 已撤下。
- 视频素材（`overlay/` 8 个、`elements/` 2 个）没有记录来源，2026-11-13 全部删掉了（阶段 18），git 历史里还有（v1.3.1 及更早的安装包 2026-11-19 已撤下）。以后再加视频，要记下下载网址，并确认许可证允许随软件分发。删之前查到的情况（用户记得可能来自 wallhaven 或 Mixkit）：
  - wallhaven 只有静态图片，没有视频。它的图是用户上传的，网站自己说版权归原作者。
  - Mixkit 的 Stock Video Free License 允许下载、修改、分发，不要求署名；限制写在它的 User Terms 里（不能不加改动就出售、不能拿去做图库或同类服务）。能确认是 Mixkit 免费视频的，可以随软件分发。
  - 文件元数据里没有能证明来自 Mixkit 的信息。`snow2`、`snow3` 是 Vimeo 转码的（Vimeo Artax），可能来自 Pexels 或 Pixabay（这两家的视频以前放在 Vimeo 上），那样就和删掉的图片是同一个问题。`old1`、`old3`、`rain2`、`bomb2` 是 2560×1440、用 ffmpeg 5.1 重新编码过的，不像 Mixkit 的原始文件。
- 没有代码签名，别人运行会看到 SmartScreen 提示。
- Electron 28 已停止安全更新。只加载本地页面，风险低，v1 可以不动。
- ~~`package.json` 写了 `"license": "MIT"`，但仓库里没有 `LICENSE` 文件~~ ✅ 2026-11-10 补上了，README 写明了哪些不在 MIT 范围内。
- ~~安装包带的 Depth Anything V2 Small 模型是 Apache-2.0，转发时要附上它的许可证文本，安装包里现在没有~~ ✅ 2026-11-19 从 v1.4.0 起放在 `resources/models/LICENSE-depth-anything-v2-small.txt`（源文件 `licenses/depth-anything-v2-small.txt`）。v1.3.1 及更早的安装包里没有。
- ~~唱片机封面 `coverPath` 指向 `default wallpaper/`（已加进 `.gitignore`）里的一张图，删这个目录前先换封面。~~ 2026-11-20 起没有整台唱片机共用的封面了（阶段 23），`coverPath` 读配置时去掉。

---

## 10. 已确认的决定（2026-10-25）

| 问题 | 结论 |
|---|---|
| `elements/` 爆炸视频用途 | 做成用户可以单独加到壁纸上的自定义元素 |
| 自用还是分发 | 目前自己开发；2026-10-27 起现有功能定为 v1 并打包（深度图改 onnxruntime-node、fp32 模型、只出 NSIS 安装包），同日 v1.0.0 公开发布到 GitHub Releases |
| Android 版 | 单独的仓库 [interactive-phone-wallpaper](https://github.com/ZihengMiao-Colin/interactive-phone-wallpaper)，2026-10-29 做到 1.1.0（见"当前范围"） |
| 视频素材进 git | 进 |
| 视频元素默认播放方式 | 一次性素材间隔播放（播完等 10±3 秒），其余循环 |
| 同时放多个元素 | 可以，同一素材也可以放多份 |
| 深度遮挡 | 要做（已完成） |
| 自定义元素格式 | 图片、GIF、视频等；流程"添加 → 元素栏 → 点击 → 拖拽 → 确认" |
| 以后扩展 | 变色、移动、旋转、变形，这一版只做基础功能 |
