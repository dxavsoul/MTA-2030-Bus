import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  buildMonitoredVehicleJourneyTraceFromActivity,
  generateMonitoredVehicleJourneyTrace,
  generateObaScheduleForRoute,
  generateSiriVehicleMonitoringPayload,
  MTA_AGENCIES,
  MTA_DEPOTS,
  ROUTE_CATALOG,
} from './src/data/nycMtaCache.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MTA_SIRI_VEHICLE_MONITORING_URL =
  'https://bustime.mta.info/api/siri/vehicle-monitoring.json';
const MTA_OBA_BASE_URL = 'https://bustime.mta.info/api/where';

function getMtaApiKey(): string {
  const raw = process.env.MTA_API_KEY || process.env.NEXT_PUBLIC_MTA_API_KEY || '';
  if (!raw || raw === 'MY_MTA_API_KEY' || raw.trim() === '') {
    return '';
  }
  return raw.trim();
}

function getGoogleMapsApiKey(): string {
  const raw =
    process.env.VITE_GOOGLE_MAPS_API_KEY ||
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY ||
    '';
  if (!raw || raw === 'MY_GOOGLE_MAPS_KEY' || raw.trim() === '') {
    return '';
  }
  return raw.trim();
}

function getGaMeasurementId(): string {
  const raw =
    process.env.VITE_GA_MEASUREMENT_ID ||
    process.env.GA_MEASUREMENT_ID ||
    process.env.VITE_GOOGLE_ANALYTICS_ID ||
    process.env.GOOGLE_ANALYTICS_ID ||
    process.env.VITE_GA_ID ||
    process.env.GA_ID ||
    process.env.VITE_GOOGLE_TAG_ID ||
    process.env.GOOGLE_TAG_ID ||
    process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ||
    process.env.NEXT_PUBLIC_GA_ID ||
    '';
  const trimmed = raw.trim().replace(/^["']|["']$/g, '');
  if (!/^(G|AW|DC|GT)-[A-Z0-9]+$/i.test(trimmed)) {
    return '';
  }
  return trimmed;
}

const GOOGLE_TAG_PLACEHOLDER = '<!-- GOOGLE_TAG_PLACEHOLDER -->';

function injectGoogleTag(html: string, measurementId: string): string {
  if (!measurementId) {
    return html.replace(GOOGLE_TAG_PLACEHOLDER, '');
  }
  if (html.includes('googletagmanager.com/gtag/js')) {
    return html.replace(GOOGLE_TAG_PLACEHOLDER, '');
  }
  const snippet = [
    '<!-- Google tag (gtag.js) -->',
    `<script async src="https://www.googletagmanager.com/gtag/js?id=${measurementId}"></script>`,
    '<script>',
    '  window.dataLayer = window.dataLayer || [];',
    '  function gtag(){dataLayer.push(arguments);}',
    "  gtag('js', new Date());",
    `  gtag('config', '${measurementId}');`,
    '</script>',
  ].join('\n    ');

  if (html.includes(GOOGLE_TAG_PLACEHOLDER)) {
    return html.replace(GOOGLE_TAG_PLACEHOLDER, snippet);
  }
  return html.replace(/<head([^>]*)>/i, `<head$1>\n    ${snippet}`);
}

function encodePolyline(points: Array<{ lat: number; lng: number }>): string {
  let lastLat = 0;
  let lastLng = 0;
  let result = '';

  const encodeSignedNumber = (num: number): string => {
    let sgnNum = num << 1;
    if (num < 0) sgnNum = ~sgnNum;
    let encoded = '';
    while (sgnNum >= 0x20) {
      encoded += String.fromCharCode((0x20 | (sgnNum & 0x1f)) + 63);
      sgnNum >>= 5;
    }
    encoded += String.fromCharCode(sgnNum + 63);
    return encoded;
  };

  for (const pt of points) {
    const lat = Math.round(pt.lat * 1e5);
    const lng = Math.round(pt.lng * 1e5);
    result += encodeSignedNumber(lat - lastLat);
    result += encodeSignedNumber(lng - lastLng);
    lastLat = lat;
    lastLng = lng;
  }

  return result;
}

async function startServer() {
  const app = express();

  const args = process.argv.slice(2);
  let port = 3000;
  let host = '0.0.0.0';
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--port' && args[i + 1]) {
      const parsed = parseInt(args[i + 1], 10);
      if (!isNaN(parsed)) port = parsed;
    }
    if (args[i] === '--host' && args[i + 1]) {
      host = args[i + 1];
    }
  }
  if (process.env.PORT) {
    const parsed = parseInt(process.env.PORT, 10);
    if (!isNaN(parsed)) port = parsed;
  }

  app.use(express.json());

  app.get('/api/config/status', (_req, res) => {
    const mtaKey = getMtaApiKey();
    const mapsKey = getGoogleMapsApiKey();
    const gaMeasurementId = getGaMeasurementId();
    res.json({
      mtaApiKeyConfigured: Boolean(mtaKey),
      googleMapsKeyConfigured: Boolean(mapsKey),
      googleMapsApiKey: mapsKey,
      mapId: process.env.VITE_GOOGLE_MAPS_MAP_ID || 'DEMO_MAP_ID',
      gaMeasurementId,
      siriVersion: '2.0',
      obaVersion: 2,
      serverTimestamp: new Date().toISOString(),
    });
  });

  app.get('/api/depots', (req, res) => {
    const borough = req.query.borough as string | undefined;
    let filteredDepots = MTA_DEPOTS;
    let filteredRoutes = ROUTE_CATALOG.map((r) => r.route);

    if (borough && borough !== 'ALL') {
      filteredDepots = MTA_DEPOTS.filter((d) => d.borough === borough);
      filteredRoutes = filteredRoutes.filter((r) => r.borough === borough);
    }

    res.json({
      depots: filteredDepots,
      routes: filteredRoutes,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/siri/vehicle-monitoring', async (req, res) => {
    const lineRef = (req.query.LineRef as string) || (req.query.lineRef as string) || undefined;
    const vehicleRef = (req.query.VehicleRef as string) || (req.query.vehicleRef as string) || undefined;
    const depotId = (req.query.depotId as string) || undefined;
    const borough = (req.query.borough as string) || undefined;
    const forceCache = req.query.mode === 'cache';
    const mtaKey = getMtaApiKey();

    if (mtaKey && !forceCache && (lineRef || vehicleRef)) {
      try {
        const params = new URLSearchParams({
          key: mtaKey,
          version: '2',
          VehicleMonitoringDetailLevel: 'calls',
        });
        if (lineRef && lineRef !== 'ALL') params.set('LineRef', lineRef);
        if (vehicleRef) params.set('VehicleRef', vehicleRef);

        const upstreamRes = await fetch(`${MTA_SIRI_VEHICLE_MONITORING_URL}?${params.toString()}`, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(4500),
        });

        if (upstreamRes.ok) {
          const liveData = await upstreamRes.json();
          const delivery = liveData?.Siri?.ServiceDelivery?.VehicleMonitoringDelivery?.[0];
          const activities = delivery?.VehicleActivity;
          if (Array.isArray(activities) && activities.length > 0) {
            const toStr = (v: unknown, fallback = ''): string => {
              if (typeof v === 'string') return v;
              if (Array.isArray(v)) return typeof v[0] === 'string' ? v[0] : fallback;
              return v !== null && v !== undefined ? String(v) : fallback;
            };
            delivery.VehicleActivity = activities.map((act: any) => {
              const mvj = act?.MonitoredVehicleJourney ?? {};
              const mc = mvj.MonitoredCall ?? {};
              const ocList = Array.isArray(mvj.OnwardCalls?.OnwardCall)
                ? mvj.OnwardCalls.OnwardCall
                : [];
              // MTA SIRI v2 Bearing is mathematical degrees CCW from East (0=E, 90=N);
              // normalize to standard compass azimuth (0=N, 90=E, 180=S, 270=W)
              const rawSiriBearing = Number(mvj.Bearing);
              const compassBearing = Number.isFinite(rawSiriBearing)
                ? ((90 - rawSiriBearing) % 360 + 360) % 360
                : 0;
              return {
                ...act,
                MonitoredVehicleJourney: {
                  ...mvj,
                  Bearing: compassBearing,
                  LineRef: toStr(mvj.LineRef),
                  DirectionRef: String(mvj.DirectionRef) === '1' ? '1' : '0',
                  PublishedLineName: toStr(
                    mvj.PublishedLineName,
                    toStr(mvj.LineRef).replace(/^MTA\s+(?:NYCT|BC)_/i, '')
                  ),
                  DestinationName: toStr(mvj.DestinationName, 'In Service'),
                  OriginName: toStr(mvj.OriginName, 'Origin Terminal'),
                  VehicleRef: toStr(mvj.VehicleRef),
                  MonitoredCall: {
                    ...mc,
                    StopPointRef: toStr(mc.StopPointRef),
                    StopPointName: toStr(mc.StopPointName, 'Approaching Stop'),
                  },
                  OnwardCalls: {
                    OnwardCall: ocList.map((c: any) => ({
                      ...c,
                      StopPointRef: toStr(c?.StopPointRef),
                      StopPointName: toStr(c?.StopPointName, 'Upcoming Stop'),
                    })),
                  },
                },
              };
            });
            return res.json({
              ...liveData,
              _meta: {
                source: 'LIVE_MTA_SIRI_API',
                apiKeyConfigured: true,
                polledAt: new Date().toISOString(),
                filterApplied: { depotId, borough, lineRef, vehicleRef },
              },
            });
          }
        }
      } catch (_err) {
        // Fall back gracefully to cache
      }
    }

    const payload = generateSiriVehicleMonitoringPayload({
      depotId,
      borough,
      lineRef,
      vehicleRef,
    });
    if (payload._meta) {
      payload._meta.apiKeyConfigured = Boolean(mtaKey);
    }
    return res.json(payload);
  });

  app.get('/api/siri/monitored-vehicle-journey', async (req, res) => {
    const vehicleRef = (req.query.VehicleRef as string) || (req.query.vehicleRef as string);
    const lineRef = (req.query.LineRef as string) || (req.query.lineRef as string) || undefined;
    const forceCache = req.query.mode === 'cache';
    if (!vehicleRef) {
      return res.status(400).json({
        error: 'Missing required query parameter: VehicleRef',
      });
    }

    const mtaKey = getMtaApiKey();
    if (mtaKey && !forceCache) {
      try {
        const params = new URLSearchParams({
          key: mtaKey,
          version: '2',
          VehicleMonitoringDetailLevel: 'calls',
          VehicleRef: vehicleRef,
        });
        if (lineRef && lineRef !== 'ALL') {
          params.set('LineRef', lineRef);
        }

        const upstreamRes = await fetch(`${MTA_SIRI_VEHICLE_MONITORING_URL}?${params.toString()}`, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(4500),
        });

        if (upstreamRes.ok) {
          const liveData = await upstreamRes.json();
          const delivery = liveData?.Siri?.ServiceDelivery?.VehicleMonitoringDelivery?.[0];
          const liveActivities = delivery?.VehicleActivity;
          if (Array.isArray(liveActivities) && liveActivities.length > 0) {
            const toStr = (v: unknown, fallback = ''): string => {
              if (typeof v === 'string') return v;
              if (Array.isArray(v)) return typeof v[0] === 'string' ? v[0] : fallback;
              return v !== null && v !== undefined ? String(v) : fallback;
            };
            const act = liveActivities[0];
            const mvj = act?.MonitoredVehicleJourney ?? {};
            const mc = mvj.MonitoredCall ?? {};
            const ocList = Array.isArray(mvj.OnwardCalls?.OnwardCall)
              ? mvj.OnwardCalls.OnwardCall
              : [];
            const rawSiriBearing = Number(mvj.Bearing);
            const compassBearing = Number.isFinite(rawSiriBearing)
              ? ((90 - rawSiriBearing) % 360 + 360) % 360
              : 0;
            const normalizedActivity = {
              ...act,
              RecordedAtTime: toStr(act?.RecordedAtTime, new Date().toISOString()),
              MonitoredVehicleJourney: {
                ...mvj,
                Bearing: compassBearing,
                LineRef: toStr(mvj.LineRef),
                DirectionRef: String(mvj.DirectionRef) === '1' ? '1' : '0',
                PublishedLineName: toStr(
                  mvj.PublishedLineName,
                  toStr(mvj.LineRef).replace(/^MTA\s+(?:NYCT|BC)_/i, '')
                ),
                DestinationName: toStr(mvj.DestinationName, 'In Service'),
                OriginName: toStr(mvj.OriginName, 'Origin Terminal'),
                VehicleRef: toStr(mvj.VehicleRef, vehicleRef),
                MonitoredCall: {
                  ...mc,
                  StopPointRef: toStr(mc.StopPointRef),
                  StopPointName: toStr(mc.StopPointName, 'Approaching Stop'),
                },
                OnwardCalls: {
                  OnwardCall: ocList.map((c: any) => ({
                    ...c,
                    StopPointRef: toStr(c?.StopPointRef),
                    StopPointName: toStr(c?.StopPointName, 'Upcoming Stop'),
                  })),
                },
              },
            };

            return res.json(buildMonitoredVehicleJourneyTraceFromActivity(normalizedActivity));
          }
        }
      } catch (_err) {
        // Fall back gracefully to simulated cache if live SIRI lookup fails
      }
    }

    const trace = generateMonitoredVehicleJourneyTrace(vehicleRef);
    if (
      !trace ||
      (lineRef &&
        lineRef !== 'ALL' &&
        trace.LineRef.toUpperCase() !== lineRef.trim().toUpperCase())
    ) {
      return res.status(404).json({
        error: `MonitoredVehicleJourney not found for VehicleRef: ${vehicleRef}`,
      });
    }

    return res.json(trace);
  });

  app.get('/api/oba/where/agencies-with-coverage.json', (_req, res) => {
    res.json({
      code: 200,
      currentTime: Date.now(),
      text: 'OK',
      version: 2,
      data: {
        entry: MTA_AGENCIES.map((agency) => ({
          agencyId: agency.id,
          lat: 40.7320,
          lon: -73.9350,
          latSpan: 0.45,
          lonSpan: 0.52,
        })),
        references: {
          agencies: MTA_AGENCIES,
          routes: ROUTE_CATALOG.map((r) => r.route),
          stops: [],
        },
      },
    });
  });

  app.get('/api/oba/where/routes-for-agency/:agencyId.json', (req, res) => {
    const depotId = req.query.depotId as string | undefined;
    const borough = req.query.borough as string | undefined;

    const filteredRoutes = ROUTE_CATALOG.map((r) => r.route).filter((route) => {
      if (depotId && depotId !== 'ALL' && route.depotId !== depotId) return false;
      if (borough && borough !== 'ALL' && route.borough !== borough) return false;
      return true;
    });

    res.json({
      code: 200,
      currentTime: Date.now(),
      text: 'OK',
      version: 2,
      data: {
        entry: {
          list: filteredRoutes,
          limitExceeded: false,
        },
        references: {
          agencies: MTA_AGENCIES,
          routes: filteredRoutes,
          stops: [],
        },
      },
    });
  });

  app.get('/api/oba/where/stops-for-route/:routeId.json', async (req, res) => {
    const rawRouteId = decodeURIComponent(req.params.routeId);
    const mtaKey = getMtaApiKey();

    if (mtaKey && req.query.mode !== 'cache') {
      try {
        const upstreamUrl = `${MTA_OBA_BASE_URL}/stops-for-route/${encodeURIComponent(
          rawRouteId
        )}.json?key=${encodeURIComponent(mtaKey)}&includePolylines=true&version=2`;
        const upstreamRes = await fetch(upstreamUrl, {
          signal: AbortSignal.timeout(4000),
        });
        if (upstreamRes.ok) {
          const liveOba = await upstreamRes.json();
          if (liveOba?.code === 200) {
            return res.json(liveOba);
          }
        }
      } catch (_e) {
        // Fallback to cache
      }
    }

    const def = ROUTE_CATALOG.find(
      (r) => r.route.id === rawRouteId || r.route.shortName === rawRouteId
    );
    if (!def) {
      return res.status(404).json({
        code: 404,
        currentTime: Date.now(),
        text: `Route not found: ${rawRouteId}`,
        version: 2,
      });
    }

    const dir0Points = def.directionalShapePoints?.['0'] || def.shapePoints;
    const dir1Points = def.directionalShapePoints?.['1'];
    const dir0Stops = def.directionalStops?.['0'] || def.stops;
    const dir1Stops = def.directionalStops?.['1'];

    const encodedPoly0 = encodePolyline(dir0Points);
    const encodedPoly1 = dir1Points ? encodePolyline(dir1Points) : null;

    const allStopsMap = new Map(dir0Stops.map((s) => [s.id, s]));
    if (dir1Stops) {
      for (const s of dir1Stops) {
        if (!allStopsMap.has(s.id)) allStopsMap.set(s.id, s);
      }
    }
    const combinedStops = Array.from(allStopsMap.values());
    const stopIds = combinedStops.map((s) => s.id);
    const polylines = [
      { points: encodedPoly0, length: dir0Points.length },
      ...(encodedPoly1 && dir1Points ? [{ points: encodedPoly1, length: dir1Points.length }] : []),
    ];

    const stopGroups = [
      {
        id: '0',
        name: {
          name: dir0Stops[dir0Stops.length - 1]?.name || def.route.longName,
          names: [dir0Stops[dir0Stops.length - 1]?.name || def.route.longName],
          type: 'destination',
        },
        stopIds: dir0Stops.map((s) => s.id),
        polylines: [{ points: encodedPoly0, length: dir0Points.length }],
      },
      ...(dir1Stops && encodedPoly1 && dir1Points
        ? [
            {
              id: '1',
              name: {
                name: dir1Stops[dir1Stops.length - 1]?.name || def.route.longName,
                names: [dir1Stops[dir1Stops.length - 1]?.name || def.route.longName],
                type: 'destination',
              },
              stopIds: dir1Stops.map((s) => s.id),
              polylines: [{ points: encodedPoly1, length: dir1Points.length }],
            },
          ]
        : []),
    ];

    return res.json({
      code: 200,
      currentTime: Date.now(),
      text: 'OK',
      version: 2,
      data: {
        entry: {
          routeId: def.route.id,
          stopIds,
          polylines,
          shapePoints: dir0Points,
          directionalShapePoints: def.directionalShapePoints,
          stopGroupings: [
            {
              type: 'direction',
              ordered: true,
              stopGroups,
            },
          ],
        },
        references: {
          agencies: MTA_AGENCIES,
          routes: [def.route],
          stops: combinedStops,
        },
      },
    });
  });

  app.get('/api/oba/where/schedule-for-route/:routeId.json', (req, res) => {
    const rawRouteId = decodeURIComponent(req.params.routeId);
    const schedule = generateObaScheduleForRoute(rawRouteId);
    const def = ROUTE_CATALOG.find(
      (r) => r.route.id === rawRouteId || r.route.shortName === rawRouteId
    );

    if (!schedule || !def) {
      return res.status(404).json({
        code: 404,
        currentTime: Date.now(),
        text: `Schedule not found for route: ${rawRouteId}`,
        version: 2,
      });
    }

    return res.json({
      code: 200,
      currentTime: Date.now(),
      text: 'OK',
      version: 2,
      data: {
        entry: schedule,
        references: {
          agencies: MTA_AGENCIES,
          routes: [def.route],
          stops: def.stops,
        },
      },
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      configFile: path.resolve(__dirname, 'vite.config.ts'),
      root: __dirname,
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    // Explicit fallback for SPA routes in dev
    app.use('*', async (req, res, next) => {
      const url = req.originalUrl;
      if (url.startsWith('/api')) {
        return next();
      }
      try {
        let template = await fs.promises.readFile(path.resolve(__dirname, 'index.html'), 'utf-8');
        template = await vite.transformIndexHtml(url, template);
        template = injectGoogleTag(template, getGaMeasurementId());
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(template);
      } catch (e) {
        next(e);
      }
    });
  } else {
    const distPath = path.join(__dirname, 'dist');
    const rawIndexHtml = fs.readFileSync(path.join(distPath, 'index.html'), 'utf-8');
    const gaId = getGaMeasurementId();
    const renderedIndexHtml = injectGoogleTag(rawIndexHtml, gaId);

    // Disable automatic index.html serving so "/" always returns the GA-injected HTML
    app.use(express.static(distPath, { index: false }));
    app.get('*', (_req, res) => {
      res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).send(renderedIndexHtml);
    });
  }

  const server = app.listen(port, host, () => {
    const gaId = getGaMeasurementId();
    console.log(`  ➜  Local:   http://localhost:${port}/`);
    console.log(`  ➜  Network: http://${host}:${port}/`);
    console.log(
      `MTA Bus 2030 server ready on http://${host}:${port}${
        gaId ? ` (GA4: ${gaId})` : ' (GA4: not configured)'
      }`
    );
  });

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.warn(`Port ${port} in use, retrying in 500ms...`);
      setTimeout(() => {
        server.close();
        server.listen(port, host);
      }, 500);
    } else {
      console.error('Server listen error:', err);
    }
  });

  const shutdown = () => {
    server.close(() => {
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer();
