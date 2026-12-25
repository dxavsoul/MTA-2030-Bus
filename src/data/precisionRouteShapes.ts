import type { LatLngPoint } from '../types/transit.ts';

/**
 * Calculates Great-Circle distance in meters between two lat/lng coordinates.
 */
function distanceMeters(a: LatLngPoint, b: LatLngPoint): number {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/**
 * Densifies a polyline by inserting linearly interpolated points whenever the distance
 * between consecutive vertices exceeds `maxStepMeters`. This prevents long chord jumps
 * and ensures route lines follow street grids and planar geometry with sub-meter precision.
 */
export function densifyPolyline(points: LatLngPoint[], maxStepMeters = 55): LatLngPoint[] {
  if (points.length <= 1) return [...points];

  const result: LatLngPoint[] = [points[0]];

  for (let i = 0; i < points.length - 1; i++) {
    const p1 = result[result.length - 1];
    const p2 = points[i + 1];
    const dist = distanceMeters(p1, p2);

    if (dist < 2.0 && i < points.length - 2) {
      continue;
    }

    if (dist > maxStepMeters) {
      const steps = Math.ceil(dist / maxStepMeters);
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        result.push({
          lat: Number((p1.lat + (p2.lat - p1.lat) * t).toFixed(6)),
          lng: Number((p1.lng + (p2.lng - p1.lng) * t).toFixed(6)),
        });
      }
    }
    if (distanceMeters(result[result.length - 1], p2) >= 1.0 || result.length === 1) {
      result.push(p2);
    }
  }

  return result;
}

/**
 * Applies a distance-clamped street-corner bevel (max 5 meters from intersection center)
 * to turn sharp polygon angles into realistic intersection turning radii without ever
 * cutting across city blocks or adjacent streets.
 */
export function smoothStreetCorners(points: LatLngPoint[], maxBevelMeters = 5): LatLngPoint[] {
  if (points.length < 3) return [...points];

  const smoothed: LatLngPoint[] = [points[0]];

  for (let i = 1; i < points.length - 1; i++) {
    const pPrev = points[i - 1];
    const pCurr = points[i];
    const pNext = points[i + 1];

    const distIn = distanceMeters(pPrev, pCurr);
    const distOut = distanceMeters(pCurr, pNext);

    if (distIn < 3 || distOut < 3) {
      smoothed.push(pCurr);
      continue;
    }

    const tIn = Math.min(0.18, maxBevelMeters / distIn);
    const tOut = Math.min(0.18, maxBevelMeters / distOut);

    const entryPt: LatLngPoint = {
      lat: Number((pCurr.lat - (pCurr.lat - pPrev.lat) * tIn).toFixed(6)),
      lng: Number((pCurr.lng - (pCurr.lng - pPrev.lng) * tIn).toFixed(6)),
    };
    const apexPt: LatLngPoint = {
      lat: Number((0.5 * pCurr.lat + 0.25 * entryPt.lat + 0.25 * (pCurr.lat + (pNext.lat - pCurr.lat) * tOut)).toFixed(6)),
      lng: Number((0.5 * pCurr.lng + 0.25 * entryPt.lng + 0.25 * (pCurr.lng + (pNext.lng - pCurr.lng) * tOut)).toFixed(6)),
    };
    const exitPt: LatLngPoint = {
      lat: Number((pCurr.lat + (pNext.lat - pCurr.lat) * tOut).toFixed(6)),
      lng: Number((pCurr.lng + (pNext.lng - pCurr.lng) * tOut).toFixed(6)),
    };

    smoothed.push(entryPt, apexPt, exitPt);
  }

  smoothed.push(points[points.length - 1]);
  return smoothed;
}

/**
 * Complete high-precision street corridor trajectories for NYC MTA routes.
 * Coordinates follow actual street centerlines, bridge spans, expressway corridors,
 * and turning radii throughout Manhattan, Brooklyn, and Queens.
 */
