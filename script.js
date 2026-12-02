
"use strict";

const $ = id => document.getElementById(id);

const TYPES = {
    1: "Satellite",
    2: "Rocket body",
    3: "Debris"
};

const RARITIES = [
    "Common",
    "Uncommon",
    "Rare",
    "Epic",
    "Legendary",
    "Mythic"
];

const COLORS = {
    Common: "#94a3b8",
    Uncommon: "#4ade80",
    Rare: "#60a5fa",
    Epic: "#c084fc",
    Legendary: "#fbbf24",
    Mythic: "#fb7185"
};

// Selected historical objects

const SPECIAL = {
    "5": "Mythic",       // Vanguard 1
    "20580": "Legendary", // Hubble
    "25544": "Legendary", // ISS
    "11": "Epic",        // Vanguard 2
    "29": "Epic"         // TIROS 1
};

let objects = [];
let byId = new Map();
let images = {};

let daily = null;
let lastDay = -1;
let current = null;
let activePage = "overview";

let searchLimit = 48;

// STORAGE

function load(key, fallback) {
    try {
        return JSON.parse(
            localStorage.getItem("satsearch." + key)
        ) ?? fallback;
    } catch {
        return fallback;
    }
}

function array(value) {
    return Array.isArray(value) ? value : [];
}

function normalizeId(id) {
    const text = String(id ?? "").trim();

    return /^\d+$/.test(text)
        ? text.replace(/^0+(?=\d)/, "")
        : text.toUpperCase();
}

function normalizeList(list) {
    return [...new Set(
        array(list).map(normalizeId).filter(Boolean)
    )];
}

function cleanInventory(data) {
    const clean = Object.create(null);

    if (!data || typeof data !== "object") {
        return clean;
    }

    for (const [key, record] of Object.entries(data)) {
        const id = normalizeId(key);

        if (!id || !record || typeof record !== "object") {
            continue;
        }

        const copies = Math.min(
            1000000,
            Math.max(1, Math.floor(Number(record.copies) || 1))
        );

        clean[id] = {
            copies,
            first: Number(record.first) || 0,
            last: Number(record.last) || 0
        };
    }

    return clean;
}

let inventory = cleanInventory(load("inventory", {}));
let favorites = normalizeList(load("favorites", []));
let history = normalizeList(load("history", []));
let claimed = array(load("claimed", []));

let count = Math.max(
    0,
    Math.floor(Number(load("count", 0)) || 0)
);

// Migrate V0.3 discoveries

for (const id of normalizeList(load("seen", []))) {

    if (!inventory[id]) {
        inventory[id] = {
            copies: 1,
            first: 0,
            last: 0
        };
    }
}

function save() {

    const data = {
        inventory,
        favorites,
        history,
        claimed,
        count,
        seen: Object.keys(inventory)
    };

    try {
        for (const [key, value] of Object.entries(data)) {
            localStorage.setItem(
                "satsearch." + key,
                JSON.stringify(value)
            );
        }
    } catch {
        $("status").textContent =
            "Collection could not be saved to browser storage.";
    }
}

// HELPERS

function el(tag, text, cls) {

    const element = document.createElement(tag);

    if (text !== undefined && text !== null) {
        element.textContent = text;
    }

    if (cls) element.className = cls;

    return element;
}

function idOf(sat) {

    if (typeof sat.tle1 === "string") {

        const id = normalizeId(sat.tle1.slice(2, 7));

        if (id) return id;
    }

    return normalizeId(
        sat.noradId ?? sat.sccNum ?? sat.name
    );
}

function typeOf(sat) {
    return TYPES[sat.type] || "Other";
}

function yearOf(sat) {

    const date = new Date(sat.launchDate);

    return Number.isFinite(+date)
        ? date.getUTCFullYear()
        : null;
}

function formatDate(value) {

    if (!value) return "Unknown";

    const date = new Date(value);

    if (!Number.isFinite(+date)) {
        return "Unknown";
    }

    return date.toISOString().slice(0, 10);
}

