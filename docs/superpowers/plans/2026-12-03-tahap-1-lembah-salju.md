# Tahap 1: Lembah Salju Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lembah salju cekung di malam hari, tampil di browser dengan salju turun dan cahaya mengikuti cursor atau jari.

**Architecture:** Bentuk lembah dibuat di Blender dari fungsi ketinggian, cahaya bulan di-bake ke tekstur, lalu diekspor sebagai glTF. Browser memuatnya dengan React Three Fiber; hanya salju dan cahaya cursor yang dihitung live. Logika murni dipisah ke `src/lib` supaya bisa dites tanpa WebGL.

**Tech Stack:** Vite 8, React 19, TypeScript, three 0.187, @react-three/fiber 9, @react-three/drei 10, Vitest, Blender 5.2 (add-on MCP di localhost:9876), Python `unittest`.

**Spec:** `docs/2026-12-03-blind-box-snow-globe-design.md`

## Global Constraints

- Jalan baik di laptop dan HP; HP boleh versi efek lebih ringan.
- Cahaya lingkungan di-bake. Yang live: salju dan cahaya cursor (bola menyusul di tahap 2).
- Lembah terlihat sebagai cekungan salju lembut, dengan ruang jelas untuk bola di tengah (radius datar 3 unit).
- Ukuran `public/models/lembah.glb` maksimal 3 MB.
- Tidak boleh terlihat seperti template 3D atau demo teknis.
- Tidak ada deploy di tahap ini.
- Jangan hapus atau ubah scene default yang sedang terbuka di Blender; kerja di scene baru bernama `BlindBox`.
- Git lokal saja, tanpa remote dan tanpa push.

## Review Focus

1. HP tanpa cursor: sebelum disentuh cahaya diam di tengah; setelah disentuh mengikuti jari tanpa menggulung halaman. (Task 5)
2. Tab ditinggal lalu dibuka lagi: salju tidak meloncat atau menghilang. (Task 4)
3. Layar portrait: area tengah untuk bola tetap terlihat utuh. (Task 1)
4. Browser tanpa WebGL: muncul pesan, bukan layar hitam. (Task 1)
5. Model lambat atau gagal dimuat: ada indikator, lalu pesan kalau gagal. (Task 3)

## File Structure

| File | Tanggung jawab |
|---|---|
| `blender/terrain.py` | Fungsi ketinggian murni, tanpa `bpy` |
| `blender/build_lembah.py` | Bangun mesh, bake, export (dijalankan di Blender) |
| `blender/send.py` | Kirim script ke add-on Blender |
| `blender/test_terrain.py` | Tes bentuk lembah |
| `src/lib/{quality,camera,webgl,snow,pointer}.ts` | Logika murni, masing-masing dengan `.test.ts` |
| `src/scene/{Lembah,Langit,Salju,CahayaCursor}.tsx` | Satu elemen scene per file |
| `src/App.tsx` | Canvas, fallback, loading |

---

### Task 1: Proyek web dan scene kosong

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `.gitignore`, `src/main.tsx`, `src/App.tsx`, `src/styles.css`
- Create: `src/lib/quality.ts`, `src/lib/camera.ts`, `src/lib/webgl.ts`
- Test: `src/lib/quality.test.ts`, `src/lib/camera.test.ts`, `src/lib/webgl.test.ts`

**Interfaces:**
- Produces:
  - `pickQuality(device: {width: number; coarsePointer: boolean; cores: number}): Quality`, dengan `type Quality = {snowCount: number; maxDpr: number}`
  - `cameraFov(aspect: number): number` (fov vertikal, derajat)
  - `hasWebGL(createCanvas: () => HTMLCanvasElement): boolean`

- [ ] **Step 1: Setup**

`git init`, `npm init -y`, pasang dependency dari Tech Stack. Script npm: `dev`, `build`, `test` (`vitest run`). `.gitignore`: `node_modules`, `dist`, `.playwright-mcp`, `.DS_Store`, `*.blend1`.

- [ ] **Step 2: Tulis tes yang gagal**

```ts
// quality.test.ts
expect(pickQuality({width: 1440, coarsePointer: false, cores: 10})).toEqual({snowCount: 6000, maxDpr: 2})
expect(pickQuality({width: 390, coarsePointer: true, cores: 8})).toEqual({snowCount: 2000, maxDpr: 1.5})
expect(pickQuality({width: 1440, coarsePointer: false, cores: 4})).toEqual({snowCount: 2000, maxDpr: 1.5})
// camera.test.ts
expect(cameraFov(1.6)).toBe(40)
expect(cameraFov(1.0)).toBeCloseTo(47.2, 0)
expect(cameraFov(0.46)).toBe(70)
// webgl.test.ts
expect(hasWebGL(() => ({getContext: () => ({})}) as any)).toBe(true)
expect(hasWebGL(() => ({getContext: () => null}) as any)).toBe(false)
expect(hasWebGL(() => { throw new Error('x') })).toBe(false)
```

