/**
 * ============================================================================
 * main.js — Electron 主进程入口
 * ============================================================================
 *
 * 职责：
 *   1. 创建无边框、透明的 BrowserWindow 并注入到桌面 WorkerW 层
 *   2. 管理系统托盘图标和菜单
 *   3. 监听全屏应用状态，控制渲染暂停/恢复
 *   4. 通过 IPC 与渲染进程通信（图片上传、参数配置、深度图缓存）
 *   5. 管理开机自启
 *
 * 启动流程（拿到单实例锁之后）：
 *   app.whenReady() → startApp()
 *     → 初始化 AppStore（config.json 和深度图缓存）
 *     → 注册 IPC 处理器
 *     → 创建壁纸窗口 → 注入 WorkerW 层
 *     → 创建系统托盘
 *     → 启动全屏检测轮询
 *     → 打开设置窗口（开机自启带 --autostart，不打开）
 * ============================================================================
 */

const {
    app,
    BrowserWindow,
    Tray,
    Menu,
    ipcMain,
    dialog,
    globalShortcut,
    nativeImage,
    nativeTheme,
    powerMonitor,
    screen,
    shell,
} = require('electron');

const path = require('path');
const fs = require('fs');
const os = require('os');

// ---- 日志：主进程和各窗口的控制台输出都写进 userData/logs/main.log（打包后没有控制台可看） ----
// 窗口的控制台输出用自己的 watchRendererConsole 记（错误带文件名和行号），不用 electron-log 的 spyRendererConsole
const log = require('electron-log/main');
const { watchProcessCrashes, watchWindowHealth, watchRendererConsole } = require('./src/diagnostics/crash-log');
log.initialize({ preload: false });
Object.assign(console, log.functions);
watchRendererConsole({ app, logger: log });

// ---- 主进程出错时弹中文提示框（替换 electron-log 默认的英文框），可以直接生成诊断报告 ----
// 尽早接上，启动早期的异常也能接住。生成报告、退出用到的函数在后面定义，弹框要等 app ready，那时都已经有了。
// Promise 没处理的 rejection 只记日志不弹框（和 electron-log 原来的规则一样）
const { createErrorPrompt } = require('./src/diagnostics/error-prompt');
const errorPrompt = createErrorPrompt({
    showDialog: async (options) => {
        await app.whenReady();
        return dialog.showMessageBox(options);
    },
    onReport: () => generateReportWithNotice(),
    onQuit: () => cleanupAndQuit(),
});
log.errorHandler.startCatching({
    showDialog: false,
    onError: ({ error, errorName }) => {
        if (errorName !== 'Unhandled rejection') errorPrompt.notify(error);
    },
});

// ---- 自定义模块 ----
const { injectToWallpaperLayer, showBehindOtherWindows, describeWallpaperWindow, toHwndNumber, isDesktopReady } = require('./src/wallpaper-native');
const { WallpaperRecovery } = require('./src/wallpaper-recovery');
const { createDiagnostics } = require('./src/diagnostics');
const { collectDiagnostics, windowsName } = require('./src/diagnostics/collect');
const { createTray, updateTrayMenu } = require('./src/tray-manager');
const { FullscreenDetector } = require('./src/fullscreen-detector');
const { DesktopClickWatcher } = require('./src/desktop-click-watcher');
const { AppStore } = require('./src/store');
const { registerElementsIpc } = require('./src/elements/ipc');
const { PlacementController } = require('./src/elements/placement-controller');
const { createFullScreenWindow } = require('./src/elements/placement-window');
const { upsertInstance, hasClickTriggers } = require('./shared/elements-model');
const {
    isClickable: isVinylClickable, normalizeLayout: normalizeVinylLayout,
    cleanProgress: cleanVinylProgress, cleanSeek: cleanVinylSeek,
} = require('./shared/vinyl-player');
const { CoverResolver } = require('./src/audio-cover');
const { migrateLegacySticker } = require('./src/elements/migrate');
const { cleanupUnusedFiles } = require('./src/unused-files');
const { UnlockAnimationController } = require('./src/unlock-animation/controller');
const { createPlayerWindow, refitPlayerWindow } = require('./src/unlock-animation/player-window');
const { resolvePlayback } = require('./src/unlock-animation/files');
const { registerUnlockIpc } = require('./src/unlock-animation/ipc');
const { getWin32 } = require('./src/win32');
const { loadGallery, findGalleryEntry, migrateLegacyImagePath } = require('./src/gallery');
const { cleanupRemovedBuiltins } = require('./src/removed-assets');
const myWallpapers = require('./shared/my-wallpapers');
const { nextWallpaperSignal } = require('./shared/frame-pacing');
const { findDepthModel, generateDepthPng } = require('./src/depth/generator');
const { DEFAULT_BLUR } = require('./src/depth/processing');
const { findUninstaller, launchUninstaller } = require('./src/uninstaller');
const { createFileTracking } = require('./src/file-tracking');
const { isLocalDrivePath } = require('./src/file-tracking/file-id');
const { IMAGE_EXTENSIONS: TRACKED_IMAGE_EXTENSIONS, VIDEO_EXTENSIONS: TRACKED_VIDEO_EXTENSIONS, AUDIO_EXTENSIONS } = require('./src/file-tracking/paths');

// ==================== 资源位置 ====================

/**
 * 自带素材（elements/、wallpapers/；overlay/ 现在没有视频）所在目录：
 * 打包后在安装目录的 resources/ 下（asar 外面，视频才能正常拖进度、循环），开发时就是项目目录。
 */
const ASSET_DIR = app.isPackaged ? process.resourcesPath : __dirname;

/** 深度模型所在目录：打包后是 resources/models/，开发时是项目根目录（*.onnx 不进 git） */
const MODEL_DIR = app.isPackaged ? path.join(process.resourcesPath, 'models') : __dirname;

// ==================== 全局状态 ====================

/** 壁纸窗口引用 */
let wallpaperWindow = null;

/** 设置窗口引用 */
let settingsWindow = null;

/** 壁纸窗口挂到桌面层了没有。没挂上（兜底模式）时它是普通顶层窗口 */
let onDesktopLayer = false;

/** 注入有结果了没有（诊断报告里区分"没挂上"和"还在挂"） */
let injectionDone = false;

/** 同一个结果，注入结束才完成：设置窗口打开时注入可能还没结束。每次建壁纸窗口都换新的 */
let desktopLayerResult = null;

/** 系统托盘引用 */
let tray = null;

/** 全屏检测器 */
let fullscreenDetector = null;

/** 桌面点击检测（有"点击播放"的元素时才开启） */
let desktopClickWatcher = null;

/** 数据持久化 */
let store = null;

/** 唱片机每首歌的封面（自选图 → 文件自带 → 同名图片），读出来的自带封面缓存在 userData/vinyl_covers */
let coverResolver = null;

/** 渲染是否活跃 */
let isRenderingActive = true;

/** 自定义元素摆放模式会话 */
let placement = null;

/** 默认壁纸图库（项目 wallpapers/ 目录），启动时读取 */
let gallery = [];

/** 导入的文件被挪走、改名后自动接上（src/file-tracking），启动时创建 */
let fileTracking = null;

/**
 * 主动要求壁纸窗口重绘一次。
 *
 * 窗口注入到 WorkerW 之后，Chromium 的合成器需要一次 resize/重绘
 * 才会把画面提交到"刚变成子窗口"的 HWND 上；否则要等桌面下次重绘
 * （比如点一下"显示桌面"）壁纸才出现。
 *
 * @param {BrowserWindow} win
 * @param {number} width
 * @param {number} height
 */
function nudgeWallpaperRepaint(win, width, height) {
    if (!win || win.isDestroyed()) return;

    try {
        // 尺寸没变也会走一遍 Chromium 的 resize → 重绘流程
        win.setBounds({ x: 0, y: 0, width, height });
        win.webContents.invalidate();
        win.showInactive();
    } catch (_) {
        // 窗口正在销毁时忽略
    }
}

