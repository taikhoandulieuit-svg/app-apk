"use strict";
const $ = id => document.getElementById(id);
const B = window.Backend;
const pad = n => String(n).padStart(2, "0");
const hhmm = t => { const d = new Date(t); return pad(d.getHours()) + ":" + pad(d.getMinutes()); };
const dayLabel = t => { const d = new Date(t); return pad(d.getDate()) + "/" + pad(d.getMonth() + 1) + "/" + d.getFullYear(); };
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

let profile = null, rooms = [], current = null, mode = "login", madeDefault = false;
let latest = {}, stopLatest = {}, lastBeep = 0, audioCtx = null, toastTimer = 0;
let stopProfile = null, stopRooms = null, stopMsgs = null, stopUsers = null;
const call = f => { if (f) f(); return null; };

function show(name) {
  document.querySelectorAll(".view").forEach(v => v.classList.toggle("on", v.id === "v-" + name));
}
const isAdmin = () => !!profile && profile.approved && profile.role === "admin";

function errText(e) {
  const c = (e && e.code) || "";
  if (/invalid-credential|wrong-password|user-not-found|invalid-login/.test(c)) return "Sai số điện thoại hoặc mật khẩu.";
  if (c.includes("email-already-in-use")) return "Số điện thoại này đã đăng ký. Hãy đăng nhập.";
  if (c.includes("weak-password")) return "Mật khẩu cần từ 6 ký tự.";
  if (c.includes("network")) return "Không có mạng, thử lại sau.";
  if (c.includes("too-many")) return "Thử quá nhiều lần, hãy đợi vài phút.";
  if (c.includes("permission-denied")) return "Bạn chưa có quyền làm việc này.";
  if (c.includes("operation-not-allowed")) return "Chưa bật đăng nhập Email/Password trong Firebase.";
  return "Có lỗi, thử lại. (" + (c || (e && e.message) || "không rõ") + ")";
}

// ---------- Đăng nhập / đăng ký ----------
function setMode(m) {
  mode = m;
  $("authTitle").textContent = m === "login" ? "Đăng nhập" : "Đăng ký tài khoản";
  $("nameWrap").style.display = m === "login" ? "none" : "block";
  $("aGo").textContent = m === "login" ? "Đăng nhập" : "Đăng ký";
  $("aSwitch").textContent = m === "login" ? "Chưa có tài khoản? Đăng ký" : "Đã có tài khoản? Đăng nhập";
  $("aPass").autocomplete = m === "login" ? "current-password" : "new-password";
  $("aErr").textContent = "";
}
async function submitAuth() {
  const phone = $("aPhone").value.replace(/\D/g, "");
  const name = $("aName").value.trim();
  const pass = $("aPass").value;
  if (phone.length < 9 || phone.length > 12) { $("aErr").textContent = "Số điện thoại chưa đúng."; return; }
  if (mode === "register" && name.length < 2) { $("aErr").textContent = "Hãy nhập họ tên."; return; }
  if (pass.length < 6) { $("aErr").textContent = "Mật khẩu cần từ 6 ký tự."; return; }
  $("aErr").textContent = "";
  $("aGo").disabled = true;
  try {
    if (mode === "register") await B.register(phone, name, pass);
    else await B.login(phone, pass);
    $("aPass").value = "";
  } catch (e) {
    $("aErr").textContent = errText(e);
  } finally {
    $("aGo").disabled = false;
  }
}

