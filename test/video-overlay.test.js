'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SOURCE = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'video-overlay.js'), 'utf8');
const CHROMA = { enabled: true, presetId: 'custom', customPath: 'C:/videos/green.mp4', blendMode: 'chroma' };

/** 在假的页面里建一个视频特效层。drawing() 是下一帧还画不画（有没有等着的 requestAnimationFrame） */
async function setup() {
    const pending = new Set();
    let lastId = 0;
    const video = { style: {}, dataset: {}, paused: true, load() {}, pause() { this.paused = true; }, async play() { this.paused = false; } };
    const canvas = { style: {}, getContext: () => null };
    const context = vm.createContext({
        console,
        Host: { getOverlayPresets: async () => [], fileUrl: (p) => 'file:///' + p },
        window: { addEventListener() {}, innerWidth: 1920, innerHeight: 1080 },
        document: { getElementById: (id) => (id === 'overlay-video' ? video : canvas) },
        requestAnimationFrame: () => { pending.add(++lastId); return lastId; },
        cancelAnimationFrame: (id) => pending.delete(id),
    });
    vm.runInContext(SOURCE, context);
    const overlay = new (vm.runInContext('VideoOverlayManager', context))();
    await new Promise(setImmediate); // 等预设列表读完
    return { overlay, video, drawing: () => pending.size > 0 };
}

test('绿幕特效：壁纸暂停就不画了，恢复后接着画', async () => {
    const { overlay, video, drawing } = await setup();
    overlay.setConfig(CHROMA);
    assert.equal(drawing(), true);

    overlay.pause();
    assert.equal(drawing(), false);
    assert.equal(video.paused, true);

    overlay.resume();
    assert.equal(drawing(), true);
    assert.equal(video.paused, false);
});

test('壁纸暂停期间打开绿幕特效：先不画，恢复后再画', async () => {
    const { overlay, video, drawing } = await setup();
    overlay.pause();
    overlay.setConfig(CHROMA);
    assert.equal(drawing(), false);
    assert.equal(video.paused, true);

    overlay.resume();
    assert.equal(drawing(), true);
    assert.equal(video.paused, false);
});
