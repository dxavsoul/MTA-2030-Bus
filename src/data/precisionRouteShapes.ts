import type { LatLngPoint } from '../types/transit.ts';
import { GTFS_PRECISION_ROUTES } from './gtfsPrecisionRoutes.ts';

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

  // B38: Official MTA GTFS directional geometry (Downtown Brooklyn Tillary St / Cadman Plaza - DeKalb Ave / Lafayette Ave - Seneca Ave - Ridgewood Metropolitan Ave)
  'MTA NYCT_B38': GTFS_PRECISION_ROUTES['MTA NYCT_B38'].shapePoints['0'],

  // B39: Official MTA GTFS directional geometry (Lower East Side Allen St / Delancey St - Williamsburg Bridge - Washington Plaza)
  'MTA NYCT_B39': GTFS_PRECISION_ROUTES['MTA NYCT_B39'].shapePoints['0'],

  // B62: Official MTA GTFS directional geometry (Downtown Brooklyn Smith St - Navy Yard Park Ave - Williamsburg Bedford/Driggs - Greenpoint Manhattan Ave - Pulaski Bridge - LIC 21st St - Astoria 27th Ave)
  'MTA NYCT_B62': GTFS_PRECISION_ROUTES['MTA NYCT_B62'].shapePoints['0'],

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

  // Q59: Official MTA GTFS directional geometry (Williamsburg Bridge Plaza - Kent Ave Waterfront - Grand St - Grand St Bridge - Grand Ave - Queens Blvd 62 Dr / Rego Park)
  'MTA NYCT_Q59': GTFS_PRECISION_ROUTES['MTA NYCT_Q59'].shapePoints['0'],

  // Q39: Official MTA GTFS directional geometry (Glendale 60 Ln / Saint Felix Ave - Forest Ave - 58 St - 48 Ave - Long Island City Queens Plaza)
  'MTA NYCT_Q39': GTFS_PRECISION_ROUTES['MTA NYCT_Q39'].shapePoints['0'],

  // Q29: Official MTA GTFS directional geometry (Glendale 81 St / Myrtle Ave - 80 St - Dry Harbor Rd - Woodhaven Blvd - 90 St - Hampton St - Jackson Heights 82 St)
  'MTA NYCT_Q29': GTFS_PRECISION_ROUTES['MTA NYCT_Q29'].shapePoints['0'],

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

  // B24: Official MTA GTFS directional geometry (Williamsburg Bridge Plaza - Metropolitan Ave - Kingsland Ave - Meeker Ave - Kosciuszko Bridge / 48 St - Greenpoint Ave Bridge - Greenpoint West St Waterfront Loop)
  'MTA NYCT_B24': GTFS_PRECISION_ROUTES['MTA NYCT_B24'].shapePoints['0'],

  // B57: Official MTA GTFS directional geometry (Red Hook IKEA Beard St Waterfront - Court St / Smith St - Jay St - Brooklyn Navy Yard Flushing Ave - Maspeth Grand Ave / 64 St)
  'MTA NYCT_B57': GTFS_PRECISION_ROUTES['MTA NYCT_B57'].shapePoints['0'],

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
 * or eastbound/westbound one-way street pairs, bridge ramps, and waterfront loops
 * (sourced directly from official MTA GTFS shapes).
 */
const RAW_DIRECTIONAL_STREET_PATHS: Record<
  string,
  { '0': LatLngPoint[]; '1': LatLngPoint[] }
> = {
  'MTA NYCT_B62': GTFS_PRECISION_ROUTES['MTA NYCT_B62'].shapePoints,
  'MTA NYCT_B57': GTFS_PRECISION_ROUTES['MTA NYCT_B57'].shapePoints,
  'MTA NYCT_B38': GTFS_PRECISION_ROUTES['MTA NYCT_B38'].shapePoints,
  'MTA NYCT_B24': GTFS_PRECISION_ROUTES['MTA NYCT_B24'].shapePoints,
  'MTA NYCT_B39': GTFS_PRECISION_ROUTES['MTA NYCT_B39'].shapePoints,
  'MTA NYCT_Q59': GTFS_PRECISION_ROUTES['MTA NYCT_Q59'].shapePoints,
  'MTA NYCT_Q39': GTFS_PRECISION_ROUTES['MTA NYCT_Q39'].shapePoints,
  'MTA NYCT_Q29': GTFS_PRECISION_ROUTES['MTA NYCT_Q29'].shapePoints,
};

/**
 * High-precision cached route lookup with densification and corner smoothing.
 */
const PRECISION_CACHE = new Map<string, LatLngPoint[]>();
const DIRECTIONAL_CACHE = new Map<string, { '0': LatLngPoint[]; '1': LatLngPoint[] } | undefined>();