function ageOf(sat) {

    const launch = new Date(sat.launchDate);
    const now = new Date();

    if (!Number.isFinite(+launch) || launch > now) {
        return "Unknown";
    }

    let years =
        now.getUTCFullYear() - launch.getUTCFullYear();

    if (
        now.getUTCMonth() < launch.getUTCMonth() ||
        (
            now.getUTCMonth() === launch.getUTCMonth() &&
            now.getUTCDate() < launch.getUTCDate()
        )
    ) {
        years--;
    }

    return years === 0
        ? "Less than 1 year"
        : `${years} year${years === 1 ? "" : "s"}`;
}

function formatId(id) {

    return /^\d+$/.test(id)
        ? id.padStart(5, "0")
        : id;
}

// RARITY SYSTEM

function rarityOf(sat) {

    const id = idOf(sat);
    const year = yearOf(sat);

    if (SPECIAL[id]) {
        return SPECIAL[id];
    }

    // Historical spacecraft

    if (Number(sat.type) === 1) {

        if (year && year < 1960) return "Legendary";
        if (year && year < 1970) return "Epic";
        if (year && year < 1990) return "Rare";
        if (year && year < 2005) return "Uncommon";

        if (
            /astronomy|planetary|exploration/i.test(
                sat.purpose || ""
            )
        ) {
            return "Rare";
        }

        if (sat.purpose) {
            return "Uncommon";
        }
    }

    // Older rocket bodies and debris

    if (year && year < 1970) return "Uncommon";

    return "Common";
}

function rarityIndex(sat) {
    return RARITIES.indexOf(rarityOf(sat));
}

// NAVIGATION

function navigate(page) {

    const target = $(page);

    if (!target || !target.classList.contains("page")) {
        page = "overview";
    }

    activePage = page;

    document.querySelectorAll(".page").forEach(section => {
        section.classList.toggle(
            "active",
            section.id === page
        );
    });

    document.querySelectorAll(".nav").forEach(button => {

        const active = button.dataset.page === page;

        button.classList.toggle("active", active);

        if (active) {
            button.setAttribute("aria-current", "page");
            $("page-title").textContent =
                button.querySelector("span").textContent;
        } else {
            button.removeAttribute("aria-current");
        }
    });

    $("sidebar").classList.remove("open");

    if (location.hash !== "#" + page) {
        location.hash = page;
    }

    window.scrollTo(0, 0);

    if (objects.length) {
        renderPage();
    }
}

document.querySelectorAll("[data-page]").forEach(button => {
    button.onclick = () => navigate(button.dataset.page);
});

document.querySelectorAll("[data-go]").forEach(button => {
    button.onclick = () => navigate(button.dataset.go);
});

$("menu-toggle").onclick = () => {
    $("sidebar").classList.toggle("open");
};

window.addEventListener("hashchange", () => {

    const page = location.hash.slice(1) || "overview";

    if (page !== activePage) {
        navigate(page);
    }
});

// COLLECTIBLE CARDS

function makeCard(sat) {

    const id = idOf(sat);
    const rarity = rarityOf(sat);
    const owned = inventory[id];

    const card = el(
        "article",
        null,
        "collectible " + rarity.toLowerCase()
    );

    const top = el("div", null, "card-top");

    top.append(
        el("span", rarity.toUpperCase()),
        el("span", "◇")
    );

    card.append(top);

    const art = el("div", null, "card-art");

    const image = images[id] || images[formatId(id)];

    const symbol = Number(sat.type) === 1
        ? "◎"
        : Number(sat.type) === 2
            ? "♢"
            : "✦";

    if (
        image &&
        typeof image.url === "string" &&
        image.url.startsWith("https://")
    ) {

        const img = el("img");

        img.src = image.url;
        img.alt = sat.name;
        img.loading = "lazy";

        img.onerror = () => {
            art.replaceChildren(el("span", symbol));
        };

        art.append(img);

    } else {

        art.append(el("span", symbol));

    }

    card.append(
        art,
        el("h3", sat.name || "Unknown object"),
        el("div", "NORAD #" + formatId(id), "card-id")
    );

    if (image?.credit) {
        card.append(el("small", image.credit));
    }

    const details = {
        Type: typeOf(sat),
        Country: sat.country || "Unknown",
        Launched: yearOf(sat) || "Unknown"
    };

    for (const [label, value] of Object.entries(details)) {

        const row = el("div", null, "card-detail");

        row.append(
            el("span", label),
            el("strong", value)
        );

        card.append(row);
    }

    const actions = el("div", null, "card-actions");

    const inspect = el("button", "Inspect", "secondary");

    inspect.onclick = () => inspectObject(sat);

    const fav = el(
        "button",
        favorites.includes(id) ? "★" : "☆",
        "secondary"
    );

    fav.setAttribute("aria-label", "Toggle favourite");

    fav.onclick = () => {

        toggleFavorite(id);

        fav.textContent =
            favorites.includes(id) ? "★" : "☆";
    };

    actions.append(inspect, fav);

    card.append(
        actions,
        el(
            "div",
            owned
                ? `OWNED · ×${owned.copies}`
                : "UNDISCOVERED",
            "card-footer"
        )
    );

    return card;
}

