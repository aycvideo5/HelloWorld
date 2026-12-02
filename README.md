
#  SatSearch

**Discover, explore and understand the objects above us.**

SatSearch is a free, non-commercial space exploration platform
powered by real satellite data from KeepTrack.

Explore thousands of space objects, discover interesting spacecraft,
learn about their missions and build your own orbital collection.

[Explore SatSearch](https://aycvideo5.github.io/HelloWorld/)

---

## About

SatSearch aims to make space exploration accessible, informative
and enjoyable through a modern, beginner-friendly interface.

The project combines a satellite encyclopedia, discovery tools,
catalogue statistics and optional collectible features.

## Features

- **Satellite Roulette** — Discover random objects from the catalogue.
- **Space Object of the Day** — Explore a different object every day.
- **Explorer** — Search by name, NORAD ID, country or launch year.
- **Statistics** — Explore catalogue distributions and spaceflight data.
- **Inventory** — Keep track of your discovered objects.
- **Rarity System** — Discover historically significant spacecraft.
- **Favourites** — Save interesting space objects.
- **Discovery History** — Revisit previous discoveries.
- **Achievements** — Unlock exploration milestones.
- **Collection Backups** — Export and import your saved data.
- **Responsive Interface** — Designed for desktop and mobile.

## Technology

- HTML5
- CSS3
- JavaScript
- Python
- JSON
- GitHub Pages
- GitHub Actions
- KeepTrack V4 API

SatSearch runs without additional frontend frameworks.
Personal discoveries and preferences are stored locally
in the user's browser.

## Development Status

**Current version: V0.4 — Mission Control**

SatSearch is currently in active development.

The website currently uses a downloaded KeepTrack catalogue
snapshot. Automatic API integration is under development.

## Roadmap

### Completed

- [x] Initial website
- [x] Real satellite catalogue
- [x] Satellite Roulette
- [x] Space Object of the Day
- [x] Modern responsive interface
- [x] Sidebar navigation
- [x] Satellite Explorer
- [x] Catalogue statistics
- [x] Inventory and rarity system
- [x] Favourites and discovery history

### Planned

- [ ] Automatic KeepTrack API integration
- [ ] Improved satellite information
- [ ] Real spacecraft photographs
- [ ] Advanced discovery modes
- [ ] Satellite comparison
- [ ] Launch Centre
- [ ] Space News
- [ ] Space History
- [ ] Rocket Encyclopedia
- [ ] Interactive orbital visualization
- [ ] Satellite tracking
- [ ] Performance improvements
- [ ] Public V1.0 release

## Running Locally

Clone the repository:

```bash
git clone https://github.com/aycvideo5/HelloWorld.git
cd HelloWorld
```

Start a local development server:

```bash
python -m http.server 8000
```

Open http://localhost:8000 in your browser.

A valid satellites.json catalogue is required.

## Data Source

Satellite data is provided by KeepTrack.

- Website: https://keeptrack.space
- API: https://api.keeptrack.space/v4/docs
- Data license: CC BY-NC 4.0

SatSearch is an independent project and is not officially
affiliated with KeepTrack.

Rarity classifications are custom collectible categories,
not official scientific classifications.

## Contributing

Suggestions, feature requests and bug reports are welcome.

Feel free to open an issue on GitHub.

## License

SatSearch is intended for educational and non-commercial use.

Third-party data and imagery remain subject to their
respective licenses.

---

**SatSearch — Explore beyond Earth.**