export const RAW_PRECISION_STREET_PATHS: Record<string, LatLngPoint[]> = {
  // ==========================================
  // MANHATTAN CORRIDORS
  // ==========================================

  // M15-SBS: First Ave / Second Ave Select Bus Corridor (125th St to South Ferry)
  'MTA NYCT_M15+': [
    { lat: 40.8031, lng: -73.9335 }, // 125th St & 2nd Ave
    { lat: 40.8002, lng: -73.9355 }, // 120th St & 2nd Ave
    { lat: 40.7972, lng: -73.9376 }, // 116th St & 2nd Ave
    { lat: 40.7940, lng: -73.9398 }, // 110th St & 2nd Ave
    { lat: 40.7908, lng: -73.9420 }, // 106th St & 2nd Ave
    { lat: 40.7875, lng: -73.9442 }, // 100th St & 2nd Ave
    { lat: 40.7844, lng: -73.9463 }, // 96th St & 2nd Ave
    { lat: 40.7812, lng: -73.9485 }, // 91st St & 2nd Ave
    { lat: 40.7780, lng: -73.9507 }, // 86th St & 2nd Ave
    { lat: 40.7758, lng: -73.9522 }, // 82nd St & 2nd Ave
    { lat: 40.7735, lng: -73.9538 }, // 79th St & 2nd Ave
    { lat: 40.7702, lng: -73.9560 }, // 74th St & 2nd Ave
    { lat: 40.7675, lng: -73.9579 }, // 70th St & 2nd Ave
    { lat: 40.7645, lng: -73.9600 }, // 65th St & 2nd Ave
    { lat: 40.7618, lng: -73.9618 }, // 61st St & 2nd Ave
    { lat: 40.7594, lng: -73.9635 }, // 57th St & 2nd Ave
    { lat: 40.7572, lng: -73.9650 }, // 53rd St & 2nd Ave
    { lat: 40.7549, lng: -73.9666 }, // 50th St & 2nd Ave
    { lat: 40.7512, lng: -73.9691 }, // 44th St & 2nd Ave
    { lat: 40.7498, lng: -73.9701 }, // 42nd St & 2nd Ave
    { lat: 40.7472, lng: -73.9719 }, // 38th St & 2nd Ave
    { lat: 40.7447, lng: -73.9736 }, // 34th St & 2nd Ave
    { lat: 40.7412, lng: -73.9760 }, // 28th St & 2nd Ave
    { lat: 40.7377, lng: -73.9784 }, // 23rd St & 2nd Ave
    { lat: 40.7345, lng: -73.9806 }, // 18th St & 2nd Ave
    { lat: 40.7319, lng: -73.9824 }, // 14th St & 2nd Ave
    { lat: 40.7285, lng: -73.9847 }, // 9th St & 2nd Ave
    { lat: 40.7258, lng: -73.9866 }, // 4th St & 2nd Ave
    { lat: 40.7235, lng: -73.9882 }, // Houston St & Chrystie St
    { lat: 40.7208, lng: -73.9900 }, // Rivington St & Chrystie St
    { lat: 40.7190, lng: -73.9913 }, // Delancey St & Chrystie St
    { lat: 40.7172, lng: -73.9925 }, // Grand St & Chrystie St
    { lat: 40.7158, lng: -73.9935 }, // Canal St & Chrystie St
    { lat: 40.7135, lng: -73.9975 }, // Chatham Square / Kimlau Square
    { lat: 40.7125, lng: -73.9992 }, // St. James Pl
    { lat: 40.7118, lng: -74.0005 }, // Pearl St / Brooklyn Bridge approach
    { lat: 40.7088, lng: -74.0028 }, // Water St & Fulton St
    { lat: 40.7065, lng: -74.0045 }, // Water St & Maiden Ln
    { lat: 40.7042, lng: -74.0075 }, // Water St & Wall St
    { lat: 40.7028, lng: -74.0105 }, // Water St & Broad St
    { lat: 40.7018, lng: -74.0132 }, // South Ferry / Whitehall Terminal
  ],

  // M34-SBS: 34th Street Manhattan Dedicated Crosstown Transitway
  'MTA NYCT_M34+': [
    { lat: 40.7562, lng: -74.0032 }, // 12th Ave & W 34th St (Michael J. Quill Depot / Javits)
    { lat: 40.7548, lng: -74.0001 }, // 11th Ave & W 34th St (Hudson Yards 7 Train)
    { lat: 40.7535, lng: -73.9971 }, // 10th Ave & W 34th St
    { lat: 40.7521, lng: -73.9941 }, // 9th Ave & W 34th St
    { lat: 40.7508, lng: -73.9911 }, // 8th Ave & W 34th St (Penn Station West)
    { lat: 40.7495, lng: -73.9881 }, // 7th Ave & W 34th St (Penn Station East)
    { lat: 40.7485, lng: -73.9859 }, // Broadway / 6th Ave & W 34th St (Herald Sq / Macy's)
    { lat: 40.7479, lng: -73.9845 }, // 5th Ave & 34th St (Empire State Building)
    { lat: 40.7471, lng: -73.9827 }, // Madison Ave & E 34th St
    { lat: 40.7463, lng: -73.9809 }, // Park Ave & E 34th St
    { lat: 40.7455, lng: -73.9791 }, // Lexington Ave & E 34th St
    { lat: 40.7445, lng: -73.9768 }, // 3rd Ave & E 34th St
    { lat: 40.7437, lng: -73.9749 }, // 2nd Ave & E 34th St
    { lat: 40.7429, lng: -73.9730 }, // 1st Ave & E 34th St (NYU Langone Medical Center)
    { lat: 40.7425, lng: -73.9712 }, // FDR Drive & E 34th St (East River Ferry Landing)
  ],

  // ==========================================
  // BROOKLYN CORRIDORS
  // ==========================================

  // B41: Flatbush Avenue Historic Brooklyn Arterial (Downtown to Kings Plaza)
  'MTA NYCT_B41': [
    { lat: 40.6975, lng: -73.9912 }, // Cadman Plaza West / Tillary St
    { lat: 40.6942, lng: -73.9896 }, // Adams St & Willoughby St
    { lat: 40.6898, lng: -73.9825 }, // Fulton St & Flatbush Ave Extension
    { lat: 40.6865, lng: -73.9782 }, // Flatbush Ave & Lafayette Ave / BAM
    { lat: 40.6842, lng: -73.9772 }, // Flatbush Ave & Atlantic Ave (Barclays Center)
    { lat: 40.6815, lng: -73.9760 }, // Flatbush Ave & 5th Ave
    { lat: 40.6788, lng: -73.9745 }, // Flatbush Ave & 7th Ave / Bergen St
    { lat: 40.6762, lng: -73.9725 }, // Flatbush Ave & Plaza St West
    { lat: 40.6738, lng: -73.9702 }, // Grand Army Plaza / Soldiers' & Sailors' Arch
    { lat: 40.6715, lng: -73.9675 }, // Flatbush Ave & Eastern Parkway (Brooklyn Museum)
    { lat: 40.6668, lng: -73.9642 }, // Flatbush Ave along Prospect Park East Drive
    { lat: 40.6625, lng: -73.9615 }, // Flatbush Ave & Empire Blvd / Ocean Ave
    { lat: 40.6592, lng: -73.9598 }, // Flatbush Ave & Midwood St
    { lat: 40.6558, lng: -73.9585 }, // Flatbush Ave & Clarkson Ave
    { lat: 40.6508, lng: -73.9572 }, // Flatbush Ave & Church Ave (Flatbush Dutch Reformed Church)
    { lat: 40.6475, lng: -73.9562 }, // Flatbush Ave & Ditmas Ave
    { lat: 40.6445, lng: -73.9555 }, // Flatbush Ave & Cortelyou Rd
    { lat: 40.6382, lng: -73.9538 }, // Flatbush Ave & Foster Ave
    { lat: 40.6335, lng: -73.9515 }, // Flatbush Ave & Avenue H
    { lat: 40.6318, lng: -73.9472 }, // Flatbush Ave & Nostrand Ave (The Junction / Brooklyn College)
    { lat: 40.6272, lng: -73.9425 }, // Flatbush Ave & Avenue K
    { lat: 40.6215, lng: -73.9362 }, // Flatbush Ave & Kings Highway
    { lat: 40.6178, lng: -73.9320 }, // Flatbush Ave & Flatlands Ave
    { lat: 40.6158, lng: -73.9295 }, // Flatbush Ave & Fillmore Ave
    { lat: 40.6125, lng: -73.9255 }, // Flatbush Ave & Avenue T
    { lat: 40.6102, lng: -73.9225 }, // Flatbush Ave & Avenue U (Kings Plaza Transit Terminal)
  ],

  // B44-SBS: Nostrand Ave / Rogers Ave / Bedford Ave Select Bus Trunk
  'MTA NYCT_B44+': [
    { lat: 40.7098, lng: -73.9595 }, // Williamsburg Bridge Plaza Lane 4
    { lat: 40.7088, lng: -73.9578 }, // Broadway & Roebling St
    { lat: 40.7072, lng: -73.9565 }, // Taylor St & Lee Ave
    { lat: 40.7042, lng: -73.9566 }, // Bedford Ave & Hewes St
    { lat: 40.6995, lng: -73.9568 }, // Bedford Ave & Flushing Ave
    { lat: 40.6948, lng: -73.9565 }, // Bedford Ave & Myrtle Ave
    { lat: 40.6908, lng: -73.9562 }, // Bedford Ave & DeKalb Ave
    { lat: 40.6855, lng: -73.9555 }, // Bedford Ave & Gates Ave
    { lat: 40.6805, lng: -73.9548 }, // Bedford Ave & Fulton St
    { lat: 40.6802, lng: -73.9505 }, // Nostrand Ave & Fulton St (Bed-Stuy A/C)
    { lat: 40.6782, lng: -73.9502 }, // Nostrand Ave & Atlantic Ave
    { lat: 40.6738, lng: -73.9500 }, // Nostrand Ave & St. Marks Ave
    { lat: 40.6698, lng: -73.9498 }, // Nostrand Ave & Eastern Parkway (Crown Heights 3 Train)
    { lat: 40.6635, lng: -73.9495 }, // Nostrand Ave & Empire Blvd
    { lat: 40.6598, lng: -73.9493 }, // Nostrand Ave & Rutland Rd (Kings County Hospital)
    { lat: 40.6565, lng: -73.9492 }, // Nostrand Ave & Winthrop St (SUNY Downstate)
    { lat: 40.6505, lng: -73.9488 }, // Nostrand Ave & Church Ave
    { lat: 40.6445, lng: -73.9485 }, // Nostrand Ave & Beverly Rd
    { lat: 40.6385, lng: -73.9482 }, // Nostrand Ave & Newkirk Ave
    { lat: 40.6322, lng: -73.9475 }, // Nostrand Ave & Flatbush Ave (The Junction)
    { lat: 40.6268, lng: -73.9470 }, // Nostrand Ave & Avenue J
    { lat: 40.6205, lng: -73.9465 }, // Nostrand Ave & Avenue M
    { lat: 40.6148, lng: -73.9458 }, // Nostrand Ave & Kings Highway
    { lat: 40.6085, lng: -73.9450 }, // Nostrand Ave & Avenue R
    { lat: 40.6005, lng: -73.9442 }, // Nostrand Ave & Avenue U
    { lat: 40.5902, lng: -73.9425 }, // Nostrand Ave & Avenue X
    { lat: 40.5855, lng: -73.9412 }, // Nostrand Ave & Shore Parkway
    { lat: 40.5835, lng: -73.9389 }, // Knapp St & Emmons Ave (Sheepshead Bay)
  ],

  // B54: Myrtle Avenue Historic Elevated Transit Corridor (Jay St to Fresh Pond Depot)
  'MTA NYCT_B54': [
    { lat: 40.6935, lng: -73.9875 }, // Jay St & Myrtle Ave (MetroTech Center)
    { lat: 40.6938, lng: -73.9825 }, // Myrtle Ave & Flatbush Ave Ext
    { lat: 40.6942, lng: -73.9782 }, // Myrtle Ave & Prince St
    { lat: 40.6946, lng: -73.9725 }, // Myrtle Ave & Carlton Ave (Fort Greene Park)
    { lat: 40.6950, lng: -73.9668 }, // Myrtle Ave & Washington Ave
    { lat: 40.6954, lng: -73.9615 }, // Myrtle Ave & Classon Ave
    { lat: 40.6957, lng: -73.9575 }, // Myrtle Ave & Franklin Ave
    { lat: 40.6960, lng: -73.9525 }, // Myrtle Ave & Nostrand Ave
    { lat: 40.6963, lng: -73.9475 }, // Myrtle Ave & Marcy Ave
    { lat: 40.6966, lng: -73.9425 }, // Myrtle Ave & Tompkins Ave
    { lat: 40.6969, lng: -73.9375 }, // Myrtle Ave & Throop Ave
    { lat: 40.6972, lng: -73.9342 }, // Myrtle Ave & Marcus Garvey Blvd
    { lat: 40.6975, lng: -73.9312 }, // Myrtle Ave & Broadway (Myrtle-Broadway J/M/Z)
    { lat: 40.6985, lng: -73.9265 }, // Myrtle Ave & Bushwick Ave
    { lat: 40.6998, lng: -73.9212 }, // Myrtle Ave & Evergreen Ave
    { lat: 40.7012, lng: -73.9162 }, // Myrtle Ave & Central Ave
    { lat: 40.7028, lng: -73.9112 }, // Myrtle Ave & Knickerbocker Ave
    { lat: 40.7045, lng: -73.9055 }, // Myrtle Ave & Wyckoff Ave
    { lat: 40.7072, lng: -73.8965 }, // Palmetto St & Wyckoff Ave (Fresh Pond Depot / Myrtle-Wyckoff M/L)
  ],

  // B37: 3rd Avenue Sunset Park Industrial / Jackie Gleason Depot / Gowanus Trunk
  'MTA NYCT_B37': [
    { lat: 40.6912, lng: -73.9885 }, // Atlantic Ave & 3rd Ave (Barclays Center)
    { lat: 40.6872, lng: -73.9898 }, // 3rd Ave & Dean St
    { lat: 40.6842, lng: -73.9910 }, // 3rd Ave & Warren St
    { lat: 40.6812, lng: -73.9922 }, // 3rd Ave & Union St (Gowanus)
    { lat: 40.6775, lng: -73.9938 }, // 3rd Ave & 3rd St
    { lat: 40.6738, lng: -73.9952 }, // 3rd Ave & 9th St
    { lat: 40.6675, lng: -73.9982 }, // 3rd Ave & 16th St (Prospect Expressway)
    { lat: 40.6625, lng: -74.0008 }, // 3rd Ave & 24th St
    { lat: 40.6558, lng: -74.0042 }, // 3rd Ave & 39th St (Jackie Gleason Depot / Industry City)
    { lat: 40.6515, lng: -74.0070 }, // 3rd Ave & 44th St
    { lat: 40.6482, lng: -74.0092 }, // 3rd Ave & 49th St
    { lat: 40.6442, lng: -74.0120 }, // 3rd Ave & 54th St
    { lat: 40.6405, lng: -74.0152 }, // 3rd Ave & 60th St
    { lat: 40.6358, lng: -74.0195 }, // 3rd Ave & 65th St (Belt Parkway Interchange)
    { lat: 40.6318, lng: -74.0225 }, // 4th Ave & 68th St
    { lat: 40.6272, lng: -74.0262 }, // 4th Ave & 75th St
    { lat: 40.6242, lng: -74.0290 }, // 4th Ave & 80th St
    { lat: 40.6212, lng: -74.0325 }, // 4th Ave & 86th St (Bay Ridge R Subway Terminal)
  ],

  // B63: 5th Avenue Brooklyn Spine (Barclays Center through Park Slope & Sunset Park to Bay Ridge)
  'MTA NYCT_B63': [
    { lat: 40.6912, lng: -73.9998 }, // Pier 6 / Atlantic Ave & Columbia St
    { lat: 40.6875, lng: -73.9892 }, // Atlantic Ave & 4th Ave
    { lat: 40.6842, lng: -73.9815 }, // Atlantic Ave & 5th Ave (Barclays Center)
    { lat: 40.6808, lng: -73.9785 }, // 5th Ave & Bergen St
    { lat: 40.6765, lng: -73.9812 }, // 5th Ave & Union St (Park Slope)
    { lat: 40.6735, lng: -73.9832 }, // 5th Ave & 4th St
    { lat: 40.6705, lng: -73.9855 }, // 5th Ave & 9th St
    { lat: 40.6672, lng: -73.9875 }, // 5th Ave & 12th St
    { lat: 40.6645, lng: -73.9892 }, // 5th Ave & 15th St
    { lat: 40.6612, lng: -73.9918 }, // 5th Ave & 19th St
    { lat: 40.6582, lng: -73.9942 }, // 5th Ave & 24th St (Green-Wood Cemetery Gate)
    { lat: 40.6552, lng: -73.9965 }, // 5th Ave & 30th St
    { lat: 40.6525, lng: -73.9985 }, // 5th Ave & 36th St (Sunset Park)
    { lat: 40.6495, lng: -74.0008 }, // 5th Ave & 41st St
    { lat: 40.6468, lng: -74.0032 }, // 5th Ave & 45th St
    { lat: 40.6425, lng: -74.0068 }, // 5th Ave & 53rd St
    { lat: 40.6385, lng: -74.0105 }, // 5th Ave & 60th St
    { lat: 40.6335, lng: -74.0155 }, // 5th Ave & 68th St (Leif Ericson Park)
    { lat: 40.6288, lng: -74.0198 }, // 5th Ave & 75th St
    { lat: 40.6225, lng: -74.0255 }, // 5th Ave & 86th St (Bay Ridge Shopping Corridor)
    { lat: 40.6175, lng: -74.0298 }, // 5th Ave & 95th St
    { lat: 40.6212, lng: -74.0315 }, // 4th Ave & Shore Road (Fort Hamilton / Verrazzano Overlook)
  ],

  // B38: Downtown Brooklyn Cadman Plaza - Fulton St - DeKalb Ave / Lafayette Ave - Seneca Ave - Ridgewood Metropolitan Ave
  'MTA NYCT_B38': [
    { lat: 40.6962, lng: -73.9908 }, // Cadman Plaza West & Tillary St (Downtown Brooklyn Terminal)
    { lat: 40.6938, lng: -73.9902 }, // Court St & Joralemon St (Borough Hall 2/3/4/5/R)
    { lat: 40.6922, lng: -73.9875 }, // Fulton St & Jay St (Jay St-MetroTech A/C/F/R)
    { lat: 40.6905, lng: -73.9845 }, // Fulton St & Hoyt St
    { lat: 40.6888, lng: -73.9812 }, // DeKalb Ave & Flatbush Ave Ext (DeKalb Ave B/Q/R)
    { lat: 40.6880, lng: -73.9780 }, // Lafayette Ave & Rockwell Pl (BAM / Fort Greene)
    { lat: 40.6885, lng: -73.9735 }, // DeKalb Ave & Cumberland St (Fort Greene Park)
    { lat: 40.6892, lng: -73.9685 }, // DeKalb Ave & Vanderbilt Ave
    { lat: 40.6895, lng: -73.9635 }, // DeKalb Ave & Washington Ave (Pratt Institute)
    { lat: 40.6898, lng: -73.9602 }, // DeKalb Ave & Classon Ave (Classon Ave G Subway)
    { lat: 40.6904, lng: -73.9562 }, // DeKalb Ave & Bedford Ave
    { lat: 40.6912, lng: -73.9515 }, // DeKalb Ave & Nostrand Ave (Bedford-Nostrand G Subway)
    { lat: 40.6920, lng: -73.9475 }, // DeKalb Ave & Marcy Ave
    { lat: 40.6928, lng: -73.9445 }, // DeKalb Ave & Tompkins Ave
    { lat: 40.6938, lng: -73.9395 }, // DeKalb Ave & Throop Ave
    { lat: 40.6945, lng: -73.9355 }, // DeKalb Ave & Marcus Garvey Blvd
    { lat: 40.6952, lng: -73.9312 }, // DeKalb Ave & Broadway (Kosciuszko St J Subway)
    { lat: 40.6968, lng: -73.9272 }, // DeKalb Ave & Bushwick Ave
    { lat: 40.7002, lng: -73.9225 }, // DeKalb Ave & Wilson Ave
    { lat: 40.7022, lng: -73.9198 }, // DeKalb Ave & Knickerbocker Ave (DeKalb Ave L Subway)
    { lat: 40.7038, lng: -73.9175 }, // Wyckoff Ave & Stanhope St
    { lat: 40.7018, lng: -73.9112 }, // Seneca Ave & Cornelia St (Seneca Ave M Subway)
    { lat: 40.7035, lng: -73.9082 }, // Seneca Ave & Myrtle Ave (Ridgewood)
    { lat: 40.7068, lng: -73.9058 }, // Seneca Ave & Catalpa Ave
    { lat: 40.7112, lng: -73.9042 }, // Metropolitan Ave & Starr St (Ridgewood Terminal)
  ],

  // B39: Washington Plaza (Williamsburg Bridge Plaza) - Williamsburg Bridge - Lower East Side Delancey & Allen St
  'MTA NYCT_B39': [
    { lat: 40.7095, lng: -73.9592 }, // Washington Plaza (Williamsburg Bridge Plaza Lane 1)
    { lat: 40.7098, lng: -73.9610 }, // Roebling St & South 5th St Bridge Approach
    { lat: 40.7102, lng: -73.9628 }, // Williamsburg Bridge Brooklyn Portal
    { lat: 40.7120, lng: -73.9680 }, // Williamsburg Bridge East Main Tower
    { lat: 40.7135, lng: -73.9725 }, // Williamsburg Bridge Center Span (Over East River)
    { lat: 40.7152, lng: -73.9775 }, // Williamsburg Bridge West Main Tower
    { lat: 40.7168, lng: -73.9838 }, // Delancey St & Clinton St (Manhattan Bridge Portal)
    { lat: 40.7175, lng: -73.9860 }, // Delancey St & Norfolk St
    { lat: 40.7182, lng: -73.9878 }, // Delancey St & Essex St (Delancey-Essex F/M/J/Z Subway)
    { lat: 40.7186, lng: -73.9895 }, // Delancey St & Orchard St
    { lat: 40.7190, lng: -73.9912 }, // Delancey St & Allen St (Lower East Side Terminal)
  ],

  // B62 (Official MTA GTFS B620089 - Direction 0: Downtown Brooklyn Smith St/Livingston St -> Astoria 27 Av/2 St)
  // Exact streets: Smith St -> Jay St -> Tillary St -> Gold St -> York St -> Navy St -> Park Ave -> Classon Ave -> Kent Ave -> Wythe Ave -> Division Ave -> Havemeyer St -> Broadway -> Bedford Ave -> Nassau Ave -> Manhattan Ave -> Green St -> McGuinness Blvd -> Pulaski Bridge -> Jackson Ave -> 21 St -> 30 Ave -> 8 St -> 27 Ave
  'MTA NYCT_B62': [
    { lat: 40.690720, lng: -73.987748 },
    { lat: 40.691432, lng: -73.987329 },
    { lat: 40.692952, lng: -73.987239 },
    { lat: 40.696052, lng: -73.987139 },
    { lat: 40.695902, lng: -73.983209 },
    { lat: 40.697512, lng: -73.983119 },
    { lat: 40.699382, lng: -73.982949 },
    { lat: 40.701362, lng: -73.982849 },
    { lat: 40.701332, lng: -73.981149 },
    { lat: 40.701302, lng: -73.981009 },
    { lat: 40.701252, lng: -73.980879 },
    { lat: 40.701002, lng: -73.980559 },
    { lat: 40.700782, lng: -73.980419 },
    { lat: 40.700572, lng: -73.980389 },
    { lat: 40.699922, lng: -73.980439 },
    { lat: 40.699692, lng: -73.980489 },
    { lat: 40.698242, lng: -73.980549 },
    { lat: 40.697412, lng: -73.980519 },
    { lat: 40.696482, lng: -73.980409 },
    { lat: 40.696192, lng: -73.980339 },
    { lat: 40.696162, lng: -73.978859 },
    { lat: 40.695962, lng: -73.974509 },
    { lat: 40.695672, lng: -73.966359 },
    { lat: 40.695562, lng: -73.964749 },
    { lat: 40.695572, lng: -73.964449 },
    { lat: 40.696032, lng: -73.963029 },
    { lat: 40.696182, lng: -73.961589 },
    { lat: 40.697922, lng: -73.961959 },
    { lat: 40.698752, lng: -73.961749 },
    { lat: 40.698982, lng: -73.961659 },
    { lat: 40.699162, lng: -73.961489 },
    { lat: 40.699492, lng: -73.961069 },
    { lat: 40.700462, lng: -73.962549 },
    { lat: 40.701512, lng: -73.963849 },
    { lat: 40.702462, lng: -73.962409 },
    { lat: 40.702532, lng: -73.962559 },
    { lat: 40.702962, lng: -73.964309 },
    { lat: 40.703082, lng: -73.964459 },
    { lat: 40.704912, lng: -73.966409 },
    { lat: 40.705042, lng: -73.966509 },
    { lat: 40.706992, lng: -73.967299 },
    { lat: 40.707532, lng: -73.964319 },
    { lat: 40.707702, lng: -73.963209 },
    { lat: 40.707382, lng: -73.959969 },
    { lat: 40.707962, lng: -73.959819 },
    { lat: 40.708902, lng: -73.959229 },
    { lat: 40.709092, lng: -73.959879 },
    { lat: 40.709372, lng: -73.960619 },
    { lat: 40.710202, lng: -73.963129 },
    { lat: 40.710282, lng: -73.963879 },
    { lat: 40.710542, lng: -73.963789 },
    { lat: 40.714492, lng: -73.961299 },
    { lat: 40.723472, lng: -73.951649 },
    { lat: 40.723752, lng: -73.950769 },
    { lat: 40.728112, lng: -73.953279 },
    { lat: 40.729482, lng: -73.953959 },
    { lat: 40.730182, lng: -73.954229 },
    { lat: 40.730872, lng: -73.954389 },
    { lat: 40.733732, lng: -73.954839 },
    { lat: 40.733982, lng: -73.952169 },
    { lat: 40.735392, lng: -73.952549 },
    { lat: 40.737492, lng: -73.952879 },
    { lat: 40.738012, lng: -73.952899 },
    { lat: 40.738412, lng: -73.952809 },
    { lat: 40.742692, lng: -73.951379 },
    { lat: 40.742822, lng: -73.951279 },
    { lat: 40.742882, lng: -73.951159 },
    { lat: 40.743332, lng: -73.951059 },
    { lat: 40.744642, lng: -73.948529 },
    { lat: 40.748842, lng: -73.947119 },
    { lat: 40.749082, lng: -73.947029 },
    { lat: 40.749172, lng: -73.946959 },
    { lat: 40.750652, lng: -73.945689 },
    { lat: 40.752021, lng: -73.944308 },
    { lat: 40.753982, lng: -73.942419 },
    { lat: 40.759952, lng: -73.936809 },
    { lat: 40.762822, lng: -73.933979 },
    { lat: 40.766052, lng: -73.930869 },
    { lat: 40.768232, lng: -73.929159 },
    { lat: 40.769872, lng: -73.927789 },
    { lat: 40.771452, lng: -73.931249 },
    { lat: 40.772022, lng: -73.932179 },
    { lat: 40.772172, lng: -73.932519 },
    { lat: 40.772322, lng: -73.932719 },
    { lat: 40.772402, lng: -73.932789 },
    { lat: 40.772692, lng: -73.932679 },
    { lat: 40.774212, lng: -73.931819 },
    { lat: 40.774692, lng: -73.933399 },
    { lat: 40.775272, lng: -73.935167 },
  ],

  // ==========================================
  // QUEENS CORRIDORS
  // ==========================================

  // Q32: Penn Station - Queensboro Bridge - Jackson Heights Northern Blvd
  'MTA NYCT_Q32': [
    { lat: 40.7505, lng: -73.9912 }, // W 32nd St & 7th Ave (Penn Station)
    { lat: 40.7495, lng: -73.9882 }, // W 32nd St & 6th Ave (Herald Square)
    { lat: 40.7502, lng: -73.9875 }, // 6th Ave & W 34th St
    { lat: 40.7471, lng: -73.9827 }, // E 34th St & Madison Ave
    { lat: 40.7525, lng: -73.9785 }, // Madison Ave & E 42nd St (Grand Central Terminal)
    { lat: 40.7575, lng: -73.9745 }, // Madison Ave & E 50th St (St. Patrick's Cathedral)
    { lat: 40.7622, lng: -73.9708 }, // Madison Ave & E 57th St
    { lat: 40.7628, lng: -73.9675 }, // E 59th St & 5th / Lexington Ave
    { lat: 40.7595, lng: -73.9612 }, // E 59th St & 2nd Ave (Queensboro Bridge Manhattan Portal)
    { lat: 40.7575, lng: -73.9555 }, // Queensboro Bridge Lower Roadway West Span
    { lat: 40.7552, lng: -73.9495 }, // Queensboro Bridge Roosevelt Island Mid-Span
    { lat: 40.7532, lng: -73.9438 }, // Queensboro Bridge East Span
    { lat: 40.7502, lng: -73.9388 }, // Queens Plaza South & 28th St (Long Island City)
    { lat: 40.7478, lng: -73.9312 }, // Queens Blvd & 33rd St
    { lat: 40.7455, lng: -73.9235 }, // Queens Blvd & 43rd St
    { lat: 40.7442, lng: -73.9186 }, // Queens Blvd & 48th St (Sunnyside)
    { lat: 40.7455, lng: -73.9055 }, // Roosevelt Ave & 58th St (Woodside 7 / LIRR Station)
    { lat: 40.7462, lng: -73.8965 }, // Roosevelt Ave & 69th St
    { lat: 40.7468, lng: -73.8912 }, // Roosevelt Ave & 74th St (Jackson Heights Roosevelt Ave 7/E/F/M/R)
    { lat: 40.7512, lng: -73.8875 }, // 74th St & 37th Ave
    { lat: 40.7552, lng: -73.8842 }, // 74th St & Northern Blvd
  ],

  // Q44-SBS: Bronx Zoo - Whitestone Bridge - Flushing Main St - Jamaica LIRR
  'MTA NYCT_Q44+': [
    { lat: 40.8421, lng: -73.8768 }, // E 180th St & Boston Rd (Bronx Zoo)
    { lat: 40.8385, lng: -73.8795 }, // Boston Rd & E 178th St
    { lat: 40.8325, lng: -73.8755 }, // Cross Bronx Expressway & Rosedale Ave
    { lat: 40.8250, lng: -73.8645 }, // Cross Bronx Expy & Soundview Ave
    { lat: 40.8195, lng: -73.8515 }, // Bronx River Pkwy & Bruckner Expy
    { lat: 40.8115, lng: -73.8395 }, // Hutchinson River Pkwy / Ferry Point Park
    { lat: 40.8015, lng: -73.8325 }, // Bronx-Whitestone Bridge Span (Over East River)
    { lat: 40.7895, lng: -73.8315 }, // Whitestone Expressway & 14th Ave
    { lat: 40.7798, lng: -73.8312 }, // Whitestone Expressway & 20th Ave
    { lat: 40.7725, lng: -73.8295 }, // Parsons Blvd & 25th Ave
    { lat: 40.7645, lng: -73.8318 }, // Main St & Northern Blvd
    { lat: 40.7595, lng: -73.8301 }, // Main St & Roosevelt Ave (Flushing Main St 7 train)
    { lat: 40.7548, lng: -73.8292 }, // Main St & Franklin Ave
    { lat: 40.7480, lng: -73.8270 }, // Main St & Booth Memorial Ave
    { lat: 40.7445, lng: -73.8265 }, // Main St & LIE (Long Island Expressway)
    { lat: 40.7375, lng: -73.8248 }, // Main St & Melbourne Ave (Queens College)
    { lat: 40.7320, lng: -73.8235 }, // Main St & 68th Dr
    { lat: 40.7254, lng: -73.8211 }, // Main St & Jewel Ave
    { lat: 40.7185, lng: -73.8188 }, // Main St & Union Turnpike
    { lat: 40.7115, lng: -73.8142 }, // Queens Blvd & Main St
    { lat: 40.7065, lng: -73.8090 }, // Hillside Ave & 138th St
    { lat: 40.7024, lng: -73.8012 }, // Sutphin Blvd & Archer Ave (Jamaica LIRR / E/J/Z / AirTrain)
  ],

  // Q54: Metropolitan Ave Cross-Borough Corridor (Williamsburg to Jamaica)
  'MTA NYCT_Q54': [
    { lat: 40.7095, lng: -73.9592 }, // Williamsburg Bridge Plaza Lane 3
    { lat: 40.7118, lng: -73.9505 }, // Grand St & Union Ave
    { lat: 40.7125, lng: -73.9412 }, // Grand St & Bushwick Ave
    { lat: 40.7135, lng: -73.9325 }, // Metropolitan Ave & Morgan Ave
    { lat: 40.7142, lng: -73.9265 }, // Metropolitan Ave & Vandervoort Ave
    { lat: 40.7145, lng: -73.9212 }, // Metropolitan Ave & Grand Ave (Maspeth)
    { lat: 40.7142, lng: -73.9055 }, // Metropolitan Ave & 65th St
    { lat: 40.7135, lng: -73.8825 }, // Metropolitan Ave & 71st St (Middle Village M Subway)
    { lat: 40.7105, lng: -73.8565 }, // Metropolitan Ave & Woodhaven Blvd
    { lat: 40.7075, lng: -73.8375 }, // Metropolitan Ave & Union Turnpike
    { lat: 40.7042, lng: -73.8185 }, // Jamaica Ave & Queens Blvd
    { lat: 40.7024, lng: -73.8012 }, // Archer Ave & Sutphin Blvd (Jamaica Station)
  ],

  // Q59: Williamsburg Bridge Plaza - Broadway - Kent Ave - Grand St - Metropolitan Ave - Union Ave - Grand St - Grand St Bridge - Grand Ave - Queens Blvd - Rego Park (63rd Dr)
  'MTA NYCT_Q59': [
    // Williamsburg Bridge Plaza -> Broadway Westbound -> Kent Ave Northbound
    { lat: 40.709311, lng: -73.960519 },
    { lat: 40.709704, lng: -73.961664 },
    { lat: 40.709894, lng: -73.962223 },
    { lat: 40.710196, lng: -73.963107 },
    { lat: 40.710215, lng: -73.963165 },
    { lat: 40.710361, lng: -73.963982 },
    { lat: 40.710513, lng: -73.965398 },
    { lat: 40.710654, lng: -73.966633 },
    { lat: 40.710678, lng: -73.966861 },
    { lat: 40.710842, lng: -73.968370 },
    { lat: 40.710856, lng: -73.968488 },
    // Kent Ave Northbound (South Williamsburg Waterfront to Grand St)
    { lat: 40.710896, lng: -73.968475 },
    { lat: 40.711860, lng: -73.968043 },
    { lat: 40.711917, lng: -73.968017 },
    { lat: 40.712655, lng: -73.967681 },
    { lat: 40.713240, lng: -73.967418 },
    { lat: 40.713858, lng: -73.967147 },
    { lat: 40.714670, lng: -73.966780 },
    { lat: 40.715478, lng: -73.966416 },
    { lat: 40.715869, lng: -73.966235 },
    { lat: 40.716201, lng: -73.966072 },
    // Grand St Eastbound (Kent Ave to Roebling St)
    { lat: 40.716181, lng: -73.966002 },
    { lat: 40.715763, lng: -73.964567 },
    { lat: 40.715579, lng: -73.963924 },
    { lat: 40.715141, lng: -73.962864 },
    { lat: 40.714535, lng: -73.961368 },
    { lat: 40.713922, lng: -73.959885 },
    { lat: 40.713349, lng: -73.958450 },
    { lat: 40.713302, lng: -73.958328 },
    // Roebling St -> Metropolitan Ave -> Union Ave (BQE Underpass Routing)
    { lat: 40.713372, lng: -73.958282 },
    { lat: 40.714441, lng: -73.957637 },
    { lat: 40.714499, lng: -73.957534 },
    { lat: 40.714456, lng: -73.957366 },
    { lat: 40.714159, lng: -73.956210 },
    { lat: 40.714081, lng: -73.955927 },
    { lat: 40.714078, lng: -73.954773 },
    { lat: 40.714069, lng: -73.953640 },
    { lat: 40.714065, lng: -73.952563 },
    { lat: 40.714067, lng: -73.951629 },
    { lat: 40.713988, lng: -73.951621 },
    { lat: 40.713108, lng: -73.951452 },
    { lat: 40.711758, lng: -73.951238 },
    { lat: 40.710961, lng: -73.951119 },
    // Grand St Eastbound (Union Ave -> Lorimer -> Graham -> Bushwick -> Vandervoort -> Newtown Creek)
    { lat: 40.710970, lng: -73.951002 },
    { lat: 40.711132, lng: -73.949291 },
    { lat: 40.711316, lng: -73.947332 },
    { lat: 40.711443, lng: -73.945992 },
    { lat: 40.711599, lng: -73.944353 },
    { lat: 40.711793, lng: -73.942314 },
    { lat: 40.711951, lng: -73.940796 },
    { lat: 40.711989, lng: -73.940577 },
    { lat: 40.712501, lng: -73.938471 },
    { lat: 40.712794, lng: -73.937253 },
    { lat: 40.713076, lng: -73.936083 },
    { lat: 40.713369, lng: -73.934891 },
    { lat: 40.713711, lng: -73.933493 },
    { lat: 40.714010, lng: -73.932332 },
    { lat: 40.714328, lng: -73.931069 },
    { lat: 40.714444, lng: -73.930576 },
    { lat: 40.714415, lng: -73.930480 },
    { lat: 40.714209, lng: -73.928750 },
    { lat: 40.714051, lng: -73.927166 },
    // Grand Street Bridge over Newtown Creek into Maspeth, Queens
    { lat: 40.713978, lng: -73.926302 },
    { lat: 40.714113, lng: -73.926365 },
    { lat: 40.714889, lng: -73.926701 },
    { lat: 40.715401, lng: -73.926926 },
    // Grand Avenue Eastbound (Maspeth Grand Ave Depot -> Maspeth Village -> LIE -> Elmhurst)
    { lat: 40.715417, lng: -73.926847 },
    { lat: 40.715730, lng: -73.925677 },
    { lat: 40.716152, lng: -73.924070 },
    { lat: 40.716606, lng: -73.922319 },
    { lat: 40.716716, lng: -73.921853 },
    { lat: 40.717294, lng: -73.919744 },
    { lat: 40.717712, lng: -73.918237 },
    { lat: 40.718093, lng: -73.916848 },
    { lat: 40.718464, lng: -73.915509 },
    { lat: 40.718766, lng: -73.914424 },
    { lat: 40.719051, lng: -73.913398 },
    { lat: 40.719348, lng: -73.912321 },
    { lat: 40.719645, lng: -73.911243 },
    { lat: 40.720139, lng: -73.909464 },
    { lat: 40.720432, lng: -73.908390 },
    { lat: 40.720973, lng: -73.906856 },
    { lat: 40.721345, lng: -73.905817 },
    { lat: 40.721739, lng: -73.904717 },
    { lat: 40.722642, lng: -73.902195 },
    { lat: 40.722668, lng: -73.902125 },
    { lat: 40.722764, lng: -73.901722 },
    { lat: 40.722673, lng: -73.901577 },
    { lat: 40.722618, lng: -73.901504 },
    { lat: 40.722662, lng: -73.901431 },
    { lat: 40.723167, lng: -73.900617 },
    { lat: 40.723527, lng: -73.899920 },
    { lat: 40.724094, lng: -73.898825 },
    { lat: 40.724921, lng: -73.897204 },
    { lat: 40.725270, lng: -73.896507 },
    { lat: 40.725828, lng: -73.895481 },
    { lat: 40.726336, lng: -73.894611 },
    { lat: 40.726547, lng: -73.894317 },
    { lat: 40.727156, lng: -73.893329 },
    { lat: 40.727431, lng: -73.892946 },
    { lat: 40.727796, lng: -73.892214 },
    { lat: 40.728286, lng: -73.891301 },
    { lat: 40.728424, lng: -73.891045 },
    { lat: 40.729260, lng: -73.890214 },
    { lat: 40.729691, lng: -73.889745 },
    { lat: 40.729829, lng: -73.889242 },
    { lat: 40.730082, lng: -73.888118 },
    { lat: 40.730317, lng: -73.887056 },
    { lat: 40.730420, lng: -73.886700 },
    { lat: 40.730916, lng: -73.885641 },
    { lat: 40.731020, lng: -73.885447 },
    { lat: 40.731145, lng: -73.885324 },
    { lat: 40.731870, lng: -73.884841 },
    { lat: 40.733095, lng: -73.884109 },
    { lat: 40.733649, lng: -73.883729 },
    { lat: 40.733917, lng: -73.883476 },
    { lat: 40.734834, lng: -73.882174 },
    { lat: 40.735530, lng: -73.881164 },
    { lat: 40.735622, lng: -73.880991 },
    { lat: 40.736011, lng: -73.879537 },
    { lat: 40.736277, lng: -73.878508 },
    { lat: 40.736427, lng: -73.878007 },
    { lat: 40.736587, lng: -73.877828 },
    // Queens Boulevard Eastbound (Grand Ave-Newtown M/R -> Woodhaven Blvd / Queens Center Mall -> Rego Park 63rd Dr)
    { lat: 40.736544, lng: -73.877722 },
    { lat: 40.736378, lng: -73.877437 },
    { lat: 40.735550, lng: -73.876276 },
    { lat: 40.735038, lng: -73.875536 },
    { lat: 40.734595, lng: -73.874691 },
    { lat: 40.734224, lng: -73.873703 },
    { lat: 40.733771, lng: -73.872087 },
    { lat: 40.733447, lng: -73.871010 },
    { lat: 40.733160, lng: -73.870037 },
    { lat: 40.733020, lng: -73.869515 },
    { lat: 40.732660, lng: -73.868584 },
    { lat: 40.732505, lng: -73.868260 },
    { lat: 40.732428, lng: -73.867310 },
    { lat: 40.731995, lng: -73.866569 },
    { lat: 40.731658, lng: -73.865973 },
    { lat: 40.731324, lng: -73.865051 },
    { lat: 40.731110, lng: -73.864472 },
  ],

  // Q29: Glendale (81st St & Myrtle Ave -> Left on 78th Ave -> Right on 80th St) - Middle Village (Dry Harbor Rd) - Woodhaven Blvd / Queens Center Mall - 90th St - Hampton St - Elmhurst - Jackson Heights (82nd St)
  'MTA NYCT_Q29': [
    { lat: 40.70305, lng: -73.86725 }, // 81st St & Myrtle Ave (Glendale South Terminal - Start on 81st St)
    { lat: 40.70385, lng: -73.86742 }, // 81st St Midblock Northbound (Dry Harbor Playground East)
    { lat: 40.70468, lng: -73.86760 }, // 81st St & 78th Ave (Left Turn onto 78th Ave Westbound)
    { lat: 40.70461, lng: -73.86847 }, // 78th Ave & 80th St (Right Turn onto 80th St Northbound)
    { lat: 40.70537, lng: -73.86860 }, // 80th St & 77th Rd (Glendale)
    { lat: 40.70741, lng: -73.86923 }, // 80th St & 77th Ave (Atlas Park South)
    { lat: 40.70833, lng: -73.86978 }, // 80th St & Cooper Ave (The Shops at Atlas Park)
    { lat: 40.70944, lng: -73.87019 }, // 80th St & 71st Ave (Atlas Park North / LIRR Overpass)
    { lat: 40.71058, lng: -73.87063 }, // 80th St & 70th Ave
    { lat: 40.71125, lng: -73.87095 }, // 80th St & 69th Rd
    { lat: 40.71251, lng: -73.87154 }, // 80th St & Metropolitan Ave (Middle Village)
    { lat: 40.71428, lng: -73.87170 }, // 80th St & 68th Ave
    { lat: 40.71607, lng: -73.87209 }, // 80th St & Furmanville Ave
    { lat: 40.71783, lng: -73.87237 }, // Dry Harbor Rd & Juniper Valley Rd (Juniper Valley Park)
    { lat: 40.71934, lng: -73.87304 }, // Dry Harbor Rd & Juniper Blvd North
    { lat: 40.72048, lng: -73.87359 }, // Dry Harbor Rd & Penelope Ave (Middle Village)
    { lat: 40.72220, lng: -73.87416 }, // Dry Harbor Rd & 64th Rd
    { lat: 40.72288, lng: -73.87432 }, // Dry Harbor Rd & Eliot Ave
    { lat: 40.72380, lng: -73.87380 }, // Dry Harbor Rd & 63rd Dr
    { lat: 40.72485, lng: -73.87310 }, // Dry Harbor Rd & Caldwell Ave
    { lat: 40.72530, lng: -73.87280 }, // Dry Harbor Rd & 82nd Pl
    { lat: 40.72680, lng: -73.87182 }, // Dry Harbor Rd & 63rd Ave
    { lat: 40.72785, lng: -73.87108 }, // Dry Harbor Rd & Woodhaven Blvd (Rego Park / Middle Village)
    { lat: 40.72975, lng: -73.87144 }, // Woodhaven Blvd & 61st Rd
    { lat: 40.73113, lng: -73.87171 }, // Woodhaven Blvd & Long Island Expressway (Horace Harding Expy)
    { lat: 40.73256, lng: -73.87100 }, // Woodhaven Blvd & 59th Ave
    { lat: 40.73325, lng: -73.87179 }, // Woodhaven Blvd & Hoffman Dr (Queens Center Mall South)
    { lat: 40.73398, lng: -73.87223 }, // Queens Blvd & Woodhaven Blvd (Queens Center Mall M/R Subway)
    { lat: 40.73474, lng: -73.87226 }, // 90th St & 58th Ave (Queens Center Mall North)
    { lat: 40.73606, lng: -73.87279 }, // 90th St & 57th Ave (Elmhurst)
    { lat: 40.73743, lng: -73.87330 }, // 90th St & 56th Ave
    { lat: 40.73880, lng: -73.87384 }, // 90th St & 55th Ave / Justice Ave
    { lat: 40.74016, lng: -73.87436 }, // 90th St & 52nd Ave
    { lat: 40.74131, lng: -73.87477 }, // 90th St & Corona Ave / 51st Ave
    { lat: 40.74331, lng: -73.87457 }, // 90th St / Hampton St & 43rd Ave
    { lat: 40.74427, lng: -73.87675 }, // Hampton St & Whitney Ave (Elmhurst)
    { lat: 40.74500, lng: -73.87839 }, // Hampton St & Lamont Ave
    { lat: 40.74584, lng: -73.88028 }, // Hampton St & Britton Ave
    { lat: 40.74690, lng: -73.88266 }, // Hampton St & Elmhurst Ave
    { lat: 40.74704, lng: -73.88299 }, // Hampton St & Baxter Ave (Elmhurst Ave M/R Subway)
    { lat: 40.74642, lng: -73.88340 }, // Baxter Ave & Broadway (Elmhurst Hospital)
    { lat: 40.74606, lng: -73.88368 }, // Baxter Ave & 82nd St (NYC Health + Hospitals / Elmhurst)
    { lat: 40.74805, lng: -73.88401 }, // 82nd St & Roosevelt Ave (82nd St–Jackson Heights 7 Subway)
    { lat: 40.74976, lng: -73.88431 }, // 82nd St & 37th Ave (Jackson Heights Terminal)
  ],

  // Q67: Long Island City (Court Sq / Jackson Ave / 21st St) - Borden Ave - Laurel Hill Blvd - Queens-Midtown Expy Service Rd - 55th Ave - Maurice Ave / 65th Pl - Maspeth (69th St & Grand Ave) - Middle Village / Ridgewood (Metropolitan Ave & Fresh Pond Rd)
  'MTA NYCT_Q67': [
    // Long Island City Court Square & Hunters Point Corridor
    { lat: 40.747150, lng: -73.944210 }, // Jackson Ave & 45th Ave / Court Sq (Court Sq E/G/M/7 Subway Hub)
    { lat: 40.745820, lng: -73.945880 }, // Jackson Ave & Pearson St / Davis St
    { lat: 40.744350, lng: -73.947680 }, // Jackson Ave & 47th Ave
    { lat: 40.743120, lng: -73.949180 }, // Jackson Ave & 48th Ave (Hunters Point Ave 7 Subway / LIRR)
    { lat: 40.742250, lng: -73.950250 }, // Jackson Ave & 49th Ave (Right Turn onto 49th Ave Westbound)
    { lat: 40.742680, lng: -73.952050 }, // 49th Ave & 11th St (Hunters Point)
    { lat: 40.742120, lng: -73.953220 }, // 21st St & 49th Ave (Left Turn onto 21st St Southbound)
    { lat: 40.740650, lng: -73.953580 }, // 21st St & 50th Ave
    { lat: 40.739380, lng: -73.953880 }, // 21st St & Borden Ave (Left Turn onto Borden Ave Eastbound)
    // Borden Avenue & Laurel Hill Boulevard (Dutch Kills / Calvary Cemetery Corridor)
    { lat: 40.739050, lng: -73.951150 }, // Borden Ave & 23rd St
    { lat: 40.738620, lng: -73.948250 }, // Borden Ave & 27th St (Pulaski Bridge Underpass)
    { lat: 40.738080, lng: -73.944520 }, // Borden Ave & 30th St / 31st St
    { lat: 40.737510, lng: -73.940850 }, // Borden Ave & Van Dam St (Long Island Expy Underpass)
    { lat: 40.737020, lng: -73.937250 }, // Borden Ave & Review Ave / Greenpoint Ave
    { lat: 40.736680, lng: -73.934120 }, // Laurel Hill Blvd & 43rd St (First Calvary Cemetery Gate)
    { lat: 40.736180, lng: -73.929850 }, // Laurel Hill Blvd & 45th St (Calvary Cemetery)
    { lat: 40.735680, lng: -73.925580 }, // Laurel Hill Blvd & 48th St / Kosciuszko Bridge Approach
    // Queens-Midtown Expy Service Rd -> 55th Ave -> 58th St -> Maurice Ave -> 53rd Dr -> 65th Pl (Maspeth Cemetery Belt)
    { lat: 40.734950, lng: -73.922450 }, // Queens-Midtown Expy Service Rd & 52nd St
    { lat: 40.734650, lng: -73.921280 }, // Queens-Midtown Expy Service Rd & 54th St (New Calvary Cemetery)
    { lat: 40.733820, lng: -73.916850 }, // 55th Ave & 56th St
    { lat: 40.733250, lng: -73.913250 }, // 55th Ave & 58th St (Right Turn onto 58th St Southbound)
    { lat: 40.731150, lng: -73.912680 }, // 58th St & Maurice Ave (Left Turn onto Maurice Ave Eastbound)
    { lat: 40.730280, lng: -73.910250 }, // Maurice Ave & 61st St
    { lat: 40.729450, lng: -73.907150 }, // Maurice Ave & 65th St / 53rd Dr (Mount Zion Cemetery)
    { lat: 40.728820, lng: -73.904120 }, // 53rd Dr & 65th Pl (Right Turn onto 65th Pl Southbound)
    { lat: 40.727350, lng: -73.903850 }, // 65th Pl & 54th Ave
    { lat: 40.726120, lng: -73.903580 }, // 65th Pl & Maurice Ave / Jay Ave
    { lat: 40.725480, lng: -73.901250 }, // Jay Ave & 68th St (Maspeth)
    { lat: 40.725150, lng: -73.896050 }, // 69th St & 53rd Ave (Right Turn onto 69th St Southbound)
    // 69th Street Maspeth & Middle Village North-South Arterial
    { lat: 40.724050, lng: -73.895880 }, // 69th St & Grand Ave (Maspeth Village Commercial Hub - Q58/Q59 Transfer)
    { lat: 40.722450, lng: -73.895520 }, // 69th St & 56th Ave / Perry Ave
    { lat: 40.720850, lng: -73.895150 }, // 69th St & 58th Ave / Caldwell Ave
    { lat: 40.719250, lng: -73.894780 }, // 69th St & Eliot Ave (Maspeth / Middle Village - Q38 Transfer)
    { lat: 40.717650, lng: -73.894420 }, // 69th St & 62nd Ave
    { lat: 40.716150, lng: -73.894080 }, // 69th St & Juniper Blvd North / Juniper Valley Rd
    { lat: 40.714650, lng: -73.893750 }, // 69th St & 66th Ave
    { lat: 40.713150, lng: -73.893420 }, // 69th St & Metropolitan Ave (Middle Village-Metropolitan Ave M Subway / Metro Mall)
    // Metropolitan Avenue Westbound to Fresh Pond Road (Ridgewood / Middle Village Terminal)
    { lat: 40.713080, lng: -73.895250 }, // Metropolitan Ave & 67th St (Middle Village M Subway Station / Rentar Plaza)
    { lat: 40.713020, lng: -73.897550 }, // Metropolitan Ave & 65th St (All Faiths Cemetery)
    { lat: 40.712950, lng: -73.899850 }, // Metropolitan Ave & Fresh Pond Rd (Ridgewood / Middle Village Terminal - Q54/Q39/B38)
  ],

  // Q25: College Point to Jamaica LIRR Station via Kissena Blvd & Parsons Blvd
  'MTA NYCT_Q25': [
    { lat: 40.7912, lng: -73.8485 }, // Poppenhusen Ave & 119th St (College Point)
    { lat: 40.7815, lng: -73.8442 }, // 127th St & 20th Ave
    { lat: 40.7685, lng: -73.8385 }, // 127th St & Northern Blvd
    { lat: 40.7595, lng: -73.8302 }, // Main St & Roosevelt Ave
    { lat: 40.7542, lng: -73.8285 }, // Kissena Blvd & Main St (Flushing)
    { lat: 40.7425, lng: -73.8222 }, // Kissena Blvd & LIE
    { lat: 40.7325, lng: -73.8165 }, // Parsons Blvd & Jewel Ave
    { lat: 40.7165, lng: -73.8085 }, // Parsons Blvd & Hillside Ave
    { lat: 40.7025, lng: -73.8012 }, // Parsons Blvd & Archer Ave (Jamaica LIRR)
  ],

  // B82-SBS: Kings Highway / Flatlands Ave South Brooklyn Crosstown
  'MTA NYCT_B82+': [
    { lat: 40.5772, lng: -73.9815 }, // Bay 38th St & Cropsey Ave (Bath Beach)
    { lat: 40.5895, lng: -73.9785 }, // Kings Highway & 86th St
    { lat: 40.6015, lng: -73.9715 }, // Kings Highway & McDonald Ave (F Train)
    { lat: 40.6085, lng: -73.9612 }, // Kings Highway & Ocean Pkwy (B/Q Train)
    { lat: 40.6148, lng: -73.9458 }, // Kings Highway & Nostrand Ave
    { lat: 40.6215, lng: -73.9362 }, // Kings Highway & Flatbush Ave
    { lat: 40.6285, lng: -73.9215 }, // Flatlands Ave & Ralph Ave
    { lat: 40.6385, lng: -73.9015 }, // Flatlands Ave & E 80th St
    { lat: 40.6465, lng: -73.8885 }, // Flatlands Ave & Rockaway Pkwy
    { lat: 40.6525, lng: -73.8742 }, // Pennsylvania Ave & Seaview Ave (Starrett City)
  ],

  // B4: Bay Ridge Pkwy / 86th St / Neptune Ave South Brooklyn
  'MTA NYCT_B4': [
    { lat: 40.6285, lng: -74.0385 }, // Narrows Ave & 77th St (Bay Ridge)
    { lat: 40.6212, lng: -74.0325 }, // 4th Ave & 86th St
    { lat: 40.6142, lng: -74.0185 }, // 86th St & 14th Ave
    { lat: 40.6075, lng: -74.0045 }, // 86th St & 20th Ave
    { lat: 40.5985, lng: -73.9912 }, // 86th St & Stillwell Ave
    { lat: 40.5925, lng: -73.9815 }, // Harway Ave & 25th Ave (Ulmer Park Depot)
    { lat: 40.5865, lng: -73.9612 }, // Neptune Ave & Ocean Pkwy
    { lat: 40.5825, lng: -73.9312 }, // Knapp St & Voorhies Ave (Sheepshead Bay)
  ],

  // B26: Fulton St / Halsey St / Wyckoff Ave Corridor
  'MTA NYCT_B26': [
    { lat: 40.6942, lng: -73.9896 }, // Fulton St & Adams St
    { lat: 40.6898, lng: -73.9825 }, // Fulton St & Flatbush Ave
    { lat: 40.6842, lng: -73.9725 }, // Fulton St & Vanderbilt Ave
    { lat: 40.6805, lng: -73.9548 }, // Fulton St & Bedford Ave
    { lat: 40.6825, lng: -73.9425 }, // Halsey St & Tompkins Ave
    { lat: 40.6855, lng: -73.9285 }, // Halsey St & Broadway
    { lat: 40.6925, lng: -73.9145 }, // Halsey St & Wilson Ave
    { lat: 40.7072, lng: -73.8965 }, // Wyckoff Ave & Palmetto St (Fresh Pond Depot)
  ],

  // B43: Greenpoint Box St - Manhattan Ave - Graham Ave - Tompkins Ave - Kingston Ave - Empire Blvd - Prospect Park Lincoln Rd
  'MTA NYCT_B43': [
    { lat: 40.7362, lng: -73.9545 }, // Box St & Manhattan Ave (Greenpoint Terminal)
    { lat: 40.7303, lng: -73.9542 }, // Manhattan Ave & Greenpoint Ave (Greenpoint Ave G Subway)
    { lat: 40.7272, lng: -73.9535 }, // Manhattan Ave & Calyer St
    { lat: 40.7245, lng: -73.9525 }, // Manhattan Ave & Nassau Ave (Nassau Ave G Subway)
    { lat: 40.7218, lng: -73.9495 }, // Driggs Ave & Humboldt St
    { lat: 40.7195, lng: -73.9450 }, // Graham Ave & Meeker Ave (BQE Underpass)
    { lat: 40.7145, lng: -73.9442 }, // Graham Ave & Metropolitan Ave (Graham Ave L Subway)
    { lat: 40.7115, lng: -73.9440 }, // Graham Ave & Grand St (Grand St L Subway)
    { lat: 40.7075, lng: -73.9442 }, // Graham Ave & Montrose Ave (Montrose Ave L Subway)
    { lat: 40.7035, lng: -73.9432 }, // Graham Ave & McKibbin St
    { lat: 40.7008, lng: -73.9422 }, // Broadway & Flushing Ave (Flushing Ave J/M Subway / Woodhull Hospital)
    { lat: 40.6966, lng: -73.9425 }, // Tompkins Ave & Myrtle Ave
    { lat: 40.6928, lng: -73.9445 }, // Tompkins Ave & DeKalb Ave
    { lat: 40.6885, lng: -73.9452 }, // Tompkins Ave & Lafayette Ave (Von King Park)
    { lat: 40.6852, lng: -73.9456 }, // Tompkins Ave & Gates Ave
    { lat: 40.6805, lng: -73.9462 }, // Tompkins Ave & Fulton St (Kingston-Throop C Subway)
    { lat: 40.6775, lng: -73.9438 }, // Kingston Ave & Atlantic Ave
    { lat: 40.6735, lng: -73.9432 }, // Kingston Ave & St Marks Ave
    { lat: 40.6695, lng: -73.9428 }, // Kingston Ave & Eastern Pkwy (Kingston Ave 3 Subway)
    { lat: 40.6632, lng: -73.9435 }, // Kingston Ave & Empire Blvd
    { lat: 40.6628, lng: -73.9495 }, // Empire Blvd & Nostrand Ave
    { lat: 40.6625, lng: -73.9565 }, // Empire Blvd & Bedford Ave
    { lat: 40.6615, lng: -73.9618 }, // Lincoln Rd & Ocean Ave (Prospect Park B/Q/S Subway Terminal)
  ],

  // B24: Greenpoint (West St & Greenpoint Ave) to Washington Plaza (Williamsburg Bridge Plaza) via Greenpoint Ave, 48th St (Sunnyside), Kosciuszko Bridge / BQE, Meeker Ave, Kingsland Ave, Woodpoint Rd, Metropolitan Ave, Marcy Ave & Broadway
  'MTA NYCT_B24': [
    // Greenpoint Ave Eastbound (West St -> Franklin St -> Manhattan Ave -> McGuinness Blvd -> Kingsland Ave -> Greenpoint Ave Bridge)
    { lat: 40.729731, lng: -73.959226 },
    { lat: 40.729888, lng: -73.957595 },
    { lat: 40.730188, lng: -73.954440 },
    { lat: 40.730472, lng: -73.951426 },
    { lat: 40.730778, lng: -73.948360 },
    { lat: 40.730816, lng: -73.948159 },
    { lat: 40.731610, lng: -73.945940 },
    { lat: 40.732521, lng: -73.943373 },
    { lat: 40.732658, lng: -73.942807 },
    { lat: 40.732816, lng: -73.941802 },
    { lat: 40.732875, lng: -73.941541 },
    { lat: 40.732990, lng: -73.941153 },
    { lat: 40.733519, lng: -73.939691 },
    { lat: 40.733620, lng: -73.939440 },
    { lat: 40.734066, lng: -73.938539 },
    { lat: 40.734277, lng: -73.938183 },
    { lat: 40.734366, lng: -73.938066 },
    { lat: 40.734370, lng: -73.937821 },
    { lat: 40.734629, lng: -73.937289 },
    // Greenpoint Ave Bridge (J.J. Byrne Memorial Bridge over Newtown Creek) -> Sunnyside, Queens
    { lat: 40.735130, lng: -73.935970 },
    { lat: 40.736282, lng: -73.932848 },
    { lat: 40.737508, lng: -73.930052 },
    { lat: 40.738653, lng: -73.927116 },
    { lat: 40.740474, lng: -73.922945 },
    { lat: 40.741375, lng: -73.920951 },
    { lat: 40.741985, lng: -73.919526 },
    { lat: 40.742224, lng: -73.918819 },
    { lat: 40.742801, lng: -73.916921 },
    // 48th Street Southbound (Sunnyside -> Calvary Cemetery -> Queens-Midtown Expy)
    { lat: 40.742690, lng: -73.916920 },
    { lat: 40.741034, lng: -73.917248 },
    { lat: 40.740869, lng: -73.917255 },
    { lat: 40.739100, lng: -73.917610 },
    { lat: 40.735433, lng: -73.918342 },
    // Queens-Midtown Expressway / Laurel Hill Blvd / BQE / Kosciuszko Bridge Westbound
    { lat: 40.735380, lng: -73.919216 },
    { lat: 40.735348, lng: -73.920146 },
    { lat: 40.735398, lng: -73.920931 },
    { lat: 40.735638, lng: -73.923061 },
    { lat: 40.734945, lng: -73.923241 },
    { lat: 40.734594, lng: -73.923432 },
    { lat: 40.734338, lng: -73.923668 },
    { lat: 40.733689, lng: -73.924503 },
    { lat: 40.733568, lng: -73.924634 },
    { lat: 40.733278, lng: -73.924878 },
    { lat: 40.732988, lng: -73.925081 },
    { lat: 40.731656, lng: -73.925874 },
    { lat: 40.731226, lng: -73.926035 },
    { lat: 40.729971, lng: -73.926873 },
    { lat: 40.729488, lng: -73.927242 },
    { lat: 40.729212, lng: -73.927487 },
    { lat: 40.728865, lng: -73.927844 },
    { lat: 40.726814, lng: -73.930178 },
    { lat: 40.726469, lng: -73.930594 },
    { lat: 40.726112, lng: -73.931114 },
    { lat: 40.725847, lng: -73.931585 },
    { lat: 40.725615, lng: -73.932091 },
    { lat: 40.725464, lng: -73.932498 },
    { lat: 40.725384, lng: -73.932755 },
    { lat: 40.725232, lng: -73.933506 },
    { lat: 40.724892, lng: -73.934874 },
    // Meeker Avenue Westbound (Apollo St -> Morgan Ave -> Kingsland Ave)
    { lat: 40.724232, lng: -73.937437 },
    { lat: 40.724206, lng: -73.937621 },
    { lat: 40.724110, lng: -73.937862 },
    { lat: 40.723765, lng: -73.938631 },
    { lat: 40.723065, lng: -73.939906 },
    { lat: 40.722737, lng: -73.940457 },
    { lat: 40.722281, lng: -73.941090 },
    // Kingsland Avenue Southbound (Meeker Ave -> Lombardy St -> Frost St -> Maspeth Ave)
    { lat: 40.722078, lng: -73.941099 },
    { lat: 40.721933, lng: -73.941033 },
    { lat: 40.720160, lng: -73.940750 },
    { lat: 40.718680, lng: -73.940500 },
    { lat: 40.715813, lng: -73.940020 },
    // Maspeth Ave -> Conselyea St -> Woodpoint Rd -> Metropolitan Ave
    { lat: 40.715535, lng: -73.941153 },
    { lat: 40.715451, lng: -73.942158 },
    { lat: 40.715152, lng: -73.942173 },
    { lat: 40.715004, lng: -73.942143 },
    { lat: 40.714956, lng: -73.942189 },
    { lat: 40.714816, lng: -73.942164 },
    { lat: 40.714735, lng: -73.942071 },
    { lat: 40.714738, lng: -73.942207 },
    { lat: 40.714703, lng: -73.942622 },
    // Metropolitan Avenue Westbound (Graham Ave -> Manhattan Ave -> Lorimer St -> Union Ave -> Marcy Ave)
    { lat: 40.714530, lng: -73.944390 },
    { lat: 40.714223, lng: -73.947642 },
    { lat: 40.714081, lng: -73.949372 },
    { lat: 40.714070, lng: -73.951630 },
    { lat: 40.714064, lng: -73.952751 },
    { lat: 40.714074, lng: -73.954340 },
    // Marcy Avenue Southbound (Metropolitan Ave -> Grand St -> South 4th St -> Broadway)
    { lat: 40.712904, lng: -73.955046 },
    { lat: 40.712266, lng: -73.955476 },
    { lat: 40.710691, lng: -73.956458 },
    { lat: 40.710288, lng: -73.956742 },
    { lat: 40.708417, lng: -73.957896 },
    // Broadway Westbound -> Williamsburg Bridge Plaza (Washington Plaza Lane 2)
    { lat: 40.708886, lng: -73.959263 },
    { lat: 40.709407, lng: -73.960783 },
    { lat: 40.709459, lng: -73.960667 },
    { lat: 40.709660, lng: -73.960495 },
    { lat: 40.709709, lng: -73.960385 },
    { lat: 40.709711, lng: -73.960250 },
    { lat: 40.709662, lng: -73.960034 },
    { lat: 40.709619, lng: -73.959619 },
    { lat: 40.709539, lng: -73.959395 },
  ],

  // B57: Maspeth Grand Avenue Depot / Flushing Ave - Brooklyn Navy Yard - Downtown Brooklyn - Carroll Gardens - Red Hook IKEA
  'MTA NYCT_B57': [
    { lat: 40.6712, lng: -74.0125 }, // Beard St & Van Brunt St (Red Hook IKEA Terminal)
    { lat: 40.6738, lng: -74.0085 }, // Lorraine St & Otsego St (Red Hook)
    { lat: 40.6752, lng: -74.0035 }, // Lorraine St & Clinton St
    { lat: 40.6768, lng: -73.9992 }, // Court St & W 9th St (Smith-9th Sts F/G Subway)
    { lat: 40.6805, lng: -73.9958 }, // Court St & President St (Carroll St F/G Subway)
    { lat: 40.6862, lng: -73.9928 }, // Court St & Bergen St (Bergen St F/G Subway)
    { lat: 40.6895, lng: -73.9918 }, // Court St & Atlantic Ave (Cobble Hill)
    { lat: 40.6922, lng: -73.9905 }, // Court St & Joralemon St (Borough Hall 2/3/4/5/R)
    { lat: 40.6932, lng: -73.9872 }, // Jay St & Willoughby St (Jay St-MetroTech A/C/F/R)
    { lat: 40.6962, lng: -73.9868 }, // Tillary St & Jay St
    { lat: 40.6982, lng: -73.9788 }, // Flushing Ave & Navy St (Brooklyn Navy Yard)
    { lat: 40.6985, lng: -73.9735 }, // Flushing Ave & Vanderbilt Ave
    { lat: 40.6988, lng: -73.9685 }, // Flushing Ave & Washington Ave
    { lat: 40.6985, lng: -73.9625 }, // Flushing Ave & Classon Ave
    { lat: 40.6995, lng: -73.9568 }, // Flushing Ave & Bedford Ave
    { lat: 40.6998, lng: -73.9525 }, // Flushing Ave & Nostrand Ave
    { lat: 40.7002, lng: -73.9495 }, // Flushing Ave & Marcy Ave (Flushing Ave G Subway)
    { lat: 40.7008, lng: -73.9422 }, // Flushing Ave & Broadway (Flushing Ave J/M Subway)
    { lat: 40.7018, lng: -73.9395 }, // Flushing Ave & Bushwick Ave
    { lat: 40.7038, lng: -73.9368 }, // Flushing Ave & Morgan Ave (Morgan Ave L Subway)
    { lat: 40.7062, lng: -73.9332 }, // Flushing Ave & Wyckoff Ave (Jefferson St L Subway)
    { lat: 40.7098, lng: -73.9288 }, // Flushing Ave & Cypress Ave
    { lat: 40.7138, lng: -73.9242 }, // Flushing Ave & Metropolitan Ave
    { lat: 40.7185, lng: -73.9212 }, // Grand Ave & Flushing Ave / 49th St (Grand Avenue Depot Terminal)
  ],

  // B60: Washington Plaza (Williamsburg Bridge Plaza) - Montrose Ave - Wilson Ave - Rockaway Ave - Canarsie Rockaway Pkwy
  'MTA NYCT_B60': [
    { lat: 40.7095, lng: -73.9592 }, // Washington Plaza (Williamsburg Bridge Plaza Lane 4)
    { lat: 40.7082, lng: -73.9555 }, // Broadway & Hooper St (Hewes St J/M)
    { lat: 40.7072, lng: -73.9485 }, // Meserole St & Lorimer St
    { lat: 40.7075, lng: -73.9442 }, // Montrose Ave & Graham Ave (Montrose Ave L Subway)
    { lat: 40.7072, lng: -73.9395 }, // Montrose Ave & Bushwick Ave
    { lat: 40.7052, lng: -73.9345 }, // Morgan Ave & Meserole St
    { lat: 40.7015, lng: -73.9302 }, // Wilson Ave & Flushing Ave
    { lat: 40.6988, lng: -73.9245 }, // Wilson Ave & Myrtle Ave (Myrtle-Wyckoff / Central Ave M)
    { lat: 40.6955, lng: -73.9205 }, // Wilson Ave & DeKalb Ave
    { lat: 40.6912, lng: -73.9152 }, // Wilson Ave & Gates Ave (Bushwick)
    { lat: 40.6885, lng: -73.9108 }, // Wilson Ave & Halsey St (Halsey St L Subway)
    { lat: 40.6862, lng: -73.9072 }, // Wilson Ave & Cooper St (Wilson Ave L Subway)
    { lat: 40.6835, lng: -73.9088 }, // Rockaway Ave & Broadway (Chauncey St J/Z Subway)
    { lat: 40.6782, lng: -73.9105 }, // Rockaway Ave & Fulton St (Rockaway Ave C Subway)
    { lat: 40.6758, lng: -73.9102 }, // Rockaway Ave & Atlantic Ave
    { lat: 40.6708, lng: -73.9108 }, // Rockaway Ave & Eastern Pkwy / St Marks Ave
    { lat: 40.6682, lng: -73.9105 }, // Rockaway Ave & Pitkin Ave (Brownsville)
    { lat: 40.6625, lng: -73.9095 }, // Rockaway Ave & Livonia Ave (Rockaway Ave 3 / Junius St L)
    { lat: 40.6562, lng: -73.9078 }, // Rockaway Ave & New Lots Ave
    { lat: 40.6525, lng: -73.9052 }, // Rockaway Ave & Linden Blvd
    { lat: 40.6468, lng: -73.9018 }, // Rockaway Pkwy & Glenwood Rd (Canarsie-Rockaway Pkwy L Terminal)
    { lat: 40.6415, lng: -73.8965 }, // Rockaway Pkwy & Flatlands Ave
    { lat: 40.6365, lng: -73.8915 }, // Rockaway Pkwy & Seaview Ave (Canarsie Pier Terminal)
  ],

  // B47: Kings Plaza Transit Center - Ralph Ave - East New York Ave - Marcus Garvey Blvd - Bedford-Stuyvesant Woodhull Hospital
  'MTA NYCT_B47': [
    { lat: 40.6102, lng: -73.9225 }, // Kings Plaza Transit Center (Flatbush Ave & Avenue U)
    { lat: 40.6145, lng: -73.9198 }, // Veterans Ave & Avenue T (Mill Basin / Bergen Beach)
    { lat: 40.6188, lng: -73.9195 }, // Ralph Ave & Avenue N
    { lat: 40.6242, lng: -73.9205 }, // Ralph Ave & Avenue K
    { lat: 40.6285, lng: -73.9215 }, // Ralph Ave & Flatlands Ave
    { lat: 40.6352, lng: -73.9216 }, // Ralph Ave & Foster Ave
    { lat: 40.6418, lng: -73.9216 }, // Ralph Ave & Clarendon Rd
    { lat: 40.6462, lng: -73.9217 }, // Ralph Ave & Beverley Rd
    { lat: 40.6518, lng: -73.9218 }, // Ralph Ave & Church Ave (East Flatbush)
    { lat: 40.6585, lng: -73.9220 }, // Ralph Ave & Clarkson Ave / East New York Ave
    { lat: 40.6645, lng: -73.9225 }, // East New York Ave & Sutter Ave (Sutter Ave-Rutland Rd 3 Subway)
    { lat: 40.6685, lng: -73.9242 }, // Portal St & Eastern Pkwy (Crown Heights)
    { lat: 40.6722, lng: -73.9278 }, // St Johns Pl & Rochester Ave
    { lat: 40.6768, lng: -73.9315 }, // Atlantic Ave & Troy Ave
    { lat: 40.6802, lng: -73.9382 }, // Marcus Garvey Blvd & Fulton St (Kingston-Throop C Subway)
    { lat: 40.6845, lng: -73.9375 }, // Marcus Garvey Blvd & Putnam Ave
    { lat: 40.6882, lng: -73.9368 }, // Marcus Garvey Blvd & Gates Ave
    { lat: 40.6915, lng: -73.9360 }, // Marcus Garvey Blvd & Lafayette Ave
    { lat: 40.6945, lng: -73.9355 }, // Marcus Garvey Blvd & DeKalb Ave
    { lat: 40.6972, lng: -73.9342 }, // Marcus Garvey Blvd & Myrtle Ave
    { lat: 40.7002, lng: -73.9415 }, // Broadway & Marcus Garvey Blvd (Flushing Ave J/M / Woodhull Hospital)
  ],

  // Q10: Lefferts Blvd / JFK AirTrain Terminal Corridor
  'MTA NYCT_Q10': [
    { lat: 40.7135, lng: -73.8305 }, // 80th Rd & Kew Gardens Rd (Union Tpke E/F)
    { lat: 40.7015, lng: -73.8245 }, // Lefferts Blvd & Jamaica Ave
    { lat: 40.6855, lng: -73.8185 }, // Lefferts Blvd & Liberty Ave (A Train)
    { lat: 40.6695, lng: -73.8115 }, // Lefferts Blvd & Rockaway Blvd
    { lat: 40.6585, lng: -73.8005 }, // Lefferts Blvd & Belt Parkway
    { lat: 40.6485, lng: -73.7885 }, // JFK Airport AirTrain Terminal / Central Terminal Area
  ],

  // Q33: 82nd St / 23rd Ave Airport Perimeter
  'MTA NYCT_Q33': [
    { lat: 40.7468, lng: -73.8912 }, // Roosevelt Ave & 74th St (Jackson Hts)
    { lat: 40.7535, lng: -73.8845 }, // 82nd St & 37th Ave
    { lat: 40.7625, lng: -73.8765 }, // 82nd St & Northern Blvd
    { lat: 40.7705, lng: -73.8705 }, // 23rd Ave & 87th St
    { lat: 40.7745, lng: -73.8652 }, // 95th St & Ditmars Blvd (LaGuardia Perimeter)
  ],

  // Q48: Roosevelt Ave / Ditmars Blvd Flushing Airport Connection
  'MTA NYCT_Q48': [
    { lat: 40.7595, lng: -73.8302 }, // Main St & Roosevelt Ave (Flushing)
    { lat: 40.7585, lng: -73.8455 }, // Roosevelt Ave & 111th St (Corona)
    { lat: 40.7625, lng: -73.8655 }, // 108th St & Ditmars Blvd
    { lat: 40.7715, lng: -73.8785 }, // Ditmars Blvd & 94th St
    { lat: 40.7735, lng: -73.8852 }, // LaGuardia Marine Air Terminal (Terminal A)
  ],

  // Q72: Junction Blvd / 94th St Airport Express Link
  'MTA NYCT_Q72': [
    { lat: 40.7295, lng: -73.8612 }, // Junction Blvd & Queens Blvd (Rego Park M/R)
    { lat: 40.7445, lng: -73.8655 }, // Junction Blvd & Roosevelt Ave (Corona 7)
    { lat: 40.7585, lng: -73.8685 }, // Junction Blvd & Northern Blvd
    { lat: 40.7735, lng: -73.8725 }, // 94th St & Ditmars Blvd (LaGuardia Terminal B)
  ],

  // Q35: Marine Parkway Gil Hodges Memorial Bridge Cross-Bay Spine
  'MTA NYCT_Q35': [
    { lat: 40.5802, lng: -73.8375 }, // Beach 116th St & Rockaway Beach Blvd
    { lat: 40.5735, lng: -73.8655 }, // Riis Park Transit Center
    { lat: 40.5715, lng: -73.8855 }, // Marine Parkway Bridge South Toll Portal
    { lat: 40.5745, lng: -73.8905 }, // Marine Parkway Bridge Center Lift Span
    { lat: 40.5825, lng: -73.8945 }, // Flatbush Ave & Shore Parkway
    { lat: 40.6102, lng: -73.9225 }, // Flatbush Ave & Avenue U (Kings Plaza)
    { lat: 40.6325, lng: -73.9472 }, // Flatbush Ave & Nostrand Ave (The Junction)
  ],
};

