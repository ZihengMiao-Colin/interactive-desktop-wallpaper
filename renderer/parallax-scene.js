/**
 * parallax-scene.js — 背景场景：Pixi 应用、深度视差滤镜与壁纸 / 深度图纹理
 *
 * 原理：全屏精灵挂一个自定义滤镜。深度 t 的内容沿鼠标方向挪 mouse × (t − focus) × strength，
 * 深度等于对焦深度的地方完全不动，离得越远挪得越多，形成伪 3D 视差。
 * 片元着色器用光线步进找出每个像素实际显示的图片位置，近处的内容挪过来会盖住远处的。
 */

'use strict';

/** 渲染帧率上限 */
const MAX_FPS = 60;

/** 背景深度视差滤镜 */
class DepthParallaxFilter extends PIXI.Filter {
    constructor(imageTexture, depthTexture) {
        super(PARALLAX_VERTEX_SHADER, PARALLAX_FRAGMENT_SHADER, {
            uImage: imageTexture,
            uDepth: depthTexture,
            uDepthSize: new Float32Array([1.0, 1.0]),
            uMouse: new Float32Array([0.0, 0.0]),
            uStrength: 0.025,
            uFocus: 0.50,
            uCoverScale: new Float32Array([1.0, 1.0]),
            uCoverOffset: new Float32Array([0.0, 0.0]),
            uCropMin: new Float32Array([0.001, 0.001]),
            uCropMax: new Float32Array([0.999, 0.999]),
        });
    }
}