- [ ] **Step 3: Jalankan, pastikan gagal.** `npm test` → FAIL, modul tidak ditemukan.

- [ ] **Step 4: Implementasi**

`cameraFov`: 40 untuk aspect >= 1.2; di bawahnya pertahankan cakupan horizontal, `2*atan(tan(20°)*1.2/aspect)`, maksimal 70. `App.tsx`: Canvas layar penuh, kamera di `[0, 4.5, 14]` melihat `[0, 1, 0]`; tanpa WebGL tampilkan "Browser ini belum bisa menampilkan 3D. Coba buka di Chrome atau Safari terbaru."

- [ ] **Step 5: Jalankan** `npm test` → PASS, `npm run build` → sukses.

- [ ] **Step 6: Commit** `chore: scaffold web app`

---

### Task 2: Lembah di Blender

**Files:**
- Create: `blender/terrain.py`, `blender/build_lembah.py`, `blender/send.py`
- Test: `blender/test_terrain.py`
- Output: `blender/blindbox.blend`, `public/models/lembah.glb`, `blender/preview.png`

**Interfaces:**
- Produces:
  - `height(x: float, y: float) -> float`
  - `python3 blender/send.py blender/build_lembah.py` menjalankan script di Blender
  - `lembah.glb`: satu mesh bernama `Lembah`, Y-up, diameter 40 unit, titik tengah di origin, tekstur bake 2048 px pada emissive

- [ ] **Step 1: Tulis tes yang gagal**

```python
def test_center_is_flat(self):
    for x, y in [(0, 0), (2.9, 0), (0, -2.9), (2, 2)]:
        self.assertEqual(height(x, y), 0.0)

def test_rim_rises_all_around(self):
    for i in range(36):
        a = math.tau * i / 36
        self.assertTrue(4.0 <= height(18 * math.cos(a), 18 * math.sin(a)) <= 6.0)

def test_no_sharp_steps(self):
    for i in range(0, 2000):
        r = i * 0.01
        self.assertLess(abs(height(r + 0.01, 0) - height(r, 0)), 0.02)

def test_deterministic(self):
    self.assertEqual(height(7.3, -4.1), height(7.3, -4.1))
```

- [ ] **Step 2: Jalankan, pastikan gagal.** `python3 -m unittest discover -s blender` → FAIL.

- [ ] **Step 3: Implementasi `height`**

0 untuk r <= 3. Di luar itu `5 * smoothstep(3, 18, r)` ditambah gundukan dari jumlah gelombang sinus (amplitudo maks 0.35, dikali `smoothstep(3, 8, r)`).

- [ ] **Step 4: Jalankan tes** → PASS.

- [ ] **Step 5: Bangun di Blender**

`send.py`: socket ke `localhost:9876`, kirim `{"type":"execute","code":...,"strict_json":true}` diakhiri `\0`, baca sampai `\0`, exit non-zero kalau `status` bukan `ok`. Code harus mengisi variabel `result`.

`build_lembah.py`: scene baru `BlindBox`; grid disk 160 segmen; Z dari `height`; material salju; satu sun light sebagai bulan (biru dingin) plus world biru gelap; bake Cycles 2048 px; render `preview.png`; export glTF; simpan salinan `.blend` (`save_as_mainfile(copy=True)`).

- [ ] **Step 6: Cek hasil**

Run: `python3 blender/send.py blender/build_lembah.py && ls -lh public/models/lembah.glb`
Expected: status ok, file ada, <= 3 MB. Buka `preview.png`: cekungan lembut, tanpa seam atau bercak hitam hasil bake.

- [ ] **Step 7: Commit** `feat: add snow valley model`

---

### Task 3: Lembah dan langit di browser

**Files:**
- Create: `src/scene/Lembah.tsx`, `src/scene/Langit.tsx`, `src/LoadBoundary.tsx`
- Modify: `src/App.tsx`
- Test: `src/LoadBoundary.test.tsx`

**Interfaces:**
- Consumes: `lembah.glb` (Task 2), `cameraFov` (Task 1)
- Produces: `<Lembah />`, `<Langit />`, `<LoadBoundary fallback={ReactNode}>{children}</LoadBoundary>`

- [ ] **Step 1: Tulis tes yang gagal**

Anak yang melempar error di dalam `LoadBoundary` menampilkan teks "Gagal memuat lembah. Coba muat ulang."; anak yang sehat tampil apa adanya.

- [ ] **Step 2: Jalankan** `npm test` → FAIL.