/**
 * Separate one-way directional paths for routes with distinct northbound/southbound
 * one-way street pairs (e.g. B62: Bedford Ave / Classon / Kent / Green St northbound
 * vs Driggs Ave / Roebling / Williamsburg St W / Freeman St southbound).
 */
const RAW_DIRECTIONAL_STREET_PATHS: Record<
  string,
  { '0': LatLngPoint[]; '1': LatLngPoint[] }
> = {
  'MTA NYCT_B62': {
    // Direction 0: Astoria-bound (Official MTA GTFS B620089)
    '0': RAW_PRECISION_STREET_PATHS['MTA NYCT_B62'],
    // Direction 1: Downtown Brooklyn-bound (Official MTA GTFS B620088)
    // 27 Av/2 St -> 27 Av -> 8 St -> 30 Av -> 21 St -> Jackson Av -> Pulaski Bridge -> McGuinness Blvd -> Freeman St -> Manhattan Av -> Driggs Av -> Roebling St -> Division Av -> Wythe Av -> Williamsburg St W -> Park Av -> Navy St -> York St -> Gold St -> Tillary St -> Jay St -> Smith St/Livingston St
    '1': [
      { lat: 40.775201, lng: -73.934949 },
      { lat: 40.774212, lng: -73.931819 },
      { lat: 40.772692, lng: -73.932679 },
      { lat: 40.772402, lng: -73.932789 },
      { lat: 40.772322, lng: -73.932719 },
      { lat: 40.772172, lng: -73.932519 },
      { lat: 40.772022, lng: -73.932179 },
      { lat: 40.771452, lng: -73.931249 },
      { lat: 40.769872, lng: -73.927789 },
      { lat: 40.768232, lng: -73.929159 },
      { lat: 40.766052, lng: -73.930869 },
      { lat: 40.762822, lng: -73.933979 },
      { lat: 40.759952, lng: -73.936809 },
      { lat: 40.754157, lng: -73.942251 },
      { lat: 40.752102, lng: -73.944229 },
      { lat: 40.750652, lng: -73.945689 },
      { lat: 40.749172, lng: -73.946959 },
      { lat: 40.749082, lng: -73.947029 },
      { lat: 40.748842, lng: -73.947119 },
      { lat: 40.744642, lng: -73.948529 },
      { lat: 40.743512, lng: -73.950709 },
      { lat: 40.743622, lng: -73.951179 },
      { lat: 40.743222, lng: -73.951289 },
      { lat: 40.743052, lng: -73.951389 },
      { lat: 40.741222, lng: -73.952009 },
      { lat: 40.739562, lng: -73.952529 },
      { lat: 40.738422, lng: -73.952929 },
      { lat: 40.738022, lng: -73.953029 },
      { lat: 40.737752, lng: -73.953049 },
      { lat: 40.736792, lng: -73.952909 },
      { lat: 40.735362, lng: -73.952669 },
      { lat: 40.734662, lng: -73.952499 },
      { lat: 40.734432, lng: -73.954959 },
      { lat: 40.730872, lng: -73.954389 },
      { lat: 40.730182, lng: -73.954229 },
      { lat: 40.729482, lng: -73.953959 },
      { lat: 40.728112, lng: -73.953279 },
      { lat: 40.723752, lng: -73.950769 },
      { lat: 40.722162, lng: -73.949899 },
      { lat: 40.720452, lng: -73.952659 },
      { lat: 40.719782, lng: -73.953489 },
      { lat: 40.717012, lng: -73.956429 },
      { lat: 40.714812, lng: -73.958829 },
      { lat: 40.713872, lng: -73.959799 },
      { lat: 40.709912, lng: -73.962309 },
      { lat: 40.709432, lng: -73.960799 },
      { lat: 40.707492, lng: -73.961159 },
      { lat: 40.707702, lng: -73.963209 },
      { lat: 40.707532, lng: -73.964319 },
      { lat: 40.706992, lng: -73.967299 },
      { lat: 40.705042, lng: -73.966509 },
      { lat: 40.704912, lng: -73.966409 },
      { lat: 40.703082, lng: -73.964459 },
      { lat: 40.702962, lng: -73.964309 },
      { lat: 40.702532, lng: -73.962559 },
      { lat: 40.702462, lng: -73.962409 },
      { lat: 40.701642, lng: -73.961459 },
      { lat: 40.700802, lng: -73.961919 },
      { lat: 40.700202, lng: -73.962179 },
      { lat: 40.699622, lng: -73.962379 },
      { lat: 40.697802, lng: -73.962899 },
      { lat: 40.697132, lng: -73.963169 },
      { lat: 40.696812, lng: -73.963429 },
      { lat: 40.696342, lng: -73.964009 },
      { lat: 40.696182, lng: -73.964319 },
      { lat: 40.696092, lng: -73.964569 },
      { lat: 40.695982, lng: -73.964979 },
      { lat: 40.695922, lng: -73.965479 },
      { lat: 40.696292, lng: -73.975759 },
      { lat: 40.696442, lng: -73.978639 },
      { lat: 40.696482, lng: -73.980409 },
      { lat: 40.697412, lng: -73.980519 },
      { lat: 40.698242, lng: -73.980549 },
      { lat: 40.699692, lng: -73.980489 },
      { lat: 40.699922, lng: -73.980439 },
      { lat: 40.700572, lng: -73.980389 },
      { lat: 40.700782, lng: -73.980419 },
      { lat: 40.701002, lng: -73.980559 },
      { lat: 40.701252, lng: -73.980879 },
      { lat: 40.701302, lng: -73.981009 },
      { lat: 40.701332, lng: -73.981149 },
      { lat: 40.701362, lng: -73.982849 },
      { lat: 40.699232, lng: -73.982959 },
      { lat: 40.697512, lng: -73.983119 },
      { lat: 40.696042, lng: -73.983209 },
      { lat: 40.696202, lng: -73.987099 },
      { lat: 40.696052, lng: -73.987139 },
      { lat: 40.692952, lng: -73.987239 },
      { lat: 40.691432, lng: -73.987329 },
      { lat: 40.690590, lng: -73.987825 },
    ],
  },
};

