'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { EventEmitter } = require('events');

const SOURCE = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'vinyl.js'), 'utf8');
const SONG_SECONDS = 200;

/** 假的页面元素：记下开过的动画（playState 和浏览器的 Animation 一样） */
class FakeElement {
    constructor() {
        this.style = {};
        this.animations = [];
        let classes = new Set();
        this.classList = {
            contains: (name) => classes.has(name),
            toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)),
        };
        // 和真的页面一样：直接写 className 会把原来的类全换掉
        Object.defineProperty(this, 'className', { set: (names) => { classes = new Set(names.split(' ')); } });
    }
    querySelector() { return new FakeElement(); }
    getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
    removeAttribute() {}
    addEventListener() {}
    animate() {
        const animation = {
            playState: 'running',
            pause() { this.playState = 'paused'; },
            play() { this.playState = 'running'; },
            cancel() { this.playState = 'idle'; },
        };
        this.animations.push(animation);
        return animation;
    }
}

/** 假的 <audio> */
class FakeAudio extends EventEmitter {
    constructor() {
        super();
        Object.assign(this, { style: {}, paused: true, ended: false, currentTime: 0, duration: SONG_SECONDS, volume: 1 });
    }
    addEventListener(name, fn) { this.on(name, fn); }
    removeAttribute() {}
    load() {}
    async play() { this.paused = false; }
    pause() { this.paused = true; }
    /** 放到第几秒了 */
    playedTo(seconds) {
        this.currentTime = seconds;
        this.emit('timeupdate');
    }
}

function setup(t) {
    t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
    const elements = {};
    const audio = new FakeAudio();
    const context = vm.createContext({
        Shared: { vinylPlayer: require('../shared/vinyl-player'), playlist: require('../shared/playlist') },
        UI: { showToast() {} },
        isElectron: false,
        console,
        window: { addEventListener() {}, innerWidth: 1920, innerHeight: 1080 },
        document: { getElementById: (id) => (id === 'bg-audio' ? audio : (elements[id] = elements[id] || new FakeElement())) },
        getComputedStyle: () => ({ transform: 'none' }),
        performance: { now: () => Date.now() },
        setTimeout, clearTimeout, setInterval, clearInterval,
    });
    vm.runInContext(SOURCE, context);
    const vinyl = new (vm.runInContext('VinylPlayerManager', context))();
    const record = elements['vinyl-record'];
    return {
        vinyl,
        audio,
        playSong: async () => {
            vinyl.setConfig({ enabled: true, playing: true, playlist: [{ path: 'a.mp3', name: 'a' }], current: 'a.mp3', playMode: 'loop' });
            // 抬臂、摆臂、放下唱针各等一会儿，中间要让 await 走完
            for (let i = 0; i < 40; i++) {
                t.mock.timers.tick(100);
                await null;
                await null;
            }
        },
        running: () => record.animations.filter((a) => a.playState === 'running'),
        /** 唱片机带着 paused 类时，style.css 让波形条和唱臂停住 */
        cssPaused: () => elements['vinyl-widget'].classList.contains('paused'),
        armTransform: () => elements['vinyl-tonearm'].style.transform,
    };
}

test('壁纸暂停：唱片停住，音乐照放；恢复后从停住的地方接着转', async (t) => {
    const s = setup(t);
    await s.playSong();
    const spinning = s.running();
    assert.equal(spinning.length, 1);

    s.vinyl.setPaused(true);
    assert.equal(s.running().length, 0);
    assert.equal(s.audio.paused, false);

    s.vinyl.setPaused(false);
    assert.deepEqual(s.running(), spinning);
});

test('壁纸暂停期间才开始放歌：唱片先不转，恢复后再转', async (t) => {
    const s = setup(t);
    s.vinyl.setPaused(true);
    await s.playSong();
    assert.equal(s.audio.paused, false);
    assert.equal(s.running().length, 0);

    s.vinyl.setPaused(false);
    assert.equal(s.running().length, 1);
});

test('壁纸暂停期间自动换到下一首：波形条仍然停着，恢复后再动', async (t) => {
    const s = setup(t);
    await s.playSong();
    s.vinyl.setPaused(true);
    assert.equal(s.cssPaused(), true);

    s.vinyl.setConfig({ enabled: true, playing: true, playlist: [{ path: 'a.mp3', name: 'a' }, { path: 'b.mp3', name: 'b' }], current: 'b.mp3', playMode: 'list' });
    assert.equal(s.cssPaused(), true);

    s.vinyl.setPaused(false);
    assert.equal(s.cssPaused(), false);
});

test('壁纸暂停：唱臂不跟着进度动，恢复后跟上', async (t) => {
    const s = setup(t);
    await s.playSong();
    const arm = s.armTransform();

    s.vinyl.setPaused(true);
    s.audio.playedTo(SONG_SECONDS / 2);
    assert.equal(s.armTransform(), arm);

    s.vinyl.setPaused(false);
    s.audio.playedTo(SONG_SECONDS / 2 + 1);
    assert.notEqual(s.armTransform(), arm);
});
