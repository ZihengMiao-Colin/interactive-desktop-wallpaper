/**
 * unused-files.js — 启动时清理上次没删掉的素材
 *
 * 移除元素、更换解锁动画时，视频可能正被占用删不掉，留到下次启动再删：
 * custom_elements/、unlock_animation/ 里配置没引用的文件都算没用了。
 * 配置和备份都坏过（keepUnusedFiles，见 store.js 的 _recoverConfig）就不清理：没引用不代表用户不要。
 */

'use strict';

const { cleanupOrphanFiles } = require('./elements/library');
const { cleanupUnlockFiles } = require('./unlock-animation/files');

/**
 * @param {import('./store').AppStore} store
 * @returns {string[]} 删除的文件名
 */
function cleanupUnusedFiles(store) {
    const { customElements, unlockAnimation, keepUnusedFiles } = store.getConfig();
    if (keepUnusedFiles) return [];
    return [
        ...cleanupOrphanFiles(store.getElementsDir(), customElements.library),
        ...cleanupUnlockFiles(store.getUnlockAnimationDir(), unlockAnimation),
    ];
}

module.exports = { cleanupUnusedFiles };
