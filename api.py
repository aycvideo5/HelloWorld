
import urllib.request
import urllib.error
import json
import random
import getpass

api_key = getpass.getpass("Enter API key: ").strip()

if not api_key:
    print("Error: No API key entered!")
    exit()

print("API key length:", len(api_key))

url = "https://api.keeptrack.space/v4/sats/brief"

request = urllib.request.Request(
    url,
    headers={
        "X-API-Key": api_key,
        "Accept": "application/json"
    }
)

try:
    with urllib.request.urlopen(request, timeout=60) as response:
        satellites = json.load(response)

    print("Connection successful!")
    print("Objects loaded:", len(satellites))

    satellite = random.choice(satellites)

    print("Name:", satellite.get("name", "Unknown"))
    print("Country:", satellite.get("country", "Unknown"))
    print("Purpose:", satellite.get("purpose", "Unknown"))

except urllib.error.HTTPError as error:
    print("HTTP Error:", error.code)
    print("Server response:")
    print(error.read().decode("utf-8", errors="replace"))
