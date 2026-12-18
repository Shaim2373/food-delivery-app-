const $ = selector => document.querySelector(selector);
const money = value => 'RM ' + Number(value).toFixed(2);
let menu = [], category = 'All', cart = JSON.parse(localStorage.getItem('bitedash-cart') || '{}');
const safe = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function request(url, options) { const response = await fetch(url, options); const data = response.status === 204 ? {} : await response.json(); if (!response.ok) throw new Error(data.error || 'Something went wrong'); return data; }
async function loadMenu() {
  try { const data = await request('/api/menu'); menu = data.items; renderFilters(data.categories); renderMenu(); renderCart(); }
  catch (error) { $('#menu-grid').innerHTML = '<p class="muted">Menu could not load. Please refresh.</p>'; }
}
function renderFilters(categories) {
  $('#filters').innerHTML = categories.map(c => `<button class="filter ${c === category ? 'active' : ''}" data-category="${safe(c)}">${safe(c)}</button>`).join('');
}
function renderMenu() {
  const query = $('#search').value.trim().toLowerCase();
  const visible = menu.filter(item => (category === 'All' || item.category === category) && [item.name,item.description,item.category].some(v => v.toLowerCase().includes(query)));
  $('#menu-grid').innerHTML = visible.length ? visible.map(item => `<article class="food-card"><div class="food-art" aria-hidden="true">${safe(item.emoji)}</div><div class="food-info"><div class="food-top"><h3>${safe(item.name)}</h3><span class="food-price">${money(item.price)}</span></div><p>${safe(item.description)}</p><button class="add-button" data-add="${item.id}">＋ Add to basket</button></div></article>`).join('') : '<p class="muted">No dishes found. Try another search.</p>';
}
function persist() { localStorage.setItem('bitedash-cart', JSON.stringify(cart)); renderCart(); }
function add(id, change=1) { cart[id] = (cart[id] || 0) + change; if (cart[id] <= 0) delete cart[id]; persist(); }
function cartItems() { return Object.entries(cart).map(([id, quantity]) => ({ item: menu.find(x => x.id === Number(id)), quantity })).filter(x => x.item); }
function renderCart() {
  const items = cartItems(), count = items.reduce((sum,x) => sum+x.quantity,0), subtotal = items.reduce((sum,x)=>sum+x.item.price*x.quantity,0);
  $('#cart-count').textContent = count; $('#subtotal').textContent = money(subtotal);
  $('#cart-items').innerHTML = items.length ? items.map(({item,quantity}) => `<div class="cart-row"><span class="cart-emoji">${safe(item.emoji)}</span><span><strong>${safe(item.name)}</strong><small>${money(item.price)} each</small></span><span class="qty"><button data-change="${item.id}" data-delta="-1" aria-label="Remove one">−</button>${quantity}<button data-change="${item.id}" data-delta="1" aria-label="Add one">＋</button></span></div>`).join('') : '<div class="empty">Your basket is waiting for something delicious.</div>';
  $('#checkout').disabled = !items.length; $('#checkout').style.opacity = items.length ? '1' : '.5';
}
function showCart(open) { $('#cart-panel').classList.toggle('open',open); $('#cart-panel').setAttribute('aria-hidden',String(!open)); $('#overlay').hidden = !open; }
$('#filters').addEventListener('click', e => { const button=e.target.closest('[data-category]'); if(!button)return; category=button.dataset.category; renderFilters(['All',...new Set(menu.map(x=>x.category))]); renderMenu(); });
$('#menu-grid').addEventListener('click', e => { const button=e.target.closest('[data-add]'); if(button)add(Number(button.dataset.add)); });
$('#cart-items').addEventListener('click', e => { const button=e.target.closest('[data-change]'); if(button)add(Number(button.dataset.change),Number(button.dataset.delta)); });
$('#search').addEventListener('input',renderMenu);
$('#open-cart').addEventListener('click',()=>showCart(true)); $('#close-cart').addEventListener('click',()=>showCart(false)); $('#overlay').addEventListener('click',()=>showCart(false));
$('#checkout').addEventListener('click',()=>{ if(!cartItems().length)return; showCart(false); $('#checkout-dialog').showModal(); });
$('#close-checkout').addEventListener('click',()=>$('#checkout-dialog').close());
$('#checkout-form').addEventListener('submit',async e=>{
  e.preventDefault(); const form=e.currentTarget, button=form.querySelector('button[type="submit"],button:not([type])'); button.disabled=true; $('#checkout-error').textContent='';
  const data=Object.fromEntries(new FormData(form).entries()); data.items=cartItems().map(({item,quantity})=>({menuItemId:item.id,quantity}));
  try { const result=await request('/api/orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}); cart={}; persist(); form.reset(); $('#checkout-dialog').close(); alert(`Order #${result.order.id} placed! Total: ${money(result.order.total)}. Thank you!`); }
  catch(error){ $('#checkout-error').textContent=error.message; } finally { button.disabled=false; }
});
$('#track-form').addEventListener('submit',async e=>{e.preventDefault();const phone=new FormData(e.currentTarget).get('phone');const target=$('#order-results');target.textContent='Looking up…';try{const data=await request('/api/orders?phone='+encodeURIComponent(phone));target.innerHTML=data.orders.length?data.orders.map(o=>`<div class="order-card"><b>Order #${o.id}</b> · ${safe(o.status)}<br><span>${money(o.total)} · ${safe(new Date(o.createdAt).toLocaleString())}</span></div>`).join(''):'<p class="muted">No orders found for this number.</p>';}catch(err){target.textContent=err.message;}});
$('#year').textContent=new Date().getFullYear(); loadMenu();