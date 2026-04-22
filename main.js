import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { VertexNormalsHelper } from 'three/addons/helpers/VertexNormalsHelper.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// ─── DOM refs ───────────────────────────────────────────────
const canvas = document.getElementById('canvas');
const fileListEl = document.getElementById('file-list');
const folderPathEl = document.getElementById('folder-path');
const loadingEl = document.getElementById('loading');
const loadingText = document.getElementById('loading-text');
const errorOverlay = document.getElementById('error-overlay');
const errorText = document.getElementById('error-text');
const diagPanel = document.getElementById('diagnostics');

const chkWire = document.getElementById('chk-wireframe');
const chkNormals = document.getElementById('chk-normals');
const chkDouble = document.getElementById('chk-doubleside');
const clrBg = document.getElementById('clr-bg');
const btnReset = document.getElementById('btn-reset-cam');

// Lighting DOM refs
const chkAmbient = document.getElementById('chk-ambient');
const rngAmbientInt = document.getElementById('rng-ambient-int');
const valAmbientInt = document.getElementById('val-ambient-int');
const clrAmbient = document.getElementById('clr-ambient');

const chkDir = document.getElementById('chk-dir');
const rngDirInt = document.getElementById('rng-dir-int');
const valDirInt = document.getElementById('val-dir-int');
const clrDir = document.getElementById('clr-dir');

const chkHemi = document.getElementById('chk-hemi');
const rngHemiInt = document.getElementById('rng-hemi-int');
const valHemiInt = document.getElementById('val-hemi-int');
const clrHemiSky = document.getElementById('clr-hemi-sky');
const clrHemiGround = document.getElementById('clr-hemi-ground');

const chkPoint = document.getElementById('chk-point');
const rngPointInt = document.getElementById('rng-point-int');
const valPointInt = document.getElementById('val-point-int');
const rngPointDist = document.getElementById('rng-point-dist');
const valPointDist = document.getElementById('val-point-dist');
const clrPoint = document.getElementById('clr-point');
const chkPointFollow = document.getElementById('chk-point-follow');

const rngExposure = document.getElementById('rng-exposure');
const valExposure = document.getElementById('val-exposure');
const selTonemap = document.getElementById('sel-tonemap');
const chkLightHelpers = document.getElementById('chk-light-helpers');
const chkAutoNormals = document.getElementById('chk-auto-normals');
const btnRecomputeNormals = document.getElementById('btn-recompute-normals');

// Stats DOM refs
const stFile = document.getElementById('st-file');
const stSize = document.getElementById('st-size');
const stLoad = document.getElementById('st-load');
const stFormat = document.getElementById('st-format');
const stDraco = document.getElementById('st-draco');
const stTris = document.getElementById('st-tris');
const stVerts = document.getElementById('st-verts');
const stDraw = document.getElementById('st-draw');
const stGeom = document.getElementById('st-geom');
const stMats = document.getElementById('st-mats');
const stTex = document.getElementById('st-tex');
const stNormals = document.getElementById('st-normals');
const stFps = document.getElementById('st-fps');
const stFrametime = document.getElementById('st-frametime');
const stGpuGeom = document.getElementById('st-gpu-geom');
const stRenderCalls = document.getElementById('st-render-calls');
const stTraffic = document.getElementById('st-traffic');

const filePanelSummary = document.getElementById('file-panel-summary');
const geoPanelSummary = document.getElementById('geo-panel-summary');
const perfPanelSummary = document.getElementById('perf-panel-summary');

const sparklineCanvas = document.getElementById('sparkline');
const sparklineCtx = sparklineCanvas.getContext('2d');

// ─── Three.js setup ─────────────────────────────────────────
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(clrBg.value);

const camera = new THREE.PerspectiveCamera(50, 1, 0.01, 10000);
camera.position.set(3, 2, 5);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;

// ─── Environment map (IBL for PBR materials) ───────────────
const pmremGenerator = new THREE.PMREMGenerator(renderer);
scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;

