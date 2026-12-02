
let satellites = [];

const button = document.getElementById("roulette");
const result = document.getElementById("result");

button.disabled = true;
result.textContent = "Loading satellites...";

// Load satellite database
fetch("satellites.json")
    .then(response => {
        if (!response.ok) {
            throw new Error("Database not found");
        }

        return response.json();
    })
    .then(data => {
        satellites = data.filter(sat => sat.type === 1);

        if (satellites.length === 0) {
            throw new Error("No satellites found");
        }

        result.textContent = satellites.length + " satellites loaded!";
        button.disabled = false;

        showDailyObject();
    })
    .catch(error => {
        result.textContent = "Failed to load satellite data.";
        console.error(error);
    });

// Satellite Roulette
button.addEventListener("click", function() {
    const random = Math.floor(Math.random() * satellites.length);
    const sat = satellites[random];

    result.innerText = `
Name: ${sat.name}
Country: ${sat.country || "Unknown"}
Launch date: ${sat.launchDate?.split("T")[0] || "Unknown"}
Purpose: ${sat.purpose || "Unknown"}
    `;
});

// Space Object of the Day
function showDailyObject() {
    const day = Math.floor(Date.now() / 86400000);
    const index = day % satellites.length;
    const sat = satellites[index];

    document.getElementById("daily-object").innerText = `
Name: ${sat.name}
Country: ${sat.country || "Unknown"}
Launch date: ${sat.launchDate?.split("T")[0] || "Unknown"}
Purpose: ${sat.purpose || "Unknown"}
    `;
}
