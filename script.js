
"use strict";

// SATSEARCH V0.4
// LIVE KEEPTRACK API INTEGRATION

const API_URL = "https://api.keeptrack.space/v4/sats/brief";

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

const SPECIAL = {
    "5": "Mythic",
    "20580": "Legendary",
    "25544": "Legendary",
    "11": "Epic",
    "29": "Epic"
};

let objects = [];
let byId = new Map();
let images = {};

let daily = null;
let lastDay = -1;
let current = null;
let activePage = "overview";

const PAGE_SIZE = 48;

const pages = {
    search: 1,
    inventory: 1,
    favorites: 1
};

const metadata = new WeakMap();

let statisticsReady = false;
let rarityCache = null;
let catalogueReady = false;
let favoriteSet = new Set();
let ownedCache = null;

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
        array(list)
            .map(normalizeId)
            .filter(Boolean)
    )];
}

function cleanInventory(data) {
    const clean = Object.create(null);

    if (
        !data ||
        typeof data !== "object" ||
        Array.isArray(data)
    ) {
        return clean;
    }

    for (const [key, record] of Object.entries(data)) {
        const id = normalizeId(key);

        if (
            !id ||
            !record ||
            typeof record !== "object" ||
            Array.isArray(record)
        ) {
            continue;
        }

        const copies = Math.min(
            1000000,
            Math.max(
                1,
                Math.floor(Number(record.copies) || 1)
            )
        );

        clean[id] = {
            copies,
            first: Number(record.first) || 0,
            last: Number(record.last) || 0
        };
    }

    return clean;
}

let inventory = cleanInventory(
    load("inventory", {})
);

let favorites = normalizeList(
    load("favorites", [])
);

favoriteSet = new Set(favorites);

let history = normalizeList(
    load("history", [])
);

let claimed = array(
    load("claimed", [])
);

let count = Math.max(
    0,
    Math.floor(Number(load("count", 0)) || 0)
);

// MIGRATE OLDER COLLECTIONS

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
    favoriteSet = new Set(favorites);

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

    if (cls) {
        element.className = cls;
    }

    return element;
}

function idOf(sat) {
    if (metadata.has(sat)) {
        return metadata.get(sat).id;
    }

    if (typeof sat.tle1 === "string") {
        const id = normalizeId(
            sat.tle1.slice(2, 7)
        );

        if (id) {
            return id;
        }
    }

    return normalizeId(
        sat.noradId ?? sat.sccNum ?? sat.name
    );
}

function typeOf(sat) {
    return TYPES[sat.type] || "Other";
}

function yearOf(sat) {
    if (metadata.has(sat)) {
        return metadata.get(sat).year;
    }

    if (!sat.launchDate) {
        return null;
    }

    const date = new Date(sat.launchDate);

    return Number.isFinite(+date)
        ? date.getUTCFullYear()
        : null;
}

function formatDate(value) {
    if (!value) {
        return "Unknown";
    }

    const date = new Date(value);

    if (!Number.isFinite(+date)) {
        return "Unknown";
    }

    return date.toISOString().slice(0, 10);
}