/** 是否为开发模式 */
const isDev = process.argv.includes('--dev');

/** 开机自启时带上这个参数：只显示壁纸，不弹设置窗口（用户自己打开程序时才弹） */
const AUTOSTART_ARG = '--autostart';
const launchedAtLogin = process.argv.includes(AUTOSTART_ARG);

// ==================== 壁纸窗口创建 ====================

/**
 * 创建壁纸 BrowserWindow。
 *
 * 关键配置：
 *   - type: 'toolbar' → 在 Windows 上使窗口行为类似桌面组件
 *   - transparent: true → 透明背景（让桌面图标可见）
 *   - skipTaskbar: true → 不在任务栏显示
 *   - focusable: false → 不接受焦点（点击穿透到桌面图标）
 *   - alwaysOnTop: false → 不置顶（在 WorkerW 层之后处理层级）
 *   - frame: false → 无边框
 */
function createWallpaperWindow() {
    // 壁纸要铺满整个屏幕（含任务栏所在的区域），所以取 bounds 而不是 workAreaSize
    const { width, height } = screen.getPrimaryDisplay().bounds;

    // 窗口没了会重建（见 wallpaperRecovery），挂到桌面层的结果每次重新算
    onDesktopLayer = false;
    injectionDone = false;
    let reportDesktopLayer;
    desktopLayerResult = new Promise((resolve) => { reportDesktopLayer = resolve; });

    // 下面的回调里都用 win：等到它们执行时，wallpaperWindow 可能已经是重建的另一个窗口了
    const win = new BrowserWindow({
        width: width,
        height: height,
        x: 0,
        y: 0,
        type: 'toolbar',
        transparent: true,
        frame: false,
        skipTaskbar: true,
        focusable: false,
        alwaysOnTop: false,
        hasShadow: false,
        thickFrame: false,
        resizable: false,
        minimizable: false,
        maximizable: false,
        fullscreenable: false,
        show: false,                 // 先隐藏，注入 WorkerW 后再显示
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,   // 安全：隔离渲染进程
            nodeIntegration: false,   // 安全：禁止渲染进程访问 Node.js
            sandbox: false,           // 需要 preload 访问 Node API
            webgl: true,              // Pixi.js 需要 WebGL
            webSecurity: false,       // 允许直接播放本地视频/音频与纹理
            offscreen: false,
        },
    });

    wallpaperWindow = win;

    // 加载壁纸页面
    win.loadFile('index.html');

    // 隐藏右键菜单（壁纸不需要）
    win.hookWindowMessage(0x0112, () => {
        win.setEnabled(false);
        win.setEnabled(true);
    });

    // 窗口准备好后注入 WorkerW 层
    win.once('ready-to-show', () => {
        // 读取缓存的配置发送给渲染进程
        const cachedConfig = store.getConfig();
        win.webContents.send('config:load', cachedConfig);

        // 启动全局鼠标位置轮询（WorkerW 层收不到 mousemove 事件）
        startMousePolling(win);

        // 注入到桌面 WorkerW 层（壁纸核心步骤）——异步执行，不阻塞主进程。
        //
        // 注入完成前不显示窗口：这段时间它还是个普通顶层窗口，
        // 显示出来会盖住用户所有程序（表现："启动后壁纸把整个屏幕都盖住了"）。
        // 等注入有结果再决定怎么显示。
        const hwnd = win.getNativeWindowHandle();
        injectToWallpaperLayer(hwnd).then((injected) => {
            if (win.isDestroyed()) return;

            onDesktopLayer = injected;
            injectionDone = true;
            reportDesktopLayer(injected);

            if (injected) {
                console.log('[Main] WorkerW injected, window mounted as desktop wallpaper layer');

                win.show();

                // 挂载后立刻催一次重绘，并在 1.5s / 4s 后各补一次，
                // 防止首次合成没跟上导致壁纸"消失"
                nudgeWallpaperRepaint(win, width, height);
                setTimeout(() => nudgeWallpaperRepaint(win, width, height), 1500);
                setTimeout(() => nudgeWallpaperRepaint(win, width, height), 4000);
                return;
            }

            console.warn('[Main] WorkerW injection failed, using fallback mode');
            showBehindOtherWindows(win, screen.getPrimaryDisplay().bounds);
        });

        // 开发模式下打开 DevTools
        if (isDev) {
            win.webContents.openDevTools({ mode: 'detach' });
        }
    });

    // 窗口关闭事件。退出软件时 wallpaperRecovery 已经停了，其他时候窗口没了都要重建
    win.on('closed', () => {
        stopMousePolling();
        wallpaperWindow = null;
        wallpaperRecovery.windowClosed();
    });
    watchWindowHealth(win, '壁纸窗口', log);

    return win;
}

/** 资源管理器重启、页面或显卡进程崩溃后，自动把壁纸弄回来 */
const wallpaperRecovery = new WallpaperRecovery({
    getWindow: () => (wallpaperWindow && !wallpaperWindow.isDestroyed() ? wallpaperWindow : null),
    createWindow: createWallpaperWindow,
    isDesktopReady,
    logger: log,
});

// ==================== 全局鼠标位置轮询 ====================

/** 鼠标轮询定时器 */
let mousePollTimer = null;

/** 上一次推送的鼠标坐标（用于去重，鼠标不动就不发 IPC） */
let lastMouseX = null;
let lastMouseY = null;

/**
 * 启动全局鼠标位置轮询。
 *
 * 由于 WorkerW 壁纸层在桌面图标后面，window 的 mousemove 事件无法触发。
 * 因此通过主进程轮询 screen.getCursorScreenPoint() 获取全局鼠标坐标，
 * 并通过 IPC 发送给渲染进程。
 *
 * 做了两处省电处理：
 *   - 坐标没变化时不发送（鼠标静止时几乎零开销）
 *   - 只监控主显示器范围内的坐标
 *
 * @param {BrowserWindow} win - 壁纸窗口
 */
function startMousePolling(win) {
    const POLL_INTERVAL = 1000 / 30; // 30fps，足够流畅且不过度消耗 CPU

    // 可能已经在跑（壁纸页重新加载、暂停后恢复都会走到这里），先停掉旧的
    stopMousePolling();

    mousePollTimer = setInterval(() => {
        if (win && !win.isDestroyed()) {
            try {
                const point = screen.getCursorScreenPoint();
                const primaryDisplay = screen.getPrimaryDisplay();
                const { x: screenX, y: screenY, width: screenW, height: screenH } = primaryDisplay.bounds;

                // 仅当鼠标在主显示器上时才发送（多显示器场景的简单处理）
                if (point.x >= screenX && point.x <= screenX + screenW &&
                    point.y >= screenY && point.y <= screenY + screenH) {
                    // 坐标没变就不发，避免鼠标静止时白白唤醒渲染进程
                    if (point.x === lastMouseX && point.y === lastMouseY) return;
                    lastMouseX = point.x;
                    lastMouseY = point.y;

                    win.webContents.send('mouse:move', {
                        x: point.x - screenX,  // 转为相对于主显示器的坐标
                        y: point.y - screenY,
                    });
                }
            } catch (_) {
                // 窗口销毁时可能抛出异常，忽略
            }
        }
    }, POLL_INTERVAL);
}

/** 停止鼠标位置轮询 */
function stopMousePolling() {
    if (mousePollTimer) {
        clearInterval(mousePollTimer);
        mousePollTimer = null;
    }
    lastMouseX = null;
    lastMouseY = null;
}

// ==================== 设置窗口创建 ====================

/** 设置窗口标题栏的颜色（和 ui/tokens.css 的 --ink / --text-2 / --bg 一致），按当前是深色还是浅色取 */
function settingsChromeColors() {
    return nativeTheme.shouldUseDarkColors
        ? { color: '#141516', symbolColor: '#b1b1b1', background: '#0f0f10' }
        : { color: '#eef0f1', symbolColor: '#626262', background: '#f5f5f5' };
}

