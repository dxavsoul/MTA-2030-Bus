import React, { useEffect, useRef } from 'react';
import { useMap } from '@vis.gl/react-google-maps';
import * as d3 from 'd3';
import { SiriVehicleActivity } from '../../types/transit';
import {
  extractBusPoints,
  getHeatmapColorInterpolator,
  identifyCongestionBottlenecks,
} from '../../services/busDensityService';

interface D3GoogleMapsDensityOverlayProps {
  activities: SiriVehicleActivity[];
  visible: boolean;
  boroughFilter: 'ALL' | 'MANHATTAN' | 'BROOKLYN' | 'QUEENS' | 'MANHATTAN_BROOKLYN';
  colorScheme: 'INFERNO' | 'TURBO' | 'YLORRD';
  bandwidth: number; // e.g. 25-45
  opacity: number; // e.g. 0.65
  onSelectBottleneck?: (lat: number, lng: number) => void;
}

export const D3GoogleMapsDensityOverlay: React.FC<D3GoogleMapsDensityOverlayProps> = ({
  activities,
  visible,
  boroughFilter,
  colorScheme,
  bandwidth,
  opacity,
  onSelectBottleneck,
}) => {
  const map = useMap();
  const overlayRef = useRef<google.maps.OverlayView | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!map || !visible) {
      if (overlayRef.current) {
        overlayRef.current.setMap(null);
        overlayRef.current = null;
      }
      return;
    }

    const busPoints = extractBusPoints(activities, boroughFilter);
    const bottlenecks = identifyCongestionBottlenecks(busPoints);

    class D3HeatmapOverlayView extends google.maps.OverlayView {
      canvas: HTMLCanvasElement;

      constructor() {
        super();
        this.canvas = document.createElement('canvas');
        this.canvas.style.position = 'absolute';
        this.canvas.style.left = '0';
        this.canvas.style.top = '0';
        this.canvas.style.pointerEvents = 'none';
        this.canvas.style.zIndex = '15';
        canvasRef.current = this.canvas;
      }

      onAdd() {
        const panes = this.getPanes();
        if (panes?.overlayLayer) {
          panes.overlayLayer.appendChild(this.canvas);
        }
      }

      draw() {
        const projection = this.getProjection();
        if (!projection || !this.canvas) return;

        const mapDiv = map!.getDiv();
        const width = mapDiv.offsetWidth;
        const height = mapDiv.offsetHeight;

        // Position canvas to cover the map viewport
        const bounds = map!.getBounds();
        if (!bounds) return;

        const sw = bounds.getSouthWest();
        const ne = bounds.getNorthEast();
        const swPixel = projection.fromLatLngToDivPixel(sw);
        const nePixel = projection.fromLatLngToDivPixel(ne);

        if (!swPixel || !nePixel) return;

        const left = Math.min(swPixel.x, nePixel.x);
        const top = Math.min(swPixel.y, nePixel.y);
        const canvasWidth = Math.abs(nePixel.x - swPixel.x);
        const canvasHeight = Math.abs(swPixel.y - nePixel.y);

        this.canvas.style.left = `${left}px`;
        this.canvas.style.top = `${top}px`;
        this.canvas.width = canvasWidth;
        this.canvas.height = canvasHeight;

        const ctx = this.canvas.getContext('2d');
        if (!ctx) return;

        ctx.clearRect(0, 0, canvasWidth, canvasHeight);

        // Project bus points into canvas pixel coordinates
        const pixelPoints: { x: number; y: number; speedMph: number }[] = [];
        for (const b of busPoints) {
          const latLng = new google.maps.LatLng(b.lat, b.lng);
          const divPixel = projection.fromLatLngToDivPixel(latLng);
          if (divPixel) {
            const relX = divPixel.x - left;
            const relY = divPixel.y - top;
            if (relX >= 0 && relX <= canvasWidth && relY >= 0 && relY <= canvasHeight) {
              pixelPoints.push({ x: relX, y: relY, speedMph: b.speedMph });
            }
          }
        }

        if (pixelPoints.length === 0) return;

        // 1. D3 Density Contours
        try {
          const density = d3
            .contourDensity<{ x: number; y: number }>()
            .x((d) => d.x)
            .y((d) => d.y)
            .size([canvasWidth, canvasHeight])
            .bandwidth(bandwidth)
            .thresholds(16);

          const contours = density(pixelPoints);
          if (contours.length === 0) return;

          const maxVal = d3.max(contours, (c) => c.value) || 0.001;
          const interpolator = getHeatmapColorInterpolator(colorScheme);
          const colorScale = d3.scaleSequential(interpolator).domain([0, maxVal]);

          const geoPath = d3.geoPath(null, ctx);

          contours.forEach((contour) => {
            ctx.beginPath();
            geoPath(contour);
            ctx.fillStyle = colorScale(contour.value);
            ctx.globalAlpha = opacity * 0.85;
            ctx.fill();
          });

          // 2. Highlight Congestion Bottlenecks with pulsing rings and speed flags
          ctx.globalAlpha = 1.0;
          for (const bn of bottlenecks) {
            const latLng = new google.maps.LatLng(bn.lat, bn.lng);
            const divPixel = projection.fromLatLngToDivPixel(latLng);
            if (!divPixel) continue;

            const bx = divPixel.x - left;
            const by = divPixel.y - top;

            if (bx >= 0 && bx <= canvasWidth && by >= 0 && by <= canvasHeight) {
              const ringColor =
                bn.severity === 'SEVERE'
                  ? 'rgba(239, 68, 68, 0.85)'
                  : bn.severity === 'HIGH'
                  ? 'rgba(245, 158, 11, 0.85)'
                  : 'rgba(56, 189, 248, 0.85)';

              // Outer radar ring
              ctx.beginPath();
              ctx.arc(bx, by, 22, 0, Math.PI * 2);
              ctx.strokeStyle = ringColor;
              ctx.lineWidth = 2.5;
              ctx.setLineDash([4, 4]);
              ctx.stroke();
              ctx.setLineDash([]);

              // Inner hotspot dot
              ctx.beginPath();
              ctx.arc(bx, by, 6, 0, Math.PI * 2);
              ctx.fillStyle = ringColor;
              ctx.fill();

              // Bottleneck badge
              ctx.fillStyle = 'rgba(11, 15, 23, 0.9)';
              ctx.strokeStyle = ringColor;
              ctx.lineWidth = 1;

              const badgeText = `${bn.dominantRoute} · ${bn.avgSpeedMph} mph`;
              ctx.font = 'bold 10px monospace';
              const textWidth = ctx.measureText(badgeText).width;

              const badgeX = bx - textWidth / 2 - 6;
              const badgeY = by - 32;
              const badgeW = textWidth + 12;
              const badgeH = 16;

              ctx.beginPath();
              ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 4);
              ctx.fill();
              ctx.stroke();

              ctx.fillStyle = '#FFFFFF';
              ctx.fillText(badgeText, badgeX + 6, badgeY + 12);
            }
          }
        } catch (err) {
          console.error('Error rendering D3 density overlay:', err);
        }
      }

      onRemove() {
        if (this.canvas.parentNode) {
          this.canvas.parentNode.removeChild(this.canvas);
        }
      }
    }

    const overlay = new D3HeatmapOverlayView();
    overlay.setMap(map);
    overlayRef.current = overlay;

    return () => {
      overlay.setMap(null);
      overlayRef.current = null;
    };
  }, [activities, map, visible, boroughFilter, colorScheme, bandwidth, opacity]);

  return null;
};