function ageOf(sat) {
    if (!sat.launchDate) {
        return "Unknown";
    }

    const launch = new Date(sat.launchDate);
    const now = new Date();

    if (
        !Number.isFinite(+launch) ||
        launch > now
    ) {
        return "Unknown";
    }

    let years =
        now.getUTCFullYear() -
        launch.getUTCFullYear();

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

// KEEPTRACK API

function getApiKey() {
    let apiKey = sessionStorage.getItem(
        "keeptrack.apiKey"
    );

    if (!apiKey) {
        apiKey = prompt(
            "Enter your KeepTrack API key:"
        );
    }

    if (!apiKey || !apiKey.trim()) {
        throw new Error(
            "A KeepTrack API key is required."
        );
    }

    return apiKey.trim();
}

async function fetchCatalogue() {
    const apiKey = getApiKey();

    $("status").textContent =
        "Connecting to KeepTrack API...";

    $("connection").textContent =
        "Connecting...";

    const response = await fetch(API_URL, {
        method: "GET",
        headers: {
            "Accept": "application/json",
            "X-API-Key": apiKey
        },
        cache: "no-store",
        signal: AbortSignal.timeout(90000)
    });

    console.log(
        "KeepTrack HTTP status:",
        response.status
    );

    if (
        response.status === 401 ||
        response.status === 403
    ) {
        sessionStorage.removeItem(
            "keeptrack.apiKey"
        );
    }

    if (!response.ok) {
        if (response.status === 429) {
            throw new Error(
                "KeepTrack API rate limit reached."
            );
        }

        throw new Error(
            "KeepTrack API HTTP " + response.status
        );
    }

    $("status").textContent =
        "Processing satellite catalogue...";

    const data = await response.json();

    if (
        !Array.isArray(data) ||
        data.length === 0
    ) {
        throw new Error(
            "Invalid API catalogue response."
        );
    }

    byId.clear();

    let skipped = 0;
    let unnamed = 0;

    for (const record of data) {
        if (
            !record ||
            typeof record !== "object" ||
            Array.isArray(record)
        ) {
            skipped++;
            continue;
        }

        const sat = { ...record };

        const id = idOf(sat);

        if (!id) {
            skipped++;
            continue;
        }

        if (
            typeof sat.name !== "string" ||
            !sat.name.trim()
        ) {
            sat.name =
                "Unknown object #" + formatId(id);

            unnamed++;
        } else {
            sat.name = sat.name.trim();
        }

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
        throw new Error(
            "No valid objects found in API response."
        );
    }

    sessionStorage.setItem(
        "keeptrack.apiKey",
        apiKey
    );

    console.log("KeepTrack API connected");
    console.log("Received records:", data.length);
    console.log("Unique objects:", objects.length);
    console.log("Unnamed objects:", unnamed);
    console.log("Skipped records:", skipped);

    console.log(
        "Duplicate IDs:",
        data.length - skipped - objects.length
    );

    return objects;
}

// RARITY SYSTEM

function rarityOf(sat) {
    if (metadata.has(sat)) {
        return metadata.get(sat).rarity;
    }

    const id = idOf(sat);
    const year = yearOf(sat);

    if (Object.hasOwn(SPECIAL, id)) {
        return SPECIAL[id];
    }

    if (Number(sat.type) === 1) {
        if (year && year < 1960) {
            return "Legendary";
        }

        if (year && year < 1970) {
            return "Epic";
        }

        if (year && year < 1990) {
            return "Rare";
        }

        if (year && year < 2005) {
            return "Uncommon";
        }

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

    if (year && year < 1970) {
        return "Uncommon";
    }

    return "Common";
}

function rarityIndex(sat) {
    return RARITIES.indexOf(rarityOf(sat));
}

// NAVIGATION

function navigate(page) {
    const target = $(page);

    if (
        !target ||
        !target.classList.contains("page")
    ) {
        page = "overview";
    }

    activePage = page;

    document.querySelectorAll(".page").forEach(
        section => {
            section.classList.toggle(
                "active",
                section.id === page
            );
        }
    );

    document.querySelectorAll(".nav").forEach(
        button => {
            const active =
                button.dataset.page === page;

            button.classList.toggle(
                "active",
                active
            );

            if (active) {
                button.setAttribute(
                    "aria-current",
                    "page"
                );

                $("page-title").textContent =
                    button.querySelector("span").textContent;
            } else {
                button.removeAttribute(
                    "aria-current"
                );
            }
        }
    );

    $("sidebar").classList.remove("open");

    $("menu-toggle").setAttribute(
        "aria-expanded",
        "false"
    );

    if (location.hash !== "#" + page) {
        location.hash = page;
    }

    window.scrollTo(0, 0);

    if (catalogueReady) {
        renderPage();
    }
}

document.querySelectorAll("[data-page]").forEach(
    button => {
        button.onclick = () =>
            navigate(button.dataset.page);
    }
);

document.querySelectorAll("[data-go]").forEach(
    button => {
        button.onclick = () =>
            navigate(button.dataset.go);
    }
);

$("menu-toggle").onclick = () => {
    const open =
        $("sidebar").classList.toggle("open");

    $("menu-toggle").setAttribute(
        "aria-expanded",
        String(open)
    );
};

window.addEventListener("hashchange", () => {
    const page =
        location.hash.slice(1) || "overview";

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

    const image =
        images[id] || images[formatId(id)];

    const symbol =
        Number(sat.type) === 1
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
            art.replaceChildren(
                el("span", symbol)
            );
        };

        art.append(img);
    } else {
        art.append(
            el("span", symbol)
        );
    }

    card.append(
        art,
        el("h3", sat.name || "Unknown object"),
        el(
            "div",
            "NORAD #" + formatId(id),
            "card-id"
        )
    );

    if (image?.credit) {
        card.append(
            el("small", image.credit)
        );
    }

    const details = {
        Type: typeOf(sat),
        Country: sat.country || "Unknown",
        Launched: yearOf(sat) || "Unknown"
    };

    for (const [label, value] of Object.entries(details)) {
        const row = el(
            "div",
            null,
            "card-detail"
        );

        row.append(
            el("span", label),
            el("strong", value)
        );

        card.append(row);
    }

    const actions = el(
        "div",
        null,
        "card-actions"
    );

    const inspect = el(
        "button",
        "Inspect",
        "secondary"
    );

    inspect.onclick = () => inspectObject(sat);

    const fav = el(
        "button",
        favoriteSet.has(id) ? "★" : "☆",
        "secondary"
    );

    fav.setAttribute(
        "aria-label",
        "Toggle favourite"
    );

    fav.onclick = () => {
        toggleFavorite(id);

        fav.textContent =
            favoriteSet.has(id) ? "★" : "☆";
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
    if (favoriteSet.has(id)) {
        favorites = favorites.filter(
            x => x !== id
        );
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
            el(
                "p",
                "No objects to display.",
                "empty-message"
            )
        );

        return;
    }

    const fragment =
        document.createDocumentFragment();

    for (const sat of satellites) {
        fragment.append(
            makeCard(sat)
        );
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

    const grid = el(
        "div",
        null,
        "detail-grid"
    );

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
            el(
                "strong",
                value === undefined ||
                value === null ||
                value === ""
                    ? "Unknown"
                    : value
            )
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
    ownedCache = null;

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
    if (filter === "all") {
        return true;
    }

    if (filter === "other") {
        return !TYPES[sat.type];
    }

    return String(sat.type) === filter;
}

$("discover").onclick = () => {
    if (!catalogueReady) {
        return;
    }

    const filter = $("roulette-filter").value;

    let pool = objects.filter(
        sat => matchesType(sat, filter)
    );

    if (!pool.length) {
        $("discovery-message").textContent =
            "No matching objects.";

        return;
    }

    if (current && pool.length > 1) {
        pool = pool.filter(
            sat => idOf(sat) !== idOf(current)
        );
    }

    current = pool[
        Math.floor(Math.random() * pool.length)
    ];

    const duplicate = collect(current);

    $("result").replaceChildren(
        makeCard(current)
    );

    $("discovery-message").textContent =
        duplicate
            ? "Already discovered — duplicate added."
            : "New " + rarityOf(current) +
              " card added to Inventory!";
};

// DAILY OBJECT

function dayNumber() {
    return Math.floor(
        Date.now() / 86400000
    );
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

    const hours = Math.floor(
        remaining / 3600000
    );

    const minutes = Math.floor(
        remaining % 3600000 / 60000
    );

    $("countdown").textContent =
        `Next object in ${hours}h ${minutes}m`;

    const collected = claimed.includes(day);

    $("claim-daily").disabled =
        !daily || collected;

    $("claim-daily").textContent =
        collected
            ? "Daily card collected ✓"
            : "Collect daily card";
}

$("claim-daily").onclick = () => {
    const day = dayNumber();

    updateDaily();

    if (!daily || claimed.includes(day)) {
        return;
    }

    claimed.push(day);

    collect(daily);

    $("daily-object").replaceChildren(
        makeCard(daily)
    );

    $("overview-daily").replaceChildren(
        makeCard(daily)
    );

    updateDaily();

    if (activePage === "overview") {
        renderOverview();
    }
};

// SEARCH

function matchesSearch(sat, query) {
    if (metadata.has(sat)) {
        return metadata
            .get(sat)
            .search
            .includes(query);
    }

    const id = idOf(sat);

    const fields = [
        sat.name,
        sat.altName,
        sat.country,
        sat.purpose,
        id,
        formatId(id)
    ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

    return fields.includes(query);
}

// PAGINATION

function paginate(
    key,
    target,
    matches,
    render
) {
    const total = Math.max(
        1,
        Math.ceil(matches.length / PAGE_SIZE)
    );

    pages[key] = Math.max(
        1,
        Math.min(total, pages[key])
    );

    const page = pages[key];

    const start =
        (page - 1) * PAGE_SIZE;

    showCards(
        $(target),
        matches.slice(
            start,
            start + PAGE_SIZE
        )
    );

    const nav = $(key + "-pagination");

    nav.replaceChildren();

    nav.hidden = total <= 1;

    if (total <= 1) {
        return;
    }

    const go = value => {
        pages[key] = Math.min(
            total,
            Math.max(1, value)
        );

        render();

        $(target).scrollIntoView({
            block: "start"
        });
    };

    for (const [label, value] of [
        ["«", 1],
        ["Previous", page - 1]
    ]) {
        const button = el(
            "button",
            label,
            "secondary"
        );

        button.disabled = page === 1;

        button.onclick = () => go(value);

        nav.append(button);
    }

    nav.append(
        el(
            "span",
            `Page ${page} of ${total} · ` +
            `${matches.length.toLocaleString()} objects`
        )
    );

    const input = el("input");

    input.type = "number";
    input.min = 1;
    input.max = total;
    input.value = page;

    input.setAttribute(
        "aria-label",
        "Go to page"
    );

    input.onchange = () => {
        if (
            Number.isFinite(
                input.valueAsNumber
            )
        ) {
            go(
                Math.floor(
                    input.valueAsNumber
                )
            );
        }
    };

    nav.append(input);

    for (const [label, value] of [
        ["Next", page + 1],
        ["»", total]
    ]) {
        const button = el(
            "button",
            label,
            "secondary"
        );

        button.disabled = page === total;

        button.onclick = () => go(value);

        nav.append(button);
    }
}

// EXPLORER

function renderSearch() {
    const query =
        $("search").value.trim().toLowerCase();

    const type =
        $("search-type").value;

    const rarity =
        $("search-rarity").value;

    const year =
        $("search-year").value;

    const matches = objects.filter(sat => {
        return (
            matchesSearch(sat, query) &&
            matchesType(sat, type) &&
            (
                rarity === "all" ||
                rarityOf(sat) === rarity
            ) &&
            (
                !year ||
                yearOf(sat) === Number(year)
            )
        );
    });

    $("search-count").textContent =
        matches.length.toLocaleString() +
        " matching objects";

    paginate(
        "search",
        "search-results",
        matches,
        renderSearch
    );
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
            if (!catalogueReady) {
                return;
            }

            pages.search = 1;
            renderSearch();

        }, 150);
    });
}

