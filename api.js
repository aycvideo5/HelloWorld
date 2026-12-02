"use strict";

const API_URL = "https://api.keeptrack.space/v4/sats/brief";
const API_KEY = process.env.KEEPTRACK_API_KEY;

if (!API_KEY) {
    console.error("API key is missing.");
    process.exit(1);
}

console.log("SatSearch API integration");
console.log("Endpoint:", API_URL);
console.log("API key configured successfully.");
console.log("Node.js version:", process.version);