/**
 * 界面主题：写进 nativeTheme.themeSource，设置页的 prefers-color-scheme 跟着变（ui/tokens.css）。
 * 系统按钮叠在页面标题栏上，颜色要跟着改；跟随系统时系统切换深浅色也会走到 nativeTheme 的 updated。
 * @param {'dark'|'light'|'system'} theme
 */
function applyTheme(theme) {
    nativeTheme.themeSource = theme;
}

function updateSettingsChrome() {
    if (!settingsWindow || settingsWindow.isDestroyed()) return;
    const { color, symbolColor, background } = settingsChromeColors();
    settingsWindow.setTitleBarOverlay({ color, symbolColor, height: 36 });
    settingsWindow.setBackgroundColor(background);
}

/**
 * 创建设置窗口（用户更换壁纸、调整参数时使用）。
 */
function createSettingsWindow() {
    if (settingsWindow) {
        // 最小化在任务栏里时 focus() 不会把它还原出来
        if (settingsWindow.isMinimized()) settingsWindow.restore();
        settingsWindow.show();
        settingsWindow.focus();
        return settingsWindow;
    }

    const chrome = settingsChromeColors();
    settingsWindow = new BrowserWindow({
        width: 960,
        height: 660,
        minWidth: 820,
        minHeight: 560,
        resizable: true,
        title: 'Kirie 壁纸 - 设置',
        // 任务栏图标（安装版的 exe 自带图标，开发时不设就是 Electron 的图标）。
        // 用 .ico：Windows 按屏幕缩放从里面挑合适尺寸的那张（tools/make_icon.py 生成）
        icon: path.join(__dirname, 'assets', 'icon.ico'),
        autoHideMenuBar: true,
        // 页面自己画标题栏，系统的最小化 / 最大化 / 关闭按钮叠在右上角，颜色跟着界面主题
        titleBarStyle: 'hidden',
        titleBarOverlay: { color: chrome.color, symbolColor: chrome.symbolColor, height: 36 },
        backgroundColor: chrome.background,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: false,
            webSecurity: false,
        },
    });

    settingsWindow.loadFile('settings.html');

    // 用户可能在软件开着的时候整理了文件夹：切回设置窗口时检查一遍导入的文件
    settingsWindow.on('focus', () => {
        if (fileTracking) fileTracking.scan();
    });

    settingsWindow.on('closed', () => {
        settingsWindow = null;
    });
    watchWindowHealth(settingsWindow, '设置窗口', log);

    return settingsWindow;
}

// ==================== 配置广播 ====================

/** 把最新配置推送给壁纸窗口和设置窗口 */
function broadcastConfig() {
    const config = store.getConfig();
    for (const win of [wallpaperWindow, settingsWindow]) {
        if (win && !win.isDestroyed()) win.webContents.send('config:load', config);
    }
    syncDesktopClickWatcher(config);
    // 新导入的文件过一会儿记下编号，之后被挪走也能找回
    if (fileTracking) fileTracking.noteConfigChanged();
}

// ==================== 桌面点击 ====================

/** 按配置开关桌面点击检测：有显示中的"点击播放"元素，或者唱片机里有音乐（点它播放 / 暂停）才开；壁纸停着时不开 */
function syncDesktopClickWatcher(config) {
    if (!desktopClickWatcher) {
        desktopClickWatcher = new DesktopClickWatcher({ onClick: forwardDesktopClick });
    }
    desktopClickWatcher.setEnabled(!isWallpaperPaused()
        && (hasClickTriggers(config.customElements) || isVinylClickable(config.vinyl)));
}

/** 桌面被单击：把鼠标位置（相对主显示器）发给壁纸窗口；壁纸暂停或正在摆放元素时忽略 */
function forwardDesktopClick() {
    if (!isRenderingActive || (placement && placement.active)) return;
    if (!wallpaperWindow || wallpaperWindow.isDestroyed()) return;
    const point = screen.getCursorScreenPoint();
    const { x, y, width, height } = screen.getPrimaryDisplay().bounds;
    if (point.x < x || point.x > x + width || point.y < y || point.y > y + height) return;
    wallpaperWindow.webContents.send('desktop:click', { x: point.x - x, y: point.y - y });
}

/**
 * 去掉 Windows 11 给无边框窗口加的圆角和 1 像素描边。铺满屏幕的置顶窗口（摆放、解锁动画）要用，
 * 否则四个角和一圈边缘会露出下面的东西。壁纸窗口用了 thickFrame: false，本来就没有圆角。
 */
function squareWindowCorners(win) {
    getWin32().setSquareCorners(toHwndNumber(win.getNativeWindowHandle()));
}

// ==================== 自定义元素摆放窗口 ====================

/**
 * 创建全屏置顶的摆放窗口，加载壁纸页面的编辑模式。
 * 打开期间暂停真实壁纸的渲染，避免同时跑两个 WebGL 场景。
 */
function createPlacementWindow() {
    const win = createFullScreenWindow(BrowserWindow, screen.getPrimaryDisplay().bounds, {
        frame: false,
        resizable: false,
        movable: false,
        minimizable: false,
        maximizable: false,
        fullscreenable: false,
        skipTaskbar: true,
        focusable: true,
        show: false,
        backgroundColor: '#000000',
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: false,
            webgl: true,
            webSecurity: false,
        },
    }, { squareCorners: squareWindowCorners });
    win.setAlwaysOnTop(true, 'screen-saver');
    win.loadFile('index.html', { query: { mode: 'edit' } });
    win.once('ready-to-show', () => {
        win.show();
        win.focus();
    });
    // 主进程兜底：渲染进程出问题时 Esc 仍然能退出摆放模式
    win.webContents.on('before-input-event', (_event, input) => {
        if (input.type === 'keyDown' && input.key === 'Escape') placement.cancel();
    });
    if (isDev) win.webContents.openDevTools({ mode: 'detach' });

    isPlacing = true;
    syncWallpaperSignal();
    return win;
}

function createPlacementController() {
    return new PlacementController({
        createWindow: createPlacementWindow,
        onCommit: (result, draft) => {
            // 摆放唱片机：保存位置和大小，并显示出来（关着的时候摆完也看得到）
            if (draft.kind === 'vinyl') {
                store.saveConfig({ vinyl: { ...normalizeVinylLayout(result), enabled: true } });
                return;
            }
            const { customElements } = store.getConfig();
            store.saveConfig({ customElements: upsertInstance(customElements, result) });
        },
        onEnd: () => {
            isPlacing = false;
            syncWallpaperSignal();
            broadcastConfig();
        },
    });
}

// ==================== 换壁纸 ====================

/**
 * 文件对话框的父窗口。
 * 兜底模式下不能用壁纸窗口：系统激活对话框时会把父窗口一起提上来，关掉后也不回去，
 * 壁纸就盖住用户的程序了（实测，托盘换壁纸、设置窗口又没开的时候走到这里）。
 */
function dialogParent() {
    return settingsWindow || (onDesktopLayer ? wallpaperWindow : null);
}

/**
 * 弹出选择壁纸图片的对话框。
 * @returns {Promise<string|null>} 选中的图片路径，取消时为 null
 */
async function showImageDialog() {
    const result = await dialog.showOpenDialog(dialogParent(), {
        title: '选择壁纸图片',
        filters: [{ name: '图片文件', extensions: ['jpg', 'jpeg', 'png', 'webp', 'bmp'] }],
        properties: ['openFile'],
    });
    return result.canceled || result.filePaths.length === 0 ? null : result.filePaths[0];
}

/**
 * 弹出选择壁纸图片或视频的对话框（设置页"从电脑选择…"）。
 * @returns {Promise<{path: string, type: 'image'|'video'}|null>}
 */