// INVENTORY

function ownedObjects() {
    return ownedCache ??=
        Object.keys(inventory)
            .map(id => byId.get(id))
            .filter(Boolean);
}

function renderInventory() {
    const query =
        $("inventory-search")
            .value
            .trim()
            .toLowerCase();

    const rarity =
        $("inventory-rarity").value;

    const sort =
        $("inventory-sort").value;

    const owned = ownedObjects();

    const matches = owned.filter(sat => {
        return (
            matchesSearch(sat, query) &&
            (
                rarity === "all" ||
                rarityOf(sat) === rarity
            )
        );
    });

    matches.sort((a, b) => {
        if (sort === "rarity") {
            return rarityIndex(b) -
                rarityIndex(a);
        }

        if (sort === "name") {
            return a.name.localeCompare(
                b.name
            );
        }

        if (sort === "oldest") {
            return (yearOf(a) || 9999) -
                (yearOf(b) || 9999);
        }

        return inventory[idOf(b)].last -
            inventory[idOf(a)].last;
    });

    paginate(
        "inventory",
        "inventory-grid",
        matches,
        renderInventory
    );

    const percent = objects.length
        ? owned.length / objects.length * 100
        : 0;

    $("inventory-progress").textContent =
        `${owned.length.toLocaleString()} / ` +
        `${objects.length.toLocaleString()} collected`;

    $("inventory-percent").textContent =
        percent.toFixed(2) + "%";

    $("progress-fill").style.width =
        percent + "%";
}

