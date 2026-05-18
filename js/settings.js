import {
  requireAuth, saveUserProfile, signOut, auth, db, collection, query, where,
  getDocs, uploadToCloudinary, toast, showModal, doc, deleteDoc, addDoc
} from "./data.js";

const $ = (s)=>document.querySelector(s);
let user, profile, orders=[];

(async ()=>{
  const r = await requireAuth();
  user = r.user; profile = r.profile;
  if(!profile?.role){ location.href="/question.html"; return; }
  hydrate();
  await loadOrders();
  renderDash();
})();

function hydrate(){
  $("#name").value = profile.name||"";
  $("#email").value = profile.email||user.email||"";
  if(profile.role==="owner"){
    $("#owner-only").classList.remove("hidden");
    $("#shop").value = profile.shop||"";
    $("#mobile").value = profile.mobile||"";
    $("#fssai").value = profile.fssai||"";
    $("#upi").value = profile.upi||"";
    $("#code-display").textContent = profile.code||"";
  } else {
    $("#owner-only").classList.add("hidden");
  }
  const init = (profile.name||"?")[0].toUpperCase();
  if(profile.pfp) $("#pfp").innerHTML = `<img src="${profile.pfp}"/>`;
  else $("#pfp").textContent = init;
}

document.querySelectorAll(".tab").forEach(t=>{
  t.addEventListener("click",()=>{
    document.querySelectorAll(".tab").forEach(x=>x.classList.remove("active"));
    t.classList.add("active");
    const tab = t.dataset.tab;
    $("#sec-profile").classList.toggle("hidden", tab!=="profile");
    $("#sec-dash").classList.toggle("hidden", tab!=="dash");
    if(tab==="dash") renderDash();
  });
});

$("#back").addEventListener("click",()=>location.href = profile.role==="owner"?"/index.html":"/worker.html");

$("#pfp").addEventListener("click",()=>$("#pfp-input").click());
$("#pfp-input").addEventListener("change", async e=>{
  const f = e.target.files[0]; if(!f) return;
  try{
    const url = await uploadToCloudinary(f);
    profile.pfp = url;
    await saveUserProfile(user.uid,{pfp:url});
    $("#pfp").innerHTML = `<img src="${url}"/>`;
    toast("Photo updated");
  }catch{ toast("Upload failed"); }
});

$("#save").addEventListener("click", async ()=>{
  const upd = { name:$("#name").value.trim() };
  if(profile.role==="owner"){
    upd.shop = $("#shop").value.trim();
    upd.mobile = $("#mobile").value.trim();
    upd.fssai = $("#fssai").value.trim();
    upd.upi = $("#upi").value.trim();
  }
  await saveUserProfile(user.uid, upd);
  Object.assign(profile, upd);
  toast("Saved");
});

$("#logout").addEventListener("click", async ()=>{
  await signOut(auth); location.href="/login.html";
});

async function loadOrders(){
  let q;
  if(profile.role==="owner"){
    q = query(collection(db,"orders"), where("ownerId","==",user.uid));
  } else {
    q = query(collection(db,"orders"), where("workerId","==",user.uid));
  }
  const snap = await getDocs(q);
  orders = snap.docs.map(d=>({id: d.id, ...d.data()}));
}

function withinRange(o, from, to){
  const t = o.createdAt||0;
  return t >= from && t <= to;
}

function renderDash(){
  const today0 = new Date(); today0.setHours(0,0,0,0);
  const todayOrders = orders.filter(o=>(o.createdAt||0) >= today0.getTime());
  const todayTotal = todayOrders.reduce((s,o)=>s+(o.total||0),0);
  const allTotal = orders.reduce((s,o)=>s+(o.total||0),0);
  $("#d-today").textContent = "₹"+todayTotal.toFixed(0);
  $("#d-today-c").textContent = todayOrders.length;
  $("#d-all").textContent = "₹"+allTotal.toFixed(0);
  $("#d-all-c").textContent = orders.length;
  drawChart();
}

