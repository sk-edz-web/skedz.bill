import {
  requireAuth, db, collection, addDoc, getDocs, query, where, doc,
  updateDoc, deleteDoc, uploadToCloudinary, toast, showModal, signOut, auth, onSnapshot, orderBy
} from "./data.js";

const $ = (s)=>document.querySelector(s);
let user, profile;
let products = [];
let editingId = null;
let uploadedUrl = "";

(async ()=>{
  const r = await requireAuth();
  user = r.user; profile = r.profile;
  if(!profile || profile.role!=="owner"){
    location.href = profile?.role==="worker" ? "/worker.html" : "/question.html";
    return;
  }
  $("#brand").textContent = profile.shop || "Owner";
  loadProducts();
  loadWorkers();
})();

document.querySelectorAll(".tab").forEach(t=>{
  t.addEventListener("click",()=>{
    document.querySelectorAll(".tab").forEach(x=>x.classList.remove("active"));
    t.classList.add("active");
    const tab = t.dataset.tab;
    ["add","analyze","workers"].forEach(s=>{
      $("#sec-"+s).classList.toggle("hidden", s!==tab);
    });
  });
});

$("#settings-btn").addEventListener("click",()=>location.href="/settings.html");

$("#image-input").addEventListener("change", async (e)=>{
  const f = e.target.files[0]; if(!f) return;
  $("#upload-text").innerHTML = `<span class="spinner"></span> Uploading…`;
  try{
    uploadedUrl = await uploadToCloudinary(f);
    $("#upload-text").innerHTML = `<img src="${uploadedUrl}" />`;
  } catch{ toast("Upload failed"); $("#upload-text").textContent="Tap to choose image"; }
});
$("#upload-zone").addEventListener("click",()=>$("#image-input").click());

$("#add-form").addEventListener("submit", async (e)=>{
  e.preventDefault();
  const name = $("#p-name").value.trim();
  const price = parseFloat($("#p-price").value);
  if(!name || isNaN(price)) return toast("Fill name + price");
  if(!uploadedUrl && !editingId) return toast("Upload an image");
  const data = { name, price, image: uploadedUrl, ownerId: user.uid };
  if(editingId){
    await updateDoc(doc(db,"products",editingId), data);
    toast("Updated"); editingId = null;
  } else {
    await addDoc(collection(db,"products"), { ...data, createdAt: Date.now() });
    toast("Added");
  }
  $("#add-form").reset(); uploadedUrl=""; $("#upload-text").textContent="Tap to choose image";
});

async function loadProducts(){
  const q = query(collection(db,"products"), where("ownerId","==",user.uid));
  onSnapshot(q, (snap)=>{
    products = snap.docs.map(d=>({id:d.id,...d.data()}));
    renderProducts();
  });
}

function renderProducts(){
  const grid = $("#products-grid");
  if(!products.length){ grid.innerHTML = `<p class="muted">No items yet. Add some!</p>`; return; }
  grid.innerHTML = products.map(p=>`
    <div class="card glass product-card">
      <div class="actions">
        <button class="btn icon secondary" data-edit="${p.id}">✎</button>
        <button class="btn icon danger" data-del="${p.id}">✕</button>
      </div>
      <img src="${p.image||''}" alt="${p.name}"/>
      <div class="name">${p.name}</div>
      <div class="price">₹${p.price}</div>
    </div>`).join("");
  grid.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>{
    const p = products.find(x=>x.id===b.dataset.edit);
    editingId = p.id; uploadedUrl = p.image;
    $("#p-name").value = p.name; $("#p-price").value = p.price;
    $("#upload-text").innerHTML = `<img src="${p.image}"/>`;
    document.querySelector('[data-tab="add"]').click();
  });
  grid.querySelectorAll("[data-del]").forEach(b=>b.onclick=async ()=>{
    if(!confirm("Delete this item?")) return;
    await deleteDoc(doc(db,"products",b.dataset.del));
    toast("Deleted");
  });
}

async function loadWorkers(){
  const q = query(collection(db,"users"), where("role","==","worker"), where("ownerId","==",user.uid));
  const snap = await getDocs(q);
  const workers = snap.docs.map(d=>({id:d.id,...d.data()}));

  const ordersSnap = await getDocs(query(collection(db,"orders"), where("ownerId","==",user.uid)));
  const orders = ordersSnap.docs.map(d=>({id: d.id, ...d.data()}));

  $("#stat-workers").textContent = workers.length;
  $("#stat-orders").textContent = orders.length;
  const totalRev = orders.reduce((s,o)=>s+(o.total||0),0);
  $("#stat-rev").textContent = "₹"+totalRev.toFixed(0);

  $("#workers-list").innerHTML = workers.length ? workers.map(w=>{
    const wOrders = orders.filter(o=>o.workerId===w.id);
    const wRev = wOrders.reduce((s,o)=>s+(o.total||0),0);
    const init = (w.name||"?")[0].toUpperCase();
    return `<div class="worker-item glass">
      <div class="pfp">${init}</div>
      <div style="flex:1">
        <div style="font-weight:700">${w.name||"Unnamed"}</div>
        <div class="muted" style="font-size:12px">${wOrders.length} orders · ₹${wRev.toFixed(0)}</div>
      </div></div>`;
  }).join("") : `<p class="muted">No workers yet. Share your code: <b>${profile.code}</b></p>`;
}

$("#code-show").textContent = "Your code: loading…";
setTimeout(()=>{ $("#code-show").textContent = "Worker code: "+(profile?.code||""); }, 800);

$("#backups-btn")?.addEventListener("click", () => location.href = "/backups.html");

$("#reset-index-data")?.addEventListener("click", async () => {
  const ordersSnap = await getDocs(query(collection(db,"orders"), where("ownerId","==",user.uid)));
  const ordersData = ordersSnap.docs.map(d=>({id: d.id, ...d.data()}));
  
  if(ordersData.length === 0) return toast("No orders to reset!");
  handleResetModal(ordersData, user.uid);
});

function handleResetModal(ordersData, ownerId) {
  const m = showModal(`
    <h3 style="margin-bottom:10px; color:var(--text)">Reset Orders Data?</h3>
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
    for(let o of ordersData) await deleteDoc(doc(db, "orders", o.id));
    toast("Data Reset Successful!");
    setTimeout(()=>location.reload(), 1000);
  };

  document.getElementById("btn-backup-reset").onclick = async () => {
    m.close(); toast("Creating Backup...");
    const backupData = {
      ownerId: ownerId,
      createdAt: Date.now(),
      totalOrders: ordersData.length,
      totalRevenue: ordersData.reduce((s,o)=>s+(o.total||0),0),
      orders: ordersData
    };
    await addDoc(collection(db, "backups"), backupData);
    toast("Backup saved. Clearing orders...");
    for(let o of ordersData) await deleteDoc(doc(db, "orders", o.id));
    toast("Backup & Reset Successful!");
    setTimeout(()=>location.reload(), 1000);
  };
}