let inventoryTimer;

for (const id of [
    "inventory-search",
    "inventory-rarity",
    "inventory-sort"
]) {
    $(id).addEventListener("input", () => {
        clearTimeout(inventoryTimer);

        inventoryTimer = setTimeout(() => {
            if (!catalogueReady) {
                return;
            }

            pages.inventory = 1;
            renderInventory();

        }, 150);
    });
}

// FAVOURITES

function renderFavorites() {
    const matches = favorites
        .map(id => byId.get(id))
        .filter(Boolean);

    paginate(
        "favorites",
        "favorites-grid",
        matches,
        renderFavorites
    );
}

// HISTORY

function renderList(target, ids) {
    target.replaceChildren();

    const valid = ids.filter(
        id => byId.has(id)
    );

    if (!valid.length) {
        target.append(
            el("p", "No discoveries yet.")
        );

        return;
    }

    for (const id of valid) {
        const sat = byId.get(id);

        const row = el(
            "div",
            null,
            "list-entry"
        );

        const label = el("span");

        label.append(
            el("strong", sat.name),
            el(
                "div",
                rarityOf(sat) +
                " · #" +
                formatId(id),
                "card-id"
            )
        );

        const button = el(
            "button",
            "View",
            "secondary"
        );

        button.onclick = () =>
            inspectObject(sat);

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

function chart(
    target,
    rows,
    useRarityColors = false
) {
    target.replaceChildren();

    const max = Math.max(
        1,
        ...rows.map(row => row[1])
    );

    for (const [name, value] of rows) {
        const row = el(
            "div",
            null,
            "chart-row"
        );

        const label = el(
            "div",
            null,
            "chart-label"
        );

        label.append(
            el("span", name),
            el("strong", value.toLocaleString())
        );

        const track = el(
            "div",
            null,
            "chart-track"
        );

        const fill = el(
            "div",
            null,
            "chart-fill"
        );

        fill.style.width =
            value / max * 100 + "%";

        if (useRarityColors) {
            fill.style.background =
                COLORS[name];
        }

        track.append(fill);
        row.append(label, track);
        target.append(row);
    }
}

function rarityCounts() {
    if (rarityCache) {
        return rarityCache;
    }

    const counts = Object.fromEntries(
        RARITIES.map(rarity => [rarity, 0])
    );

    for (const sat of objects) {
        counts[rarityOf(sat)]++;
    }

    rarityCache = Object.entries(counts);

    return rarityCache;
}

function renderStatistics() {
    if (statisticsReady) {
        return;
    }

    chart(
        $("type-stats"),
        groupBy(typeOf)
    );

    chart(
        $("rarity-stats"),
        rarityCounts(),
        true
    );

    chart(
        $("country-stats"),
        groupBy(
            sat => sat.country || "Unknown"
        )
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

        }).sort(
            (a, b) => a[0].localeCompare(b[0])
        )
    );

    statisticsReady = true;
}

