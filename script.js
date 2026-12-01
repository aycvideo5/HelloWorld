console.log("JavaScript loaded!");
const satellites = [
    "International Space Station",
    "Hubble Space Telescope",
    "Sputnik 1",
    "Landsat 9",
    "Terra",
    "Aqua"
];

const button = document.getElementById("roulette");
const result = document.getElementById("result");

// Satellite Roulette
button.addEventListener("click", function() {
    const random = Math.floor(Math.random() * satellites.length);
    result.textContent = satellites[random];
});