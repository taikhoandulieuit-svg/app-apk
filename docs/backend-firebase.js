// Lớp nối với Firebase (Authentication + Firestore). Giao diện chỉ gọi qua window.Backend.
(function () {
  const cfg = window.FIREBASE_CONFIG;
  if (!cfg || !cfg.apiKey || cfg.apiKey.indexOf("DIEN_") === 0 || typeof firebase === "undefined") {
    window.Backend = null;
    return;
  }
  firebase.initializeApp(cfg);
  const auth = firebase.auth();
  const db = firebase.firestore();
  const stamp = () => firebase.firestore.FieldValue.serverTimestamp();
  try { db.enablePersistence({ synchronizeTabs: false }).catch(() => {}); } catch (e) {}

  // Đăng nhập bằng số điện thoại: ghép thành email giả, không gửi thư thật
  const email = phone => phone + "@chat.congty.local";
  // Tin vừa gửi chưa có giờ máy chủ: lấy giờ ước tính để hiện ngay
  const ms = d => { const t = d.get("ts", { serverTimestamps: "estimate" }); return t && t.toMillis ? t.toMillis() : Date.now(); };

  window.Backend = {
    onAuth: cb => auth.onAuthStateChanged(u => cb(u ? { uid: u.uid } : null)),

    async register(phone, name, password) {
      const cred = await auth.createUserWithEmailAndPassword(email(phone), password);
      try {
        await db.collection("users").doc(cred.user.uid).set({
          name, phone, role: "member", approved: false, createdAt: stamp()
        });
      } catch (e) {
        await cred.user.delete().catch(() => {}); // không để lại tài khoản thiếu hồ sơ
        throw e;
      }
    },
    login: (phone, password) => auth.signInWithEmailAndPassword(email(phone), password),
    logout: () => auth.signOut(),

    watchProfile(uid, cb) {
      return db.collection("users").doc(uid).onSnapshot(
        d => cb(d.exists ? Object.assign({ uid }, d.data()) : null),
        err => cb(null, err));
    },
    watchRooms(cb) {
      return db.collection("rooms").orderBy("name").onSnapshot(
        s => cb(s.docs.map(d => ({ id: d.id, name: d.get("name") })), s.metadata.fromCache),
        err => cb([], false, err));
    },
    createRoom: (name, id) => (id ? db.collection("rooms").doc(id).set({ name })
                                  : db.collection("rooms").add({ name })),
    watchMessages(rid, cb, limit) {
      return db.collection("rooms").doc(rid).collection("messages")
        .orderBy("ts", "desc").limit(limit || 100).onSnapshot(
          s => cb(s.docs.map(d => ({
            id: d.id, uid: d.get("uid"), name: d.get("name"), text: d.get("text") || "",
            image: d.get("image") || "", ts: ms(d)
          })).reverse()),
          err => cb([], err));
    },
    send(rid, me, text, image) {
      const m = { uid: me.uid, name: me.name, text, ts: stamp() };
      if (image) m.image = image;
      return db.collection("rooms").doc(rid).collection("messages").add(m);
    },
    deleteMessage: (rid, mid) => db.collection("rooms").doc(rid).collection("messages").doc(mid).delete(),

    watchUsers(cb) {
      return db.collection("users").orderBy("name").onSnapshot(
        s => cb(s.docs.map(d => Object.assign({ uid: d.id }, d.data()))),
        err => cb([], err));
    },
    updateUser: (uid, patch) => db.collection("users").doc(uid).update(patch)
  };
})();
