'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('events');
const { WallpaperRecovery } = require('../src/wallpaper-recovery');

const MINUTE = 60 * 1000;

/** 假的壁纸窗口：记下页面重新加载了几次 */
function fakeWindow() {
    return { webContents: { reloads: 0, reload() { this.reloads += 1; } } };
}

function setup(t) {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
    const app = new EventEmitter();
    const s = { app, win: fakeWindow(), desktopReady: true, created: 0 };
    s.recovery = new WallpaperRecovery({
        getWindow: () => s.win,
        createWindow: () => {
            s.created += 1;
            s.win = fakeWindow();
        },
        isDesktopReady: () => s.desktopReady,
        logger: { warn() {}, error() {} },
    });
    s.recovery.watch(app);

    s.crashPage = (contents = s.win.webContents) => app.emit('render-process-gone', {}, contents, { reason: 'crashed', exitCode: 1 });
    s.crashGpu = () => app.emit('child-process-gone', {}, { type: 'GPU', reason: 'crashed', exitCode: 1 });
    /** 资源管理器重启：桌面层没了，壁纸窗口跟着被销毁 */
    s.loseWindow = () => {
        s.win = null;
        s.recovery.windowClosed();
    };
    /** 一小步一小步走，回调里新排的计时器也能按时触发 */
    s.wait = (ms) => {
        for (let i = 0; i < ms; i += 100) t.mock.timers.tick(100);
    };
    return s;
}

test('壁纸页面崩溃：重新加载，窗口不重建', (t) => {
    const s = setup(t);
    s.crashPage();
    s.wait(3000);
    assert.equal(s.win.webContents.reloads, 1);
    assert.equal(s.created, 0);
});

test('别的窗口的页面崩溃：不动壁纸', (t) => {
    const s = setup(t);
    s.crashPage({ id: '设置窗口' });
    s.wait(3000);
    assert.equal(s.win.webContents.reloads, 0);
});

test('显卡进程崩溃：WebGL 不一定能自己恢复，重新加载页面', (t) => {
    const s = setup(t);
    s.crashGpu();
    s.wait(3000);
    assert.equal(s.win.webContents.reloads, 1);
});

test('别的子进程退出（深度图生成完就结束）：不动壁纸', (t) => {
    const s = setup(t);
    s.app.emit('child-process-gone', {}, { type: 'Utility', reason: 'killed', exitCode: 1 });
    s.wait(3000);
    assert.equal(s.win.webContents.reloads, 0);
});

test('显卡进程和页面一起崩：只重新加载一次', (t) => {
    const s = setup(t);
    s.crashGpu();
    s.wait(200);
    s.crashPage();
    s.wait(3000);
    assert.equal(s.win.webContents.reloads, 1);
});

test('壁纸窗口没了：等新的桌面出来再重建，只建一次', (t) => {
    const s = setup(t);
    s.desktopReady = false;
    s.loseWindow();
    s.wait(30 * 1000);
    assert.equal(s.created, 0);
    s.desktopReady = true;
    s.wait(5000);
    assert.equal(s.created, 1);
});

test('页面刚崩溃窗口也没了：重建窗口', (t) => {
    const s = setup(t);
    s.crashPage();
    s.loseWindow();
    s.wait(3000);
    assert.equal(s.created, 1);
});

test('10 分钟里恢复过 3 次又出事：停手，免得壁纸一直把桌面弄崩', (t) => {
    const s = setup(t);
    for (let i = 0; i < 6; i++) {
        s.loseWindow();
        s.wait(5000);
    }
    assert.equal(s.created, 3);
});

test('隔得久的几次不算反复出事：每次都恢复', (t) => {
    const s = setup(t);
    for (let i = 0; i < 6; i++) {
        s.loseWindow();
        s.wait(5 * MINUTE);
    }
    assert.equal(s.created, 6);
});

test('停手以后用户点"应用壁纸"：马上再试一次', (t) => {
    const s = setup(t);
    for (let i = 0; i < 4; i++) {
        s.loseWindow();
        s.wait(5000);
    }
    assert.equal(s.recovery.broken, true);
    s.recovery.retry();
    assert.equal(s.created, 4);
    assert.equal(s.recovery.broken, false);
});

test('broken：从出事到恢复之间是 true', (t) => {
    const s = setup(t);
    assert.equal(s.recovery.broken, false);
    s.crashPage();
    assert.equal(s.recovery.broken, true);
    s.wait(3000);
    assert.equal(s.recovery.broken, false);
});

test('正在恢复时用户点"应用壁纸"：不会多恢复一次', (t) => {
    const s = setup(t);
    s.loseWindow();
    s.recovery.retry();
    s.wait(3000);
    assert.equal(s.created, 1);
});

test('退出软件时窗口关掉：不再建出来', (t) => {
    const s = setup(t);
    s.recovery.stop();
    s.loseWindow();
    s.wait(5000);
    assert.equal(s.created, 0);
});

test('系统让软件退出（before-quit）时正在等桌面：不再等了', (t) => {
    const s = setup(t);
    s.desktopReady = false;
    s.loseWindow();
    s.wait(2000);
    s.app.emit('before-quit');
    s.desktopReady = true;
    s.wait(5000);
    assert.equal(s.created, 0);
});

test('软件刚启动、壁纸窗口还没建时显卡进程崩溃：不抢着建窗口', (t) => {
    const s = setup(t);
    s.win = null;
    s.crashGpu();
    s.wait(5000);
    assert.equal(s.created, 0);
});

test('壁纸好好的时候用户点"应用壁纸"：不重新加载，也不多建窗口', (t) => {
    const s = setup(t);
    s.recovery.retry();
    s.wait(3000);
    assert.equal(s.win.webContents.reloads, 0);
    s.win = null;   // 软件刚启动，窗口还没建
    s.recovery.retry();
    s.wait(3000);
    assert.equal(s.created, 0);
});
