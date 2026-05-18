import {
  auth, googleProvider, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signInWithPopup, updateProfile, getUserProfile, saveUserProfile, toast
} from "./data.js";

const $ = (s)=>document.querySelector(s);
let mode = "login"; // or "signup"

function render(){
  $("#title").textContent = mode==="login" ? "Welcome back" : "Create account";
  $("#sub").textContent = mode==="login" ? "Sign in to continue" : "Join us — it's quick";
  $("#name-field").classList.toggle("hidden", mode==="login");
  $("#submit-btn").textContent = mode==="login" ? "Sign in" : "Create account";
  $("#switch-text").innerHTML = mode==="login"
    ? `Don't have an account? <a id="switch">Sign up</a>`
    : `Already have an account? <a id="switch">Sign in</a>`;
  $("#switch").onclick = ()=>{ mode = mode==="login"?"signup":"login"; render(); };
  $("#err").textContent = "";
}

async function afterLogin(user, displayName){
  let profile = await getUserProfile(user.uid);
  if(!profile){
    await saveUserProfile(user.uid, {
      email: user.email, name: displayName || user.displayName || "", createdAt: Date.now()
    });
    location.href = "/question.html";
  } else if(!profile.role){
    location.href = "/question.html";
  } else {
    location.href = profile.role === "owner" ? "/index.html" : "/worker.html";
  }
}

$("#form").addEventListener("submit", async (e)=>{
  e.preventDefault();
  const email = $("#email").value.trim();
  const pass = $("#password").value;
  const name = $("#name").value.trim();
  const err = $("#err"); err.textContent = "";
  const btn = $("#submit-btn"); btn.disabled = true;
  const orig = btn.textContent; btn.innerHTML = `<span class="spinner"></span>`;
  try{
    if(mode==="login"){
      const cred = await signInWithEmailAndPassword(auth, email, pass);
      await afterLogin(cred.user);
    } else {
      if(!name) throw new Error("Enter your name");
      const cred = await createUserWithEmailAndPassword(auth, email, pass);
      if(name) await updateProfile(cred.user,{ displayName:name });
      await afterLogin(cred.user, name);
    }
  } catch(e2){
    err.textContent = (e2.message||"").replace("Firebase: ","");
  } finally { btn.disabled=false; btn.textContent=orig; }
});

$("#google-btn").addEventListener("click", async ()=>{
  $("#err").textContent="";
  try{
    const cred = await signInWithPopup(auth, googleProvider);
    await afterLogin(cred.user);
  } catch(e){ $("#err").textContent = e.message; }
});

// If already logged in, route appropriately
import { onAuthStateChanged } from "./data.js";
onAuthStateChanged(auth, async (u)=>{
  if(!u) return;
  const p = await getUserProfile(u.uid);
  if(!p || !p.role) location.href = "/question.html";
  else location.href = p.role==="owner" ? "/index.html" : "/worker.html";
});

render();
