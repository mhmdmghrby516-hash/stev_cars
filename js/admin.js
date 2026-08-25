/* ================================================================
   admin.js
   Full live CRUD, image previews, category filtering, and debounced search.
   ================================================================ */
(() => {
  "use strict";

  const addForm = document.querySelector("#addCarForm");
  const editForm = document.querySelector("#editCarForm");
  const tableBody = document.querySelector("#carsTableBody");
  const searchInput = document.querySelector("#searchCar");
  const categoryFilter = document.querySelector("#categoryFilter");
  const imageInput = document.querySelector("#carImages");
  const imagePreview = document.querySelector("#imagePreview");
  const editModal = document.querySelector("#editModal");
  const toast = document.querySelector("#adminToast");
  const sidebar = document.querySelector("#adminSidebar");
  const sidebarToggle = document.querySelector("#sidebarToggle");
  const usersTableBody = document.querySelector("#usersTableBody");
  const userSearchInput = document.querySelector("#searchUser");
  const roleFilter = document.querySelector("#roleFilter");
  const fallbackImage = "../images/porsche-pic.jpg";
  const maximumImages = 5;
  let cars = [];
  let users = [];
  let currentUserId = null;
  let selectedFiles = [];
  let toastTimer;
  let lastFocusedElement;

  /** Return the first available value across legacy and current field names. */
  const read = (object, ...keys) => keys.map((key) => object?.[key]).find((value) => value !== undefined && value !== null);

  /** Normalize MySQL rows to a stable frontend shape. */
  const normalizeCar = (raw) => ({
    id: read(raw, "ID", "id"), name: read(raw, "Name", "name") || "—", model: read(raw, "Model", "model") || "—",
    category: read(raw, "Category", "category") || "Other", year: read(raw, "Year", "year") || "—",
    engineCC: read(raw, "Engine CC", "EngineCC", "engineCC") || "—", gearbox: read(raw, "Gearbox", "gearbox") || "—",
    color: read(raw, "Color", "color") || "—", passengers: read(raw, "Passengers", "passengers") || "—",
    fuel: read(raw, "Fuel", "fuel") || "—", price: Number(read(raw, "Price", "price") || 0),
    description: read(raw, "Description", "description") || "", image: read(raw, "img", "image") || fallbackImage
  });

  /** Delay rapid calls until typing has stopped. */
  function debounce(callback, delay = 280) {
    let timer;
    return (...argumentsList) => { clearTimeout(timer); timer = setTimeout(() => callback(...argumentsList), delay); };
  }

  /** Show success or error feedback without blocking the UI. */
  function showToast(message, isError = false) {
    clearTimeout(toastTimer);
    toast.textContent = message;
    toast.classList.toggle("error", isError);
    toast.classList.add("visible");
    toastTimer = setTimeout(() => toast.classList.remove("visible"), 3500);
  }

  /** Parse API responses and surface backend messages consistently. */
  async function parseResponse(response) {
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || payload.message || `Request failed (${response.status})`);
    return payload;
  }

  /** Update all dashboard counters from the unfiltered inventory. */
  function updateDashboard() {
    const count = (category) => cars.filter((car) => car.category.toLowerCase() === category.toLowerCase()).length;
    document.querySelector("#totalCars").textContent = cars.length;
    document.querySelector("#economyCars").textContent = count("Economy");
    document.querySelector("#sportCars").textContent = count("Sport");
    document.querySelector("#luxuryCars").textContent = count("Luxury");
    document.querySelector("#suvCars").textContent = count("SUV");
  }

  /** Render rows with DOM APIs so database text cannot inject markup. */
  function renderCars(list) {
    tableBody.replaceChildren();
    if (!list.length) {
      const row = tableBody.insertRow();
      const cell = row.insertCell();
      cell.colSpan = 6; cell.className = "table-message"; cell.textContent = "لا توجد سيارات مطابقة.";
      return;
    }
    list.forEach((car) => {
      const row = tableBody.insertRow();
      const carCell = row.insertCell(); carCell.className = "car-cell";
      const image = document.createElement("img"); image.src = car.image; image.alt = ""; image.loading = "lazy";
      const carText = document.createElement("div"); const name = document.createElement("strong"); name.textContent = car.name; const model = document.createElement("small"); model.textContent = `${car.model} · #${car.id}`; carText.append(name, model); carCell.append(image, carText);
      const categoryCell = row.insertCell(); const category = document.createElement("span"); category.className = "category-pill"; category.textContent = car.category; categoryCell.append(category);
      row.insertCell().textContent = car.year; row.insertCell().textContent = `${car.engineCC} CC`; row.insertCell().textContent = `${car.price.toLocaleString("ar-SA")} ر.س`;
      const actionCell = row.insertCell(); const actions = document.createElement("div"); actions.className = "row-actions";
      const edit = document.createElement("button"); edit.type = "button"; edit.dataset.action = "edit"; edit.dataset.id = car.id; edit.textContent = "تعديل"; edit.setAttribute("aria-label", `تعديل ${car.name}`);
      const remove = document.createElement("button"); remove.type = "button"; remove.dataset.action = "delete"; remove.dataset.id = car.id; remove.className = "delete"; remove.textContent = "حذف"; remove.setAttribute("aria-label", `حذف ${car.name}`);
      actions.append(edit, remove); actionCell.append(actions);
    });
  }

  /** Apply category and debounced text filters locally. */
  function filterCars() {
    const query = searchInput.value.trim().toLowerCase();
    const category = categoryFilter.value;
    renderCars(cars.filter((car) => {
      const searchable = `${car.id} ${car.name} ${car.model}`.toLowerCase();
      return searchable.includes(query) && (category === "All" || car.category === category);
    }));
  }

  /** Reload inventory from the persistent API. */
  async function fetchCars() {
    try {
      const response = await fetch("/api/cars", { headers: { Accept: "application/json" } });
      cars = (await parseResponse(response)).map(normalizeCar);
      updateDashboard(); filterCars();
    } catch (error) {
      tableBody.innerHTML = `<tr><td colspan="6" class="table-message">تعذر تحميل البيانات.</td></tr>`;
      showToast(error.message, true);
    }
  }

  function renderUsers(list) {
    usersTableBody.replaceChildren();
    if (!list.length) {
      const row = usersTableBody.insertRow(); const cell = row.insertCell(); cell.colSpan = 5; cell.className = "table-message"; cell.textContent = "لا توجد حسابات مطابقة."; return;
    }
    list.forEach((user) => {
      const row = usersTableBody.insertRow();
      const identity = row.insertCell(); identity.className = "user-cell";
      const avatar = document.createElement("span"); avatar.className = `user-avatar ${user.role === "admin" ? "admin" : ""}`; avatar.innerHTML = `<i class="fa-solid fa-${user.role === "admin" ? "shield-halved" : "user"}" aria-hidden="true"></i>`;
      const identityText = document.createElement("div"); const name = document.createElement("strong"); name.textContent = user.user_name; const id = document.createElement("small"); id.textContent = `#${user.id}`; identityText.append(name, id); identity.append(avatar, identityText);
      row.insertCell().textContent = user.email || "—";
      const roleCell = row.insertCell(); const roleSelect = document.createElement("select"); roleSelect.className = "role-select"; roleSelect.dataset.userId = user.id; roleSelect.setAttribute("aria-label", `صلاحية ${user.user_name}`); roleSelect.append(new Option("مستخدم", "user"), new Option("مدير", "admin")); roleSelect.value = user.role; roleSelect.disabled = !user.mutable || String(user.id) === String(currentUserId); roleCell.append(roleSelect);
      const statusCell = row.insertCell(); const status = document.createElement("span"); status.className = `account-status ${user.mutable ? "persistent" : "development"}`; status.textContent = user.mutable ? "قاعدة البيانات" : "تجريبي محلي"; statusCell.append(status);
      const actionCell = row.insertCell(); const remove = document.createElement("button"); remove.type = "button"; remove.className = "user-delete"; remove.dataset.userId = user.id; remove.textContent = "حذف"; remove.disabled = !user.mutable || String(user.id) === String(currentUserId); remove.setAttribute("aria-label", `حذف حساب ${user.user_name}`); actionCell.append(remove);
    });
  }

  function filterUsers() {
    const query = userSearchInput.value.trim().toLowerCase(); const role = roleFilter.value;
    renderUsers(users.filter((user) => `${user.user_name} ${user.email || ""}`.toLowerCase().includes(query) && (role === "All" || user.role === role)));
  }

  async function fetchUsers() {
    try {
      const [meResponse, usersResponse] = await Promise.all([fetch("/api/me", { headers: { Accept: "application/json" } }), fetch("/api/users", { headers: { Accept: "application/json" } })]);
      const me = await parseResponse(meResponse); users = await parseResponse(usersResponse); currentUserId = me.user.id;
      document.querySelector("#totalUsers").textContent = users.length; filterUsers();
    } catch (error) { usersTableBody.innerHTML = '<tr><td colspan="5" class="table-message">تعذر تحميل حسابات المستخدمين.</td></tr>'; showToast(error.message, true); }
  }

  /** Synchronize a FileList after users remove previews. */
  function syncFiles() {
    const transfer = new DataTransfer();
    selectedFiles.forEach((file) => transfer.items.add(file));
    imageInput.files = transfer.files;
  }

  /** Render removable local image previews and release object URLs. */
  function renderPreviews() {
    imagePreview.replaceChildren();
    selectedFiles.forEach((file, index) => {
      const item = document.createElement("div"); item.className = "preview-item";
      const image = document.createElement("img"); const objectURL = URL.createObjectURL(file); image.src = objectURL; image.alt = `معاينة الصورة ${index + 1}`; image.onload = () => URL.revokeObjectURL(objectURL);
      const remove = document.createElement("button"); remove.type = "button"; remove.textContent = "×"; remove.dataset.index = index; remove.setAttribute("aria-label", `إزالة الصورة ${index + 1}`);
      item.append(image, remove); imagePreview.append(item);
    });
  }

  /** Disable submit controls while an API mutation is running. */
  function setSubmitting(form, submitting) {
    form.querySelectorAll("button").forEach((button) => { button.disabled = submitting; });
  }

  /** Open the edit dialog and populate fields from the selected row. */
  function openEditModal(car) {
    lastFocusedElement = document.activeElement;
    const values = { ID: car.id, Name: car.name, Model: car.model, Category: car.category, Year: car.year, EngineCC: car.engineCC, Gearbox: car.gearbox, Color: car.color, Passengers: car.passengers, Fuel: car.fuel, Price: car.price, Description: car.description };
    Object.entries(values).forEach(([name, value]) => { const input = editForm.elements.namedItem(name); if (input) input.value = value; });
    editModal.hidden = false;
    document.body.style.overflow = "hidden";
    editForm.elements.namedItem("Name").focus();
  }

  /** Close the dialog and restore focus to the trigger. */
  function closeEditModal() {
    editModal.hidden = true; document.body.style.overflow = ""; editForm.reset(); lastFocusedElement?.focus();
  }

  /** Initialize all listeners. */
  function init() {
    sidebarToggle.addEventListener("click", () => { const open = sidebar.classList.toggle("open"); sidebarToggle.setAttribute("aria-expanded", String(open)); });
    searchInput.addEventListener("input", debounce(filterCars));
    categoryFilter.addEventListener("change", filterCars);
    userSearchInput.addEventListener("input", debounce(filterUsers));
    roleFilter.addEventListener("change", filterUsers);

    imageInput.addEventListener("change", () => {
      const incoming = [...imageInput.files].filter((file) => file.type.startsWith("image/"));
      selectedFiles = [...selectedFiles, ...incoming.filter((file) => !selectedFiles.some((saved) => saved.name === file.name && saved.size === file.size))].slice(0, maximumImages);
      syncFiles(); renderPreviews();
      if (incoming.length + selectedFiles.length > maximumImages) showToast("الحد الأقصى هو 5 صور.", true);
    });
    imagePreview.addEventListener("click", (event) => { const button = event.target.closest("button[data-index]"); if (!button) return; selectedFiles.splice(Number(button.dataset.index), 1); syncFiles(); renderPreviews(); });
    addForm.addEventListener("reset", () => setTimeout(() => { selectedFiles = []; imagePreview.replaceChildren(); }, 0));

    addForm.addEventListener("submit", async (event) => {
      event.preventDefault(); setSubmitting(addForm, true);
      try {
        const response = await fetch("/api/cars", { method: "POST", body: new FormData(addForm), headers: { Accept: "application/json" } });
        await parseResponse(response); addForm.reset(); selectedFiles = []; imagePreview.replaceChildren(); showToast("تمت إضافة السيارة بنجاح."); await fetchCars();
      } catch (error) { showToast(error.message, true); } finally { setSubmitting(addForm, false); }
    });

    tableBody.addEventListener("click", async (event) => {
      const button = event.target.closest("button[data-action]"); if (!button) return;
      const car = cars.find((item) => String(item.id) === button.dataset.id); if (!car) return;
      if (button.dataset.action === "edit") { openEditModal(car); return; }
      if (!confirm(`هل تريد حذف ${car.name} ${car.model} نهائياً؟`)) return;
      button.disabled = true;
      try { await parseResponse(await fetch(`/api/cars/${encodeURIComponent(car.id)}`, { method: "DELETE", headers: { Accept: "application/json" } })); showToast("تم حذف السيارة."); await fetchCars(); }
      catch (error) { showToast(error.message, true); button.disabled = false; }
    });

    editForm.addEventListener("submit", async (event) => {
      event.preventDefault(); const id = editForm.elements.namedItem("ID").value; setSubmitting(editForm, true);
      try { await parseResponse(await fetch(`/api/cars/${encodeURIComponent(id)}`, { method: "PUT", body: new FormData(editForm), headers: { Accept: "application/json" } })); closeEditModal(); showToast("تم حفظ التعديلات."); await fetchCars(); }
      catch (error) { showToast(error.message, true); } finally { setSubmitting(editForm, false); }
    });

    document.querySelectorAll("[data-close-modal], #closeEditModal").forEach((element) => element.addEventListener("click", closeEditModal));
    usersTableBody.addEventListener("change", async (event) => {
      const select = event.target.closest("select[data-user-id]"); if (!select) return;
      const user = users.find((item) => String(item.id) === select.dataset.userId); if (!user) return;
      select.disabled = true;
      try {
        await parseResponse(await fetch(`/api/users/${encodeURIComponent(user.id)}/role`, { method: "PUT", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ role: select.value }) }));
        showToast("تم تحديث صلاحية الحساب."); await fetchUsers();
      } catch (error) { select.value = user.role; select.disabled = false; showToast(error.message, true); }
    });
    usersTableBody.addEventListener("click", async (event) => {
      const button = event.target.closest("button[data-user-id]"); if (!button) return;
      const user = users.find((item) => String(item.id) === button.dataset.userId); if (!user || !confirm(`هل تريد حذف حساب ${user.user_name} نهائياً؟`)) return;
      button.disabled = true;
      try { await parseResponse(await fetch(`/api/users/${encodeURIComponent(user.id)}`, { method: "DELETE", headers: { Accept: "application/json" } })); showToast("تم حذف الحساب."); await fetchUsers(); }
      catch (error) { button.disabled = false; showToast(error.message, true); }
    });
    document.addEventListener("keydown", (event) => { if (event.key === "Escape" && !editModal.hidden) closeEditModal(); });
    fetchCars(); fetchUsers();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
