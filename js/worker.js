import {
  requireAuth, db, collection, query, where, onSnapshot, toast
} from "./data.js";

const $ = (s)=>document.querySelector(s);
let user, profile;
let products = [];
let cart = {}; // id -> {product, qty}

(async ()=>{
  const r = await requireAuth();
  user = r.user; profile = r.profile;
  if(!profile || profile.role!=="worker"){
    location.href = profile?.role==="owner" ? "/index.html" : "/question.html";
    return;
  }
  $("#brand").textContent = profile.ownerName || "Shop";
  loadProducts();
  // restore cart
  const saved = sessionStorage.getItem("cart");
  if(saved){ cart = JSON.parse(saved); updateBar(); }
})();

$("#settings-btn").addEventListener("click",()=>location.href="/settings.html");

function loadProducts(){
  const q = query(collection(db,"products"), where("ownerId","==",profile.ownerId));
  onSnapshot(q,(snap)=>{
    products = snap.docs.map(d=>({id:d.id,...d.data()}));
    render();
  });
}

function render(){
  const term = $("#search").value.toLowerCase();
  const filtered = products.filter(p=>p.name.toLowerCase().includes(term));
  const grid = $("#grid");
  if(!filtered.length){ grid.innerHTML = `<p class="muted">No products</p>`; return; }
  grid.innerHTML = filtered.map(p=>{
    const sel = cart[p.id];
    return `<div class="card glass product-pick ${sel?'selected':''}" data-id="${p.id}">
      ${sel?`<div class="qty">${sel.qty}</div>`:''}
      <img src="${p.image||''}" alt="${p.name}"/>
      <div class="name">${p.name}</div>
      <div class="price">₹${p.price}</div>
    </div>`;
  }).join("");
  grid.querySelectorAll("[data-id]").forEach(el=>{
    el.onclick = ()=>toggleCart(el.dataset.id);
  });
}

function toggleCart(id){
  const p = products.find(x=>x.id===id);
  if(cart[id]){ cart[id].qty++; }
  else cart[id] = { product:p, qty:1 };
  sessionStorage.setItem("cart", JSON.stringify(cart));
  render(); updateBar();
}

function updateBar(){
  const items = Object.values(cart);
  const bar = $("#sel-bar");
  if(!items.length){ bar.classList.add("hidden"); return; }
  bar.classList.remove("hidden");
  const total = items.reduce((s,i)=>s+i.product.price*i.qty,0);
  const count = items.reduce((s,i)=>s+i.qty,0);
  $("#sel-count").textContent = `${count} item${count>1?'s':''}`;
  $("#sel-total").textContent = `₹${total.toFixed(0)}`;
}

$("#search").addEventListener("input", render);
$("#place").addEventListener("click", ()=>location.href="/cart.html");
$("#clear").addEventListener("click", ()=>{
  cart = {}; sessionStorage.removeItem("cart"); render(); updateBar();
});
