import type {
  Building3DFootprint,
  LatLngPoint,
  MtaDepot,
  ObaAgency,
  ObaRoute,
  ObaScheduleForRouteEntry,
  ObaStop,
  SiriHistoricalStopEvent,
  SiriMonitoredJourneyTraceResponse,
  SiriMonitoredVehicleJourney,
  SiriOnwardCall,
  SiriVehicleActivity,
  SiriVehicleMonitoringResponse,
} from '../types/transit.ts';
import { getDirectionalRouteShapes, getPrecisionRouteShape } from './precisionRouteShapes.ts';
import { isBuildingFootprintOnLand } from './nycLandmassCache.ts';

export const NYC_CENTER: LatLngPoint = {
  lat: 40.7320,
  lng: -73.9350,
};

export const MTA_AGENCIES: ObaAgency[] = [
  {
    id: 'MTA NYCT',
    name: 'MTA New York City Transit',
    url: 'https://new.mta.info',
    timezone: 'America/New_York',
    lang: 'en',
    phone: '511',
    privateService: false,
  },
  {
    id: 'MTABC',
    name: 'MTA Bus Company',
    url: 'https://new.mta.info',
    timezone: 'America/New_York',
    lang: 'en',
    phone: '511',
    privateService: false,
  },
];

/**
 * All Depots in Queens, Brooklyn, plus Manhattan command hubs
 */
export const MTA_DEPOTS: MtaDepot[] = [
  // --- ALL QUEENS DEPOTS ---
  {
    id: 'CS',
    code: 'CS',
    name: 'Casey Stengel Depot',
    division: 'Queens North Division',
    borough: 'Queens',
    address: '126-53 Willets Point Blvd, Corona, NY 11368',
    location: { lat: 40.7565, lng: -73.8432 },
    cameraZoom: 13.5,
    fleetCapacity: 245,
    activeVehiclesCount: 14,
    scheduledVehiclesCount: 14,
    onTimePerformancePct: 86.2,
    assignedRouteIds: ['MTA NYCT_Q44+', 'MTA NYCT_Q32', 'MTA NYCT_Q48'],
    electricChargingBays: 32,
  },
  {
    id: 'CP',
    code: 'CP',
    name: 'College Point Depot',
    division: 'Queens North Division',
    borough: 'Queens',
    address: '28-11 120th St, College Point, NY 11354',
    location: { lat: 40.7725, lng: -73.8492 },
    cameraZoom: 13.4,
    fleetCapacity: 220,
    activeVehiclesCount: 9,
    scheduledVehiclesCount: 10,
    onTimePerformancePct: 84.7,
    assignedRouteIds: ['MTA NYCT_Q25', 'MTA NYCT_Q65'],
    electricChargingBays: 24,
  },
  {
    id: 'JA',
    code: 'JA',
    name: 'Jamaica Depot',
    division: 'Queens South Division',
    borough: 'Queens',
    address: '165-18 South Rd, Jamaica, NY 11433',
    location: { lat: 40.6975, lng: -73.7912 },
    cameraZoom: 13.5,
    fleetCapacity: 260,
    activeVehiclesCount: 12,
    scheduledVehiclesCount: 12,
    onTimePerformancePct: 85.5,
    assignedRouteIds: ['MTA NYCT_Q4', 'MTA NYCT_Q5'],
    electricChargingBays: 28,
  },
  {
    id: 'JFK',
    code: 'JFK',
    name: 'JFK Depot',
    division: 'Queens South Division',
    borough: 'Queens',
    address: '165-25 147th Ave, Jamaica, NY 11434',
    location: { lat: 40.6625, lng: -73.7785 },
    cameraZoom: 13.2,
    fleetCapacity: 215,
    activeVehiclesCount: 8,
    scheduledVehiclesCount: 8,
    onTimePerformancePct: 87.8,
    assignedRouteIds: ['MTA NYCT_Q3', 'MTA NYCT_Q10'],
    electricChargingBays: 22,
  },
  {
    id: 'LGA',
    code: 'LGA',
    name: 'LaGuardia Depot',
    division: 'Queens North Division',
    borough: 'Queens',
    address: '85-01 24th Ave, East Elmhurst, NY 11369',
    location: { lat: 40.7682, lng: -73.8825 },
    cameraZoom: 13.6,
    fleetCapacity: 195,
    activeVehiclesCount: 8,
    scheduledVehiclesCount: 8,
    onTimePerformancePct: 88.0,
    assignedRouteIds: ['MTA NYCT_Q33', 'MTA NYCT_Q72'],
    electricChargingBays: 20,
  },
  {
    id: 'BP',
    code: 'BP',
    name: 'Baisley Park Depot',
    division: 'Queens South Division',
    borough: 'Queens',
    address: '114-14 Guy R Brewer Blvd, Jamaica, NY 11434',
    location: { lat: 40.6845, lng: -73.7842 },
    cameraZoom: 13.3,
    fleetCapacity: 205,
    activeVehiclesCount: 7,
    scheduledVehiclesCount: 7,
    onTimePerformancePct: 83.4,
    assignedRouteIds: ['MTA NYCT_Q6', 'MTA NYCT_Q112'],
    electricChargingBays: 18,
  },
  {
    id: 'FR',
    code: 'FR',
    name: 'Far Rockaway Depot',
    division: 'Queens South Division',
    borough: 'Queens',
    address: '47-01 Rockaway Beach Blvd, Far Rockaway, NY 11691',
    location: { lat: 40.5942, lng: -73.7788 },
    cameraZoom: 13.1,
    fleetCapacity: 160,
    activeVehiclesCount: 6,
    scheduledVehiclesCount: 6,
    onTimePerformancePct: 91.2,
    assignedRouteIds: ['MTA NYCT_Q22', 'MTA NYCT_Q35'],
    electricChargingBays: 16,
  },
  {
    id: 'QV',
    code: 'QV',
    name: 'Queens Village Depot',
    division: 'Queens East Division',
    borough: 'Queens',
    address: '97-11 218th St, Queens Village, NY 11429',
    location: { lat: 40.7185, lng: -73.7372 },
    cameraZoom: 13.4,
    fleetCapacity: 230,
    activeVehiclesCount: 8,
    scheduledVehiclesCount: 8,
    onTimePerformancePct: 88.2,
    assignedRouteIds: ['MTA NYCT_Q43', 'MTA NYCT_Q88'],
    electricChargingBays: 24,
  },

  // --- ALL BROOKLYN DEPOTS ---
  {
    id: 'FB',
    code: 'FB',
    name: 'Flatbush Depot',
    division: 'Brooklyn South Division',
    borough: 'Brooklyn',
    address: '4901 Fillmore Ave, Brooklyn, NY 11234',
    location: { lat: 40.6152, lng: -73.9278 },
    cameraZoom: 13.5,
    fleetCapacity: 280,
    activeVehiclesCount: 12,
    scheduledVehiclesCount: 12,
    onTimePerformancePct: 82.6,
    assignedRouteIds: ['MTA NYCT_B44+', 'MTA NYCT_B41'],
    electricChargingBays: 34,
  },
  {
    id: 'ENY',
    code: 'ENY',
    name: 'East New York Depot',
    division: 'Brooklyn East Division',
    borough: 'Brooklyn',
    address: '1 Jamaica Ave, Brooklyn, NY 11207',
    location: { lat: 40.6785, lng: -73.8992 },
    cameraZoom: 13.6,
    fleetCapacity: 290,
    activeVehiclesCount: 11,
    scheduledVehiclesCount: 12,
    onTimePerformancePct: 84.1,
    assignedRouteIds: ['MTA NYCT_B12', 'MTA NYCT_B82+'],
    electricChargingBays: 36,
  },
  {
    id: 'GA',
    code: 'GA',
    name: 'Grand Avenue Depot',
    division: 'Brooklyn North Division',
    borough: 'Brooklyn',
    address: '48-05 Grand Ave, Maspeth / Williamsburg, NY 11378',
    location: { lat: 40.7185, lng: -73.9212 },
    cameraZoom: 13.6,
    fleetCapacity: 275,
    activeVehiclesCount: 26,
    scheduledVehiclesCount: 26,
    onTimePerformancePct: 85.8,
    assignedRouteIds: [
      'MTA NYCT_B38',
      'MTA NYCT_B62',
      'MTA NYCT_B57',
      'MTA NYCT_B24',
      'MTA NYCT_B39',
      'MTA NYCT_B43',
      'MTA NYCT_B47',
      'MTA NYCT_Q59',
      'MTA NYCT_Q29',
      'MTA NYCT_Q67',
    ],
    electricChargingBays: 30,
  },
  {
    id: 'FP',
    code: 'FP',
    name: 'Fresh Pond Depot',
    division: 'Brooklyn / Queens Border Division',
    borough: 'Brooklyn',
    address: '66-99 Fresh Pond Rd, Ridgewood, NY 11385',
    location: { lat: 40.7072, lng: -73.8965 },
    cameraZoom: 13.5,
    fleetCapacity: 240,
    activeVehiclesCount: 15,
    scheduledVehiclesCount: 15,
    onTimePerformancePct: 86.4,
    assignedRouteIds: [
      'MTA NYCT_B26',
      'MTA NYCT_B54',
      'MTA NYCT_B60',
      'MTA NYCT_Q54',
      'MTA NYCT_Q58',
    ],
    electricChargingBays: 26,
  },
  {
    id: 'JG',
    code: 'JG',
    name: 'Jackie Gleason Depot',
    division: 'Brooklyn West Division',
    borough: 'Brooklyn',
    address: '845 5th Ave, Sunset Park, Brooklyn, NY 11232',
    location: { lat: 40.6558, lng: -74.0042 },
    cameraZoom: 13.5,
    fleetCapacity: 250,
    activeVehiclesCount: 9,
    scheduledVehiclesCount: 9,
    onTimePerformancePct: 88.5,
    assignedRouteIds: ['MTA NYCT_B37', 'MTA NYCT_B63'],
    electricChargingBays: 28,
  },
  {
    id: 'UP',
    code: 'UP',
    name: 'Ulmer Park Depot',
    division: 'Brooklyn South Division',
    borough: 'Brooklyn',
    address: '2449 Harway Ave, Bath Beach, Brooklyn, NY 11214',
    location: { lat: 40.5925, lng: -73.9928 },
    cameraZoom: 13.3,
    fleetCapacity: 235,
    activeVehiclesCount: 8,
    scheduledVehiclesCount: 8,
    onTimePerformancePct: 89.3,
    assignedRouteIds: ['MTA NYCT_B1', 'MTA NYCT_B4'],
    electricChargingBays: 22,
  },
  {
    id: 'SC',
    code: 'SC',
    name: 'Spring Creek Depot',
    division: 'Brooklyn East Division',
    borough: 'Brooklyn',
    address: '12755 Flatlands Ave, Brooklyn, NY 11208',
    location: { lat: 40.6525, lng: -73.8742 },
    cameraZoom: 13.3,
    fleetCapacity: 210,
    activeVehiclesCount: 7,
    scheduledVehiclesCount: 7,
    onTimePerformancePct: 87.1,
    assignedRouteIds: ['MTA NYCT_B83'],
    electricChargingBays: 20,
  },

  // --- MANHATTAN COMMAND HUBS (for cross-borough connectivity) ---
  {
    id: 'QUILL',
    code: 'MJQ',
    name: 'Michael J. Quill Depot',
    division: 'Manhattan Division',
    borough: 'Manhattan',
    address: '525 11th Ave, New York, NY 10018',
    location: { lat: 40.7602, lng: -73.9988 },
    cameraZoom: 13.8,
    fleetCapacity: 285,
    activeVehiclesCount: 14,
    scheduledVehiclesCount: 14,
    onTimePerformancePct: 86.4,
    assignedRouteIds: ['MTA NYCT_M15+', 'MTA NYCT_M34+'],
    electricChargingBays: 34,
  },
];

export interface RouteCatalogDefinition {
  route: ObaRoute;
  shapePoints: LatLngPoint[];
  directionalShapePoints?: { '0': LatLngPoint[]; '1': LatLngPoint[] };
  stops: ObaStop[];
  directionalStops?: { '0': ObaStop[]; '1': ObaStop[] };
  headwayMinutes: number;
  runTimeMinutes: number;
  fleetSeeds: Array<{
    vehicleNumber: string;
    direction: '0' | '1';
    initialOffset: number;
    coachType: 'Articulated 60ft' | 'Standard 40ft Hybrid' | 'Battery-Electric 40ft';
    baseSpeedMph: number;
    adherenceSeconds: number;
    passengerLoad: number;
    capacity: number;
    blockSuffix: string;
  }>;
}

