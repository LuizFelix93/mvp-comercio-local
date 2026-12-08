const STORAGE_KEY = "mercadinho-mvp-v1";

const state = loadState();
let draftSale = [];

function loadState() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) return { products: [], sales: [] };
  try {
    const parsed = JSON.parse(saved);
    return {
      products: Array.isArray(parsed.products) ? parsed.products : [],
      sales: Array.isArray(parsed.sales) ? parsed.sales : []
    };
  } catch {
    return { products: [], sales: [] };
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const $ = (selector) => document.querySelector(selector);

function uid(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function toast(message) {
  const element = $("#toast");
  element.textContent = message;
  element.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => element.classList.remove("show"), 2600);
}

function switchView(viewName) {
  document.querySelectorAll(".view").forEach((view) => view.classList.remove("active"));
  document.querySelectorAll(".nav-item").forEach((item) => item.classList.toggle("active", item.dataset.view === viewName));
  $(`#${viewName}View`).classList.add("active");
  const titles = { dashboard: "Painel", products: "Produtos", sales: "Nova venda", history: "Histórico" };
  $("#pageTitle").textContent = titles[viewName];
  $("#sidebar").classList.remove("open");
  if (viewName === "dashboard") renderDashboard();
  if (viewName === "products") renderProducts();
  if (viewName === "sales") renderSale();
  if (viewName === "history") renderHistory();
}

document.querySelectorAll(".nav-item").forEach((item) => item.addEventListener("click", () => switchView(item.dataset.view)));
document.querySelectorAll("[data-go]").forEach((button) => button.addEventListener("click", () => switchView(button.dataset.go)));
$("#menuButton").addEventListener("click", () => $("#sidebar").classList.toggle("open"));

function renderDashboard() {
  const stock = state.products.reduce((sum, product) => sum + product.quantity, 0);
  const revenue = state.sales.reduce((sum, sale) => sum + sale.total, 0);
  $("#productCount").textContent = state.products.length;
  $("#stockCount").textContent = stock;
  $("#saleCount").textContent = state.sales.length;
  $("#revenueValue").textContent = money.format(revenue);

  const lowStock = state.products.filter((product) => product.quantity <= product.minimum);
  $("#lowStockList").innerHTML = lowStock.length
    ? lowStock.slice(0, 5).map((product) => `<div class="list-row"><div><strong>${escapeHtml(product.name)}</strong><small>${escapeHtml(product.category || "Sem categoria")}</small></div><span class="badge">${product.quantity} em estoque</span></div>`).join("")
    : '<p class="empty">Nenhum produto com estoque baixo.</p>';

  const recent = [...state.sales].reverse().slice(0, 5);
  $("#recentSalesList").innerHTML = recent.length
    ? recent.map((sale) => `<div class="list-row"><div><strong>${money.format(sale.total)}</strong><small>${sale.items.reduce((sum, item) => sum + item.quantity, 0)} itens</small></div><small>${formatDate(sale.createdAt)}</small></div>`).join("")
    : '<p class="empty">Nenhuma venda registrada.</p>';
}

function renderProducts() {
  const query = $("#productSearch").value.trim().toLowerCase();
  const products = state.products.filter((product) => `${product.name} ${product.category}`.toLowerCase().includes(query));
  $("#productsTable").innerHTML = products.length
    ? products.map((product) => `
      <tr>
        <td><strong>${escapeHtml(product.name)}</strong><small style="display:block;color:#657268;margin-top:3px">${escapeHtml(product.category || "Sem categoria")}</small></td>
        <td>${money.format(product.price)}</td>
        <td>${product.quantity <= product.minimum ? `<span class="badge">${product.quantity}</span>` : product.quantity}</td>
        <td>${product.minimum}</td>
        <td><div class="table-actions"><button onclick="editProduct('${product.id}')">Editar</button><button class="delete" onclick="deleteProduct('${product.id}')">Excluir</button></div></td>
      </tr>`).join("")
    : '<tr><td colspan="5" class="empty">Nenhum produto encontrado.</td></tr>';
}

$("#productSearch").addEventListener("input", renderProducts);

function openProductDialog(product = null) {
  $("#productDialogTitle").textContent = product ? "Editar produto" : "Novo produto";
  $("#productId").value = product?.id || "";
  $("#productName").value = product?.name || "";
  $("#productCategory").value = product?.category || "";
  $("#productPrice").value = product?.price ?? "";
  $("#productQuantity").value = product?.quantity ?? "";
  $("#productMinimum").value = product?.minimum ?? 5;
  $("#productDialog").showModal();
  $("#productName").focus();
}

$("#newProductButton").addEventListener("click", () => openProductDialog());
$("#closeDialog").addEventListener("click", () => $("#productDialog").close());
$("#cancelProduct").addEventListener("click", () => $("#productDialog").close());

$("#productForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const id = $("#productId").value;
  const data = {
    name: $("#productName").value.trim(),
    category: $("#productCategory").value.trim(),
    price: Number($("#productPrice").value),
    quantity: Number($("#productQuantity").value),
    minimum: Number($("#productMinimum").value)
  };
  if (!data.name || data.price < 0 || data.quantity < 0 || data.minimum < 0) return;

  if (id) {
    const index = state.products.findIndex((product) => product.id === id);
    state.products[index] = { ...state.products[index], ...data };
    toast("Produto atualizado.");
  } else {
    state.products.push({ id: uid("produto"), ...data });
    toast("Produto cadastrado.");
  }
  saveState();
  $("#productDialog").close();
  renderProducts();
  renderDashboard();
});