// ─── Lights ─────────────────────────────────────────────────
const ambientLight = new THREE.AmbientLight(0xffffff, 1.5);
scene.add(ambientLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 2.0);
dirLight.position.set(5, 10, 7);
scene.add(dirLight);

const hemiLight = new THREE.HemisphereLight(0xffffff, 0x444444, 0.8);
hemiLight.visible = false;
scene.add(hemiLight);

const pointLight = new THREE.PointLight(0xffffff, 1.0, 100);
pointLight.position.set(5, 5, 5);
pointLight.visible = false;
scene.add(pointLight);

// Light helpers
const dirLightHelper = new THREE.DirectionalLightHelper(dirLight, 2, 0xffff00);
dirLightHelper.visible = false;
scene.add(dirLightHelper);

const pointLightHelper = new THREE.PointLightHelper(pointLight, 1, 0x00ffff);
pointLightHelper.visible = false;
scene.add(pointLightHelper);

const hemiLightHelper = new THREE.HemisphereLightHelper(hemiLight, 2);
hemiLightHelper.visible = false;
scene.add(hemiLightHelper);

// Grid helper
const grid = new THREE.GridHelper(20, 40, 0x333355, 0x222244);
scene.add(grid);

// ─── Loaders ────────────────────────────────────────────────
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('/draco/');
const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(dracoLoader);

// ─── State ──────────────────────────────────────────────────
let currentModel = null;
let normalHelpers = [];
let savedCamTarget = new THREE.Vector3();
let savedCamPos = new THREE.Vector3(3, 2, 5);
let lastTriCount = 0;

// FPS tracking
const fpsHistory = new Array(60).fill(0);
let lastFrameTime = performance.now();
let frameCount = 0;
let fpsAccum = 0;
let lastFpsUpdate = performance.now();
let currentFps = 0;

// ─── Collapsible panels ────────────────────────────────────
document.querySelectorAll('.panel-header').forEach((header) => {
  const panel = header.parentElement;
  const key = panel.dataset.panel;
  // Restore collapsed state
  if (localStorage.getItem(`panel-${key}`) === 'collapsed') {
    panel.classList.add('collapsed');
  }
  header.addEventListener('click', () => {
    panel.classList.toggle('collapsed');
    localStorage.setItem(`panel-${key}`, panel.classList.contains('collapsed') ? 'collapsed' : 'open');
  });
});

