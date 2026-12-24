# MetroGlass NYC — 3D MTA Bus Tracker & SIRI Telemetry Command Hub

MetroGlass NYC is a real-time 3D spatial transit command hub and fleet telemetry dashboard for New York City's MTA Bus network across Queens, Brooklyn, Manhattan, the Bronx, and Staten Island. It pairs live **MTA BusTime SIRI v2.0** vehicle & stop telemetry with a **60fps Three.js / WebGL 3D Cityscape Engine** featuring custom GLSL glass shaders, a futuristic **LiDAR granulated point-cloud matrix**, and a synchronized **2D Google Maps Vector Canvas**.

---

## Key Features

### 1. Dual Spatial Rendering Engines (`3D Map` & `2D Map`)
- **3D Cityscape Engine (Three.js + Custom GLSL Shaders)**:
  - **45% Translucent Architectural Glass Buildings**: Custom vertex and fragment shaders (`GLASS_BUILDING_VERTEX_SHADER` & `GLASS_BUILDING_FRAGMENT_SHADER`) with Fresnel rim lighting, procedural window grids, and dynamic vertical distance attenuation so street-level buses remain visible through skyscrapers.
  - **Futuristic LiDAR Granulated Point-Cloud Matrix**: Custom `GRANULATED_POINT_FRAGMENT_SHADER` rendering animated holographic data particles across building facades, rooftop crowns, borough coastlines, elevated bridge spans, and a 6,500+ node ground scanning lattice.
  - **Strict Landmass Footprint Verification**: Multi-point ray-casting (`isBuildingFootprintOnLand`) against 5-borough polygon plates and East River / Hudson River exclusion channels guarantees zero buildings spawn in water while keeping iconic islands (Roosevelt Island, Ellis Island, Liberty Island) intact.
  - **Interactive 3D Orbit, Pan & Street-Level Presets**: Smoothly transition between City Overview, Street Level, Top-Down Radar, and Queens/Brooklyn Bridge Flyovers, or lock the camera onto any moving bus.
  - **Automatic 2D Hardware Fallback**: Gracefully degrades to a 60fps HTML5 2D isometric canvas if WebGL is unavailable on the client device.
- **2D Vector Street Map (`@vis.gl/react-google-maps`)**:
  - Street-snapped multi-segment route polylines for accurate geometry along complex corridors (including **B62**, **B24**, and **Q59** across the Kosciuszko Bridge, Williamsburg Bridge, Greenpoint Ave Bridge, and Queens Boulevard).
  - Live directional vehicle badges with bearing arrows, occupancy status rings, and one-click route inspection.
  - Integrated `WebGLOverlayView` for 3D building extrusions directly inside the Google Maps vector viewport.

### 2. Real-Time SIRI v2.0 Telemetry & Directional Analytics
- **10-Second Live Polling**: Powered by `SWR` with automatic fallback to realistic physics-based simulation along verified street corridors when an MTA API key is not configured.
- **Bi-Directional Fleet Breakdown (`DIR 0` vs `DIR 1`)**:
  - Live per-route and per-direction bus counters showing exact vehicle distribution for each terminal destination.
  - Interactive direction filter chips (`ALL WAYS`, `DIR 0`, `DIR 1`) in both the left command sidebar and top telemetry bar.
- **Passenger Occupancy Load Filtering**:
  - Filter active vehicles by real-time crowding levels (`LOW / SEATS AVAILABLE`, `MODERATE / STANDING`, `HIGH / CROWDED`, `FULL`).
- **Bus Journey Inspector & Stop-Level ETAs**:
  - Click any bus in 3D or 2D to inspect live speed, heading, next-stop countdowns, passenger load percentage, and operator depot assignment.

### 3. Multi-Borough MTA Depot Command Hub
- Pre-configured telemetry profiles for major MTA Bus divisions and depots, including:
  - **Grand Avenue Depot (Maspeth, Queens)** — Featured Queens Division Hub (`B24`, `B62`, `Q59`, `Q58`, `Q39`, `B57`, `B15`, `B48`, `B60`)
  - **Casey Stengel Depot (Flushing, Queens)**
  - **Jamaica & Queens Village Depots (Queens)**
  - **Flatbush, East New York, Fresh Pond & Ulmer Park Depots (Brooklyn)**
  - **Michael J. Quill & Mother Clara Hale Depots (Manhattan)**
- **Route Schedule & Timetable Drawer**: Inspect weekday/weekend service frequencies, first/last bus times, and complete stop sequences.
- **GPS "Find Nearest Bus" Radar**: Locates the closest active MTA buses and stops relative to your current coordinates.

### 4. Cloud Persistence & Sponsored Depot Halo Monetization
- **Firebase Auth & Cloud Firestore**: Save favorite routes, custom commuter alerts, and user preferences across sessions.
- **Self-Serve Sponsored Depot Halo Manager**: Local businesses near transit hubs can create geo-fenced 3D halo pins with live impression/click tracking.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend Framework** | React 19, TypeScript, Vite 8 |
| **Styling** | Tailwind CSS v4, Lucide React Icons |
| **3D Engine & Shaders** | Three.js (`v0.183`), Custom GLSL Vertex/Fragment Shaders |
| **2D Vector Mapping** | `@vis.gl/react-google-maps`, Google Maps JavaScript API (`WebGLOverlayView`) |
| **Data Fetching** | SWR (`swr` 10-second real-time revalidation) |
| **Backend API Proxy** | Express (`server.ts`) proxying MTA BusTime SIRI v2.0 & OneBusAway REST APIs |
| **Database & Auth** | Firebase Authentication, Cloud Firestore |