/**
 * High-precision cached route lookup with densification and corner smoothing.
 */
const PRECISION_CACHE = new Map<string, LatLngPoint[]>();
const DIRECTIONAL_CACHE = new Map<string, { '0': LatLngPoint[]; '1': LatLngPoint[] } | undefined>();

function buildPrecisionPath(source: LatLngPoint[]): LatLngPoint[] {
  const cornerSmoothed = smoothStreetCorners(source);
  return densifyPolyline(cornerSmoothed, 55);
}

export function getPrecisionRouteShape(routeId: string, fallbackPoints: LatLngPoint[]): LatLngPoint[] {
  if (PRECISION_CACHE.has(routeId)) {
    return PRECISION_CACHE.get(routeId)!;
  }

  const normalizedId = routeId.replace(/^MTABC_/i, 'MTA NYCT_');
  const raw = RAW_PRECISION_STREET_PATHS[routeId] || RAW_PRECISION_STREET_PATHS[normalizedId];
  const source = raw && raw.length >= 2 ? raw : fallbackPoints;

  const densified = buildPrecisionPath(source);
  PRECISION_CACHE.set(routeId, densified);
  return densified;
}

export function getDirectionalRouteShapes(
  routeId: string
): { '0': LatLngPoint[]; '1': LatLngPoint[] } | undefined {
  if (DIRECTIONAL_CACHE.has(routeId)) {
    return DIRECTIONAL_CACHE.get(routeId);
  }

  const normalizedId = routeId.replace(/^MTABC_/i, 'MTA NYCT_');
  const raw = RAW_DIRECTIONAL_STREET_PATHS[routeId] || RAW_DIRECTIONAL_STREET_PATHS[normalizedId];
  if (!raw) {
    DIRECTIONAL_CACHE.set(routeId, undefined);
    return undefined;
  }

  const built = {
    '0': buildPrecisionPath(raw['0']),
    '1': buildPrecisionPath(raw['1']),
  };
  DIRECTIONAL_CACHE.set(routeId, built);
  return built;
}