function toggleFavorite(id) {

    if (favorites.includes(id)) {
        favorites = favorites.filter(x => x !== id);
    } else {
        favorites.unshift(id);
    }

    save();

    if (activePage === "favorites") {
        renderFavorites();
    }
}

function showCards(target, satellites) {

    target.replaceChildren();

    if (!satellites.length) {

        target.append(
            el("p", "No objects to display.", "empty-message")
        );

        return;
    }

    const fragment = document.createDocumentFragment();

    for (const sat of satellites) {
        fragment.append(makeCard(sat));
    }

    target.append(fragment);
}

// INSPECT OBJECT

function inspectObject(sat) {

    const target = $("modal-content");

    target.replaceChildren();

    const id = idOf(sat);

    target.append(
        el("p", rarityOf(sat), "eyebrow"),
        el("h2", sat.name),
        el("p", "NORAD #" + formatId(id))
    );

    const grid = el("div", null, "detail-grid");

    const details = {
        "Alternative name": sat.altName,
        "Object type": typeOf(sat),
        "Country": sat.country,
        "Launch date": formatDate(sat.launchDate),
        "Age": ageOf(sat),
        "Purpose": sat.purpose,
        "Satellite bus": sat.bus,
        "Payload": sat.payload,
        "Data source": sat.source,
        "Rarity": rarityOf(sat),
        "Owned copies": inventory[id]?.copies || 0
    };

    for (const [key, value] of Object.entries(details)) {

        const box = el("div");

        box.append(
            el("small", key),
            el("strong", value ?? "Unknown")
        );

        grid.append(box);
    }

    target.append(grid);

    $("object-modal").showModal();
}

$("close-modal").onclick = () => {
    $("object-modal").close();
};

// DISCOVERY SYSTEM

function collect(sat) {

    const id = idOf(sat);
    const now = Date.now();

    const duplicate = Boolean(inventory[id]);

    if (!duplicate) {

        inventory[id] = {
            copies: 1,
            first: now,
            last: now
        };

    } else {

        inventory[id].copies++;
        inventory[id].last = now;
    }

    count++;

    history = [
        id,
        ...history.filter(x => x !== id)
    ].slice(0, 100);

    save();
    updateStats();

    return duplicate;
}

function matchesType(sat, filter) {

    if (filter === "all") return true;

    if (filter === "other") {
        return !TYPES[sat.type];
    }

    return String(sat.type) === filter;
}

$("discover").onclick = () => {

    const filter = $("roulette-filter").value;

    let pool = objects.filter(sat => {
        return matchesType(sat, filter);
    });

    if (!pool.length) {

        $("discovery-message").textContent =
            "No matching objects.";

        return;
    }

    if (current && pool.length > 1) {

        pool = pool.filter(sat => {
            return idOf(sat) !== idOf(current);
        });
    }

    current = pool[
        Math.floor(Math.random() * pool.length)
    ];

    const duplicate = collect(current);

    $("result").replaceChildren(makeCard(current));

    $("discovery-message").textContent = duplicate
        ? "Already discovered — duplicate added."
        : "New " + rarityOf(current) + " card added to Inventory!";
};

// DAILY OBJECT

function dayNumber() {
    return Math.floor(Date.now() / 86400000);
}

