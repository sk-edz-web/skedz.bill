import {
  requireAuth, db, collection, addDoc, doc, getDoc, toast, showModal
} from "./data.js";

const $ = (s)=>document.querySelector(s);
let user, profile, owner;
let cart = JSON.parse(sessionStorage.getItem("cart")||"{}");
let extras = []; // [{name, price, qty}]

(async ()=>{
  const r = await requireAuth();
  user = r.user; profile = r.profile;
  if(!profile || profile.role!=="worker"){ location.href="/login.html"; return; }
  const oSnap = await getDoc(doc(db,"users",profile.ownerId));
  owner = oSnap.exists() ? oSnap.data() : {};
  render();
})();

$("#back").addEventListener("click",()=>location.href="/worker.html");

function allItems(){
  const items = Object.values(cart).map(c=>({
    name:c.product.name, price:c.product.price, qty:c.qty, image:c.product.image
  }));
  return [...items, ...extras.map(e=>({...e}))];
}

function total(){ return allItems().reduce((s,i)=>s+i.price*i.qty,0); }

function render(){
  const items = allItems();
  const list = $("#cart-list");
  if(!items.length){
    list.innerHTML = `<p class="muted">Cart is empty</p>`;
  } else {
    list.innerHTML = items.map((it,idx)=>`
      <div class="cart-row">
        ${it.image?`<img src="${it.image}"/>`:`<div style="width:48px;height:48px;border-radius:10px;background:#dde8ff"></div>`}
        <div class="nm">${it.name}</div>
        <div class="qbtns">
          <button data-dec="${idx}">−</button>
          <span>${it.qty}</span>
          <button data-inc="${idx}">+</button>
        </div>
        <div class="pr">₹${(it.price*it.qty).toFixed(0)}</div>
      </div>`).join("");
    list.querySelectorAll("[data-inc]").forEach(b=>b.onclick=()=>changeQty(+b.dataset.inc,1));
    list.querySelectorAll("[data-dec]").forEach(b=>b.onclick=()=>changeQty(+b.dataset.dec,-1));
  }
  $("#total").textContent = "₹"+total().toFixed(0);
}

function changeQty(idx, delta){
  const items = allItems();
  const it = items[idx];
  const cartLen = Object.keys(cart).length;
  if(idx < cartLen){
    const id = Object.keys(cart)[idx];
    cart[id].qty += delta;
    if(cart[id].qty<=0) delete cart[id];
    sessionStorage.setItem("cart", JSON.stringify(cart));
  } else {
    const ei = idx - cartLen;
    extras[ei].qty += delta;
    if(extras[ei].qty<=0) extras.splice(ei,1);
  }
  render();
}

// Add extra
$("#add-extra-form").addEventListener("submit",(e)=>{
  e.preventDefault();
  const name = $("#ex-name").value.trim();
  const price = parseFloat($("#ex-price").value);
  const qty = parseInt($("#ex-qty").value)||1;
  if(!name || isNaN(price)) return toast("Enter name & price");
  // try to match existing product in cart
  const matchId = Object.keys(cart).find(id=>cart[id].product.name.toLowerCase()===name.toLowerCase());
  if($("#add-mode").value==="main" && matchId){
    cart[matchId].qty += qty;
    sessionStorage.setItem("cart", JSON.stringify(cart));
  } else {
    extras.push({ name, price, qty });
  }
  e.target.reset(); $("#ex-qty").value=1;
  render();
});

// Place order
$("#place").addEventListener("click", ()=>{
  if(!allItems().length) return toast("Cart empty");
  openPaymentModal();
});

function openPaymentModal(){
  const t = total();
  const m = showModal(`
    <h2 style="margin-bottom:6px">Payment</h2>
    <p class="muted" style="margin-bottom:14px">Total: <b>₹${t.toFixed(0)}</b></p>
    <div class="stack">
      <button class="btn block" id="pay-cash">💵 Cash</button>
      <button class="btn secondary block" id="pay-upi">📱 UPI</button>
    </div>`);
  m.el.querySelector("#pay-cash").onclick = ()=>{ m.close(); finish("cash"); };
  m.el.querySelector("#pay-upi").onclick = ()=>{ m.close(); openUpiModal(t); };
}

function openUpiModal(t){
  const upi = owner.upi || "";
  const name = encodeURIComponent(owner.shop||owner.name||"Shop");
  const upiUri = `upi://pay?pa=${upi}&pn=${name}&am=${t.toFixed(2)}&cu=INR`;
  const qr = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(upiUri)}`;
  const m = showModal(`
    <h2 style="margin-bottom:6px">Scan to pay</h2>
    <p class="muted">UPI: ${upi}</p>
    <div style="display:flex;justify-content:center;margin:14px 0">
      <img src="${qr}" style="border-radius:14px;background:#fff;padding:8px"/>
    </div>
    <p style="text-align:center;font-weight:700">₹${t.toFixed(0)}</p>
    <button class="btn block" id="upi-done" style="margin-top:12px">Mark as Paid</button>`);
  m.el.querySelector("#upi-done").onclick = ()=>{ m.close(); finish("upi"); };
}

async function finish(payment){
  const items = allItems();
  const t = total();
  try{
    await addDoc(collection(db,"orders"),{
      ownerId: profile.ownerId, workerId: user.uid, workerName: profile.name,
      items, total: t, payment, createdAt: Date.now()
    });
  } catch(e){ toast("Save failed: "+e.message); return; }
  toast("Order placed!");
  showInvoiceModal(items, t, payment);
  // clear cart
  cart = {}; extras = []; sessionStorage.removeItem("cart");
}

function showInvoiceModal(items, t, payment){
  const invoiceItems = items.filter(i=>{
    // include all items in invoice (already filtered above with "print" rule via question fields)
    return true;
  });
  const printLines = invoiceItems.map(i=>`
    <tr><td>${i.name}</td><td>${i.qty}</td><td style="text-align:right">₹${(i.price*i.qty).toFixed(0)}</td></tr>`).join("");
  // Build invoice HTML for print using owner profile's "print" flags
  const showName = !!owner.name; // print name? question said name=not. So skip
  const showShop = true; // print
  const showMobile = true; // print
  const showFssai = !!owner.fssai;
  const head = `
    ${showShop?`<h2>${owner.shop||''}</h2>`:''}
    <div class="meta">
      ${showMobile && owner.mobile?`Ph: ${owner.mobile}<br/>`:''}
      ${showFssai?`FSSAI: ${owner.fssai}<br/>`:''}
      ${new Date().toLocaleString()}
    </div>`;
  const invoiceHtml = `
    <div class="invoice" id="invoice-print">
      ${head}
      <table>
        <thead><tr><th>Item</th><th>Qty</th><th style="text-align:right">Amt</th></tr></thead>
        <tbody>${printLines}</tbody>
      </table>
      <div class="total">Total: ₹${t.toFixed(0)}</div>
      <div class="ty">Payment: ${payment.toUpperCase()}<br/>Thank you!</div>
    </div>`;
  const m = showModal(`
    ${invoiceHtml}
    <div class="row" style="gap:10px;margin-top:14px;justify-content:center">
      <button class="btn secondary" id="inv-done">Done</button>
      <button class="btn" id="inv-print">Print</button>
    </div>`);
  m.el.querySelector("#inv-done").onclick = ()=>{ m.close(); location.href="/worker.html"; };
  m.el.querySelector("#inv-print").onclick = ()=>{
    try{
      window.print();
      setTimeout(()=>{ m.close(); location.href="/worker.html"; }, 500);
    } catch{ toast("Printer not found"); }
  };
}
