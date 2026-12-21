// ---------- Login username + password (Firebase Auth) ----------
// Haru memilih login sungguhan (21 Des 2026): bikin akun cukup username
// dan password, tanpa email yang terlihat. Di belakang layar username
// dipetakan ke email sintetis username@kampung-sosial-3d.local (huruf
// kecil semua, jadi username tidak peka huruf besar/kecil) dan Firebase
// Auth email/password yang menyimpan akunnya. Hanya login yang
// dihidupkan dari Firebase; fitur paket 70 update lain tetap mati.
//
// Gender karakter (21 Des 2026, permintaan Haru): dipilih saat daftar
// lalu terkunci, tidak bisa ganti-ganti. Gender disimpan permanen di
// profil Firebase Auth akun itu sendiri (field photoURL diisi
// "gender:cowok" / "gender:cewek", field itu tidak dipakai hal lain),
// jadi melekat akun dan berlaku di HP mana pun. Firestore tidak
// dipakai: rules proyek yang terpasang menolak koleksi users dan
// fitur paket 70 update lain tetap mati. Akun lama yang belum punya
// gender diminta memilih satu kali saat login berikutnya, lalu
// terkunci dengan cara yang sama.
import { initializeApp } from 'firebase/app';
import {
  getAuth, setPersistence, browserLocalPersistence,
  createUserWithEmailAndPassword, signInWithEmailAndPassword,
  updateProfile, onAuthStateChanged, signOut,
} from 'firebase/auth';

const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyBUYSjxgCtBruJu2ajmftO2zt3GvR7gpG4',
  authDomain: 'kampung-sosial-3d.firebaseapp.com',
  projectId: 'kampung-sosial-3d',
  storageBucket: 'kampung-sosial-3d.firebasestorage.app',
  messagingSenderId: '611965263023',
  appId: '1:611965263023:web:f41394f8ce9225933cc85a'
};

const DOMAIN_EMAIL = 'kampung-sosial-3d.local';
const POLA_USERNAME = /^[A-Za-z0-9]{3,16}$/;

const layarLogin = document.getElementById('layar-login');
const layarPilih = document.getElementById('pilih');
const btnMenu = document.getElementById('btn-menu');
const inputNama = document.getElementById('nama');
const form = document.getElementById('form-login');
const inputUsername = document.getElementById('login-username');
const inputPassword = document.getElementById('login-password');
const btnKirim = document.getElementById('btn-login-kirim');
const pesanEl = document.getElementById('login-pesan');
const tabMasuk = document.getElementById('tab-masuk');
const tabDaftar = document.getElementById('tab-daftar');
const btnKeluar = document.getElementById('btn-keluar');
const bagianGender = document.getElementById('daftar-gender');
const btnDaftarCowok = document.getElementById('daftar-cowok');
const btnDaftarCewek = document.getElementById('daftar-cewek');

let mode = 'masuk'; // 'masuk' | 'daftar'
let sedangProses = false;
let genderDaftar = null; // pilihan gender di form daftar, belum terkunci
let genderAkun = null; // gender terkunci milik akun yang sedang login
let genderPending = null; // gender akun yang baru dibuat, menunggu profil tersimpan
let userAktif = null;

function perbaruiTombolKirim() {
  // Di mode daftar, Buat Akun hanya bisa ditekan setelah gender dipilih.
  btnKirim.disabled = sedangProses || (mode === 'daftar' && !genderDaftar);
}

function pilihGenderDaftar(gender) {
  genderDaftar = gender;
  btnDaftarCowok.classList.toggle('terpilih', gender === 'cowok');
  btnDaftarCewek.classList.toggle('terpilih', gender === 'cewek');
  btnDaftarCowok.setAttribute('aria-pressed', String(gender === 'cowok'));
  btnDaftarCewek.setAttribute('aria-pressed', String(gender === 'cewek'));
  perbaruiTombolKirim();
}
btnDaftarCowok.addEventListener('click', () => pilihGenderDaftar('cowok'));
btnDaftarCewek.addEventListener('click', () => pilihGenderDaftar('cewek'));

