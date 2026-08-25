/* ================================================================
   car-details.js
   Loads one car, builds accessible thumbnails, and renders six unique
   recommendations using the live backend API.
   ================================================================ */
(() => {
  "use strict";

  const fallbackImage = "../images/porsche-pic.jpg";
  const status = document.querySelector("#detailsStatus");
  const content = document.querySelector("#carDetailsContent");
  const relatedGrid = document.querySelector("#relatedCars");
  const relatedPrevious = document.querySelector("#relatedPrev");
  const relatedNext = document.querySelector("#relatedNext");
  let relatedIndex = 0;

  /** Read either legacy PascalCase columns or modern camelCase columns. */
  const field = (object, ...keys) => keys.map((key) => object?.[key]).find((value) => value !== undefined && value !== null && value !== "");

  /** Convert a raw database row into the view model used on this page. */
  function normalizeCar(raw = {}) {
    return {
      id: field(raw, "ID", "id"),
      name: field(raw, "Name", "name") || "سيارة",
      model: field(raw, "Model", "model") || "",
      category: field(raw, "Category", "category") || "Other",
      year: field(raw, "Year", "year") || "—",
      engine: field(raw, "Engine CC", "EngineCC", "engineCC") || "—",
      gearbox: field(raw, "Gearbox", "gearbox") || "—",
      color: field(raw, "Color", "color") || "—",
      passengers: field(raw, "Passengers", "passengers") || "—",
      fuel: field(raw, "Fuel", "fuel") || "—",
      price: Number(field(raw, "Price", "price") || 0),
      description: field(raw, "Description", "description") || "لا يوجد وصف متاح لهذه السيارة.",
      image: field(raw, "img", "ImagePath", "image") || fallbackImage
    };
  }

  /** Convert image query rows into valid image URLs and remove duplicates. */
  function normalizeImages(car, rows = []) {
    const paths = rows.map((row) => field(row, "ImagePath", "imagePath", "img")).filter(Boolean);
    return [...new Set([car.image, ...paths].filter(Boolean))];
  }

  /** Write a text value without using unsafe HTML insertion. */
  function setText(selector, value) {
    const element = document.querySelector(selector);
    if (element) element.textContent = value;
  }

  /** Build the thumbnail buttons and switch the primary image on selection. */
  function renderGallery(car, images) {
    const mainImage = document.querySelector("#mainCarImage");
    const thumbnails = document.querySelector("#thumbnailContainer");
    mainImage.src = images[0] || fallbackImage;
    mainImage.alt = `${car.name} ${car.model}`;
    thumbnails.replaceChildren();

    images.forEach((source, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `thumbnail-button${index === 0 ? " is-active" : ""}`;
      button.setAttribute("role", "listitem");
      button.setAttribute("aria-label", `عرض الصورة ${index + 1}`);
      button.setAttribute("aria-pressed", String(index === 0));
      const image = document.createElement("img");
      image.src = source;
      image.alt = "";
      image.loading = "lazy";
      button.append(image);
      button.addEventListener("click", () => {
        mainImage.src = source;
        thumbnails.querySelectorAll("button").forEach((item) => {
          const active = item === button;
          item.classList.toggle("is-active", active);
          item.setAttribute("aria-pressed", String(active));
        });
      });
      thumbnails.append(button);
    });
  }

  /** Populate all car detail values. */
  function renderDetails(car, images) {
    document.title = `${car.name} ${car.model} | 2FE × ABD Motors`;
    setText("#carCategory", car.category.toUpperCase());
    setText("#carName", car.name);
    setText("#carModel", car.model);
    setText("#carPrice", `${car.price.toLocaleString("ar-SA")} ر.س`);
    setText("#carYear", car.year);
    setText("#carEngine", car.engine === "—" ? car.engine : `${car.engine} CC`);
    setText("#carGearbox", car.gearbox);
    setText("#carColor", car.color);
    setText("#carPassengers", car.passengers);
    setText("#carFuel", car.fuel);
    setText("#carDescription", car.description);
    renderGallery(car, images);
    status.hidden = true;
    content.hidden = false;
  }

  /** Create one related-card link using safe DOM APIs. */
  function createRelatedCard(car) {
    const link = document.createElement("a");
    link.className = "related-card scroll-reveal";
    link.href = `car-details.html?id=${encodeURIComponent(car.id)}`;
    link.setAttribute("aria-label", `عرض ${car.name} ${car.model}`);
    const image = document.createElement("img");
    image.src = car.image || fallbackImage;
    image.alt = `${car.name} ${car.model}`;
    image.loading = "lazy";
    const details = document.createElement("div");
    details.className = "related-card-content";
    const title = document.createElement("h3");
    title.textContent = car.name;
    const model = document.createElement("p");
    model.textContent = `${car.model} · ${car.category}`;
    const price = document.createElement("strong");
    price.textContent = `${car.price.toLocaleString("ar-SA")} ر.س`;
    details.append(title, model, price);
    link.append(image, details);
    return link;
  }

  function visibleRelatedCount() {
    if (window.matchMedia("(max-width: 600px)").matches) return 1;
    if (window.matchMedia("(max-width: 1000px)").matches) return 2;
    return 3;
  }

  function updateCarouselControls() {
    const total = relatedGrid.querySelectorAll(".related-card").length;
    const maximumIndex = Math.max(0, total - visibleRelatedCount());
    relatedIndex = Math.min(relatedIndex, maximumIndex);
    relatedPrevious.disabled = relatedIndex === 0;
    relatedNext.disabled = relatedIndex >= maximumIndex;
    relatedPrevious.hidden = total <= visibleRelatedCount();
    relatedNext.hidden = total <= visibleRelatedCount();
  }

  function showRelatedCard(index) {
    const cards = [...relatedGrid.querySelectorAll(".related-card")];
    const maximumIndex = Math.max(0, cards.length - visibleRelatedCount());
    relatedIndex = Math.max(0, Math.min(index, maximumIndex));
    cards[relatedIndex]?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "start" });
    updateCarouselControls();
  }

  /** Select same-category cars first, then fill to exactly six unique cars. */
  function renderRelated(allCars, currentCar) {
    const otherCars = allCars.filter((car) => String(car.id) !== String(currentCar.id));
    const sameCategory = otherCars.filter((car) => car.category.toLowerCase() === currentCar.category.toLowerCase());
    const remaining = otherCars.filter((car) => !sameCategory.includes(car));
    const selected = [...sameCategory, ...remaining].slice(0, 6);
    relatedGrid.replaceChildren();

    if (!selected.length) {
      relatedGrid.innerHTML = '<p class="empty-state">لا توجد سيارات مقترحة حالياً.</p>';
      return;
    }
    selected.forEach((car, index) => {
      const card = createRelatedCard(car);
      card.style.setProperty("--reveal-delay", `${(index % 3) * 100}ms`);
      relatedGrid.append(card);
    });

    /* Cards are inserted after main.js initializes, so reveal them explicitly. */
    requestAnimationFrame(() => relatedGrid.querySelectorAll(".scroll-reveal").forEach((card) => card.classList.add("is-visible")));
    relatedIndex = 0;
    updateCarouselControls();
  }

  /** Fetch the selected car and all cars in parallel. */
  async function init() {
    const id = new URLSearchParams(location.search).get("id");
    if (!id) {
      status.textContent = "لم يتم تحديد سيارة. عد إلى المعرض واختر سيارة.";
      status.classList.add("is-error");
      relatedGrid.innerHTML = '<p class="empty-state">لا توجد اقتراحات.</p>';
      return;
    }

    try {
      const [detailResponse, allResponse] = await Promise.all([
        fetch(`/api/cars/${encodeURIComponent(id)}`, { headers: { Accept: "application/json" } }),
        fetch("/api/cars", { headers: { Accept: "application/json" } })
      ]);
      if (!detailResponse.ok) throw new Error(detailResponse.status === 404 ? "السيارة غير موجودة." : "تعذر تحميل تفاصيل السيارة.");
      if (!allResponse.ok) throw new Error("تعذر تحميل السيارات المقترحة.");

      const detailPayload = await detailResponse.json();
      const currentCar = normalizeCar(detailPayload.car || detailPayload);
      const images = normalizeImages(currentCar, detailPayload.images || []);
      const allCars = (await allResponse.json()).map(normalizeCar);
      renderDetails(currentCar, images);
      renderRelated(allCars, currentCar);
    } catch (error) {
      console.error("Car details error:", error);
      status.textContent = error.message || "حدث خطأ غير متوقع.";
      status.classList.add("is-error");
      relatedGrid.innerHTML = '<p class="empty-state">تعذر تحميل السيارات المقترحة.</p>';
    }
  }

  document.addEventListener("DOMContentLoaded", init);
  relatedPrevious.addEventListener("click", () => showRelatedCard(relatedIndex - 1));
  relatedNext.addEventListener("click", () => showRelatedCard(relatedIndex + 1));
  window.addEventListener("resize", updateCarouselControls);
})();