// ─── Resize ─────────────────────────────────────────────────
function resize() {
  const container = document.getElementById('viewer-container');
  const w = container.clientWidth;
  const h = container.clientHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
new ResizeObserver(resize).observe(document.getElementById('viewer-container'));
resize();

// ─── File browser ───────────────────────────────────────────
async function loadFileList() {
  try {
    const res = await fetch('/api/files');
    const data = await res.json();
    if (data.error) {
      folderPathEl.textContent = data.error;
      return;
    }
    folderPathEl.textContent = data.folder;
    fileListEl.innerHTML = '';
    if (data.files.length === 0) {
      fileListEl.innerHTML = '<div style="color:#666;font-size:12px;padding:8px">No .gltf/.glb files found</div>';
      return;
    }
    for (const f of data.files) {
      const el = document.createElement('div');
      el.className = 'file-item';
      const subdir = f.path.includes('/') ? `<span class="subdir">${f.path.substring(0, f.path.lastIndexOf('/'))}/</span>` : '';
      el.innerHTML = `<span class="name">${subdir}${f.name}</span><span class="size">${(f.size / 1048576).toFixed(2)} MB</span>`;
      el.addEventListener('click', () => loadFile(f, el));
      fileListEl.appendChild(el);
    }
  } catch (err) {
    folderPathEl.textContent = 'Failed to connect to API server';
  }
}

// ─── Load glTF/GLB ─────────────────────────────────────────
async function loadFile(file, itemEl) {
  document.querySelectorAll('.file-item').forEach((e) => e.classList.remove('active'));
  itemEl?.classList.add('active');

  loadingEl.classList.remove('hidden');
  loadingText.textContent = `Loading ${file.name}…`;
  errorOverlay.classList.add('hidden');
  diagPanel.classList.add('hidden');

  if (currentModel) {
    scene.remove(currentModel);
    disposeObject(currentModel);
    currentModel = null;
  }
  clearNormalHelpers();

  const url = `/gltf-files/${file.path.split('/').map(encodeURIComponent).join('/')}`;
  const t0 = performance.now();

  try {
    const gltf = await new Promise((resolve, reject) => {
      gltfLoader.load(url, resolve, undefined, reject);
    });

    const loadTime = performance.now() - t0;
    const model = gltf.scene;
    scene.add(model);
    currentModel = model;

    // Auto-fit camera
    fitCamera(model);

    // Detect Draco — check if any bufferView used Draco extension
    const hasDraco = gltf.parser?.json?.extensionsUsed?.includes('KHR_draco_mesh_compression') ?? false;

    // FIX 5 — Material fallback for non-standard materials
    const KNOWN_LIT = new Set(['MeshStandardMaterial', 'MeshPhysicalMaterial', 'MeshLambertMaterial', 'MeshPhongMaterial', 'MeshToonMaterial']);
    model.traverse((child) => {
      if (child.isMesh && !KNOWN_LIT.has(child.material.type)) {
        child.material = new THREE.MeshStandardMaterial({
          vertexColors: !!child.geometry.attributes.color,
          side: THREE.DoubleSide,
        });
      }
    });

    // FIX 2 — Always force-recompute normals on every mesh
    model.traverse((child) => {
      if (child.isMesh) {
        child.geometry.computeVertexNormals();
      }
    });

    // Gather stats — FIX 7: check missingNormals AFTER auto-compute
    let triangles = 0, vertices = 0, materialSet = new Set(), missingNormals = false;
    model.traverse((child) => {
      if (child.isMesh) {
        const geo = child.geometry;
        if (geo.index) triangles += geo.index.count / 3;
        else if (geo.attributes.position) triangles += geo.attributes.position.count / 3;
        if (geo.attributes.position) vertices += geo.attributes.position.count;
        if (!geo.attributes.normal) missingNormals = true;
        if (Array.isArray(child.material)) child.material.forEach((m) => materialSet.add(m));
        else materialSet.add(child.material);
      }
    });

    lastTriCount = triangles;
    const isGlb = /\.glb$/i.test(file.name);

    // Update file panel
    stFile.textContent = file.name;
    stSize.textContent = (file.size / 1048576).toFixed(2) + ' MB';
    stLoad.textContent = Math.round(loadTime) + ' ms';
    stFormat.textContent = isGlb ? 'GLB (binary)' : 'GLTF';
    stDraco.textContent = hasDraco ? 'Yes' : 'No';
    filePanelSummary.textContent = `${(file.size / 1048576).toFixed(1)} MB`;

    // Update geometry panel
    stTris.textContent = Math.round(triangles).toLocaleString();
    stTris.classList.toggle('warn', triangles > 1_000_000);
    stVerts.textContent = vertices.toLocaleString();
    stDraw.textContent = renderer.info.render.calls;
    stDraw.classList.toggle('warn', renderer.info.render.calls > 10);
    stGeom.textContent = renderer.info.memory.geometries;
    stMats.textContent = materialSet.size;
    stTex.textContent = renderer.info.memory.textures;
    stNormals.textContent = missingNormals ? 'Yes' : 'No';
    stNormals.classList.toggle('warn', missingNormals);

    const triLabel = triangles >= 1_000_000 ? (triangles / 1_000_000).toFixed(1) + 'M' : Math.round(triangles).toLocaleString();
    geoPanelSummary.textContent = `${triLabel} tri`;

    // Apply current toggles
    applyWireframe(chkWire.checked);
    applyDoubleSide(chkDouble.checked);
    if (chkNormals.checked) showNormals();

    // Diagnostics
    runDiagnostics(triangles, materialSet.size, missingNormals, model);

    loadingEl.classList.add('hidden');
  } catch (err) {
    loadingEl.classList.add('hidden');
    showError(`Failed to load ${file.name}: ${err.message || err}`);
  }
}

// ─── Camera fitting ─────────────────────────────────────────
function fitCamera(object) {
  const box = new THREE.Box3().setFromObject(object);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3()).length();
  const distance = size / (2 * Math.tan((camera.fov * Math.PI) / 360));

  controls.target.copy(center);
  camera.position.copy(center).add(new THREE.Vector3(distance * 0.5, distance * 0.4, distance * 0.7));
  camera.near = size * 0.001;
  camera.far = size * 100;
  camera.updateProjectionMatrix();
  controls.update();

  savedCamTarget.copy(center);
  savedCamPos.copy(camera.position);
}