async function showWallpaperDialog() {
    const { IMAGE_EXTENSIONS, VIDEO_EXTENSIONS, wallpaperType } = myWallpapers;
    const result = await dialog.showOpenDialog(dialogParent(), {
        title: '选择壁纸图片或视频',
        filters: [
            { name: '图片和视频', extensions: [...IMAGE_EXTENSIONS, ...VIDEO_EXTENSIONS] },
            { name: '图片', extensions: IMAGE_EXTENSIONS },
            { name: '视频', extensions: VIDEO_EXTENSIONS },
        ],
        properties: ['openFile'],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    const filePath = result.filePaths[0];
    const type = wallpaperType(filePath);
    return type ? { path: filePath, type } : null;
}

/**
 * 手动接上一个找不到的文件：选它现在的位置。只能选同一类（图片 / 视频 / 音频）；
 * 列表外的扩展名（歌单、视频特效能导入任何文件，kind 为 null）只能选同样扩展名的。
 * @param {{fromPath: string, kind: 'image'|'video'|'audio'|null, extension: string}} args
 * @returns {Promise<string|null>}
 */
async function showRelinkDialog({ fromPath, kind, extension }) {
    const isWallpaper = !!myWallpapers.wallpaperType(fromPath);
    const filters = {
        // 「我的壁纸」不支持 gif，唱片封面支持
        image: { name: '图片', extensions: isWallpaper ? myWallpapers.IMAGE_EXTENSIONS : TRACKED_IMAGE_EXTENSIONS },
        video: { name: '视频', extensions: TRACKED_VIDEO_EXTENSIONS },
        audio: { name: '音频文件', extensions: AUDIO_EXTENSIONS },
    };
    const result = await dialog.showOpenDialog(dialogParent(), {
        title: `找到「${path.basename(fromPath)}」现在的位置`,
        defaultPath: path.dirname(fromPath),
        filters: [filters[kind] || { name: `${extension.toUpperCase()} 文件`, extensions: [extension] }],
        properties: ['openFile'],
    });
    return result.canceled || result.filePaths.length === 0 ? null : result.filePaths[0];
}

/**
 * 要不要给这个文件记编号、检查它在不在：只管用户自己电脑上的文件。
 * 网络路径（检查可能要等很久）、默认壁纸、软件自己的文件不管。
 */
function isTrackedUserFile(filePath) {
    if (!isLocalDrivePath(filePath) || findGalleryEntry(gallery, filePath)) return false;
    const target = path.resolve(filePath).toLowerCase();
    const inside = (dir) => !!dir && target.startsWith(path.resolve(dir).toLowerCase() + path.sep);
    return ![app.getAppPath(), process.resourcesPath, ASSET_DIR, app.getPath('userData')].some(inside);
}

/**
 * 应用壁纸：记住它（重启后还是这个），并通知壁纸窗口加载。
 * 图片调用前应确保已有深度图缓存；视频的 3D 视差同样要先有深度图。
 * 裁剪从「我的壁纸」里取，调用的地方不用管，托盘换壁纸也用得上之前裁好的范围。
 * @param {{type: 'image', path: string} | {type: 'video', path: string, effect: string, sound: boolean} | string} descriptor
 *   传字符串时当成图片
 * @returns {boolean} 桌面上换了没有。壁纸窗口没了、页面崩溃了时返回 false：已经存好，恢复以后显示的就是这张
 */
function applyWallpaper(descriptor) {
    const requested = typeof descriptor === 'string' ? { type: 'image', path: descriptor } : descriptor;
    const target = myWallpapers.withCrop(requested, store.getConfig());
    store.saveConfig(myWallpapers.applyPartial(store.getConfig(), target, Date.now()));
    const alive = !wallpaperRecovery.broken && !!wallpaperWindow && !wallpaperWindow.isDestroyed();
    if (alive) wallpaperWindow.webContents.send('wallpaper:show', target);
    else wallpaperRecovery.retry();
    // 设置窗口的图库、我的壁纸要知道"当前"换成了哪个
    broadcastConfig();
    console.log('[Main] Apply wallpaper:', target);
    return alive;
}

/**
 * 托盘"更换壁纸..."：选的图片放进「我的壁纸」；有深度图缓存就直接应用，
 * 没有就打开设置窗口，在那里生成深度图（带进度），生成成功后自动应用。
 */
async function changeWallpaperFromTray() {
    const imagePath = await showImageDialog();
    if (!imagePath) return;

    const { myWallpapers: list } = store.getConfig();
    store.saveConfig({ myWallpapers: myWallpapers.addEntry(list, { path: imagePath, type: 'image' }, Date.now()) });
    broadcastConfig();

    if (hasDepthMap(imagePath)) {
        applyWallpaper({ type: 'image', path: imagePath });
        return;
    }

    const win = createSettingsWindow();
    const send = () => win.webContents.send('settings:prepareImage', { imagePath });
    if (win.webContents.isLoading()) win.webContents.once('did-finish-load', send);
    else send();
}

// ==================== 深度图来源 ====================

/** 默认壁纸用自带的深度图，其他图片用深度图缓存 */
function getDepthDataUrl(imagePath) {
    const entry = findGalleryEntry(gallery, imagePath);
    if (!entry) return store.getDepthCache(imagePath);
    try {
        return 'data:image/png;base64,' + fs.readFileSync(entry.depth).toString('base64');
    } catch (err) {
        console.error('[Main] 读取默认壁纸深度图失败:', err.message);
        return null;
    }
}

/** 这张图是否已有深度图（默认壁纸总是有） */
function hasDepthMap(imagePath) {
    return !!findGalleryEntry(gallery, imagePath) || store.hasDepthCache(imagePath);
}

// ==================== IPC 处理器注册 ====================

function registerIpcHandlers() {

    // ---- 选择壁纸图片或视频（只返回路径和类型） ----
    ipcMain.handle('dialog:selectWallpaper', () => showWallpaperDialog());

    // ---- 导入的文件挪走后：files:locate 按编号找回一个文件，files:relink 让用户手动选它现在的位置 ----
    fileTracking.registerIpc(ipcMain);

    // ---- 我的壁纸：加入 / 移除 / 改视频设置 / 补缩略图，改完广播配置 ----
    /** 存裁好的缩略图：文件名要变（重新裁剪后地址不变的话，设置窗口会一直显示缓存里的旧图），旧文件删掉 */
    const replaceThumb = (filePath, thumbDataUrl, oldThumb) => {
        const thumb = store.saveWallpaperThumb(filePath, thumbDataUrl, '_' + Date.now().toString(36));
        if (oldThumb !== thumb) store.deleteWallpaperThumb(oldThumb);
        return thumb;
    };

    ipcMain.handle('myWallpapers:add', (_event, { path: filePath, type, thumbDataUrl, duration, crop }) => {
        if (myWallpapers.wallpaperType(filePath) !== type) throw new Error('不支持的文件类型');
        const existing = myWallpapers.findEntry(store.getConfig().myWallpapers, filePath);
        const thumb = thumbDataUrl ? replaceThumb(filePath, thumbDataUrl, existing && existing.thumb) : '';
        const list = myWallpapers.addEntry(store.getConfig().myWallpapers, { path: filePath, type, thumb, duration, crop }, Date.now());
        store.saveConfig({ myWallpapers: list });
        broadcastConfig();
        return myWallpapers.findEntry(list, filePath);
    });
    ipcMain.handle('myWallpapers:remove', (_event, filePath) => {
        const { list, removed } = myWallpapers.removeEntry(store.getConfig().myWallpapers, filePath);
        if (!removed) return false;
        store.deleteWallpaperThumb(removed.thumb);
        store.saveConfig({ myWallpapers: list });
        broadcastConfig();
        return true;
    });
    ipcMain.handle('myWallpapers:update', (_event, filePath, patch) => {
        const { effect, sound } = patch || {};
        const list = myWallpapers.updateEntry(store.getConfig().myWallpapers, filePath, { effect, sound });
        store.saveConfig({ myWallpapers: list });
        broadcastConfig();
        return myWallpapers.findEntry(list, filePath);
    });
    ipcMain.handle('myWallpapers:setThumb', (_event, filePath, thumbDataUrl) => {
        const entry = myWallpapers.findEntry(store.getConfig().myWallpapers, filePath);
        if (!entry || !thumbDataUrl) return null;
        const thumb = store.saveWallpaperThumb(filePath, thumbDataUrl);
        // 手动接上文件后重新生成缩略图：旧的那张不再用了
        if (entry.thumb && entry.thumb !== thumb) store.deleteWallpaperThumb(entry.thumb);
        const list = myWallpapers.updateEntry(store.getConfig().myWallpapers, filePath, { thumb });
        store.saveConfig({ myWallpapers: list });
        broadcastConfig();
        return myWallpapers.findEntry(list, filePath);
    });
    ipcMain.handle('myWallpapers:setCrop', (_event, filePath, crop, thumbDataUrl) => {
        const entry = myWallpapers.findEntry(store.getConfig().myWallpapers, filePath);
        if (!entry) return null;
        const thumb = thumbDataUrl ? replaceThumb(filePath, thumbDataUrl, entry.thumb) : entry.thumb;
        const list = myWallpapers.updateEntry(store.getConfig().myWallpapers, filePath, { crop, thumb });
        store.saveConfig({ myWallpapers: list });
        broadcastConfig();
        return myWallpapers.findEntry(list, filePath);
    });

    // ---- 主显示器的大小：裁剪框的比例和"可能会模糊"的提示要用 ----
    ipcMain.handle('app:getScreenInfo', () => {
        const { bounds, scaleFactor } = screen.getPrimaryDisplay();
        return { width: bounds.width, height: bounds.height, scaleFactor };
    });

    // ---- 壁纸挂到桌面层了没有：没挂上时设置窗口显示提示 ----
    ipcMain.handle('app:isOnDesktopLayer', () => desktopLayerResult);

    // ---- 往歌单里添加本地音乐（可以一次选多首），只返回路径，歌名由歌单逻辑从文件名取 ----
    ipcMain.handle('dialog:selectAudioFiles', async () => {
        const result = await dialog.showOpenDialog(dialogParent(), {
            title: '添加歌曲（可以多选）',
            filters: [
                { name: '音频文件', extensions: ['mp3', 'wav', 'flac', 'ogg', 'm4a', 'aac'] },
                { name: '所有文件', extensions: ['*'] }
            ],
            properties: ['openFile', 'multiSelections'],
        });
        return result.canceled ? [] : result.filePaths;
    });

    // ---- 给歌单里的一首歌选封面图片 ----
    ipcMain.handle('dialog:selectCover', async () => {
        const result = await dialog.showOpenDialog(dialogParent(), {
            title: '选择这首歌的封面图片',
            filters: [
                { name: '图片文件', extensions: ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'gif'] },
            ],
            properties: ['openFile'],
        });

        if (result.canceled || result.filePaths.length === 0) {
            return null;
        }

        return result.filePaths[0];
    });

    // ---- 在摆放窗口里拖动唱片机（和摆放元素共用一个摆放会话） ----
    ipcMain.handle('vinyl:startPlacement', () =>
        placement.start({ kind: 'vinyl', vinyl: store.getConfig().vinyl }));

    // ---- 唱片机一首歌该显示哪张封面：{ path, cover } → { file, source }（壁纸、摆放窗口、设置页都用） ----
    ipcMain.handle('vinyl:resolveCover', (_event, track) => coverResolver.resolve(track));

    // ---- 唱片机播放进度：音乐在壁纸窗口里放，进度转给设置窗口（显示着才转）；设置页拖进度条后转回壁纸 ----
    const wallpaperAlive = () => wallpaperWindow && !wallpaperWindow.isDestroyed();
    ipcMain.on('vinyl:progress', (event, msg) => {
        if (!wallpaperAlive() || event.sender !== wallpaperWindow.webContents) return;
        const progress = cleanVinylProgress(msg);
        if (!progress || !settingsWindow || settingsWindow.isDestroyed()) return;
        if (!settingsWindow.isVisible() || settingsWindow.isMinimized()) return;
        settingsWindow.webContents.send('vinyl:progress', progress);
    });
    ipcMain.on('vinyl:seek', (_event, msg) => {
        const seek = cleanVinylSeek(msg);
        if (seek && wallpaperAlive()) wallpaperWindow.webContents.send('vinyl:seek', seek);
    });
    ipcMain.on('vinyl:requestProgress', () => {
        if (wallpaperAlive()) wallpaperWindow.webContents.send('vinyl:requestProgress');
    });

    // ---- 选择自定义视频特效文件 ----
    ipcMain.handle('dialog:selectOverlayVideo', async () => {
        const result = await dialog.showOpenDialog(dialogParent(), {
            title: '选择本地视频特效文件',
            filters: [
                { name: '视频文件', extensions: ['mp4', 'webm', 'mov', 'mkv'] },
                { name: '所有文件', extensions: ['*'] }
            ],
            properties: ['openFile'],
        });

        if (result.canceled || result.filePaths.length === 0) {
            return null;
        }

        const filePath = result.filePaths[0];
        const fileName = path.basename(filePath);
        return { path: filePath, name: fileName };
    });

    // ---- 获取内置视频特效列表 ----
    // 自带的视频特效 2026-11-13 全部删掉了（来源说不清，见 src/removed-assets.js），现在只能用自己导入的视频。
    // 以后要加：视频放进 overlay/，在 package.json 的 extraResources 里加回 overlay，
    // 这里返回 { id, title, desc, mode: 'screen' | 'chroma', modeName, path, thumb }（path、thumb 用 ASSET_DIR 拼绝对路径）
    ipcMain.handle('overlay:getPresets', async () => []);

    // ---- 保存深度图到缓存 ----
    ipcMain.handle('cache:saveDepthMap', async (_event, { imagePath, depthDataUrl }) => {
        return store.saveDepthCache(imagePath, depthDataUrl);
    });

    // ---- 读取深度图（默认壁纸用自带的，其他图片读缓存） ----
    ipcMain.handle('cache:getDepthMap', (_event, imagePath) => getDepthDataUrl(imagePath));

    // ---- 默认壁纸图库 ----
    ipcMain.handle('gallery:list', () => gallery);

    // ---- 深度图存放文件夹管理 ----
    ipcMain.handle('depth:getCacheDir', async () => {
        return store.getDepthCacheDir();
    });

    ipcMain.handle('depth:openCacheDir', async () => {
        const dir = store.getDepthCacheDir();
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        await shell.openPath(dir);
        return true;
    });

    ipcMain.handle('depth:selectCacheDir', async () => {
        const result = await dialog.showOpenDialog(dialogParent(), {
            title: '选择深度图存放文件夹',
            defaultPath: store.getDepthCacheDir(),
            properties: ['openDirectory', 'createDirectory'],
        });

        if (result.canceled || result.filePaths.length === 0) {
            return null;
        }

        const newDir = result.filePaths[0];
        return store.setDepthCacheDir(newDir, true);
    });

    // ---- 保存应用配置 ----
    ipcMain.handle('config:save', async (_event, config) => {
        store.saveConfig(config);
        if (config && config.theme) applyTheme(store.getConfig().theme);
        // 实时广播，让视差参数拖动时立刻生效
        broadcastConfig();
        return true;
    });

    // ---- 读取应用配置 ----
    ipcMain.handle('config:get', async () => {
        return store.getConfig();
    });

    // ---- 渲染状态通知 ----
    ipcMain.on('renderer:ready', (event) => {
        console.log('[Main] Renderer process ready');
        // 通知全屏检测器渲染已准备好
        if (fullscreenDetector) {
            fullscreenDetector.setRendererReady(true);
        }
        // 崩溃后重新加载的页面只读了一部分配置（那时没有 ready-to-show 来发），补发一次
        event.sender.send('config:load', store.getConfig());
        // 新加载的壁纸页是运行状态：当前该暂停、唱片机该让路的话重新发一次
        lastWallpaperSignal = null;
        vinylDucked = false;
        syncUnlockHold();
        syncMouseTracking();
    });

    ipcMain.on('renderer:depthGenerated', (_event, { imagePath, depthDataUrl }) => {
        store.saveDepthCache(imagePath, depthDataUrl);
    });

    // ---- 打开设置窗口 ----
    ipcMain.handle('app:openSettings', () => {
        createSettingsWindow();
        return true;
    });

    // ---- 开机自启切换 ----
    ipcMain.handle('app:toggleAutoLaunch', async (_event, enabled) => {
        setAutoLaunch(enabled);
        store.saveConfig({ autoLaunch: enabled });
        return getAutoLaunch();
    });

    ipcMain.handle('app:getAutoLaunch', async () => getAutoLaunch());

    // ---- 卸载软件（设置页）：打开安装目录里的卸载程序，然后退出 ----
    // 删数据、删开机自启都由卸载程序做（build/installer.nsh），用户在卸载向导里点了取消就什么都不动
    const uninstallerPath = () => (app.isPackaged ? findUninstaller(path.dirname(process.execPath)) : null);

    ipcMain.handle('app:getUninstallInfo', () => {
        if (!app.isPackaged) return { available: false, reason: '开发版没有卸载程序，只有安装版可以卸载' };
        if (!uninstallerPath()) return { available: false, reason: '没找到卸载程序，请到 Windows 设置 → 应用 里卸载' };
        return { available: true };
    });

    ipcMain.handle('app:uninstall', async (_event, { deleteData } = {}) => {
        const exe = uninstallerPath();
        if (!exe) return { success: false, error: '没找到卸载程序' };
        try {
            await launchUninstaller(exe, !!deleteData);
        } catch (err) {
            console.error('[Main] 打开卸载程序失败:', err);
            return { success: false, error: err.message };
        }
        console.log(`[Main] 已打开卸载程序（${deleteData ? '删除' : '保留'}用户数据），退出`);
        // 等这次 IPC 回复发出去再退出
        setTimeout(cleanupAndQuit, 200);
        return { success: true };
    });

    // ---- 生成深度图（onnxruntime-node，在单独的子进程里跑；像素由设置窗口的 preload 解码好传过来） ----
    ipcMain.handle('depth:generate', async (event, { imagePath, blurRadius, width, height, rgba }) => {
        const blur = Number.isFinite(Number(blurRadius)) ? Number(blurRadius) : DEFAULT_BLUR;
        const progress = (message) => {
            console.log('[Depth]', message);
            if (!event.sender.isDestroyed()) event.sender.send('depth:progress', { message });
        };

        const modelPath = findDepthModel(MODEL_DIR);
        if (!modelPath) {
            const error = `找不到深度模型 depth_anything_v2_small*.onnx（${MODEL_DIR}）`;
            console.error('[Main]', error);
            return { success: false, error };
        }
        console.log(`[Main] 生成深度图: ${imagePath}（${width}×${height}，平滑 ${blur}，模型 ${path.basename(modelPath)}）`);

        try {
            const png = await generateDepthPng({ rgba, width, height, modelPath, blurRadius: blur, onProgress: progress });
            const depthDataUrl = 'data:image/png;base64,' + png.toString('base64');
            store.saveDepthCache(imagePath, depthDataUrl);
            progress(`[OK] 深度图已生成（${Math.round(png.length / 1024)} KB）`);
            return { success: true, depthDataUrl };
        } catch (err) {
            console.error('[Main] 深度图生成失败:', err);
            return { success: false, error: err.message };
        }
    });

    // ---- 应用壁纸（从设置窗口触发）：{ type, path, ... }，旧写法传图片路径字符串也行 ----
    ipcMain.handle('wallpaper:apply', (_event, descriptor) => applyWallpaper(descriptor));

    // ---- 清除深度图缓存 ----
    ipcMain.handle('cache:clearAll', async () => {
        store.clearAllCache();
        return true;
    });

    // ---- 问题反馈（设置页）：生成诊断报告、到 GitHub 反馈、打开日志文件夹 ----
    ipcMain.handle('diagnostics:generateReport', () => diagnostics.generateReport());
    ipcMain.handle('diagnostics:openGitHubFeedback', () => diagnostics.openGitHubFeedback());
    ipcMain.handle('diagnostics:openLogDir', async () => (await openLogDir()) === '');

    // ---- 退出应用 ----
    ipcMain.on('app:quit', () => {
        cleanupAndQuit();
    });

    // ---- 自定义元素 ----
    placement = createPlacementController();
    registerElementsIpc({
        ipcMain,
        dialog,
        store,
        elementsDir: path.join(ASSET_DIR, 'elements'),
        getDialogParent: dialogParent,
        broadcastConfig,
        placement,
    });

    // ---- 解锁动画 ----
    registerUnlockIpc({
        ipcMain,
        dialog,
        store,
        getDialogParent: dialogParent,
        broadcastConfig,
        controller: unlockAnimation,
    });
}

// ==================== 开机自启 ====================

/**
 * 开机自启的启动命令。打包后就是安装目录里的 exe；
 * 开发时 process.execPath 是 electron.exe，要带上项目目录，否则开机打开的是 Electron 的默认页。
 * 末尾带 --autostart，开机时不弹设置窗口。
 * 查询时必须传同样的 path / args 才能找到这一条。
 */
function loginItemOptions(withAutostartArg = true) {
    const args = app.isPackaged ? [] : [app.getAppPath()];
    if (withAutostartArg) args.push(AUTOSTART_ARG);
    return { path: process.execPath, args };
}

function getAutoLaunch() {
    return app.getLoginItemSettings(loginItemOptions()).openAtLogin;
}

function setAutoLaunch(enabled) {
    app.setLoginItemSettings({ openAtLogin: enabled, ...loginItemOptions() });
}

/** 旧版本登记的开机自启没有 --autostart（开机会弹设置窗口）：换成新的启动命令（注册表里是同一项，直接覆盖） */
function migrateAutoLaunch() {
    try {
        if (!getAutoLaunch() && app.getLoginItemSettings(loginItemOptions(false)).openAtLogin) {
            setAutoLaunch(true);
            console.log('[Main] 开机自启命令已加上 ' + AUTOSTART_ARG);
        }
    } catch (err) {
        console.warn('[Main] 更新开机自启命令失败:', err.message);
    }
}

// ==================== 暂停 / 恢复 ====================

/** 锁屏中（lock-screen 到 unlock-screen） */
let isScreenLocked = false;
/** 睡眠中（suspend 到 resume） */
let isSuspended = false;
/** 摆放窗口开着（createPlacementWindow 到摆放结束） */
let isPlacing = false;
/** 上一次发给壁纸窗口的暂停 / 恢复消息 */
let lastWallpaperSignal = null;
/** 解锁动画控制器（startApp 里建） */
let unlockAnimation = null;
/** 上一次告诉壁纸窗口的"唱片机要让路" */
let vinylDucked = false;

/**
 * 按摆放、锁屏 / 睡眠、被窗口挡住几种状态，给壁纸窗口发暂停（带原因）或恢复，状态没变不发。
 * 规则在 shared/frame-pacing.js 的 nextWallpaperSignal：锁屏期间全屏检测怎么变都不会恢复，
 * 解锁时还被挡着就换成 covered（开了声音的视频壁纸接着出声）。
 */
function syncWallpaperSignal() {
    if (!wallpaperWindow || wallpaperWindow.isDestroyed()) return;
    const next = nextWallpaperSignal(lastWallpaperSignal, {
        placement: isPlacing,
        system: isScreenLocked || isSuspended || unlockAnimation.holdsWallpaper,
        covered: !isRenderingActive,
    });
    if (!next) return;
    lastWallpaperSignal = next;
    if (next.type === 'pause') {
        wallpaperWindow.webContents.send('renderer:pause', { reason: next.reason, silent: next.silent });
    } else {
        wallpaperWindow.webContents.send('renderer:resume', { silent: next.silent });
    }
    syncMouseTracking();
}

/** 壁纸窗口现在是不是停着 */
function isWallpaperPaused() {
    return !!lastWallpaperSignal && lastWallpaperSignal.type === 'pause';
}

/** 壁纸停着时用不到鼠标：不发鼠标位置，也不检测桌面点击；恢复时重新开始 */
function syncMouseTracking() {
    if (isWallpaperPaused()) stopMousePolling();
    else startMousePolling(wallpaperWindow);
    syncDesktopClickWatcher(store.getConfig());
}

// ==================== 解锁动画 ====================

/** 远程桌面会话里不放解锁动画。user32 加载失败时当作不是 */
function isRemoteSession() {
    try {
        return getWin32().isRemoteSession();
    } catch (_) {
        return false;
    }
}

/** 动画占着壁纸的状态变了：同步壁纸的暂停，开着声音时让唱片机的音量降到 0 */
function syncUnlockHold() {
    syncWallpaperSignal();
    const ducked = unlockAnimation.ducksMusic;
    if (ducked === vinylDucked) return;
    vinylDucked = ducked;
    if (wallpaperWindow && !wallpaperWindow.isDestroyed()) wallpaperWindow.webContents.send('vinyl:duck', ducked);
}

function createUnlockAnimation() {
    return new UnlockAnimationController({
        getPlayback: ({ preview = false } = {}) => {
            if (!preview && (isPlacing || isRemoteSession())) return null;
            return resolvePlayback(store.getConfig().unlockAnimation, store.getUnlockAnimationDir(), { preview });
        },
        createWindow: (playback) => createPlayerWindow({
            BrowserWindow,
            screen,
            squareCorners: squareWindowCorners,
        }, playback),
        refitWindow: (win) => refitPlayerWindow(win, screen),
        registerSkipKey: (onSkip) => globalShortcut.register('Escape', onSkip),
        unregisterSkipKey: () => globalShortcut.unregister('Escape'),
        isSessionLocked: () => powerMonitor.getSystemIdleState(1) === 'locked',
        onHoldChange: syncUnlockHold,
        // 没收到 unlock-screen 也要清锁屏状态，否则壁纸一直停着
        onSessionUnlocked: () => {
            isScreenLocked = false;
            syncWallpaperSignal();
        },
    });
}

// ==================== 全屏检测 ====================

function startFullscreenDetection() {
    fullscreenDetector = new FullscreenDetector({
        pollInterval: 1000,          // 每秒检测一次
        ignorePid: process.pid,      // 本程序的窗口（全屏摆放窗口）不算全屏应用
        onFullscreenStart: () => {
            console.log('[Main] Fullscreen app detected, pausing render');
            isRenderingActive = false;
            syncWallpaperSignal();
        },
        onFullscreenEnd: () => {
            console.log('[Main] Fullscreen app exited, resuming render');
            isRenderingActive = true;
            syncWallpaperSignal();
        },
    });

    fullscreenDetector.start();
}

// ==================== 电源状态监听 ====================

function setupPowerMonitor() {
    // 睡眠 / 锁屏单独记，唤醒时还锁着屏就不恢复（睡眠前通常会先锁屏）。
    // 监听器第一个参数是 Electron 的事件对象，不要直接传给发 IPC 的函数（序列化不了）
    powerMonitor.on('suspend', () => {
        isSuspended = true;
        syncWallpaperSignal();
    });
    powerMonitor.on('resume', () => {
        isSuspended = false;
        syncWallpaperSignal();
    });
    powerMonitor.on('lock-screen', () => {
        // 排在最前面：睡眠时离 suspend 只有约 90 毫秒
        unlockAnimation.handleLock();
        isScreenLocked = true;
        syncWallpaperSignal();
    });
    powerMonitor.on('unlock-screen', () => {
        // 先让动画占住壁纸再清锁屏状态，否则壁纸会先恢复一下又暂停，声音会响一下
        unlockAnimation.handleUnlock();
        isScreenLocked = false;
        syncWallpaperSignal();
    });
}

// ==================== 清理和退出 ====================

function cleanupAndQuit() {
    console.log('[Main] Cleaning up...');

    // 下面会关掉壁纸窗口，不要又把它建回来
    wallpaperRecovery.stop();

    // 停止全屏检测和桌面点击检测
    if (fullscreenDetector) {
        fullscreenDetector.stop();
    }
    if (desktopClickWatcher) {
        desktopClickWatcher.stop();
    }

    if (unlockAnimation) unlockAnimation.dispose();
    if (fileTracking) fileTracking.stop();

    if (wallpaperWindow && !wallpaperWindow.isDestroyed()) {
        wallpaperWindow.close();
    }

    // 关闭设置窗口
    if (settingsWindow && !settingsWindow.isDestroyed()) {
        settingsWindow.close();
    }

    // 销毁托盘
    if (tray) {
        tray.destroy();
    }

    app.quit();
}

// ==================== 诊断报告 ====================
// 设置页"问题反馈"、托盘"问题反馈"、报错提示框共用。设计见 docs/superpowers/specs/2026-11-18-diagnostics-design.md

/** 日志文件：[main.old.log, main.log]（main.log 超过大小时 electron-log 把它改名成 .old） */
function logFiles() {
    const current = log.transports.file.getFile().path;
    const { dir, name, ext } = path.parse(current);
    return [path.join(dir, `${name}.old${ext}`), current];
}

/** @returns {Promise<string>} 打开成功是空字符串，否则是错误信息（shell.openPath 的约定） */
function openLogDir() {
    return shell.openPath(path.dirname(logFiles()[1]));
}

/** 报告里要去掉的 Windows 用户名 */
function currentUserName() {
    try {
        return os.userInfo().username;
    } catch (_) {
        return path.basename(os.homedir());
    }
}

const diagnostics = createDiagnostics({
    collect: () => collectDiagnostics({
        app,
        screen,
        primaryScreenSize: () => getWin32().getScreenSize(),
        store,
        logFiles: logFiles(),
        getAutoLaunch,
        launchedAtLogin,
        getState: () => ({
            desktopLayer: injectionDone ? onDesktopLayer : null,
            renderingActive: isRenderingActive,
            screenLocked: isScreenLocked,
            suspended: isSuspended,
            placing: isPlacing,
            unlockHolding: !!(unlockAnimation && unlockAnimation.holdsWallpaper),
        }),
        getWallpaperHandle: () => (wallpaperWindow && !wallpaperWindow.isDestroyed() ? wallpaperWindow.getNativeWindowHandle() : null),
        describeWindow: (handle) => describeWallpaperWindow(handle),
        listProcessNames: () => getWin32().listProcessNames(),
        resolveCurrent: (config) => myWallpapers.resolveCurrent(config),
    }),
    username: currentUserName(),
    // 桌面写不进去（被安全软件拦、OneDrive 同步出问题）时依次退到"下载"、数据目录
    getSaveDirs: () => ['desktop', 'downloads', 'userData'].map((name) => {
        try {
            return app.getPath(name);
        } catch (_) {
            return null;
        }
    }),
    shell,
    logger: log,
});

/** 报告没生成：告诉用户日志在哪，可以直接发日志 */
async function showReportFailure(error) {
    const { response } = await dialog.showMessageBox({
        type: 'error',
        title: 'Kirie 壁纸',
        message: '诊断报告没有生成',
        detail: `${error}\n\n也可以直接把日志文件发给开发者：\n${logFiles()[1]}`,
        buttons: ['打开日志文件夹', '关闭'],
        defaultId: 0,
        cancelId: 1,
        noLink: true,
    });
    if (response === 0) await openLogDir();
}

/** 托盘、报错提示框用：生成报告，失败时弹框说明（设置页自己在状态栏显示结果） */
async function generateReportWithNotice() {
    const result = await diagnostics.generateReport();
    if (!result.success) await showReportFailure(result.error);
    return result;
}

async function openGitHubFeedbackWithNotice() {
    const result = await diagnostics.openGitHubFeedback();
    if (!result.success) await showReportFailure(result.error);
    return result;
}

/** 日志里写的窗口名字 */
function windowName(webContents) {
    if (wallpaperWindow && !wallpaperWindow.isDestroyed() && wallpaperWindow.webContents === webContents) return '壁纸窗口';
    if (settingsWindow && !settingsWindow.isDestroyed() && settingsWindow.webContents === webContents) return '设置窗口';
    try {
        const url = new URL(webContents.getURL());
        return `窗口（${path.basename(url.pathname)}${url.search}）`;
    } catch (_) {
        return '窗口';
    }
}

// 窗口进程、GPU 进程等崩溃写进日志（以前没记，别人电脑上显卡驱动出问题时日志里什么都看不到）
watchProcessCrashes({ app, logger: log, nameOf: windowName });
wallpaperRecovery.watch(app);

// ==================== 应用生命周期 ====================

// 允许壁纸后台播放音频，免除手势交互限制
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

async function startApp() {
    // 版本和系统写在最前面：用户只发来日志时也知道是什么环境
    console.log(`[Main] App starting... v${app.getVersion()}${app.isPackaged ? '' : ' (dev)'}`
        + `, ${windowsName(os.version(), os.release())} ${os.release()} ${os.arch()}, Electron ${process.versions.electron}`);

    // 1. 初始化数据存储
    store = new AppStore();
    console.log('[Main] Data store path:', store.getStorePath());
    coverResolver = new CoverResolver({ cacheDir: path.join(store.getStorePath(), 'vinyl_covers') });

    // 旧版"自定义贴纸"配置迁移为自定义元素（只会执行一次）
    migrateLegacySticker({
        store,
        screenSize: screen.getPrimaryDisplay().bounds,
        getImageAspect: (imagePath) => {
            const { width, height } = nativeImage.createFromPath(imagePath).getSize();
            return width && height ? width / height : 1;
        },
    });

    // 默认壁纸图库。配置里记的是绝对路径：开发目录和安装目录各有一份图库、共用同一份配置，
    // 另一份图库里的图、以及旧版本 default wallpaper/ 里的原图，都换成当前图库里的同一张
    gallery = loadGallery(path.join(ASSET_DIR, 'wallpapers'));
    const currentImage = store.getConfig().currentImage;
    const migratedImage = migrateLegacyImagePath(currentImage, gallery);
    if (migratedImage !== currentImage) {
        store.saveConfig({ currentImage: migratedImage });
        console.log('[Main] 当前壁纸已换成当前图库里的:', migratedImage);
    }
    // 当前视频记下的 imageAtTime 也要跟着换，否则和换过的 currentImage 对不上，视频会被当成"旧版本换过图片"
    const { currentVideo } = store.getConfig();
    if (currentVideo && currentVideo.imageAtTime) {
        const migratedAtTime = migrateLegacyImagePath(currentVideo.imageAtTime, gallery);
        if (migratedAtTime !== currentVideo.imageAtTime) {
            store.saveConfig({ currentVideo: { ...currentVideo, imageAtTime: migratedAtTime } });
        }
    }
    // 旧版本之后又换过图片（imageAtTime 对不上）：以 currentImage 为准，清掉当前视频
    const resolved = myWallpapers.resolveCurrent(store.getConfig());
    if (store.getConfig().currentVideo && (!resolved || resolved.type !== 'video')) {
        store.saveConfig({ currentVideo: null });
        console.log('[Main] 当前图片在别的版本里换过，不再用上次的视频壁纸');
    }
    // 删掉的自带视频特效、爆炸元素：旧配置里还在用的话换掉 / 去掉
    const removedPatch = cleanupRemovedBuiltins(store.getConfig());
    if (removedPatch) {
        store.saveConfig(removedPatch);
        console.log('[Main] 已清理配置里删掉的自带素材:', Object.keys(removedPatch).join(', '));
    }
    // 第一次运行还没选过壁纸：用图库第一张（自带深度图）。
    // 应用视频时 currentImage 可能是空的，这时不能补，否则 imageAtTime 就对不上了
    if (!store.getConfig().currentImage && !store.getConfig().currentVideo && gallery.length) {
        store.saveConfig({ currentImage: gallery[0].file });
        console.log('[Main] 第一次运行，默认壁纸:', gallery[0].name);
    }
    // 升级到有「我的壁纸」的版本：当前是用户自己的图片就放进去（只做一次）
    if (store.getConfig().myWallpapersVersion !== 1) {
        const config = store.getConfig();
        const list = myWallpapers.migrateFromCurrentImage(config.myWallpapers, config.currentImage, {
            isGallery: (p) => !!findGalleryEntry(gallery, p),
            exists: (p) => fs.existsSync(p),
        }, Date.now());
        store.saveConfig({ myWallpapers: list, myWallpapersVersion: 1 });
    }

    // 导入的文件被挪走、改名了：建窗口之前先找回来，壁纸窗口一打开拿到的就是新路径
    fileTracking = createFileTracking({
        store,
        dataFile: path.join(app.getPath('userData'), 'file_ids.json'),
        shouldTrack: isTrackedUserFile,
        sendToWindows: (channel, payload) => {
            for (const win of [wallpaperWindow, settingsWindow]) {
                if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
            }
        },
        broadcastConfig,
        applyWallpaper,
        showRelinkDialog: showRelinkDialog,
    });
    await fileTracking.scan();
    fileTracking.start();

    // 清理上次没删掉的素材副本（移除素材时视频可能正被占用）
    const removedFiles = cleanupUnusedFiles(store);
    if (removedFiles.length) console.log('[Main] 已清理无用的素材文件:', removedFiles);
    // 已经不在歌单里的歌的封面缓存（不等它，后台删）
    coverResolver.prune(store.getConfig().vinyl.playlist).then((count) => {
        if (count) console.log(`[Main] 已清理 ${count} 张不用的唱片封面缓存`);
    });

    // 设置窗口的界面主题（要在建窗口之前，标题栏颜色按它取）
    applyTheme(store.getConfig().theme);
    nativeTheme.on('updated', updateSettingsChrome);

    // 2. 注册 IPC 处理器
    unlockAnimation = createUnlockAnimation();
    registerIpcHandlers();

    // 3. 创建壁纸窗口
    createWallpaperWindow();

    // 4. 创建系统托盘
    tray = createTray({
        onOpenSettings: () => createSettingsWindow(),
        onSelectImage: () => changeWallpaperFromTray(),
        onOpenDepthDir: async () => {
            const dir = store.getDepthCacheDir();
            if (!fs.existsSync(dir)) {
                fs.mkdirSync(dir, { recursive: true });
            }
            await shell.openPath(dir);
        },
        onReport: () => generateReportWithNotice(),
        onGitHubFeedback: () => openGitHubFeedbackWithNotice(),
        onOpenLogDir: () => openLogDir(),
        onQuit: () => cleanupAndQuit(),
        getAutoLaunch,
        setAutoLaunch,
    });

    // 5. 启动全屏检测；有"点击播放"的元素时启动桌面点击检测
    startFullscreenDetection();
    syncDesktopClickWatcher(store.getConfig());

    // 6. 监听电源事件
    setupPowerMonitor();

    // 7. 用户自己打开程序时直接显示设置窗口（任务栏上也有图标）；开机自启只显示壁纸，留在托盘里
    migrateAutoLaunch();
    if (!launchedAtLogin) createSettingsWindow();

    console.log('[Main] App startup complete');
}

// 所有窗口关闭时不退出（壁纸在托盘中常驻）
app.on('window-all-closed', () => {
    // 不退出，由托盘控制
});

// 防止应用多开。拿不到锁说明已经有一个在运行：直接退出，不注册启动流程——
// app.quit() 之后 ready 事件照样会来，启动流程写在外面的话第二个实例会先建窗口、注入桌面、建托盘再退出
if (app.requestSingleInstanceLock()) {
    app.on('second-instance', () => {
        // 第二个实例启动时，打开设置窗口
        createSettingsWindow();
    });
    // 启动流程出错是 Promise 的 rejection，不会走到 errorPrompt 的未捕获异常，单独接住：
    // 这时托盘可能还没建好，提示框只给"生成诊断报告" / "退出程序"
    app.whenReady().then(startApp).catch((err) => {
        console.error('[Main] 启动失败:', err);
        errorPrompt.notify(err, { fatal: true });
    });
} else {
    app.quit();
}
