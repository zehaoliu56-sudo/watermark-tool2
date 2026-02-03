/**
 * State Management
 */
const state = {
    images: [], // Array of { file, dataUrl, processedUrl, width, height }
    activeIndex: 0,
    config: {
        type: 'text',       // 'text' | 'image'
        text: '加了个水印',
        wmImage: null,      // { imgObj, src, name }
        size: 40,           // px or scale
        color: '#ffffff',
        opacity: 0.5,
        rotate: -45,         // degrees
        layout: 'tiled',     // 'single' | 'tiled'
        gap: 150             // px, for tiled layout
    }
};

/**
 * Elements
 */
const els = {
    steps: [document.getElementById('step-1'), document.getElementById('step-2'), document.getElementById('step-3')],
    views: {
        upload: document.getElementById('view-upload'),
        editor: document.getElementById('view-editor')
    },
    canvas: document.getElementById('watermark-canvas'),
    dropZone: document.getElementById('drop-zone'),
    fileInput: document.getElementById('file-input'),
    btnSelect: document.getElementById('btn-select-files'),
    thumbnails: document.getElementById('thumbnails-container'),
    inputs: {
        text: document.getElementById('wm-text'),
        size: document.getElementById('wm-size'),
        color: document.getElementById('wm-color'),
        opacity: document.getElementById('wm-opacity'),
        gap: document.getElementById('wm-gap'),
        radiosRotate: document.getElementsByName('rotate'),
        radiosLayout: document.getElementsByName('layout'),
        tabs: document.querySelectorAll('.tab-btn'),
        wmFileInput: document.getElementById('wm-file-input'),
        btnUploadWm: document.getElementById('btn-upload-wm')
    },
    groups: {
        text: document.getElementById('group-text'),
        image: document.getElementById('group-image'),
        color: document.getElementById('group-color'),
        gap: document.getElementById('group-gap')
    },
    displays: {
        size: document.getElementById('val-size'),
        opacity: document.getElementById('val-opacity'),
        gap: document.getElementById('val-gap'),
        count: document.getElementById('count-badge'),
        wmPreview: document.getElementById('wm-image-preview')
    },
    btnReupload: document.getElementById('btn-reupload'),
    btnDownload: document.getElementById('btn-download-all'),
    colorValue: document.querySelector('.color-value')
};

// Canvas Context
const ctx = els.canvas.getContext('2d');

/**
 * Initialization
 */
function init() {
    bindEvents();
    resizeCanvasContainer();
    window.addEventListener('resize', resizeCanvasContainer);
}

/**
 * Event Listeners
 */
