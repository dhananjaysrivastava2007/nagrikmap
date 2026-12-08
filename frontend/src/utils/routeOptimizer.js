const EARTH_RADIUS_KM = 6371;

export function haversineKm(aLat, aLng, bLat, bLng) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const lat1 = toRad(aLat);
  const lat2 = toRad(bLat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function pathDistanceKm(depot, list) {
  if (!list.length) return 0;
  let total = haversineKm(depot.lat, depot.lng, list[0].lat, list[0].lng);
  for (let i = 0; i < list.length - 1; i++) {
    total += haversineKm(list[i].lat, list[i].lng, list[i + 1].lat, list[i + 1].lng);
  }
  return total;
}

function nearestNeighborOrder(startPoint, items) {
  const remaining = [...items];
  const ordered = [];
  let curLat = startPoint.lat;
  let curLng = startPoint.lng;

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = haversineKm(curLat, curLng, remaining[i].lat, remaining[i].lng);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const chosen = remaining.splice(bestIdx, 1)[0];
    ordered.push(chosen);
    curLat = chosen.lat;
    curLng = chosen.lng;
  }
  return ordered;
}

function twoOptRefine(depot, ordered) {
  if (ordered.length < 3) return ordered;
  let best = [...ordered];
  let bestDist = pathDistanceKm(depot, best);
  let improved = true;
  let passes = 0;

  while (improved && passes < 20) {
    improved = false;
    passes += 1;
    for (let i = 0; i < best.length - 1; i++) {
      for (let j = i + 1; j < best.length; j++) {
        const candidate = [
          ...best.slice(0, i),
          ...best.slice(i, j + 1).reverse(),
          ...best.slice(j + 1),
        ];
        const dist = pathDistanceKm(depot, candidate);
        if (dist + 0.001 < bestDist) {
          best = candidate;
          bestDist = dist;
          improved = true;
        }
      }
    }
  }
  return best;
}

export function optimizeDispatchRoute(depot, complaints, { prioritizeEscalated = false } = {}) {
  const openItems = complaints.filter((c) => c.status !== "solved");
  if (!openItems.length) {
    return { stops: [], totalKm: 0, unoptimizedKm: 0, savedPct: 0 };
  }

  const unoptimizedKm = pathDistanceKm(depot, openItems);
  let ordered;

  if (prioritizeEscalated) {
    const escalated = openItems.filter((c) => c.is_escalated);
    const regular = openItems.filter((c) => !c.is_escalated);
    const escOrdered = twoOptRefine(depot, nearestNeighborOrder(depot, escalated));
    const midDepot = escOrdered.length ? escOrdered[escOrdered.length - 1] : depot;
    const regOrdered = twoOptRefine(midDepot, nearestNeighborOrder(midDepot, regular));
    ordered = [...escOrdered, ...regOrdered];
  } else {
    ordered = twoOptRefine(depot, nearestNeighborOrder(depot, openItems));
  }

  const stops = ordered.map((item, idx) => {
    const prev = idx === 0 ? depot : ordered[idx - 1];
    const legKm = haversineKm(prev.lat, prev.lng, item.lat, item.lng);
    return { ...item, stopNumber: idx + 1, legKm: Number(legKm.toFixed(2)) };
  });

  const totalKm = Number(pathDistanceKm(depot, ordered).toFixed(2));
  const savedPct =
    unoptimizedKm > 0.05
      ? Math.max(0, Math.round(((unoptimizedKm - totalKm) / unoptimizedKm) * 100))
      : 0;

  return {
    stops,
    totalKm,
    unoptimizedKm: Number(unoptimizedKm.toFixed(2)),
    savedPct,
  };
}

export async function fetchRoadRouteGeometry(depot, stops) {
  const points = [depot, ...stops].slice(0, 25);
  if (points.length < 2) return null;

  const coords = points.map((p) => `${p.lng},${p.lat}`).join(";");
  const url = `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    const route = data?.routes?.[0];
    if (!route?.geometry?.coordinates?.length) return null;

    return {
      coordinates: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
      distanceKm: Number((route.distance / 1000).toFixed(2)),
      durationMin: Math.max(1, Math.round(route.duration / 60)),
      mode: "osrm-roads",
    };
  } catch {
    return null;
  }
}

export function buildGoogleMapsDirUrl(depot, stops) {
  if (!stops.length) return "";
  const capped = stops.slice(0, 9);
  const dest = capped[capped.length - 1];
  const waypoints = capped.slice(0, -1).map((s) => `${s.lat},${s.lng}`).join("|");
  const params = new URLSearchParams({
    api: "1",
    origin: `${depot.lat},${depot.lng}`,
    destination: `${dest.lat},${dest.lng}`,
    travelmode: "driving",
  });
  if (waypoints) params.set("waypoints", waypoints);
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}
