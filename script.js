
"use strict";

// Get HTML elements

const $ = id => document.getElementById(id);

const types = {
    1: "Satellite",
    2: "Rocket body",
    3: "Debris"
};

let objects = [];
let byId = new Map();
let current = null;
let daily = null;
let lastDay = -1;
let images = {};

// Browser storage

function load(key, fallback) {
    try {
        return JSON.parse(
            localStorage.getItem("satsearch." + key)
        ) ?? fallback;
    } catch {
        return fallback;
    }
}

let history = load("history", []);
let favorites = load("favorites", []);
let seen = load("seen", []);
let count = load("count", 0);

if (!Array.isArray(history)) history = [];
if (!Array.isArray(favorites)) favorites = [];
if (!Array.isArray(seen)) seen = [];
if (!Number.isFinite(count)) count = 0;

const unique = new Set(seen);

function persist() {
    try {
        const data = {
            history,
            favorites,
            seen: [...unique],
            count
        };

        for (const [key, value] of Object.entries(data)) {
            localStorage.setItem(
                "satsearch." + key,
                JSON.stringify(value)
            );
        }

    } catch {
        $("status").textContent =
            "Browser storage unavailable.";
    }
}

// Create HTML elements safely

function el(tag, text, cls) {
    const element = document.createElement(tag);

    if (text != null) {
        element.textContent = text;
    }

    if (cls) {
        element.className = cls;
    }

    return element;
}

// Extract NORAD ID from TLE

function idOf(sat) {
    if (typeof sat.tle1 === "string") {
        return sat.tle1.slice(2, 7).trim();
    }

    return String(sat.noradId ?? sat.name);
}

// Calculate satellite age

function age(date) {
    if (!date) return "Unknown";

    const launch = new Date(date);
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

    if (years === 0) {
        return "Less than 1 year";
    }

    return `${years} year${years === 1 ? "" : "s"}`;
}

// Display satellite information

function render(target, sat) {
    target.replaceChildren();

    if (!sat) {
        target.textContent = "No object selected.";
        return;
    }

    const id = idOf(sat);
    const image = images[id];

    // Satellite image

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
            img.replaceWith(
                el("div", "◎", "placeholder")
            );
        };

        target.append(img);

        if (image.credit) {
            target.append(el("small", image.credit));
        }

        if (
            typeof image.source === "string" &&
            image.source.startsWith("https://")
        ) {
            const link = el("a", " Image source");

            link.href = image.source;
            link.target = "_blank";
            link.rel = "noopener noreferrer";

            target.append(link);
        }

    } else {
        target.append(
            el("div", "◎", "placeholder")
        );
    }

    // Satellite name and type

    target.append(
        el("small", types[sat.type] || "Other / unknown"),
        el("h3", sat.name || "Unnamed object")
    );

    if (sat.altName && sat.altName !== sat.name) {
        target.append(el("p", sat.altName));
    }

    // Detailed information

    const details = {
        "NORAD ID": id || "Unknown",
        "Country": sat.country,
        "Launch date": sat.launchDate?.split("T")[0],
        "Age": age(sat.launchDate),
        "Purpose": sat.purpose,
        "Bus": sat.bus,
        "Payload": sat.payload,
        "Source": sat.source
    };

    const dl = el("dl");

    for (const [key, value] of Object.entries(details)) {
        const group = el("div");

        group.append(
            el("dt", key),
            el("dd", value || "Unknown")
        );

        dl.append(group);
    }

    target.append(dl);

    // Favourite button

    const favoriteButton = el(
        "button",
        favorites.includes(id)
            ? "★ Saved — remove"
            : "☆ Save to favourites",
        "secondary"
    );

    favoriteButton.onclick = () => {

        if (favorites.includes(id)) {
            favorites = favorites.filter(x => x !== id);
        } else {
            favorites = [id, ...favorites];
        }

        persist();
        update();
    };

    target.append(favoriteButton);
}

// Display history and favourites