function bindEvents() {
    // Upload Flow (Main Images)
    els.btnSelect.addEventListener('click', () => els.fileInput.click());
    els.fileInput.addEventListener('change', handleFileSelect);

    // Drag & Drop
    els.dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        els.dropZone.classList.add('drag-over');
    });
    els.dropZone.addEventListener('dragleave', () => els.dropZone.classList.remove('drag-over'));
    els.dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        els.dropZone.classList.remove('drag-over');
        handleFiles(e.dataTransfer.files);
    });

    // Tab Switching
    els.inputs.tabs.forEach(btn => {
        btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Watermark Image Upload
    els.inputs.btnUploadWm.addEventListener('click', () => els.inputs.wmFileInput.click());
    els.inputs.wmFileInput.addEventListener('change', handleWmFileSelect);

    // Control Inputs
    els.inputs.text.addEventListener('input', (e) => updateConfig('text', e.target.value));

    els.inputs.size.addEventListener('input', (e) => {
        els.displays.size.textContent = e.target.value;
        updateConfig('size', parseInt(e.target.value));
    });

    els.inputs.color.addEventListener('input', (e) => {
        if (els.displays.colorValue) {
            els.displays.colorValue.textContent = e.target.value.toUpperCase();
        }
        updateConfig('color', e.target.value);
    });

    els.inputs.opacity.addEventListener('input', (e) => {
        els.displays.opacity.textContent = `${e.target.value}%`;
        updateConfig('opacity', parseInt(e.target.value) / 100);
    });

    els.inputs.radiosRotate.forEach(r => {
        r.addEventListener('change', (e) => updateConfig('rotate', parseInt(e.target.value)));
    });

    els.inputs.radiosLayout.forEach(r => {
        r.addEventListener('change', (e) => {
            updateConfig('layout', e.target.value);
            toggleGapControl(e.target.value === 'tiled');
        });
    });

    els.inputs.gap.addEventListener('input', (e) => {
        els.displays.gap.textContent = e.target.value < 150 ? '密' : (e.target.value > 300 ? '疏' : '中');
        updateConfig('gap', parseInt(e.target.value));
    });

    // Actions
    // btnReupload now serves as "Add Images"
    if (els.btnReupload) {
        els.btnReupload.removeEventListener('click', resetApp); // To be safe
        els.btnReupload.addEventListener('click', () => els.fileInput.click());
    }
    els.btnDownload.addEventListener('click', downloadAll);
}

/**
 * Logic: Tab Switching
 */
function switchTab(type) {
    state.config.type = type;

    // Update Tab UI
    els.inputs.tabs.forEach(btn => {
        if (btn.dataset.tab === type) btn.classList.add('active');
        else btn.classList.remove('active');
    });

    // Toggle Controls
    if (type === 'text') {
        els.groups.text.style.display = 'flex';
        els.groups.image.style.display = 'none';
        els.groups.color.style.display = 'flex';
    } else {
        els.groups.text.style.display = 'none';
        els.groups.image.style.display = 'flex';
        els.groups.color.style.display = 'none';
    }

    renderCurrentCanvas();
}

/**
 * File Handling: Watermark Image
 */
async function handleWmFileSelect(e) {
    const file = e.target.files[0];
    if (!file) return;

    try {
        const dataUrl = await readFileAsDataURL(file);
        const imgObj = await loadImage(dataUrl);

        state.config.wmImage = {
            src: dataUrl,
            imgObj: imgObj,
            name: file.name
        };

        // Update UI Preview
        const preview = els.displays.wmPreview;
        preview.style.display = 'flex';
        preview.querySelector('img').src = dataUrl;
        preview.querySelector('span').textContent = file.name;

        renderCurrentCanvas();
    } catch (err) {
        console.error('Failed to load watermark image', err);
        alert('加载水印图片失败');
    }
}

/**
 * File Handling: Main Images
 */
function handleFileSelect(e) {
    handleFiles(e.target.files);
    e.target.value = ''; // Reset to allow re-selection
}

async function handleFiles(fileList) {
    if (!fileList || fileList.length === 0) return;

    const files = Array.from(fileList).filter(f => f.type.startsWith('image/'));
    if (files.length === 0) {
        alert('请选择有效的图片文件 (JPG, PNG, WebP)');
        return;
    }

    const isAppend = els.views.editor.classList.contains('active');
    if (!isAppend) {
        state.images = [];
        state.activeIndex = 0;
    }

    // Load all images
    for (const file of files) {
        try {
            const dataUrl = await readFileAsDataURL(file);
            const imgObj = await loadImage(dataUrl);
            state.images.push({
                file: file,
                dataUrl: dataUrl,
                imgObj: imgObj,
                width: imgObj.width,
                height: imgObj.height
            });
        } catch (err) {
            console.error('Failed to load image', file.name, err);
        }
    }

    if (state.images.length > 0) {
        transitionToEditor();
        renderThumbnails(); // Force refresh for append scenarios
        els.displays.count.textContent = `(${state.images.length})`;
    }
}

function readFileAsDataURL(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(e.target.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

function loadImage(src) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
    });
}

/**
 * UI State Transitions
 */
function transitionToEditor() {
    els.views.upload.classList.remove('active');
    els.views.editor.classList.add('active');

    updateSteps(2);
    renderThumbnails();
    renderCurrentCanvas();
    els.displays.count.textContent = `(${state.images.length})`;
}

function resetApp() {
    state.images = [];
    els.fileInput.value = '';
    els.views.editor.classList.remove('active');
    els.views.upload.classList.add('active');
    updateSteps(1);
    // Note: We retain config (like loaded watermark) for convenience
}

function updateSteps(stepNum) {
    els.steps.forEach((s, idx) => {
        if (idx + 1 <= stepNum) s.classList.add('active');
        else s.classList.remove('active');
    });
}

function toggleGapControl(show) {
    els.groups.gap.style.display = show ? 'flex' : 'none';
}

/**
 * Thumbnails
 */
function renderThumbnails() {
    els.thumbnails.innerHTML = '';
    state.images.forEach((imgItem, idx) => {
        const div = document.createElement('div');
        div.className = `thumb-item ${idx === state.activeIndex ? 'active' : ''}`;
        div.onclick = () => setActiveImage(idx);

        const img = document.createElement('img');
        img.src = imgItem.dataUrl;

        div.appendChild(img);
        els.thumbnails.appendChild(div);
    });
}

function setActiveImage(idx) {
    state.activeIndex = idx;

    // Update thumbnail visual state
    const thumbs = els.thumbnails.querySelectorAll('.thumb-item');
    thumbs.forEach((t, i) => {
        if (i === idx) t.classList.add('active');
        else t.classList.remove('active');
    });

    renderCurrentCanvas();
}

/**
 * config updates
 */
function updateConfig(key, value) {
    state.config[key] = value;
    renderCurrentCanvas();
}

/**
 * Rendering Logic
 */
function resizeCanvasContainer() {
    if (state.images.length > 0) {
        renderCurrentCanvas();
    }
}

