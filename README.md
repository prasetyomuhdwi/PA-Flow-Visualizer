# PA Flow Visualizer

**PA Flow Visualizer** adalah aplikasi web ringan berbasis browser (tanpa perlu instalasi server, Node.js, atau database) untuk mengubah file **JSON Power Automate** yang rumit dan panjang menjadi **pohon navigasi (*Action Tree*)**, **diagram alur visual (SVG, PlantUML, Mermaid)**, serta **JSON bersih (*sanitized*)** yang aman dibagikan.

> **Singkatnya:** Jika Anda bingung membaca alur Power Automate dari teks JSON atau ingin mendokumentasikan flow ke dalam BRD/dokumen handover, cukup buka `index.html`, masukkan JSON-nya, dan visualisasi akan langsung muncul.

---

## Fitur Utama

* **Mendukung 5 Format JSON Sekaligus:**
  1. **Clipboard JSON** (hasil klik *"Copy to my clipboard (preview)"* di Power Automate Designer).
  2. **Full Flow Definition** (`properties.definition.{triggers, actions}` dari hasil export/REST API/Solution).
  3. **Definition Wrapper** (`{ definition: { triggers, actions } }`).
  4. **Raw Workflow Definition** (`$schema`, `triggers`, `actions` khas Logic Apps).
  5. **Single Action** (potongan 1 aksi saja).
* **Action Tree Explorer (Panel Kiri):** Menampilkan urutan eksekusi berdasarkan `runAfter`, membedakan **Trigger**, **Scope**, **Condition (`If`/`Switch`)**, **Loop**, dan jalur **Error (`Failed`/`TimedOut`/`Aborted`)**.
* **Panel Kiri Bisa Di-Minimize (`Ctrl+B`):** Memperluas panel kanan agar lebih leluasa saat menggeser atau membaca diagram flow yang besar. Status minimize tersimpan otomatis di `localStorage` browser.
* **Multi-Format Output (Panel Kanan):**
  * **Diagram SVG Offline:** Langsung dirender di browser tanpa koneksi internet.
  * **PlantUML:** Kode *Activity Diagram* siap salin untuk dokumentasi teknis.
  * **Mermaid:** Kode `flowchart TD` siap tempel ke Markdown/Notion/GitHub/Confluence.
* **JSON Sanitizer (Aman Dibagikan):** Menghapus/menyensor (`[REDACTED]`) URL situs, connection ID, parameter sensitif, dan isi payload agar struktur flow aman dikirim ke rekan kerja atau AI saat debugging.

---

## Cara Menggunakan (Quick Start)

Anda **tidak perlu** menjalankan `npm install` atau server lokal.

1. Buka folder `pa-flow-visualizer`.
2. Klik dua kali file **`index.html`** agar terbuka di browser (Chrome, Edge, atau Firefox).
3. Masukkan JSON Power Automate dengan salah satu cara:
   * **Pilih file `.json`** dari komputer.
   * **Drag & drop** file `.json` ke area aplikasi.
   * **Paste (tempel)** teks JSON secara manual ke kotak input.
4. Gunakan **panel kiri** untuk menelusuri urutan langkah dan melihat detail tiap node (*Trigger Inputs*, *Switch Expression*, *State/Connections*, dan *runAfter*).
5. Gunakan **panel kanan** untuk melihat diagram visual atau menyalin kode PlantUML/Mermaid.
6. Tekan **`Ctrl + B`** (atau klik tombol minimize di sudut kanan atas panel kiri) untuk menyembunyikan/menampilkan ulang *Action Tree Explorer*.

### Pintasan Keyboard (Shortcuts)

| Pintasan | Fungsi |
| :--- | :--- |
| `Ctrl + B` (atau `Cmd + B`) | Menyembunyikan / menampilkan panel kiri (*Action Tree Explorer*) |
| `F12` | Membuka *DevTools → Console* jika ingin melihat detail error saat debugging |

---

## Struktur File Proyek

Proyek ini sengaja dipecah menjadi 5 file sederhana agar mudah dicari saat Anda ingin mengubah sesuatu:

| Nama File | Peran & Kapan Harus Diedit |
| :--- | :--- |
| **`index.html`** | Kerangka halaman HTML (header, tombol *minimize/restore*, tab panel kanan, legenda warna, dan area input). Edit file ini jika ingin menambah tombol atau tab baru. |
| **`styles.css`** | Semua tampilan visual: warna kategori node (`--c-flow`, `--c-trigger`, dll.), layout *split screen* (`.left-minimized`), responsivitas, dan tampilan *dark/light*. |
| **`parser.js`** | **Otak pembaca JSON.** Mengubah berbagai format JSON Power Automate menjadi struktur pohon (*AST*) terurut berdasarkan `runAfter`, menghitung statistik, sekaligus menjalankan fungsi `sanitizePowerAutomateJson()`. |
| **`generators.js`** | **Mesin pembuat diagram.** Mengubah struktur pohon dari `parser.js` menjadi: (1) teks **PlantUML**, (2) teks **Mermaid**, dan (3) **SVG Offline**. |
| **`app.js`** | **Penghubung antarmuka (UI).** Mengatur klik tombol, `Ctrl+B`, penyimpanan `localStorage`, *rendering* Action Tree di panel kiri, panel *Inspector*, dan pop-up *toast* error. |

