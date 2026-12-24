/**
 * wallpaper-recovery.js — 桌面上的壁纸没了以后自动弄回来
 *
 *   - 资源管理器重启：壁纸窗口挂在它的桌面层里，跟着一起没了 → 等新的桌面出来，重建窗口
 *   - 壁纸页面的进程崩溃 → 重新加载页面
 *   - 显卡进程崩溃：WebGL 不一定能自己恢复，连着崩两次 Chromium 就不再给了 → 重新加载页面
 *     （要由主进程加载，页面自己刷新拿不回 WebGL）
 *
 * 短时间里反复出事就停手：万一是壁纸自己引起的，不能让桌面一直崩下去。
 * 停手后用户在设置里点"应用壁纸"会再试一次。
 */

'use strict';

/** 出事后等这么久再恢复（毫秒）：显卡进程和页面常常一起崩，等都停下来只恢复一次 */
const RECOVER_DELAY_MS = 1000;
/** 桌面还没起来时，隔这么久再看一次（毫秒） */
const DESKTOP_POLL_MS = 1000;
/** 这段时间里最多自动恢复这么多次 */
const LIMIT_WINDOW_MS = 10 * 60 * 1000;
const LIMIT_COUNT = 3;

class WallpaperRecovery {
    /**
     * @param {object} deps
     * @param {() => import('electron').BrowserWindow | null} deps.getWindow - 壁纸窗口，没有时返回 null
     * @param {() => void} deps.createWindow - 建壁纸窗口
     * @param {() => boolean} deps.isDesktopReady - 桌面起来了没有（wallpaper-native.js）
     * @param {{warn: Function, error: Function}} deps.logger
     */
    constructor({ getWindow, createWindow, isDesktopReady, logger }) {
        this._getWindow = getWindow;
        this._createWindow = createWindow;
        this._isDesktopReady = isDesktopReady;
        this._logger = logger;
        this._timer = null;
        this._stopped = false;
        this._gaveUp = false;
        /** 最近几次自动恢复的时间 */
        this._times = [];
    }

    /** 壁纸现在显示不出来：正在恢复，或者已经停手了 */
    get broken() {
        return this._timer !== null || this._gaveUp;
    }

    /**
     * 监听页面和显卡进程崩溃。窗口还没建好时的崩溃不管，建好以后自然是新的。
     * @param {import('electron').App} app
     */
    watch(app) {
        app.on('render-process-gone', (_event, webContents) => {
            const win = this._getWindow();
            if (win && win.webContents === webContents) this._report('壁纸页面崩溃了');
        });
        app.on('child-process-gone', (_event, details) => {
            if (details.type === 'GPU' && this._getWindow()) this._report('显卡进程崩溃了');
        });
        app.on('before-quit', () => this.stop());
    }

    /** 壁纸窗口没了（不是程序自己关的） */
    windowClosed() {
        this._report('壁纸窗口没了');
    }

    /** 用户又点了"应用壁纸"：已经停手的话重新来过；没出事、正在恢复时不用管 */
    retry() {
        if (this._stopped || !this._gaveUp) return;
        this._gaveUp = false;
        this._times = [];
        this._recover();
    }

    /** 要退出软件了，之后窗口关掉是正常的 */
    stop() {
        this._stopped = true;
        clearTimeout(this._timer);
        this._timer = null;
    }

    _report(what) {
        if (this._stopped || this._timer !== null) return;
        const now = Date.now();
        this._times = this._times.filter((time) => now - time < LIMIT_WINDOW_MS);
        this._gaveUp = this._times.length >= LIMIT_COUNT;
        if (this._gaveUp) {
            this._logger.error(`[Recovery] ${what}，${LIMIT_WINDOW_MS / 60000} 分钟里已经恢复过 ${LIMIT_COUNT} 次，先不恢复了`);
            return;
        }
        this._times.push(now);
        this._logger.warn(`[Recovery] ${what}，准备恢复`);
        this._schedule(RECOVER_DELAY_MS);
    }

    _schedule(ms) {
        this._timer = setTimeout(() => {
            this._timer = null;
            this._recover();
        }, ms);
    }

    _recover() {
        const win = this._getWindow();
        if (win) {
            this._logger.warn('[Recovery] 重新加载壁纸页面');
            win.webContents.reload();
        } else if (this._isDesktopReady()) {
            this._logger.warn('[Recovery] 重建壁纸窗口');
            this._createWindow();
        } else {
            this._schedule(DESKTOP_POLL_MS);
        }
    }
}

module.exports = { WallpaperRecovery };
