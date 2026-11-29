(function () {
    'use strict';

    const APP_VERSION = '1.0';
    const SETTINGS_KEY = 'imagecompressor-settings';
    const DEFAULT_QUALITY = 0.85; // 目標サイズを決めていないときの JPEG / WebP の画質
    const MAX_QUALITY = 0.95;
    const MIN_QUALITY = 0.3;

    // ---- アイコン ----
    const ICON_PATHS = {
        logo: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>',
        upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M17 8l-5-5-5 5"/><path d="M12 3v12"/>',
        download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/>',
        archive: '<rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>',
        trash: '<path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
        x: '<path d="M6 6l12 12M18 6L6 18"/>',
        alert: '<circle cx="12" cy="12" r="9"/><path d="M12 8v5"/><path d="M12 16h.01"/>',
    };
    function icon(name) {
        return '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON_PATHS[name] + '</svg>';
    }
    function fillIcons(root) {
        root.querySelectorAll('[data-icon]').forEach((el) => { el.innerHTML = icon(el.dataset.icon); });
    }

    // ---- 要素 ----
    const $ = (id) => document.getElementById(id);
    const els = {
        drop: $('drop'), fileInput: $('fileInput'), formatSeg: $('formatSeg'), formatHint: $('formatHint'),
        useMaxSide: $('useMaxSide'), maxSide: $('maxSide'), sideChips: $('sideChips'),
        useTarget: $('useTarget'), targetSize: $('targetSize'), targetUnit: $('targetUnit'),
        results: $('results'), list: $('list'), summary: $('summary'), saveAll: $('saveAll'), clearAll: $('clearAll'),
        version: $('version'), toast: $('toast'),
    };

    // ---- 設定 ----
    const settings = Object.assign(
        { format: 'original', useMaxSide: false, maxSide: 1920, useTarget: false, targetSize: 500, targetUnit: 'KB' },
        loadSettings()
    );
    function loadSettings() {
        try { return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}; } catch { return {}; }
    }
    function saveSettings() {
        try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* 保存できなくても動かす */ }
    }

    // この端末のブラウザが WebP で保存できるか（古い Safari は PNG になってしまう）
    let webpSupported = true;
    function checkWebp() {
        const c = document.createElement('canvas');
        c.width = c.height = 1;
        webpSupported = c.toDataURL('image/webp').startsWith('data:image/webp');
    }

    // ---- 形式・名前 ----
    const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
    const FORMAT_NAME = { 'image/jpeg': 'JPEG', 'image/png': 'PNG', 'image/webp': 'WebP' };
    function outputType(file) {
        if (settings.format !== 'original') {
            if (settings.format === 'image/webp' && !webpSupported) return 'image/jpeg';
            return settings.format;
        }
        if (EXT[file.type] && (file.type !== 'image/webp' || webpSupported)) return file.type;
        // GIF・BMP・AVIF などは、透明を残せる形式で保存する
        return webpSupported ? 'image/webp' : 'image/png';
    }
    function outName(name, type) {
        const base = name.replace(/\.[^.\\/]+$/, '') || 'image';
        return base + '.' + EXT[type];
    }
    function formatBytes(n) {
        if (n < 1024) return n + ' B';
        if (n < 1024 * 1024) return (n / 1024).toFixed(n < 10 * 1024 ? 1 : 0) + ' KB';
        return (n / 1024 / 1024).toFixed(2) + ' MB';
    }
    function targetBytes() {
        if (!settings.useTarget) return 0;
        const v = Number(settings.targetSize);
        if (!(v > 0)) return 0;
        return Math.round(v * (settings.targetUnit === 'MB' ? 1024 * 1024 : 1024));
    }
    function maxSide() {
        if (!settings.useMaxSide) return 0;
        const v = Math.round(Number(settings.maxSide));
        return v >= 16 ? v : 0;
    }

    // ---- 読み込みと圧縮 ----
    async function decode(file) {
        if ('createImageBitmap' in window) {
            try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* 下の方法で読む */ }
        }
        const url = URL.createObjectURL(file);
        try {
            const img = new Image();
            img.src = url;
            await img.decode();
            return img;
        } finally {
            URL.revokeObjectURL(url);
        }
    }
    const sizeOf = (src) => ({ w: src.naturalWidth || src.width, h: src.naturalHeight || src.height });

    function render(src, w, h, type, quality) {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        if (type === 'image/jpeg') { // JPEG は透明を持てないので、透明な所は白にする
            ctx.fillStyle = '#fff';
            ctx.fillRect(0, 0, w, h);
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(src, 0, 0, w, h);
        return new Promise((resolve, reject) => {
            c.toBlob((b) => {
                c.width = c.height = 0; // メモリを早めに返す
                b ? resolve(b) : reject(new Error('画像を作れませんでした'));
            }, type, type === 'image/png' ? undefined : quality);
        });
    }

    // 決めた大きさで、目標サイズに収まる一番高い画質を探す（収まらなければ null）
    async function bestQuality(src, w, h, type, target) {
        const top = await render(src, w, h, type, MAX_QUALITY);
        if (top.size <= target) return { blob: top, quality: MAX_QUALITY };
        let lo = MIN_QUALITY, hi = MAX_QUALITY, best = null;
        const low = await render(src, w, h, type, lo);
        if (low.size > target) return { blob: low, quality: lo, over: true };
        best = { blob: low, quality: lo };
        for (let i = 0; i < 6; i++) {
            const q = (lo + hi) / 2;
            const b = await render(src, w, h, type, q);
            if (b.size <= target) { best = { blob: b, quality: q }; lo = q; } else { hi = q; }
        }
        return best;
    }

    async function compress(file) {
        const src = await decode(file);
        try {
            const { w: ow, h: oh } = sizeOf(src);
            const type = outputType(file);
            const limit = maxSide();
            const target = targetBytes();
            let scale = limit && Math.max(ow, oh) > limit ? limit / Math.max(ow, oh) : 1;
            const dims = (s) => ({ w: Math.max(1, Math.round(ow * s)), h: Math.max(1, Math.round(oh * s)) });

            // 形式も大きさも変えず、元のファイルがすでに目標以下なら、そのまま使う
            if (scale === 1 && type === file.type && target && file.size <= target) {
                return { blob: file, type, w: ow, h: oh, ow, oh, kept: true };
            }

            let result;
            if (!target) {
                const { w, h } = dims(scale);
                result = { blob: await render(src, w, h, type, DEFAULT_QUALITY), w, h };
            } else {
                // 収まるまで画質を下げ、それでも大きければ縮める
                for (let round = 0; round < 12; round++) {
                    const { w, h } = dims(scale);
                    let r;
                    if (type === 'image/png') {
                        const b = await render(src, w, h, type);
                        r = { blob: b, over: b.size > target };
                    } else {
                        r = await bestQuality(src, w, h, type, target);
                    }
                    result = { blob: r.blob, w, h, quality: r.quality };
                    if (!r.over || (w <= 16 && h <= 16)) { result.over = r.over; break; }
                    // 大きさはおおよそ面積に比例するので、その分だけ縮める（少し余分に）
                    const ratio = Math.sqrt(target / r.blob.size) * 0.92;
                    scale *= Math.min(0.9, Math.max(0.3, ratio));
                    result.over = true;
                }
            }

            // 形式も大きさも同じで、元のほうが小さいなら、元のファイルを使う
            if (result.w === ow && result.h === oh && type === file.type && file.size <= result.blob.size) {
                return { blob: file, type, w: ow, h: oh, ow, oh, kept: true };
            }
            return Object.assign(result, { type, ow, oh });
        } finally {
            if (src.close) src.close();
        }
    }

    // ---- 一覧 ----
    let items = [];
    let nextId = 1;
    let runToken = 0; // 設定を変えたら、前の処理の結果は捨てる
    let busy = false;

    function addFiles(fileList) {
        const files = [...fileList].filter((f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(f.name));
        const skipped = fileList.length - files.length;
        if (skipped > 0) toast(skipped + ' 個のファイルは画像ではないので外しました');
        if (!files.length) return;
        for (const f of files) {
            const item = { id: nextId++, file: f, thumb: URL.createObjectURL(f), status: 'wait', result: null, error: null, w: 0, h: 0 };
            items.push(item);
            els.list.appendChild(buildRow(item));
        }
        els.results.hidden = false;
        updateSummary();
        processQueue();
    }

    function buildRow(item) {
        const li = document.createElement('li');
        li.className = 'item';
        li.dataset.id = item.id;
        li.innerHTML =
            '<img class="thumb" alt="" loading="lazy">' +
            '<div class="info">' +
            '  <div class="name"></div>' +
            '  <div class="sizes"><span class="before"></span><span class="arrow">→</span><span class="after"></span></div>' +
            '  <div class="note"></div>' +
            '</div>' +
            '<div class="badge"></div>' +
            '<div class="actions">' +
            '  <button type="button" class="icon-btn save" aria-label="保存" title="保存">' + icon('download') + '</button>' +
            '  <button type="button" class="icon-btn remove" aria-label="一覧から外す" title="一覧から外す">' + icon('x') + '</button>' +
            '</div>';
        li.querySelector('.thumb').src = item.thumb;
        li.querySelector('.name').textContent = item.file.name;
        li.querySelector('.save').addEventListener('click', () => saveOne(item));
        li.querySelector('.remove').addEventListener('click', () => removeItem(item));
        updateRow(item, li);
        return li;
    }

    function rowOf(item) { return els.list.querySelector('[data-id="' + item.id + '"]'); }

    function updateRow(item, li = rowOf(item)) {
        if (!li) return;
        const r = item.result;
        const before = formatBytes(item.file.size) + (item.w ? '（' + item.w + '×' + item.h + '）' : '');
        li.querySelector('.before').textContent = before;
        const after = li.querySelector('.after');
        const note = li.querySelector('.note');
        const badge = li.querySelector('.badge');
        const save = li.querySelector('.save');
        li.classList.toggle('is-busy', item.status === 'busy' || item.status === 'wait');
        li.classList.toggle('is-error', item.status === 'error');
        save.disabled = item.status !== 'done';
        badge.className = 'badge';
        note.innerHTML = '';
        if (item.status === 'wait' || item.status === 'busy') {
            after.textContent = item.status === 'busy' ? '処理中…' : '待っています';
            badge.textContent = '';
            return;
        }
        if (item.status === 'error') {
            after.textContent = '';
            badge.textContent = '';
            note.innerHTML = icon('alert') + '<span></span>';
            note.querySelector('span').textContent = item.error;
            return;
        }
        after.textContent = formatBytes(r.blob.size) + '（' + r.w + '×' + r.h + '）';
        const diff = 1 - r.blob.size / item.file.size;
        if (r.kept) {
            badge.textContent = '元のまま';
            badge.classList.add('same');
        } else if (diff >= 0) {
            badge.textContent = '−' + Math.round(diff * 100) + '%';
            badge.classList.add('good');
        } else {
            badge.textContent = '+' + Math.round(-diff * 100) + '%';
            badge.classList.add('bad');
        }
        const notes = [FORMAT_NAME[r.type]];
        if (r.kept) notes.push('元のファイルのほうが小さいので、そのまま使います');
        if (r.over) notes.push('目標のサイズまで小さくできませんでした');
        note.textContent = notes.join(' ・ ');
        if (r.over) note.classList.add('warn'); else note.classList.remove('warn');
    }

    async function processQueue() {
        if (busy) return;
        busy = true;
        const token = runToken;
        try {
            for (;;) {
                if (token !== runToken) break;
                const item = items.find((i) => i.status === 'wait');
                if (!item) break;
                item.status = 'busy';
                updateRow(item);
                try {
                    const r = await compress(item.file);
                    if (token !== runToken || !items.includes(item)) continue;
                    item.result = r;
                    item.status = 'done';
                    item.w = r.ow;
                    item.h = r.oh;
                } catch (e) {
                    if (token !== runToken) continue;
                    item.status = 'error';
                    item.error = 'この画像は読み込めませんでした（このブラウザが対応していない形式の可能性があります）';
                }
                updateRow(item);
                updateSummary();
            }
        } finally {
            busy = false;
        }
        if (token !== runToken) processQueue();
    }

    function reprocessAll() {
        if (!items.length) return;
        runToken++;
        for (const item of items) { item.status = 'wait'; item.result = null; updateRow(item); }
        updateSummary();
        processQueue();
    }

    function removeItem(item) {
        items = items.filter((i) => i !== item);
        URL.revokeObjectURL(item.thumb);
        const li = rowOf(item);
        if (li) li.remove();
        if (!items.length) els.results.hidden = true;
        updateSummary();
    }

    function clearAll() {
        runToken++;
        for (const i of items) URL.revokeObjectURL(i.thumb);
        items = [];
        els.list.innerHTML = '';
        els.results.hidden = true;
        updateSummary();
    }

    function updateSummary() {
        const done = items.filter((i) => i.status === 'done');
        const pending = items.filter((i) => i.status === 'wait' || i.status === 'busy').length;
        const before = done.reduce((s, i) => s + i.file.size, 0);
        const after = done.reduce((s, i) => s + i.result.blob.size, 0);
        let text = items.length + ' 枚';
        if (done.length) {
            const pct = before ? Math.round((1 - after / before) * 100) : 0;
            text += '　合計 ' + formatBytes(before) + ' → <strong>' + formatBytes(after) + '</strong>'
                + (pct >= 0 ? '（' + pct + '% 小さく）' : '（' + -pct + '% 大きく）');
        }
        if (pending) text += '　<span class="muted">あと ' + pending + ' 枚 処理中</span>';
        els.summary.innerHTML = text;
        els.saveAll.disabled = !done.length || pending > 0;
    }

    // ---- 保存 ----
    function download(blob, name) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    }

    function saveOne(item) {
        if (item.status !== 'done') return;
        download(item.result.blob, outName(item.file.name, item.result.type));
    }

    async function saveAll() {
        const done = items.filter((i) => i.status === 'done');
        if (!done.length) return;
        if (done.length === 1) { saveOne(done[0]); return; }
        const used = new Set();
        const entries = done.map((i) => {
            let name = outName(i.file.name, i.result.type);
            if (used.has(name.toLowerCase())) {
                const dot = name.lastIndexOf('.');
                let n = 2;
                while (used.has((name.slice(0, dot) + ' (' + n + ')' + name.slice(dot)).toLowerCase())) n++;
                name = name.slice(0, dot) + ' (' + n + ')' + name.slice(dot);
            }
            used.add(name.toLowerCase());
            return { name, blob: i.result.blob };
        });
        els.saveAll.disabled = true;
        try {
            const zip = await Zip.build(entries);
            const d = new Date();
            const pad = (n) => String(n).padStart(2, '0');
            download(zip, 'images-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + '.zip');
        } catch {
            toast('ZIP を作れませんでした');
        } finally {
            updateSummary();
        }
    }

    // ---- 通知 ----
    let toastTimer = 0;
    function toast(msg) {
        els.toast.textContent = msg;
        els.toast.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => els.toast.classList.remove('show'), 3000);
    }

    // ---- 設定の画面 ----
    function renderSettings() {
        els.formatSeg.querySelectorAll('button').forEach((b) => {
            const on = b.dataset.value === settings.format;
            b.classList.toggle('on', on);
            b.setAttribute('aria-checked', on);
        });
        const hints = {
            original: '元と同じ形式で保存します（GIF などは ' + (webpSupported ? 'WebP' : 'PNG') + ' にします）。',
            'image/jpeg': '写真に向いています。透明な所は白になります。',
            'image/webp': webpSupported ? 'JPEG より小さくなりやすく、透明も残せます。' : 'このブラウザは WebP で保存できないので、JPEG で保存します。',
            'image/png': '画質は落ちませんが、写真だと大きくなりがちです。',
        };
        els.formatHint.textContent = hints[settings.format];
        els.useMaxSide.checked = settings.useMaxSide;
        els.maxSide.value = settings.maxSide;
        els.maxSide.disabled = !settings.useMaxSide;
        els.sideChips.querySelectorAll('button').forEach((b) => {
            b.disabled = !settings.useMaxSide;
            b.classList.toggle('on', Number(b.dataset.v) === Number(settings.maxSide));
        });
        els.useTarget.checked = settings.useTarget;
        els.targetSize.value = settings.targetSize;
        els.targetUnit.value = settings.targetUnit;
        els.targetSize.disabled = els.targetUnit.disabled = !settings.useTarget;
    }

    let changeTimer = 0;
    function changed(immediate) {
        saveSettings();
        renderSettings();
        clearTimeout(changeTimer);
        changeTimer = setTimeout(reprocessAll, immediate ? 0 : 500);
    }

    function bindSettings() {
        els.formatSeg.addEventListener('click', (e) => {
            const b = e.target.closest('button');
            if (!b || b.dataset.value === settings.format) return;
            settings.format = b.dataset.value;
            changed(true);
        });
        els.useMaxSide.addEventListener('change', () => { settings.useMaxSide = els.useMaxSide.checked; changed(true); });
        els.maxSide.addEventListener('input', () => { settings.maxSide = els.maxSide.value; saveSettings(); clearTimeout(changeTimer); changeTimer = setTimeout(() => { renderSettings(); reprocessAll(); }, 600); });
        els.sideChips.addEventListener('click', (e) => {
            const b = e.target.closest('button');
            if (!b) return;
            settings.maxSide = Number(b.dataset.v);
            changed(true);
        });
        els.useTarget.addEventListener('change', () => { settings.useTarget = els.useTarget.checked; changed(true); });
        els.targetSize.addEventListener('input', () => { settings.targetSize = els.targetSize.value; saveSettings(); clearTimeout(changeTimer); changeTimer = setTimeout(reprocessAll, 600); });
        els.targetUnit.addEventListener('change', () => { settings.targetUnit = els.targetUnit.value; changed(true); });
    }

    function bindInput() {
        els.fileInput.addEventListener('change', () => {
            addFiles(els.fileInput.files);
            els.fileInput.value = '';
        });
        els.drop.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); els.fileInput.click(); }
        });
        let depth = 0;
        window.addEventListener('dragenter', (e) => { e.preventDefault(); depth++; els.drop.classList.add('over'); });
        window.addEventListener('dragleave', () => { depth = Math.max(0, depth - 1); if (!depth) els.drop.classList.remove('over'); });
        window.addEventListener('dragover', (e) => e.preventDefault());
        window.addEventListener('drop', (e) => {
            e.preventDefault();
            depth = 0;
            els.drop.classList.remove('over');
            if (e.dataTransfer && e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
        });
        window.addEventListener('paste', (e) => {
            if (e.target.closest && e.target.closest('input, select, textarea')) return;
            const files = [...(e.clipboardData ? e.clipboardData.files : [])];
            if (!files.length) return;
            // 貼り付けた画像は名前が「image.png」になりがちなので、時刻を付ける
            const stamp = new Date().toTimeString().slice(0, 8).replace(/:/g, '');
            addFiles(files.map((f, i) => new File([f], 'paste-' + stamp + (files.length > 1 ? '-' + (i + 1) : '') + '.' + (EXT[f.type] || 'png'), { type: f.type })));
        });
        els.saveAll.addEventListener('click', saveAll);
        els.clearAll.addEventListener('click', clearAll);
    }

    function init() {
        fillIcons(document);
        checkWebp();
        els.version.textContent = 'v' + APP_VERSION;
        if (window.VersionHistory) VersionHistory.attach(els.version, 'version.json');
        renderSettings();
        bindSettings();
        bindInput();
        if ('serviceWorker' in navigator && location.protocol === 'https:') {
            navigator.serviceWorker.register('sw.js').catch(() => { /* オフラインに対応できないだけ */ });
        }
    }

    // テスト用に中の関数を出しておく
    window.ImageCompressor = { compress, settings, outName, formatBytes, addFiles, get items() { return items; } };
    init();
})();