function updateDaily() {

    const day = dayNumber();

    if (objects.length && day !== lastDay) {

        lastDay = day;

        const index =
            (Math.imul(day, 2654435761) >>> 0)
            % objects.length;

        daily = objects[index];

        $("daily-object").replaceChildren(
            makeCard(daily)
        );

        $("overview-daily").replaceChildren(
            makeCard(daily)
        );
    }

    const remaining = Math.max(
        0,
        (day + 1) * 86400000 - Date.now()
    );

    const hours = Math.floor(remaining / 3600000);
    const minutes = Math.floor(
        remaining % 3600000 / 60000
    );

    $("countdown").textContent =
        `Next object in ${hours}h ${minutes}m`;

    const collected = claimed.includes(day);

    $("claim-daily").disabled = !daily || collected;

    $("claim-daily").textContent = collected
        ? "Daily card collected ✓"
        : "Collect daily card";
}

$("claim-daily").onclick = () => {

    const day = dayNumber();

    updateDaily();

    if (!daily || claimed.includes(day)) return;

    claimed.push(day);

    collect(daily);

    $("daily-object").replaceChildren(
        makeCard(daily)
    );

    updateDaily();

    if (activePage === "overview") {
        renderOverview();
    }
};

// EXPLORER

function matchesSearch(sat, query) {

    const id = idOf(sat);

    const fields = [
        sat.name,
        sat.altName,
        sat.country,
        sat.purpose,
        id,
        formatId(id)
    ].filter(Boolean).join(" ").toLowerCase();

    return fields.includes(query);
}

function renderSearch() {

    const query = $("search").value.trim().toLowerCase();
    const type = $("search-type").value;
    const rarity = $("search-rarity").value;
    const year = $("search-year").value;

    const matches = objects.filter(sat => {

        return matchesSearch(sat, query) &&
            matchesType(sat, type) &&
            (rarity === "all" || rarityOf(sat) === rarity) &&
            (!year || yearOf(sat) === Number(year));
    });

    $("search-count").textContent =
        matches.length.toLocaleString() + " matching objects";

    showCards(
        $("search-results"),
        matches.slice(0, searchLimit)
    );

    $("load-more").hidden =
        matches.length <= searchLimit;
}

let searchTimer;

for (const id of [
    "search",
    "search-type",
    "search-rarity",
    "search-year"
]) {

    $(id).addEventListener("input", () => {

        clearTimeout(searchTimer);

        searchTimer = setTimeout(() => {

            searchLimit = 48;
            renderSearch();

        }, 150);
    });
}

$("load-more").onclick = () => {
    searchLimit += 48;
    renderSearch();
};

// INVENTORY

function ownedObjects() {

    return Object.keys(inventory)
        .map(id => byId.get(id))
        .filter(Boolean);
}

function renderInventory() {

    const query =
        $("inventory-search").value.trim().toLowerCase();

    const rarity = $("inventory-rarity").value;
    const sort = $("inventory-sort").value;

    const owned = ownedObjects();

    const matches = owned.filter(sat => {

        return matchesSearch(sat, query) &&
            (rarity === "all" || rarityOf(sat) === rarity);
    });

    matches.sort((a, b) => {

        if (sort === "rarity") {
            return rarityIndex(b) - rarityIndex(a);
        }

        if (sort === "name") {
            return a.name.localeCompare(b.name);
        }

        if (sort === "oldest") {
            return (yearOf(a) || 9999)
                - (yearOf(b) || 9999);
        }

        return inventory[idOf(b)].last
            - inventory[idOf(a)].last;
    });

    showCards($("inventory-grid"), matches);

    const percent = objects.length
        ? owned.length / objects.length * 100
        : 0;

    $("inventory-progress").textContent =
        `${owned.length.toLocaleString()} / ${objects.length.toLocaleString()} collected`;

    $("inventory-percent").textContent =
        percent.toFixed(2) + "%";

    $("progress-fill").style.width =
        percent + "%";
}

for (const id of [
    "inventory-search",
    "inventory-rarity",
    "inventory-sort"
]) {
    $(id).addEventListener("input", renderInventory);
}

// FAVOURITES

function renderFavorites() {

    showCards(
        $("favorites-grid"),
        favorites.map(id => byId.get(id)).filter(Boolean)
    );
}

// HISTORY

