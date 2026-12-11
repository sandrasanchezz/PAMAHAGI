const API_URL = "/api";

async function api(endpoint, method = "GET", data = null) {
    const options = {
        method: method,
        credentials: "same-origin",
        headers: {
            "Content-Type": "application/json"
        }
    };

    if (data !== null) {
        options.body = JSON.stringify(data);
    }

    const response = await fetch(API_URL + endpoint, options);
    const result = await response.json().catch(() => null);

    if (!response.ok) {
        const error = new Error(
            result?.message ||
            `${endpoint}: Request failed (${response.status})`
        );

        error.status = response.status;
        console.error(method, endpoint, error.message);
        throw error;
    }

    return result;
}

async function loginUser(username, password) {
    return await api("/login", "POST", {
        username: username,
        password: password
    });
}


(() => {
  "use strict";

  const CATEGORIES = [
    "Food", "Water", "Clothing", "Hygiene",
    "Medical", "Shelter", "Other"
  ];
  const LEMON_AREAS = [
    "Purok 1", "Purok 2",
    "Lemon Proper", "Lemon Brgy. Site Subdivision",
    "Upper Lemon", "Lower Lemon"
  ];
  const LEMON_BOUNDARY = [
    [125.60548, 8.94465], [125.60561, 8.94406],
    [125.59937, 8.93433], [125.59332, 8.92431],
    [125.58635, 8.93202], [125.57728, 8.93818],
    [125.57885, 8.94215], [125.57953, 8.94295],
    [125.58121, 8.94431], [125.58290, 8.94506],
    [125.58999, 8.94625], [125.58909, 8.95077],
    [125.60383, 8.95347], [125.60548, 8.94465]
  ];
  const LEMON_MAP_BOUNDS = {
    west: 125.57628,
    south: 8.92331,
    east: 125.60661,
    north: 8.95447
  };
  const LEMON_AREA_MARKERS = [
    [125.584, 8.943], [125.594, 8.941],
    [125.588, 8.941], [125.598, 8.938],
    [125.594, 8.951], [125.590, 8.930]
  ];
  const SVG_NS = "http://www.w3.org/2000/svg";
  let lemonRoadsLoaded = false;
  let lemonRoadsLoading = false;
  let state = {
    donations: [],
    distributions: [],
    lowLevel: 20,
    logs: []
  };

  let users = [];
  let currentUser = null;

  // Helpers
  const $ = id => document.getElementById(id);
  const today = () => new Date().toLocaleDateString("en-CA");
  const num = n => Number(n).toLocaleString();
  const esc = value => String(value ?? "").replace(
    /[&<>"']/g,
    c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;",
      '"': "&quot;", "'": "&#39;"
    })[c]
  );

  const fmtDate = date => date
    ? new Date(date + "T00:00:00").toLocaleDateString()
    : "—";

  const keyOf = (item, unit) =>
    item.trim().toLowerCase() + "|" + unit.trim().toLowerCase();

  function getDistributionArea(location) {
    const value = String(location || "").trim();
    const area = LEMON_AREAS.find(area =>
      value.toLowerCase() === area.toLowerCase() ||
      value.toLowerCase().startsWith(area.toLowerCase() + " - ")
    );
    if (area) return area;
    return /^Purok [34](?:$| - )/i.test(value) ? "Upper Lemon" : "";
  }

  function getDistributionLocation(location) {
    const value = String(location || "").trim();
    const tag = [...LEMON_AREAS, "Purok 3", "Purok 4"].find(area =>
      value.toLowerCase() === area.toLowerCase() ||
      value.toLowerCase().startsWith(area.toLowerCase() + " - ")
    );
    if (!tag || value.toLowerCase() === tag.toLowerCase()) return "";
    return value.slice(tag.length).replace(/^\s*-\s*/, "").trim();
  }

  // Reusable helpers
  function listen(ids, event, handler) {
    ids.forEach(id => $(id).addEventListener(event, handler));
  }

  function actionButtons(type, id) {
    return `<button class="btn small" data-edit-${type}="${id}">Edit</button>
            <button class="btn small danger" data-del-${type}="${id}">Delete</button>`;
  }

  function toast(message) {
    const el = $("toast");
    el.textContent = message;
    el.classList.add("show");
    setTimeout(() => el.classList.remove("show"), 2600);
  }

  let currentRole = null;

function isAdmin() {
    return currentRole === "Admin";
}

async function loadRecords() {
    const donations = await getDonations();
    const distributions = await getDistributions();
    const logs = await getLogs();
    const settings = await getSettings();

state.logs = logs.map(log => ({
    id: log.log_id,
    at: log.created_at,
    user: log.username,
    action: log.action,
    details: log.details
}));

    state.donations = donations.map(d => ({
        id: String(d.donation_id),
        itemId: d.item_id,
        date: String(d.donation_date).slice(0, 10),
        donor: d.donor,
        key: keyOf(d.item_name, d.unit),
        item: d.item_name,
        category: d.category,
        qty: Number(d.quantity),
        unit: d.unit,
        expiry: d.expiry_date
            ? String(d.expiry_date).slice(0, 10)
            : "",
        notes: d.notes || "",
        created: d.created_at
    }));

state.lowLevel = Number(
    settings[0]?.low_stock_level ?? 20
);

users = isAdmin() ? await getUsers() : [];

    state.distributions = distributions.map(d => ({
        id: String(d.distribution_id),
        itemId: d.item_id,
        date: String(d.distribution_date).slice(0, 10),
        location: d.location,
        recipient: d.recipient,
        key: keyOf(d.item_name, d.unit),
        item: d.item_name,
        unit: d.unit,
        qty: Number(d.quantity),
        households: Number(d.households),
        status: d.status,
        notes: d.notes || "",
        created: d.created_at
    }));
}

  async function showApp(user) {
    currentUser = user.username;
    currentRole = user.role;

    await loadRecords();

    $("loginScreen").hidden = true;
    $("appShell").hidden = false;

    $("signedInUser").textContent =
        `${user.username} (${user.role})`;

    $("lowLevel").disabled = !isAdmin();

    renderAll();
    loadWeather();
}

$("loginForm").addEventListener("submit", async e => {
    e.preventDefault();

    const username = $("loginUsername").value.trim();
    const password = $("loginPassword").value;
    const button = $("loginForm").querySelector(
        'button[type="submit"]'
    );

    $("loginError").textContent = "";
    button.disabled = true;
    button.textContent = "Logging in...";

    try {
        const user = await loginUser(username, password);

        try {
            await showApp(user);
        } catch (error) {
            $("loginError").textContent =
                "Login successful, but loading records failed: "
                + error.message;

            console.error("Dashboard error:", error);
        }

    } catch (error) {
        $("loginError").textContent = error.message;
        console.error("Login error:", error);

    } finally {
        button.disabled = false;
        button.textContent = "Log in";
    }
});

  async function logoutUser() {
    try {
        await api("/logout", "POST");

        window.location.reload();

    } catch (error) {
        alert(error.message);
    }
}

$("btnLogout").addEventListener("click", logoutUser);

async function checkSession() {
    try {
        return await api("/me");
    } catch (error) {
        if (error.status === 401) {
            return null;
        }

        throw error;
    }
}

  $("formUser").addEventListener("submit", async e => {
    e.preventDefault();

    if (!isAdmin()) return;

    const username = $("newUsername").value.trim();
    const password = $("newPassword").value;
    const role = $("newRole").value;

    $("userError").textContent = "";

    try {
        await addUser(username, password, role);
    } catch (error) {
        $("userError").textContent = error.message;
        return;
    }

    $("formUser").reset();

    try {
        await loadRecords();
        renderAll();
        toast("User added successfully");
    } catch (error) {
        alert("User added. Please refresh the page.");
    }
});

  function renderUsers() {
    $("usersTab").hidden = !isAdmin();

    $("usersBody").innerHTML = users.map(u => `
        <tr>
            <td>${esc(u.username)}</td>
            <td>${esc(u.role)}</td>
            <td>
                ${u.username === currentUser
                    ? "Current user"
                    : u.role === "Staff"
                    ? `<button class="btn small danger"
                         data-remove-user="${u.user_id}">
                         Remove
                       </button>`
                    : "Protected"}
            </td>
        </tr>
    `).join("");
}

  // Inventory management
  function computeInventory(
    donations = state.donations,
    distributions = state.distributions
  ) {
    const map = new Map();
    donations.forEach(d => {
      const key = keyOf(d.item, d.unit);

      if (!map.has(key)) {
        map.set(key, {
          key,
          item: d.item,
          unit: d.unit,
          category: d.category,
          received: 0,
          distributed: 0,
          expiry: ""
        });
      }

      const item = map.get(key);
      item.received += Number(d.qty);
      item.category = d.category;

      if (d.expiry && (!item.expiry || d.expiry < item.expiry)) {
        item.expiry = d.expiry;
      }
    });
    distributions.forEach(d => {
      const item = map.get(d.key);
      if (item) item.distributed += Number(d.qty);
    });
    return [...map.values()].map(item => ({
      ...item,
      stock: Math.round(
        (item.received - item.distributed) * 1000000
      ) / 1000000
    })).sort((a, b) => a.item.localeCompare(b.item));
  }

  function daysUntil(date) {
    if (!date) return Infinity;
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    return Math.round(
      (new Date(date + "T00:00:00") - now) / 86400000
    );
  }

  function statusOf(item) {
    if (item.stock <= 0) return "out";
    if (item.expiry && daysUntil(item.expiry) <= 30) return "exp";
    if (item.stock <= state.lowLevel) return "low";
    return "ok";
  }

  const STATUS_LABEL = {
    ok: "In stock",
    low: "Low stock",
    out: "Out of stock",
    exp: "Expiring / expired"
  };

  function findNegativeStock(donations, distributions) {
    return computeInventory(donations, distributions)
      .find(item => item.stock < -0.000001);
  }

  function availableFor(key, editingId = "") {
    const item = computeInventory().find(i => i.key === key);
    if (!item) return 0;
    let available = item.stock;
    if (editingId) {
      const old = state.distributions.find(d => d.id === editingId);
      if (old?.key === key) available += Number(old.qty);
    }
    return available;
  }

  // Navigation
  $("tabs").addEventListener("click", e => {
    const button = e.target.closest(".tab");
    if (!button) return;
    if (button.dataset.view === "users" && !isAdmin()) return;
    document.querySelectorAll(".tab").forEach(tab => {
      tab.classList.toggle("active", tab === button);
    });
    document.querySelectorAll(".view").forEach(view => {
      view.classList.toggle(
        "active",
        view.id === "view-" + button.dataset.view
      );
    });
    renderAll();
  });

  function fillCategorySelects() {
    const options = CATEGORIES.map(c => `<option>${c}</option>`).join("");
    $("donCat").innerHTML = options;
    $("donCategory").innerHTML =
      '<option value="">All categories</option>' + options;
    $("invCategory").innerHTML =
      '<option value="">All categories</option>' + options;
  }

  function renderDatalists() {
    const inventory = computeInventory();
    $("itemList").innerHTML = [...new Set(inventory.map(i => i.item))]
      .map(i => `<option value="${esc(i)}">`).join("");
    $("locList").innerHTML = [...new Set(
      state.distributions.map(d =>
        getDistributionLocation(d.location) || d.location
      )
    )].map(l => `<option value="${esc(l)}">`).join("");
  }

  // Dashboard and alerts
  function renderDashboard() {
    const inventory = computeInventory();
    const stocked = inventory.filter(i => i.stock > 0);
    const low = stocked.filter(i => i.stock <= state.lowLevel);
    const expiring = stocked.filter(i =>
      i.expiry && daysUntil(i.expiry) <= 30
    );
    $("stDonations").textContent = state.donations.length;
    $("stDistributions").textContent = state.distributions.length;
    $("stItems").textContent = stocked.length;
    $("stHouseholds").textContent = num(
      state.distributions
        .filter(d => (d.status || "Claimed") === "Claimed")
        .reduce((total, d) => total + Number(d.households || 0), 0)
    );
    $("stLow").textContent = low.length;
    $("stExpiring").textContent = expiring.length;
    const totals = {};
    CATEGORIES.forEach(c => totals[c] = 0);
    stocked.forEach(i => {
      totals[i.category] = (totals[i.category] || 0) + i.stock;
    });
    const max = Math.max(1, ...Object.values(totals));
    $("catChart").innerHTML = CATEGORIES.map(c => `
      <div class="bar-row">
        <span>${esc(c)}</span>
        <div class="bar-track">
          <div class="bar-fill"
            style="width:${totals[c] / max * 100}%"></div>
        </div>
        <span class="bar-val">${num(totals[c])}</span>
      </div>
    `).join("");
    const alerts = [];
    low.forEach(i => {
      alerts.push(`
        <li class="low">
          <strong>${esc(i.item)}</strong> —
          only ${num(i.stock)} ${esc(i.unit)} left
        </li>
      `);
    });
    expiring.forEach(i => {
      const days = daysUntil(i.expiry);
      alerts.push(`
        <li class="exp">
          <strong>${esc(i.item)}</strong> —
          ${days < 0
            ? `Expired ${Math.abs(days)} days ago`
            : `Expires in ${days} days`}
          (${fmtDate(i.expiry)})
        </li>
      `);
    });
    $("alertList").innerHTML = alerts.join("") ||
      '<li class="ok">No stock alerts.</li>';
    const activity = [
      ...state.donations.map(d => ({
        date: d.date, created: d.created || "",
        type: "Received", item: d.item,
        qty: d.qty, unit: d.unit, detail: `From ${d.donor}`
      })),
      ...state.distributions.map(d => ({
        date: d.date, created: d.created || "",
        type: "Distributed", item: d.item,
        qty: d.qty, unit: d.unit,
        detail: `To ${d.location} (${d.recipient})`
      }))
    ].sort((a, b) =>
      (b.date + b.created).localeCompare(a.date + a.created)
    ).slice(0, 8);
    $("activityBody").innerHTML = activity.map(a => `
      <tr>
        <td>${fmtDate(a.date)}</td>
        <td>${esc(a.type)}</td>
        <td>${esc(a.item)}</td>
        <td>${num(a.qty)} ${esc(a.unit)}</td>
        <td>${esc(a.detail)}</td>
      </tr>
    `).join("") ||
      '<tr><td colspan="5" class="empty">No activity yet.</td></tr>';
  }


  // Donation management
  function renderDonations() {
    const search = $("donSearch").value.toLowerCase();
    const category = $("donCategory").value;
    const records = state.donations.filter(d =>
      (!category || d.category === category) &&
      [d.donor, d.item, d.notes].join(" ").toLowerCase().includes(search)
    ).sort((a, b) => b.date.localeCompare(a.date));
    $("donBody").innerHTML = records.map(d => `
      <tr>
        <td>${fmtDate(d.date)}</td>
        <td>${esc(d.donor)}</td>
        <td>${esc(d.item)}</td>
        <td>${esc(d.category)}</td>
        <td>${num(d.qty)} ${esc(d.unit)}</td>
        <td>${fmtDate(d.expiry)}</td>
        <td>${esc(d.notes)}</td>
        <td class="actions">
          ${actionButtons("don", d.id)}
        </td>
      </tr>
    `).join("");
    $("donEmpty").style.display = records.length ? "none" : "block";
  }

  function openDonation(d = null) {
    $("formDonation").reset();
    $("donError").textContent = "";
    $("donTitle").textContent = d ? "Edit donation" : "Record donation";
    $("donId").value = d?.id || "";
    $("donDate").value = d?.date || today();
    if (d) {
      $("donDonor").value = d.donor;
      $("donItem").value = d.item;
      $("donCat").value = d.category;
      $("donQty").value = d.qty;
      $("donUnit").value = d.unit;
      $("donExp").value = d.expiry || "";
      $("donNotes").value = d.notes || "";
    }
    $("dlgDonation").showModal();
  }

  $("btnAddDonation").addEventListener("click", () => openDonation());

  $("donItem").addEventListener("change", () => {
    const item = computeInventory().find(i =>
      i.item.toLowerCase() === $("donItem").value.trim().toLowerCase()
    );
    if (item) {
      $("donCat").value = item.category;
      if (!$("donUnit").value) $("donUnit").value = item.unit;
    }
  });

$("formDonation").addEventListener("submit", async e => {
    e.preventDefault();

    const id = $("donId").value;

    const donation = {
        donation_date: $("donDate").value,
        donor: $("donDonor").value.trim(),
        item_name: $("donItem").value.trim(),
        category: $("donCat").value,
        quantity: Number($("donQty").value),
        unit: $("donUnit").value.trim(),
        expiry_date: $("donExp").value || null,
        notes: $("donNotes").value.trim()
    };

    $("donError").textContent = "";

    try {
        if (id) {
            await updateDonation(id, donation);
        } else {
            await addDonation(donation);
        }
    } catch (error) {
        $("donError").textContent = error.message;
        return;
    }

    $("dlgDonation").close();

    try {
        await loadRecords();
        renderAll();
        toast(id ? "Donation updated" : "Donation recorded");
    } catch (error) {
        alert("Donation saved. Refresh the page to reload records.");
    }
});

  // Distribution management
  function fillDistributionItems(selected = "", editingId = "") {
    const inventory = computeInventory().filter(i =>
      i.stock > 0 || i.key === selected
    );
    $("disItem").innerHTML =
      '<option value="">Select item...</option>' +
      inventory.map(i => `
        <option value="${esc(i.key)}">
          ${esc(i.item)} (${num(availableFor(i.key, editingId))}
          ${esc(i.unit)} available)
        </option>
      `).join("");
    $("disItem").value = selected;
  }

  function updateAvailable() {
    const key = $("disItem").value;
    const item = computeInventory().find(i => i.key === key);
    $("disAvail").textContent = item
      ? `Available: ${num(availableFor(key, $("disId").value))} ${item.unit}`
      : "";
  }

  $("disItem").addEventListener("change", updateAvailable);

  function openDistribution(d = null) {
    $("formDistribution").reset();
    $("disError").textContent = "";
    $("disTitle").textContent = d
      ? "Edit distribution" : "Record distribution";
    $("disId").value = d?.id || "";
    $("disDate").value = d?.date || today();
    $("disArea").value = d ? getDistributionArea(d.location) : "";
    $("disHouseholds").value = d?.households ?? 1;
    $("disStatus").value = d?.status || (d ? "Claimed" : "Pending");
    fillDistributionItems(d?.key || "", d?.id || "");
    if (d) {
      $("disLoc").value = getDistributionLocation(d.location) ||
        (getDistributionArea(d.location) ? "Barangay Lemon" : d.location);
      $("disRecipient").value = d.recipient;
      $("disQty").value = d.qty;
      $("disNotes").value = d.notes || "";
    }
    updateAvailable();
    $("dlgDistribution").showModal();
  }

  $("btnAddDistribution").addEventListener("click", () => {
    if (!computeInventory().some(i => i.stock > 0)) {
      toast("Record a donation first.");
      return;
    }
    openDistribution();
  });

  $("formDistribution").addEventListener("submit", async e => {
    e.preventDefault();

    const id = $("disId").value;
    const key = $("disItem").value;

    const item = state.donations.find(d =>
        keyOf(d.item, d.unit) === key
    );

    $("disError").textContent = "";

    if (!item) {
        $("disError").textContent = "Please select an item.";
        return;
    }

    const selectedArea = $("disArea").value;
    const enteredLocation = $("disLoc").value.trim();
    const recordedLocation = selectedArea
      ? `${selectedArea} - ${enteredLocation}`
      : enteredLocation;
    if (recordedLocation.length > 150) {
      $("disError").textContent =
        "Location and purok / area together must be 150 characters or less.";
      return;
    }

    const distribution = {
        item_id: item.itemId,
        distribution_date: $("disDate").value,
        location: recordedLocation,
        recipient: $("disRecipient").value.trim(),
        quantity: Number($("disQty").value),
        households: Number($("disHouseholds").value),
        status: $("disStatus").value,
        notes: $("disNotes").value.trim()
    };

    try {
        if (id) {
            await updateDistribution(id, distribution);
        } else {
            await addDistribution(distribution);
        }
    } catch (error) {
        $("disError").textContent = error.message;
        return;
    }

    $("dlgDistribution").close();

    try {
        await loadRecords();
        renderAll();
        toast("Distribution saved successfully");
    } catch (error) {
        alert("Distribution saved. Please refresh the page.");
    }
});

  function renderDistributions() {
    const search = $("disSearch").value.toLowerCase();
    const records = state.distributions.filter(d =>
      [d.location, d.recipient, d.item, d.notes]
        .join(" ").toLowerCase().includes(search)
    ).sort((a, b) => b.date.localeCompare(a.date));
    $("disBody").innerHTML = records.map(d => `
      <tr>
        <td>${fmtDate(d.date)}</td>
        <td>${esc(d.location)}</td>
        <td>${esc(d.recipient)}</td>
        <td>${esc(d.item)}</td>
        <td>${num(d.qty)} ${esc(d.unit)}</td>
        <td>${num(d.households)}</td>
        <td>${esc(d.status || "Claimed")}</td>
        <td>${esc(d.notes)}</td>
        <td class="actions">
          ${actionButtons("dis", d.id)}
        </td>
      </tr>
    `).join("");
    $("disEmpty").style.display = records.length ? "none" : "block";
  }

  function renderLemonMap() {
    const areaStatuses = LEMON_AREAS.map((area, index) => {
      const records = state.distributions.filter(d =>
        getDistributionArea(d.location) === area
      );
      const claimed = records.some(d => (d.status || "Claimed") === "Claimed");
      const status = claimed ? "distributed" : records.length ? "pending" : "none";
      const label = claimed ? "Distributed" :
        records.length ? "Pending / unclaimed" : "Not distributed";
      const households = records.reduce(
        (total, d) => total + Number(d.households || 0), 0
      );
      return { area, index, records, status, label, households };
    });

    $("purokStatusList").innerHTML = areaStatuses.map(area => `
      <article class="purok-status-card ${area.status}">
        <h3><span class="area-number">${area.index + 1}</span> ${esc(area.area)}</h3>
        <span class="badge ${area.status}">${area.label}</span>
        <p>${area.records.length} tagged distribution record${area.records.length === 1 ? "" : "s"}</p>
        <p>${num(area.households)} household${area.households === 1 ? "" : "s"} recorded</p>
      </article>
    `).join("");

    const toMapPoint = ([longitude, latitude]) => ({
      x: (longitude - LEMON_MAP_BOUNDS.west) /
        (LEMON_MAP_BOUNDS.east - LEMON_MAP_BOUNDS.west) * 640,
      y: (LEMON_MAP_BOUNDS.north - latitude) /
        (LEMON_MAP_BOUNDS.north - LEMON_MAP_BOUNDS.south) * 658
    });

    const boundaryPath = [
      "M",
      ...LEMON_BOUNDARY.map(point => {
        const { x, y } = toMapPoint(point);
        return `${x.toFixed(2)},${y.toFixed(2)}`;
      }),
      "Z"
    ].join(" ");
    $("lemonBoundaryClipPath").setAttribute("d", boundaryPath);
    $("barangayOutline").setAttribute("d", boundaryPath);

    $("lemonMapMarkers").innerHTML = areaStatuses.map(area => {
      const { x, y } = toMapPoint(LEMON_AREA_MARKERS[area.index]);
      const labelOnLeft = area.index === 2 || area.index === 3;
      const labelX = labelOnLeft ? -16 : 16;
      const labelAnchor = labelOnLeft ? "end" : "start";
      const areaLabel = area.area === "Lemon Brgy. Site Subdivision"
        ? `<tspan x="${labelX}">${esc("Lemon Brgy. Site")}</tspan>
           <tspan x="${labelX}" dy="12">${esc("Subdivision")}</tspan>`
        : esc(area.area);
      return `
        <g class="lemon-map-marker ${area.status}" transform="translate(${x.toFixed(2)} ${y.toFixed(2)})"
           role="img" aria-label="${esc(`${area.index + 1}. ${area.area}: ${area.label}`)}">
          <title>${esc(`${area.index + 1}. ${area.area}: ${area.label}`)}</title>
          <circle r="12"></circle>
          <text class="marker-number" text-anchor="middle" dominant-baseline="central">${area.index + 1}</text>
          <text class="marker-name" x="${labelX}" y="4" text-anchor="${labelAnchor}">${areaLabel}</text>
        </g>
      `;
    }).join("");

    loadLemonRoads(toMapPoint);

    const taggedCount = state.distributions.filter(d =>
      getDistributionArea(d.location)
    ).length;
    $("mapMessage").textContent = taggedCount
      ? `${taggedCount} distribution record${taggedCount === 1 ? "" : "s"} tagged to a Barangay Lemon purok or area.`
      : "No distributions are tagged to a Barangay Lemon purok or area yet. Use the purok / area field when recording a distribution.";
  }

  function pointInPolygon(point, polygon) {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const current = polygon[i];
      const previous = polygon[j];
      if (
        (current.y > point.y) !== (previous.y > point.y) &&
        point.x <
          (previous.x - current.x) * (point.y - current.y) /
            (previous.y - current.y) + current.x
      ) {
        inside = !inside;
      }
    }
    return inside;
  }

  function loadLemonRoads(toMapPoint) {
    if (lemonRoadsLoaded || lemonRoadsLoading) return;
    lemonRoadsLoading = true;

    fetch("lemon-roads.json", { credentials: "same-origin" })
      .then(response => {
        if (!response.ok) {
          throw new Error(`Road data request failed (${response.status})`);
        }
        return response.json();
      })
      .then(roads => {
        if (!Array.isArray(roads)) {
          throw new Error("Road data must be an array.");
        }

        const pathElements = [];
        const roadLabels = new Map();
        const boundary = LEMON_BOUNDARY.map(toMapPoint);
        const pathPattern =
          /^M -?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?(?: L -?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?)+$/;

        roads.forEach(road => {
          if (
            !road ||
            typeof road.highway !== "string" ||
            typeof road.name !== "string" ||
            typeof road.d !== "string" ||
            !pathPattern.test(road.d)
          ) {
            throw new Error("Road data contains an invalid path.");
          }

          const majorTypes = [
            "motorway", "trunk", "primary", "secondary", "tertiary",
            "trunk_link", "primary_link", "secondary_link", "tertiary_link"
          ];
          const path = document.createElementNS(SVG_NS, "path");
          path.setAttribute(
            "class",
            `osm-road ${majorTypes.includes(road.highway) ? "major" : "local"}`
          );
          path.setAttribute("d", road.d);

          if (road.name) {
            const title = document.createElementNS(SVG_NS, "title");
            title.textContent = road.name;
            path.appendChild(title);

            const points = Array.from(
              road.d.matchAll(/[ML]\s*(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g),
              match => ({ x: Number(match[1]), y: Number(match[2]) })
            );
            let totalLength = 0;
            let weightedX = 0;
            let weightedY = 0;

            for (let i = 1; i < points.length; i++) {
              const start = points[i - 1];
              const end = points[i];
              const middle = {
                x: (start.x + end.x) / 2,
                y: (start.y + end.y) / 2
              };
              if (!pointInPolygon(middle, boundary)) continue;
              const length = Math.hypot(end.x - start.x, end.y - start.y);
              totalLength += length;
              weightedX += middle.x * length;
              weightedY += middle.y * length;
            }

            if (totalLength > (roadLabels.get(road.name)?.length || 0)) {
              roadLabels.set(road.name, {
                x: weightedX / totalLength,
                y: weightedY / totalLength,
                length: totalLength
              });
            }
          }
          pathElements.push(path);
        });

        const roadLayer = $("lemonRoads");
        const labelLayer = $("lemonRoadLabels");
        roadLayer.replaceChildren(...pathElements);
        labelLayer.replaceChildren();
        roadLabels.forEach((position, name) => {
          const label = document.createElementNS(SVG_NS, "text");
          label.setAttribute("class", "map-road-name");
          label.setAttribute("x", position.x.toFixed(2));
          label.setAttribute("y", position.y.toFixed(2));
          label.setAttribute("text-anchor", "middle");
          label.textContent = name;
          labelLayer.appendChild(label);
        });
        lemonRoadsLoaded = true;
        $("mapRoadMessage").textContent =
          `${roads.length} OpenStreetMap road segments loaded.`;
      })
      .catch(error => {
        console.error("Unable to load Barangay Lemon road geometry:", error);
        $("mapRoadMessage").textContent =
          "Road geometry could not be loaded. Refresh the map to retry.";
      })
      .then(() => {
        lemonRoadsLoading = false;
      });
  }

  $("btnRefreshMap").addEventListener("click", renderLemonMap);

  // Inventory table
  function renderInventory() {
    $("lowLevel").value = state.lowLevel;
    const search = $("invSearch").value.toLowerCase();
    const category = $("invCategory").value;
    const status = $("invStatus").value;
    const records = computeInventory().filter(i =>
      i.item.toLowerCase().includes(search) &&
      (!category || i.category === category) &&
      (!status || statusOf(i) === status)
    );
    $("invBody").innerHTML = records.map(i => {
      const s = statusOf(i);

      return `
        <tr>
          <td>${esc(i.item)}</td>
          <td>${esc(i.category)}</td>
          <td>${num(i.received)} ${esc(i.unit)}</td>
          <td>${num(i.distributed)} ${esc(i.unit)}</td>
          <td><strong>${num(i.stock)} ${esc(i.unit)}</strong></td>
          <td>${fmtDate(i.expiry)}</td>
          <td><span class="badge ${s}">${STATUS_LABEL[s]}</span></td>
        </tr>
      `;
    }).join("");
    $("invEmpty").style.display = records.length ? "none" : "block";
  }

  // Unclaimed relief tracker
  function renderUnclaimed() {
    const pending = state.distributions.filter(d =>
      d.status === "Pending"
    );
    $("stUnclaimed").textContent = pending.length;
    $("unclaimedBody").innerHTML = pending.map(d => `
      <tr>
        <td>${fmtDate(d.date)}</td>
        <td>${esc(d.recipient)}</td>
        <td>${esc(d.location)}</td>
        <td>${esc(d.item)}</td>
        <td>${num(d.qty)} ${esc(d.unit)}</td>
        <td>
          <button class="btn small primary" data-claim="${d.id}">
            Mark claimed
          </button>
        </td>
      </tr>
    `).join("") ||
      '<tr><td colspan="6" class="empty">No unclaimed relief.</td></tr>';
  }

  // Activity logs
  function renderLogs() {
    $("logsBody").innerHTML = state.logs.map(l => `
      <tr>
        <td>${esc(new Date(l.at).toLocaleString())}</td>
        <td>${esc(l.user)}</td>
        <td>${esc(l.action)}</td>
        <td>${esc(l.details)}</td>
      </tr>
    `).join("") ||
      '<tr><td colspan="4" class="empty">No activity logs.</td></tr>';
  }

  // Reports
  function renderReports() {
    const from = $("repFrom").value;
    const to = $("repTo").value;
    const inRange = d => (!from || d >= from) && (!to || d <= to);
    const donations = state.donations.filter(d => inRange(d.date));
    const distributions = state.distributions.filter(d => inRange(d.date));
    const categories = {};
    donations.forEach(d => {
      categories[d.category] ||= { count: 0, qty: 0 };
      categories[d.category].count++;
      categories[d.category].qty += Number(d.qty);
    });
    $("repDonCat").innerHTML = Object.entries(categories)
      .map(([name, v]) => `
        <tr><td>${esc(name)}</td><td>${v.count}</td><td>${num(v.qty)}</td></tr>
      `).join("") || '<tr><td colspan="3">No records.</td></tr>';
    const locations = {};
    distributions.forEach(d => {
      locations[d.location] ||= { count: 0, households: 0 };
      locations[d.location].count++;
      if ((d.status || "Claimed") === "Claimed") {
        locations[d.location].households += Number(d.households || 0);
      }
    });
    $("repDisLoc").innerHTML = Object.entries(locations)
      .map(([name, v]) => `
        <tr><td>${esc(name)}</td><td>${v.count}</td>
        <td>${num(v.households)}</td></tr>
      `).join("") || '<tr><td colspan="3">No records.</td></tr>';
    const donors = {};
    donations.forEach(d => {
      donors[d.donor] = (donors[d.donor] || 0) + 1;
    });
    $("repDonors").innerHTML = Object.entries(donors)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([name, count]) => `
        <tr><td>${esc(name)}</td><td>${count}</td></tr>
      `).join("") || '<tr><td colspan="2">No records.</td></tr>';
  }

  // Export CSV
  function exportCSV(type) {
    let headers = [], rows = [];
    if (type === "donations") {
      headers = ["Date", "Donor", "Item", "Category", "Quantity",
        "Unit", "Expiry", "Notes"];
      rows = state.donations.map(d => [
        d.date, d.donor, d.item, d.category, d.qty,
        d.unit, d.expiry, d.notes
      ]);
    } else if (type === "distributions") {
      headers = ["Date", "Location", "Recipient", "Item",
        "Quantity", "Unit", "Households", "Status", "Notes"];
      rows = state.distributions.map(d => [
        d.date, d.location, d.recipient, d.item, d.qty,
        d.unit, d.households, d.status || "Claimed", d.notes
      ]);
    } else {
      headers = ["Item", "Category", "Unit", "Received",
        "Distributed", "Stock", "Expiry", "Status"];
      rows = computeInventory().map(i => [
        i.item, i.category, i.unit, i.received,
        i.distributed, i.stock, i.expiry, STATUS_LABEL[statusOf(i)]
      ]);
    }
    if (!rows.length) {
      toast("No records to export.");
      return;
    }
    const csv = [headers, ...rows].map(row =>
      row.map(value =>
        `"${String(value ?? "").replace(/"/g, '""')}"`
      ).join(",")
    ).join("\r\n");
    const blob = new Blob(["\ufeff" + csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `relief-${type}-${today()}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportReportToExcel() {
    const from = $("repFrom").value;
    const to = $("repTo").value;
    const inRange = d => (!from || d >= from) && (!to || d <= to);
    const donations = state.donations.filter(d => inRange(d.date));
    const distributions = state.distributions.filter(d => inRange(d.date));

    const categories = {};
    donations.forEach(d => {
      categories[d.category] ||= { count: 0, qty: 0 };
      categories[d.category].count++;
      categories[d.category].qty += Number(d.qty);
    });

    const locations = {};
    distributions.forEach(d => {
      locations[d.location] ||= { count: 0, households: 0 };
      locations[d.location].count++;
      if ((d.status || "Claimed") === "Claimed") {
        locations[d.location].households += Number(d.households || 0);
      }
    });

    const donors = {};
    donations.forEach(d => {
      donors[d.donor] = (donors[d.donor] || 0) + 1;
    });

    const escXml = value => String(value ?? "").replace(
      /[&<>"']/g,
      c => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&apos;"
      })[c]
    );

    const worksheet = (name, headers, rows) => {
      const maxColumns = Math.max(headers.length,
        ...rows.map(row => row.length));
      const widthColumns = Array.from({ length: maxColumns }, (_, index) => {
        const values = [headers[index], ...rows.map(row => row[index])]
          .map(value => String(value ?? "").length);
        return Math.min(40, Math.max(12, ...values) + 2);
      }).map(width =>
        `<Column ss:Width="${width * 7}"/>`
      ).join("");

      const cell = value => {
        const number = typeof value === "number";
        return `<Cell><Data ss:Type="${number ? "Number" : "String"}">${escXml(value)}</Data></Cell>`;
      };
      const headerRow = `<Row>${headers.map(cell).join("")}</Row>`;
      const dataRows = rows.map(row =>
        `<Row>${row.map(cell).join("")}</Row>`
      ).join("");

      return `<Worksheet ss:Name="${escXml(name)}">
        <Table>${widthColumns}${headerRow}${dataRows}</Table>
      </Worksheet>`;
    };

    const categoryRows = Object.entries(categories)
      .map(([name, value]) => [name, value.count, value.qty]);
    const locationRows = Object.entries(locations)
      .map(([name, value]) => [name, value.count, value.households]);
    const donorRows = Object.entries(donors)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([name, count]) => [name, count]);

    const rangeLabel = from || to
      ? `Report period: ${from || "Beginning"} to ${to || "Present"}`
      : "Report period: All records";
    const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  ${worksheet("Report Summary", ["Report", "Value"], [
    ["Period", rangeLabel],
    ["Total donation records", donations.length],
    ["Total distribution records", distributions.length]
  ])}
  ${worksheet("Received by Category",
    ["Category", "Records", "Total quantity"], categoryRows)}
  ${worksheet("Distributed by Location",
    ["Location", "Records", "Households"], locationRows)}
  ${worksheet("Top Donors",
    ["Donor", "Donations"], donorRows)}
</Workbook>`;

    const blob = new Blob([`\ufeff${xml}`], {
      type: "application/vnd.ms-excel;charset=utf-8"
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `relief-report-${today()}.xls`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("Report exported to Excel");
  }

  // Table actions
document.addEventListener("click", async e => {
        const button = e.target.closest("button");
    if (!button || !currentUser) return;
    const data = button.dataset;
    if (data.editDon) {
      const record = state.donations.find(d => d.id === data.editDon);
      if (record) openDonation(record);
    }
    if (data.editDis) {
      const record = state.distributions.find(d => d.id === data.editDis);
      if (record) openDistribution(record);
    }

   if (data.delDon) {
    if (!confirm("Delete this donation?")) return;

    try {
        await deleteDonation(data.delDon);
        await loadRecords();
        renderAll();
        toast("Donation deleted");
    } catch (error) {
        alert(error.message);
    }
}

   if (data.delDis) {
    if (!confirm("Delete this distribution?")) return;

    try {
        await deleteDistribution(data.delDis);
    } catch (error) {
        alert(error.message);
        return;
    }

    try {
        await loadRecords();
        renderAll();
        toast("Distribution deleted");
    } catch (error) {
        alert("Distribution deleted. Please refresh the page.");
    }
}
    if (data.claim) {
    try {
        await claimRelief(data.claim);
        await loadRecords();
        renderAll();
        toast("Relief marked as claimed");
    } catch (error) {
        alert(error.message);
    }
}

    if (data.removeUser && isAdmin()) {
    if (!confirm("Remove this staff account?")) return;

    try {
        await deleteUser(data.removeUser);
    } catch (error) {
        alert(error.message);
        return;
    }

    try {
        await loadRecords();
        renderAll();
        toast("User removed successfully");
    } catch (error) {
        alert("User removed. Please refresh the page.");
    }
}
    if (data.export) exportCSV(data.export);
  });

  // Filters and settings
  listen(["donSearch", "donCategory"], "input", renderDonations);

  $("disSearch").addEventListener("input", renderDistributions);

  listen(["invSearch", "invCategory", "invStatus"], "input", renderInventory);

 $("lowLevel").addEventListener("change", async () => {
    if (!isAdmin()) return;

    const level = Number($("lowLevel").value);

    try {
        await updateSettings(level);
        await loadRecords();
        renderAll();

        toast("Low stock level updated");
    } catch (error) {
        $("lowLevel").value = state.lowLevel;
        alert(error.message);
    }
});

  listen(["repFrom", "repTo"], "input", renderReports);

  $("btnExportReport").addEventListener("click", exportReportToExcel);

  document.querySelectorAll("[data-close]").forEach(button => {
    button.addEventListener("click", () => {
      button.closest("dialog").close();
    });
  });

  // Update all sections
  function renderAll() {
    if (!currentUser) return;
    renderDatalists();
    renderDashboard();
    renderDonations();
    renderDistributions();
    renderLemonMap();
    renderInventory();
    renderUnclaimed();
    renderLogs();
    renderUsers();
    renderReports();
  }

// Initialize system
async function initialize() {
    try {
        document.querySelectorAll("img").forEach(img => {
            const hideMissingImage = () => {
                img.hidden = true;
            };

            img.addEventListener("error", hideMissingImage);

            if (img.complete && !img.naturalWidth) {
                hideMissingImage();
            }
        });

        fillCategorySelects();

        const user = await checkSession();

        if (user) {
            await showApp(user);
        } else {
            $("loginScreen").hidden = false;
            $("appShell").hidden = true;
        }

    } catch (error) {
        $("loginScreen").hidden = false;
        $("appShell").hidden = true;

        $("loginError").textContent =
            "Unable to restore your session: " + error.message;
    }
}

// WEATHER MONITORING
async function loadWeather() {
    const button = $("btnWeather");

    button.disabled = true;
    $("weatherMessage").textContent = "Loading weather...";

    try {
        const weather = await api("/weather");

        $("weatherTemp").textContent =
            weather.temperature == null ? "—" : weather.temperature + " °C";

        $("weatherHumidity").textContent =
            weather.humidity == null ? "—" : weather.humidity + "%";

        $("weatherWind").textContent =
            weather.windSpeed == null ? "—" : weather.windSpeed + " km/h";

        $("weatherRain").textContent =
            weather.rainChance == null ? "—" : weather.rainChance + "%";

        $("weatherMessage").textContent =
            "Weather data time: " + weather.updatedAt.replace("T", " ");

    } catch (error) {
        $("weatherTemp").textContent = "—";
        $("weatherHumidity").textContent = "—";
        $("weatherWind").textContent = "—";
        $("weatherRain").textContent = "—";

        $("weatherMessage").textContent = error.message;

    } finally {
        button.disabled = false;
    }
}

$("btnWeather").addEventListener("click", loadWeather);

initialize();


})();

async function getDonations() {
    return await api("/donations");
}

async function addDonation(donation) {
    return await api(
        "/donations", "POST", donation
    );
}

async function updateDonation(id, donation) {
    return await api(
        `/donations/${id}`, "PUT", donation
    );
}

async function deleteDonation(id) {
    return await api(
        `/donations/${id}`, "DELETE"
    );
}

async function getItems() {
    return await api("/items");
}

async function getDistributions() {
    return await api("/distributions");
}

async function addDistribution(distribution) {
    return await api(
        "/distributions", "POST", distribution
    );
}

async function updateDistribution(id, distribution) {
    return await api(
        `/distributions/${id}`, "PUT", distribution
    );
}

async function deleteDistribution(id) {
    return await api(
        `/distributions/${id}`, "DELETE"
    );
}

async function getInventory() {
    return await api("/inventory");
}

async function getUnclaimed() {
    return await api("/unclaimed");
}

async function claimRelief(id) {
    return await api(
        `/distributions/${id}/claim`, "PATCH"
    );
}

async function getAlerts() {
    return await api("/alerts");
}

async function getLogs() {
    return await api("/logs");
}

async function getUsers() {
    return await api("/users");
}

async function addUser(username, password, role) {
    return await api("/users", "POST", {
        username: username,
        password: password,
        role: role
    });
}

async function deleteUser(id) {
    return await api(
        `/users/${id}`, "DELETE"
    );
}

async function getSettings() {
    return await api("/settings");
}

async function updateSettings(level) {
    return await api("/settings", "PUT", {
        low_stock_level: Number(level)
    });
}
