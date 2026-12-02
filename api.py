import requests
import getpass
import random

API_URL = "https://api.keeptrack.space/v4/sats/brief"

def fetch_catalogue(api_key):
    response = requests.get(
        API_URL,
        headers={
            "X-API-Key": api_key,
            "Accept": "application/json"
        },
        timeout=60
    )

    print("HTTP status:", response.status_code)
    response.raise_for_status()

    return response.json()


def main():
    api_key = getpass.getpass("Enter API key: ").strip()

    try:
        satellites = fetch_catalogue(api_key)

        print("Connection successful!")
        print("Objects loaded:", len(satellites))

        sat = random.choice(satellites)

        print("Name:", sat.get("name", "Unknown"))
        print("Country:", sat.get("country", "Unknown"))
        print("Purpose:", sat.get("purpose", "Unknown"))

    except requests.exceptions.RequestException as error:
        print("Connection failed:", error)


if __name__ == "__main__":
    main()