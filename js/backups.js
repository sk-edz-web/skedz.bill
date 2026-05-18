import { requireAuth, db, collection, getDocs, query, where, orderBy } from "./data.js";

const $ = (s)=>document.querySelector(s);

(async ()=>{
  const r = await requireAuth();
  const user = r.user; 
  const profile = r.profile;
  
  if(profile.role !== "owner") {
    location.href = "/index.html"; return;
  }
  
  $("#back").addEventListener("click", () => location.href="/index.html");
  
  loadBackups(user.uid);
})();

async function loadBackups(ownerId) {
  const q = query(collection(db, "backups"), where("ownerId", "==", ownerId), orderBy("createdAt", "desc"));
  const snap = await getDocs(q);
  const list = $("#backups-list");
  
  if(snap.empty) {
    list.innerHTML = `<p class="muted">No backups found.</p>`;
    return;
  }
  
  list.innerHTML = snap.docs.map(d => {
    const data = d.data();
    const date = new Date(data.createdAt).toLocaleString();
    return `
      <div class="glass" style="padding: 16px; border-radius: 16px;">
        <div style="display:flex; justify-content:space-between; margin-bottom:8px;">
          <div style="font-weight:bold; color:var(--text)">${date}</div>
        </div>
        <div class="stat-row" style="margin-bottom:0;">
          <div class="stat"><div class="lbl">Total Orders</div><div class="val">${data.totalOrders}</div></div>
          <div class="stat"><div class="lbl">Total Revenue</div><div class="val" style="color:#1f6bff">₹${Math.round(data.totalRevenue)}</div></div>
        </div>
      </div>
    `;
  }).join("");
}