function resetCamera() {
  controls.target.copy(savedCamTarget);
  camera.position.copy(savedCamPos);
  controls.update();
}

// ─── Toggles ────────────────────────────────────────────────
function applyWireframe(on) {
  if (!currentModel) return;
  currentModel.traverse((c) => {
    if (c.isMesh) {
      if (Array.isArray(c.material)) c.material.forEach((m) => (m.wireframe = on));
      else c.material.wireframe = on;
    }
  });
}

function applyDoubleSide(on) {
  if (!currentModel) return;
  const side = on ? THREE.DoubleSide : THREE.FrontSide;
  currentModel.traverse((c) => {
    if (c.isMesh) {
      if (Array.isArray(c.material)) c.material.forEach((m) => (m.side = side));
      else c.material.side = side;
    }
  });
}

function clearNormalHelpers() {
  normalHelpers.forEach((h) => { scene.remove(h); h.dispose(); });
  normalHelpers = [];
}

function showNormals() {
  clearNormalHelpers();
  if (!currentModel) return;
  currentModel.traverse((c) => {
    if (c.isMesh && c.geometry.attributes.normal) {
      const box = new THREE.Box3().setFromObject(c);
      const size = box.getSize(new THREE.Vector3()).length();
      const helper = new VertexNormalsHelper(c, size * 0.02, 0x00ff88);
      scene.add(helper);
      normalHelpers.push(helper);
    }
  });
}

// ─── Diagnostics ────────────────────────────────────────────
function runDiagnostics(triangles, materialCount, missingNormals, model) {
  const warnings = [];
  if (triangles > 1_000_000) warnings.push(`⚠ Very high triangle count: ${Math.round(triangles).toLocaleString()}`);
  if (materialCount > 10) warnings.push(`⚠ ${materialCount} materials — potential draw-call overhead`);
  if (missingNormals) warnings.push('⚠ Some meshes are missing normals');

  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z);
  if (maxDim > 1000) warnings.push(`⚠ Large bounding box (${maxDim.toFixed(1)} units) — possible scale issue`);
  if (maxDim < 0.01) warnings.push(`⚠ Tiny bounding box (${maxDim.toFixed(4)} units) — possible scale issue`);

  if (warnings.length > 0) {
    diagPanel.innerHTML = warnings.map((w) => `<div class="warn">${w}</div>`).join('');
    diagPanel.classList.remove('hidden');
  } else {
    diagPanel.classList.add('hidden');
  }
}

// ─── Error display ──────────────────────────────────────────
function showError(msg) {
  errorText.textContent = msg;
  errorOverlay.classList.remove('hidden');
}

// ─── Dispose helper ─────────────────────────────────────────
function disposeObject(obj) {
  obj.traverse((child) => {
    if (child.isMesh) {
      child.geometry.dispose();
      if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
      else child.material.dispose();
    }
  });
}

