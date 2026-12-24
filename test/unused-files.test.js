'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { AppStore } = require('../src/store');
const { cleanupUnusedFiles } = require('../src/unused-files');

/** 导入过一个元素、一个解锁动画的数据目录；两个文件夹里各有一个配置没引用的文件 */
function setup() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wp-unused-'));
    const store = new AppStore({ userDataPath: dir });
    const element = path.join(store.getElementsDir(), 'user_a.mp4');
    const files = {
        element,
        unusedElement: path.join(store.getElementsDir(), 'user_old.mp4'),
        unlock: path.join(store.getUnlockAnimationDir(), 'video_a.mp4'),
        unusedUnlock: path.join(store.getUnlockAnimationDir(), 'video_old.mp4'),
    };
    for (const file of Object.values(files)) fs.writeFileSync(file, 'x');
    store.saveConfig({
        customElements: { library: [{ id: 'user:a', name: 'a', type: 'video', file: element, thumb: null }] },
        unlockAnimation: { file: 'video_a.mp4' },
    });
    const left = () => Object.keys(files).filter((name) => fs.existsSync(files[name]));
    return { dir, left };
}

/** 重新打开软件：读配置，然后清理 */
const restart = (dir) => cleanupUnusedFiles(new AppStore({ userDataPath: dir }));

test('启动时删掉配置没引用的素材文件，用着的留下', () => {
    const { dir, left } = setup();
    assert.deepEqual(restart(dir), ['user_old.mp4', 'video_old.mp4']);
    assert.deepEqual(left(), ['element', 'unlock']);
});

test('config.json 坏了、备份还在：用着的素材都留下', (t) => {
    t.mock.method(console, 'error', () => {});
    const { dir, left } = setup();
    fs.writeFileSync(path.join(dir, 'config.json'), '{ "smooth');
    restart(dir);
    assert.deepEqual(left(), ['element', 'unlock']);
});

for (const [how, breakFiles] of [
    ['都坏了', (dir) => jsonFiles(dir).forEach((file) => fs.writeFileSync(file, ''))],
    ['都被删了', (dir) => jsonFiles(dir).forEach((file) => fs.unlinkSync(file))],
]) {
    test(`配置和备份${how}：说不准哪些还要用，素材一个都不删，之后再重启、改过设置也不删`, (t) => {
        t.mock.method(console, 'error', () => {});
        const { dir, left } = setup();
        breakFiles(dir);
        const all = ['element', 'unusedElement', 'unlock', 'unusedUnlock'];

        assert.deepEqual(restart(dir), []);
        assert.deepEqual(left(), all);

        new AppStore({ userDataPath: dir }).saveConfig({ smoothness: 0.5 });
        assert.deepEqual(restart(dir), []);
        assert.deepEqual(left(), all);
    });
}

function jsonFiles(dir) {
    return fs.readdirSync(dir).filter((name) => /^config.*\.json$/.test(name)).map((name) => path.join(dir, name));
}