---

## Project Structure

```text
├── server.ts                              # Express server & MTA SIRI v2.0 / OBA API proxy routes
├── src/
│   ├── App.tsx                            # Main application layout, view switcher, and state orchestration
│   ├── components/
│   │   ├── map/
│   │   │   ├── NYC3DCityscapeCanvas.tsx   # Three.js 3D WebGL cityscape, LiDAR point clouds & 2D fallback
│   │   │   ├── MetroGlassMapCanvas.tsx    # Google Maps 2D vector canvas & WebGLOverlayView integration
│   │   │   ├── BusJourneyInspector.tsx    # Selected vehicle live telemetry & stop countdown drawer
│   │   │   ├── RouteScheduleModal.tsx     # Full route timetable & directional stop sequence modal
│   │   │   └── NearbyBusFinderModal.tsx   # Geolocation radar for nearest active buses
│   │   ├── ads/
│   │   │   └── SponsoredAdManagerModal.tsx# Self-serve geo-fenced 3D halo campaign manager
│   │   └── alerts/
│   │       └── CommuterAlertsModal.tsx    # Saved route alerts & service advisories
│   ├── data/
│   │   ├── nycMtaCache.ts                 # Verified street-snapped polylines, depots, stops & 3D buildings
│   │   └── nycLandmassCache.ts            # 5-borough polygon coordinates & ray-cast land/water boundary tests
│   ├── hooks/
│   │   └── useMtaVehicleMonitoring.ts     # 10s SWR polling hook with physics-based fallback engine
│   ├── lib/
│   │   ├── webglBuildingOverlay.ts        # Custom GLSL shaders for glass buildings & granulated LiDAR points
│   │   └── siriParser.ts                  # Normalizes MTA SIRI v2.0 JSON payloads into typed bus records
│   └── types/
│       └── mta.ts                         # TypeScript interfaces for SIRI telemetry, routes, depots & ads
├── firebase-blueprint.json                # Firestore data schema definition
└── firestore.rules                        # Firestore security rules
```

---

## Getting Started

### Prerequisites
- **Node.js** 20+ and **npm**

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and populate any optional API keys:

```bash
cp .env.example .env
```

| Variable | Description | Required? |
| :--- | :--- | :--- |
| `MTA_API_KEY` | Official MTA BusTime Developer API key for live SIRI v2.0 feeds (`https://bustime.mta.info/`). | Optional (Falls back to live corridor simulation if omitted) |
| `VITE_GOOGLE_MAPS_API_KEY` | Google Maps JavaScript API key for the 2D Vector Map view. | Optional (Built-in demo key provided for prototyping) |
| `VITE_GOOGLE_MAPS_MAP_ID` | Google Cloud Map ID with Vector Map & Tilt/Rotation enabled for `WebGLOverlayView`. | Optional (Defaults to `DEMO_MAP_ID`) |

### 3. Run the Application

**Start the Vite development server (Port 3000):**
```bash
npm run dev
```

**Start the full-stack Express + Vite server (with `/api/mta/*` proxy routes):**
```bash
npm run dev:server
```

### 4. Typecheck & Build for Production
```bash
# Run TypeScript compiler verification
npm run lint

# Build production bundle into /dist
npm run build
```

---

## Docker & Private Server Deployment

The project includes a multi-stage `Dockerfile` (`node:22-alpine`), `.dockerignore`, and `docker-compose.yml` for self-hosting on any private Linux server or VPS.

### 1. Deploy with Docker Compose (Recommended)

```bash
# Optional: create a .env file with your API keys before building
cp .env.example .env

# Build and start the container in detached mode on port 3000
docker compose up -d --build

# View real-time server & SIRI proxy logs
docker compose logs -f metroglass-nyc
```

To expose the service on a custom host port (e.g., `8080`), set `HOST_PORT`:
```bash
HOST_PORT=8080 docker compose up -d --build
```

### 2. Build & Run Standalone Docker Image

```bash
# Build production image
docker build \
  --build-arg VITE_GOOGLE_MAPS_API_KEY="YOUR_GOOGLE_MAPS_KEY" \
  --build-arg VITE_GOOGLE_MAPS_MAP_ID="DEMO_MAP_ID" \
  -t metroglass-nyc:latest .

# Run container with automatic restart and live MTA SIRI API key
docker run -d \
  --name metroglass-nyc \
  --restart unless-stopped \
  -p 3000:3000 \
  -e MTA_API_KEY="YOUR_MTA_BUSTIME_KEY" \
  -e VITE_GOOGLE_MAPS_API_KEY="YOUR_GOOGLE_MAPS_KEY" \
  metroglass-nyc:latest
```

### Container Healthcheck
The container automatically monitors `/api/config/status` every 30 seconds to verify the Express server and SIRI v2.0 telemetry proxy are responsive.

