/* ============================================================
   MutqinLab — update.js · Pemberitahuan pembaruan
   • Saat aplikasi dibuka setelah diperbarui  → popup "Baru di MutqinLab" (apa yang berubah), sekali per versi.
   • Saat versi baru dirilis selagi aplikasi terbuka / kembali dari latar belakang → popup "Pembaruan tersedia"
     dengan tombol "Perbarui sekarang" (muat ulang) atau "Nanti".
   Sumber informasi: versi.json (ubah berkas ini setiap kali merilis versi baru).
   ============================================================ */
(() => {
"use strict";

const SEEN = "mp_ver_seen", GUIDE = "mp_guide_seen", URL_VER = "versi.json";
const RESUME_GAP = 5 * 60 * 1000, POLL = 30 * 60 * 1000;
let boot = null, dlg = null, open = false, dismissed = "", lastCheck = 0;

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* abaikan */ } };
const wait = ms => new Promise(r => setTimeout(r, ms));

async function getInfo() {
  try {
    const r = await fetch(URL_VER, { cache: "no-store" });
    if (!r.ok) return null;
    const j = await r.json();
    return j && typeof j.versi === "string" && j.versi ? j : null;
  } catch (e) { return null; }       // luring / berkas tidak ada: diam saja
}
function fmtDate(iso) {
  try { return new Date(iso + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }); }
  catch (e) { return iso || ""; }
}

/* ---------- jangan mengganggu: tunggu splash selesai & tidak ada popup lain ---------- */
const splashGone = () => { const s = document.getElementById("splash"); return !s || s.hidden || getComputedStyle(s).display === "none"; };
const quiet = () => splashGone() && !document.querySelector("dialog[open]");
async function whenQuiet(max) {
  const t0 = Date.now();
  while (!quiet()) { if (Date.now() - t0 > max) return false; await wait(400); }
  return true;
}

/* ---------- popup ---------- */
function build() {
  if (dlg) return dlg;
  dlg = document.createElement("dialog");
  dlg.className = "modal mp-confirm upd";
  dlg.setAttribute("aria-labelledby", "updTitle");
  dlg.innerHTML = `<div class="modal-box mpc-box">
    <div class="mpc-body">
      <span class="mpc-ico"><svg class="ik" aria-hidden="true"><use id="updUse" href="#i-spark"/></svg></span>
      <h2 id="updTitle" class="mpc-title"></h2>
      <p class="upd-ver" id="updVer"></p>
      <ul class="upd-list" id="updList"></ul>
    </div>
    <div class="mpc-act">
      <button type="button" class="mpc-btn mpc-cancel" id="updNo">Nanti</button>
      <button type="button" class="mpc-btn mpc-ok" id="updYes"></button>
    </div>
  </div>`;
  document.body.append(dlg);
  return dlg;
}

function show(kind, info) {
  const d = build(), $ = id => d.querySelector("#" + id);
  const avail = kind === "tersedia";
  open = true;
  $("updUse").setAttribute("href", avail ? "#i-refresh" : "#i-spark");
  $("updTitle").textContent = avail ? "Pembaruan tersedia" : "Baru di MutqinLab";
  $("updVer").textContent = [info.versi, info.tanggal ? fmtDate(info.tanggal) : ""].filter(Boolean).join(" · ") + (info.judul ? " — " + info.judul : "");
  const notes = Array.isArray(info.catatan) ? info.catatan.slice(0, 7) : [];
  $("updList").innerHTML = notes.map(n => `<li>${esc(n)}</li>`).join("");
  $("updList").hidden = !notes.length;
  d.classList.toggle("only-ok", !avail);
  const yes = $("updYes"), no = $("updNo");
  yes.disabled = false; yes.textContent = avail ? "Perbarui sekarang" : "Mengerti";
  const later = () => { if (avail) dismissed = info.versi; if (d.open) d.close(); };
  no.onclick = later;
  d.oncancel = e => { e.preventDefault(); later(); };                     // tombol Esc
  d.onclick = e => { if (e.target === d) later(); };                      // klik di luar kotak
  d.onclose = () => { open = false; };
  yes.onclick = async () => {
    if (!avail) { d.close(); return; }
    yes.disabled = true; yes.textContent = "Memperbarui…";
    lsSet(SEEN, info.versi);                                              // sudah dibaca: jangan tampilkan lagi setelah muat ulang
    try {
      const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
      if (reg) await Promise.race([reg.update(), wait(3000)]);
    } catch (e) { /* lanjut muat ulang */ }
    location.reload();
  };
  d.showModal();
  setTimeout(() => yes.focus({ preventScroll: true }), 40);
}

/* ---------- saat aplikasi dibuka ---------- */
async function start() {
  const info = await getInfo();
  if (!info) return;
  boot = info.versi; lastCheck = Date.now();
  const seen = lsGet(SEEN);
  if (seen === info.versi) return;
  if (!seen && !lsGet(GUIDE)) { lsSet(SEEN, info.versi); return; }        // pengguna baru: tidak perlu "apa yang baru"
  if (await whenQuiet(12000)) { lsSet(SEEN, info.versi); show("baru", info); }
}

/* ---------- selama aplikasi terbuka / kembali dari latar belakang ---------- */
async function recheck(force) {
  if (!boot || open) return;
  if (!force && Date.now() - lastCheck < RESUME_GAP) return;
  lastCheck = Date.now();
  try { const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if (reg) reg.update().catch(() => {}); } catch (e) { /* abaikan */ }
  const info = await getInfo();
  if (!info || info.versi === boot || info.versi === dismissed) return;
  if (await whenQuiet(5000)) show("tersedia", info);
}

document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") recheck(false); });
window.addEventListener("online", () => recheck(false));
setInterval(() => recheck(false), POLL);
if (navigator.serviceWorker && navigator.serviceWorker.controller) {
  navigator.serviceWorker.addEventListener("controllerchange", () => setTimeout(() => recheck(true), 800));   // pekerja layanan baru aktif
}

const go = () => setTimeout(start, 1200);
if (document.readyState === "complete") go(); else window.addEventListener("load", go);
window.MPUpdate = { cek: () => recheck(true), tampil: (k, i) => show(k || "baru", i || { versi: boot || "", catatan: [] }) };
})();
