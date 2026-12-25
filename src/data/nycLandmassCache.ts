import type { LatLngPoint } from '../types/transit.ts';

export interface BoroughLandmass {
  id: string;
  name: string;
  borough: 'Queens' | 'Brooklyn' | 'Manhattan' | 'Staten Island' | 'Bronx';
  colorHex: string;
  edgeColorHex: string;
  surfaceElevation: number; // scene meters
  polygon: LatLngPoint[];
  innerWaterHoles?: LatLngPoint[][];
}

export interface NycBridge3D {
  id: string;
  name: string;
  connects: string;
  type: 'suspension' | 'cable-stayed' | 'truss' | 'cantilever' | 'bascule';
  colorHex: string;
  deckElevation: number; // scene meters
  towerHeight: number; // scene meters
  path: LatLngPoint[];
}

export interface NycArterial3D {
  id: string;
  name: string;
  badge: string;
  borough: 'Queens' | 'Brooklyn' | 'Manhattan' | 'Multi-Borough';
  colorHex: string;
  path: LatLngPoint[];
}

export interface NycNeighborhoodMarker {
  id: string;
  name: string;
  borough: 'Queens' | 'Brooklyn' | 'Manhattan' | 'Bronx' | 'Staten Island';
  subtitle: string;
  location: LatLngPoint;
  priority: 1 | 2; // 1 = major, 2 = secondary
}

export interface BoroughCameraPreset {
  id: string;
  label: string;
  borough: string;
  targetLat: number;
  targetLng: number;
  distance: number;
  pitch: number;
  yaw: number;
  description: string;
}

/**
 * High-fidelity geographical polygon footprints for all 5 NYC counties (boroughs):
 * Queens (Queens County), Brooklyn (Kings County), Manhattan (New York County),
 * The Bronx (Bronx County), and Staten Island (Richmond County), plus the Rockaways
 * and iconic harbor islands.
 */