const Scene = (() => {
    const app = new PIXI.Application({
        width: window.innerWidth,
        height: window.innerHeight,
        backgroundColor: 0x000000,
        antialias: true,
        resolution: window.devicePixelRatio || 1,
        autoDensity: true,
        resizeTo: window,
    });
    // 壁纸不需要跟着高刷新率屏幕（比如 240Hz）满帧渲染，有动画时最多 60 帧
    app.ticker.maxFPS = MAX_FPS;
    // 用不到 Pixi 的鼠标事件（桌面上收不到鼠标，摆放窗口自己监听）。
    // 不关的话它按屏幕刷新率一直空转，app.ticker 停了也不停
    app.renderer.events.setTargetElement(null);
    document.body.appendChild(app.view);

    /** 背景全屏精灵（本身是白色贴图，画面完全由滤镜采样得到） */
    let screenSprite = null;
    let filter = null;
    let bgTexture = null;
    let depthTexture = null;
    let depthImage = null;
    let bgWidth = 0;
    let bgHeight = 0;
    let cover = { scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0 };
    /** 背景是视频时的视频壁纸对象（renderer/video-wallpaper.js），图片时为 null */
    let bgVideo = null;
    /** 壁纸效果：'depth' 按深度图视差（图片总是这个）| 'none' 不动 | 'pan' 整体平移 */
    let motion = 'depth';
    /** 整体平移时的最大位移（= 视差强度），cover 按它放大 */
    let panStrength = 0;
    /** 裁剪区域 { x, y, w, h }（shared/crop.js），没有裁剪时为 null */
    let crop = null;
    /** 裁剪让画面放大的比例（Shared.parallax.cropZoom），视差强度要乘上它 */
    let cropZoom = 1;

    /**
     * 加载图片。Windows 绝对路径在 Electron 里经 preload 读成 Data URL，
     * 其余（相对路径、data:、blob:、http:）直接交给 <img>。
     * @param {string} url
     * @returns {Promise<HTMLImageElement>}
     */
    function loadImage(url) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            const shortUrl = url.startsWith('data:') ? url.slice(0, 32) + '...' : url;
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error(`无法加载图片: ${shortUrl}`));

            const isLocalAbsolutePath = /^[a-zA-Z]:[\\/]/.test(url) || url.startsWith('\\\\');
            if (isElectron && isLocalAbsolutePath) {
                const dataUrl = window.electronAPI.readFileAsDataURL(url);
                if (dataUrl) {
                    img.src = dataUrl;
                    return;
                }
            }
            img.src = url;
        });
    }

    /**
     * 生成一张近似中性灰的占位深度图（深度图缺失时使用）。
     * 中心略亮，保留一点点视差感。
     */
    function createFallbackDepth(width, height) {
        const canvas = document.createElement('canvas');
        canvas.width = width || 1920;
        canvas.height = height || 1080;
        const ctx = canvas.getContext('2d');
        const gradient = ctx.createRadialGradient(
            canvas.width / 2, canvas.height / 2, 0,
            canvas.width / 2, canvas.height / 2, Math.max(canvas.width, canvas.height) * 0.6
        );
        gradient.addColorStop(0, 'rgb(140, 140, 140)');
        gradient.addColorStop(1, 'rgb(118, 118, 118)');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        console.log(`[Scene] 使用占位深度图 (${canvas.width}×${canvas.height})`);
        return canvas;
    }

    /** 1×1 全白深度图：视频壁纸"不动""整体平移"用，整张画面都在深度 1（配合 Shared.parallax.motionParams） */
    function createFlatDepth() {
        const canvas = document.createElement('canvas');
        canvas.width = 1;
        canvas.height = 1;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, 1, 1);
        return canvas;
    }

    /** 计算原图（有裁剪时是裁剪区域）以 Cover 方式铺满窗口时的 UV 缩放与偏移，并写入滤镜 */
    function updateCover() {
        // 用 window 尺寸而不是 app.screen：Pixi 的 resizeTo 会推迟到下一帧才更新 app.screen，
        // resize 事件里读到的还是旧尺寸（窗口从 0×0 变大时会算出 NaN）
        const screenW = window.innerWidth;
        const screenH = window.innerHeight;
        if (!screenW || !screenH) return;
        const imgW = bgWidth || screenW;
        const imgH = bgHeight || screenH;
        cover = Shared.parallax.cropCover(screenW, screenH, imgW, imgH, crop);
        cropZoom = Shared.parallax.cropZoom(screenW, screenH, imgW, imgH, crop);
        // 整体平移：画面放大一点，移到最边上也不露出边缘被拉伸的像素
        if (motion === 'pan') cover = Shared.parallax.panCover(cover, panStrength, crop);

        if (filter) {
            const [minX, minY, maxX, maxY] = Shared.parallax.cropBounds(crop);
            // 必须整体赋值数组，才能触发 Pixi UniformGroup 的脏标记
            filter.uniforms.uCoverScale = [cover.scaleX, cover.scaleY];
            filter.uniforms.uCoverOffset = [cover.offsetX, cover.offsetY];
            filter.uniforms.uCropMin = [minX, minY];
            filter.uniforms.uCropMax = [maxX, maxY];
        }
    }

    function makeTexture(source) {
        const texture = PIXI.Texture.from(source);
        texture.baseTexture.wrapMode = PIXI.WRAP_MODES.CLAMP;
        return texture;
    }

    /**
     * 加载（或更换）壁纸与深度图。首次调用会建好精灵和滤镜，之后只替换纹理并释放旧纹理。
     * @param {string} bgSource - 壁纸路径或 Data URL，加载失败会抛错
     * @param {string|null} depthSource - 深度图路径或 Data URL；为 null 或加载失败时用占位深度图
     * @param {{x: number, y: number, w: number, h: number}|null} [nextCrop] - 裁剪区域
     */
    async function load(bgSource, depthSource, nextCrop = null) {
        const bgImg = await loadImage(bgSource);

        let depthSrc = null;
        if (depthSource) {
            try {
                depthSrc = await loadImage(depthSource);
            } catch (err) {
                console.warn('[Scene] 深度图加载失败，改用占位深度图:', err.message);
            }
        }
        if (!depthSrc) depthSrc = createFallbackDepth(bgImg.naturalWidth, bgImg.naturalHeight);

        applySources({
            texture: makeTexture(bgImg),
            video: null,
            width: bgImg.naturalWidth,
            height: bgImg.naturalHeight,
            depthSrc,
            motion: 'depth',
            crop: nextCrop,
        });
    }

    /**
     * 加载（或更换）视频壁纸。旧的背景（图片或视频）会被释放。
     * @param {Awaited<ReturnType<typeof createVideoWallpaper>>} videoWallpaper
     * @param {{motion: 'depth'|'none'|'pan', depthSource: string|null, crop?: object|null}} options
     *   motion 为 'depth' 但没有深度图（比如缓存被清了）时按 'none' 播放
     */
    async function loadVideo(videoWallpaper, { motion: wanted, depthSource, crop: nextCrop = null }) {
        let nextMotion = wanted === 'depth' || wanted === 'pan' ? wanted : 'none';
        let depthSrc = null;
        if (nextMotion === 'depth') {
            try {
                depthSrc = depthSource ? await loadImage(depthSource) : null;
            } catch (err) {
                console.warn('[Scene] 视频壁纸的深度图加载失败:', err.message);
            }
            if (!depthSrc) {
                console.warn('[Scene] 视频壁纸没有深度图，按"不动"播放');
                nextMotion = 'none';
            }
        }
        const texture = videoWallpaper.texture;
        texture.baseTexture.wrapMode = PIXI.WRAP_MODES.CLAMP;
        applySources({
            texture,
            video: videoWallpaper,
            width: videoWallpaper.width,
            height: videoWallpaper.height,
            depthSrc: depthSrc || createFlatDepth(),
            motion: nextMotion,
            crop: nextCrop,
        });
    }

    /** 换上新的背景纹理和深度图，释放旧的（视频要整个销毁，图片纹理连同 GPU 资源一起释放） */
    function applySources({ texture, video, width, height, depthSrc, motion: nextMotion, crop: nextCrop }) {
        const oldBg = bgTexture;
        const oldVideo = bgVideo;
        const oldDepth = depthTexture;

        bgTexture = texture;
        bgVideo = video;
        motion = nextMotion;
        crop = nextCrop;
        depthTexture = makeTexture(depthSrc);
        // 光线步进在分支和循环里读深度图，读的时候算不出该用哪级 mipmap，所以深度图不要 mipmap
        depthTexture.baseTexture.mipmap = PIXI.MIPMAP_MODES.OFF;
        depthImage = depthSrc;
        bgWidth = width;
        bgHeight = height;

        if (!filter) {
            screenSprite = new PIXI.Sprite(PIXI.Texture.WHITE);
            screenSprite.width = window.innerWidth;
            screenSprite.height = window.innerHeight;
            filter = new DepthParallaxFilter(bgTexture, depthTexture);
            screenSprite.filters = [filter];
            app.stage.addChildAt(screenSprite, 0);
        } else {
            filter.uniforms.uImage = bgTexture;
            filter.uniforms.uDepth = depthTexture;
        }
        filter.uniforms.uDepthSize = getDepthSize();
        updateCover();

        // 新纹理已经挂上滤镜，旧纹理可以连同 GPU 资源一起释放
        if (oldVideo) oldVideo.destroy();
        else if (oldBg) oldBg.destroy(true);
        if (oldDepth) oldDepth.destroy(true);

        // 立刻出一帧：主进程可能紧接着发来暂停信号停掉 ticker，保证画面不留空白
        app.renderer.render(app.stage);
        console.log(`[Scene] 已加载${video ? '视频' : ''}壁纸 ${bgWidth}×${bgHeight}（${motion}），窗口 ${app.screen.width}×${app.screen.height}`);
    }

    /**
     * 设置视差参数。
     * @param {number} mouseX - 写入 uMouse 的值（已取反：鼠标右移时为负）
     * @param {number} mouseY
     * @param {number} strength - 着色器里的 uStrength
     * @param {number} focus - 对焦深度 0~1
     */
    function setParallax(mouseX, mouseY, strength, focus) {
        if (!filter) return;
        // 整体平移的放大比例跟着视差强度走
        if (motion === 'pan' && strength !== panStrength) {
            panStrength = strength;
            updateCover();
        }
        // 整体赋值数组，触发 Proxy setter
        filter.uniforms.uMouse = [mouseX, mouseY];
        filter.uniforms.uStrength = strength;
        filter.uniforms.uFocus = focus;
    }

    /** 深度图的像素尺寸（光线步进按它决定走几步） */
    function getDepthSize() {
        if (!depthImage) return [1, 1];
        return [depthImage.naturalWidth || depthImage.width, depthImage.naturalHeight || depthImage.height];
    }

    /** 在背景之上追加一个显示层 */
    function addLayer(displayObject) {
        app.stage.addChild(displayObject);
    }

    window.addEventListener('resize', () => {
        if (screenSprite) {
            screenSprite.width = window.innerWidth;
            screenSprite.height = window.innerHeight;
        }
        updateCover();
    });

    return {
        app,
        load,
        loadVideo,
        setParallax,
        /** 当前壁纸效果：'depth' | 'none' | 'pan' */
        getMotion: () => motion,
        /** 背景有没有真正的深度图（没有时元素不遮挡、不自动贴地） */
        hasDepth: () => motion === 'depth',
        /** 只画一帧（ticker 停着时视频出了新帧） */
        renderOnce: () => app.renderer.render(app.stage),
        addLayer,
        getCover: () => ({ ...cover }),
        /** 裁剪让画面放大的比例，视差强度乘上它，屏幕上的位移才和不裁时一样 */
        getCropZoom: () => cropZoom,
        /** 着色器取色的范围 [minX, minY, maxX, maxY] */
        getCropBounds: () => Shared.parallax.cropBounds(crop),
        getDepthTexture: () => depthTexture,
        getDepthSize,
        getDepthImage: () => depthImage,
    };
})();