// ---------- Trạng thái đăng nhập ----------
function resetSession() {
  stopProfile = call(stopProfile); stopRooms = call(stopRooms);
  stopMsgs = call(stopMsgs); stopUsers = call(stopUsers);
  Object.keys(stopLatest).forEach(id => stopLatest[id]());
  stopLatest = {}; latest = {};
  profile = null; rooms = []; current = null; madeDefault = false;
  updateBadge();
}
function onUser(u) {
  resetSession();
  if (!u) { setMode("login"); show("auth"); return; }
  $("loadMsg").textContent = "Đang tải…";
  show("loading");
  stopProfile = B.watchProfile(u.uid, (p, err) => {
    if (err) { $("loadMsg").textContent = "Không tải được hồ sơ: " + errText(err); show("loading"); return; }
    if (!p) { show("loading"); return; } // hồ sơ đang được tạo sau khi đăng ký
    const wasApproved = profile && profile.approved;
    profile = p;
    if (!p.approved) {
      stopRooms = call(stopRooms); stopMsgs = call(stopMsgs); stopUsers = call(stopUsers); current = null;
      Object.keys(stopLatest).forEach(id => stopLatest[id]()); stopLatest = {}; latest = {}; rooms = [];
      $("waitName").textContent = p.name;
      show("wait");
      return;
    }
    $("hello").textContent = "Xin chào, " + p.name + (isAdmin() ? " (quản lý)" : "");
    $("goAdmin").style.display = isAdmin() ? "" : "none";
    if (!wasApproved) { startRooms(); if (!current) show("rooms"); }
  });
}

// ---------- Danh sách nhóm ----------
function startRooms() {
  stopRooms = call(stopRooms);
  stopRooms = B.watchRooms((list, fromCache, err) => {
    if (err) { $("roomHint").textContent = "Không tải được nhóm: " + errText(err); return; }
    rooms = list;
    syncLatest();
    renderRooms();
    // Quản lý tạo sẵn nhóm chung khi chưa có nhóm nào (chỉ làm khi đã có dữ liệu từ máy chủ)
    if (!fromCache && !rooms.length && isAdmin() && !madeDefault) {
      madeDefault = true;
      B.createRoom("Cả công ty", "chung").catch(() => {});
    }
  });
}
// ---------- Báo tin mới (khi đang mở app) ----------
const readKey = rid => "cc-read-" + profile.uid + "-" + rid;
function readAt(rid) {
  try { const v = localStorage.getItem(readKey(rid)); return v === null ? null : Number(v); } catch (e) { return null; }
}
function setReadAt(rid, t) { try { localStorage.setItem(readKey(rid), String(t)); } catch (e) {} }
const lastMsg = rid => { const l = latest[rid]; return l && l.length ? l[l.length - 1] : null; };
function unreadCount(rid) {
  const t = readAt(rid) || 0;
  return (latest[rid] || []).filter(m => m.uid !== profile.uid && m.ts > t).length;
}
function markRead(rid) {
  const m = lastMsg(rid);
  if (m && m.ts > (readAt(rid) || 0)) setReadAt(rid, m.ts);
}
function previewOf(m) {
  const who = m.uid === profile.uid ? "Bạn" : m.name;
  const body = m.image && !m.text ? "📷 Ảnh" : m.text.replace(/https:\/\/meet\.jit\.si\S*/g, "").replace(/\s+/g, " ").trim();
  return who + ": " + body;
}
function updateBadge() {
  const total = profile ? rooms.reduce((a, r) => a + unreadCount(r.id), 0) : 0;
  document.title = (total ? "(" + total + ") " : "") + "Chat Công Ty";
  try {
    if (navigator.setAppBadge) (total ? navigator.setAppBadge(total) : navigator.clearAppBadge()).catch(() => {});
  } catch (e) {}
}
function unlockAudio() {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
  } catch (e) {}
}
function beep() {
  if (!audioCtx || audioCtx.state !== "running" || Date.now() - lastBeep < 1500) return;
  lastBeep = Date.now();
  const t = audioCtx.currentTime;
  [[880, 0], [1175, 0.13]].forEach(([f, d]) => {
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = "sine"; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t + d);
    g.gain.exponentialRampToValueAtTime(0.15, t + d + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.2);
    o.connect(g); g.connect(audioCtx.destination);
    o.start(t + d); o.stop(t + d + 0.22);
  });
  try { if (navigator.vibrate) navigator.vibrate(150); } catch (e) {}
}
async function systemNotify(title, body, rid) {
  try {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
    if (reg && reg.showNotification) reg.showNotification(title, { body, tag: rid, icon: "icon-192.png" });
    else new Notification(title, { body, tag: rid });
  } catch (e) {}
}
function showToast(title, body, room) {
  const t = $("toast");
  t.replaceChildren(el("b", "", title), el("span", "", body));
  t.classList.add("on");
  t.onclick = () => { t.classList.remove("on"); if (profile) openRoom(room); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("on"), 4500);
}
function notifyNew(r, list, prev) {
  const seen = new Set(prev.map(m => m.id));
  const t = readAt(r.id) || 0;
  const fresh = list.filter(m => !seen.has(m.id) && m.uid !== profile.uid && m.ts > t);
  if (!fresh.length) return;
  if (current && current.id === r.id && document.visibilityState === "visible") return; // đang xem nhóm này
  const m = fresh[fresh.length - 1];
  const body = previewOf(m).replace(/^[^:]*: /, "");
  beep();
  if (document.visibilityState === "hidden") systemNotify(m.name + " · " + r.name, body, r.id);
  else showToast(m.name + " · " + r.name, body, r);
}
// Mỗi nhóm nghe thêm vài tin mới nhất để đếm tin chưa đọc (ít tốn lượt đọc)
function syncLatest() {
  const ids = new Set(rooms.map(r => r.id));
  Object.keys(stopLatest).forEach(id => { if (!ids.has(id)) { stopLatest[id](); delete stopLatest[id]; delete latest[id]; } });
  rooms.forEach(r => {
    if (stopLatest[r.id]) return;
    const started = Date.now();
    stopLatest[r.id] = B.watchMessages(r.id, (list, err) => {
      if (err || !profile) return;
      const prev = latest[r.id];
      latest[r.id] = list;
      if (readAt(r.id) === null) setReadAt(r.id, Date.now()); // lần đầu: coi như đã đọc tin cũ
      // 4 giây đầu là lúc tải dữ liệu cũ, không báo
      if (prev && Date.now() - started > 4000) notifyNew(r, list, prev);
      if (current && current.id === r.id && document.visibilityState === "visible") markRead(r.id);
      renderRooms();
      updateBadge();
    }, 15);
  });
}
const roomOrder = (a, b) => ((lastMsg(b.id) || { ts: 0 }).ts - (lastMsg(a.id) || { ts: 0 }).ts) || a.name.localeCompare(b.name, "vi");
function renderRooms() {
  $("roomList").replaceChildren(...[...rooms].sort(roomOrder).map(r => {
    const n = profile ? unreadCount(r.id) : 0;
    const b = el("button", "room" + (n ? " unread" : ""));
    const nm = el("div", "nm");
    nm.append(el("div", "t", r.name));
    const m = lastMsg(r.id);
    if (m) nm.append(el("div", "sub", previewOf(m)));
    b.append(el("span", "av", (r.name[0] || "?").toUpperCase()), nm);
    if (n) b.append(el("span", "badge", n >= 15 ? "15+" : String(n)));
    b.onclick = () => openRoom(r);
    return b;
  }));
  $("roomHint").textContent = rooms.length ? "" :
    (isAdmin() ? "Chưa có nhóm nào. Vào Quản lý để tạo nhóm." : "Chưa có nhóm nào. Báo quản lý tạo nhóm.");
  if (current) {
    const r = rooms.find(x => x.id === current.id);
    if (r) $("chatTitle").textContent = r.name;
  }
}