function renderCurrentCanvas() {
    if (state.images.length === 0) return;
    const current = state.images[state.activeIndex];

    els.canvas.width = current.width;
    els.canvas.height = current.height;

    ctx.clearRect(0, 0, els.canvas.width, els.canvas.height);
    ctx.drawImage(current.imgObj, 0, 0);

    drawWatermark(ctx, els.canvas.width, els.canvas.height);
}

function drawWatermark(context, width, height) {
    const { type, text, wmImage, size, color, opacity, rotate, layout, gap } = state.config;

    context.save();
    context.globalAlpha = opacity;

    // Determine dimensions to draw
    let drawWidth, drawHeight;

    if (type === 'image') {
        if (!wmImage || !wmImage.imgObj) {
            context.restore();
            return; // No image, draw nothing
        }
        // Calculate image size maintaining aspect ratio
        const aspect = wmImage.imgObj.width / wmImage.imgObj.height;
        drawWidth = size; // Slider value = width
        drawHeight = drawWidth / aspect;
    } else {
        // Text Configuration
        context.fillStyle = color;
        context.font = `bold ${size}px Arial, sans-serif`;
        context.textBaseline = 'middle';
        context.textAlign = 'center';

        const metrics = context.measureText(text);
        drawWidth = metrics.width;
        drawHeight = size; // Text height approx
    }

    // Helper to draw the actual item at (0,0)
    const drawItem = () => {
        if (type === 'image') {
            // Draw image centered at 0,0
            context.drawImage(wmImage.imgObj, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
        } else {
            // Draw text centered at 0,0
            // Add stroke for visibility on light backgrounds
            context.lineWidth = Math.max(1, size / 25);
            context.strokeStyle = 'rgba(0,0,0,0.8)';
            context.lineJoin = 'round';
            context.strokeText(text, 0, 0);

            context.fillText(text, 0, 0);
        }
    };

    if (layout === 'single') {
        context.translate(width / 2, height / 2);
        context.rotate((rotate * Math.PI) / 180);
        drawItem();
    } else {
        // Tiled
        // If it's single text, textWidth + gap. If image, drawWidth + gap.
        // We use drawWidth/Height calculated above.

        const stepX = drawWidth + gap;
        const stepY = drawHeight + gap;

        // Grid coverage
        // We need to cover the whole canvas even when rotated.
        // A simple heuristic is to expand the grid bounds.
        // Or cleaner: calculate the bounding box of the rotated canvas.
        // For simplicity, we just add padding.

        const diag = Math.sqrt(width * width + height * height);
        const cols = Math.ceil(diag / stepX) + 2;
        const rows = Math.ceil(diag / stepY) + 2;

        const startX = (width - cols * stepX) / 2;
        const startY = (height - rows * stepY) / 2;

        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const x = startX + c * stepX;
                const y = startY + r * stepY;

                context.save();
                context.translate(x, y);
                context.rotate((rotate * Math.PI) / 180);
                drawItem();
                context.restore();
            }
        }
    }

    context.restore();
}

/**
 * Export
 */
async function downloadAll() {
    updateSteps(3);

    if (state.images.length === 1) {
        const current = state.images[0];
        const blob = await getCanvasBlob(current);
        saveAs(blob, `watermarked_${current.file.name}`);
    } else {
        const zip = new JSZip();
        for (let i = 0; i < state.images.length; i++) {
            const imgData = state.images[i];

            // Create offscreen canvas
            const tempCanvas = document.createElement('canvas');
            tempCanvas.width = imgData.width;
            tempCanvas.height = imgData.height;
            const tCtx = tempCanvas.getContext('2d');

            // Draw original
            tCtx.drawImage(imgData.imgObj, 0, 0);

            // Draw watermark
            drawWatermark(tCtx, imgData.width, imgData.height);

            const blob = await new Promise(r => tempCanvas.toBlob(r, imgData.file.type));
            zip.file(`watermarked_${imgData.file.name}`, blob);
        }

        const content = await zip.generateAsync({ type: "blob" });
        saveAs(content, "watermarked_images.zip");
    }

    setTimeout(() => {
        updateSteps(2);
    }, 2000);
}

function getCanvasBlob(imgItem) {
    if (state.images[state.activeIndex] === imgItem) {
        return new Promise(resolve => els.canvas.toBlob(resolve, imgItem.file.type));
    } else {
        const c = document.createElement('canvas');
        c.width = imgItem.width;
        c.height = imgItem.height;
        const cx = c.getContext('2d');
        cx.drawImage(imgItem.imgObj, 0, 0);
        drawWatermark(cx, imgItem.width, imgItem.height);
        return new Promise(resolve => c.toBlob(resolve, imgItem.file.type));
    }
}

// Kickoff
init();