- [ ] **Step 3: Implementasi**

`Lembah`: material standard, warna `#8f9bb5`, tekstur bake sebagai `emissiveMap`, supaya cahaya live masih bisa menambah terang. `Langit`: gradasi biru malam, bulan di kiri atas dengan bloom lembut, fog yang menelan bibir lembah. Selama memuat tampilkan persentase (`useProgress`).

- [ ] **Step 4: Jalankan** `npm test` → PASS. `npm run dev`, screenshot desktop 1440x900 dan HP 390x844: lembah penuh, tidak terlihat tepi mesh, area tengah utuh.

- [ ] **Step 5: Commit** `feat: render valley and night sky`

---

### Task 4: Salju turun

**Files:**
- Create: `src/lib/snow.ts`, `src/scene/Salju.tsx`
- Modify: `src/App.tsx`
- Test: `src/lib/snow.test.ts`

**Interfaces:**
- Consumes: `Quality.snowCount`
- Produces:
  - `type Bounds = {halfWidth: number; top: number; floor: number}`
  - `createSnow(count: number, bounds: Bounds, random: () => number): {positions: Float32Array; speeds: Float32Array}`
  - `stepSnow(positions: Float32Array, speeds: Float32Array, dt: number, bounds: Bounds): void`
  - `<Salju count={number} />`

- [ ] **Step 1: Tulis tes yang gagal**

```ts
const b = {halfWidth: 20, top: 14, floor: 0}
const s = createSnow(100, b, () => 0.5)
expect(s.positions.length).toBe(300)
expect(s.speeds.length).toBe(100)

const p = new Float32Array([0, 10, 0]), v = new Float32Array([1])
stepSnow(p, v, 0.02, b); expect(p[1]).toBeCloseTo(9.98)

const low = new Float32Array([0, 0.01, 0])
stepSnow(low, v, 0.05, b); expect(low[1]).toBeCloseTo(14, 0)

const back = new Float32Array([0, 10, 0])
stepSnow(back, v, 30, b); expect(back[1]).toBeCloseTo(9.95)  // dt dibatasi 0.05
```

- [ ] **Step 2: Jalankan** → FAIL.

- [ ] **Step 3: Implementasi**

Serpihan yang lewat `floor` kembali ke `top`. `Salju`: `points` dengan tekstur bulat lembut, ukuran bervariasi, ayunan horizontal kecil, `depthWrite` mati.

- [ ] **Step 4: Jalankan** `npm test` → PASS. Cek di browser: salju berlapis dalam (dekat besar, jauh halus).

- [ ] **Step 5: Commit** `feat: add falling snow`

---

### Task 5: Cahaya mengikuti cursor

**Files:**
- Create: `src/lib/pointer.ts`, `src/scene/CahayaCursor.tsx`
- Modify: `src/App.tsx`, `src/styles.css`
- Test: `src/lib/pointer.test.ts`

**Interfaces:**
- Produces:
  - `pointerToLight(ndc: {x: number; y: number} | null): {x: number; y: number; z: number}`
  - `<CahayaCursor />`

- [ ] **Step 1: Tulis tes yang gagal**

```ts
expect(pointerToLight(null)).toEqual({x: 0, y: 2.5, z: 0})
expect(pointerToLight({x: 1, y: 1})).toEqual({x: 8, y: 2.5, z: -6})
expect(pointerToLight({x: -1, y: -1})).toEqual({x: -8, y: 2.5, z: 6})
expect(pointerToLight({x: 5, y: 0}).x).toBe(8)
```

- [ ] **Step 2: Jalankan** → FAIL.

- [ ] **Step 3: Implementasi**

`CahayaCursor`: point light hangat (`#ffd9a8`), posisinya mengejar target dengan damping. Posisi awal `null` sampai ada event pointer pertama. Canvas pakai `touch-action: none`.

- [ ] **Step 4: Jalankan** `npm test` → PASS. Di emulasi HP, geser jari: cahaya ikut, halaman tidak menggulung.

- [ ] **Step 5: Commit** `feat: add pointer-following light`

---

### Task 6: Nilai mood

**Files:**
- Modify: file di `src/scene` dan `blender` sesuai masukan

- [ ] **Step 1:** `npm test`, `python3 -m unittest discover -s blender`, `npm run build` → semua sukses.
- [ ] **Step 2:** Ukur frame rate di laptop saat cursor digerakkan; target 60 fps. Catat angkanya apa adanya.
- [ ] **Step 3:** Kirim URL lokal (`npm run dev -- --host`, supaya bisa dibuka di HP satu Wi-Fi) dan screenshot ke pemilik proyek.
- [ ] **Step 4:** Revisi sampai pemilik proyek bilang mood-nya sudah kena. Commit tiap putaran.
