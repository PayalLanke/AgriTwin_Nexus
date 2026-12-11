// Normalize the backend's real Open-Meteo/OpenWeatherMap response. Missing
// values stay empty; they are never filled with a guessed measurement.
const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1';

export const weatherService = {
  async getFarmWeather(lat = 18.5204, lng = 73.8567) {
    const numLat = Number(lat);
    const numLng = Number(lng);
    const response = await fetch(`${API_BASE}/weather?lat=${numLat}&lon=${numLng}`);
    if (!response.ok) throw new Error(`Weather API returned ${response.status}`);
    const data = await response.json();
    const current = data.current || {};
    const tempC = current.temperature_c ?? null;

    return {
      _raw: data,
      status: data.status || 'weather_unavailable',
      location: { lat: numLat, lng: numLng },
      dataSource: data.data_source || null,
      lastUpdated: data.last_updated || null,
      current: data.status === 'available' ? {
        tempCelsius: tempC,
        tempFahrenheit: tempC == null ? null : Math.round(tempC * 1.8 + 32),
        soilTemperatureC: current.soil_temperature_c ?? null,
        humidityPercent: current.humidity_percent ?? null,
        leafWetnessHours: null,
        windSpeedKmh: current.wind_speed_kmh ?? null,
        windDirection: current.wind_direction ?? null,
        pressureHpa: current.pressure_hpa ?? null,
        rainfallMm: current.rainfall_mm ?? null,
        condition: current.condition ?? null,
        iconEmoji: current.icon_emoji ?? null,
        soilMoistureVolumetric: current.soil_moisture_m3 == null
          ? null
          : Math.round(current.soil_moisture_m3 * 100),
        solarRadiationWm2: current.solar_radiation_wm2 ?? null,
        spraySuitability: current.spray_suitability ?? null,
        isOptimalSpray: current.is_optimal_spray ?? null
      } : null,
      forecast: (data.forecast || []).map((day) => ({
        day: day.day,
        date: day.date,
        tempMax: day.tempMax ?? null,
        tempMin: day.tempMin ?? null,
        humidity: day.humidity ?? null,
        rainProbability: day.rainProbability ?? null,
        rainfallMm: day.rainfallMm ?? null,
        windMaxKmh: day.windMaxKmh ?? null,
        condition: day.condition ?? null,
        icon: day.icon ?? null,
        emoji: day.emoji ?? null,
        agronomicAdvice: day.agronomicAdvice ?? null
      }))
    };
  }
};