function list(target, ids, remove) {
    target.replaceChildren();

    if (!ids.length) {
        target.append(el("p", "Nothing here yet."));
        return;
    }

    for (const id of ids) {

        const sat = byId.get(id);

        if (!sat) continue;

        const row = el("div", null, "entry");

        row.append(
            el("span", `${sat.name} · ${id}`)
        );

        const viewButton = el(
            "button",
            "View",
            "secondary"
        );

        viewButton.onclick = () => {
            current = sat;

            render($("result"), sat);

            $("result").scrollIntoView({
                block: "nearest"
            });
        };

        row.append(viewButton);

        if (remove) {

            const removeButton = el(
                "button",
                "Remove",
                "secondary"
            );

            removeButton.onclick = () => {
                favorites = favorites.filter(x => x !== id);

                persist();
                update();
            };

            row.append(removeButton);
        }

        target.append(row);
    }
}

// Update statistics

function update() {
    $("count").textContent =
        count.toLocaleString();

    $("unique").textContent =
        unique.size.toLocaleString();

    $("saved").textContent =
        favorites.length.toLocaleString();

    list($("history"), history, false);
    list($("favorites"), favorites, true);

    if (current) {
        render($("result"), current);
    }

    if (daily) {
        render($("daily-object"), daily);
    }
}

// Space Object of the Day

function tick() {

    const now = Date.now();

    const day = Math.floor(now / 86400000);

    const remaining = Math.ceil(
        ((day + 1) * 86400000 - now) / 1000
    );

    const hours = Math.floor(remaining / 3600);

    const minutes = Math.floor(
        remaining % 3600 / 60
    );

    $("countdown").textContent =
        `Next in ${hours}h ${minutes}m`;

    if (objects.length && day !== lastDay) {

        lastDay = day;

        const index =
            (Math.imul(day, 2654435761) >>> 0)
            % objects.length;

        daily = objects[index];

        render($("daily-object"), daily);
    }
}

// Object filtering

function pool() {

    const filter = $("filter").value;

    return objects.filter(sat => {

        if (filter === "all") {
            return true;
        }

        if (filter === "other") {
            return !types[sat.type];
        }

        return String(sat.type) === filter;
    });
}

function filterChanged() {

    const matches = pool();

    $("roulette").disabled = !matches.length;

    if (!current) {

        $("result").textContent =
            `${matches.length.toLocaleString()} matching objects. Ready to discover.`;
    }
}

$("filter").onchange = filterChanged;

// Satellite Roulette

$("roulette").onclick = () => {

    const matches = pool();

    if (!matches.length) return;

    let choices = matches;

    // Avoid discovering the same object twice in a row

    if (matches.length > 1 && current) {
        choices = matches.filter(
            sat => idOf(sat) !== idOf(current)
        );
    }

    if (!choices.length) {
        choices = matches;
    }

    const random = Math.floor(
        Math.random() * choices.length
    );

    current = choices[random];

    const id = idOf(current);

    count++;

    unique.add(id);

    history = [
        id,
        ...history.filter(x => x !== id)
    ].slice(0, 30);

    persist();
    update();
};

// Load database

async function init() {

    try {

        const response = await fetch("satellites.json");

        if (!response.ok) {
            throw new Error(
                `Catalogue HTTP ${response.status}`
            );
        }

        const data = await response.json();

        if (!Array.isArray(data)) {
            throw new Error("Expected a JSON array");
        }

        // Remove duplicate objects

        for (const sat of data) {
            if (sat && sat.name && idOf(sat)) {
                byId.set(idOf(sat), sat);
            }
        }

        objects = [...byId.values()].sort(
            (a, b) => idOf(a).localeCompare(idOf(b), "en")
        );

        if (!objects.length) {
            throw new Error("Empty catalogue");
        }

        // Load optional image database

        try {

            const imageResponse = await fetch("images.json");

            if (imageResponse.ok) {
                images = await imageResponse.json() || {};
            }

        } catch {
            images = {};
        }

        $("total").textContent =
            objects.length.toLocaleString();

        $("status").textContent =
            "Catalogue ready · Data snapshot";

        tick();
        update();
        filterChanged();

        setInterval(tick, 1000);

    } catch (error) {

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