function setMode(m) {
  mode = m;
  tabMasuk.classList.toggle('terpilih', m === 'masuk');
  tabDaftar.classList.toggle('terpilih', m === 'daftar');
  tabMasuk.setAttribute('aria-pressed', String(m === 'masuk'));
  tabDaftar.setAttribute('aria-pressed', String(m === 'daftar'));
  btnKirim.textContent = m === 'masuk' ? 'Masuk' : 'Buat Akun';
  inputPassword.autocomplete = m === 'masuk' ? 'current-password' : 'new-password';
  bagianGender.classList.toggle('hidden', m !== 'daftar');
  perbaruiTombolKirim();
  tampilkanPesan('');
}
tabMasuk.addEventListener('click', () => setMode('masuk'));
tabDaftar.addEventListener('click', () => setMode('daftar'));

function tampilkanPesan(teks, sukses = false) {
  pesanEl.textContent = teks;
  pesanEl.classList.toggle('sukses', sukses);
}

// Validasi username persis permintaan Haru: hanya huruf dan angka,
// tanpa spasi. Pesan dibedakan supaya jelas salahnya di mana.
function validasiUsername(username) {
  if (!username) return 'Username belum diisi.';
  if (/\s/.test(username)) return 'Username tidak boleh pakai spasi ya. Hanya huruf dan angka.';
  if (!/^[A-Za-z0-9]+$/.test(username)) return 'Username hanya boleh huruf dan angka, tanpa simbol.';
  if (username.length < 3) return 'Username minimal 3 karakter.';
  if (username.length > 16) return 'Username maksimal 16 karakter.';
  return '';
}

function pesanErrorFirebase(e) {
  switch (e && e.code) {
    case 'auth/email-already-in-use':
      return 'Username itu sudah dipakai orang lain. Coba username lain, atau masuk kalau itu akunmu.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      // Firebase sengaja memberi error yang sama untuk "akun belum
      // terdaftar" dan "password salah", jadi pesannya harus menyebut
      // dua kemungkinan itu dengan jelas, jangan cuma "password salah".
      return mode === 'masuk'
        ? 'Gagal masuk. Kalau belum pernah daftar, atau daftar sebelumnya gagal, tekan tab Daftar di atas dulu ya. Kalau sudah punya akun, cek lagi username dan password-nya.'
        : 'Username atau password salah. Cek lagi ya.';
    case 'auth/weak-password':
      return 'Password terlalu pendek, minimal 6 karakter.';
    case 'auth/operation-not-allowed':
    case 'auth/configuration-not-found':
      return 'Login belum diaktifkan di server game. Kasih tahu admin game ya (Firebase Authentication > Email/Password).';
    case 'auth/network-request-failed':
      return 'Tidak ada koneksi internet. Cek jaringanmu lalu coba lagi.';
    case 'auth/too-many-requests':
      return 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.';
    case 'auth/invalid-email':
      return 'Username tidak valid. Hanya huruf dan angka, tanpa spasi.';
    default:
      return 'Gagal ' + (mode === 'masuk' ? 'masuk' : 'daftar') + '. Coba lagi sebentar lagi ya.';
  }
}

const auth = getAuth(initializeApp(FIREBASE_CONFIG));
// Sesi persisten: reload halaman tidak perlu login ulang.
setPersistence(auth, browserLocalPersistence).catch(() => {});

function usernameDariUser(user) {
  if (user.displayName) return user.displayName;
  return (user.email || '').split('@')[0];
}

function genderDariUser(user) {
  const cocok = /^gender:(cowok|cewek)$/.exec(user.photoURL || '');
  return cocok ? cocok[1] : null;
}

function umumkanGender() {
  window.dispatchEvent(new CustomEvent('ks3d-gender', { detail: { gender: genderAkun } }));
}

// Dipakai main.js: membaca gender terkunci akun dan mengunci gender
// akun lama yang baru memilih satu kali. Sekali terkunci, kunciGender
// tidak pernah menimpa gender yang sudah ada.
window.KS3DAuth = {
  genderAkun: () => genderAkun,
  async kunciGender(gender) {
    if (genderAkun) return genderAkun;
    if (!userAktif) throw new Error('belum login');
    if (gender !== 'cowok' && gender !== 'cewek') throw new Error('gender tidak valid');
    await updateProfile(userAktif, { photoURL: 'gender:' + gender });
    genderAkun = gender;
    umumkanGender();
    return genderAkun;
  },
};

