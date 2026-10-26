import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  GpsLocation,
  NearbyRouteMatch,
  GpsPreset,
  NYC_GPS_PRESETS,
  findNearbyRoutes,
  findNearestDepot,
} from '../services/gpsLocationService';
import { ROUTE_CATALOG } from '../data/nycMtaCache';

export function useGpsLocation() {
  const [userLocation, setUserLocation] = useState<GpsLocation | null>(null);
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [isGpsActive, setIsGpsActive] = useState<boolean>(false);
  const [filterRadiusMeters, setFilterRadiusMeters] = useState<number>(1500); // 1.5km (~0.9 mi)
  const [filterMapToNearby, setFilterMapToNearby] = useState<boolean>(true);
  const [isWatching, setIsWatching] = useState<boolean>(false);

  // Compute nearby routes based on current user location
  const nearbyRoutes = useMemo<NearbyRouteMatch[]>(() => {
    if (!userLocation) return [];
    return findNearbyRoutes(
      { lat: userLocation.lat, lng: userLocation.lng },
      ROUTE_CATALOG,
      filterRadiusMeters
    );
  }, [userLocation, filterRadiusMeters]);

  // Compute nearest depot
  const nearestDepot = useMemo(() => {
    if (!userLocation) return null;
    return findNearestDepot({ lat: userLocation.lat, lng: userLocation.lng });
  }, [userLocation]);

  // Request actual browser GPS position
  const requestCurrentPosition = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsError('Geolocation is not supported by your browser.');
      return;
    }

    setIsLocating(true);
    setGpsError(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude, accuracy } = position.coords;
        const newLocation: GpsLocation = {
          lat: latitude,
          lng: longitude,
          accuracy,
          timestamp: position.timestamp || Date.now(),
          name: 'Your GPS Location',
          isSimulated: false,
        };
        setUserLocation(newLocation);
        setIsGpsActive(true);
        setIsLocating(false);
      },
      (error) => {
        setIsLocating(false);
        let msg = 'Failed to retrieve GPS location.';
        if (error.code === error.PERMISSION_DENIED) {
          msg = 'Location permission was denied. Select an NYC corridor preset below to test GPS route tracking.';
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          msg = 'Location information unavailable. Select an NYC corridor preset below.';
        } else if (error.code === error.TIMEOUT) {
          msg = 'Location request timed out. Select an NYC corridor preset below.';
        }
        setGpsError(msg);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 15000,
      }
    );
  }, []);

  // Set location from preset (great for testing or users outside NYC)
  const setPresetLocation = useCallback((preset: GpsPreset) => {
    setUserLocation({
      lat: preset.lat,
      lng: preset.lng,
      accuracy: 25,
      timestamp: Date.now(),
      name: `${preset.name} (${preset.borough})`,
      isSimulated: true,
    });
    setIsGpsActive(true);
    setGpsError(null);
  }, []);

  // Clear / disable GPS
  const clearGps = useCallback(() => {
    setUserLocation(null);
    setIsGpsActive(false);
    setGpsError(null);
    setIsWatching(false);
  }, []);

  // Watch position toggle
  useEffect(() => {
    if (!isWatching || !navigator.geolocation) return;

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const { latitude, longitude, accuracy } = position.coords;
        setUserLocation((prev) => ({
          lat: latitude,
          lng: longitude,
          accuracy,
          timestamp: position.timestamp || Date.now(),
          name: 'Live GPS Tracking',
          isSimulated: false,
        }));
      },
      (err) => {
        console.warn('GPS watch error:', err);
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 10000,
      }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [isWatching]);

  return {
    userLocation,
    isLocating,
    gpsError,
    isGpsActive,
    nearbyRoutes,
    nearestDepot,
    filterRadiusMeters,
    filterMapToNearby,
    isWatching,
    setFilterRadiusMeters,
    setFilterMapToNearby,
    setIsWatching,
    requestCurrentPosition,
    setPresetLocation,
    clearGps,
    presets: NYC_GPS_PRESETS,
  };
}
