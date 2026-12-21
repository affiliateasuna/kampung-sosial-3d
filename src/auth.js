// ---------- Login username + password (Firebase Auth) ----------
// Haru memilih login sungguhan (21 Des 2026): bikin akun cukup username
// dan password, tanpa email yang terlihat. Di belakang layar username
// dipetakan ke email sintetis username@kampung-sosial-3d.local (huruf
// kecil semua, jadi username tidak peka huruf besar/kecil) dan Firebase
// Auth email/password yang menyimpan akunnya. Hanya login yang
// dihidupkan dari Firebase; fitur paket 70 update lain tetap mati.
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

let mode = 'masuk'; // 'masuk' | 'daftar'
let sedangProses = false;

function setMode(m) {
  mode = m;
  tabMasuk.classList.toggle('terpilih', m === 'masuk');
  tabDaftar.classList.toggle('terpilih', m === 'daftar');
  tabMasuk.setAttribute('aria-pressed', String(m === 'masuk'));
  tabDaftar.setAttribute('aria-pressed', String(m === 'daftar'));
  btnKirim.textContent = m === 'masuk' ? 'Masuk' : 'Buat Akun';
  inputPassword.autocomplete = m === 'masuk' ? 'current-password' : 'new-password';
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

onAuthStateChanged(auth, user => {
  if (user) {
    const username = usernameDariUser(user);
    // Nama player di game otomatis memakai username, tidak bisa diganti
    // manual supaya tidak membingungkan.
    inputNama.value = username;
    inputNama.readOnly = true;
    layarLogin.classList.add('hidden');
    layarPilih.classList.remove('hidden');
    btnMenu.classList.remove('hidden');
  } else {
    layarLogin.classList.remove('hidden');
    layarPilih.classList.add('hidden');
    btnMenu.classList.add('hidden');
  }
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

  const email = username.toLowerCase() + '@' + DOMAIN_EMAIL;
  sedangProses = true;
  btnKirim.disabled = true;
  btnKirim.textContent = mode === 'masuk' ? 'Masuk…' : 'Membuat akun…';
  tampilkanPesan('');
  try {
    if (mode === 'daftar') {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      // Simpan username persis seperti diketik (huruf besar/kecilnya)
      // sebagai nama tampil; login berikutnya tidak peka huruf.
      try { await updateProfile(cred.user, { displayName: username }); } catch (err) { /* nama tampil opsional */ }
      tampilkanPesan('Akun berhasil dibuat. Selamat datang, ' + username + '!', true);
    } else {
      await signInWithEmailAndPassword(auth, email, password);
      tampilkanPesan('Berhasil masuk. Selamat datang kembali!', true);
    }
    inputPassword.value = '';
    // onAuthStateChanged yang membuka layar pilih karakter.
  } catch (err) {
    tampilkanPesan(pesanErrorFirebase(err));
  } finally {
    sedangProses = false;
    btnKirim.disabled = false;
    btnKirim.textContent = mode === 'masuk' ? 'Masuk' : 'Buat Akun';
  }
});

btnKeluar.addEventListener('click', async () => {
  btnKeluar.disabled = true;
  try { await signOut(auth); } catch (err) { /* tetap muat ulang ke layar login */ }
  location.reload();
});

setMode('masuk');