function renderList(target, ids) {

    target.replaceChildren();

    if (!ids.length) {

        target.append(
            el("p", "No discoveries yet.")
        );

        return;
    }

    for (const id of ids) {

        const sat = byId.get(id);

        if (!sat) continue;

        const row = el("div", null, "list-entry");

        const label = el("span");

        label.append(
            el("strong", sat.name),
            el(
                "div",
                rarityOf(sat) + " · #" + formatId(id),
                "card-id"
            )
        );

        const button = el("button", "View", "secondary");

        button.onclick = () => inspectObject(sat);

        row.append(label, button);

        target.append(row);
    }
}

// STATISTICS

function groupBy(fn) {

    const groups = new Map();

    for (const sat of objects) {

        const key = fn(sat);

        groups.set(
            key,
            (groups.get(key) || 0) + 1
        );
    }

    return [...groups.entries()];
}

function chart(target, rows, useRarityColors = false) {

    target.replaceChildren();

    const max = Math.max(
        1,
        ...rows.map(row => row[1])
    );

    for (const [name, value] of rows) {

        const row = el("div", null, "chart-row");
        const label = el("div", null, "chart-label");

        label.append(
            el("span", name),
            el("strong", value.toLocaleString())
        );

        const track = el("div", null, "chart-track");
        const fill = el("div", null, "chart-fill");

        fill.style.width = value / max * 100 + "%";

        if (useRarityColors) {
            fill.style.background = COLORS[name];
        }

        track.append(fill);
        row.append(label, track);
        target.append(row);
    }
}

function rarityCounts() {

    const counts = Object.fromEntries(
        RARITIES.map(r => [r, 0])
    );

    for (const sat of objects) {
        counts[rarityOf(sat)]++;
    }

    return Object.entries(counts);
}

function renderStatistics() {

    chart($("type-stats"), groupBy(typeOf));

    chart(
        $("rarity-stats"),
        rarityCounts(),
        true
    );

    chart(
        $("country-stats"),
        groupBy(sat => sat.country || "Unknown")
            .sort((a, b) => b[1] - a[1])
            .slice(0, 10)
    );

    chart(
        $("decade-stats"),
        groupBy(sat => {

            const year = yearOf(sat);

            return year
                ? Math.floor(year / 10) * 10 + "s"
                : "Unknown";

        }).sort((a, b) => a[0].localeCompare(b[0]))
    );
}

// ACHIEVEMENTS

function renderAchievements() {

    const owned = ownedObjects();

    const countries = new Set(
        owned.map(sat => sat.country).filter(Boolean)
    );

    const achievements = [
        {
            name: "First Contact",
            text: "Discover your first object",
            done: owned.length >= 1
        },
        {
            name: "Orbital Explorer",
            text: "Discover 10 unique objects",
            done: owned.length >= 10
        },
        {
            name: "Century Club",
            text: "Discover 100 unique objects",
            done: owned.length >= 100
        },
        {
            name: "Space Historian",
            text: "Discover an object from the 1950s",
            done: owned.some(sat => {
                const year = yearOf(sat);
                return year && year < 1960;
            })
        },
        {
            name: "Legendary Discovery",
            text: "Collect a Legendary card",
            done: owned.some(sat => {
                return rarityOf(sat) === "Legendary";
            })
        },
        {
            name: "Mythic Discovery",
            text: "Collect a Mythic card",
            done: owned.some(sat => {
                return rarityOf(sat) === "Mythic";
            })
        },
        {
            name: "World Explorer",
            text: "Collect objects from 10 countries",
            done: countries.size >= 10
        },
        {
            name: "Daily Discovery",
            text: "Collect a daily object",
            done: claimed.length > 0
        }
    ];

    const target = $("achievement-grid");

    target.replaceChildren();

    for (const achievement of achievements) {

        const card = el(
            "article",
            null,
            "achievement " +
                (achievement.done ? "unlocked" : "locked")
        );

        card.append(
            el(
                "div",
                achievement.done ? "◇" : "○",
                "achievement-icon"
            ),
            el("h3", achievement.name),
            el("p", achievement.text),
            el(
                "small",
                achievement.done ? "UNLOCKED" : "LOCKED"
            )
        );

        target.append(card);
    }
}

// DASHBOARD