// ---------- Phòng chat ----------
function openRoom(r) {
  current = r;
  markRead(r.id); updateBadge(); renderRooms();
  $("toast").classList.remove("on");
  $("chatTitle").textContent = r.name;
  $("msgs").replaceChildren();
  $("text").value = "";
  updateSend();
  show("chat");
  stopMsgs = call(stopMsgs);
  stopMsgs = B.watchMessages(r.id, (list, err) => {
    if (err) { $("msgs").replaceChildren(el("div", "day", "Không tải được tin: " + errText(err))); return; }
    renderMsgs(list);
  });
}
function safeImage(src) { return /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(src); }
function renderMsgs(list) {
  const box = $("msgs");
  const nearEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 120;
  const last = list[list.length - 1];
  let prevDay = "";
  const nodes = [];
  list.forEach(m => {
    const dl = dayLabel(m.ts);
    if (dl !== prevDay) { nodes.push(el("div", "day", dl)); prevDay = dl; }
    const mine = m.uid === profile.uid;
    const d = el("div", "m" + (mine ? " me" : ""));
    if (!mine) d.append(el("div", "who", m.name));
    if (m.image && safeImage(m.image)) {
      const img = el("img"); img.src = m.image; img.alt = "Ảnh";
      img.onclick = e => { e.stopPropagation(); $("lightbox").firstElementChild.src = m.image; $("lightbox").classList.add("on"); };
      d.append(img);
    }
    if (m.text) d.append(richText(m.text));
    d.append(el("div", "tm", hhmm(m.ts)));
    if (mine || isAdmin()) d.onclick = () => {
      if (confirm("Xóa tin nhắn này?")) B.deleteMessage(current.id, m.id).catch(e => alert(errText(e)));
    };
    nodes.push(d);
  });
  box.replaceChildren(...nodes);
  if (nearEnd || (last && last.uid === profile.uid)) box.scrollTop = box.scrollHeight;
}
// Chỉ biến thành nút bấm các đường link cuộc gọi Jitsi, mọi link khác vẫn là chữ thường
const CALL_URL = /https:\/\/meet\.jit\.si\/[A-Za-z0-9_-]{8,80}(?:#[A-Za-z0-9_.=&-]*)?/g;
function richText(text) {
  const box = el("div", "tx");
  let last = 0, m;
  CALL_URL.lastIndex = 0;
  while ((m = CALL_URL.exec(text))) {
    if (m.index > last) box.append(text.slice(last, m.index));
    const a = el("a", "call", "Tham gia cuộc gọi");
    a.href = m[0]; a.target = "_blank"; a.rel = "noopener noreferrer";
    a.onclick = e => e.stopPropagation(); // không bật hộp thoại xóa tin
    box.append(a);
    last = m.index + m[0].length;
  }
  if (last < text.length) box.append(text.slice(last));
  return box;
}
async function startCall(video) {
  if (!current) return;
  const kind = video ? "video" : "thoại";
  if (!confirm(`Bắt đầu cuộc gọi ${kind} cho nhóm "${current.name}"? Mọi người trong nhóm sẽ thấy nút để tham gia.`)) return;
  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  const id = Array.from(bytes, b => (b % 36).toString(36)).join("");
  const url = `https://meet.jit.si/ChatCongTy-${id}#config.startWithVideoMuted=${video ? "false" : "true"}`;
  window.open(url, "_blank", "noopener"); // mở ngay khi bấm để trình duyệt không chặn
  try {
    await B.send(current.id, profile, (video ? "🎥 Cuộc gọi video" : "📞 Cuộc gọi thoại") + " do " + profile.name + " mở:\n" + url, "");
  } catch (e) { alert("Đã mở cuộc gọi nhưng không gửi được lời mời vào nhóm: " + errText(e)); }
}
function updateSend() { $("send").disabled = !$("text").value.trim(); }
async function sendText() {
  const text = $("text").value.trim();
  if (!text || !current) return;
  $("text").value = ""; updateSend(); autosize();
  try { await B.send(current.id, profile, text, ""); }
  catch (e) { $("text").value = text; updateSend(); alert("Không gửi được: " + errText(e)); }
}
function autosize() { const t = $("text"); t.style.height = "auto"; t.style.height = Math.min(t.scrollHeight, 110) + "px"; }

// Thu nhỏ ảnh để lưu gọn trong tin nhắn (không cần Firebase Storage trả phí)
function shrink(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const k = Math.min(1, 1024 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * k));
      c.height = Math.max(1, Math.round(img.height * k));
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      for (let q = 0.75; q >= 0.3; q -= 0.15) {
        const out = c.toDataURL("image/jpeg", q);
        if (out.length < 600000) return resolve(out);
      }
      reject(new Error("Ảnh quá lớn"));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Không đọc được ảnh")); };
    img.src = url;
  });
}
async function sendImage(file) {
  if (!file || !current) return;
  $("pick").disabled = true;
  try {
    const data = await shrink(file);
    await B.send(current.id, profile, $("text").value.trim(), data);
    $("text").value = ""; updateSend(); autosize();
  } catch (e) {
    alert("Không gửi được ảnh: " + (e.code ? errText(e) : e.message));
  } finally { $("pick").disabled = false; }
}