// ACHIEVEMENTS

function renderAchievements() {
    const owned = ownedObjects();

    const countries = new Set(
        owned
            .map(sat => sat.country)
            .filter(Boolean)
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
            done: owned.some(
                sat => rarityOf(sat) === "Legendary"
            )
        },
        {
            name: "Mythic Discovery",
            text: "Collect a Mythic card",
            done: owned.some(
                sat => rarityOf(sat) === "Mythic"
            )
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
                (
                    achievement.done
                        ? "unlocked"
                        : "locked"
                )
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
                achievement.done
                    ? "UNLOCKED"
                    : "LOCKED"
            )
        );

        target.append(card);
    }
}

// DASHBOARD

function updateStats() {
    const unique =
        ownedObjects().length;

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
            renderList(
                $("history-list"),
                history
            );
            break;

        case "statistics":
            renderStatistics();
            break;

        case "achievements":
            renderAchievements();
            break;
    }
}

// COLLECTION EXPORT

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
        {
            type: "application/json"
        }
    );

    const url = URL.createObjectURL(blob);

    const link = el("a");

    link.href = url;

    link.download =
        "satsearch-collection.json";

    link.click();

    setTimeout(
        () => URL.revokeObjectURL(url),
        1000
    );
};

// COLLECTION IMPORT