function updateStats() {

    const unique = ownedObjects().length;

    const percent = objects.length
        ? unique / objects.length * 100
        : 0;

    $("total").textContent =
        objects.length.toLocaleString();

    $("count").textContent =
        count.toLocaleString();

    $("unique").textContent =
        unique.toLocaleString();

    $("completion").textContent =
        percent.toFixed(2) + "%";
}

function renderOverview() {

    updateStats();

    renderList(
        $("recent"),
        history.slice(0, 5)
    );

    if (daily) {

        $("overview-daily").replaceChildren(
            makeCard(daily)
        );
    }
}

function renderPage() {

    switch (activePage) {

        case "overview":
            renderOverview();
            break;

        case "roulette":
            if (current) {
                $("result").replaceChildren(
                    makeCard(current)
                );
            }
            break;

        case "daily":
            if (daily) {
                $("daily-object").replaceChildren(
                    makeCard(daily)
                );
            }
            break;

        case "explorer":
            renderSearch();
            break;

        case "inventory":
            renderInventory();
            break;

        case "favorites":
            renderFavorites();
            break;

        case "history":
            renderList($("history-list"), history);
            break;

        case "statistics":
            renderStatistics();
            break;

        case "achievements":
            renderAchievements();
            break;
    }
}

// COLLECTION BACKUP

$("export-data").onclick = () => {

    const data = {
        version: "0.4",
        inventory,
        favorites,
        history,
        claimed,
        count
    };

    const blob = new Blob(
        [JSON.stringify(data, null, 2)],
        { type: "application/json" }
    );

    const url = URL.createObjectURL(blob);
    const link = el("a");

    link.href = url;
    link.download = "satsearch-collection.json";

    link.click();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
};

$("import-data").onchange = async event => {

    const file = event.target.files[0];

    if (!file) return;

    try {

        const data = JSON.parse(await file.text());

        if (!data.inventory || !data.version) {
            throw new Error("Invalid collection backup");
        }

        if (!confirm(
            "Replace your current collection with this backup?"
        )) {
            return;
        }

        inventory = cleanInventory(data.inventory);
        favorites = normalizeList(data.favorites);
        history = normalizeList(data.history);

        claimed = array(data.claimed).filter(
            value => Number.isInteger(value)
        );

        count = Math.max(
            0,
            Math.floor(Number(data.count) || 0)
        );

        save();
        updateStats();
        updateDaily();
        renderPage();

        alert("Collection imported successfully!");

    } catch (error) {

        alert("Import failed: " + error.message);

    } finally {

        event.target.value = "";
    }
};

// INITIALIZATION

async function init() {

    navigate(location.hash.slice(1) || "overview");

    for (const id of [
        "search-rarity",
        "inventory-rarity"
    ]) {

        for (const rarity of RARITIES) {

            const option = el("option", rarity);

            option.value = rarity;

            $(id).append(option);
        }
    }

    try {

        const response = await fetch("satellites.json");

        if (!response.ok) {
            throw new Error(
                "Catalogue HTTP " + response.status
            );
        }

        const data = await response.json();

        if (!Array.isArray(data)) {
            throw new Error("Invalid catalogue");
        }

        for (const sat of data) {

            if (!sat || !sat.name) continue;

            const id = idOf(sat);

            if (!id) continue;

            byId.set(id, sat);
        }

        objects = [...byId.values()].sort(
            (a, b) => idOf(a).localeCompare(
                idOf(b),
                "en",
                { numeric: true }
            )
        );

        if (!objects.length) {
            throw new Error("Empty catalogue");
        }

        try {

            const response = await fetch("images.json");

            if (response.ok) {
                images = await response.json() || {};
            }

        } catch {
            images = {};
        }

        $("discover").disabled = false;

        $("connection").textContent = "Catalogue ready";

        $("status").textContent =
            "Catalogue snapshot loaded successfully";

        chart(
            $("rarity-legend"),
            rarityCounts(),
            true
        );

        save();
        updateStats();
        updateDaily();
        renderPage();

        setInterval(updateDaily, 1000);

    } catch (error) {

        $("connection").textContent =
            "Catalogue unavailable";

        $("status").textContent =
            "Unable to load catalogue: " + error.message;

        $("daily-object").textContent =
            "Catalogue unavailable.";

        $("result").textContent =
            "Check satellites.json and refresh.";

        console.error(error);
    }
}

init();
