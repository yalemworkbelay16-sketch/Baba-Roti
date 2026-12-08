const DEFAULT_CAFE_COORDS = { lat: 8.9974, lng: 38.7867 }; // Bole, around Alem Cinema, Addis Ababa

const ADDIS_AREAS = [
  { keys: ['alem cinema', 'baba roti'], name: 'Bole (Alem Cinema)', lat: 8.9974, lng: 38.7867 },
  { keys: ['edna mall', 'bole medhanialem', 'medhanialem'], name: 'Bole Medhanialem', lat: 8.9970, lng: 38.7885 },
  { keys: ['bole michael', 'michael'], name: 'Bole Michael', lat: 8.9835, lng: 38.7795 },
  { keys: ['bole bulbula', 'bulbula'], name: 'Bole Bulbula', lat: 8.9570, lng: 38.7820 },
  { keys: ['bole'], name: 'Bole', lat: 8.9935, lng: 38.7910 },
  { keys: ['goro'], name: 'Goro', lat: 8.9958, lng: 38.8315 },
  { keys: ['koye feche', 'koyfech', 'koyefech', 'koye fech', 'koyfeche', 'koye', 'qoye'], name: 'Koye Feche', lat: 8.8890, lng: 38.8090 },
  { keys: ['tulu dimtu', 'tuludimtu'], name: 'Tulu Dimtu', lat: 8.8840, lng: 38.8210 },
  { keys: ['gerji'], name: 'Gerji', lat: 9.0020, lng: 38.8130 },
  { keys: ['summit', 'sammit'], name: 'Summit', lat: 9.0070, lng: 38.8540 },
  { keys: ['cmc'], name: 'CMC', lat: 9.0205, lng: 38.8430 },
  { keys: ['ayat'], name: 'Ayat', lat: 9.0190, lng: 38.8750 },
  { keys: ['tafo'], name: 'Tafo', lat: 9.0350, lng: 38.8890 },
  { keys: ['megenagna'], name: 'Megenagna', lat: 9.0195, lng: 38.8015 },
  { keys: ['22', 'haya hulet', 'hayahulet'], name: '22 (Haya Hulet)', lat: 9.0110, lng: 38.7870 },
  { keys: ['atlas'], name: 'Atlas', lat: 9.0040, lng: 38.7810 },
  { keys: ['kazanchis', 'kasanchis'], name: 'Kazanchis', lat: 9.0155, lng: 38.7655 },
  { keys: ['hayat', 'hayat hospital'], name: 'Hayat', lat: 9.0185, lng: 38.8595 },
  { keys: ['kotebe'], name: 'Kotebe', lat: 9.0430, lng: 38.8290 },
  { keys: ['kara'], name: 'Kara', lat: 9.0510, lng: 38.8550 },
  { keys: ['yeka'], name: 'Yeka', lat: 9.0380, lng: 38.7920 },
  { keys: ['4 kilo', 'arat kilo', '4kilo'], name: '4 Kilo', lat: 9.0330, lng: 38.7630 },
  { keys: ['6 kilo', 'sidist kilo', '6kilo'], name: '6 Kilo', lat: 9.0460, lng: 38.7610 },
  { keys: ['5 kilo', 'amist kilo'], name: '5 Kilo', lat: 9.0400, lng: 38.7625 },
  { keys: ['piassa', 'piazza'], name: 'Piassa', lat: 9.0331, lng: 38.7501 },
  { keys: ['mexico'], name: 'Mexico', lat: 9.0105, lng: 38.7450 },
  { keys: ['stadium', 'meskel square', 'meskel'], name: 'Meskel Square / Stadium', lat: 9.0108, lng: 38.7612 },
  { keys: ['sarbet'], name: 'Sarbet', lat: 8.9960, lng: 38.7490 },
  { keys: ['old airport'], name: 'Old Airport', lat: 8.9905, lng: 38.7380 },
  { keys: ['bisrate gabriel', 'bisrat'], name: 'Bisrate Gabriel', lat: 8.9890, lng: 38.7435 },
  { keys: ['gotera'], name: 'Gotera', lat: 8.9830, lng: 38.7590 },
  { keys: ['kera', 'qera'], name: 'Kera', lat: 8.9850, lng: 38.7460 },
  { keys: ['lebu'], name: 'Lebu', lat: 8.9440, lng: 38.7380 },
  { keys: ['jemo'], name: 'Jemo', lat: 8.9470, lng: 38.7240 },
  { keys: ['lafto', 'nifas silk'], name: 'Nifas Silk / Lafto', lat: 8.9560, lng: 38.7510 },
  { keys: ['saris'], name: 'Saris', lat: 8.9530, lng: 38.7685 },
  { keys: ['kality', 'kaliti'], name: 'Kaliti', lat: 8.9180, lng: 38.7690 },
  { keys: ['akaki'], name: 'Akaki', lat: 8.8820, lng: 38.7860 },
  { keys: ['lideta'], name: 'Lideta', lat: 9.0110, lng: 38.7370 },
  { keys: ['merkato'], name: 'Merkato', lat: 9.0305, lng: 38.7395 },
  { keys: ['tor hailoch', 'torhailoch'], name: 'Tor Hailoch', lat: 9.0065, lng: 38.7190 },
  { keys: ['bethel'], name: 'Bethel', lat: 9.0030, lng: 38.7020 },
  { keys: ['kolfe'], name: 'Kolfe', lat: 9.0190, lng: 38.7140 },
  { keys: ['wingate'], name: 'Wingate', lat: 9.0480, lng: 38.7250 },
  { keys: ['shiromeda'], name: 'Shiromeda', lat: 9.0600, lng: 38.7620 },
  { keys: ['entoto'], name: 'Entoto', lat: 9.0750, lng: 38.7650 },
];

function calcDistanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function detectAddisArea(locationText, cafeCoords = DEFAULT_CAFE_COORDS) {
  const text = String(locationText || '').trim().toLowerCase();
  if (!text) return null;
  const cLat = Number(cafeCoords?.lat) || DEFAULT_CAFE_COORDS.lat;
  const cLng = Number(cafeCoords?.lng) || DEFAULT_CAFE_COORDS.lng;

  for (const area of ADDIS_AREAS) {
    if (area.keys.some((k) => text.includes(k))) {
      const dist = calcDistanceKm(cLat, cLng, area.lat, area.lng);
      return {
        matchedName: area.name,
        lat: area.lat,
        lng: area.lng,
        distanceKm: Number(dist.toFixed(2)),
      };
    }
  }
  return null;
}

function formatDistanceLabel(km) {
  if (km === null || km === undefined || Number.isNaN(Number(km))) return '';
  const n = Number(km);
  if (n < 1) return `${Math.round(n * 1000)} m away`;
  return `${n.toFixed(2)} km away`;
}

module.exports = {
  DEFAULT_CAFE_COORDS,
  ADDIS_AREAS,
  calcDistanceKm,
  detectAddisArea,
  formatDistanceLabel,
};