// ---------- Quản lý ----------
function openAdmin() {
  show("admin");
  stopUsers = call(stopUsers);
  stopUsers = B.watchUsers((list, err) => {
    if (err) { $("users").textContent = "Không tải được: " + errText(err); return; }
    list.sort((a, b) => (a.approved - b.approved) || a.name.localeCompare(b.name, "vi"));
    $("users").replaceChildren(...list.map(u => {
      const row = el("div", "urow");
      const info = el("div", "info");
      info.append(el("div", "", u.name + (u.role === "admin" ? " · quản lý" : "")), el("div", "muted", u.phone));
      row.append(info);
      if (!u.approved) row.append(el("span", "tag", "chờ duyệt"));
      if (u.uid !== profile.uid) {
        const act = (label, patch, cls) => {
          const b = el("button", cls, label);
          b.onclick = () => B.updateUser(u.uid, patch).catch(e => alert(errText(e)));
          row.append(b);
        };
        if (!u.approved) act("Duyệt", { approved: true }, "ok");
        else {
          act("Khóa", { approved: false });
          act(u.role === "admin" ? "Bỏ quản lý" : "Đặt làm quản lý", { role: u.role === "admin" ? "member" : "admin" });
        }
      }
      return row;
    }));
  });
}
async function addRoom() {
  const name = $("newRoom").value.trim();
  if (!name) return;
  $("roomErr").textContent = "";
  try { await B.createRoom(name); $("newRoom").value = ""; }
  catch (e) { $("roomErr").textContent = errText(e); }
}

