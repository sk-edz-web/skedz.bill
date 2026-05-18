import { requireAuth, saveUserProfile, findOwnerByCode, toast } from "./data.js";

const $ = (s)=>document.querySelector(s);
let role = null;
let user, profile;

(async ()=>{
  const r = await requireAuth();
  user = r.user; profile = r.profile;
  if(profile && profile.role){
    location.href = profile.role==="owner" ? "/index.html" : "/worker.html";
    return;
  }
  $("#name").value = profile?.name || user.displayName || "";
})();

document.querySelectorAll(".role-pick button").forEach(b=>{
  b.addEventListener("click",()=>{
    document.querySelectorAll(".role-pick button").forEach(x=>x.classList.remove("active"));
    b.classList.add("active");
    role = b.dataset.role;
    $("#owner-fields").classList.toggle("hidden", role!=="owner");
    $("#worker-fields").classList.toggle("hidden", role!=="worker");
  });
});

function genCode(){
  let s = "";
  for(let i=0;i<10;i++) s += Math.floor(Math.random()*10);
  return s;
}

$("#save").addEventListener("click", async ()=>{
  if(!role) return toast("Pick a role first");
  const name = $("#name").value.trim();
  if(!name) return toast("Enter your name");

  if(role==="owner"){
    const shop = $("#shop").value.trim();
    const mobile = $("#mobile").value.trim();
    const fssai = $("#fssai").value.trim();
    const upi = $("#upi").value.trim();
    if(!shop || !mobile || !upi) return toast("Fill shop, mobile, UPI");
    const code = genCode();
    await saveUserProfile(user.uid, {
      role:"owner", name, shop, mobile, fssai, upi, code,
      email: user.email
    });
    toast("Your worker code: "+code, 4000);
    setTimeout(()=>location.href="/index.html", 1200);
  } else {
    const code = $("#wcode").value.trim();
    if(!/^\d{10}$/.test(code)) return toast("Enter 10-digit owner code");
    const owner = await findOwnerByCode(code);
    if(!owner) return toast("No owner with that code");
    await saveUserProfile(user.uid, {
      role:"worker", name, ownerId: owner.id, ownerName: owner.shop || owner.name,
      email: user.email
    });
    location.href="/worker.html";
  }
});