function drawChart(){
  const canvas = $("#chart"); if(!canvas) return;
  const from = $("#from").valueAsDate;
  const to = $("#to").valueAsDate;
  let fromT, toT;
  if(from && to){ fromT = from.getTime(); toT = to.getTime()+86400000; }
  else { toT = Date.now(); fromT = toT - 7*86400000; }

  const days = Math.ceil((toT-fromT)/86400000);
  const buckets = new Array(days).fill(0);
  const labels = [];
  for(let i=0;i<days;i++){
    const d = new Date(fromT + i*86400000);
    labels.push((d.getMonth()+1)+"/"+d.getDate());
  }
  orders.forEach(o=>{
    if(!o.createdAt) return;
    if(o.createdAt<fromT || o.createdAt>=toT) return;
    const idx = Math.floor((o.createdAt-fromT)/86400000);
    buckets[idx] += o.total||0;
  });
  const ctx = canvas.getContext("2d");
  const W = canvas.width = canvas.offsetWidth;
  const H = canvas.height = 240;
  ctx.clearRect(0,0,W,H);
  const max = Math.max(1, ...buckets);
  const pad = 28;
  const bw = (W - pad*2) / days;
  
  ctx.strokeStyle = "rgba(0,0,0,.1)"; ctx.beginPath();
  ctx.moveTo(pad, H-pad); ctx.lineTo(W-pad, H-pad); ctx.stroke();
  
  buckets.forEach((v,i)=>{
    const h = (v/max)*(H-pad*2);
    const x = pad + i*bw + 2;
    const y = H-pad - h;
    const g = ctx.createLinearGradient(0,y,0,H-pad);
    g.addColorStop(0,"#4a8dff"); g.addColorStop(1,"#1f6bff");
    ctx.fillStyle = g;
    ctx.fillRect(x, y, bw-4, h);
    ctx.fillStyle = "#536b8e"; ctx.font="10px sans-serif"; ctx.textAlign="center";
    if(days<=14 || i%Math.ceil(days/10)===0) ctx.fillText(labels[i], x+bw/2-2, H-pad+14);
  });
}

$("#apply-range")?.addEventListener("click", drawChart);

$("#export")?.addEventListener("click", ()=>{
  const rows = [["Date","Worker","Items","Payment","Total"]];
  orders.forEach(o=>{
    rows.push([
      new Date(o.createdAt||0).toLocaleString(),
      o.workerName||"",
      (o.items||[]).map(i=>`${i.name} x${i.qty}`).join(" | "),
      o.payment||"",
      o.total||0
    ]);
  });
  const csv = rows.map(r=>r.map(c=>`"${(""+c).replace(/"/g,'""')}"`).join(",")).join("\n");
  const blob = new Blob([csv],{type:"text/csv"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = "sales-"+Date.now()+".csv"; a.click();
  URL.revokeObjectURL(url);
});

window.addEventListener("resize", ()=>{
  if(!$("#sec-dash").classList.contains("hidden")) drawChart();
});

$("#reset-settings-data")?.addEventListener("click", () => {
  if(orders.length === 0) return toast("No orders to reset!");
  
  const m = showModal(`
    <h3 style="margin-bottom:10px; color:var(--text)">Reset Dashboard Data?</h3>
    <p class="muted">Do you want to just delete the data, or backup and reset?</p>
    <div class="stack" style="margin-top:15px; gap:10px;">
      <button class="btn" style="background:#4a8dff" id="btn-backup-reset">📦 Backup & Reset</button>
      <button class="btn danger" id="btn-reset-now">🗑️ Reset Now (Delete Only)</button>
      <button class="btn ghost" id="btn-cancel">Cancel</button>
    </div>
  `);

  document.getElementById("btn-cancel").onclick = m.close;

  document.getElementById("btn-reset-now").onclick = async () => {
    if(!confirm("Are you sure? All orders will be deleted permanently!")) return;
    m.close(); toast("Deleting data...");
    for(let o of orders) await deleteDoc(doc(db, "orders", o.id));
    toast("Data Reset Successful!");
    setTimeout(()=>location.reload(), 1000);
  };

  document.getElementById("btn-backup-reset").onclick = async () => {
    m.close(); toast("Creating Backup...");
    const backupData = {
      ownerId: profile.role==="owner" ? user.uid : profile.ownerId,
      createdAt: Date.now(),
      totalOrders: orders.length,
      totalRevenue: orders.reduce((s,o)=>s+(o.total||0),0),
      orders: orders
    };
    await addDoc(collection(db, "backups"), backupData);
    toast("Backup saved. Clearing orders...");
    for(let o of orders) await deleteDoc(doc(db, "orders", o.id));
    toast("Backup & Reset Successful!");
    setTimeout(()=>location.reload(), 1000);
  };
});