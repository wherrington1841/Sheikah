export async function getLocationHistoryForDay(env, localDate, timezoneOffset, pool) {
  if (timezoneOffset === undefined) {
    timezoneOffset = 0;
  }

  if (!pool) return [];

  let client;
  try {
    client = await pool.connect();
    const startLocalMs = new Date(`${localDate}T00:00:00Z`).getTime();
    const endLocalMs = new Date(`${localDate}T23:59:59.999Z`).getTime();
    const startUtc = new Date(startLocalMs + timezoneOffset * 60 * 1000);
    const endUtc = new Date(endLocalMs + timezoneOffset * 60 * 1000);

    const res = await client.query(
      'SELECT * FROM location_history WHERE timestamp >= $1 AND timestamp <= $2 ORDER BY timestamp ASC',
      [startUtc.toISOString(), endUtc.toISOString()]
    );
    return res.rows;
  } catch (err) {
    console.error('Error fetching location history from database:', err);
    return [];
  } finally {
    if (client) {
      client.release();
    }
  }
}

export function getDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371e3; // meters
  const phi1 = lat1 * Math.PI / 180;
  const phi2 = lat2 * Math.PI / 180;
  const deltaPhi = (lat2 - lat1) * Math.PI / 180;
  const deltaLambda = (lon2 - lon1) * Math.PI / 180;

  const a = Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) *
    Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

export function isSameLocation(loc1, loc2) {
  const name1 = loc1.name ? loc1.name.trim() : '';
  const name2 = loc2.name ? loc2.name.trim() : '';
  if (name1 && name2 && name1.toLowerCase() === name2.toLowerCase()) {
    return true;
  }

  const addr1 = loc1.address ? loc1.address.replace(/\r?\n/g, ', ').replace(/\s+/g, ' ').trim() : '';
  const addr2 = loc2.address ? loc2.address.replace(/\r?\n/g, ', ').replace(/\s+/g, ' ').trim() : '';
  if (addr1 && addr2 && addr1.toLowerCase() === addr2.toLowerCase()) {
    return true;
  }

  const lat1 = parseFloat(loc1.latitude);
  const lon1 = parseFloat(loc1.longitude);
  const lat2 = parseFloat(loc2.latitude);
  const lon2 = parseFloat(loc2.longitude);

  if (!isNaN(lat1) && !isNaN(lon1) && !isNaN(lat2) && !isNaN(lon2)) {
    const dist = getDistanceMeters(lat1, lon1, lat2, lon2);
    return dist < 150; // 150 meters threshold
  }

  return false;
}