export const NYC_BOROUGH_LANDMASSES: BoroughLandmass[] = [
  // ==========================================
  // 1. QUEENS COUNTY (Queens Mainland)
  // Long Island City, Astoria, Flushing, Jamaica, Maspeth, Bayside, Whitestone, JFK
  // ==========================================
  {
    id: 'landmass-queens',
    name: 'Queens County',
    borough: 'Queens',
    colorHex: '#0b1424',
    edgeColorHex: '#38bdf8',
    surfaceElevation: 0.15,
    polygon: [
      // Hunters Point South / East River & Newtown Creek mouth
      { lat: 40.7410, lng: -73.9605 },
      // Gantry Plaza State Park & Long Island City piers
      { lat: 40.7460, lng: -73.9592 },
      { lat: 40.7510, lng: -73.9560 },
      // Queensbridge Park / Queensboro (59th St) Bridge base
      { lat: 40.7565, lng: -73.9515 },
      // Rainey Park / Vernon Blvd waterfront
      { lat: 40.7640, lng: -73.9425 },
      // Socrates Sculpture Park / Hallets Cove
      { lat: 40.7700, lng: -73.9385 },
      // Hallets Point peninsula projecting into Hell Gate
      { lat: 40.7745, lng: -73.9370 },
      { lat: 40.7770, lng: -73.9340 },
      // Astoria Park / Hell Gate & RFK Triborough Bridge
      { lat: 40.7800, lng: -73.9240 },
      // Bowery Bay & Luyster Creek / Steinway
      { lat: 40.7825, lng: -73.9050 },
      // Bowery Bay East / Rikers Island Channel
      { lat: 40.7800, lng: -73.8890 },
      // LaGuardia Airport Runway 4/22 dike into Flushing Bay
      { lat: 40.7790, lng: -73.8740 },
      { lat: 40.7760, lng: -73.8680 },
      // LaGuardia Runway 13/31 finger & Flushing Bay promenade
      { lat: 40.7735, lng: -73.8610 },
      // World's Fair Marina & Flushing Bay South Shore (north of Citi Field & Casey Stengel Depot)
      { lat: 40.7615, lng: -73.8520 },
      // Flushing Creek mouth & College Point West Shore (west of College Point Depot)
      { lat: 40.7610, lng: -73.8455 },
      { lat: 40.7715, lng: -73.8545 },
      { lat: 40.7860, lng: -73.8520 },
      { lat: 40.7930, lng: -73.8480 },
      // Powell's Cove Park & Tallman Island
      { lat: 40.7960, lng: -73.8390 },
      // Malba waterfront
      { lat: 40.7940, lng: -73.8260 },
      // Whitestone Point (under Bronx-Whitestone Bridge)
      { lat: 40.8010, lng: -73.8110 },
      // Beechhurst & Little Bay Park
      { lat: 40.7940, lng: -73.7910 },
      // Fort Totten Park peninsula headland (Civil War promontory under Throgs Neck Bridge)
      { lat: 40.7955, lng: -73.7740 },
      { lat: 40.7930, lng: -73.7680 },
      // Little Bay south / Bayside Marina
      { lat: 40.7875, lng: -73.7660 },
      // Little Neck Bay West Shore (Bayside)
      { lat: 40.7750, lng: -73.7610 },
      // Douglaston peninsula / Udalls Cove Wildlife Sanctuary
      { lat: 40.7700, lng: -73.7540 },
      // Alley Pond Creek / Little Neck
      { lat: 40.7580, lng: -73.7480 },
      // Eastern County Boundary with Nassau County (Glen Oaks)
      { lat: 40.7490, lng: -73.7220 },
      // Floral Park border
      { lat: 40.7350, lng: -73.7110 },
      // Bellerose border
      { lat: 40.7200, lng: -73.7080 },
      // Queens Village / Belmont Park border
      { lat: 40.7100, lng: -73.7120 },
      // Cambria Heights / Elmont border
      { lat: 40.6960, lng: -73.7160 },
      // Laurelton / Valley Stream border
      { lat: 40.6800, lng: -73.7230 },
      // Rosedale / Brookville Park
      { lat: 40.6650, lng: -73.7290 },
      // Hook Creek boundary at Meadowmere / Jamaica Bay headwaters
      { lat: 40.6480, lng: -73.7380 },
      // JFK International Airport eastern border (Thurston Basin)
      { lat: 40.6480, lng: -73.7600 },
      // JFK Runway 13R/31L marsh (Bergen Basin)
      { lat: 40.6510, lng: -73.7950 },
      // JFK Airport West / North Conduit Ave
      { lat: 40.6580, lng: -73.8220 },
      // Hawtree Basin & Howard Beach / Shellbank Basin
      { lat: 40.6640, lng: -73.8400 },
      // Spring Creek (Queens / Brooklyn shared inland boundary)
      { lat: 40.6680, lng: -73.8490 },
      // Lindenwood / Conduit Blvd shared boundary
      { lat: 40.6750, lng: -73.8590 },
      // Ozone Park / City Line shared boundary
      { lat: 40.6860, lng: -73.8685 },
      // Highland Park / Cypress Hills border ridge
      { lat: 40.6950, lng: -73.8780 },
      // Forest Park / Highland Park boundary
      { lat: 40.7020, lng: -73.8930 },
      // Ridgewood / Wyckoff Ave shared boundary
      { lat: 40.7060, lng: -73.9050 },
      // Flushing Ave / Maspeth shared boundary (Grand Avenue Depot hub!)
      { lat: 40.7100, lng: -73.9180 },
      { lat: 40.7165, lng: -73.9255 },
      // English Kills & Newtown Creek (Queens side)
      { lat: 40.7225, lng: -73.9345 },
      // Kosciuszko Bridge Queens approach (BQE corridor)
      { lat: 40.7295, lng: -73.9465 },
      // Dutch Kills & Pulaski Bridge approach
      { lat: 40.7360, lng: -73.9525 },
    ],
    innerWaterHoles: [
      // Flushing Meadows Corona Park - Meadow Lake
      [
        { lat: 40.7360, lng: -73.8410 },
        { lat: 40.7310, lng: -73.8390 },
        { lat: 40.7260, lng: -73.8420 },
        { lat: 40.7280, lng: -73.8460 },
        { lat: 40.7340, lng: -73.8450 },
      ],
    ],
  },

  // ==========================================
  // 2. QUEENS COUNTY - ROCKAWAY PENINSULA
  // Breezy Point, Jacob Riis, Rockaway Beach, Arverne, Far Rockaway
  // ==========================================
  {
    id: 'landmass-rockaways',
    name: 'Rockaway Peninsula (Queens)',
    borough: 'Queens',
    colorHex: '#081622',
    edgeColorHex: '#06b6d4',
    surfaceElevation: 0.14,
    polygon: [
      // Far Rockaway / Atlantic Beach Bridge (Nassau border)
      { lat: 40.5950, lng: -73.7460 },
      // Bayswater / Mott Basin along Jamaica Bay
      { lat: 40.6060, lng: -73.7620 },
      // Norton Basin / Edgemere Jamaica Bay shore
      { lat: 40.6010, lng: -73.7780 },
      // Somerville / Arverne bayfront
      { lat: 40.5960, lng: -73.7950 },
      // Hammels / Beach 67th St bayfront
      { lat: 40.5910, lng: -73.8180 },
      // Beach Channel Drive / Cross Bay Veterans Memorial Bridge
      { lat: 40.5860, lng: -73.8420 },
      // Seaside / Rockaway Park bayfront
      { lat: 40.5820, lng: -73.8680 },
      // Belle Harbor bayfront
      { lat: 40.5760, lng: -73.8920 },
      // Neponsit / Marine Parkway-Gil Hodges Bridge approach
      { lat: 40.5710, lng: -73.9120 },
      // Jacob Riis Park northern shoreline
      { lat: 40.5660, lng: -73.9270 },
      // Breezy Point northern tip at Rockaway Inlet
      { lat: 40.5510, lng: -73.9390 },
      // Rockaway Point western ocean hook
      { lat: 40.5480, lng: -73.9280 },
      // Breezy Point Atlantic Ocean beachfront
      { lat: 40.5550, lng: -73.9180 },
      // Jacob Riis Park oceanfront boardwalk
      { lat: 40.5640, lng: -73.9030 },
      // Rockaway Beach Boardwalk (Beach 90th St)
      { lat: 40.5730, lng: -73.8680 },
      // Rockaway Beach Boardwalk (Beach 73rd St)
      { lat: 40.5780, lng: -73.8250 },
      // Arverne by the Sea beachfront
      { lat: 40.5840, lng: -73.7920 },
      // Edgemere oceanfront
      { lat: 40.5890, lng: -73.7680 },
      // Far Rockaway oceanfront (connecting back)
      { lat: 40.5940, lng: -73.7460 },
    ],
  },

  // ==========================================
  // 3. KINGS COUNTY (Brooklyn)
  // Greenpoint, Williamsburg, DUMBO, Red Hook, Bay Ridge, Coney Island, Flatbush
  // ==========================================
  {
    id: 'landmass-brooklyn',
    name: 'Kings County (Brooklyn)',
    borough: 'Brooklyn',
    colorHex: '#08101e',
    edgeColorHex: '#0284c7',
    surfaceElevation: 0.15,
    polygon: [
      // Greenpoint tip at Newtown Creek mouth / East River
      { lat: 40.7385, lng: -73.9580 },
      // Transmitter Park / Greenpoint waterfront
      { lat: 40.7310, lng: -73.9615 },
      // Bushwick Inlet Park & Williamsburg East River waterfront
      { lat: 40.7240, lng: -73.9660 },
      // Grand Ferry Park / North 3rd St
      { lat: 40.7165, lng: -73.9695 },
      // Domino Park / Williamsburg Bridge Brooklyn anchorage
      { lat: 40.7120, lng: -73.9725 },
      // Wallabout Channel & Brooklyn Navy Yard
      { lat: 40.7075, lng: -73.9750 },
      { lat: 40.7035, lng: -73.9800 },
      // Navy Yard west & Vinegar Hill
      { lat: 40.7040, lng: -73.9870 },
      // DUMBO / Manhattan Bridge Brooklyn anchorage
      { lat: 40.7040, lng: -73.9920 },
      // Fulton Ferry / Brooklyn Bridge Park Pier 1
      { lat: 40.7020, lng: -73.9960 },
      // Brooklyn Heights Promenade / Pier 2 & 3
      { lat: 40.6970, lng: -74.0005 },
      // Atlantic Ave / Brooklyn Bridge Park Pier 6
      { lat: 40.6900, lng: -74.0045 },
      // Buttermilk Channel (opposite Governors Island)
      { lat: 40.6860, lng: -74.0105 },
      // Atlantic Basin & Brooklyn Cruise Terminal
      { lat: 40.6810, lng: -74.0165 },
      // Louis Valentino Jr. Pier (Red Hook point)
      { lat: 40.6775, lng: -74.0215 },
      // Beard St / Fairway Market pier (Red Hook south)
      { lat: 40.6720, lng: -74.0195 },
      // Erie Basin & Gowanus Bay
      { lat: 40.6710, lng: -74.0110 },
      // Gowanus Canal mouth & 25th St Pier
      { lat: 40.6650, lng: -74.0065 },
      // Bush Terminal / Industry City waterfront
      { lat: 40.6550, lng: -74.0145 },
      // Sunset Park / Brooklyn Army Terminal
      { lat: 40.6470, lng: -74.0200 },
      // 58th St Pier / 65th St Rail Yard
      { lat: 40.6380, lng: -74.0260 },
      { lat: 40.6320, lng: -74.0320 },
      // Owl's Head Park / Bay Ridge Shore Road
      { lat: 40.6260, lng: -74.0370 },
      // Shore Road Promenade / 69th St Veterans Memorial Pier
      { lat: 40.6150, lng: -74.0415 },
      // Verrazzano-Narrows Bridge Fort Hamilton anchorage
      { lat: 40.6045, lng: -74.0385 },
      // The Narrows shoreline / 100th St
      { lat: 40.5980, lng: -74.0345 },
      // Dyker Beach Park / Poly Prep waterfront
      { lat: 40.5925, lng: -74.0250 },
      // Gravesend Bay / Calvert Vaux Park
      { lat: 40.5880, lng: -74.0150 },
      // Coney Island Creek mouth
      { lat: 40.5830, lng: -74.0150 },
      // Norton Point / Sea Gate western tip
      { lat: 40.5750, lng: -74.0170 },
      // Sea Gate southern ocean shore
      { lat: 40.5700, lng: -74.0080 },
      // Steeplechase Pier / Coney Island Beach
      { lat: 40.5715, lng: -73.9880 },
      // Luna Park & Riegelmann Boardwalk
      { lat: 40.5725, lng: -73.9780 },
      // New York Aquarium / Ocean Parkway
      { lat: 40.5735, lng: -73.9680 },
      // Brighton Beach beachfront
      { lat: 40.5745, lng: -73.9550 },
      // Manhattan Beach promenade
      { lat: 40.5755, lng: -73.9380 },
      // Kingsborough Community College tip
      { lat: 40.5765, lng: -73.9275 },
      // Sheepshead Bay ocean entrance
      { lat: 40.5795, lng: -73.9215 },
      // Plumb Beach along Belt Parkway
      { lat: 40.5840, lng: -73.9150 },
      // Gerritsen Inlet / Marine Park salt marshes
      { lat: 40.5920, lng: -73.9050 },
      // Dead Horse Bay waterfront
      { lat: 40.5880, lng: -73.8920 },
      // Floyd Bennett Field southern tip (Rockaway Inlet)
      { lat: 40.5825, lng: -73.8820 },
      // Floyd Bennett Field east (Jamaica Bay runway projections)
      { lat: 40.5940, lng: -73.8780 },
      // Mill Basin water inlet
      { lat: 40.6120, lng: -73.8950 },
      // Paerdegat Basin
      { lat: 40.6280, lng: -73.8980 },
      // Canarsie Pier / Jamaica Bay
      { lat: 40.6330, lng: -73.8880 },
      // Canarsie Beach Park
      { lat: 40.6410, lng: -73.8750 },
      // Fresh Creek Nature Preserve
      { lat: 40.6480, lng: -73.8650 },
      // Spring Creek (Queens boundary at Jamaica Bay)
      { lat: 40.6600, lng: -73.8550 },
      // Spring Creek border at Linden Blvd
      { lat: 40.6680, lng: -73.8480 },
      // Conduit Blvd / City Line (boundary with Queens)
      { lat: 40.6750, lng: -73.8580 },
      // Liberty Ave / Euclid Ave
      { lat: 40.6860, lng: -73.8680 },
      // Cypress Hills / Highland Park cemetery ridge
      { lat: 40.6950, lng: -73.8780 },
      // Highland Park reservoir (Brooklyn side)
      { lat: 40.7020, lng: -73.8930 },
      // Bushwick / Ridgewood boundary along Wyckoff Ave
      { lat: 40.7060, lng: -73.9050 },
      // Flushing Ave border
      { lat: 40.7100, lng: -73.9180 },
      // East Williamsburg / English Kills
      { lat: 40.7160, lng: -73.9260 },
      // Newtown Creek (Brooklyn side) / Grand St Bridge
      { lat: 40.7220, lng: -73.9360 },
      // Greenpoint Ave Bridge / Newtown Creek
      { lat: 40.7300, lng: -73.9480 },
      // Pulaski Bridge approach
      { lat: 40.7350, lng: -73.9540 },
    ],
  },

  // ==========================================
  // 4. NEW YORK COUNTY (Manhattan Island)
  // Battery Park, Lower East Side, Midtown, Central Park, Harlem, Inwood
  // ==========================================
  {
    id: 'landmass-manhattan',
    name: 'New York County (Manhattan)',
    borough: 'Manhattan',
    colorHex: '#070c16',
    edgeColorHex: '#818cf8',
    surfaceElevation: 0.18,
    polygon: [
      // The Battery South (Peter Minuit Plaza)
      { lat: 40.7025, lng: -74.0160 },
      // Staten Island Ferry Whitehall Terminal
      { lat: 40.7010, lng: -74.0125 },
      // Pier 11 Wall Street / East River
      { lat: 40.7045, lng: -74.0065 },
      // South Street Seaport / Pier 17
      { lat: 40.7065, lng: -74.0020 },
      // Brooklyn Bridge Manhattan anchorage
      { lat: 40.7100, lng: -73.9960 },
      // Manhattan Bridge Manhattan anchorage
      { lat: 40.7125, lng: -73.9920 },
      // Pier 36 / Two Bridges
      { lat: 40.7140, lng: -73.9850 },
      // Corlears Hook (distinctive eastern bend of the East River!)
      { lat: 40.7125, lng: -73.9740 },
      // Williamsburg Bridge Manhattan anchorage
      { lat: 40.7185, lng: -73.9725 },
      // East River Park waterfront
      { lat: 40.7250, lng: -73.9710 },
      // Stuyvesant Cove / Con Ed waterside (14th-20th St)
      { lat: 40.7280, lng: -73.9715 },
      // East 23rd St Marina
      { lat: 40.7355, lng: -73.9725 },
      // Bellevue / NYU Langone Medical waterfront (34th St)
      { lat: 40.7420, lng: -73.9710 },
      // United Nations Plaza / FDR Drive (42nd-48th St)
      { lat: 40.7485, lng: -73.9670 },
      // Sutton Place & Queensboro Bridge Manhattan base (59th St)
      { lat: 40.7570, lng: -73.9575 },
      // Rockefeller University waterfront
      { lat: 40.7635, lng: -73.9530 },
      // Upper East Side / 79th St
      { lat: 40.7710, lng: -73.9465 },
      // Carl Schurz Park & Gracie Mansion (88th St at Hell Gate)
      { lat: 40.7765, lng: -73.9420 },
      // 96th St / East Harlem waterfront
      { lat: 40.7850, lng: -73.9370 },
      // Thomas Jefferson Park / 112th St
      { lat: 40.7925, lng: -73.9335 },
      // Willis Ave Bridge approach / 125th St
      { lat: 40.8030, lng: -73.9300 },
      // Third Ave Bridge / 128th St
      { lat: 40.8080, lng: -73.9315 },
      // Madison Ave Bridge / 138th St
      { lat: 40.8140, lng: -73.9325 },
      // 145th St Bridge
      { lat: 40.8205, lng: -73.9345 },
      // Macombs Dam Bridge / 155th St (opposite Yankee Stadium)
      { lat: 40.8290, lng: -73.9340 },
      // High Bridge historic aqueduct & tower
      { lat: 40.8415, lng: -73.9315 },
      // Alexander Hamilton Bridge / Washington Bridge (I-95)
      { lat: 40.8465, lng: -73.9305 },
      // Highbridge Park Harlem River bluffs
      { lat: 40.8540, lng: -73.9260 },
      // Sherman Creek / 10th Ave / 207th St
      { lat: 40.8640, lng: -73.9195 },
      // Baker Athletics Complex (Columbia) / 218th St
      { lat: 40.8725, lng: -73.9175 },
      // Spuyten Duyvil Creek northern waterway (Marble Hill border)
      { lat: 40.8770, lng: -73.9215 },
      { lat: 40.8785, lng: -73.9260 },
      // Inwood Hill Park northern promontory
      { lat: 40.8760, lng: -73.9310 },
      // Inwood Hill Park Hudson River bluff
      { lat: 40.8710, lng: -73.9345 },
      // Dyckman Marina / Fort Tryon North
      { lat: 40.8635, lng: -73.9340 },
      // Fort Tryon Park & The Cloisters bluffs
      { lat: 40.8560, lng: -73.9385 },
      // Little Red Lighthouse under George Washington Bridge
      { lat: 40.8505, lng: -73.9435 },
      // Fort Washington Park / 165th St
      { lat: 40.8380, lng: -73.9520 },
      // Riverbank State Park / 145th St
      { lat: 40.8270, lng: -73.9580 },
      // General Grant National Memorial / 125th St
      { lat: 40.8165, lng: -73.9635 },
      // Columbia University / 110th St
      { lat: 40.8055, lng: -73.9685 },
      // Riverside Park / 96th St
      { lat: 40.7960, lng: -73.9755 },
      // 79th St Boat Basin
      { lat: 40.7865, lng: -73.9855 },
      // Riverside South / Trump Place (68th St)
      { lat: 40.7770, lng: -73.9925 },
      // Pier 96 / 57th St
      { lat: 40.7705, lng: -73.9980 },
      // Intrepid Sea, Air & Space Museum / Pier 86 (46th St)
      { lat: 40.7645, lng: -74.0030 },
      // Hudson Yards / High Line / Pier 76 (34th St)
      { lat: 40.7565, lng: -74.0085 },
      // Chelsea Piers / 20th St
      { lat: 40.7475, lng: -74.0115 },
      // Meatpacking District / Little Island Pier 55 (14th St)
      { lat: 40.7415, lng: -74.0130 },
      // West Village waterfront / Pier 40 (Houston St)
      { lat: 40.7290, lng: -74.0140 },
      // Tribeca waterfront / Pier 25
      { lat: 40.7190, lng: -74.0155 },
      // Battery Park City / North Cove Marina
      { lat: 40.7145, lng: -74.0175 },
      // Battery Park City / South Cove Marina
      { lat: 40.7070, lng: -74.0185 },
    ],
    innerWaterHoles: [
      // Central Park - Jacqueline Kennedy Onassis Reservoir
      [
        { lat: 40.7865, lng: -73.9630 },
        { lat: 40.7845, lng: -73.9605 },
        { lat: 40.7815, lng: -73.9625 },
        { lat: 40.7825, lng: -73.9675 },
        { lat: 40.7855, lng: -73.9665 },
      ],
    ],
  },

  // ==========================================
  // 5. BRONX COUNTY (The Bronx)
  // South Bronx, Yankee Stadium, Pelham Bay, Riverdale, Throggs Neck, Hunts Point
  // ==========================================
  {
    id: 'landmass-bronx',
    name: 'Bronx County (The Bronx)',
    borough: 'Bronx',
    colorHex: '#100e20',
    edgeColorHex: '#a855f7',
    surfaceElevation: 0.17,
    polygon: [
      // Port Morris waterfront / East River & Harlem River mouth
      { lat: 40.7980, lng: -73.9140 },
      // Mott Haven / Harlem River
      { lat: 40.8060, lng: -73.9290 },
      // 138th St / Third Ave Bridge
      { lat: 40.8120, lng: -73.9310 },
      // 145th St Bridge
      { lat: 40.8200, lng: -73.9320 },
      // Yankee Stadium / Macombs Dam Bridge
      { lat: 40.8280, lng: -73.9300 },
      // High Bridge East / Major Deegan Expressway
      { lat: 40.8400, lng: -73.9280 },
      // University Heights Bridge / 207th St
      { lat: 40.8600, lng: -73.9140 },
      // Kingsbridge / Marble Hill boundary
      { lat: 40.8740, lng: -73.9110 },
      // Spuyten Duyvil Creek northern shore
      { lat: 40.8790, lng: -73.9230 },
      // Spuyten Duyvil / Hudson River railroad cut
      { lat: 40.8830, lng: -73.9240 },
      // Riverdale waterfront / Wave Hill
      { lat: 40.8980, lng: -73.9180 },
      // Mount Saint Vincent / Westchester County line (Yonkers border)
      { lat: 40.9120, lng: -73.9080 },
      // North Bronx boundary across Riverdale
      { lat: 40.9130, lng: -73.8920 },
      // Van Cortlandt Park North boundary
      { lat: 40.9120, lng: -73.8780 },
      // Woodlawn Cemetery North (Mount Vernon border)
      { lat: 40.9080, lng: -73.8600 },
      // Wakefield / 241st St (Pelham border)
      { lat: 40.9040, lng: -73.8450 },
      // Eastchester / Boston Post Rd
      { lat: 40.8980, lng: -73.8280 },
      // Pelham Bay Park North / Hutchinson River
      { lat: 40.8920, lng: -73.8100 },
      // Pelham Bay Park / Long Island Sound (Pelham Manor border)
      { lat: 40.8840, lng: -73.7920 },
      // Orchard Beach crescent & Pelham Bay
      { lat: 40.8680, lng: -73.7880 },
      // Rodman's Neck / City Island Bridge approach
      { lat: 40.8520, lng: -73.7980 },
      // Eastchester Bay shoreline & Country Club
      { lat: 40.8420, lng: -73.8120 },
      // Silver Beach / Pennyfield
      { lat: 40.8320, lng: -73.8190 },
      // Throggs Neck / Fort Schuyler (Throgs Neck Bridge Bronx base & Maritime College)
      { lat: 40.8080, lng: -73.7920 },
      // Throggs Neck South along East River
      { lat: 40.8060, lng: -73.8050 },
      // Ferry Point Park (Bronx-Whitestone Bridge Bronx base)
      { lat: 40.8110, lng: -73.8340 },
      // Westchester Creek / Clason Point
      { lat: 40.8080, lng: -73.8520 },
      // Soundview Park
      { lat: 40.8110, lng: -73.8660 },
      // Bronx River mouth
      { lat: 40.8080, lng: -73.8760 },
      // Hunts Point Terminal Market peninsula
      { lat: 40.8040, lng: -73.8820 },
      // Hunts Point Riverside Park
      { lat: 40.7960, lng: -73.8790 },
      // Barretto Point Park
      { lat: 40.8010, lng: -73.8960 },
    ],
    innerWaterHoles: [
      // Jerome Park Reservoir
      [
        { lat: 40.8780, lng: -73.8970 },
        { lat: 40.8720, lng: -73.8950 },
        { lat: 40.8730, lng: -73.9010 },
        { lat: 40.8770, lng: -73.9010 },
      ],
    ],
  },

  // ==========================================
  // 6. RICHMOND COUNTY (Staten Island)
  // St. George, Verrazzano, South Beach, Great Kills, Fresh Kills, Tottenville
  // ==========================================
  {
    id: 'landmass-staten-island',
    name: 'Richmond County (Staten Island)',
    borough: 'Staten Island',
    colorHex: '#09161a',
    edgeColorHex: '#10b981',
    surfaceElevation: 0.16,
    polygon: [
      // St. George (Staten Island Ferry Terminal & Ballpark)
      { lat: 40.6440, lng: -74.0720 },
      // New Brighton / Sailors' Snug Harbor
      { lat: 40.6465, lng: -74.0950 },
      { lat: 40.6455, lng: -74.1050 },
      // Livingston waterfront
      { lat: 40.6450, lng: -74.1150 },
      // West New Brighton waterfront
      { lat: 40.6420, lng: -74.1280 },
      // Port Richmond (Bayonne Bridge approach)
      { lat: 40.6405, lng: -74.1400 },
      // Elm Park & Mariners Harbor
      { lat: 40.6380, lng: -74.1580 },
      // Arlington & Howland Hook Marine Terminal
      { lat: 40.6370, lng: -74.1750 },
      // Goethals Bridge approach / Arthur Kill
      { lat: 40.6310, lng: -74.1980 },
      // Bloomfield / Gulf Ave
      { lat: 40.6180, lng: -74.1950 },
      // Pralls Island strait
      { lat: 40.6080, lng: -74.1960 },
      // Chelsea / Fresh Kills entrance
      { lat: 40.5950, lng: -74.2000 },
      // Isle of Meadows estuary & William T. Davis Wildlife Refuge
      { lat: 40.5780, lng: -74.2080 },
      // Fresh Kills Park South / Arthur Kill
      { lat: 40.5640, lng: -74.2120 },
      // Rossville waterfront
      { lat: 40.5500, lng: -74.2180 },
      // Woodrow & Charleston / Outerbridge Crossing approach
      { lat: 40.5390, lng: -74.2280 },
      { lat: 40.5280, lng: -74.2380 },
      // Tottenville (Arthur Kill shore)
      { lat: 40.5120, lng: -74.2460 },
      // Conference House Park (Ward's Point - Southernmost tip of New York State!)
      { lat: 40.4980, lng: -74.2480 },
      // Mount Loretto Unique Area / Prince's Bay
      { lat: 40.5120, lng: -74.2100 },
      // Lemon Creek / Seguine Point
      { lat: 40.5180, lng: -74.1950 },
      // Wolfes Pond Park
      { lat: 40.5240, lng: -74.1800 },
      // Great Kills Harbor entrance
      { lat: 40.5360, lng: -74.1520 },
      // Crookes Point (distinctive curved hook of Great Kills Park peninsula!)
      { lat: 40.5480, lng: -74.1320 },
      // Oakwood Beach
      { lat: 40.5560, lng: -74.1160 },
      // New Dorp Beach
      { lat: 40.5650, lng: -74.1020 },
      // Midland Beach Boardwalk
      { lat: 40.5750, lng: -74.0880 },
      // South Beach Boardwalk & Ocean Breeze Park
      { lat: 40.5870, lng: -74.0750 },
      // Fort Wadsworth (Verrazzano-Narrows Bridge Staten Island anchorage)
      { lat: 40.6050, lng: -74.0530 },
      // Rosebank / Alice Austen House
      { lat: 40.6180, lng: -74.0680 },
      // Stapleton (historic Homeport pier)
      { lat: 40.6280, lng: -74.0720 },
      // Tompkinsville waterfront
      { lat: 40.6360, lng: -74.0740 },
    ],
  },

  // ==========================================
  // 7. KEY HARBOR ISLANDS
  // ==========================================
  // Roosevelt Island (East River between Manhattan & Queens)
  {
    id: 'landmass-roosevelt-island',
    name: 'Roosevelt Island',
    borough: 'Manhattan',
    colorHex: '#0c1628',
    edgeColorHex: '#38bdf8',
    surfaceElevation: 0.22,
    polygon: [
      { lat: 40.7500, lng: -73.9610 },
      { lat: 40.7570, lng: -73.9535 },
      { lat: 40.7690, lng: -73.9430 },
      { lat: 40.7710, lng: -73.9445 },
      { lat: 40.7610, lng: -73.9540 },
      { lat: 40.7510, lng: -73.9625 },
    ],
  },

  // Randall's & Wards Island (Triborough junction connecting Manhattan, Queens & Bronx)
  {
    id: 'landmass-randalls-wards',
    name: "Randall's & Wards Island",
    borough: 'Manhattan',
    colorHex: '#0e1422',
    edgeColorHex: '#818cf8',
    surfaceElevation: 0.20,
    polygon: [
      { lat: 40.7830, lng: -73.9270 },
      { lat: 40.7870, lng: -73.9200 },
      { lat: 40.7960, lng: -73.9170 },
      { lat: 40.8030, lng: -73.9210 },
      { lat: 40.8010, lng: -73.9290 },
      { lat: 40.7930, lng: -73.9310 },
      { lat: 40.7860, lng: -73.9320 },
    ],
  },

  // Governors Island (Upper New York Bay south of Manhattan)
  {
    id: 'landmass-governors-island',
    name: 'Governors Island',
    borough: 'Manhattan',
    colorHex: '#0d1525',
    edgeColorHex: '#a78bfa',
    surfaceElevation: 0.20,
    polygon: [
      { lat: 40.6940, lng: -74.0150 },
      { lat: 40.6920, lng: -74.0090 },
      { lat: 40.6860, lng: -74.0140 },
      { lat: 40.6870, lng: -74.0240 },
      { lat: 40.6930, lng: -74.0200 },
    ],
  },

  // Rikers Island (East River waters near LaGuardia / Bowery Bay)
  {
    id: 'landmass-rikers-island',
    name: 'Rikers Island',
    borough: 'Queens',
    colorHex: '#0f172a',
    edgeColorHex: '#94a3b8',
    surfaceElevation: 0.18,
    polygon: [
      { lat: 40.7860, lng: -73.8920 },
      { lat: 40.7920, lng: -73.8830 },
      { lat: 40.7990, lng: -73.8820 },
      { lat: 40.7980, lng: -73.8920 },
      { lat: 40.7920, lng: -73.8960 },
    ],
  },

  // City Island (Long Island Sound / Pelham Bay, Bronx)
  {
    id: 'landmass-city-island',
    name: 'City Island',
    borough: 'Bronx',
    colorHex: '#0f1525',
    edgeColorHex: '#c084fc',
    surfaceElevation: 0.20,
    polygon: [
      { lat: 40.8380, lng: -73.7840 },
      { lat: 40.8460, lng: -73.7830 },
      { lat: 40.8580, lng: -73.7870 },
      { lat: 40.8550, lng: -73.7920 },
      { lat: 40.8430, lng: -73.7890 },
    ],
  },

  // Liberty Island & Ellis Island (Upper New York Bay)
  {
    id: 'landmass-liberty-island',
    name: 'Liberty Island',
    borough: 'Manhattan',
    colorHex: '#0b1625',
    edgeColorHex: '#34d399',
    surfaceElevation: 0.22,
    polygon: [
      { lat: 40.6885, lng: -74.0450 },
      { lat: 40.6905, lng: -74.0435 },
      { lat: 40.6908, lng: -74.0460 },
      { lat: 40.6888, lng: -74.0475 },
    ],
  },
];

