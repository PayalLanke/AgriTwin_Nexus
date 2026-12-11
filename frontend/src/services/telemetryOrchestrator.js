// Normalize observations without manufacturing missing satellite, soil, yield,
// or crop-health values. A blank value means the corresponding measurement is
// not connected or was not returned by its real data source.
export const telemetryOrchestrator = {
  enrichFarmTelemetry(farm) {
    if (!farm) return null;

    const farmerSelectedCrop = farm.farmer_selected_crop || farm.farmerSelectedCrop || farm.cropType || null;
    const farmerConfirmedCrop = farm.farmer_confirmed_crop || farm.farmerConfirmedCrop || null;
    const modelDetectedCrop = farm.model_detected_crop || farm.modelDetectedCrop || null;
    const predictionStatus = farm.crop_prediction_status || farm.cropPredictionStatus ||
      (modelDetectedCrop ? 'low_confidence' : 'pending_analysis');

    const satelliteObservation = farm.last_satellite_observation || farm.lastSatelliteObservation || null;
    const isMeasuredSentinel = satelliteObservation?.data_source?.startsWith('Sentinel-2 public STAC');
    const ndvi = isMeasuredSentinel ? satelliteObservation?.indices?.ndvi : null;
    const satelliteData = isMeasuredSentinel ? {
      source: satelliteObservation.data_source,
      lastDate: satelliteObservation.observation_date || null,
      cloudCover: satelliteObservation.cloud_percentage ?? null,
      status: satelliteObservation.processing_status || satelliteObservation.status,
      tileId: satelliteObservation.product_id || null,
      resolution: '10 m',
      bandsProcessed: ['Red', 'Near infrared']
    } : null;

    const weatherObservation = farm.last_weather_update || farm.lastWeatherUpdate || null;
    const currentWeather = weatherObservation?.current;
    const weatherData = weatherObservation?.status === 'available' && currentWeather ? {
      temperature: currentWeather.temperature_c ?? null,
      humidity: currentWeather.humidity_percent ?? null,
      rainfall: currentWeather.rainfall_mm ?? null,
      windSpeed: currentWeather.wind_speed_kmh ?? null,
      condition: currentWeather.condition || null,
      dataSource: weatherObservation.data_source || null,
      lastUpdated: weatherObservation.last_updated || null
    } : null;

    return {
      ...farm,
      farmer_selected_crop: farmerSelectedCrop,
      farmerSelectedCrop,
      farmer_confirmed_crop: farmerConfirmedCrop,
      farmerConfirmedCrop,
      model_detected_crop: modelDetectedCrop,
      modelDetectedCrop,
      model_confidence: farm.model_confidence ?? farm.modelConfidence ?? null,
      modelConfidence: farm.model_confidence ?? farm.modelConfidence ?? null,
      crop_prediction_status: predictionStatus,
      cropPredictionStatus: predictionStatus,
      satelliteData,
      weatherData,
      soilData: null,
      cropHealthData: ndvi !== null && ndvi !== undefined && Number.isFinite(Number(ndvi)) ? { ndvi: Number(ndvi), ndre: null, savi: null } : null,
      indices: ndvi !== null && ndvi !== undefined && Number.isFinite(Number(ndvi)) ? { ndvi: Number(ndvi), ndre: null, savi: null } : null,
      riskData: null,
      riskScore: null,
      yieldData: null,
      predictedYield: null,
      recommendations: [],
      historicalObservations: [],
      subPlots: []
    };
  }
};