export const ROUTE_CATALOG: RouteCatalogDefinition[] = [
  // --- QUEENS ROUTES ---
  {
    route: {
      id: 'MTA NYCT_Q44+',
      shortName: 'Q44-SBS',
      longName: 'Bronx Zoo - Flushing Main St - Jamaica Select Bus Service',
      description: 'Via Whitestone Bridge / Main St Transit Mall',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: '06B6D4',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'CS',
      borough: 'Queens',
      serviceTier: 'SBS',
    },
    headwayMinutes: 5,
    runTimeMinutes: 62,
    shapePoints: [
      { lat: 40.8421, lng: -73.8768 },
      { lat: 40.8350, lng: -73.8820 },
      { lat: 40.8250, lng: -73.8750 },
      { lat: 40.8175, lng: -73.8560 },
      { lat: 40.8090, lng: -73.8375 },
      { lat: 40.7950, lng: -73.8340 },
      { lat: 40.7798, lng: -73.8312 },
      { lat: 40.7645, lng: -73.8318 },
      { lat: 40.7595, lng: -73.8301 },
      { lat: 40.7535, lng: -73.8285 },
      { lat: 40.7480, lng: -73.8270 },
      { lat: 40.7418, lng: -73.8256 },
      { lat: 40.7320, lng: -73.8235 },
      { lat: 40.7254, lng: -73.8211 },
      { lat: 40.7160, lng: -73.8180 },
      { lat: 40.7065, lng: -73.8090 },
      { lat: 40.7024, lng: -73.8012 },
    ],
    stops: [
      { id: 'MTA_504401', lat: 40.8421, lon: -73.8768, direction: 'S', name: 'E 180 ST / BOSTON RD (BRONX ZOO)', code: '504401', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q44+'] },
      { id: 'MTA_504405', lat: 40.7798, lon: -73.8312, direction: 'S', name: 'WHITESTONE EXPWY / 20 AV', code: '504405', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q44+'] },
      { id: 'MTA_504409', lat: 40.7595, lon: -73.8301, direction: 'S', name: 'MAIN ST / ROOSEVELT AV (FLUSHING)', code: '504409', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q44+'] },
      { id: 'MTA_504413', lat: 40.7254, lon: -73.8211, direction: 'S', name: 'MAIN ST / JEWEL AV', code: '504413', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q44+'] },
      { id: 'MTA_504417', lat: 40.7024, lon: -73.8012, direction: 'S', name: 'ARCHER AV / SUTPHIN BLVD (JAMAICA LIRR)', code: '504417', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q44+'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '6104', direction: '1', initialOffset: 0.18, coachType: 'Articulated 60ft', baseSpeedMph: 21.4, adherenceSeconds: -15, passengerLoad: 82, capacity: 110, blockSuffix: 'Q44-02' },
      { vehicleNumber: '6118', direction: '1', initialOffset: 0.52, coachType: 'Articulated 60ft', baseSpeedMph: 16.8, adherenceSeconds: -110, passengerLoad: 94, capacity: 110, blockSuffix: 'Q44-06' },
      { vehicleNumber: '6129', direction: '0', initialOffset: 0.35, coachType: 'Articulated 60ft', baseSpeedMph: 19.2, adherenceSeconds: 25, passengerLoad: 72, capacity: 110, blockSuffix: 'Q44-10' },
      { vehicleNumber: '6142', direction: '0', initialOffset: 0.76, coachType: 'Articulated 60ft', baseSpeedMph: 20.5, adherenceSeconds: 0, passengerLoad: 65, capacity: 110, blockSuffix: 'Q44-14' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_Q32',
      shortName: 'Q32',
      longName: 'Penn Station - Jackson Heights Northern Blvd',
      description: 'Via Queensboro Bridge / Roosevelt Ave / Northern Blvd',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: '10B981',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'CS',
      borough: 'Queens',
      serviceTier: 'LOCAL',
    },
    headwayMinutes: 8,
    runTimeMinutes: 52,
    shapePoints: [
      { lat: 40.7505, lng: -73.9912 },
      { lat: 40.7548, lng: -73.9781 },
      { lat: 40.7634, lng: -73.9718 },
      { lat: 40.7571, lng: -73.9548 },
      { lat: 40.7502, lng: -73.9388 },
      { lat: 40.7442, lng: -73.9186 },
      { lat: 40.7468, lng: -73.8912 },
      { lat: 40.7552, lng: -73.8842 },
    ],
    stops: [
      { id: 'MTA_501901', lat: 40.7505, lon: -73.9912, direction: 'E', name: 'W 32 ST / 7 AV (PENN STATION)', code: '501901', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q32'] },
      { id: 'MTA_501905', lat: 40.7548, lon: -73.9781, direction: 'E', name: 'MADISON AV / E 45 ST', code: '501905', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q32'] },
      { id: 'MTA_501913', lat: 40.7502, lon: -73.9388, direction: 'E', name: 'QUEENS PLAZA S / 28 ST (LIC)', code: '501913', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q32'] },
      { id: 'MTA_501921', lat: 40.7468, lon: -73.8912, direction: 'E', name: 'ROOSEVELT AV / 74 ST (JACKSON HTS)', code: '501921', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q32'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '8412', direction: '0', initialOffset: 0.22, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 15.3, adherenceSeconds: -20, passengerLoad: 52, capacity: 75, blockSuffix: 'Q32-02' },
      { vehicleNumber: '8429', direction: '1', initialOffset: 0.65, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 16.7, adherenceSeconds: 15, passengerLoad: 58, capacity: 75, blockSuffix: 'Q32-07' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_Q25',
      shortName: 'Q25',
      longName: 'College Point Poppenhusen - Jamaica LIRR Station',
      description: 'Via 127th St / Kissena Blvd / Parsons Blvd',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: '3B82F6',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'CP',
      borough: 'Queens',
      serviceTier: 'LOCAL',
    },
    headwayMinutes: 7,
    runTimeMinutes: 44,
    shapePoints: [
      { lat: 40.7912, lng: -73.8485 },
      { lat: 40.7685, lng: -73.8385 },
      { lat: 40.7542, lng: -73.8285 },
      { lat: 40.7325, lng: -73.8165 },
      { lat: 40.7025, lng: -73.8012 },
    ],
    stops: [
      { id: 'MTA_502501', lat: 40.7912, lon: -73.8485, direction: 'S', name: 'POPPENHUSEN AV / 119 ST (COLLEGE PT)', code: '502501', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q25'] },
      { id: 'MTA_502505', lat: 40.7542, lon: -73.8285, direction: 'S', name: 'KISSENA BLVD / MAIN ST (FLUSHING)', code: '502505', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q25'] },
      { id: 'MTA_502509', lat: 40.7025, lon: -73.8012, direction: 'S', name: 'PARSONS BLVD / ARCHER AV (JAMAICA)', code: '502509', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q25'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '7810', direction: '1', initialOffset: 0.28, coachType: 'Battery-Electric 40ft', baseSpeedMph: 14.5, adherenceSeconds: -10, passengerLoad: 45, capacity: 75, blockSuffix: 'Q25-01' },
      { vehicleNumber: '7822', direction: '0', initialOffset: 0.71, coachType: 'Battery-Electric 40ft', baseSpeedMph: 15.2, adherenceSeconds: 20, passengerLoad: 50, capacity: 75, blockSuffix: 'Q25-05' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_Q4',
      shortName: 'Q4',
      longName: 'Jamaica Center Parsons/Archer - Cambria Heights 235th St',
      description: 'Via Linden Blvd / Murdock Ave Southeast Queens Spine',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: 'F59E0B',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'JA',
      borough: 'Queens',
      serviceTier: 'LOCAL',
    },
    headwayMinutes: 6,
    runTimeMinutes: 38,
    shapePoints: [
      { lat: 40.7025, lng: -73.8012 },
      { lat: 40.6945, lng: -73.7712 },
      { lat: 40.6955, lng: -73.7425 },
      { lat: 40.6982, lng: -73.7225 },
    ],
    stops: [
      { id: 'MTA_500401', lat: 40.7025, lon: -73.8012, direction: 'E', name: 'PARSONS BLVD / ARCHER AV (JAMAICA CTR)', code: '500401', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q4'] },
      { id: 'MTA_500405', lat: 40.6945, lon: -73.7712, direction: 'E', name: 'LINDEN BLVD / FARMERS BLVD', code: '500405', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q4'] },
      { id: 'MTA_500409', lat: 40.6982, lon: -73.7225, direction: 'E', name: '235 ST / 119 AV (CAMBRIA HEIGHTS)', code: '500409', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q4'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '7902', direction: '0', initialOffset: 0.32, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 16.8, adherenceSeconds: 0, passengerLoad: 56, capacity: 75, blockSuffix: 'Q4-02' },
      { vehicleNumber: '7915', direction: '1', initialOffset: 0.74, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 15.9, adherenceSeconds: -30, passengerLoad: 61, capacity: 75, blockSuffix: 'Q4-06' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_Q10',
      shortName: 'Q10',
      longName: 'Kew Gardens Union Turnpike - JFK Airport Lefferts Blvd',
      description: 'Via Lefferts Blvd / JFK AirTrain Terminal Corridor',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: 'EC4899',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'JFK',
      borough: 'Queens',
      serviceTier: 'LIMITED',
    },
    headwayMinutes: 7,
    runTimeMinutes: 36,
    shapePoints: [
      { lat: 40.7135, lng: -73.8305 },
      { lat: 40.6942, lng: -73.8295 },
      { lat: 40.6712, lng: -73.8245 },
      { lat: 40.6485, lng: -73.7885 },
    ],
    stops: [
      { id: 'MTA_501001', lat: 40.7135, lon: -73.8305, direction: 'S', name: 'KEW GARDENS / UNION TPKE (E/F SUBWAY)', code: '501001', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q10'] },
      { id: 'MTA_501005', lat: 40.6942, lon: -73.8295, direction: 'S', name: 'LEFFERTS BLVD / JAMAICA AV', code: '501005', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q10'] },
      { id: 'MTA_501009', lat: 40.6485, lon: -73.7885, direction: 'S', name: 'JFK AIRPORT / AIRTRAIN TERMINAL 5', code: '501009', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q10'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '8021', direction: '1', initialOffset: 0.25, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 17.5, adherenceSeconds: -15, passengerLoad: 49, capacity: 75, blockSuffix: 'Q10-01' },
      { vehicleNumber: '8034', direction: '0', initialOffset: 0.68, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 18.2, adherenceSeconds: 10, passengerLoad: 54, capacity: 75, blockSuffix: 'Q10-04' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_Q33',
      shortName: 'Q33',
      longName: 'Jackson Heights 74th St - East Elmhurst Ditmars Blvd',
      description: 'Via 82nd St / 23rd Ave Airport Perimeter',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: '8B5CF6',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'LGA',
      borough: 'Queens',
      serviceTier: 'LOCAL',
    },
    headwayMinutes: 8,
    runTimeMinutes: 28,
    shapePoints: [
      { lat: 40.7468, lng: -73.8912 },
      { lat: 40.7582, lng: -73.8825 },
      { lat: 40.7682, lng: -73.8825 },
      { lat: 40.7745, lng: -73.8652 },
    ],
    stops: [
      { id: 'MTA_503301', lat: 40.7468, lon: -73.8912, direction: 'N', name: 'ROOSEVELT AV / 74 ST (JACKSON HTS)', code: '503301', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q33'] },
      { id: 'MTA_503305', lat: 40.7745, lon: -73.8652, direction: 'N', name: 'DITMARS BLVD / 94 ST (E ELMHURST)', code: '503305', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q33'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '8145', direction: '0', initialOffset: 0.35, coachType: 'Battery-Electric 40ft', baseSpeedMph: 13.9, adherenceSeconds: -5, passengerLoad: 38, capacity: 75, blockSuffix: 'Q33-02' },
      { vehicleNumber: '8158', direction: '1', initialOffset: 0.81, coachType: 'Battery-Electric 40ft', baseSpeedMph: 14.4, adherenceSeconds: 15, passengerLoad: 42, capacity: 75, blockSuffix: 'Q33-05' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_Q6',
      shortName: 'Q6',
      longName: 'Jamaica Center Parsons/Archer - JFK Airport North Boundary',
      description: 'Via Guy R Brewer Blvd / Baisley Blvd / Rockaway Blvd Corridor',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: 'F97316',
      textColor: 'FFFFFF',
      agencyId: 'MTABC',
      depotId: 'BP',
      borough: 'Queens',
      serviceTier: 'LOCAL',
    },
    headwayMinutes: 7,
    runTimeMinutes: 34,
    shapePoints: [
      { lat: 40.7025, lng: -73.8012 },
      { lat: 40.6925, lng: -73.7915 },
      { lat: 40.6845, lng: -73.7842 },
      { lat: 40.6695, lng: -73.7785 },
      { lat: 40.6585, lng: -73.7712 },
    ],
    stops: [
      { id: 'MTA_500601', lat: 40.7025, lon: -73.8012, direction: 'S', name: 'PARSONS BLVD / ARCHER AV (JAMAICA CTR)', code: '500601', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q6'] },
      { id: 'MTA_500605', lat: 40.6845, lon: -73.7842, direction: 'S', name: 'GUY R BREWER BLVD / BAISLEY BLVD (BAISLEY PARK DEPOT)', code: '500605', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q6'] },
      { id: 'MTA_500609', lat: 40.6585, lon: -73.7712, direction: 'S', name: 'JFK AIRPORT / NORTH BOUNDARY RD', code: '500609', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q6'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '8211', direction: '1', initialOffset: 0.24, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 16.2, adherenceSeconds: -10, passengerLoad: 48, capacity: 75, blockSuffix: 'Q6-01' },
      { vehicleNumber: '8225', direction: '0', initialOffset: 0.72, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 17.0, adherenceSeconds: 15, passengerLoad: 52, capacity: 75, blockSuffix: 'Q6-04' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_Q22',
      shortName: 'Q22',
      longName: 'Roxbury Beach 169th St - Far Rockaway Mott Ave Station',
      description: 'Via Rockaway Beach Blvd / Beach Channel Dr Peninsula Trunk',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: '06B6D4',
      textColor: 'FFFFFF',
      agencyId: 'MTABC',
      depotId: 'FR',
      borough: 'Queens',
      serviceTier: 'LOCAL',
    },
    headwayMinutes: 9,
    runTimeMinutes: 46,
    shapePoints: [
      { lat: 40.5695, lng: -73.9015 },
      { lat: 40.5802, lng: -73.8375 },
      { lat: 40.5875, lng: -73.8135 },
      { lat: 40.5942, lng: -73.7788 },
      { lat: 40.6035, lng: -73.7532 },
    ],
    stops: [
      { id: 'MTA_502201', lat: 40.5695, lon: -73.9015, direction: 'E', name: 'BEACH 169 ST / FORT TILDEN (ROXBURY)', code: '502201', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q22'] },
      { id: 'MTA_502205', lat: 40.5802, lon: -73.8375, direction: 'E', name: 'BEACH 116 ST / ROCKAWAY BEACH BLVD (A SUBWAY)', code: '502205', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q22'] },
      { id: 'MTA_502209', lat: 40.5942, lon: -73.7788, direction: 'E', name: 'ROCKAWAY BEACH BLVD / BEACH 49 ST (FAR ROCKAWAY DEPOT)', code: '502209', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q22'] },
      { id: 'MTA_502213', lat: 40.6035, lon: -73.7532, direction: 'E', name: 'MOTT AV / BEACH 21 ST (FAR ROCKAWAY LIRR/A)', code: '502213', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q22'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '8304', direction: '1', initialOffset: 0.31, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 17.5, adherenceSeconds: -5, passengerLoad: 41, capacity: 75, blockSuffix: 'Q22-01' },
      { vehicleNumber: '8318', direction: '0', initialOffset: 0.79, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 18.2, adherenceSeconds: 25, passengerLoad: 46, capacity: 75, blockSuffix: 'Q22-05' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_Q43',
      shortName: 'Q43',
      longName: 'Floral Park 268th St - Jamaica Center Archer Ave Subway',
      description: 'Via Hillside Ave Eastern Queens Subway Express Spine',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: '10B981',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'QV',
      borough: 'Queens',
      serviceTier: 'LIMITED',
    },
    headwayMinutes: 6,
    runTimeMinutes: 40,
    shapePoints: [
      { lat: 40.7385, lng: -73.7082 },
      { lat: 40.7245, lng: -73.7382 },
      { lat: 40.7185, lng: -73.7372 },
      { lat: 40.7125, lng: -73.7845 },
      { lat: 40.7025, lng: -73.8012 },
    ],
    stops: [
      { id: 'MTA_504301', lat: 40.7385, lon: -73.7082, direction: 'W', name: 'HILLSIDE AV / 268 ST (FLORAL PARK)', code: '504301', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q43'] },
      { id: 'MTA_504305', lat: 40.7185, lon: -73.7372, direction: 'W', name: 'HILLSIDE AV / 218 ST (QUEENS VILLAGE DEPOT)', code: '504305', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q43'] },
      { id: 'MTA_504309', lat: 40.7125, lon: -73.7845, direction: 'W', name: 'HILLSIDE AV / 179 ST (F SUBWAY TERMINAL)', code: '504309', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q43'] },
      { id: 'MTA_504313', lat: 40.7025, lon: -73.8012, direction: 'W', name: 'ARCHER AV / PARSONS BLVD (JAMAICA CTR)', code: '504313', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q43'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '8502', direction: '1', initialOffset: 0.22, coachType: 'Battery-Electric 40ft', baseSpeedMph: 15.8, adherenceSeconds: 0, passengerLoad: 58, capacity: 75, blockSuffix: 'Q43-02' },
      { vehicleNumber: '8519', direction: '0', initialOffset: 0.67, coachType: 'Battery-Electric 40ft', baseSpeedMph: 16.4, adherenceSeconds: -15, passengerLoad: 64, capacity: 75, blockSuffix: 'Q43-07' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_Q48',
      shortName: 'Q48',
      longName: 'Flushing Main St - LaGuardia Airport Marine Air Terminal',
      description: 'Via Roosevelt Ave / Ditmars Blvd Flushing Airport Connection',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: '2563EB',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'CS',
      borough: 'Queens',
      serviceTier: 'LOCAL',
    },
    headwayMinutes: 9,
    runTimeMinutes: 32,
    shapePoints: [
      { lat: 40.7595, lng: -73.8302 },
      { lat: 40.7565, lng: -73.8432 },
      { lat: 40.7612, lng: -73.8582 },
      { lat: 40.7712, lng: -73.8732 },
      { lat: 40.7735, lng: -73.8852 },
    ],
    stops: [
      { id: 'MTA_504801', lat: 40.7595, lon: -73.8302, direction: 'W', name: 'MAIN ST / ROOSEVELT AV (FLUSHING)', code: '504801', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q48'] },
      { id: 'MTA_504805', lat: 40.7565, lon: -73.8432, direction: 'W', name: 'WILLETS POINT BLVD / ROOSEVELT AV (CASEY STENGEL DEPOT)', code: '504805', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q48'] },
      { id: 'MTA_504809', lat: 40.7735, lon: -73.8852, direction: 'W', name: 'LGA AIRPORT / MARINE AIR TERMINAL (TERMINAL A)', code: '504809', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q48'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '8610', direction: '1', initialOffset: 0.18, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 14.8, adherenceSeconds: 10, passengerLoad: 45, capacity: 75, blockSuffix: 'Q48-01' },
      { vehicleNumber: '8624', direction: '0', initialOffset: 0.62, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 15.2, adherenceSeconds: -5, passengerLoad: 50, capacity: 75, blockSuffix: 'Q48-03' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_Q65',
      shortName: 'Q65',
      longName: 'College Point 110th St - Jamaica LIRR / Sutphin Blvd',
      description: 'Via 14th Ave / College Point Blvd / 164th St Corridor',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: '0D9488',
      textColor: 'FFFFFF',
      agencyId: 'MTABC',
      depotId: 'CP',
      borough: 'Queens',
      serviceTier: 'LOCAL',
    },
    headwayMinutes: 8,
    runTimeMinutes: 44,
    shapePoints: [
      { lat: 40.7845, lng: -73.8452 },
      { lat: 40.7725, lng: -73.8492 },
      { lat: 40.7582, lng: -73.8315 },
      { lat: 40.7325, lng: -73.8052 },
      { lat: 40.7005, lng: -73.8082 },
    ],
    stops: [
      { id: 'MTA_506501', lat: 40.7845, lon: -73.8452, direction: 'S', name: '110 ST / 14 AV (COLLEGE POINT NORTH)', code: '506501', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q65'] },
      { id: 'MTA_506505', lat: 40.7725, lon: -73.8492, direction: 'S', name: 'COLLEGE POINT BLVD / 28 AV (COLLEGE POINT DEPOT)', code: '506505', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q65'] },
      { id: 'MTA_506509', lat: 40.7005, lon: -73.8082, direction: 'S', name: 'SUTPHIN BLVD / 94 AV (JAMAICA STATION LIRR/E/J/Z)', code: '506509', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q65'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '8632', direction: '1', initialOffset: 0.28, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 15.6, adherenceSeconds: -10, passengerLoad: 52, capacity: 75, blockSuffix: 'Q65-02' },
      { vehicleNumber: '8647', direction: '0', initialOffset: 0.74, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 16.0, adherenceSeconds: 20, passengerLoad: 48, capacity: 75, blockSuffix: 'Q65-06' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_Q5',
      shortName: 'Q5',
      longName: 'Jamaica Center Parsons/Archer - Rosedale Green Acres',
      description: 'Via Merrick Blvd / Hook Creek Blvd Southeast Queens Corridor',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: 'EA580C',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'JA',
      borough: 'Queens',
      serviceTier: 'LOCAL',
    },
    headwayMinutes: 6,
    runTimeMinutes: 38,
    shapePoints: [
      { lat: 40.7025, lng: -73.8012 },
      { lat: 40.6975, lng: -73.7912 },
      { lat: 40.6812, lng: -73.7635 },
      { lat: 40.6655, lng: -73.7312 },
      { lat: 40.6582, lng: -73.7195 },
    ],
    stops: [
      { id: 'MTA_500501', lat: 40.7025, lon: -73.8012, direction: 'E', name: 'PARSONS BLVD / ARCHER AV (JAMAICA CTR E/J/Z)', code: '500501', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q5'] },
      { id: 'MTA_500505', lat: 40.6975, lon: -73.7912, direction: 'E', name: 'MERRICK BLVD / SOUTH RD (JAMAICA DEPOT)', code: '500505', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q5'] },
      { id: 'MTA_500509', lat: 40.6582, lon: -73.7195, direction: 'E', name: 'GREEN ACRES MALL / SUNRISE HWY (ROSEDALE)', code: '500509', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q5'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '8655', direction: '1', initialOffset: 0.32, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 16.5, adherenceSeconds: 0, passengerLoad: 55, capacity: 75, blockSuffix: 'Q5-01' },
      { vehicleNumber: '8668', direction: '0', initialOffset: 0.81, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 17.1, adherenceSeconds: -15, passengerLoad: 61, capacity: 75, blockSuffix: 'Q5-05' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_Q3',
      shortName: 'Q3',
      longName: 'Jamaica 179th St Subway - JFK Airport Terminal 5',
      description: 'Via Hillside Ave / Farmers Blvd / JFK Expressway',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: '0284C7',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'JFK',
      borough: 'Queens',
      serviceTier: 'LOCAL',
    },
    headwayMinutes: 8,
    runTimeMinutes: 36,
    shapePoints: [
      { lat: 40.7125, lng: -73.7845 },
      { lat: 40.6912, lng: -73.7652 },
      { lat: 40.6685, lng: -73.7745 },
      { lat: 40.6625, lng: -73.7785 },
      { lat: 40.6485, lng: -73.7885 },
    ],
    stops: [
      { id: 'MTA_500301', lat: 40.7125, lon: -73.7845, direction: 'S', name: 'HILLSIDE AV / 179 ST (F SUBWAY STATION)', code: '500301', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q3'] },
      { id: 'MTA_500305', lat: 40.6625, lon: -73.7785, direction: 'S', name: '147 AV / 165 ST (JFK DEPOT)', code: '500305', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q3'] },
      { id: 'MTA_500309', lat: 40.6485, lon: -73.7885, direction: 'S', name: 'JFK AIRPORT / AIRTRAIN TERMINAL 5', code: '500309', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q3'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '8671', direction: '1', initialOffset: 0.25, coachType: 'Battery-Electric 40ft', baseSpeedMph: 16.8, adherenceSeconds: -5, passengerLoad: 44, capacity: 75, blockSuffix: 'Q3-02' },
      { vehicleNumber: '8684', direction: '0', initialOffset: 0.69, coachType: 'Battery-Electric 40ft', baseSpeedMph: 17.4, adherenceSeconds: 10, passengerLoad: 49, capacity: 75, blockSuffix: 'Q3-05' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_Q72',
      shortName: 'Q72',
      longName: 'Rego Park 63rd Dr - LaGuardia Airport Terminals B/C',
      description: 'Via Junction Blvd / 94th St Airport Express Link',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: '7C3AED',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'LGA',
      borough: 'Queens',
      serviceTier: 'LOCAL',
    },
    headwayMinutes: 9,
    runTimeMinutes: 30,
    shapePoints: [
      { lat: 40.7295, lng: -73.8612 },
      { lat: 40.7485, lng: -73.8682 },
      { lat: 40.7682, lng: -73.8825 },
      { lat: 40.7735, lng: -73.8725 },
    ],
    stops: [
      { id: 'MTA_507201', lat: 40.7295, lon: -73.8612, direction: 'N', name: '63 DR / QUEENS BLVD (REGO PARK M/R SUBWAY)', code: '507201', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q72'] },
      { id: 'MTA_507205', lat: 40.7682, lon: -73.8825, direction: 'N', name: '24 AV / 85 ST (LAGUARDIA DEPOT)', code: '507205', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q72'] },
      { id: 'MTA_507209', lat: 40.7735, lon: -73.8725, direction: 'N', name: 'LGA AIRPORT / CENTRAL TERMINAL B', code: '507209', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q72'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '8692', direction: '1', initialOffset: 0.36, coachType: 'Battery-Electric 40ft', baseSpeedMph: 15.0, adherenceSeconds: 15, passengerLoad: 39, capacity: 75, blockSuffix: 'Q72-01' },
      { vehicleNumber: '8705', direction: '0', initialOffset: 0.77, coachType: 'Battery-Electric 40ft', baseSpeedMph: 15.5, adherenceSeconds: -10, passengerLoad: 43, capacity: 75, blockSuffix: 'Q72-04' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_Q112',
      shortName: 'Q112',
      longName: 'Jamaica Parsons Blvd - Ozone Park Liberty Ave',
      description: 'Via Liberty Ave Queens-Brooklyn Border Corridor',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: 'D97706',
      textColor: 'FFFFFF',
      agencyId: 'MTABC',
      depotId: 'BP',
      borough: 'Queens',
      serviceTier: 'LOCAL',
    },
    headwayMinutes: 8,
    runTimeMinutes: 32,
    shapePoints: [
      { lat: 40.7025, lng: -73.8012 },
      { lat: 40.6912, lng: -73.8132 },
      { lat: 40.6845, lng: -73.7842 },
      { lat: 40.6825, lng: -73.8425 },
      { lat: 40.6812, lng: -73.8612 },
    ],
    stops: [
      { id: 'MTA_511201', lat: 40.7025, lon: -73.8012, direction: 'W', name: 'PARSONS BLVD / ARCHER AV (JAMAICA CTR)', code: '511201', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q112'] },
      { id: 'MTA_511205', lat: 40.6845, lon: -73.7842, direction: 'W', name: 'LIBERTY AV / GUY R BREWER (BAISLEY PARK DEPOT)', code: '511205', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q112'] },
      { id: 'MTA_511209', lat: 40.6812, lon: -73.8612, direction: 'W', name: 'LIBERTY AV / 77 ST (OZONE PARK A SUBWAY)', code: '511209', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q112'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '8712', direction: '1', initialOffset: 0.19, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 14.5, adherenceSeconds: -5, passengerLoad: 47, capacity: 75, blockSuffix: 'Q112-01' },
      { vehicleNumber: '8728', direction: '0', initialOffset: 0.65, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 15.0, adherenceSeconds: 15, passengerLoad: 51, capacity: 75, blockSuffix: 'Q112-03' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_Q35',
      shortName: 'Q35',
      longName: 'Rockaway Park Beach 116th St - Flatbush Ave Brooklyn College',
      description: 'Via Marine Parkway Gil Hodges Memorial Bridge Cross-Bay Spine',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: '0891B2',
      textColor: 'FFFFFF',
      agencyId: 'MTABC',
      depotId: 'FR',
      borough: 'Queens',
      serviceTier: 'LOCAL',
    },
    headwayMinutes: 10,
    runTimeMinutes: 45,
    shapePoints: [
      { lat: 40.5802, lng: -73.8375 },
      { lat: 40.5732, lng: -73.8812 },
      { lat: 40.5942, lng: -73.7788 },
      { lat: 40.5795, lng: -73.8952 },
      { lat: 40.6012, lng: -73.9182 },
      { lat: 40.6325, lng: -73.9472 },
    ],
    stops: [
      { id: 'MTA_503501', lat: 40.5802, lon: -73.8375, direction: 'N', name: 'BEACH 116 ST / ROCKAWAY BEACH BLVD (A SUBWAY)', code: '503501', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q35'] },
      { id: 'MTA_503505', lat: 40.5795, lon: -73.8952, direction: 'N', name: 'MARINE PARKWAY BRIDGE / RIIS PARK', code: '503505', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q35'] },
      { id: 'MTA_503509', lat: 40.6325, lon: -73.9472, direction: 'N', name: 'FLATBUSH AV / NOSTRAND AV (BROOKLYN COLLEGE 2/5)', code: '503509', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q35'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '8734', direction: '1', initialOffset: 0.31, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 17.8, adherenceSeconds: 0, passengerLoad: 42, capacity: 75, blockSuffix: 'Q35-02' },
      { vehicleNumber: '8749', direction: '0', initialOffset: 0.78, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 18.4, adherenceSeconds: -15, passengerLoad: 46, capacity: 75, blockSuffix: 'Q35-05' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_Q88',
      shortName: 'Q88',
      longName: 'Elmhurst Queens Center Mall - Queens Village 230th St',
      description: 'Via Horace Harding Expressway / 188th St Corridor',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: '059669',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'QV',
      borough: 'Queens',
      serviceTier: 'LOCAL',
    },
    headwayMinutes: 8,
    runTimeMinutes: 42,
    shapePoints: [
      { lat: 40.7335, lng: -73.8712 },
      { lat: 40.7412, lng: -73.8325 },
      { lat: 40.7385, lng: -73.7845 },
      { lat: 40.7185, lng: -73.7372 },
    ],
    stops: [
      { id: 'MTA_508801', lat: 40.7335, lon: -73.8712, direction: 'E', name: 'QUEENS BLVD / WOODHAVEN BLVD (QUEENS CTR MALL)', code: '508801', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q88'] },
      { id: 'MTA_508805', lat: 40.7185, lon: -73.7372, direction: 'E', name: '218 ST / 97 AV (QUEENS VILLAGE DEPOT)', code: '508805', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q88'] },
      { id: 'MTA_508809', lat: 40.7145, lon: -73.7295, direction: 'E', name: '230 ST / HILLSIDE AV (QUEENS VILLAGE)', code: '508809', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q88'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '8755', direction: '1', initialOffset: 0.24, coachType: 'Battery-Electric 40ft', baseSpeedMph: 15.6, adherenceSeconds: 10, passengerLoad: 50, capacity: 75, blockSuffix: 'Q88-01' },
      { vehicleNumber: '8768', direction: '0', initialOffset: 0.72, coachType: 'Battery-Electric 40ft', baseSpeedMph: 16.2, adherenceSeconds: -10, passengerLoad: 56, capacity: 75, blockSuffix: 'Q88-04' },
    ],
  },

  // --- BROOKLYN ROUTES ---
  {
    route: {
      id: 'MTA NYCT_B44+',
      shortName: 'B44-SBS',
      longName: 'Williamsburg Bridge Plaza - Sheepshead Bay Nostrand SBS',
      description: 'Via Bedford Ave / Nostrand Ave Select Bus Corridor',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: '06B6D4',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'FB',
      borough: 'Brooklyn',
      serviceTier: 'SBS',
    },
    headwayMinutes: 5,
    runTimeMinutes: 54,
    shapePoints: [
      { lat: 40.7098, lng: -73.9595 },
      { lat: 40.6895, lng: -73.9522 },
      { lat: 40.6698, lng: -73.9504 },
      { lat: 40.6508, lng: -73.9494 },
      { lat: 40.6328, lng: -73.9476 },
      { lat: 40.6085, lng: -73.9438 },
      { lat: 40.5835, lng: -73.9389 },
    ],
    stops: [
      { id: 'MTA_304401', lat: 40.7098, lon: -73.9595, direction: 'S', name: 'WILLIAMSBURG BRIDGE PLAZA / HAVEMEYER', code: '304401', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B44+'] },
      { id: 'MTA_304405', lat: 40.6895, lon: -73.9522, direction: 'S', name: 'NOSTRAND AV / FULTON ST (LIRR)', code: '304405', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B44+'] },
      { id: 'MTA_304409', lat: 40.6698, lon: -73.9504, direction: 'S', name: 'NOSTRAND AV / EASTERN PKWY', code: '304409', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B44+'] },
      { id: 'MTA_304413', lat: 40.6328, lon: -73.9476, direction: 'S', name: 'FLATBUSH AV / NOSTRAND AV (THE JUNCTION)', code: '304413', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B44+'] },
      { id: 'MTA_304417', lat: 40.5835, lon: -73.9389, direction: 'S', name: 'KNAPP ST / EMMONS AV (SHEEPSHEAD BAY)', code: '304417', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B44+'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '6301', direction: '1', initialOffset: 0.16, coachType: 'Articulated 60ft', baseSpeedMph: 14.5, adherenceSeconds: -25, passengerLoad: 78, capacity: 110, blockSuffix: 'B44-01' },
      { vehicleNumber: '6314', direction: '1', initialOffset: 0.54, coachType: 'Articulated 60ft', baseSpeedMph: 13.8, adherenceSeconds: -140, passengerLoad: 92, capacity: 110, blockSuffix: 'B44-06' },
      { vehicleNumber: '6328', direction: '0', initialOffset: 0.39, coachType: 'Articulated 60ft', baseSpeedMph: 15.2, adherenceSeconds: 15, passengerLoad: 68, capacity: 110, blockSuffix: 'B44-11' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_B41',
      shortName: 'B41',
      longName: 'Downtown Brooklyn Cadman Plaza - Kings Plaza Flatbush Ave',
      description: 'Via Flatbush Avenue Brooklyn Trunk Spine',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: '3B82F6',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'FB',
      borough: 'Brooklyn',
      serviceTier: 'LIMITED',
    },
    headwayMinutes: 6,
    runTimeMinutes: 46,
    shapePoints: [
      { lat: 40.6942, lng: -73.9896 },
      { lat: 40.6845, lng: -73.9776 },
      { lat: 40.6728, lng: -73.9698 },
      { lat: 40.6502, lng: -73.9585 },
      { lat: 40.6328, lng: -73.9476 },
      { lat: 40.6102, lng: -73.9225 },
    ],
    stops: [
      { id: 'MTA_304101', lat: 40.6942, lon: -73.9896, direction: 'S', name: 'CADMAN PLAZA W / TILLARY ST (DOWNTOWN)', code: '304101', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B41'] },
      { id: 'MTA_304105', lat: 40.6845, lon: -73.9776, direction: 'S', name: 'FLATBUSH AV / ATLANTIC AV (BARCLAYS CTR)', code: '304105', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B41'] },
      { id: 'MTA_304109', lat: 40.6728, lon: -73.9698, direction: 'S', name: 'GRAND ARMY PLAZA / PROSPECT PARK', code: '304109', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B41'] },
      { id: 'MTA_304113', lat: 40.6102, lon: -73.9225, direction: 'S', name: 'FLATBUSH AV / AV U (KINGS PLAZA MALL)', code: '304113', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B41'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '7408', direction: '1', initialOffset: 0.22, coachType: 'Battery-Electric 40ft', baseSpeedMph: 13.9, adherenceSeconds: -10, passengerLoad: 56, capacity: 75, blockSuffix: 'B41-02' },
      { vehicleNumber: '7419', direction: '0', initialOffset: 0.69, coachType: 'Battery-Electric 40ft', baseSpeedMph: 14.7, adherenceSeconds: 20, passengerLoad: 62, capacity: 75, blockSuffix: 'B41-05' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_B82+',
      shortName: 'B82-SBS',
      longName: 'Coney Island Stillwell Ave - Spring Creek Starrett City SBS',
      description: 'Via Kings Hwy / Flatlands Ave South Brooklyn Crosstown',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: '0284C7',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'ENY',
      borough: 'Brooklyn',
      serviceTier: 'SBS',
    },
    headwayMinutes: 6,
    runTimeMinutes: 50,
    shapePoints: [
      { lat: 40.5772, lng: -73.9815 },
      { lat: 40.5985, lng: -73.9682 },
      { lat: 40.6125, lng: -73.9452 },
      { lat: 40.6312, lng: -73.9185 },
      { lat: 40.6525, lng: -73.8742 },
    ],
    stops: [
      { id: 'MTA_308201', lat: 40.5772, lon: -73.9815, direction: 'E', name: 'STILLWELL AV / MERMAID AV (CONEY ISLAND)', code: '308201', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B82+'] },
      { id: 'MTA_308205', lat: 40.6125, lon: -73.9452, direction: 'E', name: 'KINGS HWY / NOSTRAND AV', code: '308205', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B82+'] },
      { id: 'MTA_308209', lat: 40.6525, lon: -73.8742, direction: 'E', name: 'PENNSYLVANIA AV / FLATLANDS (SPRING CRK)', code: '308209', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B82+'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '6402', direction: '0', initialOffset: 0.28, coachType: 'Articulated 60ft', baseSpeedMph: 16.2, adherenceSeconds: 15, passengerLoad: 72, capacity: 110, blockSuffix: 'B82-01' },
      { vehicleNumber: '6419', direction: '1', initialOffset: 0.72, coachType: 'Articulated 60ft', baseSpeedMph: 15.5, adherenceSeconds: -30, passengerLoad: 80, capacity: 110, blockSuffix: 'B82-05' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_B38',
      shortName: 'B38',
      longName: 'Downtown Brooklyn Cadman Plaza - Ridgewood Metropolitan Ave',
      description: 'Via Fulton St / DeKalb Ave / Lafayette Ave / Seneca Ave Corridor',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: '10B981',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'GA',
      borough: 'Brooklyn',
      serviceTier: 'LIMITED',
    },
    headwayMinutes: 6,
    runTimeMinutes: 42,
    shapePoints: [
      { lat: 40.6962, lng: -73.9908 },
      { lat: 40.6922, lng: -73.9875 },
      { lat: 40.6888, lng: -73.9812 },
      { lat: 40.6885, lng: -73.9735 },
      { lat: 40.6898, lng: -73.9602 },
      { lat: 40.6912, lng: -73.9515 },
      { lat: 40.6928, lng: -73.9445 },
      { lat: 40.6952, lng: -73.9312 },
      { lat: 40.7022, lng: -73.9198 },
      { lat: 40.7018, lng: -73.9112 },
      { lat: 40.7068, lng: -73.9058 },
      { lat: 40.7112, lng: -73.9042 },
    ],
    stops: [
      { id: 'MTA_303801', lat: 40.6962, lon: -73.9908, direction: 'E', name: 'CADMAN PLAZA W / TILLARY ST (DOWNTOWN BROOKLYN)', code: '303801', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B38'] },
      { id: 'MTA_303802', lat: 40.6938, lon: -73.9902, direction: 'E', name: 'COURT ST / JORALEMON ST (BOROUGH HALL 2/3/4/5/R)', code: '303802', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B38'] },
      { id: 'MTA_303803', lat: 40.6922, lon: -73.9875, direction: 'E', name: 'FULTON ST / JAY ST (METROTECH A/C/F/R SUBWAY)', code: '303803', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B38'] },
      { id: 'MTA_303804', lat: 40.6888, lon: -73.9812, direction: 'E', name: 'DEKALB AV / FLATBUSH AV EXT (DEKALB AV B/Q/R)', code: '303804', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B38'] },
      { id: 'MTA_303805', lat: 40.6892, lon: -73.9685, direction: 'E', name: 'DEKALB AV / VANDERBILT AV (FORT GREENE)', code: '303805', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B38'] },
      { id: 'MTA_303806', lat: 40.6898, lon: -73.9602, direction: 'E', name: 'DEKALB AV / CLASSON AV (G SUBWAY / PRATT)', code: '303806', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B38'] },
      { id: 'MTA_303807', lat: 40.6912, lon: -73.9515, direction: 'E', name: 'DEKALB AV / NOSTRAND AV (BEDFORD-NOSTRAND G)', code: '303807', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B38'] },
      { id: 'MTA_303808', lat: 40.6928, lon: -73.9445, direction: 'E', name: 'DEKALB AV / TOMPKINS AV', code: '303808', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B38'] },
      { id: 'MTA_303809', lat: 40.6952, lon: -73.9312, direction: 'E', name: 'DEKALB AV / BROADWAY (KOSCIUSZKO ST J SUBWAY)', code: '303809', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B38'] },
      { id: 'MTA_303810', lat: 40.7022, lon: -73.9198, direction: 'E', name: 'DEKALB AV / WYCKOFF AV (DEKALB AV L SUBWAY)', code: '303810', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B38'] },
      { id: 'MTA_303811', lat: 40.7018, lon: -73.9112, direction: 'E', name: 'SENECA AV / CORNELIA ST (SENECA AV M SUBWAY)', code: '303811', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B38'] },
      { id: 'MTA_303812', lat: 40.7112, lon: -73.9042, direction: 'E', name: 'METROPOLITAN AV / STARR ST (RIDGEWOOD TERMINAL)', code: '303812', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B38'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '7504', direction: '0', initialOffset: 0.16, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 13.8, adherenceSeconds: 10, passengerLoad: 48, capacity: 75, blockSuffix: 'B38-01' },
      { vehicleNumber: '7511', direction: '1', initialOffset: 0.42, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 14.2, adherenceSeconds: -12, passengerLoad: 51, capacity: 75, blockSuffix: 'B38-03' },
      { vehicleNumber: '7518', direction: '0', initialOffset: 0.68, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 12.9, adherenceSeconds: -25, passengerLoad: 53, capacity: 75, blockSuffix: 'B38-06' },
      { vehicleNumber: '7526', direction: '1', initialOffset: 0.86, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 13.5, adherenceSeconds: 5, passengerLoad: 44, capacity: 75, blockSuffix: 'B38-08' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_B63',
      shortName: 'B63',
      longName: 'Pier 6 Brooklyn Bridge Park - Bay Ridge Shore Rd',
      description: 'Via 5th Avenue Brooklyn Spine',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: 'A855F7',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'JG',
      borough: 'Brooklyn',
      serviceTier: 'LOCAL',
    },
    headwayMinutes: 8,
    runTimeMinutes: 48,
    shapePoints: [
      { lat: 40.6912, lng: -73.9998 },
      { lat: 40.6782, lng: -73.9842 },
      { lat: 40.6558, lng: -74.0042 },
      { lat: 40.6212, lng: -74.0315 },
    ],
    stops: [
      { id: 'MTA_306301', lat: 40.6912, lon: -73.9998, direction: 'S', name: 'ATLANTIC AV / FURMAN ST (BK BRIDGE PARK)', code: '306301', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B63'] },
      { id: 'MTA_306305', lat: 40.6558, lon: -74.0042, direction: 'S', name: '5 AV / 36 ST (SUNSET PARK)', code: '306305', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B63'] },
      { id: 'MTA_306309', lat: 40.6212, lon: -74.0315, direction: 'S', name: '4 AV / 86 ST (BAY RIDGE SUBWAY)', code: '306309', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B63'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '7603', direction: '1', initialOffset: 0.29, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 14.1, adherenceSeconds: -15, passengerLoad: 44, capacity: 75, blockSuffix: 'B63-01' },
      { vehicleNumber: '7619', direction: '0', initialOffset: 0.64, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 14.8, adherenceSeconds: 20, passengerLoad: 50, capacity: 75, blockSuffix: 'B63-04' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_B1',
      shortName: 'B1',
      longName: 'Bay Ridge 4th Ave 87th St - Manhattan Beach Kingsborough CC',
      description: 'Via 86th St / Avenue X / Ocean Ave Corridor',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: 'F59E0B',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'UP',
      borough: 'Brooklyn',
      serviceTier: 'LOCAL',
    },
    headwayMinutes: 8,
    runTimeMinutes: 44,
    shapePoints: [
      { lat: 40.6212, lng: -74.0315 },
      { lat: 40.6025, lng: -73.9982 },
      { lat: 40.5925, lng: -73.9682 },
      { lat: 40.5785, lng: -73.9385 },
    ],
    stops: [
      { id: 'MTA_300101', lat: 40.6212, lon: -74.0315, direction: 'E', name: '4 AV / 87 ST (BAY RIDGE)', code: '300101', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B1'] },
      { id: 'MTA_300105', lat: 40.5785, lon: -73.9385, direction: 'E', name: 'ORIENTAL BLVD / MACKENZIE (KINGSBOROUGH)', code: '300105', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B1'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '7732', direction: '0', initialOffset: 0.33, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 15.6, adherenceSeconds: 0, passengerLoad: 46, capacity: 75, blockSuffix: 'B1-02' },
      { vehicleNumber: '7745', direction: '1', initialOffset: 0.78, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 16.1, adherenceSeconds: -20, passengerLoad: 41, capacity: 75, blockSuffix: 'B1-05' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_B26',
      shortName: 'B26',
      longName: 'Downtown Brooklyn Cadman Plaza - Ridgewood Terminal',
      description: 'Via Fulton St / Halsey St / Wyckoff Ave Corridor',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: '3B82F6',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'FP',
      borough: 'Brooklyn',
      serviceTier: 'LOCAL',
    },
    headwayMinutes: 7,
    runTimeMinutes: 42,
    shapePoints: [
      { lat: 40.6942, lng: -73.9896 },
      { lat: 40.6865, lng: -73.9612 },
      { lat: 40.6835, lng: -73.9312 },
      { lat: 40.6925, lng: -73.9085 },
      { lat: 40.7072, lng: -73.8965 },
    ],
    stops: [
      { id: 'MTA_302601', lat: 40.6942, lon: -73.9896, direction: 'E', name: 'CADMAN PLAZA W / TILLARY ST (DOWNTOWN)', code: '302601', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B26'] },
      { id: 'MTA_302605', lat: 40.6835, lon: -73.9312, direction: 'E', name: 'HALSEY ST / THROOP AV (BED-STUY)', code: '302605', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B26'] },
      { id: 'MTA_302609', lat: 40.7072, lon: -73.8965, direction: 'E', name: 'FRESH POND RD / 67 AV (FRESH POND DEPOT)', code: '302609', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B26'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '7104', direction: '1', initialOffset: 0.26, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 13.9, adherenceSeconds: 10, passengerLoad: 47, capacity: 75, blockSuffix: 'B26-01' },
      { vehicleNumber: '7118', direction: '0', initialOffset: 0.74, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 14.5, adherenceSeconds: -20, passengerLoad: 52, capacity: 75, blockSuffix: 'B26-04' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_B83',
      shortName: 'B83',
      longName: 'Spring Creek Starrett City - Broadway Junction Transit Center',
      description: 'Via Pennsylvania Ave / Van Sinderen Ave South Brooklyn Connector',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: 'EC4899',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'SC',
      borough: 'Brooklyn',
      serviceTier: 'LOCAL',
    },
    headwayMinutes: 8,
    runTimeMinutes: 32,
    shapePoints: [
      { lat: 40.6442, lng: -73.8825 },
      { lat: 40.6525, lng: -73.8742 },
      { lat: 40.6655, lng: -73.8895 },
      { lat: 40.6785, lng: -73.9042 },
    ],
    stops: [
      { id: 'MTA_308301', lat: 40.6442, lon: -73.8825, direction: 'N', name: 'SEAVIEW AV / PENNSYLVANIA AV (STARRETT CITY)', code: '308301', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B83'] },
      { id: 'MTA_308305', lat: 40.6525, lon: -73.8742, direction: 'N', name: 'FLATLANDS AV / 105 ST (SPRING CREEK DEPOT)', code: '308305', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B83'] },
      { id: 'MTA_308309', lat: 40.6785, lon: -73.9042, direction: 'N', name: 'BROADWAY JUNCTION / VAN SINDEREN AV (A/C/J/L)', code: '308309', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B83'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '7205', direction: '1', initialOffset: 0.35, coachType: 'Battery-Electric 40ft', baseSpeedMph: 15.2, adherenceSeconds: -10, passengerLoad: 39, capacity: 75, blockSuffix: 'B83-02' },
      { vehicleNumber: '7222', direction: '0', initialOffset: 0.82, coachType: 'Battery-Electric 40ft', baseSpeedMph: 16.0, adherenceSeconds: 15, passengerLoad: 43, capacity: 75, blockSuffix: 'B83-06' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_B12',
      shortName: 'B12',
      longName: 'Lefferts Gardens Ocean Ave - East New York Alabama Ave',
      description: 'Via Clarkson Ave / Albany Ave / East New York Ave Cross-Borough',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: '6366F1',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'ENY',
      borough: 'Brooklyn',
      serviceTier: 'LOCAL',
    },
    headwayMinutes: 8,
    runTimeMinutes: 38,
    shapePoints: [
      { lat: 40.6565, lng: -73.9595 },
      { lat: 40.6582, lng: -73.9382 },
      { lat: 40.6652, lng: -73.9182 },
      { lat: 40.6785, lng: -73.8992 },
    ],
    stops: [
      { id: 'MTA_301201', lat: 40.6565, lon: -73.9595, direction: 'E', name: 'OCEAN AV / PARKISDE AV (Q SUBWAY)', code: '301201', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B12'] },
      { id: 'MTA_301205', lat: 40.6652, lon: -73.9182, direction: 'E', name: 'EAST NEW YORK AV / UTICA AV (CROW HILL)', code: '301205', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B12'] },
      { id: 'MTA_301209', lat: 40.6785, lon: -73.8992, direction: 'E', name: 'ALABAMA AV / FULTON ST (EAST NEW YORK DEPOT J/Z)', code: '301209', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B12'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '7302', direction: '1', initialOffset: 0.28, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 14.5, adherenceSeconds: -5, passengerLoad: 48, capacity: 75, blockSuffix: 'B12-01' },
      { vehicleNumber: '7319', direction: '0', initialOffset: 0.73, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 15.0, adherenceSeconds: 15, passengerLoad: 53, capacity: 75, blockSuffix: 'B12-04' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_B62',
      shortName: 'B62',
      longName: 'Downtown Brooklyn Smith St - Astoria 27th Ave',
      description: 'Smith St & Livingston St (Downtown Brooklyn) → Jay St → Gold St / York St / Navy St → Park Ave (Navy Yard) → Classon/Kent/Bedford Ave (NB) & Driggs/Roebling/Williamsburg St W (SB) → Manhattan Ave (Greenpoint) → Pulaski Bridge → Jackson Ave → 21st St (LIC/Astoria) → 30th Ave → 8th St → 27th Ave & 2nd St (Astoria Houses)',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: '065F46',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'GA',
      borough: 'Brooklyn',
      serviceTier: 'LOCAL',
    },
    headwayMinutes: 9,
    runTimeMinutes: 56,
    shapePoints: [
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
    stops: [
      { id: 'MTA_308277', lat: 40.690703, lon: -73.987700, direction: 'N', name: 'SMITH ST / LIVINGSTON ST (DOWNTOWN BROOKLYN)', code: '308277', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_306960', lat: 40.691711, lon: -73.987250, direction: 'N', name: 'JAY ST / FULTON ST (JAY ST-METROTECH A/C/F/R)', code: '306960', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_307493', lat: 40.695976, lon: -73.986768, direction: 'E', name: 'TILLARY ST / JAY ST (METROTECH NORTH)', code: '307493', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_307998', lat: 40.696427, lon: -73.983131, direction: 'N', name: 'GOLD ST / TILLARY ST (DOWNTOWN BROOKLYN)', code: '307998', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_307039', lat: 40.700329, lon: -73.982855, direction: 'N', name: 'GOLD ST / SANDS ST (VINEGAR HILL)', code: '307039', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_306952', lat: 40.701307, lon: -73.982436, direction: 'E', name: 'YORK ST / GOLD ST (DUMBO - YORK ST F)', code: '306952', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_306801', lat: 40.699360, lon: -73.980590, direction: 'S', name: 'NAVY ST / SANDS ST (BROOKLYN NAVY YARD)', code: '306801', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_307943', lat: 40.697910, lon: -73.980641, direction: 'S', name: 'NAVY ST / NASSAU ST (NAVY YARD)', code: '307943', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_306953', lat: 40.696137, lon: -73.979899, direction: 'E', name: 'PARK AV / NAVY ST (FORT GREENE)', code: '306953', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_306813', lat: 40.695977, lon: -73.975939, direction: 'E', name: 'PARK AV / NORTH PORTLAND AV (NAVY YARD)', code: '306813', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_306755', lat: 40.695867, lon: -73.972961, direction: 'E', name: 'PARK AV / CARLTON AV (NAVY YARD)', code: '306755', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_306757', lat: 40.695759, lon: -73.969919, direction: 'E', name: 'PARK AV / VANDERBILT AV (NAVY YARD)', code: '306757', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_306759', lat: 40.695652, lon: -73.966898, direction: 'E', name: 'PARK AV / WASHINGTON AV (CLINTON HILL)', code: '306759', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_306760', lat: 40.695557, lon: -73.964969, direction: 'E', name: 'PARK AV / RYERSON ST (WALLABOUT)', code: '306760', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_306762', lat: 40.696521, lon: -73.961600, direction: 'N', name: 'CLASSON AV / PARK AV (WALLABOUT)', code: '306762', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_303813', lat: 40.698573, lon: -73.961729, direction: 'N', name: 'CLASSON AV / FLUSHING AV (WALLABOUT)', code: '303813', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_306763', lat: 40.700176, lon: -73.962071, direction: 'N', name: 'KENT AV / WILLIAMSBURG ST EAST', code: '306763', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_308048', lat: 40.701222, lon: -73.963400, direction: 'N', name: 'KENT AV / HOOPER ST (SOUTH WILLIAMSBURG)', code: '308048', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_306765', lat: 40.702632, lon: -73.962800, direction: 'N', name: 'WYTHE AV / KEAP ST (SOUTH WILLIAMSBURG)', code: '306765', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_305139', lat: 40.703388, lon: -73.964695, direction: 'N', name: 'WYTHE AV / ROSS ST (SOUTH WILLIAMSBURG)', code: '305139', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_305140', lat: 40.705168, lon: -73.966508, direction: 'N', name: 'WYTHE AV / CLYMER ST (SOUTH WILLIAMSBURG)', code: '305140', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_305141', lat: 40.707160, lon: -73.965980, direction: 'E', name: 'DIVISION AV / BERRY ST (SOUTH WILLIAMSBURG)', code: '305141', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_308599', lat: 40.707504, lon: -73.961751, direction: 'E', name: 'DIVISION AV / LEE AV (SOUTH WILLIAMSBURG)', code: '308599', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_308600', lat: 40.707619, lon: -73.959851, direction: 'N', name: 'HAVEMEYER ST / DIVISION AV', code: '308600', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_302294', lat: 40.709362, lon: -73.960501, direction: 'W', name: 'BROADWAY / ROEBLING ST (WILLIAMSBURG BRIDGE PLAZA)', code: '302294', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_302297', lat: 40.710730, lon: -73.963616, direction: 'N', name: 'BEDFORD AV / BROADWAY (WILLIAMSBURG)', code: '302297', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_302298', lat: 40.712146, lon: -73.962724, direction: 'N', name: 'BEDFORD AV / S 4 ST (WILLIAMSBURG)', code: '302298', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_302299', lat: 40.713523, lon: -73.961861, direction: 'N', name: 'BEDFORD AV / S 2 ST (WILLIAMSBURG)', code: '302299', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_306806', lat: 40.714721, lon: -73.961019, direction: 'N', name: 'BEDFORD AV / GRAND ST (WILLIAMSBURG)', code: '306806', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_307616', lat: 40.715782, lon: -73.959844, direction: 'N', name: 'BEDFORD AV / N 3 ST (WILLIAMSBURG)', code: '307616', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_306808', lat: 40.716917, lon: -73.958627, direction: 'N', name: 'BEDFORD AV / N 5 ST (BEDFORD AV L SUBWAY)', code: '306808', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_308837', lat: 40.718383, lon: -73.957057, direction: 'N', name: 'BEDFORD AV / N 8 ST (WILLIAMSBURG)', code: '308837', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_306810', lat: 40.719151, lon: -73.956234, direction: 'N', name: 'BEDFORD AV / N 9 ST (WILLIAMSBURG)', code: '306810', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_307578', lat: 40.720221, lon: -73.955083, direction: 'N', name: 'BEDFORD AV / N 11 ST (MCCARREN PARK)', code: '307578', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_308853', lat: 40.723668, lon: -73.950877, direction: 'N', name: 'NASSAU AV / MANHATTAN AV (NASSAU AV G SUBWAY)', code: '308853', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_305155', lat: 40.725769, lon: -73.951846, direction: 'N', name: 'MANHATTAN AV / NORMAN AV (GREENPOINT)', code: '305155', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_305156', lat: 40.727417, lon: -73.952790, direction: 'N', name: 'MANHATTAN AV / MESEROLE AV (GREENPOINT)', code: '305156', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_305157', lat: 40.728435, lon: -73.953370, direction: 'N', name: 'MANHATTAN AV / CALYER ST (GREENPOINT)', code: '305157', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_305159', lat: 40.730535, lon: -73.954220, direction: 'N', name: 'MANHATTAN AV / GREENPOINT AV (GREENPOINT AV G)', code: '305159', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_308186', lat: 40.732637, lon: -73.954599, direction: 'N', name: 'MANHATTAN AV / INDIA ST (GREENPOINT)', code: '308186', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_308674', lat: 40.733700, lon: -73.954622, direction: 'E', name: 'GREEN ST / MANHATTAN AV (GREENPOINT)', code: '308674', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_305162', lat: 40.734565, lon: -73.952273, direction: 'N', name: 'MCGUINNESS BLVD / FREEMAN ST (PULASKI BRIDGE)', code: '305162', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_503963', lat: 40.743667, lon: -73.950278, direction: 'N', name: 'JACKSON AV / 11 ST (HUNTERS POINT AV 7 / LIRR)', code: '503963', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_505530', lat: 40.748250, lon: -73.947210, direction: 'N', name: '21 ST / 44 DR (COURT SQ WEST)', code: '505530', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_550658', lat: 40.751962, lon: -73.944204, direction: 'N', name: '21 ST / QUEENS PLZ SOUTH (LIC E/M/R/7/N/W)', code: '550658', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_550670', lat: 40.754086, lon: -73.942186, direction: 'N', name: '21 ST / 41 AV (21 ST-QUEENSBRIDGE F)', code: '550670', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_505413', lat: 40.757715, lon: -73.938786, direction: 'N', name: '21 ST / 38 AV (LONG ISLAND CITY)', code: '505413', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_550680', lat: 40.761199, lon: -73.935385, direction: 'N', name: '21 ST / 35 AV (RAVENSWOOD)', code: '550680', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_553040', lat: 40.765429, lon: -73.931349, direction: 'N', name: '21 ST / BROADWAY (ASTORIA)', code: '553040', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_550523', lat: 40.770126, lon: -73.928178, direction: 'W', name: '30 AV / 21 ST (ASTORIA)', code: '550523', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_552988', lat: 40.772953, lon: -73.932424, direction: 'N', name: '8 ST / ASTORIA BLVD (ASTORIA)', code: '552988', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      { id: 'MTA_553049', lat: 40.775350, lon: -73.935122, direction: 'W', name: '27 AV / 2 ST (ASTORIA HOUSES TERMINAL)', code: '553049', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
    ],
    directionalStops: {
      '0': [
        { id: 'MTA_308277', lat: 40.690703, lon: -73.987700, direction: 'N', name: 'SMITH ST / LIVINGSTON ST (DOWNTOWN BROOKLYN)', code: '308277', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_306960', lat: 40.691711, lon: -73.987250, direction: 'N', name: 'JAY ST / FULTON ST (JAY ST-METROTECH A/C/F/R)', code: '306960', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_307493', lat: 40.695976, lon: -73.986768, direction: 'E', name: 'TILLARY ST / JAY ST (METROTECH NORTH)', code: '307493', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_307998', lat: 40.696427, lon: -73.983131, direction: 'N', name: 'GOLD ST / TILLARY ST (DOWNTOWN BROOKLYN)', code: '307998', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_307039', lat: 40.700329, lon: -73.982855, direction: 'N', name: 'GOLD ST / SANDS ST (VINEGAR HILL)', code: '307039', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_306952', lat: 40.701307, lon: -73.982436, direction: 'E', name: 'YORK ST / GOLD ST (DUMBO - YORK ST F)', code: '306952', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_306801', lat: 40.699360, lon: -73.980590, direction: 'S', name: 'NAVY ST / SANDS ST (BROOKLYN NAVY YARD)', code: '306801', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_307943', lat: 40.697910, lon: -73.980641, direction: 'S', name: 'NAVY ST / NASSAU ST (NAVY YARD)', code: '307943', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_306953', lat: 40.696137, lon: -73.979899, direction: 'E', name: 'PARK AV / NAVY ST (FORT GREENE)', code: '306953', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_306813', lat: 40.695977, lon: -73.975939, direction: 'E', name: 'PARK AV / NORTH PORTLAND AV (NAVY YARD)', code: '306813', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_306755', lat: 40.695867, lon: -73.972961, direction: 'E', name: 'PARK AV / CARLTON AV (NAVY YARD)', code: '306755', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_306757', lat: 40.695759, lon: -73.969919, direction: 'E', name: 'PARK AV / VANDERBILT AV (NAVY YARD)', code: '306757', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_306759', lat: 40.695652, lon: -73.966898, direction: 'E', name: 'PARK AV / WASHINGTON AV (CLINTON HILL)', code: '306759', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_306760', lat: 40.695557, lon: -73.964969, direction: 'E', name: 'PARK AV / RYERSON ST (WALLABOUT)', code: '306760', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_306762', lat: 40.696521, lon: -73.961600, direction: 'N', name: 'CLASSON AV / PARK AV (WALLABOUT)', code: '306762', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_303813', lat: 40.698573, lon: -73.961729, direction: 'N', name: 'CLASSON AV / FLUSHING AV (WALLABOUT)', code: '303813', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_306763', lat: 40.700176, lon: -73.962071, direction: 'N', name: 'KENT AV / WILLIAMSBURG ST EAST', code: '306763', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_308048', lat: 40.701222, lon: -73.963400, direction: 'N', name: 'KENT AV / HOOPER ST (SOUTH WILLIAMSBURG)', code: '308048', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_306765', lat: 40.702632, lon: -73.962800, direction: 'N', name: 'WYTHE AV / KEAP ST (SOUTH WILLIAMSBURG)', code: '306765', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_305139', lat: 40.703388, lon: -73.964695, direction: 'N', name: 'WYTHE AV / ROSS ST (SOUTH WILLIAMSBURG)', code: '305139', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_305140', lat: 40.705168, lon: -73.966508, direction: 'N', name: 'WYTHE AV / CLYMER ST (SOUTH WILLIAMSBURG)', code: '305140', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_305141', lat: 40.707160, lon: -73.965980, direction: 'E', name: 'DIVISION AV / BERRY ST (SOUTH WILLIAMSBURG)', code: '305141', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_308599', lat: 40.707504, lon: -73.961751, direction: 'E', name: 'DIVISION AV / LEE AV (SOUTH WILLIAMSBURG)', code: '308599', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_308600', lat: 40.707619, lon: -73.959851, direction: 'N', name: 'HAVEMEYER ST / DIVISION AV', code: '308600', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_302294', lat: 40.709362, lon: -73.960501, direction: 'W', name: 'BROADWAY / ROEBLING ST (WILLIAMSBURG BRIDGE PLAZA)', code: '302294', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_302297', lat: 40.710730, lon: -73.963616, direction: 'N', name: 'BEDFORD AV / BROADWAY (WILLIAMSBURG)', code: '302297', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_302298', lat: 40.712146, lon: -73.962724, direction: 'N', name: 'BEDFORD AV / S 4 ST (WILLIAMSBURG)', code: '302298', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_302299', lat: 40.713523, lon: -73.961861, direction: 'N', name: 'BEDFORD AV / S 2 ST (WILLIAMSBURG)', code: '302299', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_306806', lat: 40.714721, lon: -73.961019, direction: 'N', name: 'BEDFORD AV / GRAND ST (WILLIAMSBURG)', code: '306806', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_307616', lat: 40.715782, lon: -73.959844, direction: 'N', name: 'BEDFORD AV / N 3 ST (WILLIAMSBURG)', code: '307616', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_306808', lat: 40.716917, lon: -73.958627, direction: 'N', name: 'BEDFORD AV / N 5 ST (BEDFORD AV L SUBWAY)', code: '306808', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_308837', lat: 40.718383, lon: -73.957057, direction: 'N', name: 'BEDFORD AV / N 8 ST (WILLIAMSBURG)', code: '308837', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_306810', lat: 40.719151, lon: -73.956234, direction: 'N', name: 'BEDFORD AV / N 9 ST (WILLIAMSBURG)', code: '306810', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_307578', lat: 40.720221, lon: -73.955083, direction: 'N', name: 'BEDFORD AV / N 11 ST (MCCARREN PARK)', code: '307578', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_308853', lat: 40.723668, lon: -73.950877, direction: 'N', name: 'NASSAU AV / MANHATTAN AV (NASSAU AV G SUBWAY)', code: '308853', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_305155', lat: 40.725769, lon: -73.951846, direction: 'N', name: 'MANHATTAN AV / NORMAN AV (GREENPOINT)', code: '305155', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_305156', lat: 40.727417, lon: -73.952790, direction: 'N', name: 'MANHATTAN AV / MESEROLE AV (GREENPOINT)', code: '305156', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_305157', lat: 40.728435, lon: -73.953370, direction: 'N', name: 'MANHATTAN AV / CALYER ST (GREENPOINT)', code: '305157', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_305159', lat: 40.730535, lon: -73.954220, direction: 'N', name: 'MANHATTAN AV / GREENPOINT AV (GREENPOINT AV G)', code: '305159', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_308186', lat: 40.732637, lon: -73.954599, direction: 'N', name: 'MANHATTAN AV / INDIA ST (GREENPOINT)', code: '308186', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_308674', lat: 40.733700, lon: -73.954622, direction: 'E', name: 'GREEN ST / MANHATTAN AV (GREENPOINT)', code: '308674', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_305162', lat: 40.734565, lon: -73.952273, direction: 'N', name: 'MCGUINNESS BLVD / FREEMAN ST (PULASKI BRIDGE)', code: '305162', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_503963', lat: 40.743667, lon: -73.950278, direction: 'N', name: 'JACKSON AV / 11 ST (HUNTERS POINT AV 7 / LIRR)', code: '503963', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_505530', lat: 40.748250, lon: -73.947210, direction: 'N', name: '21 ST / 44 DR (COURT SQ WEST)', code: '505530', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_550658', lat: 40.751962, lon: -73.944204, direction: 'N', name: '21 ST / QUEENS PLZ SOUTH (LIC E/M/R/7/N/W)', code: '550658', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_550670', lat: 40.754086, lon: -73.942186, direction: 'N', name: '21 ST / 41 AV (21 ST-QUEENSBRIDGE F)', code: '550670', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_505413', lat: 40.757715, lon: -73.938786, direction: 'N', name: '21 ST / 38 AV (LONG ISLAND CITY)', code: '505413', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_550680', lat: 40.761199, lon: -73.935385, direction: 'N', name: '21 ST / 35 AV (RAVENSWOOD)', code: '550680', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_553040', lat: 40.765429, lon: -73.931349, direction: 'N', name: '21 ST / BROADWAY (ASTORIA)', code: '553040', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_550523', lat: 40.770126, lon: -73.928178, direction: 'W', name: '30 AV / 21 ST (ASTORIA)', code: '550523', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_552988', lat: 40.772953, lon: -73.932424, direction: 'N', name: '8 ST / ASTORIA BLVD (ASTORIA)', code: '552988', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_553049', lat: 40.775350, lon: -73.935122, direction: 'W', name: '27 AV / 2 ST (ASTORIA HOUSES TERMINAL)', code: '553049', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      ],
      '1': [
        { id: 'MTA_553050', lat: 40.775136, lon: -73.934985, direction: 'E', name: '27 AV / 2 ST (ASTORIA HOUSES TERMINAL)', code: '553050', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_552987', lat: 40.772756, lon: -73.932703, direction: 'S', name: '8 ST / ASTORIA BLVD (ASTORIA)', code: '552987', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_550689', lat: 40.769676, lon: -73.928113, direction: 'S', name: '21 ST / 30 AV (ASTORIA)', code: '550689', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_550685', lat: 40.765371, lon: -73.931688, direction: 'S', name: '21 ST / BROADWAY (ASTORIA)', code: '550685', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_550681', lat: 40.761117, lon: -73.935761, direction: 'S', name: '21 ST / 35 AV (RAVENSWOOD)', code: '550681', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_505412', lat: 40.757004, lon: -73.939750, direction: 'S', name: '21 ST / 38 AV (LONG ISLAND CITY)', code: '505412', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_550671', lat: 40.754176, lon: -73.942286, direction: 'S', name: '21 ST / 41 AV (21 ST-QUEENSBRIDGE F)', code: '550671', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_505511', lat: 40.751786, lon: -73.944731, direction: 'S', name: '21 ST / QUEENS PLAZA SOUTH (LIC E/M/R/7/N/W)', code: '505511', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_551923', lat: 40.747794, lon: -73.947564, direction: 'S', name: '21 ST / 44 DR (COURT SQ WEST)', code: '551923', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_504416', lat: 40.744393, lon: -73.949152, direction: 'S', name: 'JACKSON AV / 47 AV (COURT SQ-23 ST)', code: '504416', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_305166', lat: 40.734736, lon: -73.952529, direction: 'S', name: 'MCGUINNESS BLVD / FREEMAN ST (PULASKI BRIDGE)', code: '305166', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_305167', lat: 40.734065, lon: -73.954997, direction: 'S', name: 'MANHATTAN AV / FREEMAN ST (GREENPOINT)', code: '305167', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_308188', lat: 40.732402, lon: -73.954724, direction: 'S', name: 'MANHATTAN AV / INDIA ST (GREENPOINT)', code: '308188', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_305170', lat: 40.729832, lon: -73.954159, direction: 'S', name: 'MANHATTAN AV / GREENPOINT AV (GREENPOINT AV G)', code: '305170', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_305171', lat: 40.727818, lon: -73.953172, direction: 'S', name: 'MANHATTAN AV / CALYER ST (GREENPOINT)', code: '305171', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_305172', lat: 40.726763, lon: -73.952574, direction: 'S', name: 'MANHATTAN AV / MESEROLE AV (GREENPOINT)', code: '305172', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_305173', lat: 40.725111, lon: -73.951630, direction: 'S', name: 'MANHATTAN AV / NORMAN AV (GREENPOINT)', code: '305173', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_305174', lat: 40.723452, lon: -73.950693, direction: 'S', name: 'MANHATTAN AV / NASSAU AV (NASSAU AV G SUBWAY)', code: '305174', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_305175', lat: 40.722292, lon: -73.950016, direction: 'S', name: 'MANHATTAN AV / DRIGGS AV (MCCARREN PARK)', code: '305175', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_305177', lat: 40.720497, lon: -73.952610, direction: 'S', name: 'DRIGGS AV / UNION AV (MCCARREN PARK)', code: '305177', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_305179', lat: 40.719035, lon: -73.954376, direction: 'S', name: 'DRIGGS AV / N 11 ST (WILLIAMSBURG)', code: '305179', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_307798', lat: 40.717935, lon: -73.955549, direction: 'S', name: 'DRIGGS AV / N 9 ST (WILLIAMSBURG)', code: '307798', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_305181', lat: 40.716878, lon: -73.956671, direction: 'S', name: 'DRIGGS AV / N 7 ST (BEDFORD AV L SUBWAY)', code: '305181', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_305182', lat: 40.715175, lon: -73.958516, direction: 'S', name: 'DRIGGS AV / N 4 ST (WILLIAMSBURG)', code: '305182', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_305183', lat: 40.713630, lon: -73.960050, direction: 'S', name: 'DRIGGS AV / GRAND ST (WILLIAMSBURG)', code: '305183', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_304940', lat: 40.712461, lon: -73.960787, direction: 'S', name: 'DRIGGS AV / S 2 ST (WILLIAMSBURG)', code: '304940', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_305185', lat: 40.711100, lon: -73.961653, direction: 'S', name: 'DRIGGS AV / S 4 ST (WILLIAMSBURG)', code: '305185', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_305186', lat: 40.710029, lon: -73.962321, direction: 'S', name: 'DRIGGS AV / BROADWAY (WILLIAMSBURG)', code: '305186', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_308601', lat: 40.708983, lon: -73.960945, direction: 'S', name: 'ROEBLING ST / S 8 ST (WILLIAMSBURG BRIDGE PLAZA)', code: '308601', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_308602', lat: 40.707708, lon: -73.962213, direction: 'W', name: 'DIVISION AV / DRIGGS AV (SOUTH WILLIAMSBURG)', code: '308602', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_308603', lat: 40.707243, lon: -73.966206, direction: 'W', name: 'DIVISION AV / BERRY ST (SOUTH WILLIAMSBURG)', code: '308603', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_305191', lat: 40.704836, lon: -73.966339, direction: 'S', name: 'WYTHE AV / CLYMER ST (SOUTH WILLIAMSBURG)', code: '305191', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_305192', lat: 40.702869, lon: -73.964078, direction: 'S', name: 'WYTHE AV / ROSS ST (SOUTH WILLIAMSBURG)', code: '305192', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_306948', lat: 40.701688, lon: -73.961608, direction: 'S', name: 'WYTHE AV / WILLIAMSBURG ST WEST', code: '306948', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_308594', lat: 40.700323, lon: -73.962197, direction: 'S', name: 'WILLIAMSBURG ST W / KENT AV (WALLABOUT)', code: '308594', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_306954', lat: 40.695983, lon: -73.965359, direction: 'W', name: 'PARK AV / RYERSON ST (WALLABOUT)', code: '306954', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_306777', lat: 40.696052, lon: -73.967854, direction: 'W', name: 'PARK AV / WASHINGTON AV (CLINTON HILL)', code: '306777', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_306778', lat: 40.696165, lon: -73.970883, direction: 'W', name: 'PARK AV / VANDERBILT AV (NAVY YARD)', code: '306778', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_306779', lat: 40.696279, lon: -73.973902, direction: 'W', name: 'PARK AV / CARLTON AV (NAVY YARD)', code: '306779', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_306814', lat: 40.696406, lon: -73.976880, direction: 'W', name: 'PARK AV / NORTH PORTLAND AV (NAVY YARD)', code: '306814', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_308958', lat: 40.696523, lon: -73.980231, direction: 'N', name: 'PARK AV / NAVY ST (FORT GREENE)', code: '308958', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_308828', lat: 40.699805, lon: -73.980403, direction: 'N', name: 'NAVY ST / SANDS ST (BROOKLYN NAVY YARD)', code: '308828', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_306834', lat: 40.701369, lon: -73.981239, direction: 'W', name: 'YORK ST / NAVY ST (VINEGAR HILL)', code: '306834', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_306796', lat: 40.701066, lon: -73.982897, direction: 'S', name: 'GOLD ST / YORK ST (DUMBO - YORK ST F)', code: '306796', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_307995', lat: 40.699462, lon: -73.983031, direction: 'S', name: 'GOLD ST / SANDS ST (VINEGAR HILL)', code: '307995', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_307996', lat: 40.696228, lon: -73.983279, direction: 'W', name: 'GOLD ST / TILLARY ST (DOWNTOWN BROOKLYN)', code: '307996', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_307426', lat: 40.695699, lon: -73.987196, direction: 'S', name: 'JAY ST / TILLARY ST (METROTECH NORTH)', code: '307426', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_302445', lat: 40.692314, lon: -73.987319, direction: 'S', name: 'JAY ST / WILLOUGHBY ST (JAY ST-METROTECH A/C/F/R)', code: '302445', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
        { id: 'MTA_306798', lat: 40.690609, lon: -73.987879, direction: 'S', name: 'SMITH ST / LIVINGSTON ST (DOWNTOWN BROOKLYN)', code: '306798', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B62'] },
      ],
    },
    fleetSeeds: [
      { vehicleNumber: '7331', direction: '1', initialOffset: 0.19, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 14.8, adherenceSeconds: 0, passengerLoad: 46, capacity: 75, blockSuffix: 'B62-01' },
      { vehicleNumber: '7339', direction: '0', initialOffset: 0.44, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 15.1, adherenceSeconds: 10, passengerLoad: 39, capacity: 75, blockSuffix: 'B62-03' },
      { vehicleNumber: '7348', direction: '1', initialOffset: 0.71, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 15.3, adherenceSeconds: -15, passengerLoad: 50, capacity: 75, blockSuffix: 'B62-05' },
      { vehicleNumber: '7354', direction: '0', initialOffset: 0.89, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 14.4, adherenceSeconds: -5, passengerLoad: 42, capacity: 75, blockSuffix: 'B62-07' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_B57',
      shortName: 'B57',
      longName: 'Red Hook Beard St - Maspeth Grand Avenue Depot',
      description: 'Via Court St / Smith St / Jay St / Flushing Ave / Navy Yard Corridor',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: 'F59E0B',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'GA',
      borough: 'Brooklyn',
      serviceTier: 'LOCAL',
    },
    headwayMinutes: 8,
    runTimeMinutes: 48,
    shapePoints: [
      { lat: 40.6712, lng: -74.0125 },
      { lat: 40.6768, lng: -73.9992 },
      { lat: 40.6862, lng: -73.9928 },
      { lat: 40.6932, lng: -73.9872 },
      { lat: 40.6982, lng: -73.9788 },
      { lat: 40.6985, lng: -73.9625 },
      { lat: 40.6995, lng: -73.9568 },
      { lat: 40.7008, lng: -73.9422 },
      { lat: 40.7038, lng: -73.9368 },
      { lat: 40.7098, lng: -73.9288 },
      { lat: 40.7185, lng: -73.9212 },
    ],
    stops: [
      { id: 'MTA_305701', lat: 40.6712, lon: -74.0125, direction: 'E', name: 'BEARD ST / VAN BRUNT ST (RED HOOK IKEA TERMINAL)', code: '305701', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B57'] },
      { id: 'MTA_305702', lat: 40.6752, lon: -74.0035, direction: 'E', name: 'LORRAINE ST / CLINTON ST (RED HOOK)', code: '305702', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B57'] },
      { id: 'MTA_305703', lat: 40.6768, lon: -73.9992, direction: 'E', name: 'COURT ST / W 9 ST (SMITH-9 STS F/G SUBWAY)', code: '305703', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B57'] },
      { id: 'MTA_305704', lat: 40.6805, lon: -73.9958, direction: 'E', name: 'COURT ST / PRESIDENT ST (CARROLL ST F/G SUBWAY)', code: '305704', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B57'] },
      { id: 'MTA_305705', lat: 40.6862, lon: -73.9928, direction: 'E', name: 'COURT ST / BERGEN ST (BERGEN ST F/G SUBWAY)', code: '305705', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B57'] },
      { id: 'MTA_305706', lat: 40.6922, lon: -73.9905, direction: 'E', name: 'COURT ST / JORALEMON ST (BOROUGH HALL 2/3/4/5/R)', code: '305706', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B57'] },
      { id: 'MTA_305707', lat: 40.6932, lon: -73.9872, direction: 'E', name: 'JAY ST / WILLOUGHBY ST (METROTECH A/C/F/R)', code: '305707', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B57'] },
      { id: 'MTA_305708', lat: 40.6982, lon: -73.9788, direction: 'E', name: 'FLUSHING AV / NAVY ST (BROOKLYN NAVY YARD)', code: '305708', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B57'] },
      { id: 'MTA_305709', lat: 40.6985, lon: -73.9625, direction: 'E', name: 'FLUSHING AV / CLASSON AV', code: '305709', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B57'] },
      { id: 'MTA_305710', lat: 40.6995, lon: -73.9568, direction: 'E', name: 'FLUSHING AV / BEDFORD AV (WILLIAMSBURG)', code: '305710', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B57'] },
      { id: 'MTA_305711', lat: 40.7008, lon: -73.9422, direction: 'E', name: 'FLUSHING AV / BROADWAY (FLUSHING AV J/M SUBWAY)', code: '305711', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B57'] },
      { id: 'MTA_305712', lat: 40.7062, lon: -73.9332, direction: 'E', name: 'FLUSHING AV / WYCKOFF AV (JEFFERSON ST L SUBWAY)', code: '305712', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B57'] },
      { id: 'MTA_305713', lat: 40.7185, lon: -73.9212, direction: 'E', name: 'GRAND AV / FLUSHING AV (MASPETH GRAND AVE DEPOT)', code: '305713', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B57'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '7410', direction: '0', initialOffset: 0.18, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 13.5, adherenceSeconds: 20, passengerLoad: 42, capacity: 75, blockSuffix: 'B57-01' },
      { vehicleNumber: '7416', direction: '1', initialOffset: 0.43, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 14.0, adherenceSeconds: -10, passengerLoad: 48, capacity: 75, blockSuffix: 'B57-03' },
      { vehicleNumber: '7422', direction: '0', initialOffset: 0.68, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 14.1, adherenceSeconds: -30, passengerLoad: 55, capacity: 75, blockSuffix: 'B57-05' },
      { vehicleNumber: '7429', direction: '1', initialOffset: 0.87, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 13.8, adherenceSeconds: 5, passengerLoad: 37, capacity: 75, blockSuffix: 'B57-07' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_B60',
      shortName: 'B60',
      longName: 'Washington Plaza - Canarsie Rockaway Pkwy',
      description: 'Via Montrose Ave / Wilson Ave / Rockaway Ave Spine',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: 'EC4899',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'FP',
      borough: 'Brooklyn',
      serviceTier: 'LOCAL',
    },
    headwayMinutes: 7,
    runTimeMinutes: 46,
    shapePoints: [
      { lat: 40.7095, lng: -73.9592 },
      { lat: 40.7075, lng: -73.9442 },
      { lat: 40.7015, lng: -73.9302 },
      { lat: 40.6955, lng: -73.9205 },
      { lat: 40.6862, lng: -73.9072 },
      { lat: 40.6782, lng: -73.9105 },
      { lat: 40.6682, lng: -73.9105 },
      { lat: 40.6562, lng: -73.9078 },
      { lat: 40.6468, lng: -73.9018 },
      { lat: 40.6365, lng: -73.8915 },
    ],
    stops: [
      { id: 'MTA_306001', lat: 40.7095, lon: -73.9592, direction: 'S', name: 'WASHINGTON PLAZA / WILLIAMSBURG BRIDGE (LANE 4)', code: '306001', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B60'] },
      { id: 'MTA_306002', lat: 40.7082, lon: -73.9555, direction: 'S', name: 'BROADWAY / HOOPER ST (HEWES ST J/M SUBWAY)', code: '306002', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B60'] },
      { id: 'MTA_306003', lat: 40.7075, lon: -73.9442, direction: 'S', name: 'MONTROSE AV / GRAHAM AV (MONTROSE AV L SUBWAY)', code: '306003', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B60'] },
      { id: 'MTA_306004', lat: 40.7015, lon: -73.9302, direction: 'S', name: 'WILSON AV / FLUSHING AV (MORGAN AV L)', code: '306004', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B60'] },
      { id: 'MTA_306005', lat: 40.6988, lon: -73.9245, direction: 'S', name: 'WILSON AV / MYRTLE AV (CENTRAL AV M SUBWAY)', code: '306005', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B60'] },
      { id: 'MTA_306006', lat: 40.6955, lon: -73.9205, direction: 'S', name: 'WILSON AV / DEKALB AV (BUSHWICK)', code: '306006', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B60'] },
      { id: 'MTA_306007', lat: 40.6885, lon: -73.9108, direction: 'S', name: 'WILSON AV / HALSEY ST (HALSEY ST L SUBWAY)', code: '306007', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B60'] },
      { id: 'MTA_306008', lat: 40.6835, lon: -73.9088, direction: 'S', name: 'ROCKAWAY AV / BROADWAY (CHAUNCEY ST J/Z SUBWAY)', code: '306008', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B60'] },
      { id: 'MTA_306009', lat: 40.6782, lon: -73.9105, direction: 'S', name: 'ROCKAWAY AV / FULTON ST (ROCKAWAY AV C SUBWAY)', code: '306009', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B60'] },
      { id: 'MTA_306010', lat: 40.6682, lon: -73.9105, direction: 'S', name: 'ROCKAWAY AV / PITKIN AV (BROWNSVILLE)', code: '306010', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B60'] },
      { id: 'MTA_306011', lat: 40.6625, lon: -73.9095, direction: 'S', name: 'ROCKAWAY AV / LIVONIA AV (3 / L SUBWAY TRANSFER)', code: '306011', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B60'] },
      { id: 'MTA_306012', lat: 40.6468, lon: -73.9018, direction: 'S', name: 'ROCKAWAY PKWY / GLENWOOD RD (CANARSIE L STATION)', code: '306012', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B60'] },
      { id: 'MTA_306013', lat: 40.6365, lon: -73.8915, direction: 'S', name: 'ROCKAWAY PKWY / SEAVIEW AV (CANARSIE PIER)', code: '306013', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B60'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '7602', direction: '1', initialOffset: 0.14, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 12.8, adherenceSeconds: -10, passengerLoad: 58, capacity: 75, blockSuffix: 'B60-01' },
      { vehicleNumber: '7609', direction: '0', initialOffset: 0.39, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 13.4, adherenceSeconds: 0, passengerLoad: 46, capacity: 75, blockSuffix: 'B60-03' },
      { vehicleNumber: '7615', direction: '1', initialOffset: 0.64, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 13.2, adherenceSeconds: 15, passengerLoad: 49, capacity: 75, blockSuffix: 'B60-05' },
      { vehicleNumber: '7624', direction: '0', initialOffset: 0.85, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 12.9, adherenceSeconds: -20, passengerLoad: 52, capacity: 75, blockSuffix: 'B60-07' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_B24',
      shortName: 'B24',
      longName: 'Greenpoint - Washington Plaza (Williamsburg Bridge Plaza)',
      description: 'Greenpoint Ave → Greenpoint Ave Bridge → Sunnyside 48th St → Kosciuszko Bridge / BQE → Meeker Ave → Kingsland Ave → Woodpoint Rd → Metropolitan Ave → Marcy Ave → Broadway → Washington Plaza',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: '06B6D4',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'GA',
      borough: 'Brooklyn',
      serviceTier: 'LOCAL',
    },
    headwayMinutes: 10,
    runTimeMinutes: 36,
    shapePoints: [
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
      { lat: 40.735130, lng: -73.935970 },
      { lat: 40.736282, lng: -73.932848 },
      { lat: 40.737508, lng: -73.930052 },
      { lat: 40.738653, lng: -73.927116 },
      { lat: 40.740474, lng: -73.922945 },
      { lat: 40.741375, lng: -73.920951 },
      { lat: 40.741985, lng: -73.919526 },
      { lat: 40.742224, lng: -73.918819 },
      { lat: 40.742801, lng: -73.916921 },
      { lat: 40.742690, lng: -73.916920 },
      { lat: 40.741034, lng: -73.917248 },
      { lat: 40.740869, lng: -73.917255 },
      { lat: 40.739100, lng: -73.917610 },
      { lat: 40.735433, lng: -73.918342 },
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
      { lat: 40.724232, lng: -73.937437 },
      { lat: 40.724206, lng: -73.937621 },
      { lat: 40.724110, lng: -73.937862 },
      { lat: 40.723765, lng: -73.938631 },
      { lat: 40.723065, lng: -73.939906 },
      { lat: 40.722737, lng: -73.940457 },
      { lat: 40.722281, lng: -73.941090 },
      { lat: 40.722078, lng: -73.941099 },
      { lat: 40.721933, lng: -73.941033 },
      { lat: 40.720160, lng: -73.940750 },
      { lat: 40.718680, lng: -73.940500 },
      { lat: 40.715813, lng: -73.940020 },
      { lat: 40.715535, lng: -73.941153 },
      { lat: 40.715451, lng: -73.942158 },
      { lat: 40.715152, lng: -73.942173 },
      { lat: 40.715004, lng: -73.942143 },
      { lat: 40.714956, lng: -73.942189 },
      { lat: 40.714816, lng: -73.942164 },
      { lat: 40.714735, lng: -73.942071 },
      { lat: 40.714738, lng: -73.942207 },
      { lat: 40.714703, lng: -73.942622 },
      { lat: 40.714530, lng: -73.944390 },
      { lat: 40.714223, lng: -73.947642 },
      { lat: 40.714081, lng: -73.949372 },
      { lat: 40.714070, lng: -73.951630 },
      { lat: 40.714064, lng: -73.952751 },
      { lat: 40.714074, lng: -73.954340 },
      { lat: 40.712904, lng: -73.955046 },
      { lat: 40.712266, lng: -73.955476 },
      { lat: 40.710691, lng: -73.956458 },
      { lat: 40.710288, lng: -73.956742 },
      { lat: 40.708417, lng: -73.957896 },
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
    stops: [
      { id: 'MTA_302400', lat: 40.729731, lon: -73.959226, direction: 'E', name: 'GREENPOINT AV / WEST ST (GREENPOINT TERMINAL)', code: '302400', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B24'] },
      { id: 'MTA_302402', lat: 40.729888, lon: -73.957595, direction: 'E', name: 'GREENPOINT AV / FRANKLIN ST', code: '302402', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B24'] },
      { id: 'MTA_302403', lat: 40.730188, lon: -73.954440, direction: 'E', name: 'GREENPOINT AV / MANHATTAN AV (G SUBWAY)', code: '302403', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B24'] },
      { id: 'MTA_302416', lat: 40.730472, lon: -73.951426, direction: 'E', name: 'GREENPOINT AV / LEONARD ST', code: '302416', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B24'] },
      { id: 'MTA_302404', lat: 40.730816, lon: -73.948159, direction: 'E', name: 'GREENPOINT AV / MCGUINNESS BLVD', code: '302404', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B24'] },
      { id: 'MTA_302417', lat: 40.731610, lon: -73.945940, direction: 'E', name: 'GREENPOINT AV / HUMBOLDT ST', code: '302417', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B24'] },
      { id: 'MTA_302405', lat: 40.732521, lon: -73.943373, direction: 'E', name: 'GREENPOINT AV / KINGSLAND AV', code: '302405', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B24'] },
      { id: 'MTA_302418', lat: 40.734066, lon: -73.938539, direction: 'E', name: 'GREENPOINT AV / PROVOST ST', code: '302418', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B24'] },
      { id: 'MTA_302406', lat: 40.735130, lon: -73.935970, direction: 'E', name: 'GREENPOINT AV BRIDGE / NEWTOWN CREEK', code: '302406', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B24'] },
      { id: 'MTA_302407', lat: 40.737508, lon: -73.930052, direction: 'E', name: 'GREENPOINT AV / BORDEN AV (LONG ISLAND CITY)', code: '302407', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B24'] },
      { id: 'MTA_302419', lat: 40.740474, lon: -73.922945, direction: 'E', name: 'GREENPOINT AV / HUNTERS POINT AV (SUNNYSIDE)', code: '302419', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B24'] },
      { id: 'MTA_302408', lat: 40.741985, lon: -73.919526, direction: 'E', name: 'GREENPOINT AV / 46 ST (SUNNYSIDE 7 SUBWAY)', code: '302408', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B24'] },
      { id: 'MTA_302409', lat: 40.741034, lon: -73.917248, direction: 'S', name: '48 ST / 47 AV (SUNNYSIDE)', code: '302409', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B24'] },
      { id: 'MTA_302410', lat: 40.735433, lon: -73.918342, direction: 'S', name: '48 ST / QUEENS-MIDTOWN EXPWY (CALVARY CEMETERY)', code: '302410', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B24'] },
      { id: 'MTA_302411', lat: 40.723065, lon: -73.939906, direction: 'W', name: 'MEEKER AV / MORGAN AV', code: '302411', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B24'] },
      { id: 'MTA_302420', lat: 40.720160, lon: -73.940750, direction: 'S', name: 'KINGSLAND AV / LOMBARDY ST', code: '302420', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B24'] },
      { id: 'MTA_302412', lat: 40.718680, lon: -73.940500, direction: 'S', name: 'KINGSLAND AV / FROST ST', code: '302412', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B24'] },
      { id: 'MTA_302421', lat: 40.715451, lon: -73.942158, direction: 'S', name: 'WOODPOINT RD / CONSELYEA ST', code: '302421', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B24'] },
      { id: 'MTA_302413', lat: 40.714530, lon: -73.944390, direction: 'W', name: 'METROPOLITAN AV / GRAHAM AV (GRAHAM AV L SUBWAY)', code: '302413', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B24'] },
      { id: 'MTA_302414', lat: 40.714081, lon: -73.949372, direction: 'W', name: 'METROPOLITAN AV / LORIMER ST (G/L SUBWAY)', code: '302414', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B24'] },
      { id: 'MTA_302422', lat: 40.712266, lon: -73.955476, direction: 'S', name: 'MARCY AV / GRAND ST (WILLIAMSBURG)', code: '302422', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B24'] },
      { id: 'MTA_302415', lat: 40.708417, lon: -73.957896, direction: 'W', name: 'BROADWAY / MARCY AV (MARCY AV J/M/Z SUBWAY)', code: '302415', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B24'] },
      { id: 'MTA_302401', lat: 40.709539, lon: -73.959395, direction: 'W', name: 'WASHINGTON PLAZA / WILLIAMSBURG BRIDGE (LANE 2)', code: '302401', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B24'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '7208', direction: '1', initialOffset: 0.14, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 14.5, adherenceSeconds: 0, passengerLoad: 38, capacity: 75, blockSuffix: 'B24-01' },
      { vehicleNumber: '7219', direction: '0', initialOffset: 0.28, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 15.0, adherenceSeconds: -5, passengerLoad: 41, capacity: 75, blockSuffix: 'B24-02' },
      { vehicleNumber: '7232', direction: '1', initialOffset: 0.51, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 13.8, adherenceSeconds: 12, passengerLoad: 32, capacity: 75, blockSuffix: 'B24-04' },
      { vehicleNumber: '7244', direction: '0', initialOffset: 0.64, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 14.2, adherenceSeconds: -2, passengerLoad: 28, capacity: 75, blockSuffix: 'B24-05' },
      { vehicleNumber: '7251', direction: '1', initialOffset: 0.82, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 14.6, adherenceSeconds: 6, passengerLoad: 35, capacity: 75, blockSuffix: 'B24-07' },
      { vehicleNumber: '7258', direction: '0', initialOffset: 0.91, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 14.1, adherenceSeconds: -8, passengerLoad: 44, capacity: 75, blockSuffix: 'B24-08' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_B39',
      shortName: 'B39',
      longName: 'Washington Plaza - Lower East Side Delancey & Allen St',
      description: 'Via Williamsburg Bridge Cross-River Link',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: '8B5CF6',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'GA',
      borough: 'Brooklyn',
      serviceTier: 'LOCAL',
    },
    headwayMinutes: 12,
    runTimeMinutes: 18,
    shapePoints: [
      { lat: 40.7095, lng: -73.9592 },
      { lat: 40.7102, lng: -73.9628 },
      { lat: 40.7120, lng: -73.9680 },
      { lat: 40.7135, lng: -73.9725 },
      { lat: 40.7152, lng: -73.9775 },
      { lat: 40.7168, lng: -73.9838 },
      { lat: 40.7182, lng: -73.9878 },
      { lat: 40.7190, lng: -73.9912 },
    ],
    stops: [
      { id: 'MTA_303901', lat: 40.7095, lon: -73.9592, direction: 'W', name: 'WASHINGTON PLAZA / WILLIAMSBURG BRIDGE (LANE 1)', code: '303901', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B39'] },
      { id: 'MTA_303902', lat: 40.7102, lon: -73.9628, direction: 'W', name: 'WILLIAMSBURG BRIDGE BROOKLYN PORTAL / ROEBLING ST', code: '303902', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B39'] },
      { id: 'MTA_303903', lat: 40.7135, lon: -73.9725, direction: 'W', name: 'WILLIAMSBURG BRIDGE / EAST RIVER MAIN SPAN', code: '303903', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B39'] },
      { id: 'MTA_303904', lat: 40.7168, lon: -73.9838, direction: 'W', name: 'DELANCEY ST / CLINTON ST (LOWER EAST SIDE)', code: '303904', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B39'] },
      { id: 'MTA_303905', lat: 40.7182, lon: -73.9878, direction: 'W', name: 'DELANCEY ST / ESSEX ST (DELANCEY-ESSEX F/M/J/Z)', code: '303905', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B39'] },
      { id: 'MTA_303906', lat: 40.7190, lon: -73.9912, direction: 'W', name: 'DELANCEY ST / ALLEN ST (LES MANHATTAN TERMINAL)', code: '303906', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B39'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '7105', direction: '1', initialOffset: 0.22, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 16.2, adherenceSeconds: 10, passengerLoad: 35, capacity: 75, blockSuffix: 'B39-01' },
      { vehicleNumber: '7109', direction: '0', initialOffset: 0.51, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 15.9, adherenceSeconds: -5, passengerLoad: 41, capacity: 75, blockSuffix: 'B39-02' },
      { vehicleNumber: '7112', direction: '1', initialOffset: 0.78, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 15.8, adherenceSeconds: -15, passengerLoad: 44, capacity: 75, blockSuffix: 'B39-03' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_B43',
      shortName: 'B43',
      longName: 'Greenpoint Box St - Prospect Lefferts Gardens Lincoln Rd',
      description: 'Via Manhattan Ave / Graham Ave / Tompkins Ave / Kingston Ave / Empire Blvd',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: '3B82F6',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'GA',
      borough: 'Brooklyn',
      serviceTier: 'LOCAL',
    },
    headwayMinutes: 9,
    runTimeMinutes: 50,
    shapePoints: [
      { lat: 40.7362, lng: -73.9545 },
      { lat: 40.7303, lng: -73.9542 },
      { lat: 40.7245, lng: -73.9525 },
      { lat: 40.7145, lng: -73.9442 },
      { lat: 40.7075, lng: -73.9442 },
      { lat: 40.7008, lng: -73.9422 },
      { lat: 40.6928, lng: -73.9445 },
      { lat: 40.6805, lng: -73.9462 },
      { lat: 40.6695, lng: -73.9428 },
      { lat: 40.6632, lng: -73.9435 },
      { lat: 40.6615, lng: -73.9618 },
    ],
    stops: [
      { id: 'MTA_304301', lat: 40.7362, lon: -73.9545, direction: 'S', name: 'BOX ST / MANHATTAN AV (GREENPOINT TERMINAL)', code: '304301', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B43'] },
      { id: 'MTA_304302', lat: 40.7303, lon: -73.9542, direction: 'S', name: 'MANHATTAN AV / GREENPOINT AV (G SUBWAY)', code: '304302', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B43'] },
      { id: 'MTA_304303', lat: 40.7245, lon: -73.9525, direction: 'S', name: 'MANHATTAN AV / NASSAU AV (NASSAU AV G SUBWAY)', code: '304303', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B43'] },
      { id: 'MTA_304304', lat: 40.7195, lon: -73.9450, direction: 'S', name: 'GRAHAM AV / MEEKER AV', code: '304304', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B43'] },
      { id: 'MTA_304305', lat: 40.7145, lon: -73.9442, direction: 'S', name: 'GRAHAM AV / METROPOLITAN AV (GRAHAM AV L SUBWAY)', code: '304305', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B43'] },
      { id: 'MTA_304306', lat: 40.7075, lon: -73.9442, direction: 'S', name: 'GRAHAM AV / MONTROSE AV (MONTROSE AV L SUBWAY)', code: '304306', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B43'] },
      { id: 'MTA_304307', lat: 40.7008, lon: -73.9422, direction: 'S', name: 'BROADWAY / FLUSHING AV (J/M SUBWAY / WOODHULL)', code: '304307', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B43'] },
      { id: 'MTA_304308', lat: 40.6928, lon: -73.9445, direction: 'S', name: 'TOMPKINS AV / DEKALB AV', code: '304308', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B43'] },
      { id: 'MTA_304309', lat: 40.6805, lon: -73.9462, direction: 'S', name: 'TOMPKINS AV / FULTON ST (KINGSTON-THROOP C)', code: '304309', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B43'] },
      { id: 'MTA_304310', lat: 40.6695, lon: -73.9428, direction: 'S', name: 'KINGSTON AV / EASTERN PKWY (KINGSTON AV 3 SUBWAY)', code: '304310', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B43'] },
      { id: 'MTA_304311', lat: 40.6628, lon: -73.9495, direction: 'S', name: 'EMPIRE BLVD / NOSTRAND AV (STERLING ST 2/5)', code: '304311', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B43'] },
      { id: 'MTA_304313', lat: 40.6615, lon: -73.9618, direction: 'S', name: 'LINCOLN RD / OCEAN AV (PROSPECT PARK B/Q/S)', code: '304313', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B43'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '7352', direction: '1', initialOffset: 0.17, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 12.5, adherenceSeconds: -25, passengerLoad: 52, capacity: 75, blockSuffix: 'B43-01' },
      { vehicleNumber: '7359', direction: '0', initialOffset: 0.41, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 13.1, adherenceSeconds: 0, passengerLoad: 44, capacity: 75, blockSuffix: 'B43-03' },
      { vehicleNumber: '7365', direction: '1', initialOffset: 0.67, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 13.0, adherenceSeconds: 5, passengerLoad: 47, capacity: 75, blockSuffix: 'B43-05' },
      { vehicleNumber: '7372', direction: '0', initialOffset: 0.88, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 12.8, adherenceSeconds: -10, passengerLoad: 39, capacity: 75, blockSuffix: 'B43-07' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_B47',
      shortName: 'B47',
      longName: 'Kings Plaza Transit Ctr - Bedford-Stuyvesant Marcus Garvey',
      description: 'Via Ralph Ave / East New York Ave / Marcus Garvey Blvd / Woodhull Hospital',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: '14B8A6',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'GA',
      borough: 'Brooklyn',
      serviceTier: 'LOCAL',
    },
    headwayMinutes: 8,
    runTimeMinutes: 45,
    shapePoints: [
      { lat: 40.6102, lng: -73.9225 },
      { lat: 40.6188, lng: -73.9195 },
      { lat: 40.6285, lng: -73.9215 },
      { lat: 40.6418, lng: -73.9216 },
      { lat: 40.6518, lng: -73.9218 },
      { lat: 40.6645, lng: -73.9225 },
      { lat: 40.6722, lng: -73.9278 },
      { lat: 40.6802, lng: -73.9382 },
      { lat: 40.6882, lng: -73.9368 },
      { lat: 40.6945, lng: -73.9355 },
      { lat: 40.7002, lng: -73.9415 },
    ],
    stops: [
      { id: 'MTA_304701', lat: 40.6102, lon: -73.9225, direction: 'N', name: 'KINGS PLAZA TRANSIT CTR / FLATBUSH AV', code: '304701', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B47'] },
      { id: 'MTA_304702', lat: 40.6188, lon: -73.9195, direction: 'N', name: 'RALPH AV / AVENUE N (BERGEN BEACH)', code: '304702', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B47'] },
      { id: 'MTA_304703', lat: 40.6285, lon: -73.9215, direction: 'N', name: 'RALPH AV / FLATLANDS AV (B82-SBS TRANSFER)', code: '304703', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B47'] },
      { id: 'MTA_304704', lat: 40.6418, lon: -73.9216, direction: 'N', name: 'RALPH AV / CLARENDON RD', code: '304704', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B47'] },
      { id: 'MTA_304705', lat: 40.6518, lon: -73.9218, direction: 'N', name: 'RALPH AV / CHURCH AV (EAST FLATBUSH)', code: '304705', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B47'] },
      { id: 'MTA_304706', lat: 40.6585, lon: -73.9220, direction: 'N', name: 'RALPH AV / CLARKSON AV', code: '304706', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B47'] },
      { id: 'MTA_304707', lat: 40.6645, lon: -73.9225, direction: 'N', name: 'EAST NEW YORK AV / SUTTER AV (SUTTER-RUTLAND 3)', code: '304707', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B47'] },
      { id: 'MTA_304708', lat: 40.6722, lon: -73.9278, direction: 'N', name: 'ST JOHNS PL / ROCHESTER AV (CROWN HEIGHTS)', code: '304708', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B47'] },
      { id: 'MTA_304709', lat: 40.6802, lon: -73.9382, direction: 'N', name: 'MARCUS GARVEY BLVD / FULTON ST (KINGSTON-THROOP C)', code: '304709', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B47'] },
      { id: 'MTA_304710', lat: 40.6882, lon: -73.9368, direction: 'N', name: 'MARCUS GARVEY BLVD / GATES AV (BED-STUY)', code: '304710', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B47'] },
      { id: 'MTA_304711', lat: 40.6945, lon: -73.9355, direction: 'N', name: 'MARCUS GARVEY BLVD / DEKALB AV', code: '304711', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B47'] },
      { id: 'MTA_304713', lat: 40.7002, lon: -73.9415, direction: 'N', name: 'BROADWAY / MARCUS GARVEY BLVD (WOODHULL / J/M)', code: '304713', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B47'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '7701', direction: '1', initialOffset: 0.16, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 13.9, adherenceSeconds: 10, passengerLoad: 50, capacity: 75, blockSuffix: 'B47-01' },
      { vehicleNumber: '7708', direction: '0', initialOffset: 0.42, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 14.1, adherenceSeconds: -5, passengerLoad: 47, capacity: 75, blockSuffix: 'B47-03' },
      { vehicleNumber: '7714', direction: '1', initialOffset: 0.65, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 14.4, adherenceSeconds: -15, passengerLoad: 56, capacity: 75, blockSuffix: 'B47-06' },
      { vehicleNumber: '7721', direction: '0', initialOffset: 0.86, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 13.7, adherenceSeconds: 8, passengerLoad: 41, capacity: 75, blockSuffix: 'B47-08' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_Q54',
      shortName: 'Q54',
      longName: 'Williamsburg Bridge Plaza - Jamaica LIRR Station',
      description: 'Via Metropolitan Ave Corridor / Jamaica Ave',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: 'EAB308',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'FP',
      borough: 'Queens',
      serviceTier: 'LOCAL',
    },
    headwayMinutes: 8,
    runTimeMinutes: 58,
    shapePoints: [
      { lat: 40.7095, lng: -73.9592 },
      { lat: 40.7145, lng: -73.9212 },
      { lat: 40.7135, lng: -73.8825 },
      { lat: 40.7065, lng: -73.8325 },
      { lat: 40.7024, lng: -73.8012 },
    ],
    stops: [
      { id: 'MTA_505401', lat: 40.7095, lon: -73.9592, direction: 'E', name: 'WILLIAMSBURG BRIDGE PLAZA (LANE 3)', code: '505401', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q54'] },
      { id: 'MTA_505405', lat: 40.7145, lon: -73.9212, direction: 'E', name: 'METROPOLITAN AV / GRAND AV (MASPETH)', code: '505405', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q54'] },
      { id: 'MTA_505409', lat: 40.7135, lon: -73.8825, direction: 'E', name: 'METROPOLITAN AV / 71 AV (MIDDLE VILLAGE M)', code: '505409', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q54'] },
      { id: 'MTA_505413', lat: 40.7024, lon: -73.8012, direction: 'E', name: 'ARCHER AV / SUTPHIN BLVD (JAMAICA LIRR)', code: '505413', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q54'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '7802', direction: '1', initialOffset: 0.21, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 13.6, adherenceSeconds: 5, passengerLoad: 60, capacity: 75, blockSuffix: 'Q54-02' },
      { vehicleNumber: '7816', direction: '0', initialOffset: 0.69, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 14.2, adherenceSeconds: -35, passengerLoad: 52, capacity: 75, blockSuffix: 'Q54-06' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_Q59',
      shortName: 'Q59',
      longName: 'Williamsburg Bridge Plaza - Rego Park 63rd Dr & Queens Blvd',
      description: 'Williamsburg Bridge Plaza → Broadway → Kent Ave → Grand St → Metropolitan Ave / Union Ave → Grand St → Grand St Bridge → Grand Ave (Maspeth & Elmhurst) → Queens Blvd (Rego Park 63rd Dr)',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: '6366F1',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'GA',
      borough: 'Queens',
      serviceTier: 'LOCAL',
    },
    headwayMinutes: 9,
    runTimeMinutes: 40,
    shapePoints: [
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
      { lat: 40.716181, lng: -73.966002 },
      { lat: 40.715763, lng: -73.964567 },
      { lat: 40.715579, lng: -73.963924 },
      { lat: 40.715141, lng: -73.962864 },
      { lat: 40.714535, lng: -73.961368 },
      { lat: 40.713922, lng: -73.959885 },
      { lat: 40.713349, lng: -73.958450 },
      { lat: 40.713302, lng: -73.958328 },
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
      { lat: 40.713978, lng: -73.926302 },
      { lat: 40.714113, lng: -73.926365 },
      { lat: 40.714889, lng: -73.926701 },
      { lat: 40.715401, lng: -73.926926 },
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
    stops: [
      { id: 'MTA_901297', lat: 40.709311, lon: -73.960519, direction: 'W', name: 'WILLIAMSBURG BRIDGE PLAZA / BROADWAY', code: '901297', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_308397', lat: 40.710513, lon: -73.965398, direction: 'W', name: 'BROADWAY / WYTHE AV (SOUTH WILLIAMSBURG)', code: '308397', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_308398', lat: 40.715478, lon: -73.966416, direction: 'N', name: 'KENT AV / S 1 ST (DOMINO PARK WATERFRONT)', code: '308398', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_307916', lat: 40.715141, lon: -73.962864, direction: 'E', name: 'GRAND ST / BEDFORD AV (WILLIAMSBURG)', code: '307916', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_307918', lat: 40.713302, lon: -73.958328, direction: 'E', name: 'GRAND ST / ROEBLING ST', code: '307918', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_302424', lat: 40.714078, lon: -73.954773, direction: 'E', name: 'METROPOLITAN AV / RODNEY ST', code: '302424', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_302425', lat: 40.710961, lon: -73.951119, direction: 'E', name: 'GRAND ST / UNION AV (LORIMER ST L / METROPOLITAN G)', code: '302425', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_302426', lat: 40.711132, lon: -73.949291, direction: 'E', name: 'GRAND ST / LORIMER ST', code: '302426', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_302428', lat: 40.711599, lon: -73.944353, direction: 'E', name: 'GRAND ST / GRAHAM AV (GRAHAM AV L SUBWAY)', code: '302428', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_302429', lat: 40.711951, lon: -73.940796, direction: 'E', name: 'GRAND ST / BUSHWICK AV (GRAND ST L SUBWAY)', code: '302429', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_302430', lat: 40.712501, lon: -73.938471, direction: 'E', name: 'GRAND ST / WATERBURY ST', code: '302430', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_302431', lat: 40.713076, lon: -73.936083, direction: 'E', name: 'GRAND ST / MORGAN AV', code: '302431', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_306859', lat: 40.713711, lon: -73.933493, direction: 'E', name: 'GRAND ST / VANDERVOORT AV', code: '306859', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_302433', lat: 40.714444, lon: -73.930576, direction: 'E', name: 'GRAND ST / STEWART AV (NEWTOWN CREEK)', code: '302433', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_503044', lat: 40.715730, lon: -73.925677, direction: 'E', name: 'GRAND AV / 47 ST (MASPETH)', code: '503044', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_503045', lat: 40.716606, lon: -73.922319, direction: 'E', name: 'GRAND AV / 49 ST (MASPETH GRAND AVE DEPOT)', code: '503045', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_503846', lat: 40.717712, lon: -73.918237, direction: 'E', name: 'GRAND AV / RUST ST', code: '503846', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_503047', lat: 40.718464, lon: -73.915509, direction: 'E', name: 'GRAND AV / 57 ST (MASPETH)', code: '503047', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_503048', lat: 40.719051, lon: -73.913398, direction: 'E', name: 'GRAND AV / 59 ST', code: '503048', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_503049', lat: 40.720139, lon: -73.909464, direction: 'E', name: 'GRAND AV / 61 ST', code: '503049', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_503050', lat: 40.720973, lon: -73.906856, direction: 'E', name: 'GRAND AV / 64 ST', code: '503050', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_503051', lat: 40.721739, lon: -73.904717, direction: 'E', name: 'GRAND AV / 65 PL (MASPETH VILLAGE)', code: '503051', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_503052', lat: 40.723167, lon: -73.900617, direction: 'E', name: 'GRAND AV / 69 ST (LIE INTERCHANGE)', code: '503052', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_503053', lat: 40.724094, lon: -73.898825, direction: 'E', name: 'GRAND AV / 69 LN', code: '503053', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_503054', lat: 40.725270, lon: -73.896507, direction: 'E', name: 'GRAND AV / 71 ST', code: '503054', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_503055', lat: 40.726336, lon: -73.894611, direction: 'E', name: 'GRAND AV / 72 ST', code: '503055', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_503056', lat: 40.727796, lon: -73.892214, direction: 'E', name: 'GRAND AV / 73 ST', code: '503056', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_503057', lat: 40.729691, lon: -73.889745, direction: 'E', name: 'GRAND AV / 74 ST (ELMHURST)', code: '503057', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_503059', lat: 40.730317, lon: -73.887056, direction: 'E', name: 'GRAND AV / 79 ST (CSX FREMONT BRIDGE)', code: '503059', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_503060', lat: 40.731870, lon: -73.884841, direction: 'N', name: 'GRAND AV / 82 ST (Q29 TRANSFER)', code: '503060', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_503062', lat: 40.734834, lon: -73.882174, direction: 'N', name: 'GRAND AV / VAN LOON ST', code: '503062', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_503063', lat: 40.736011, lon: -73.879537, direction: 'E', name: 'GRAND AV / HALKETT ST', code: '503063', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_503064', lat: 40.736587, lon: -73.877828, direction: 'E', name: 'GRAND AV / QUEENS BLVD (GRAND AV-NEWTOWN M/R)', code: '503064', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_505166', lat: 40.735550, lon: -73.876276, direction: 'E', name: 'QUEENS BLVD / 56 AV (ELMHURST)', code: '505166', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_503066', lat: 40.733771, lon: -73.872087, direction: 'E', name: 'QUEENS BLVD / WOODHAVEN BLVD (QUEENS CTR MALL M/R)', code: '503066', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_503067', lat: 40.732505, lon: -73.868260, direction: 'E', name: 'QUEENS BLVD / ELIOT AV (REGO PARK)', code: '503067', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_503068', lat: 40.731658, lon: -73.865973, direction: 'E', name: 'QUEENS BLVD / 62 DR (REGO PARK)', code: '503068', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
      { id: 'MTA_503069', lat: 40.731110, lon: -73.864472, direction: 'E', name: 'QUEENS BLVD / 63 DR (REGO PARK M/R TERMINAL)', code: '503069', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q59'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '7904', direction: '1', initialOffset: 0.19, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 14.8, adherenceSeconds: 0, passengerLoad: 45, capacity: 75, blockSuffix: 'Q59-01' },
      { vehicleNumber: '7911', direction: '0', initialOffset: 0.45, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 15.0, adherenceSeconds: 8, passengerLoad: 39, capacity: 75, blockSuffix: 'Q59-03' },
      { vehicleNumber: '7918', direction: '1', initialOffset: 0.72, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 15.2, adherenceSeconds: -10, passengerLoad: 48, capacity: 75, blockSuffix: 'Q59-05' },
      { vehicleNumber: '7923', direction: '0', initialOffset: 0.89, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 14.5, adherenceSeconds: -4, passengerLoad: 41, capacity: 75, blockSuffix: 'Q59-07' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_Q29',
      shortName: 'Q29',
      longName: 'Glendale 81st St & Myrtle Ave - Jackson Heights 82nd St',
      description: 'Via 81st St / 78th Ave / 80th St / Dry Harbor Rd / Woodhaven Blvd / 90th St / Hampton St / 82nd St',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: '2DD4BF',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'GA',
      borough: 'Queens',
      serviceTier: 'LOCAL',
    },
    headwayMinutes: 10,
    runTimeMinutes: 35,
    shapePoints: [
      { lat: 40.70305, lng: -73.86725 },
      { lat: 40.70468, lng: -73.86760 },
      { lat: 40.70461, lng: -73.86847 },
      { lat: 40.70833, lng: -73.86978 },
      { lat: 40.71251, lng: -73.87154 },
      { lat: 40.71783, lng: -73.87237 },
      { lat: 40.72048, lng: -73.87359 },
      { lat: 40.72288, lng: -73.87432 },
      { lat: 40.72485, lng: -73.87310 },
      { lat: 40.72785, lng: -73.87108 },
      { lat: 40.73113, lng: -73.87171 },
      { lat: 40.73398, lng: -73.87223 },
      { lat: 40.73743, lng: -73.87330 },
      { lat: 40.74131, lng: -73.87477 },
      { lat: 40.74331, lng: -73.87457 },
      { lat: 40.74427, lng: -73.87675 },
      { lat: 40.74584, lng: -73.88028 },
      { lat: 40.74704, lng: -73.88299 },
      { lat: 40.74606, lng: -73.88368 },
      { lat: 40.74805, lng: -73.88401 },
      { lat: 40.74976, lng: -73.88431 },
    ],
    stops: [
      { id: 'MTA_502900', lat: 40.70305, lon: -73.86725, direction: 'N', name: '81 ST / MYRTLE AV (GLENDALE TERMINAL)', code: '502900', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q29'] },
      { id: 'MTA_502901', lat: 40.70468, lon: -73.86760, direction: 'W', name: '78 AV / 81 ST (GLENDALE)', code: '502901', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q29'] },
      { id: 'MTA_502902', lat: 40.70461, lon: -73.86847, direction: 'N', name: '80 ST / 78 AV (GLENDALE)', code: '502902', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q29'] },
      { id: 'MTA_502903', lat: 40.70833, lon: -73.86978, direction: 'N', name: '80 ST / COOPER AV (THE SHOPS AT ATLAS PARK)', code: '502903', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q29'] },
      { id: 'MTA_502904', lat: 40.71251, lon: -73.87154, direction: 'N', name: '80 ST / METROPOLITAN AV (MIDDLE VILLAGE)', code: '502904', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q29'] },
      { id: 'MTA_502905', lat: 40.71607, lon: -73.87209, direction: 'N', name: '80 ST / FURMANVILLE AV (MIDDLE VILLAGE)', code: '502905', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q29'] },
      { id: 'MTA_502906', lat: 40.71783, lon: -73.87237, direction: 'N', name: 'DRY HARBOR RD / JUNIPER VALLEY RD (JUNIPER PARK)', code: '502906', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q29'] },
      { id: 'MTA_502907', lat: 40.72048, lon: -73.87359, direction: 'N', name: 'DRY HARBOR RD / PENELOPE AV', code: '502907', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q29'] },
      { id: 'MTA_502908', lat: 40.72288, lon: -73.87432, direction: 'N', name: 'DRY HARBOR RD / ELIOT AV', code: '502908', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q29'] },
      { id: 'MTA_502909', lat: 40.72485, lon: -73.87310, direction: 'N', name: 'DRY HARBOR RD / CALDWELL AV', code: '502909', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q29'] },
      { id: 'MTA_502910', lat: 40.72785, lon: -73.87108, direction: 'N', name: 'DRY HARBOR RD / WOODHAVEN BLVD (REGO PARK)', code: '502910', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q29'] },
      { id: 'MTA_502911', lat: 40.73113, lon: -73.87171, direction: 'N', name: 'WOODHAVEN BLVD / HORACE HARDING EXPWY (LIE)', code: '502911', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q29'] },
      { id: 'MTA_502912', lat: 40.73398, lon: -73.87223, direction: 'N', name: 'QUEENS BLVD / WOODHAVEN BLVD (QUEENS CTR MALL M/R)', code: '502912', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q29'] },
      { id: 'MTA_502913', lat: 40.73743, lon: -73.87330, direction: 'N', name: '90 ST / 56 AV (ELMHURST)', code: '502913', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q29'] },
      { id: 'MTA_502914', lat: 40.74131, lon: -73.87477, direction: 'N', name: '90 ST / CORONA AV', code: '502914', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q29'] },
      { id: 'MTA_502915', lat: 40.74427, lon: -73.87675, direction: 'N', name: 'HAMPTON ST / WHITNEY AV (ELMHURST)', code: '502915', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q29'] },
      { id: 'MTA_502916', lat: 40.74584, lon: -73.88028, direction: 'N', name: 'HAMPTON ST / BRITTON AV', code: '502916', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q29'] },
      { id: 'MTA_502917', lat: 40.74704, lon: -73.88299, direction: 'N', name: 'HAMPTON ST / BAXTER AV (ELMHURST AV M/R SUBWAY)', code: '502917', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q29'] },
      { id: 'MTA_502918', lat: 40.74606, lon: -73.88368, direction: 'N', name: 'BAXTER AV / 82 ST (ELMHURST HOSPITAL)', code: '502918', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q29'] },
      { id: 'MTA_502919', lat: 40.74805, lon: -73.88401, direction: 'N', name: '82 ST / ROOSEVELT AV (JACKSON HEIGHTS 7 SUBWAY)', code: '502919', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q29'] },
      { id: 'MTA_502920', lat: 40.74976, lon: -73.88431, direction: 'N', name: '82 ST / 37 AV (JACKSON HEIGHTS TERMINAL)', code: '502920', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q29'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '7925', direction: '1', initialOffset: 0.18, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 14.1, adherenceSeconds: 15, passengerLoad: 42, capacity: 75, blockSuffix: 'Q29-01' },
      { vehicleNumber: '7931', direction: '0', initialOffset: 0.44, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 14.4, adherenceSeconds: -8, passengerLoad: 36, capacity: 75, blockSuffix: 'Q29-02' },
      { vehicleNumber: '7938', direction: '1', initialOffset: 0.69, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 13.9, adherenceSeconds: -20, passengerLoad: 38, capacity: 75, blockSuffix: 'Q29-04' },
      { vehicleNumber: '7944', direction: '0', initialOffset: 0.88, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 14.2, adherenceSeconds: 5, passengerLoad: 31, capacity: 75, blockSuffix: 'Q29-06' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_Q67',
      shortName: 'Q67',
      longName: 'Long Island City Court Sq - Middle Village / Ridgewood Fresh Pond Rd',
      description: 'Court Sq (Jackson Ave / 21st St) → Borden Ave → Laurel Hill Blvd → Queens-Midtown Expy Service Rd → 55th Ave / Maurice Ave / 65th Pl → 69th St (Maspeth) → Metropolitan Ave & Fresh Pond Rd',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: 'F59E0B',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'GA',
      borough: 'Queens',
      serviceTier: 'LOCAL',
    },
    headwayMinutes: 9,
    runTimeMinutes: 42,
    shapePoints: [
      { lat: 40.747150, lng: -73.944210 },
      { lat: 40.745820, lng: -73.945880 },
      { lat: 40.743120, lng: -73.949180 },
      { lat: 40.742250, lng: -73.950250 },
      { lat: 40.742680, lng: -73.952050 },
      { lat: 40.742120, lng: -73.953220 },
      { lat: 40.739380, lng: -73.953880 },
      { lat: 40.738620, lng: -73.948250 },
      { lat: 40.737510, lng: -73.940850 },
      { lat: 40.736680, lng: -73.934120 },
      { lat: 40.735680, lng: -73.925580 },
      { lat: 40.734650, lng: -73.921280 },
      { lat: 40.733820, lng: -73.916850 },
      { lat: 40.733250, lng: -73.913250 },
      { lat: 40.731150, lng: -73.912680 },
      { lat: 40.730280, lng: -73.910250 },
      { lat: 40.729450, lng: -73.907150 },
      { lat: 40.728820, lng: -73.904120 },
      { lat: 40.726120, lng: -73.903580 },
      { lat: 40.725480, lng: -73.901250 },
      { lat: 40.725150, lng: -73.896050 },
      { lat: 40.724050, lng: -73.895880 },
      { lat: 40.720850, lng: -73.895150 },
      { lat: 40.719250, lng: -73.894780 },
      { lat: 40.716150, lng: -73.894080 },
      { lat: 40.713150, lng: -73.893420 },
      { lat: 40.713080, lng: -73.895250 },
      { lat: 40.712950, lng: -73.899850 },
    ],
    stops: [
      { id: 'MTA_506701', lat: 40.747150, lon: -73.944210, direction: 'E', name: 'JACKSON AV / 45 AV (COURT SQ E/G/M/7 SUBWAY)', code: '506701', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q67'] },
      { id: 'MTA_506702', lat: 40.743120, lon: -73.949180, direction: 'S', name: 'JACKSON AV / 48 AV (HUNTERS POINT AV 7 / LIRR)', code: '506702', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q67'] },
      { id: 'MTA_506703', lat: 40.742120, lon: -73.953220, direction: 'S', name: '21 ST / 49 AV (LONG ISLAND CITY)', code: '506703', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q67'] },
      { id: 'MTA_506704', lat: 40.739380, lon: -73.953880, direction: 'E', name: 'BORDEN AV / 21 ST (LONG ISLAND CITY)', code: '506704', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q67'] },
      { id: 'MTA_506705', lat: 40.738620, lon: -73.948250, direction: 'E', name: 'BORDEN AV / 27 ST (PULASKI BRIDGE CORRIDOR)', code: '506705', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q67'] },
      { id: 'MTA_506706', lat: 40.737510, lon: -73.940850, direction: 'E', name: 'BORDEN AV / VAN DAM ST (DUTCH KILLS)', code: '506706', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q67'] },
      { id: 'MTA_506707', lat: 40.736680, lon: -73.934120, direction: 'E', name: 'LAUREL HILL BLVD / 43 ST (CALVARY CEMETERY)', code: '506707', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q67'] },
      { id: 'MTA_506708', lat: 40.735680, lon: -73.925580, direction: 'E', name: 'LAUREL HILL BLVD / 48 ST (KOSCIUSZKO BRIDGE)', code: '506708', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q67'] },
      { id: 'MTA_506709', lat: 40.733250, lon: -73.913250, direction: 'E', name: '55 AV / 58 ST (MASPETH INDUSTRIAL)', code: '506709', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q67'] },
      { id: 'MTA_506710', lat: 40.729450, lon: -73.907150, direction: 'E', name: 'MAURICE AV / 65 ST (MOUNT ZION CEMETERY)', code: '506710', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q67'] },
      { id: 'MTA_506711', lat: 40.726120, lon: -73.903580, direction: 'S', name: '65 PL / JAY AV (MASPETH)', code: '506711', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q67'] },
      { id: 'MTA_506712', lat: 40.724050, lon: -73.895880, direction: 'S', name: '69 ST / GRAND AV (MASPETH VILLAGE - Q58/Q59)', code: '506712', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q67'] },
      { id: 'MTA_506713', lat: 40.719250, lon: -73.894780, direction: 'S', name: '69 ST / ELIOT AV (MASPETH / MIDDLE VILLAGE)', code: '506713', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q67'] },
      { id: 'MTA_506714', lat: 40.716150, lon: -73.894080, direction: 'S', name: '69 ST / JUNIPER BLVD NORTH (JUNIPER PARK)', code: '506714', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q67'] },
      { id: 'MTA_506715', lat: 40.713150, lon: -73.893420, direction: 'W', name: 'METROPOLITAN AV / 69 ST (MIDDLE VILLAGE M SUBWAY)', code: '506715', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q67'] },
      { id: 'MTA_506716', lat: 40.712950, lon: -73.899850, direction: 'W', name: 'METROPOLITAN AV / FRESH POND RD (RIDGEWOOD TERMINAL)', code: '506716', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_Q67'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '7952', direction: '1', initialOffset: 0.16, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 14.3, adherenceSeconds: 10, passengerLoad: 38, capacity: 75, blockSuffix: 'Q67-01' },
      { vehicleNumber: '7959', direction: '0', initialOffset: 0.42, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 14.8, adherenceSeconds: -5, passengerLoad: 44, capacity: 75, blockSuffix: 'Q67-03' },
      { vehicleNumber: '7966', direction: '1', initialOffset: 0.68, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 13.9, adherenceSeconds: -12, passengerLoad: 49, capacity: 75, blockSuffix: 'Q67-05' },
      { vehicleNumber: '7973', direction: '0', initialOffset: 0.87, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 14.5, adherenceSeconds: 0, passengerLoad: 35, capacity: 75, blockSuffix: 'Q67-07' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_B54',
      shortName: 'B54',
      longName: 'Downtown Brooklyn Jay St MetroTech - Ridgewood Terminal',
      description: 'Via Myrtle Ave Elevated Corridor Under BMT Myrtle El',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: '4338CA',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'FP',
      borough: 'Brooklyn',
      serviceTier: 'LOCAL',
    },
    headwayMinutes: 7,
    runTimeMinutes: 38,
    shapePoints: [
      { lat: 40.6935, lng: -73.9875 },
      { lat: 40.6945, lng: -73.9625 },
      { lat: 40.6965, lng: -73.9312 },
      { lat: 40.7005, lng: -73.9085 },
      { lat: 40.7072, lng: -73.8965 },
    ],
    stops: [
      { id: 'MTA_305401', lat: 40.6935, lon: -73.9875, direction: 'E', name: 'JAY ST / MYRTLE AV (METROTECH A/C/F/R)', code: '305401', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B54'] },
      { id: 'MTA_305405', lat: 40.6965, lon: -73.9312, direction: 'E', name: 'MYRTLE AV / BROADWAY (MYRTLE-BROADWAY J/M/Z)', code: '305405', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B54'] },
      { id: 'MTA_305409', lat: 40.7072, lon: -73.8965, direction: 'E', name: 'PALMETTO ST / WYCKOFF AV (FRESH POND DEPOT / M/L)', code: '305409', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B54'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '7360', direction: '1', initialOffset: 0.22, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 13.5, adherenceSeconds: 15, passengerLoad: 52, capacity: 75, blockSuffix: 'B54-01' },
      { vehicleNumber: '7375', direction: '0', initialOffset: 0.68, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 14.1, adherenceSeconds: -10, passengerLoad: 57, capacity: 75, blockSuffix: 'B54-04' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_B37',
      shortName: 'B37',
      longName: 'Downtown Brooklyn Boerum Pl - Bay Ridge Shore Rd 4th Ave',
      description: 'Via 3rd Ave Sunset Park Industrial / Gowanus Corridor',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: '9333EA',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'JG',
      borough: 'Brooklyn',
      serviceTier: 'LOCAL',
    },
    headwayMinutes: 9,
    runTimeMinutes: 40,
    shapePoints: [
      { lat: 40.6912, lng: -73.9885 },
      { lat: 40.6745, lng: -73.9962 },
      { lat: 40.6558, lng: -74.0042 },
      { lat: 40.6385, lng: -74.0182 },
      { lat: 40.6212, lng: -74.0325 },
    ],
    stops: [
      { id: 'MTA_303701', lat: 40.6912, lon: -73.9885, direction: 'S', name: 'ATLANTIC AV / 3 AV (BARCLAYS CTR 2/3/4/5/B/D/N/Q/R)', code: '303701', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B37'] },
      { id: 'MTA_303705', lat: 40.6558, lon: -74.0042, direction: 'S', name: '3 AV / 39 ST (JACKIE GLEASON DEPOT / INDUSTRY CITY)', code: '303705', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B37'] },
      { id: 'MTA_303709', lat: 40.6212, lon: -74.0325, direction: 'S', name: '4 AV / 86 ST (BAY RIDGE R SUBWAY)', code: '303709', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B37'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '7388', direction: '1', initialOffset: 0.27, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 15.0, adherenceSeconds: -5, passengerLoad: 43, capacity: 75, blockSuffix: 'B37-02' },
      { vehicleNumber: '7396', direction: '0', initialOffset: 0.75, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 15.7, adherenceSeconds: 10, passengerLoad: 48, capacity: 75, blockSuffix: 'B37-05' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_B4',
      shortName: 'B4',
      longName: 'Bay Ridge Narrows Ave - Sheepshead Bay Knapp St',
      description: 'Via Bay Ridge Pkwy / 86th St / Neptune Ave South Brooklyn',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: '0284C7',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'UP',
      borough: 'Brooklyn',
      serviceTier: 'LOCAL',
    },
    headwayMinutes: 8,
    runTimeMinutes: 44,
    shapePoints: [
      { lat: 40.6285, lng: -74.0385 },
      { lat: 40.6152, lng: -74.0082 },
      { lat: 40.5925, lng: -73.9928 },
      { lat: 40.5845, lng: -73.9612 },
      { lat: 40.5825, lng: -73.9312 },
    ],
    stops: [
      { id: 'MTA_300401', lat: 40.6285, lon: -74.0385, direction: 'E', name: 'NARROWS AV / 77 ST (BAY RIDGE)', code: '300401', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B4'] },
      { id: 'MTA_300405', lat: 40.5925, lon: -73.9928, direction: 'E', name: 'HARWAY AV / 25 AV (ULMER PARK DEPOT / D SUBWAY)', code: '300405', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B4'] },
      { id: 'MTA_300409', lat: 40.5825, lon: -73.9312, direction: 'E', name: 'KNAPP ST / VOORHIES AV (SHEEPSHEAD BAY)', code: '300409', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_B4'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '7438', direction: '1', initialOffset: 0.33, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 15.4, adherenceSeconds: 5, passengerLoad: 44, capacity: 75, blockSuffix: 'B4-01' },
      { vehicleNumber: '7446', direction: '0', initialOffset: 0.81, coachType: 'Standard 40ft Hybrid', baseSpeedMph: 16.0, adherenceSeconds: -15, passengerLoad: 49, capacity: 75, blockSuffix: 'B4-04' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_M15+',
      shortName: 'M15-SBS',
      longName: 'East Harlem - South Ferry Select Bus Service',
      description: 'Via 1st Ave / 2nd Ave Select Bus Corridor',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: '00A8E8',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'QUILL',
      borough: 'Manhattan',
      serviceTier: 'SBS',
    },
    headwayMinutes: 4,
    runTimeMinutes: 58,
    shapePoints: [
      { lat: 40.8031, lng: -73.9335 },
      { lat: 40.7950, lng: -73.9395 },
      { lat: 40.7850, lng: -73.9470 },
      { lat: 40.7782, lng: -73.9516 },
      { lat: 40.7680, lng: -73.9590 },
      { lat: 40.7592, lng: -73.9655 },
      { lat: 40.7505, lng: -73.9718 },
      { lat: 40.7445, lng: -73.9762 },
      { lat: 40.7380, lng: -73.9810 },
      { lat: 40.7315, lng: -73.9856 },
      { lat: 40.7235, lng: -73.9912 },
      { lat: 40.7185, lng: -73.9930 },
      { lat: 40.7135, lng: -73.9975 },
      { lat: 40.7070, lng: -74.0040 },
      { lat: 40.7018, lng: -74.0132 },
    ],
    stops: [
      { id: 'MTA_401790', lat: 40.8031, lon: -73.9335, direction: 'S', name: '2 AV / E 125 ST', code: '401790', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_M15+'] },
      { id: 'MTA_401806', lat: 40.7592, lon: -73.9655, direction: 'S', name: '2 AV / E 57 ST', code: '401806', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_M15+'] },
      { id: 'MTA_401838', lat: 40.7018, lon: -74.0132, direction: 'S', name: 'SOUTH FERRY / WHITEHALL TERMINAL', code: '401838', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_M15+'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '5984', direction: '1', initialOffset: 0.14, coachType: 'Articulated 60ft', baseSpeedMph: 14.2, adherenceSeconds: -20, passengerLoad: 64, capacity: 110, blockSuffix: 'M15-101' },
      { vehicleNumber: '5991', direction: '1', initialOffset: 0.52, coachType: 'Articulated 60ft', baseSpeedMph: 12.8, adherenceSeconds: 35, passengerLoad: 78, capacity: 110, blockSuffix: 'M15-104' },
      { vehicleNumber: '6027', direction: '0', initialOffset: 0.35, coachType: 'Articulated 60ft', baseSpeedMph: 13.9, adherenceSeconds: 10, passengerLoad: 52, capacity: 110, blockSuffix: 'M15-202' },
    ],
  },
  {
    route: {
      id: 'MTA NYCT_M34+',
      shortName: 'M34-SBS',
      longName: '12th Ave Javits Center - FDR Drive East Midtown Ferry',
      description: 'Via 34th St Manhattan Crosstown Transitway Dedicated Bus Lanes',
      type: 3,
      url: 'https://new.mta.info/schedules/bus',
      color: '0284C7',
      textColor: 'FFFFFF',
      agencyId: 'MTA NYCT',
      depotId: 'QUILL',
      borough: 'Manhattan',
      serviceTier: 'SBS',
    },
    headwayMinutes: 5,
    runTimeMinutes: 30,
    shapePoints: [
      { lat: 40.7562, lng: -74.0032 },
      { lat: 40.7522, lng: -73.9928 },
      { lat: 40.7495, lng: -73.9862 },
      { lat: 40.7462, lng: -73.9782 },
      { lat: 40.7425, lng: -73.9712 },
    ],
    stops: [
      { id: 'MTA_403401', lat: 40.7562, lon: -74.0032, direction: 'E', name: '12 AV / W 34 ST (JAVITS CENTER / MICHAEL J QUILL DEPOT)', code: '403401', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_M34+'] },
      { id: 'MTA_403405', lat: 40.7495, lon: -73.9862, direction: 'E', name: 'W 34 ST / HERALD SQ (B/D/F/M/N/Q/R/W / PATH)', code: '403405', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_M34+'] },
      { id: 'MTA_403409', lat: 40.7425, lon: -73.9712, direction: 'E', name: 'FDR DR / E 34 ST (EAST RIVER FERRY TERMINAL)', code: '403409', locationType: 0, wheelchairBoarding: 'ACCESSIBLE', routeIds: ['MTA NYCT_M34+'] },
    ],
    fleetSeeds: [
      { vehicleNumber: '6102', direction: '1', initialOffset: 0.22, coachType: 'Articulated 60ft', baseSpeedMph: 12.5, adherenceSeconds: 0, passengerLoad: 72, capacity: 110, blockSuffix: 'M34-01' },
      { vehicleNumber: '6115', direction: '0', initialOffset: 0.74, coachType: 'Articulated 60ft', baseSpeedMph: 13.0, adherenceSeconds: -15, passengerLoad: 80, capacity: 110, blockSuffix: 'M34-04' },
    ],
  },
];

// Initialize high-precision, street-aligned polyline shapes for all routes
for (const entry of ROUTE_CATALOG) {
  entry.shapePoints = getPrecisionRouteShape(entry.route.id, entry.shapePoints);
  entry.directionalShapePoints = getDirectionalRouteShapes(entry.route.id);
}

export interface RouteDirectionWayInfo {
  directionRef: '0' | '1';
  wayLabel: string;
  originStopName: string;
  destinationStopName: string;
  shortOrigin: string;
  shortDestination: string;
  count: number;
  vehicles: SiriVehicleActivity[];
  coachNumbers: string[];
}

export interface RouteDirectionBreakdown {
  routeId: string;
  shortName: string;
  totalBuses: number;
  way0: RouteDirectionWayInfo;
  way1: RouteDirectionWayInfo;
}

function formatShortTerminalName(rawName: string | undefined, fallback: string): string {
  if (!rawName) return fallback;
  const parenthetical = rawName.match(/\(([^)]+)\)/);
  const basePart = rawName.split('(')[0]?.trim() || rawName;
  const slashParts = basePart.split('/').map((s) => s.trim());
  const streetPair = slashParts.slice(0, 2).join(' / ');
  if (parenthetical && parenthetical[1]) {
    const tag = parenthetical[1]
      .replace(/TERMINAL|SUBWAY|STATION|CTR|CENTER/gi, '')
      .trim();
    if (tag.length >= 3 && tag.length <= 18) {
      return `${streetPair} (${tag})`;
    }
  }
  return streetPair || fallback;
}

/**
 * Computes the route directions (Way 1 / Direction '0' vs Way 2 / Direction '1')
 * and counts how many active buses are operating in each direction for a route.
 */
export function getRouteDirectionBreakdown(
  routeId: string,
  activities: SiriVehicleActivity[]
): RouteDirectionBreakdown {
  const def = ROUTE_CATALOG.find(
    (r) => r.route.id === routeId || r.route.shortName === routeId
  );

  const way0Stops = def?.directionalStops?.['0'] || def?.stops || [];
  const way1Stops = def?.directionalStops?.['1'] || (def?.stops ? [...def.stops].reverse() : []);

  const way0OriginName = way0Stops[0]?.name || 'Origin Terminal';
  const way0DestName = way0Stops[way0Stops.length - 1]?.name || 'Destination Terminal';
  const way1OriginName = way1Stops[0]?.name || way0DestName;
  const way1DestName = way1Stops[way1Stops.length - 1]?.name || way0OriginName;

  // In generateSiriVehicleMonitoringPayload:
  // direction '0' travels along way0Stops[0] -> way0Stops[last]
  // direction '1' travels along way1Stops[0] -> way1Stops[last]
  const routeActivities = activities.filter((a) => {
    const mvj = a.MonitoredVehicleJourney;
    if (!def) {
      return mvj.LineRef === routeId || mvj.PublishedLineName === routeId;
    }
    return mvj.LineRef === def.route.id || mvj.PublishedLineName === def.route.shortName;
  });

  const way0Vehicles = routeActivities.filter(
    (a) => String(a.MonitoredVehicleJourney.DirectionRef) === '0'
  );
  const way1Vehicles = routeActivities.filter(
    (a) => String(a.MonitoredVehicleJourney.DirectionRef) !== '0'
  );

  return {
    routeId: def?.route.id || routeId,
    shortName: def?.route.shortName || routeId.replace('MTA NYCT_', ''),
    totalBuses: routeActivities.length,
    way0: {
      directionRef: '0',
      wayLabel: 'Way 1 · Dir 0',
      originStopName: way0OriginName,
      destinationStopName: way0DestName,
      shortOrigin: formatShortTerminalName(way0OriginName, 'Origin'),
      shortDestination: formatShortTerminalName(way0DestName, 'Terminus'),
      count: way0Vehicles.length,
      vehicles: way0Vehicles,
      coachNumbers: way0Vehicles.map((v) =>
        v.MonitoredVehicleJourney.VehicleRef.replace(/^MTA\s+(?:NYCT|BC)_/i, '')
      ),
    },
    way1: {
      directionRef: '1',
      wayLabel: 'Way 2 · Dir 1',
      originStopName: way1OriginName,
      destinationStopName: way1DestName,
      shortOrigin: formatShortTerminalName(way1OriginName, 'Origin'),
      shortDestination: formatShortTerminalName(way1DestName, 'Terminus'),
      count: way1Vehicles.length,
      vehicles: way1Vehicles,
      coachNumbers: way1Vehicles.map((v) =>
        v.MonitoredVehicleJourney.VehicleRef.replace(/^MTA\s+(?:NYCT|BC)_/i, '')
      ),
    },
  };
}

export function haversineMeters(a: LatLngPoint, b: LatLngPoint): number {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function computeBearing(a: LatLngPoint, b: LatLngPoint): number {
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  const brng = (Math.atan2(y, x) * 180) / Math.PI;
  return (brng + 360) % 360;
}

export function samplePolylineAtProgress(
  points: LatLngPoint[],
  progress: number,
  reverseDirection = false
): { location: LatLngPoint; bearing: number; totalLengthMeters: number; distanceTraveledMeters: number } {
  const ordered = reverseDirection ? [...points].reverse() : points;
  if (ordered.length === 0) {
    return { location: NYC_CENTER, bearing: 0, totalLengthMeters: 0, distanceTraveledMeters: 0 };
  }
  if (ordered.length === 1) {
    return { location: ordered[0], bearing: 0, totalLengthMeters: 0, distanceTraveledMeters: 0 };
  }

  const segLengths: number[] = [];
  let totalLength = 0;
  for (let i = 0; i < ordered.length - 1; i++) {
    const len = haversineMeters(ordered[i], ordered[i + 1]);
    segLengths.push(len);
    totalLength += len;
  }

  const clamped = Math.max(0, Math.min(1, progress));
  const targetDist = clamped * totalLength;

  let accum = 0;
  for (let i = 0; i < segLengths.length; i++) {
    const segLen = segLengths[i];
    if (accum + segLen >= targetDist || i === segLengths.length - 1) {
      const localT = segLen > 0 ? (targetDist - accum) / segLen : 0;
      const a = ordered[i];
      const b = ordered[i + 1];
      const lat = a.lat + (b.lat - a.lat) * localT;
      const lng = a.lng + (b.lng - a.lng) * localT;
      const bearing = computeBearing(a, b);
      return {
        location: { lat, lng },
        bearing: Math.round(bearing * 10) / 10,
        totalLengthMeters: Math.round(totalLength),
        distanceTraveledMeters: Math.round(targetDist),
      };
    }
    accum += segLen;
  }

  return {
    location: ordered[ordered.length - 1],
    bearing: 0,
    totalLengthMeters: Math.round(totalLength),
    distanceTraveledMeters: Math.round(targetDist),
  };
}

export function generateSiriVehicleMonitoringPayload(options?: {
  depotId?: string;
  borough?: string;
  lineRef?: string;
  vehicleRef?: string;
  timestampMs?: number;
}): SiriVehicleMonitoringResponse {
  const nowMs = options?.timestampMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const validUntilIso = new Date(nowMs + 15000).toISOString();
  const dateFrame = nowIso.slice(0, 10);

  const cycleDurationMs = 28 * 60 * 1000;
  const cycleDelta = (nowMs % cycleDurationMs) / cycleDurationMs;

  const activities: SiriVehicleActivity[] = [];
  const seenVehicleRefs = new Set<string>();

  for (const def of ROUTE_CATALOG) {
    if (options?.depotId && options.depotId !== 'ALL' && def.route.depotId !== options.depotId) {
      continue;
    }
    if (options?.borough && options.borough !== 'ALL' && def.route.borough !== options.borough) {
      continue;
    }
    if (options?.lineRef && options.lineRef !== 'ALL' && def.route.id !== options.lineRef && def.route.shortName !== options.lineRef) {
      continue;
    }

    const depotObj = MTA_DEPOTS.find((d) => d.id === def.route.depotId);
    const orderedStopsForward = def.stops;
    const orderedStopsReverse = [...def.stops].reverse();

    for (const seed of def.fleetSeeds) {
      const fullVehicleRef = `MTA NYCT_${seed.vehicleNumber}`;
      if (
        options?.vehicleRef &&
        options.vehicleRef !== fullVehicleRef &&
        options.vehicleRef !== seed.vehicleNumber
      ) {
        continue;
      }
      if (seenVehicleRefs.has(fullVehicleRef)) {
        continue;
      }
      seenVehicleRefs.add(fullVehicleRef);

      const dirKey: '0' | '1' = seed.direction === '1' ? '1' : '0';
      const directionalPath = def.directionalShapePoints?.[dirKey];
      const reverse = directionalPath ? false : dirKey === '1';
      const activeShape = directionalPath || def.shapePoints;
      const rawProgress = (seed.initialOffset + cycleDelta * (seed.baseSpeedMph / 14)) % 1;
      const sample = samplePolylineAtProgress(activeShape, rawProgress, reverse);

      const activeStops =
        def.directionalStops?.[dirKey] || (dirKey === '1' ? orderedStopsReverse : orderedStopsForward);
      const originStop = activeStops[0];
      const destStop = activeStops[activeStops.length - 1];

      const nextStopIdx = Math.min(
        activeStops.length - 1,
        Math.max(1, Math.ceil(rawProgress * (activeStops.length - 1)))
      );
      const nextStop = activeStops[nextStopIdx];
      const distToNextStop = Math.max(
        35,
        Math.round(haversineMeters(sample.location, { lat: nextStop.lat, lng: nextStop.lon }))
      );
      const stopsAway = Math.max(0, Math.round(distToNextStop / 400));

      const presentableDistance =
        distToNextStop < 120
          ? 'approaching'
          : distToNextStop < 260
          ? 'at stop'
          : stopsAway <= 1
          ? `${(distToNextStop / 1609.34).toFixed(1)} mi away`
          : `${stopsAway} stops away`;

      const etaNextStopMs = nowMs + Math.round((distToNextStop / (seed.baseSpeedMph * 0.44704)) * 1000);
      const aimedNextStopMs = etaNextStopMs + seed.adherenceSeconds * 1000;

      const onwardCalls: SiriOnwardCall[] = [];
      let cumulativeDist = distToNextStop;
      for (let sIdx = nextStopIdx; sIdx < activeStops.length; sIdx++) {
        const st = activeStops[sIdx];
        if (sIdx > nextStopIdx) {
          const prev = activeStops[sIdx - 1];
          cumulativeDist += Math.round(haversineMeters({ lat: prev.lat, lng: prev.lon }, { lat: st.lat, lng: st.lon }));
        }
        const stopsCount = sIdx - nextStopIdx;
        const expectedMs = nowMs + Math.round((cumulativeDist / (seed.baseSpeedMph * 0.44704)) * 1000);
        const aimedMs = expectedMs + seed.adherenceSeconds * 1000;

        onwardCalls.push({
          StopPointRef: st.id,
          VisitNumber: 1,
          StopPointName: st.name,
          AimedArrivalTime: new Date(aimedMs).toISOString(),
          ExpectedArrivalTime: new Date(expectedMs).toISOString(),
          Extensions: {
            Distances: {
              PresentableDistance:
                stopsCount === 0
                  ? presentableDistance
                  : `${stopsCount} stop${stopsCount > 1 ? 's' : ''} away`,
              DistanceFromCall: cumulativeDist,
              StopsFromCall: stopsCount,
              CallDistanceAlongRoute: Math.min(sample.totalLengthMeters, sample.distanceTraveledMeters + cumulativeDist),
            },
          },
        });
      }

      const adherenceStatus =
        seed.adherenceSeconds < -120
          ? 'DELAYED'
          : seed.adherenceSeconds > 60
          ? 'EARLY'
          : 'ON_TIME';

      // Realistic dynamic passenger load variation based on route cycle & time
      const loadProgressWave = Math.sin((rawProgress * 2.2 + (seed.initialOffset || 0)) * Math.PI);
      const dynamicPassengerLoad = Math.max(
        5,
        Math.min(
          seed.capacity,
          Math.round(seed.passengerLoad + loadProgressWave * 16 + ((seed.vehicleNumber.charCodeAt(seed.vehicleNumber.length - 1) % 7) - 3))
        )
      );
      const loadRatio = dynamicPassengerLoad / seed.capacity;
      const loadFactor =
        loadRatio > 0.88 ? 'FULL' : loadRatio > 0.68 ? 'HIGH' : loadRatio > 0.35 ? 'MODERATE' : 'LOW';
      const occupancyStatus =
        loadFactor === 'FULL'
          ? 'full'
          : loadFactor === 'HIGH'
          ? 'standingRoomOnly'
          : loadFactor === 'MODERATE'
          ? 'fewSeatsAvailable'
          : 'manySeatsAvailable';

      const journey: SiriMonitoredVehicleJourney = {
        LineRef: def.route.id,
        DirectionRef: seed.direction,
        FramedVehicleJourneyRef: {
          DataFrameRef: dateFrame,
          DatedVehicleJourneyRef: `${def.route.id}_${seed.blockSuffix}_${seed.direction === '0' ? 'NB' : 'SB'}`,
        },
        JourneyPatternRef: `JP_${def.route.shortName.replace('-', '_')}_${seed.direction}`,
        PublishedLineName: def.route.shortName,
        OperatorRef: def.route.agencyId,
        OriginRef: originStop.id,
        OriginName: originStop.name,
        DestinationRef: destStop.id,
        DestinationName: destStop.name,
        OriginAimedDepartureTime: new Date(nowMs - Math.round(rawProgress * def.runTimeMinutes * 60000)).toISOString(),
        DestinationAimedArrivalTime: new Date(nowMs + Math.round((1 - rawProgress) * def.runTimeMinutes * 60000)).toISOString(),
        Monitored: true,
        VehicleLocation: {
          Longitude: Number(sample.location.lng.toFixed(6)),
          Latitude: Number(sample.location.lat.toFixed(6)),
        },
        Bearing: sample.bearing,
        ProgressRate: seed.adherenceSeconds < -150 ? 'slowProgress' : 'normalProgress',
        BlockRef: `MTA_${def.route.depotId}_${seed.blockSuffix}`,
        VehicleRef: fullVehicleRef,
        Occupancy: occupancyStatus,
        MonitoredCall: {
          StopPointRef: nextStop.id,
          VisitNumber: 1,
          StopPointName: nextStop.name,
          AimedArrivalTime: new Date(aimedNextStopMs).toISOString(),
          ExpectedArrivalTime: new Date(etaNextStopMs).toISOString(),
          Extensions: {
            Distances: {
              PresentableDistance: presentableDistance,
              DistanceFromCall: distToNextStop,
              StopsFromCall: stopsAway,
              CallDistanceAlongRoute: sample.distanceTraveledMeters + distToNextStop,
            },
            Capacities: {
              EstimatedPassengerCount: dynamicPassengerLoad,
              EstimatedPassengerCapacity: seed.capacity,
              EstimatedPassengerLoadFactor: loadFactor,
              OccupancyPercent: Math.round(loadRatio * 100),
            },
          },
        },
        OnwardCalls: {
          OnwardCall: onwardCalls,
        },
        Extensions: {
          Capacities: {
            EstimatedPassengerCount: dynamicPassengerLoad,
            EstimatedPassengerCapacity: seed.capacity,
            EstimatedPassengerLoadFactor: loadFactor,
            OccupancyPercent: Math.round(loadRatio * 100),
          },
          OperationalMeta: {
            DepotId: def.route.depotId,
            DepotName: depotObj?.name ?? def.route.depotId,
            Borough: def.route.borough,
            CoachType: seed.coachType,
            SpeedMph: seed.baseSpeedMph,
            ScheduleAdherenceSeconds: seed.adherenceSeconds,
            ScheduleAdherenceStatus: adherenceStatus,
            RouteColorHex: `#${def.route.color}`,
            ProgressRatio: Number(rawProgress.toFixed(4)),
          },
        },
      };

      activities.push({
        RecordedAtTime: nowIso,
        MonitoredVehicleJourney: journey,
      });
    }
  }

  return {
    Siri: {
      ServiceDelivery: {
        ResponseTimestamp: nowIso,
        VehicleMonitoringDelivery: [
          {
            ResponseTimestamp: nowIso,
            ValidUntil: validUntilIso,
            VehicleActivity: activities,
          },
        ],
      },
    },
    _meta: {
      source: 'MTA_SIRI_3D_CACHE_ENGINE',
      apiKeyConfigured: false,
      polledAt: nowIso,
      filterApplied: {
        depotId: options?.depotId,
        borough: options?.borough,
        lineRef: options?.lineRef,
        vehicleRef: options?.vehicleRef,
      },
    },
  };
}

export function generateMonitoredVehicleJourneyTrace(
  vehicleRef: string,
  timestampMs?: number
): SiriMonitoredJourneyTraceResponse | null {
  const nowMs = timestampMs ?? Date.now();
  const vm = generateSiriVehicleMonitoringPayload({ vehicleRef, timestampMs: nowMs });
  const activity = vm.Siri.ServiceDelivery.VehicleMonitoringDelivery[0]?.VehicleActivity[0];
  if (!activity) return null;

  const mvj = activity.MonitoredVehicleJourney;
  const routeDef = ROUTE_CATALOG.find((r) => r.route.id === mvj.LineRef);
  if (!routeDef) return null;

  const dirKey: '0' | '1' = mvj.DirectionRef === '1' ? '1' : '0';
  const directionalPath = routeDef.directionalShapePoints?.[dirKey];
  const reverse = directionalPath ? false : dirKey === '1';
  const activeShape = directionalPath || routeDef.shapePoints;
  const currentProgress = mvj.Extensions?.OperationalMeta?.ProgressRatio ?? 0.5;
  const speedMph = mvj.Extensions?.OperationalMeta?.SpeedMph ?? 14.0;
  const adherenceSec = mvj.Extensions?.OperationalMeta?.ScheduleAdherenceSeconds ?? 0;
  const adherenceStatus = mvj.Extensions?.OperationalMeta?.ScheduleAdherenceStatus ?? 'ON_TIME';

  const historicalPath: SiriMonitoredJourneyTraceResponse['HistoricalPath'] = [];
  const histSteps = 20;
  for (let i = 0; i <= histSteps; i++) {
    const p = (currentProgress * i) / histSteps;
    const pt = samplePolylineAtProgress(activeShape, p, reverse);
    const timeAgoMs = Math.round((currentProgress - p) * routeDef.runTimeMinutes * 60000);
    historicalPath.push({
      lat: Number(pt.location.lat.toFixed(6)),
      lng: Number(pt.location.lng.toFixed(6)),
      timestamp: new Date(nowMs - timeAgoMs).toISOString(),
      speedMph: Number((speedMph * (0.92 + 0.16 * Math.sin(i * 1.3))).toFixed(1)),
    });
  }

  const projectedPath: SiriMonitoredJourneyTraceResponse['ProjectedPath'] = [];
  const projSteps = 20;
  for (let i = 0; i <= projSteps; i++) {
    const p = currentProgress + ((1 - currentProgress) * i) / projSteps;
    const pt = samplePolylineAtProgress(activeShape, p, reverse);
    const timeAheadMs = Math.round((p - currentProgress) * routeDef.runTimeMinutes * 60000);
    projectedPath.push({
      lat: Number(pt.location.lat.toFixed(6)),
      lng: Number(pt.location.lng.toFixed(6)),
      estimatedTimestamp: new Date(nowMs + timeAheadMs).toISOString(),
    });
  }

  const activeStops =
    routeDef.directionalStops?.[dirKey] || (dirKey === '1' ? [...routeDef.stops].reverse() : routeDef.stops);
  const nextStopIdx = Math.min(
    activeStops.length - 1,
    Math.max(1, Math.ceil(currentProgress * (activeStops.length - 1)))
  );
  const historicalCalls: SiriHistoricalStopEvent[] = [];
  for (let i = 0; i < nextStopIdx; i++) {
    const st = activeStops[i];
    const stopProgress = i / Math.max(1, activeStops.length - 1);
    const actualDepMs = nowMs - Math.round((currentProgress - stopProgress) * routeDef.runTimeMinutes * 60000);
    const aimedDepMs = actualDepMs + adherenceSec * 1000;
    historicalCalls.push({
      StopPointRef: st.id,
      StopPointName: st.name,
      AimedDepartureTime: new Date(aimedDepMs).toISOString(),
      ActualDepartureTime: new Date(actualDepMs).toISOString(),
      AdherenceSeconds: adherenceSec,
      Location: { lat: st.lat, lng: st.lon },
    });
  }

  const absSec = Math.abs(adherenceSec);
  const mins = Math.floor(absSec / 60);
  const secs = absSec % 60;
  const sign = adherenceSec < 0 ? '-' : '+';
  const formattedDeviation = `${sign}${mins}:${secs.toString().padStart(2, '0')} (${
    adherenceStatus === 'ON_TIME' ? 'On Schedule' : adherenceStatus === 'DELAYED' ? 'Behind Schedule' : 'Ahead of Schedule'
  })`;

  return {
    VehicleRef: mvj.VehicleRef,
    LineRef: mvj.LineRef,
    PublishedLineName: mvj.PublishedLineName,
    DepotId: mvj.Extensions?.OperationalMeta?.DepotId ?? routeDef.route.depotId,
    DepotName: mvj.Extensions?.OperationalMeta?.DepotName ?? routeDef.route.depotId,
    Borough: routeDef.route.borough,
    RecordedAtTime: activity.RecordedAtTime,
    MonitoredVehicleJourney: mvj,
    HistoricalPath: historicalPath,
    ProjectedPath: projectedPath,
    HistoricalCalls: historicalCalls,
    ScheduleAdherence: {
      deviationSeconds: adherenceSec,
      formattedDeviation,
      status: adherenceStatus,
      headwayTargetMinutes: routeDef.headwayMinutes,
      actualHeadwayMinutes: Number(
        Math.max(2, routeDef.headwayMinutes - adherenceSec / 90).toFixed(1)
      ),
    },
  };
}

export function generateObaScheduleForRoute(routeId: string): ObaScheduleForRouteEntry | null {
  const def = ROUTE_CATALOG.find((r) => r.route.id === routeId || r.route.shortName === routeId);
  if (!def) return null;

  const now = new Date();
  const upcomingDepartures = def.stops.slice(0, 6).map((st, idx) => {
    const depTime = new Date(now.getTime() + (idx * 6 + 3) * 60000);
    const arrTime = new Date(depTime.getTime() - 45000);
    return {
      stopId: st.id,
      stopName: st.name,
      arrivalTime: arrTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }),
      departureTime: depTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }),
      tripId: `${def.route.id}_WK_${1040 + idx * 12}`,
      blockId: `MTA_${def.route.depotId}_${def.route.shortName}-${10 + idx}`,
      headsign: def.route.longName,
    };
  });

  return {
    routeId: def.route.id,
    scheduleDate: now.toISOString().slice(0, 10),
    serviceIds: ['MTA NYCT_WEEKDAY_SDON', 'MTA NYCT_PRIORITY'],
    frequencyWindows: [
      {
        periodName: 'AM Peak (06:30 – 09:30)',
        timeRange: '06:30 - 09:30',
        headwayMinutes: def.headwayMinutes,
        scheduledBuses: def.fleetSeeds.length + 2,
        activeBuses: def.fleetSeeds.length + 2,
        runTimeMinutes: def.runTimeMinutes,
      },
      {
        periodName: 'Midday Base (09:30 – 15:30)',
        timeRange: '09:30 - 15:30',
        headwayMinutes: def.headwayMinutes + 2,
        scheduledBuses: def.fleetSeeds.length,
        activeBuses: def.fleetSeeds.length,
        runTimeMinutes: def.runTimeMinutes - 4,
      },
      {
        periodName: 'PM Peak (15:30 – 19:30)',
        timeRange: '15:30 - 19:30',
        headwayMinutes: def.headwayMinutes,
        scheduledBuses: def.fleetSeeds.length + 2,
        activeBuses: def.fleetSeeds.length + 2,
        runTimeMinutes: def.runTimeMinutes + 3,
      },
    ],
    upcomingDepartures,
  };
}

function buildNYC3DBuildingsCache(): Building3DFootprint[] {
  const buildings: Building3DFootprint[] = [
    // Manhattan iconic skyline
    {
      id: 'bldg-esb',
      name: 'Empire State Building',
      borough: 'Manhattan',
      lat: 40.7484,
      lng: -73.9857,
      widthMeters: 125,
      depthMeters: 62,
      heightMeters: 381,
      rotationDeg: 29,
      isLandmark: true,
      steppedTiers: [
        { scaleX: 1.0, scaleZ: 1.0, heightRatio: 0.22 },
        { scaleX: 0.72, scaleZ: 0.75, heightRatio: 0.62 },
        { scaleX: 0.45, scaleZ: 0.45, heightRatio: 0.16 },
      ],
    },
    {
      id: 'bldg-chrysler',
      name: 'Chrysler Building',
      borough: 'Manhattan',
      lat: 40.7516,
      lng: -73.9755,
      widthMeters: 78,
      depthMeters: 78,
      heightMeters: 319,
      rotationDeg: 29,
      isLandmark: true,
      steppedTiers: [
        { scaleX: 1.0, scaleZ: 1.0, heightRatio: 0.35 },
        { scaleX: 0.65, scaleZ: 0.65, heightRatio: 0.48 },
        { scaleX: 0.35, scaleZ: 0.35, heightRatio: 0.17 },
      ],
    },
    {
      id: 'bldg-1wtc',
      name: 'One World Trade Center',
      borough: 'Manhattan',
      lat: 40.7127,
      lng: -74.0134,
      widthMeters: 82,
      depthMeters: 82,
      heightMeters: 417,
      rotationDeg: 18,
      isLandmark: true,
    },
    // Queens landmarks (Long Island City, Maspeth, Flushing, Jamaica & Astoria)
    {
      id: 'bldg-skyline-lic',
      name: 'Skyline Tower LIC (Tallest in Queens)',
      borough: 'Queens',
      lat: 40.7471,
      lng: -73.9422,
      widthMeters: 68,
      depthMeters: 68,
      heightMeters: 237,
      rotationDeg: 15,
      isLandmark: true,
      steppedTiers: [
        { scaleX: 1.0, scaleZ: 1.0, heightRatio: 0.35 },
        { scaleX: 0.85, scaleZ: 0.85, heightRatio: 0.45 },
        { scaleX: 0.65, scaleZ: 0.65, heightRatio: 0.20 },
      ],
    },
    {
      id: 'bldg-court-square',
      name: 'One Court Square (Citigroup LIC)',
      borough: 'Queens',
      lat: 40.7485,
      lng: -73.9442,
      widthMeters: 75,
      depthMeters: 65,
      heightMeters: 201,
      rotationDeg: 15,
      isLandmark: true,
      steppedTiers: [
        { scaleX: 1.0, scaleZ: 1.0, heightRatio: 0.40 },
        { scaleX: 0.75, scaleZ: 0.75, heightRatio: 0.42 },
        { scaleX: 0.45, scaleZ: 0.45, heightRatio: 0.18 },
      ],
    },
    {
      id: 'bldg-sven-lic',
      name: 'Sven LIC Curved Tower',
      borough: 'Queens',
      lat: 40.7505,
      lng: -73.9410,
      widthMeters: 62,
      depthMeters: 55,
      heightMeters: 188,
      rotationDeg: 22,
      isLandmark: true,
    },
    {
      id: 'bldg-queens-plaza-north',
      name: 'Queens Plaza North Tower',
      borough: 'Queens',
      lat: 40.7522,
      lng: -73.9385,
      widthMeters: 58,
      depthMeters: 52,
      heightMeters: 165,
      rotationDeg: 18,
      isLandmark: true,
    },
    {
      id: 'bldg-silvercup-studios',
      name: 'Silvercup Studios LIC',
      borough: 'Queens',
      lat: 40.7515,
      lng: -73.9475,
      widthMeters: 95,
      depthMeters: 65,
      heightMeters: 75,
      rotationDeg: 12,
      isLandmark: true,
    },
    {
      id: 'bldg-maspeth-logistics',
      name: 'Maspeth Industrial Freight Terminal',
      borough: 'Queens',
      lat: 40.7180,
      lng: -73.9120,
      widthMeters: 135,
      depthMeters: 85,
      heightMeters: 36,
      rotationDeg: 8,
      isLandmark: true,
    },
    {
      id: 'bldg-flushing-commons',
      name: 'Flushing Commons Tower',
      borough: 'Queens',
      lat: 40.7602,
      lng: -73.8315,
      widthMeters: 72,
      depthMeters: 60,
      heightMeters: 145,
      rotationDeg: 5,
      isLandmark: true,
      steppedTiers: [
        { scaleX: 1.0, scaleZ: 1.0, heightRatio: 0.50 },
        { scaleX: 0.75, scaleZ: 0.75, heightRatio: 0.50 },
      ],
    },
    {
      id: 'bldg-queens-crossing',
      name: 'Queens Crossing Commercial Center',
      borough: 'Queens',
      lat: 40.7588,
      lng: -73.8335,
      widthMeters: 80,
      depthMeters: 65,
      heightMeters: 98,
      rotationDeg: 5,
      isLandmark: true,
    },
    {
      id: 'bldg-citi-field',
      name: 'Citi Field Ballpark',
      borough: 'Queens',
      lat: 40.7571,
      lng: -73.8458,
      widthMeters: 175,
      depthMeters: 165,
      heightMeters: 48,
      rotationDeg: 10,
      isLandmark: true,
    },
    {
      id: 'bldg-arthur-ashe',
      name: 'Arthur Ashe Stadium (USTA)',
      borough: 'Queens',
      lat: 40.7499,
      lng: -73.8471,
      widthMeters: 155,
      depthMeters: 155,
      heightMeters: 52,
      rotationDeg: 10,
      isLandmark: true,
    },
    {
      id: 'bldg-unisphere',
      name: 'Flushing Meadows Unisphere & Pavilion',
      borough: 'Queens',
      lat: 40.7464,
      lng: -73.8452,
      widthMeters: 65,
      depthMeters: 65,
      heightMeters: 50,
      rotationDeg: 0,
      isLandmark: true,
    },
    {
      id: 'bldg-jamaica-terminal',
      name: 'Jamaica Central LIRR / AirTrain Transit Hub',
      borough: 'Queens',
      lat: 40.7001,
      lng: -73.8078,
      widthMeters: 160,
      depthMeters: 95,
      heightMeters: 72,
      rotationDeg: 5,
      isLandmark: true,
      steppedTiers: [
        { scaleX: 1.0, scaleZ: 1.0, heightRatio: 0.45 },
        { scaleX: 0.65, scaleZ: 0.65, heightRatio: 0.55 },
      ],
    },
    {
      id: 'bldg-york-college',
      name: 'York College CUNY Campus',
      borough: 'Queens',
      lat: 40.7025,
      lng: -73.7950,
      widthMeters: 130,
      depthMeters: 85,
      heightMeters: 42,
      rotationDeg: 5,
      isLandmark: true,
    },
    {
      id: 'bldg-kaufman-astoria',
      name: 'Kaufman Astoria Studios',
      borough: 'Queens',
      lat: 40.7575,
      lng: -73.9245,
      widthMeters: 120,
      depthMeters: 85,
      heightMeters: 38,
      rotationDeg: 12,
      isLandmark: true,
    },

    // Brooklyn landmarks (Downtown Brooklyn, DUMBO, Williamsburg, Greenpoint, Navy Yard, Red Hook)
    {
      id: 'bldg-brooklyn-tower',
      name: 'The Brooklyn Tower (9 DeKalb - 325m)',
      borough: 'Brooklyn',
      lat: 40.6902,
      lng: -73.9822,
      widthMeters: 66,
      depthMeters: 66,
      heightMeters: 325,
      rotationDeg: 12,
      isLandmark: true,
      steppedTiers: [
        { scaleX: 1.0, scaleZ: 1.0, heightRatio: 0.35 },
        { scaleX: 0.78, scaleZ: 0.78, heightRatio: 0.42 },
        { scaleX: 0.52, scaleZ: 0.52, heightRatio: 0.23 },
      ],
    },
    {
      id: 'bldg-williamsburgh-bank',
      name: 'Williamsburgh Savings Bank Tower (Clocktower)',
      borough: 'Brooklyn',
      lat: 40.6865,
      lng: -73.9782,
      widthMeters: 62,
      depthMeters: 55,
      heightMeters: 156,
      rotationDeg: 10,
      isLandmark: true,
      steppedTiers: [
        { scaleX: 1.0, scaleZ: 1.0, heightRatio: 0.55 },
        { scaleX: 0.65, scaleZ: 0.65, heightRatio: 0.30 },
        { scaleX: 0.35, scaleZ: 0.35, heightRatio: 0.15 },
      ],
    },
    {
      id: 'bldg-barclays-center',
      name: 'Barclays Center Arena',
      borough: 'Brooklyn',
      lat: 40.6828,
      lng: -73.9755,
      widthMeters: 155,
      depthMeters: 120,
      heightMeters: 45,
      rotationDeg: 15,
      isLandmark: true,
    },
    {
      id: 'bldg-brooklyn-borough-hall',
      name: 'Brooklyn Borough Hall & Municipal Center',
      borough: 'Brooklyn',
      lat: 40.6925,
      lng: -73.9902,
      widthMeters: 95,
      depthMeters: 80,
      heightMeters: 110,
      rotationDeg: 12,
      isLandmark: true,
    },
    {
      id: 'bldg-metrotech-center',
      name: 'MetroTech Center (NYU Tandon)',
      borough: 'Brooklyn',
      lat: 40.6938,
      lng: -73.9855,
      widthMeters: 110,
      depthMeters: 90,
      heightMeters: 135,
      rotationDeg: 12,
      isLandmark: true,
    },
    {
      id: 'bldg-domino-sugar',
      name: 'Domino Sugar Refinery & Waterfront',
      borough: 'Brooklyn',
      lat: 40.7145,
      lng: -73.9655,
      widthMeters: 125,
      depthMeters: 75,
      heightMeters: 85,
      rotationDeg: 15,
      isLandmark: true,
      steppedTiers: [
        { scaleX: 1.0, scaleZ: 1.0, heightRatio: 0.60 },
        { scaleX: 0.70, scaleZ: 0.70, heightRatio: 0.40 },
      ],
    },
    {
      id: 'bldg-one-south-first',
      name: 'One South First Williamsburg Tower',
      borough: 'Brooklyn',
      lat: 40.7160,
      lng: -73.9650,
      widthMeters: 75,
      depthMeters: 70,
      heightMeters: 140,
      rotationDeg: 15,
      isLandmark: true,
    },
    {
      id: 'bldg-greenpoint-landing',
      name: 'Greenpoint Landing Waterfront Towers',
      borough: 'Brooklyn',
      lat: 40.7335,
      lng: -73.9545,
      widthMeters: 70,
      depthMeters: 65,
      heightMeters: 130,
      rotationDeg: 12,
      isLandmark: true,
    },
    {
      id: 'bldg-navy-yard-77',
      name: 'Brooklyn Navy Yard Building 77 Tech Hub',
      borough: 'Brooklyn',
      lat: 40.7005,
      lng: -73.9715,
      widthMeters: 165,
      depthMeters: 85,
      heightMeters: 58,
      rotationDeg: 14,
      isLandmark: true,
    },
    {
      id: 'bldg-dock-72',
      name: 'Dock 72 Brooklyn Navy Yard',
      borough: 'Brooklyn',
      lat: 40.7018,
      lng: -73.9695,
      widthMeters: 120,
      depthMeters: 60,
      heightMeters: 75,
      rotationDeg: 14,
      isLandmark: true,
    },
    {
      id: 'bldg-red-hook-terminal',
      name: 'Red Hook Cruise Terminal & Waterfront Piers',
      borough: 'Brooklyn',
      lat: 40.6780,
      lng: -74.0115,
      widthMeters: 150,
      depthMeters: 70,
      heightMeters: 28,
      rotationDeg: 20,
      isLandmark: true,
    },
    {
      id: 'bldg-brooklyn-museum',
      name: 'Brooklyn Museum & Grand Army Plaza',
      borough: 'Brooklyn',
      lat: 40.6715,
      lng: -73.9635,
      widthMeters: 130,
      depthMeters: 95,
      heightMeters: 45,
      rotationDeg: 8,
      isLandmark: true,
    },
  ];

  // 3D Transit Maintenance & Charging Facilities for all MTA Depots across Queens, Brooklyn, & Manhattan
  for (const depot of MTA_DEPOTS) {
    const isGrandAve = depot.id === 'GA';
    buildings.push({
      id: `bldg-depot-${depot.id.toLowerCase()}`,
      name: `${depot.name} (${depot.borough})`,
      borough: depot.borough,
      lat: depot.location.lat,
      lng: depot.location.lng,
      widthMeters: isGrandAve ? 180 : 140,
      depthMeters: isGrandAve ? 110 : 90,
      heightMeters: isGrandAve ? 32 : 24,
      rotationDeg: 12,
      isLandmark: true,
      steppedTiers: [
        { scaleX: 1.0, scaleZ: 1.0, heightRatio: 0.65 },
        { scaleX: 0.75, scaleZ: 0.75, heightRatio: 0.35 },
      ],
    });
  }

  // Procedural Urban Street Blocks for Queens, Brooklyn, and Manhattan (Strictly filtered to inland landmass polygons)
  const zones: Array<{
    prefix: string;
    borough: string;
    startLat: number;
    endLat: number;
    startLng: number;
    endLng: number;
    rows: number;
    cols: number;
    minH: number;
    maxH: number;
    rot: number;
  }> = [
    // Queens: Maspeth (Grand Avenue Depot Corridor)
    { prefix: 'qns-mas', borough: 'Queens', startLat: 40.7140, endLat: 40.7280, startLng: -73.9240, endLng: -73.9020, rows: 7, cols: 7, minH: 24, maxH: 68, rot: 10 },
    // Queens: Long Island City & Sunnyside
    { prefix: 'qns-lic', borough: 'Queens', startLat: 40.7420, endLat: 40.7620, startLng: -73.9520, endLng: -73.9180, rows: 8, cols: 8, minH: 38, maxH: 195, rot: 15 },
    // Queens: Astoria & Woodside
    { prefix: 'qns-ast', borough: 'Queens', startLat: 40.7550, endLat: 40.7750, startLng: -73.9320, endLng: -73.8980, rows: 7, cols: 7, minH: 26, maxH: 95, rot: 12 },
    // Queens: Flushing & Corona
    { prefix: 'qns-fls', borough: 'Queens', startLat: 40.7420, endLat: 40.7680, startLng: -73.8520, endLng: -73.8160, rows: 7, cols: 7, minH: 28, maxH: 135, rot: 8 },
    // Queens: Jamaica & Forest Hills
    { prefix: 'qns-jam', borough: 'Queens', startLat: 40.6880, endLat: 40.7220, startLng: -73.8250, endLng: -73.7780, rows: 7, cols: 7, minH: 26, maxH: 105, rot: 6 },
    // Brooklyn: Downtown Brooklyn, DUMBO & Brooklyn Navy Yard
    { prefix: 'bkl-dt', borough: 'Brooklyn', startLat: 40.6840, endLat: 40.7010, startLng: -73.9940, endLng: -73.9620, rows: 9, cols: 8, minH: 36, maxH: 225, rot: 12 },
    // Brooklyn: Williamsburg & Greenpoint
    { prefix: 'bkl-wbg', borough: 'Brooklyn', startLat: 40.7050, endLat: 40.7330, startLng: -73.9620, endLng: -73.9360, rows: 8, cols: 8, minH: 28, maxH: 125, rot: 15 },
    // Brooklyn: Bushwick & Bedford-Stuyvesant
    { prefix: 'bkl-bsh', borough: 'Brooklyn', startLat: 40.6820, endLat: 40.7060, startLng: -73.9450, endLng: -73.9120, rows: 7, cols: 7, minH: 24, maxH: 75, rot: 10 },
    // Brooklyn: Red Hook, Carroll Gardens & Gowanus
    { prefix: 'bkl-red', borough: 'Brooklyn', startLat: 40.6720, endLat: 40.6880, startLng: -74.0080, endLng: -73.9820, rows: 6, cols: 6, minH: 22, maxH: 70, rot: 18 },
    // Brooklyn: Flatbush, Crown Heights & Prospect Lefferts
    { prefix: 'bkl-flt', borough: 'Brooklyn', startLat: 40.6180, endLat: 40.6750, startLng: -73.9650, endLng: -73.9220, rows: 8, cols: 7, minH: 24, maxH: 85, rot: 6 },
    // Manhattan: Midtown Canyon
    { prefix: 'man-mid', borough: 'Manhattan', startLat: 40.7400, endLat: 40.7680, startLng: -73.9960, endLng: -73.9680, rows: 9, cols: 8, minH: 55, maxH: 245, rot: 29 },
    // Manhattan: Lower Manhattan Financial District & SoHo
    { prefix: 'man-low', borough: 'Manhattan', startLat: 40.7050, endLat: 40.7280, startLng: -74.0130, endLng: -73.9880, rows: 8, cols: 7, minH: 48, maxH: 220, rot: 18 },
  ];

  let idx = 0;
  for (const z of zones) {
    for (let r = 0; r < z.rows; r++) {
      for (let c = 0; c < z.cols; c++) {
        idx++;
        const hash = Math.abs(Math.sin(idx * 17.1898 + r * 63.233 + c * 41.719));
        if (hash < 0.14) continue;

        const latFrac = z.rows > 1 ? r / (z.rows - 1) : 0.5;
        const lngFrac = z.cols > 1 ? c / (z.cols - 1) : 0.5;
        const lat = z.startLat + (z.endLat - z.startLat) * latFrac + (hash - 0.5) * 0.0012;
        const lng = z.startLng + (z.endLng - z.startLng) * lngFrac + (((idx * 5) % 9) / 9 - 0.5) * 0.0014;

        const heightBias = Math.pow(hash, 1.25);
        const heightMeters = Math.round(z.minH + (z.maxH - z.minH) * heightBias);
        const widthMeters = Math.round(44 + ((idx * 13) % 44));
        const depthMeters = Math.round(38 + ((idx * 19) % 38));

        // Strictly reject any building whose center or perimeter footprint approaches water
        if (!isBuildingFootprintOnLand(lat, lng, widthMeters, depthMeters, 95, z.borough)) {
          continue;
        }

        buildings.push({
          id: `bldg-${z.prefix}-${idx}`,
          borough: z.borough,
          lat: Number(lat.toFixed(5)),
          lng: Number(lng.toFixed(5)),
          widthMeters,
          depthMeters,
          heightMeters,
          rotationDeg: z.rot,
        });
      }
    }
  }

  return buildings.filter((b) =>
    b.isLandmark
      ? isBuildingFootprintOnLand(b.lat, b.lng, b.widthMeters, b.depthMeters, 10)
      : isBuildingFootprintOnLand(b.lat, b.lng, b.widthMeters, b.depthMeters, 95, b.borough)
  );
}

export const NYC_3D_BUILDINGS: Building3DFootprint[] = buildNYC3DBuildingsCache();