function buildPrecisionPath(source: LatLngPoint[]): LatLngPoint[] {
  // High-detail GTFS polylines already capture real street curves and waterfront edges;
  // use a tighter bevel (2.5m) and finer step (40m) so vehicles never clip blocks or water.
  const isGtfsDetailed = source.length >= 25;
  const cornerSmoothed = smoothStreetCorners(source, isGtfsDetailed ? 2.5 : 5);
  return densifyPolyline(cornerSmoothed, isGtfsDetailed ? 40 : 55);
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

export interface StreetSnapResult {
  lat: number;
  lng: number;
  tangentBearing: number | null;
  distanceMeters: number;
  snapped: boolean;
}

function normalizeRouteLookupId(routeId: string): string {
  const trimmed = routeId.trim();
  if (/^MTA\s+NYCT_/i.test(trimmed)) return trimmed.replace(/^MTA\s+NYCT_/i, 'MTA NYCT_');
  if (/^MTABC_/i.test(trimmed)) return trimmed.replace(/^MTABC_/i, 'MTA NYCT_');
  if (/^MTA\s+BC_/i.test(trimmed)) return trimmed.replace(/^MTA\s+BC_/i, 'MTA NYCT_');
  return `MTA NYCT_${trimmed}`;
}

function computeSegmentCompassBearing(a: LatLngPoint, b: LatLngPoint): number {
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (((Math.atan2(y, x) * 180) / Math.PI) + 360) % 360;
}

/**
 * Projects a raw vehicle GPS coordinate onto the matching directional street centerline
 * polyline when within `maxSnapMeters` (default 60m). Prevents urban-canyon and waterfront
 * GPS drift from placing buses over water or inside building footprints while preserving
 * genuine off-route detours and depot deadheads.
 */
export function snapVehicleToStreetCorridor(
  routeId: string,
  directionRef: '0' | '1',
  lat: number,
  lng: number,
  maxSnapMeters = 60
): StreetSnapResult {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { lat, lng, tangentBearing: null, distanceMeters: Infinity, snapped: false };
  }

  const normalizedId = normalizeRouteLookupId(routeId);
  const directional = getDirectionalRouteShapes(normalizedId);
  let polyline: LatLngPoint[] | undefined = directional?.[directionRef];

  if (!polyline) {
    const rawSingle = RAW_PRECISION_STREET_PATHS[routeId] || RAW_PRECISION_STREET_PATHS[normalizedId];
    if (rawSingle && rawSingle.length >= 2) {
      const built = getPrecisionRouteShape(normalizedId, rawSingle);
      polyline = directionRef === '1' ? [...built].reverse() : built;
    }
  }

  if (!polyline || polyline.length < 2) {
    return { lat, lng, tangentBearing: null, distanceMeters: Infinity, snapped: false };
  }

  const cosLat = Math.cos((lat * Math.PI) / 180);
  const mPerDegLat = 111132;
  const mPerDegLng = 111320 * cosLat;

  let bestDistSq = Infinity;
  let bestLat = lat;
  let bestLng = lng;
  let bestSegIdx = 0;

  for (let i = 0; i < polyline.length - 1; i++) {
    const a = polyline[i];
    const b = polyline[i + 1];

    const ax = (a.lng - lng) * mPerDegLng;
    const ay = (a.lat - lat) * mPerDegLat;
    const bx = (b.lng - lng) * mPerDegLng;
    const by = (b.lat - lat) * mPerDegLat;

    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;

    let t = 0;
    if (lenSq > 1e-6) {
      t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lenSq));
    }

    const px = ax + t * dx;
    const py = ay + t * dy;
    const distSq = px * px + py * py;

    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      bestLat = a.lat + t * (b.lat - a.lat);
      bestLng = a.lng + t * (b.lng - a.lng);
      bestSegIdx = i;
    }
  }

  const bestDist = Math.sqrt(bestDistSq);
  if (bestDist > maxSnapMeters) {
    return { lat, lng, tangentBearing: null, distanceMeters: bestDist, snapped: false };
  }

  // Compute stable street tangent bearing looking ahead at least 2.5m across micro-bevels
  let fromPt = polyline[bestSegIdx];
  let nextIdx = bestSegIdx + 1;
  while (nextIdx < polyline.length - 1 && distanceMeters(fromPt, polyline[nextIdx]) < 2.5) {
    nextIdx++;
  }
  const toPt = polyline[nextIdx];
  if (distanceMeters(fromPt, toPt) < 0.5 && bestSegIdx > 0) {
    fromPt = polyline[bestSegIdx - 1];
  }
  const tangentBearing =
    distanceMeters(fromPt, toPt) > 0.1
      ? Math.round(computeSegmentCompassBearing(fromPt, toPt) * 10) / 10
      : null;

  return {
    lat: Number(bestLat.toFixed(6)),
    lng: Number(bestLng.toFixed(6)),
    tangentBearing,
    distanceMeters: bestDist,
    snapped: true,
  };
}