/**
 * 3D NYC Iconic Bridges connecting Queens, Brooklyn, and Manhattan.
 * Modeled with elevated deck curves, towers, and luminous stay cables.
 */
export const NYC_BRIDGES_3D: NycBridge3D[] = [
  // Pulaski Bridge (Greenpoint Brooklyn <-> Long Island City Queens across Newtown Creek) - Critical for B62!
  {
    id: 'bridge-pulaski',
    name: 'Pulaski Bridge',
    connects: 'Greenpoint (BK) ↔ Long Island City (QNS) [B62]',
    type: 'bascule',
    colorHex: '#38BDF8',
    deckElevation: 3.8,
    towerHeight: 9.0,
    path: [
      { lat: 40.73822, lng: -73.95290 },
      { lat: 40.73945, lng: -73.95259 },
      { lat: 40.74235, lng: -73.95162 },
    ],
  },

  // Greenpoint Avenue Bridge / J.J. Byrne Memorial Bridge (Greenpoint Brooklyn <-> Sunnyside Queens across Newtown Creek) - Critical for B24!
  {
    id: 'bridge-greenpoint-ave',
    name: 'Greenpoint Ave Bridge (J.J. Byrne)',
    connects: 'Greenpoint (BK) ↔ Sunnyside / LIC (QNS) [B24]',
    type: 'bascule',
    colorHex: '#06B6D4',
    deckElevation: 4.0,
    towerHeight: 11.0,
    path: [
      { lat: 40.7288, lng: -73.9380 },
      { lat: 40.7298, lng: -73.9348 },
      { lat: 40.7312, lng: -73.9312 },
    ],
  },

  // Kosciuszko Bridge (Greenpoint Brooklyn <-> Maspeth Queens across Newtown Creek right next to Grand Ave Depot!)
  {
    id: 'bridge-kosciuszko',
    name: 'Kosciuszko Bridge (BQE / I-278)',
    connects: 'Greenpoint (BK) ↔ Maspeth (QNS) [B24 / Grand Ave]',
    type: 'cable-stayed',
    colorHex: '#F59E0B',
    deckElevation: 5.5,
    towerHeight: 18.0,
    path: [
      { lat: 40.7240, lng: -73.9350 },
      { lat: 40.7275, lng: -73.9310 },
      { lat: 40.7310, lng: -73.9270 },
    ],
  },

  // Grand Street Bridge (East Williamsburg Brooklyn <-> Maspeth Grand Ave Depot across Newtown Creek) - Critical for Q59!
  {
    id: 'bridge-grand-st',
    name: 'Grand Street Bridge (Newtown Creek)',
    connects: 'Williamsburg (BK) ↔ Maspeth Grand Ave Depot (QNS) [Q59]',
    type: 'bascule',
    colorHex: '#6366F1',
    deckElevation: 3.6,
    towerHeight: 8.5,
    path: [
      { lat: 40.7132, lng: -73.9308 },
      { lat: 40.7145, lng: -73.9278 },
      { lat: 40.7160, lng: -73.9245 },
    ],
  },

  // Williamsburg Bridge (Washington Plaza Brooklyn <-> Lower East Side Manhattan) - Critical for B39, B24, B60, Q59!
  {
    id: 'bridge-williamsburg',
    name: 'Williamsburg Bridge',
    connects: 'Washington Plaza (BK) ↔ Lower East Side (MN) [B39]',
    type: 'suspension',
    colorHex: '#EC4899',
    deckElevation: 5.8,
    towerHeight: 22.0,
    path: [
      { lat: 40.7102, lng: -73.9628 },
      { lat: 40.7120, lng: -73.9680 },
      { lat: 40.7135, lng: -73.9725 },
      { lat: 40.7152, lng: -73.9775 },
      { lat: 40.7168, lng: -73.9838 },
    ],
  },

  // Queensboro Bridge (Long Island City Queens <-> Midtown Manhattan)
  {
    id: 'bridge-queensboro',
    name: 'Queensboro (59th St) Bridge',
    connects: 'Long Island City (QNS) ↔ Midtown East (MN)',
    type: 'cantilever',
    colorHex: '#38BDF8',
    deckElevation: 6.2,
    towerHeight: 24.0,
    path: [
      { lat: 40.7510, lng: -73.9430 },
      { lat: 40.7570, lng: -73.9540 },
      { lat: 40.7610, lng: -73.9635 },
    ],
  },

  // Brooklyn Bridge (Downtown Brooklyn <-> Lower Manhattan)
  {
    id: 'bridge-brooklyn',
    name: 'Brooklyn Bridge',
    connects: 'Downtown Brooklyn (BK) ↔ City Hall (MN)',
    type: 'suspension',
    colorHex: '#10B981',
    deckElevation: 5.2,
    towerHeight: 20.0,
    path: [
      { lat: 40.6990, lng: -73.9910 },
      { lat: 40.7060, lng: -73.9970 },
      { lat: 40.7115, lng: -74.0040 },
    ],
  },

  // Manhattan Bridge (Downtown Brooklyn <-> Chinatown Manhattan)
  {
    id: 'bridge-manhattan',
    name: 'Manhattan Bridge',
    connects: 'DUMBO (BK) ↔ Chinatown (MN)',
    type: 'suspension',
    colorHex: '#6366F1',
    deckElevation: 5.4,
    towerHeight: 21.0,
    path: [
      { lat: 40.7020, lng: -73.9870 },
      { lat: 40.7075, lng: -73.9910 },
      { lat: 40.7145, lng: -73.9960 },
    ],
  },

  // RFK / Triborough Bridge (Astoria Queens <-> Randall's Island / Manhattan / Bronx)
  {
    id: 'bridge-rfk',
    name: 'RFK Triborough Bridge',
    connects: 'Astoria (QNS) ↔ Randall’s Island (MN)',
    type: 'suspension',
    colorHex: '#0EA5E9',
    deckElevation: 6.5,
    towerHeight: 23.0,
    path: [
      { lat: 40.7760, lng: -73.9230 },
      { lat: 40.7850, lng: -73.9260 },
      { lat: 40.7930, lng: -73.9280 },
    ],
  },

  // Verrazzano-Narrows Bridge (Fort Hamilton Brooklyn <-> Fort Wadsworth Staten Island)
  {
    id: 'bridge-verrazzano',
    name: 'Verrazzano-Narrows Bridge',
    connects: 'Fort Hamilton (BK) ↔ Fort Wadsworth (SI)',
    type: 'suspension',
    colorHex: '#10B981',
    deckElevation: 7.5,
    towerHeight: 28.0,
    path: [
      { lat: 40.6050, lng: -74.0380 },
      { lat: 40.6065, lng: -74.0455 },
      { lat: 40.6050, lng: -74.0530 },
    ],
  },

  // George Washington Bridge (Washington Heights Manhattan <-> Hudson River)
  {
    id: 'bridge-gwb',
    name: 'George Washington Bridge',
    connects: 'Washington Heights (MN) ↔ Hudson River',
    type: 'suspension',
    colorHex: '#818CF8',
    deckElevation: 7.2,
    towerHeight: 26.0,
    path: [
      { lat: 40.8505, lng: -73.9435 },
      { lat: 40.8515, lng: -73.9510 },
      { lat: 40.8525, lng: -73.9585 },
    ],
  },
];