onAuthStateChanged(auth, user => {
  userAktif = user;
  if (user) {
    const username = usernameDariUser(user);
    genderAkun = genderDariUser(user) || genderPending;
    // Nama player di game otomatis memakai username, tidak bisa diganti
    // manual supaya tidak membingungkan.
    inputNama.value = username;
    inputNama.readOnly = true;
    layarLogin.classList.add('hidden');
    layarPilih.classList.remove('hidden');
    btnMenu.classList.remove('hidden');
  } else {
    genderAkun = null;
    genderPending = null;
    layarLogin.classList.remove('hidden');
    layarPilih.classList.add('hidden');
    btnMenu.classList.add('hidden');
  }
  umumkanGender();
});

form.addEventListener('submit', async e => {
  e.preventDefault();
  if (sedangProses) return;
  const username = inputUsername.value.trim();
  const password = inputPassword.value;
  const salahUsername = validasiUsername(username);
  if (salahUsername) { tampilkanPesan(salahUsername); inputUsername.focus(); return; }
  if (!POLA_USERNAME.test(username)) { tampilkanPesan('Username hanya boleh huruf dan angka, 3-16 karakter, tanpa spasi.'); return; }
  if (password.length < 6) { tampilkanPesan('Password minimal 6 karakter.'); inputPassword.focus(); return; }
  if (mode === 'daftar' && !genderDaftar) {
    tampilkanPesan('Pilih gender karaktermu dulu ya, Cowok atau Cewek. Sekali dipilih tidak bisa diganti.');
    return;
  }

  const email = username.toLowerCase() + '@' + DOMAIN_EMAIL;
  sedangProses = true;
  perbaruiTombolKirim();
  btnKirim.textContent = mode === 'masuk' ? 'Masuk…' : 'Membuat akun…';
  tampilkanPesan('');
  try {
    if (mode === 'daftar') {
      // Gender pilihan form langsung jadi gender terkunci akun baru.
      genderPending = genderDaftar;
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      userAktif = cred.user;
      // Simpan username persis seperti diketik (huruf besar/kecilnya)
      // sebagai nama tampil dan gender terkunci di photoURL profil.
      let profilTersimpan = false;
      for (let coba = 0; coba < 2 && !profilTersimpan; coba++) {
        try {
          await updateProfile(cred.user, { displayName: username, photoURL: 'gender:' + genderDaftar });
          profilTersimpan = true;
        } catch (err) { /* coba sekali lagi, lalu jalur akun lama */ }
      }
      if (profilTersimpan) {
        genderAkun = genderDaftar;
        genderPending = null;
        umumkanGender();
        tampilkanPesan('Akun berhasil dibuat. Selamat datang, ' + username + '!', true);
      } else {
        // Akun terbuat tapi gender belum tersimpan di server: jangan
        // kunci diam-diam, layar berikutnya meminta memilih satu kali.
        genderPending = null;
        genderAkun = null;
        umumkanGender();
        tampilkanPesan('Akun berhasil dibuat, tapi gender belum tersimpan. Pilih gender karaktermu di layar berikutnya ya.', true);
      }
    } else {
      await signInWithEmailAndPassword(auth, email, password);
      tampilkanPesan('Berhasil masuk. Selamat datang kembali!', true);
    }
    inputPassword.value = '';
    // onAuthStateChanged yang membuka layar pilih karakter.
  } catch (err) {
    genderPending = null;
    tampilkanPesan(pesanErrorFirebase(err));
  } finally {
    sedangProses = false;
    perbaruiTombolKirim();
    btnKirim.textContent = mode === 'masuk' ? 'Masuk' : 'Buat Akun';
  }
});

btnKeluar.addEventListener('click', async () => {
  btnKeluar.disabled = true;
  try { await signOut(auth); } catch (err) { /* tetap muat ulang ke layar login */ }
  location.reload();
});

setMode('masuk');