// ─── Sparkline ──────────────────────────────────────────────
function drawSparkline() {
  const w = sparklineCanvas.width;
  const h = sparklineCanvas.height;
  sparklineCtx.clearRect(0, 0, w, h);

  const max = Math.max(...fpsHistory, 1);
  const step = w / (fpsHistory.length - 1);

  sparklineCtx.beginPath();
  sparklineCtx.moveTo(0, h);
  for (let i = 0; i < fpsHistory.length; i++) {
    const x = i * step;
    const y = h - (fpsHistory[i] / max) * (h - 4);
    if (i === 0) sparklineCtx.moveTo(x, y);
    else sparklineCtx.lineTo(x, y);
  }

  // Fill under curve
  sparklineCtx.lineTo(w, h);
  sparklineCtx.lineTo(0, h);
  sparklineCtx.closePath();
  sparklineCtx.fillStyle = 'rgba(94, 199, 106, 0.15)';
  sparklineCtx.fill();

  // Stroke the line
  sparklineCtx.beginPath();
  for (let i = 0; i < fpsHistory.length; i++) {
    const x = i * step;
    const y = h - (fpsHistory[i] / max) * (h - 4);
    if (i === 0) sparklineCtx.moveTo(x, y);
    else sparklineCtx.lineTo(x, y);
  }

  const fps = fpsHistory[fpsHistory.length - 1];
  if (fps >= 50) sparklineCtx.strokeStyle = '#5ec76a';
  else if (fps >= 30) sparklineCtx.strokeStyle = '#e8c050';
  else sparklineCtx.strokeStyle = '#ff6b6b';
  sparklineCtx.lineWidth = 1.5;
  sparklineCtx.stroke();
}

// ─── Light helpers visibility ───────────────────────────────
function updateLightHelpers() {
  const show = chkLightHelpers.checked;
  dirLightHelper.visible = show && dirLight.visible;
  pointLightHelper.visible = show && pointLight.visible;
  hemiLightHelper.visible = show && hemiLight.visible;
  if (show) {
    dirLightHelper.update();
    hemiLightHelper.update();
  }
}

// ─── Directional light position presets ─────────────────────
const DIR_PRESETS = {
  top:   [0, 10, 0],
  front: [0, 5, 10],
  left:  [-10, 5, 0],
  right: [10, 5, 0],
  back:  [0, 5, -10],
};

// ─── Event listeners: Toolbar ───────────────────────────────
chkWire.addEventListener('change', () => applyWireframe(chkWire.checked));
chkNormals.addEventListener('change', () => {
  if (chkNormals.checked) showNormals();
  else clearNormalHelpers();
});
chkDouble.addEventListener('change', () => applyDoubleSide(chkDouble.checked));
clrBg.addEventListener('input', () => { scene.background = new THREE.Color(clrBg.value); });
btnReset.addEventListener('click', resetCamera);

// ─── Event listeners: Lighting ──────────────────────────────
chkAmbient.addEventListener('change', () => { ambientLight.visible = chkAmbient.checked; });
rngAmbientInt.addEventListener('input', () => {
  ambientLight.intensity = parseFloat(rngAmbientInt.value);
  valAmbientInt.textContent = parseFloat(rngAmbientInt.value).toFixed(2);
});
clrAmbient.addEventListener('input', () => { ambientLight.color.set(clrAmbient.value); });

chkDir.addEventListener('change', () => { dirLight.visible = chkDir.checked; updateLightHelpers(); });
rngDirInt.addEventListener('input', () => {
  dirLight.intensity = parseFloat(rngDirInt.value);
  valDirInt.textContent = parseFloat(rngDirInt.value).toFixed(2);
});
clrDir.addEventListener('input', () => { dirLight.color.set(clrDir.value); });

document.querySelectorAll('.preset-btns button[data-dir]').forEach((btn) => {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const pos = DIR_PRESETS[btn.dataset.dir];
    dirLight.position.set(pos[0], pos[1], pos[2]);
    dirLightHelper.update();
  });
});

chkHemi.addEventListener('change', () => { hemiLight.visible = chkHemi.checked; updateLightHelpers(); });
rngHemiInt.addEventListener('input', () => {
  hemiLight.intensity = parseFloat(rngHemiInt.value);
  valHemiInt.textContent = parseFloat(rngHemiInt.value).toFixed(2);
});
clrHemiSky.addEventListener('input', () => { hemiLight.color.set(clrHemiSky.value); });
clrHemiGround.addEventListener('input', () => { hemiLight.groundColor.set(clrHemiGround.value); });