/**
 * Major 3D Arterial Highways & Expressways in Queens and Brooklyn.
 * Rendered as glowing neon ribbons over the landmass.
 */
export const NYC_MAJOR_ARTERIALS: NycArterial3D[] = [
  // Brooklyn-Queens Expressway (I-278 BQE) weaving through Brooklyn into Queens past Maspeth!
  {
    id: 'arterial-bqe',
    name: 'Brooklyn-Queens Expressway',
    badge: 'I-278 BQE',
    borough: 'Multi-Borough',
    colorHex: '#0284C7',
    path: [
      { lat: 40.6800, lng: -74.0020 },
      { lat: 40.6960, lng: -73.9920 },
      { lat: 40.7020, lng: -73.9780 },
      { lat: 40.7140, lng: -73.9520 },
      { lat: 40.7240, lng: -73.9350 }, // Kosciuszko Bridge approach
      { lat: 40.7300, lng: -73.9240 }, // Queens / Maspeth (Grand Ave Depot)
      { lat: 40.7420, lng: -73.9080 }, // Woodside
      { lat: 40.7600, lng: -73.8990 }, // Astoria
      { lat: 40.7750, lng: -73.9180 }, // RFK approach
    ],
  },

  // Long Island Expressway (I-495 LIE) traversing Queens right by Grand Avenue Depot!
  {
    id: 'arterial-lie',
    name: 'Long Island Expressway',
    badge: 'I-495 LIE',
    borough: 'Queens',
    colorHex: '#38BDF8',
    path: [
      { lat: 40.7420, lng: -73.9550 }, // Queens-Midtown Tunnel portal
      { lat: 40.7380, lng: -73.9380 }, // Sunnyside
      { lat: 40.7280, lng: -73.9200 }, // Maspeth (Grand Ave Depot access!)
      { lat: 40.7310, lng: -73.8900 }, // Elmhurst
      { lat: 40.7380, lng: -73.8600 }, // Corona / Flushing Meadows
      { lat: 40.7440, lng: -73.8200 }, // Flushing South
      { lat: 40.7500, lng: -73.7700 }, // Fresh Meadows / Bayside
    ],
  },

  // Grand Avenue Corridor (connecting Williamsburg Brooklyn through Maspeth Queens)
  {
    id: 'arterial-grand-ave',
    name: 'Grand Avenue Corridor',
    badge: 'GA TRANSIT',
    borough: 'Multi-Borough',
    colorHex: '#F59E0B',
    path: [
      { lat: 40.7110, lng: -73.9580 }, // Williamsburg
      { lat: 40.7140, lng: -73.9420 }, // East Williamsburg
      { lat: 40.7180, lng: -73.9260 }, // Newtown Creek
      { lat: 40.7210, lng: -73.9160 }, // Maspeth (Grand Avenue Depot at 48-05 Grand Ave!)
      { lat: 40.7260, lng: -73.9020 }, // Elmhurst Queens Blvd junction
    ],
  },

  // Queens Boulevard (The spine of central Queens)
  {
    id: 'arterial-queens-blvd',
    name: 'Queens Boulevard',
    badge: 'QNS BLVD',
    borough: 'Queens',
    colorHex: '#818CF8',
    path: [
      { lat: 40.7490, lng: -73.9410 }, // Queens Plaza / LIC
      { lat: 40.7430, lng: -73.9220 }, // Sunnyside
      { lat: 40.7410, lng: -73.9000 }, // Woodside
      { lat: 40.7320, lng: -73.8750 }, // Elmhurst / Queens Center
      { lat: 40.7210, lng: -73.8450 }, // Forest Hills
      { lat: 40.7100, lng: -73.8250 }, // Kew Gardens
      { lat: 40.7020, lng: -73.8050 }, // Jamaica Sutphin
    ],
  },

  // Atlantic Avenue & Flatbush Avenue (Brooklyn Core Transit Arterials)
  {
    id: 'arterial-atlantic-ave',
    name: 'Atlantic Avenue Trunk',
    badge: 'ATLANTIC',
    borough: 'Brooklyn',
    colorHex: '#10B981',
    path: [
      { lat: 40.6930, lng: -73.9990 }, // Brooklyn Waterfront
      { lat: 40.6860, lng: -73.9780 }, // Barclays Center / Atlantic Terminal
      { lat: 40.6780, lng: -73.9480 }, // Bedford-Stuyvesant
      { lat: 40.6760, lng: -73.9120 }, // Crown Heights East
      { lat: 40.6790, lng: -73.8820 }, // East New York
    ],
  },
];