---

## Alur Kerja Data di Dalam Aplikasi

Jika Anda lupa bagaimana file-file di atas saling terhubung, cukup ikuti garis ini:

```text
Input JSON (File / Drag & Drop / Paste)
        │
        ▼
  [parser.js]  ──►  parsePowerAutomateJson()
        │           (Mendeteksi format JSON & menyusun urutan runAfter)
        ▼
   AST / Tree Node + Stats + Format Badge
        │
        ├──► [app.js]        ──► Menggambar Action Tree (panel kiri) & Inspector
        │
        └──► [generators.js] ──► generatePlantUml()         (Tab PlantUML)
                             ├──► generateMermaid()         (Tab Mermaid)
                             └──► renderOfflineSvgDiagram() (Tab Diagram SVG)
```

---

## Catatan Arsitektur & Hal Penting untuk Developer

Beberapa detail penting agar Anda tidak terjebak bug lama saat mengembangkan aplikasi ini nanti:

1. **Jangan taruh potongan kode di luar fungsi (*scope*) di `generators.js`:**
   * `getFailureEdgeLabel(node)` **harus** berada di dalam pembungkus `(function (global) { ... })` tepat di bawah `getLabel(node, cleanNames)`.
   * Di `generateMermaid()`, variabel `node` hanya ada di dalam `walkNode(node, prevIds, edgeLabel)`.
   * Di `renderOfflineSvgDiagram()`, variabel `bItem` hanya ada di dalam `layout.branches.forEach((bItem) => { ... })`.
2. **Kenapa error dulu kadang hanya muncul di toast dan kosong di Console?**
   * Karena `processJsonInput()` di `app.js` membungkus proses render dengan `try / catch`. Pastikan di blok `catch (err)` tetap ada baris `console.error(err);` agar nomor baris error selalu terlihat di DevTools (`F12`).
3. **Menambah dukungan tipe action baru (misalnya `HTTP` atau konektor baru):**
   * Tambahkan label di `CONNECTOR_LABELS` atau `TYPE_LABELS` pada **`parser.js`**.
   * Jika punya warna kategori baru, tambahkan variabel CSS di **`styles.css`** dan entri warnanya di `CATEGORY_COLORS` pada **`generators.js`**.

---

## Troubleshooting Cepat

| Gejala / Pesan Error | Kemungkinan Penyebab | Cara Mengatasi |
| :--- | :--- | :--- |
| **`Error: node is not defined`** | Ada blok kode di `generateMermaid()` yang tertempel di luar `function walkNode(...)`. | Cek `generators.js` → pastikan `if (node.isTrigger)` dan `if (node.rawType === "Switch")` ada di dalam `walkNode`. |
| **`Error: bItem is not defined`** | Kode label pil cabang (`pillText`/`pillW`) berada di luar loop `layout.branches.forEach((bItem) => { ... })`. | Cek `generators.js` → `renderOfflineSvgDiagram()` → pastikan kode tersebut berada di dalam `forEach` pada `drawNode`. |
| **`getFailureEdgeLabel is not defined`** | Fungsi helper jalur error belum ada atau terhapus di `generators.js`. | Pastikan `function getFailureEdgeLabel(node)` ada di bawah `getLabel` di dalam `generators.js`. |
| **JSON lama tampil, tapi Full Flow JSON gagal** | Masih memakai `parser.js` versi lama yang hanya membaca `operationDefinition`. | Pastikan `parser.js` sudah memiliki fungsi `isWorkflowDefObject()` dan `buildFlowRootNode()`. |
| **Panel kiri tampil, tapi panel kanan kosong** | Terjadi error saat `generators.js` merender diagram setelah panel kiri selesai digambar. | Tekan `F12` → buka tab **Console** (atau lihat pop-up *toast*) untuk menemukan nama fungsi yang gagal. |
| **Perubahan di file `.js`/`.css` tidak terlihat** | Cache browser masih menyimpan file lama. | Lakukan *Hard Refresh* (`Ctrl + F5` atau `Ctrl + Shift + R`). |

---

## Ide Pengembangan Berikutnya

Beberapa fitur opsional yang cocok ditambahkan nanti jika Anda membutuhkannya:

* **Draggable Splitter:** Garis pembatas antara panel kiri dan kanan yang bisa digeser dengan mouse untuk mengatur lebar sesuai selera.
* **Zoom & Pan di Diagram SVG:** Dukungan `Ctrl + Scroll` untuk memperbesar/memperkecil diagram yang sangat besar.
* **Pencarian / Filter Action:** Kotak pencarian di panel kiri untuk langsung melompat ke action tertentu (misalnya mencari `Run script` atau `Failed`).
* **Ekspor Gambar SVG / PNG:** Tombol satu klik untuk mengunduh diagram hasil render sebagai file gambar untuk dilampirkan di BRD atau presentasi.