chkPoint.addEventListener('change', () => { pointLight.visible = chkPoint.checked; updateLightHelpers(); });
rngPointInt.addEventListener('input', () => {
  pointLight.intensity = parseFloat(rngPointInt.value);
  valPointInt.textContent = parseFloat(rngPointInt.value).toFixed(2);
});
rngPointDist.addEventListener('input', () => {
  pointLight.distance = parseFloat(rngPointDist.value);
  valPointDist.textContent = rngPointDist.value;
});
clrPoint.addEventListener('input', () => { pointLight.color.set(clrPoint.value); });

rngExposure.addEventListener('input', () => {
  renderer.toneMappingExposure = parseFloat(rngExposure.value);
  valExposure.textContent = parseFloat(rngExposure.value).toFixed(2);
});

const TONE_MAP = {
  '0': THREE.NoToneMapping,
  '1': THREE.LinearToneMapping,
  '2': THREE.ReinhardToneMapping,
  '3': THREE.CineonToneMapping,
  '6': THREE.ACESFilmicToneMapping,
};
selTonemap.addEventListener('change', () => {
  renderer.toneMapping = TONE_MAP[selTonemap.value] ?? THREE.NoToneMapping;
});

chkLightHelpers.addEventListener('change', updateLightHelpers);

// Recompute normals button
btnRecomputeNormals.addEventListener('click', (e) => {
  e.stopPropagation();
  if (!currentModel) return;
  currentModel.traverse((child) => {
    if (child.isMesh) {
      child.geometry.computeVertexNormals();
    }
  });
  stNormals.textContent = 'No';
  stNormals.classList.remove('warn');
  btnRecomputeNormals.textContent = '✓ Normals recomputed';
  setTimeout(() => { btnRecomputeNormals.textContent = 'Recompute Normals'; }, 2000);
});

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  switch (e.key.toLowerCase()) {
    case 'r': resetCamera(); break;
    case 'w': chkWire.checked = !chkWire.checked; chkWire.dispatchEvent(new Event('change')); break;
    case 'n': chkNormals.checked = !chkNormals.checked; chkNormals.dispatchEvent(new Event('change')); break;
  }
});

// ─── Render loop ────────────────────────────────────────────
function animate() {
  requestAnimationFrame(animate);

  const now = performance.now();
  const dt = now - lastFrameTime;
  lastFrameTime = now;
  frameCount++;
  fpsAccum += dt;

  // Point light follows camera
  if (chkPointFollow.checked && pointLight.visible) {
    pointLight.position.copy(camera.position);
  }

  controls.update();
  renderer.render(scene, camera);

  // FPS calculation every 250ms
  if (now - lastFpsUpdate >= 250) {
    currentFps = Math.round((frameCount / fpsAccum) * 1000);
    frameCount = 0;
    fpsAccum = 0;
    lastFpsUpdate = now;

    fpsHistory.shift();
    fpsHistory.push(currentFps);

    // Update performance panel
    stFps.textContent = currentFps;
    stFrametime.textContent = dt.toFixed(1) + ' ms';
    stGpuGeom.textContent = renderer.info.memory.geometries;
    stRenderCalls.textContent = renderer.info.render.calls;

    if (currentFps >= 50) stTraffic.textContent = '🟢 Good';
    else if (currentFps >= 30) stTraffic.textContent = '🟡 Fair';
    else stTraffic.textContent = '🔴 Low';

    perfPanelSummary.textContent = `${currentFps} FPS`;

    // Update draw calls in geometry panel
    stDraw.textContent = renderer.info.render.calls;
    stDraw.classList.toggle('warn', renderer.info.render.calls > 10);

    drawSparkline();
  }
}
animate();

// ─── Init ───────────────────────────────────────────────────
loadFileList();