$("import-data").onchange = async event => {
    const file = event.target.files[0];

    if (!file) {
        return;
    }

    try {
        const data = JSON.parse(
            await file.text()
        );

        if (
            !catalogueReady ||
            !data ||
            data.version !== "0.4" ||
            !data.inventory ||
            typeof data.inventory !== "object" ||
            Array.isArray(data.inventory)
        ) {
            throw new Error(
                "Invalid collection backup"
            );
        }

        if (!confirm(
            "Replace your current collection with this backup?"
        )) {
            return;
        }

        inventory = cleanInventory(
            data.inventory
        );

        ownedCache = null;

        const unavailable = Object.keys(inventory)
            .filter(id => !byId.has(id))
            .length;

        favorites = normalizeList(
            data.favorites
        );

        history = normalizeList(
            data.history
        )
            .filter(id => inventory[id])
            .slice(0, 100);

        pages.inventory = 1;
        pages.favorites = 1;

        claimed = [...new Set(
            array(data.claimed).filter(
                value =>
                    Number.isInteger(value) &&
                    value >= 0 &&
                    value <= dayNumber()
            )
        )];

        count = Object.values(inventory).reduce(
            (sum, record) => sum + record.copies,
            0
        );

        current = null;

        $("result").textContent =
            "Ready to discover.";

        lastDay = -1;

        save();
        updateStats();
        updateDaily();
        renderPage();

        alert(
            "Collection imported successfully.\n" +
            unavailable +
            " objects are currently unavailable " +
            "in the live catalogue but remain saved."
        );

    } catch (error) {
        alert(
            "Import failed: " + error.message
        );
    } finally {
        event.target.value = "";
    }
};

// OPTIONAL IMAGE CATALOGUE

async function loadImages() {
    try {
        const response = await fetch(
            "images.json"
        );

        if (response.ok) {
            const data = await response.json();

            if (
                data &&
                typeof data === "object" &&
                !Array.isArray(data)
            ) {
                images = data;
            }
        }
    } catch {
        images = {};
    }
}

// INITIALIZATION

async function init() {
    $("status").classList.add("loading");

    $("discover").disabled = true;
    $("claim-daily").disabled = true;
    $("import-data").disabled = true;

    navigate(
        location.hash.slice(1) || "overview"
    );

    for (const id of [
        "search-rarity",
        "inventory-rarity"
    ]) {
        for (const rarity of RARITIES) {
            const option = el(
                "option",
                rarity
            );

            option.value = rarity;

            $(id).append(option);
        }
    }

    try {
        // LOAD LIVE KEEPTRACK CATALOGUE
        // NO LOCAL SATELLITES.JSON REQUEST

        await fetchCatalogue();

        // CACHE SEARCH DATA

        for (const sat of objects) {
            const id = idOf(sat);

            metadata.set(sat, {
                id,
                year: yearOf(sat),
                rarity: rarityOf(sat),

                search: [
                    sat.name,
                    sat.altName,
                    sat.country,
                    sat.purpose,
                    id,
                    formatId(id)
                ]
                    .filter(Boolean)
                    .join(" ")
                    .toLowerCase()
            });
        }

        ownedCache = null;
        rarityCache = null;
        statisticsReady = false;

        catalogueReady = true;

        $("import-data").disabled = false;
        $("discover").disabled = false;

        $("status").classList.remove("loading");

        $("connection").textContent =
            "KeepTrack API connected";

        $("status").textContent =
            `${objects.length.toLocaleString()} ` +
            "objects loaded from KeepTrack API";

        chart(
            $("rarity-legend"),
            rarityCounts(),
            true
        );

        updateStats();
        updateDaily();
        renderPage();

        setInterval(
            updateDaily,
            1000
        );

        // LOAD OPTIONAL IMAGES WITHOUT BLOCKING
        // THE MAIN CATALOGUE

        loadImages().then(() => {
            if (daily) {
                $("daily-object").replaceChildren(
                    makeCard(daily)
                );

                $("overview-daily").replaceChildren(
                    makeCard(daily)
                );
            }

            renderPage();
        });

    } catch (error) {
        catalogueReady = false;

        $("status").classList.remove("loading");

        $("connection").textContent =
            "API unavailable";

        $("status").textContent =
            "Unable to load KeepTrack API: " +
            error.message;

        $("daily-object").textContent =
            "Catalogue unavailable.";

        $("result").textContent =
            "Unable to retrieve satellite data.";

        $("discover").disabled = true;
        $("claim-daily").disabled = true;

        console.error(
            "SatSearch API error:",
            error
        );
    }
}

init();