/**
 * Prominent Queens and Brooklyn Neighborhood and Transit Hub Markers.
 */
export const NYC_NEIGHBORHOOD_MARKERS: NycNeighborhoodMarker[] = [
  // QUEENS NEIGHBORHOODS
  {
    id: 'hood-maspeth',
    name: 'MASPETH',
    borough: 'Queens',
    subtitle: 'Grand Avenue Depot Hub',
    location: { lat: 40.7218, lng: -73.9168 },
    priority: 1,
  },
  {
    id: 'hood-lic',
    name: 'LONG ISLAND CITY',
    borough: 'Queens',
    subtitle: 'Queens Plaza • Skyline Tower',
    location: { lat: 40.7485, lng: -73.9442 },
    priority: 1,
  },
  {
    id: 'hood-flushing',
    name: 'FLUSHING',
    borough: 'Queens',
    subtitle: 'Main St Hub • Citi Field',
    location: { lat: 40.7585, lng: -73.8300 },
    priority: 1,
  },
  {
    id: 'hood-jamaica',
    name: 'JAMAICA',
    borough: 'Queens',
    subtitle: 'LIRR • AirTrain Terminal',
    location: { lat: 40.7020, lng: -73.8010 },
    priority: 1,
  },
  {
    id: 'hood-astoria',
    name: 'ASTORIA',
    borough: 'Queens',
    subtitle: 'Ditmars • Kaufman Studios',
    location: { lat: 40.7680, lng: -73.9240 },
    priority: 2,
  },
  {
    id: 'hood-sunnyside',
    name: 'SUNNYSIDE',
    borough: 'Queens',
    subtitle: 'Greenpoint Ave & 43rd St • B24 / Q32',
    location: { lat: 40.7410, lng: -73.9215 },
    priority: 2,
  },
  {
    id: 'hood-ridgewood',
    name: 'RIDGEWOOD',
    borough: 'Queens',
    subtitle: 'Fresh Pond • GA Depot Border',
    location: { lat: 40.7060, lng: -73.9020 },
    priority: 2,
  },
  {
    id: 'hood-glendale',
    name: 'GLENDALE / ATLAS PARK',
    borough: 'Queens',
    subtitle: '81st St • 78th Ave • 80th St • Q29 South Terminal',
    location: { lat: 40.70305, lng: -73.86725 },
    priority: 1,
  },
  {
    id: 'hood-middle-village',
    name: 'MIDDLE VILLAGE',
    borough: 'Queens',
    subtitle: 'Dry Harbor Rd • Juniper Valley Park • Q29',
    location: { lat: 40.72048, lng: -73.87359 },
    priority: 2,
  },
  {
    id: 'hood-jackson-heights',
    name: 'JACKSON HEIGHTS',
    borough: 'Queens',
    subtitle: '82nd St & Roosevelt Ave • Q29 / 7 Subway Hub',
    location: { lat: 40.74805, lng: -73.88401 },
    priority: 1,
  },

  // BROOKLYN NEIGHBORHOODS
  {
    id: 'hood-dt-bklyn',
    name: 'DOWNTOWN BROOKLYN',
    borough: 'Brooklyn',
    subtitle: 'The Brooklyn Tower • MetroTech',
    location: { lat: 40.6920, lng: -73.9840 },
    priority: 1,
  },
  {
    id: 'hood-washington-plaza',
    name: 'WASHINGTON PLAZA',
    borough: 'Brooklyn',
    subtitle: 'Williamsburg Bridge Plaza • B24 / B39 / B60 Hub',
    location: { lat: 40.7095, lng: -73.9592 },
    priority: 1,
  },
  {
    id: 'hood-williamsburg',
    name: 'WILLIAMSBURG',
    borough: 'Brooklyn',
    subtitle: 'Bedford Ave & N 7th St • B62 & L Subway Hub',
    location: { lat: 40.71728, lng: -73.95832 },
    priority: 1,
  },
  {
    id: 'hood-greenpoint',
    name: 'GREENPOINT',
    borough: 'Brooklyn',
    subtitle: 'Manhattan Ave & Greenpoint Ave • B62 / B24 & G Subway',
    location: { lat: 40.73021, lng: -73.95425 },
    priority: 1,
  },
  {
    id: 'hood-bushwick',
    name: 'BUSHWICK',
    borough: 'Brooklyn',
    subtitle: 'Jefferson St • B60 Corridor',
    location: { lat: 40.7000, lng: -73.9260 },
    priority: 1,
  },
  {
    id: 'hood-red-hook',
    name: 'RED HOOK',
    borough: 'Brooklyn',
    subtitle: 'Beard St Piers • B57 Terminus',
    location: { lat: 40.6760, lng: -74.0110 },
    priority: 2,
  },
  {
    id: 'hood-bed-stuy',
    name: 'BED-STUY',
    borough: 'Brooklyn',
    subtitle: 'Fulton St • B47 Corridor',
    location: { lat: 40.6860, lng: -73.9420 },
    priority: 2,
  },
  {
    id: 'hood-dumbo',
    name: 'DUMBO',
    borough: 'Brooklyn',
    subtitle: 'Manhattan & Brooklyn Bridges',
    location: { lat: 40.7030, lng: -73.9890 },
    priority: 2,
  },
  {
    id: 'hood-flatbush',
    name: 'FLATBUSH',
    borough: 'Brooklyn',
    subtitle: 'Flatbush Depot • Kings Theatre',
    location: { lat: 40.6450, lng: -73.9550 },
    priority: 2,
  },

  // MANHATTAN
  {
    id: 'hood-midtown-man',
    name: 'MIDTOWN MANHATTAN',
    borough: 'Manhattan',
    subtitle: 'Empire State • Grand Central',
    location: { lat: 40.7530, lng: -73.9800 },
    priority: 1,
  },
  {
    id: 'hood-lower-man',
    name: 'LOWER MANHATTAN',
    borough: 'Manhattan',
    subtitle: 'One WTC • Wall Street',
    location: { lat: 40.7110, lng: -74.0090 },
    priority: 1,
  },

  // THE BRONX
  {
    id: 'hood-yankee-stadium',
    name: 'YANKEE STADIUM',
    borough: 'Bronx',
    subtitle: 'South Bronx • 161st St Concourse',
    location: { lat: 40.8296, lng: -73.9262 },
    priority: 1,
  },
  {
    id: 'hood-riverdale',
    name: 'RIVERDALE',
    borough: 'Bronx',
    subtitle: 'Wave Hill • Hudson Bluffs',
    location: { lat: 40.8980, lng: -73.9120 },
    priority: 2,
  },
  {
    id: 'hood-pelham-bay',
    name: 'PELHAM BAY',
    borough: 'Bronx',
    subtitle: 'City Island • Orchard Beach',
    location: { lat: 40.8520, lng: -73.8050 },
    priority: 2,
  },

  // STATEN ISLAND
  {
    id: 'hood-st-george',
    name: 'ST. GEORGE',
    borough: 'Staten Island',
    subtitle: 'SI Ferry Terminal • Richmond County',
    location: { lat: 40.6435, lng: -74.0750 },
    priority: 1,
  },
  {
    id: 'hood-fresh-kills',
    name: 'FRESH KILLS PARK',
    borough: 'Staten Island',
    subtitle: 'Todt Hill • Arthur Kill Corridor',
    location: { lat: 40.5950, lng: -74.1750 },
    priority: 2,
  },
  {
    id: 'hood-tottenville',
    name: 'TOTTENVILLE',
    borough: 'Staten Island',
    subtitle: 'Conference House • Southernmost Point',
    location: { lat: 40.5100, lng: -74.2420 },
    priority: 2,
  },
];