function editProduct(id) {
  openProductDialog(state.products.find((product) => product.id === id));
}

function deleteProduct(id) {
  const product = state.products.find((item) => item.id === id);
  if (!product || !confirm(`Excluir "${product.name}"?`)) return;
  state.products = state.products.filter((item) => item.id !== id);
  draftSale = draftSale.filter((item) => item.productId !== id);
  saveState();
  renderProducts();
  renderDashboard();
  toast("Produto excluído.");
}

function renderSale() {
  const select = $("#saleProduct");
  const available = state.products.filter((product) => product.quantity > 0);
  select.innerHTML = available.length
    ? available.map((product) => `<option value="${product.id}">${escapeHtml(product.name)} — ${money.format(product.price)} (${product.quantity} disponíveis)</option>`).join("")
    : '<option value="">Cadastre um produto com estoque</option>';
  select.disabled = available.length === 0;

  $("#saleItems").innerHTML = draftSale.length
    ? draftSale.map((item) => {
        const product = state.products.find((candidate) => candidate.id === item.productId);
        return `<div class="sale-item"><div><strong>${escapeHtml(product?.name || "Produto")}</strong><small>${item.quantity} × ${money.format(item.price)}</small></div><div><strong>${money.format(item.quantity * item.price)}</strong><button type="button" onclick="removeSaleItem('${item.productId}')">Remover</button></div></div>`;
      }).join("")
    : '<p class="empty">Nenhum item adicionado.</p>';

  const itemCount = draftSale.reduce((sum, item) => sum + item.quantity, 0);
  const total = draftSale.reduce((sum, item) => sum + item.quantity * item.price, 0);
  $("#saleItemCount").textContent = itemCount;
  $("#saleTotal").textContent = money.format(total);
  $("#finishSaleButton").disabled = draftSale.length === 0;
}

$("#saleForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const product = state.products.find((item) => item.id === $("#saleProduct").value);
  const quantity = Number($("#saleQuantity").value);
  if (!product || quantity < 1) return;

  const alreadyAdded = draftSale.find((item) => item.productId === product.id);
  const totalQuantity = (alreadyAdded?.quantity || 0) + quantity;
  if (totalQuantity > product.quantity) {
    toast(`Estoque insuficiente. Disponível: ${product.quantity}.`);
    return;
  }
  if (alreadyAdded) alreadyAdded.quantity = totalQuantity;
  else draftSale.push({ productId: product.id, quantity, price: product.price });
  $("#saleQuantity").value = 1;
  renderSale();
});

function removeSaleItem(productId) {
  draftSale = draftSale.filter((item) => item.productId !== productId);
  renderSale();
}

$("#finishSaleButton").addEventListener("click", () => {
  if (!draftSale.length) return;
  for (const item of draftSale) {
    const product = state.products.find((candidate) => candidate.id === item.productId);
    product.quantity -= item.quantity;
  }
  const total = draftSale.reduce((sum, item) => sum + item.quantity * item.price, 0);
  state.sales.push({ id: uid("venda"), createdAt: new Date().toISOString(), items: draftSale.map((item) => ({ ...item })), total });
  draftSale = [];
  saveState();
  renderSale();
  renderDashboard();
  toast("Venda registrada com sucesso.");
});

function renderHistory() {
  const query = $("#historySearch").value.trim().toLowerCase();
  const sales = [...state.sales].reverse().filter((sale) => {
    const names = sale.items.map((item) => state.products.find((product) => product.id === item.productId)?.name || "").join(" ");
    return `${names} ${formatDate(sale.createdAt)} ${sale.total}`.toLowerCase().includes(query);
  });
  $("#salesTable").innerHTML = sales.length
    ? sales.map((sale) => {
        const count = sale.items.reduce((sum, item) => sum + item.quantity, 0);
        const details = sale.items.map((item) => `${item.quantity}× ${escapeHtml(state.products.find((product) => product.id === item.productId)?.name || "Produto")}`).join(", ");
        return `<tr><td>${formatDate(sale.createdAt)}</td><td>${count}</td><td><strong>${money.format(sale.total)}</strong></td><td>${details}</td></tr>`;
      }).join("")
    : '<tr><td colspan="4" class="empty">Nenhuma venda encontrada.</td></tr>';
}

$("#historySearch").addEventListener("input", renderHistory);

function formatDate(value) {
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(value));
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[character]);
}

renderDashboard();
renderProducts();