// Nút Back của điện thoại: trả true nếu app đã tự xử lý
window.goBack = function () {
  if ($("lightbox").classList.contains("on")) { $("lightbox").classList.remove("on"); return true; }
  if ($("v-chat").classList.contains("on")) { stopMsgs = call(stopMsgs); current = null; show("rooms"); renderRooms(); updateBadge(); return true; }
  if ($("v-admin").classList.contains("on")) { stopUsers = call(stopUsers); show("rooms"); return true; }
  return false;
};

// ---------- Khởi động ----------
if (!B) show("setup");
else {
  $("aGo").onclick = submitAuth;
  $("aPass").onkeydown = e => { if (e.key === "Enter") submitAuth(); };
  $("aSwitch").onclick = () => setMode(mode === "login" ? "register" : "login");
  ["loadOut", "waitOut", "roomsOut"].forEach(id => $(id).onclick = () => B.logout());
  $("goAdmin").onclick = openAdmin;
  $("adminBack").onclick = () => window.goBack();
  $("chatBack").onclick = () => window.goBack();
  $("addRoom").onclick = addRoom;
  $("newRoom").onkeydown = e => { if (e.key === "Enter") addRoom(); };
  $("text").oninput = () => { updateSend(); autosize(); };
  $("send").onclick = sendText;
  $("callVoice").onclick = () => startCall(false);
  $("callVideo").onclick = () => startCall(true);
  // Máy tính: Enter gửi tin, Shift+Enter xuống dòng (không gửi khi đang gõ dấu tiếng Việt)
  $("text").onkeydown = e => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing && window.matchMedia("(hover: hover)").matches) {
      e.preventDefault(); sendText();
    }
  };
  $("pick").onclick = () => $("file").click();
  $("file").onchange = e => { const f = e.target.files[0]; e.target.value = ""; sendImage(f); };
  $("lightbox").onclick = () => $("lightbox").classList.remove("on");
  ["pointerdown", "keydown"].forEach(ev => addEventListener(ev, unlockAudio, { passive: true }));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && profile && current) { markRead(current.id); renderRooms(); updateBadge(); }
  });
  // Nút bật thông báo của trình duyệt (chỉ hiện khi trình duyệt hỗ trợ và chưa hỏi)
  const canAsk = () => "Notification" in window && Notification.permission === "default";
  $("notifCard").style.display = canAsk() ? "" : "none";
  $("notifOn").onclick = () => {
    try { Promise.resolve(Notification.requestPermission()).then(() => { $("notifCard").style.display = canAsk() ? "" : "none"; }); } catch (e) {}
  };
  setMode("login");
  show("loading");
  B.onAuth(onUser);
}