/**
 * Camera preset views tailored specifically for inspecting Queens, Brooklyn,
 * Manhattan, The Bronx, Staten Island, Grand Avenue Depot, and the entire NYC metropolitan transit network.
 */
export const BOROUGH_CAMERA_PRESETS: BoroughCameraPreset[] = [
  {
    id: 'preset-grand-ave',
    label: 'Grand Ave Depot',
    borough: 'Queens',
    targetLat: 40.7218,
    targetLng: -73.9168,
    distance: 280,
    pitch: 0.52,
    yaw: -0.28,
    description: 'Close-up orbital focus on Grand Avenue Depot in Maspeth & Newtown Creek',
  },
  {
    id: 'preset-queens',
    label: 'Queens',
    borough: 'Queens',
    targetLat: 40.7380,
    targetLng: -73.8650,
    distance: 650,
    pitch: 0.62,
    yaw: -0.35,
    description: 'Elevated panorama across Long Island City, Maspeth, Flushing, and Jamaica',
  },
  {
    id: 'preset-brooklyn',
    label: 'Brooklyn',
    borough: 'Brooklyn',
    targetLat: 40.6650,
    targetLng: -73.9600,
    distance: 650,
    pitch: 0.60,
    yaw: -0.42,
    description: 'Panoramic view over Downtown Brooklyn, Williamsburg, Greenpoint, and Coney Island',
  },
  {
    id: 'preset-manhattan',
    label: 'Manhattan',
    borough: 'Manhattan',
    targetLat: 40.7800,
    targetLng: -73.9700,
    distance: 520,
    pitch: 0.54,
    yaw: -0.45,
    description: 'Midtown & Downtown Manhattan skyline, Central Park, and Harlem',
  },
  {
    id: 'preset-bronx',
    label: 'The Bronx',
    borough: 'Bronx',
    targetLat: 40.8500,
    targetLng: -73.8650,
    distance: 590,
    pitch: 0.58,
    yaw: -0.36,
    description: 'Yankee Stadium, Grand Concourse, Pelham Bay, and Riverdale',
  },
  {
    id: 'preset-staten-island',
    label: 'Staten Island',
    borough: 'Staten Island',
    targetLat: 40.5800,
    targetLng: -74.1500,
    distance: 660,
    pitch: 0.58,
    yaw: -0.38,
    description: 'St. George Ferry, Verrazzano anchorage, Fresh Kills, and Tottenville',
  },
  {
    id: 'preset-nyc-metro',
    label: 'All 5 Boroughs',
    borough: 'All',
    targetLat: 40.7260,
    targetLng: -73.9350,
    distance: 1050,
    pitch: 0.76,
    yaw: -0.38,
    description: 'Complete wide-angle perspective encompassing all 5 NYC counties and waterways',
  },
];

