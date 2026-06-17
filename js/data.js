// data.js — Firebase init + DB/Storage/Auth helpers (acts as the data API)
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword,
  createUserWithEmailAndPassword, GoogleAuthProvider, signInWithPopup,
  signOut, updateProfile
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, updateDoc, deleteDoc,
  collection, addDoc, getDocs, query, where, onSnapshot,
  serverTimestamp, orderBy
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAhScqRViJMBouB_gN7E_thvNCsU0v4Yc8",
  authDomain: "skedz-496712.firebaseapp.com",
  projectId: "skedz-496712",
  storageBucket: "skedz-496712.firebasestorage.app",
  messagingSenderId: "697426663825",
  appId: "1:697426663825:web:28a7abe7775d6618206230",
  measurementId: "G-CD4LVZLH2F"
};

// Cloudinary
export const CLOUDINARY = {
  cloudName: "dnrgcl6ah",
  uploadPreset: "invoice"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const googleProvider = new GoogleAuthProvider();

// Re-export everything pages need (so other JS only imports from data.js)
export {
  onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signInWithPopup, signOut, updateProfile,
  doc, getDoc, setDoc, updateDoc, deleteDoc,
  collection, addDoc, getDocs, query, where, onSnapshot, serverTimestamp, orderBy
};

// Helpers
export async function getUserProfile(uid){
  const snap = await getDoc(doc(db, "users", uid));
  return snap.exists() ? snap.data() : null;
}

export async function saveUserProfile(uid, data){
  await setDoc(doc(db, "users", uid), data, { merge: true });
}

export async function findOwnerByCode(code){
  const q = query(collection(db,"users"), where("role","==","owner"), where("code","==",code));
  const snap = await getDocs(q);
  if(snap.empty) return null;
  const d = snap.docs[0];
  return { id: d.id, ...d.data() };
}

// Cloudinary unsigned upload
export async function uploadToCloudinary(file){
  const fd = new FormData();
  fd.append("file", file);
  fd.append("upload_preset", CLOUDINARY.uploadPreset);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY.cloudName}/image/upload`, {
    method:"POST", body:fd
  });
  if(!res.ok) throw new Error("Upload failed");
  const json = await res.json();
  return json.secure_url;
}

// Toast
export function toast(msg, ms=2200){
  const t = document.createElement("div");
  t.className = "toast"; t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(()=>t.remove(), ms);
}

// Modal
export function showModal(html){
  const bg = document.createElement("div");
  bg.className = "modal-bg";
  bg.innerHTML = `<div class="modal glass">${html}</div>`;
  document.body.appendChild(bg);
  bg.addEventListener("click",(e)=>{ if(e.target===bg) bg.remove(); });
  return { el: bg, close: ()=>bg.remove() };
}

// Auth guard helper — resolves with {user, profile}
export function requireAuth(redirectTo="/login.html"){
  return new Promise((resolve)=>{
    onAuthStateChanged(auth, async (user)=>{
      if(!user){ location.href = redirectTo; return; }
      const profile = await getUserProfile(user.uid);
      resolve({ user, profile });
    });
  });
}