/**
 * Ray-casting point-in-polygon check in LatLng space.
 */
export function isPointInPolygon(pt: LatLngPoint, polygon: LatLngPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].lng;
    const yi = polygon[i].lat;
    const xj = polygon[j].lng;
    const yj = polygon[j].lat;

    const intersect =
      yi > pt.lat !== yj > pt.lat &&
      pt.lng < ((xj - xi) * (pt.lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Returns true if the given coordinate lies strictly on one of the 5 NYC borough landmasses
 * (or harbor islands) and is NOT inside any inner water reservoir/lake hole.
 */
export function isPointOnLand(lat: number, lng: number, targetBorough?: string): boolean {
  const pt: LatLngPoint = { lat, lng };
  for (const lm of NYC_BOROUGH_LANDMASSES) {
    if (targetBorough && lm.borough !== targetBorough) {
      // Allow Brooklyn/Queens shared border overlap
      const isBkQnsBorder =
        (targetBorough === 'Queens' && lm.borough === 'Brooklyn') ||
        (targetBorough === 'Brooklyn' && lm.borough === 'Queens');
      if (!isBkQnsBorder) continue;
    }
    if (isPointInPolygon(pt, lm.polygon)) {
      if (lm.innerWaterHoles && lm.innerWaterHoles.length > 0) {
        let inHole = false;
        for (const hole of lm.innerWaterHoles) {
          if (isPointInPolygon(pt, hole)) {
            inHole = true;
            break;
          }
        }
        if (inHole) return false;
      }
      return true;
    }
  }
  return false;
}

/**
 * Verifies that a 3D building's center AND its entire perimeter footprint (plus a coastal
 * setback buffer in meters) sit strictly on land so no building ever spawns in or overhangs water.
 */
export function isBuildingFootprintOnLand(
  lat: number,
  lng: number,
  widthMeters: number,
  depthMeters: number,
  coastalSetbackMeters = 75,
  targetBorough?: string
): boolean {
  if (!isPointOnLand(lat, lng, targetBorough)) return false;

  const halfDiagMeters = Math.hypot(widthMeters, depthMeters) * 0.5 + coastalSetbackMeters;
  const metersPerDegLat = 111132.92;
  const metersPerDegLng = 111412.84 * Math.cos((40.732 * Math.PI) / 180);

  // Sample 8 perimeter angles at both 60% and 100% of setback radius to prevent any coastal overhang
  const sampleAngles = 8;
  for (const ringScale of [0.6, 1.0]) {
    const rMeters = halfDiagMeters * ringScale;
    for (let i = 0; i < sampleAngles; i++) {
      const theta = (i * Math.PI * 2) / sampleAngles;
      const sampleLat = lat + (Math.sin(theta) * rMeters) / metersPerDegLat;
      const sampleLng = lng + (Math.cos(theta) * rMeters) / metersPerDegLng;
      if (!isPointOnLand(sampleLat, sampleLng, targetBorough)) {
        return false;
      }
    }
  }

  return true;
}

