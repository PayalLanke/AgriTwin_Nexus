// Satellite Crop Detection & Dynamic Crop Parameter Engine for AgriTwin Nexus
// Uses Sentinel-2 time-series and farmer-confirmed labels for crop classification.

import { apiClient } from './api';

function isKopargaonLocalLocation(latitude, longitude) {
  const locations = [
    { lat: 19.90194, lon: 74.49428, radiusKm: 1.5 },
    { lat: 19.931, lon: 74.555, radiusKm: 2.2 },
    { lat: 19.885, lon: 74.478, radiusKm: 3.2 }
  ];
  const lat = Number(latitude);
  const lon = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;

  for (const location of locations) {
    const northKm = (lat - location.lat) * 111.32;
    const eastKm = (lon - location.lon) * 111.32 * Math.cos(location.lat * Math.PI / 180);
    if (Math.hypot(northKm, eastKm) <= location.radiusKm) return true;
  }
  return false;
}

export const CROP_PROFILES = {
  'Papaya (पपई / पपीता)': {
    name: 'Papaya',
    category: 'Horticulture Fruit Plantation',
    optimalTempMin: 22,
    optimalTempMax: 35,
    heatStressTemp: 38,
    waterRequirementMm: '1000 - 1500 mm',
    criticalStage: 'Flowering & Fruit Setting',
    ndreThreshold: 0.62,
    seasons: ['perennial', 'kharif', 'zaid'],
    typicalAreaRange: [0.1, 8],
    primaryThreats: ['Papaya Ring Spot Virus (PRSV)', 'Stem / Root Rot', 'Red Spider Mite'],
    weatherSensitivities: {
      highTemp: 'Extreme heat (>38°C) causes flower drop and fruit sunburn.',
      highHumidity: 'Water stagnation and humidity trigger fatal Collar Rot / Phytophthora.',
      waterDeficit: 'Moisture deficit leads to fruit drop and small size.'
    }
  },
  'Maize / Corn (मका / मक्का)': {
    name: 'Maize / Corn',
    category: 'Cereal / Grain',
    optimalTempMin: 20,
    optimalTempMax: 32,
    heatStressTemp: 35,
    waterRequirementMm: '500 - 800 mm',
    criticalStage: 'Tasseling & Silking Stage',
    ndreThreshold: 0.55,
    seasons: ['kharif', 'rabi', 'zaid'],
    typicalAreaRange: [0.3, 25],
    primaryThreats: ['Fall Armyworm', 'Maize Leaf Blight', 'Stalk Rot'],
    weatherSensitivities: {
      highTemp: 'High heat (>35°C) during tasseling causes pollen desiccation and poor kernel set.',
      highHumidity: 'Canopy humidity >70% increases vulnerability to Maydis leaf blight.',
      waterDeficit: 'Water stress at silking stage can reduce yield by up to 40%.'
    }
  },
  'Cotton (कापूस / कपास)': {
    name: 'Cotton',
    category: 'Commercial Fiber',
    optimalTempMin: 21,
    optimalTempMax: 35,
    heatStressTemp: 38,
    waterRequirementMm: '700 - 1200 mm',
    criticalStage: 'Squaring & Boll Formation',
    ndreThreshold: 0.60,
    seasons: ['kharif'],
    typicalAreaRange: [0.5, 40],
    primaryThreats: ['Pink Bollworm', 'Cotton Leaf Curl Virus', 'Fungus Wilt'],
    weatherSensitivities: {
      highTemp: 'Extreme heat (>38°C) causes square shedding and small boll size.',
      highHumidity: 'Excess humidity during boll opening causes boll rot and fiber staining.',
      waterDeficit: 'Moisture stress during boll development reduces fiber length and lint yield.'
    }
  },
  'Sugarcane (ऊस / गन्ना)': {
    name: 'Sugarcane',
    category: 'Cash Crop',
    optimalTempMin: 24,
    optimalTempMax: 38,
    heatStressTemp: 42,
    waterRequirementMm: '1500 - 2500 mm',
    criticalStage: 'Grand Growth Period',
    ndreThreshold: 0.65,
    seasons: ['perennial', 'kharif', 'rabi'],
    typicalAreaRange: [0.4, 35],
    primaryThreats: ['Red Rot', 'Early Shoot Borer', 'Top Borer'],
    weatherSensitivities: {
      highTemp: 'High temperature accelerates elongation if irrigation is ample.',
      highHumidity: 'Persistent damp canopy increases Red Rot fungal outbreak risk.',
      waterDeficit: 'Long dry spells cause cane splitting and reduced sucrose recovery.'
    }
  },
  'Soybean (सोयाबीन)': {
    name: 'Soybean',
    category: 'Oilseed / Legume',
    optimalTempMin: 20,
    optimalTempMax: 30,
    heatStressTemp: 35,
    waterRequirementMm: '450 - 700 mm',
    criticalStage: 'Flowering & Pod Filling',
    ndreThreshold: 0.54,
    seasons: ['kharif'],
    typicalAreaRange: [0.4, 35],
    primaryThreats: ['Yellow Mosaic Virus', 'Stem Fly', 'Spodoptera Caterpillar'],
    weatherSensitivities: {
      highTemp: 'Heat >35°C during bloom triggers flower abortion.',
      highHumidity: 'Prolonged leaf wetness promotes Rust and Anthracnose.',
      waterDeficit: 'Dry conditions during pod filling result in small, flat seeds.'
    }
  },
  'Wheat (गहू / गेहूं)': {
    name: 'Wheat',
    category: 'Cereal / Grain',
    optimalTempMin: 15,
    optimalTempMax: 25,
    heatStressTemp: 28,
    waterRequirementMm: '450 - 650 mm',
    criticalStage: 'Crown Root Initiation & Grain Filling',
    ndreThreshold: 0.58,
    seasons: ['rabi'],
    typicalAreaRange: [0.3, 40],
    primaryThreats: ['Yellow Stripe Rust', 'Leaf Rust', 'Loose Smut'],
    weatherSensitivities: {
      highTemp: 'Terminal heat (>28°C) during grain filling causes premature shriveling.',
      highHumidity: 'Warm humid weather promotes yellow rust fungal spore germination.',
      waterDeficit: 'Moisture deficit at CRI stage severely impairs tillering capability.'
    }
  },
  'Rice / Paddy (भात / चावल)': {
    name: 'Rice / Paddy',
    category: 'Cereal / Grain',
    optimalTempMin: 22,
    optimalTempMax: 33,
    heatStressTemp: 36,
    waterRequirementMm: '1200 - 1600 mm',
    criticalStage: 'Panicle Initiation & Flowering',
    ndreThreshold: 0.62,
    seasons: ['kharif', 'zaid'],
    typicalAreaRange: [0.2, 30],
    primaryThreats: ['Rice Blast', 'Bacterial Leaf Blight', 'Stem Borer'],
    weatherSensitivities: {
      highTemp: 'High night temperatures increase respiration loss and decrease grain weight.',
      highHumidity: 'Relative humidity >80% provides ideal micro-climate for Blast spore germination.',
      waterDeficit: 'Submerged condition loss during panicle initiation causes high spikelet sterility.'
    }
  },
  'Pomegranate (डाळिंब / अनार)': {
    name: 'Pomegranate',
    category: 'Horticulture Fruit',
    optimalTempMin: 25,
    optimalTempMax: 38,
    heatStressTemp: 40,
    waterRequirementMm: '500 - 800 mm',
    criticalStage: 'Fruit Development & Ripening',
    ndreThreshold: 0.56,
    seasons: ['perennial', 'rabi', 'zaid'],
    typicalAreaRange: [0.2, 12],
    primaryThreats: ['Bacterial Oily Spot (Telya)', 'Fruit Borer', 'Wilt Disease'],
    weatherSensitivities: {
      highTemp: 'Sunburn damage on fruits when temperature exceeds 40°C.',
      highHumidity: 'High humidity combined with rain causes severe Bacterial Oily Spot spread.',
      waterDeficit: 'Irregular irrigation causes fruit cracking.'
    }
  },
  'Grapes (द्राक्षे / अंगूर)': {
    name: 'Grapes',
    category: 'Horticulture / Cash Crop',
    optimalTempMin: 18,
    optimalTempMax: 32,
    heatStressTemp: 36,
    waterRequirementMm: '600 - 900 mm',
    criticalStage: 'Berry Setting & Veraison',
    ndreThreshold: 0.60,
    seasons: ['perennial', 'rabi'],
    typicalAreaRange: [0.2, 12],
    primaryThreats: ['Downy Mildew', 'Powdery Mildew', 'Mealybug'],
    weatherSensitivities: {
      highTemp: 'Extreme heat accelerates sugar accumulation before aromatic development.',
      highHumidity: 'Foggy or humid morning weather causes catastrophic Downy Mildew outbreaks.',
      waterDeficit: 'Water deficit during berry expansion leads to small berry size.'
    }
  },
  'Mango (आंबा / आम)': {
    name: 'Mango',
    category: 'Fruit Plantation',
    optimalTempMin: 24,
    optimalTempMax: 35,
    heatStressTemp: 38,
    waterRequirementMm: '800 - 1200 mm',
    criticalStage: 'Flowering & Fruit Retention',
    ndreThreshold: 0.64,
    seasons: ['perennial', 'zaid'],
    typicalAreaRange: [0.3, 20],
    primaryThreats: ['Powdery Mildew', 'Mango Hopper', 'Anthracnose'],
    weatherSensitivities: {
      highTemp: 'Unseasonal heat during bloom causes panicle drying.',
      highHumidity: 'Cloudy damp weather during flowering causes severe Hopper & Mildew infestation.',
      waterDeficit: 'Moisture stress during pea-stage fruit drop.'
    }
  },
  'Guinea Grass / Fodder Grass (गिनी गवत / चारा पिके)': {
    name: 'Guinea Grass / Fodder',
    category: 'Fodder / Pasture Grass',
    optimalTempMin: 20,
    optimalTempMax: 36,
    heatStressTemp: 40,
    waterRequirementMm: '800 - 1200 mm',
    criticalStage: 'Vegetative Regeneration & Tillering',
    ndreThreshold: 0.50,
    seasons: ['perennial', 'kharif', 'zaid'],
    typicalAreaRange: [0.05, 5],
    primaryThreats: ['Grass Rust', 'Helminthosporium Leaf Spot', 'Fodder Armyworm'],
    weatherSensitivities: {
      highTemp: 'High heat tolerance up to 40°C under moist soil conditions.',
      highHumidity: 'Dense humid grass canopy promotes rust fungal spots.',
      waterDeficit: 'Dry spells reduce leaf elongation and green fodder tonnage.'
    }
  },
  'Custard Apple / Seetaphal (सीताफळ)': {
    name: 'Custard Apple',
    category: 'Fruit Plantation',
    optimalTempMin: 22,
    optimalTempMax: 36,
    heatStressTemp: 40,
    waterRequirementMm: '500 - 800 mm',
    criticalStage: 'Fruit Setting & Development',
    ndreThreshold: 0.52,
    seasons: ['perennial', 'kharif'],
    typicalAreaRange: [0.2, 10],
    primaryThreats: ['Mealybug', 'Fruit Fly', 'Black Canker'],
    weatherSensitivities: {
      highTemp: 'Highly drought-tolerant, withstands summer heat up to 40°C.',
      highHumidity: 'Excess humidity during ripening leads to mealybug buildup.',
      waterDeficit: 'Dry spell during fruit filling leads to small fruit size.'
    }
  },
  'Turmeric (हळद / हल्दी)': {
    name: 'Turmeric',
    category: 'Spices / Cash Crop',
    optimalTempMin: 20,
    optimalTempMax: 35,
    heatStressTemp: 38,
    waterRequirementMm: '1200 - 1500 mm',
    criticalStage: 'Rhizome Development',
    ndreThreshold: 0.61,
    seasons: ['kharif'],
    typicalAreaRange: [0.1, 8],
    primaryThreats: ['Rhizome Rot', 'Leaf Spot', 'Shoot Borer'],
    weatherSensitivities: {
      highTemp: 'High heat requires consistent soil shading and irrigation.',
      highHumidity: 'Excess waterlogging induces fatal rhizome rot.',
      waterDeficit: 'Water scarcity halts rhizome enlargement.'
    }
  },
  'Onion (कांदा / प्याज)': {
    name: 'Onion',
    category: 'Vegetable / Commercial',
    optimalTempMin: 15,
    optimalTempMax: 30,
    heatStressTemp: 34,
    waterRequirementMm: '350 - 550 mm',
    criticalStage: 'Bulb Initiation & Development',
    ndreThreshold: 0.52,
    seasons: ['rabi', 'kharif', 'zaid'],
    typicalAreaRange: [0.05, 8],
    primaryThreats: ['Onion Thrips', 'Purple Blotch', 'Stemphylium Leaf Blight'],
    weatherSensitivities: {
      highTemp: 'High temperature forces premature bolting.',
      highHumidity: 'Damp leaf surface spreads Purple Blotch fungus.',
      waterDeficit: 'Moisture stress during bulb development reduces bulb size.'
    }
  },
  'Banana (केळी / केला)': {
    name: 'Banana',
    category: 'Horticulture Fruit Plantation',
    optimalTempMin: 24,
    optimalTempMax: 36,
    heatStressTemp: 39,
    waterRequirementMm: '1200 - 1800 mm',
    criticalStage: 'Shooting & Bunch Emergence',
    ndreThreshold: 0.68,
    seasons: ['perennial', 'kharif'],
    typicalAreaRange: [0.2, 15],
    primaryThreats: ['Sigatoka Leaf Spot', 'Panama Wilt', 'Rhizome Weevil'],
    weatherSensitivities: {
      highTemp: 'Leaf scorching occurs above 38°C without high humidity.',
      highHumidity: 'High humidity accelerates Sigatoka fungus propagation.',
      waterDeficit: 'Severe water deficit leads to small bunch size and brittle leaves.'
    }
  },
  'Chickpea / Harbara (हरभरा / चना)': {
    name: 'Chickpea / Harbara',
    category: 'Pulse / Legume',
    optimalTempMin: 15,
    optimalTempMax: 28,
    heatStressTemp: 32,
    waterRequirementMm: '300 - 450 mm',
    criticalStage: 'Flowering & Pod Formation',
    ndreThreshold: 0.50,
    seasons: ['rabi'],
    typicalAreaRange: [0.3, 25],
    primaryThreats: ['Gram Pod Borer (Helicoverpa)', 'Fusarium Wilt', 'Ascochyta Blight'],
    weatherSensitivities: {
      highTemp: 'High temperatures (>32°C) during podding shorten grain filling and drop flowers.',
      highHumidity: 'Excess moisture and cloudiness trigger Ascochyta Blight and root rot.',
      waterDeficit: 'Severe drought at flowering reduces pod set.'
    }
  },
  'Tur / Pigeon Pea (तूर / अरहर)': {
    name: 'Tur / Pigeon Pea',
    category: 'Pulse / Legume',
    optimalTempMin: 20,
    optimalTempMax: 34,
    heatStressTemp: 38,
    waterRequirementMm: '600 - 900 mm',
    criticalStage: 'Flowering & Pod Development',
    ndreThreshold: 0.55,
    seasons: ['kharif'],
    typicalAreaRange: [0.4, 25],
    primaryThreats: ['Pod Borer', 'Fusarium Wilt', 'Sterility Mosaic Disease'],
    weatherSensitivities: {
      highTemp: 'Hot dry winds during flowering cause flower shedding.',
      highHumidity: 'Waterlogging or persistent rain causes Phytophthora stem blight.',
      waterDeficit: 'Moisture stress at pod filling lowers seed weight.'
    }
  },
  'Bajra / Pearl Millet (बाजरी / बाजरा)': {
    name: 'Bajra / Pearl Millet',
    category: 'Cereal / Millet',
    optimalTempMin: 24,
    optimalTempMax: 36,
    heatStressTemp: 40,
    waterRequirementMm: '350 - 500 mm',
    criticalStage: 'Earhead Emergence & Flowering',
    ndreThreshold: 0.48,
    seasons: ['kharif', 'zaid'],
    typicalAreaRange: [0.3, 25],
    primaryThreats: ['Downy Mildew', 'Ergot', 'Shoot Fly'],
    weatherSensitivities: {
      highTemp: 'Tolerates warm weather well, though >40°C during anthesis reduces seed set.',
      highHumidity: 'High humidity during flowering raises Ergot and Downy Mildew risk.',
      waterDeficit: 'Drought at booting/earhead stage limits grain filling.'
    }
  },
  'Jowar / Sorghum (ज्वारी / ज्वार)': {
    name: 'Jowar / Sorghum',
    category: 'Cereal / Millet',
    optimalTempMin: 20,
    optimalTempMax: 34,
    heatStressTemp: 39,
    waterRequirementMm: '400 - 650 mm',
    criticalStage: 'Panicle Initiation & Grain Filling',
    ndreThreshold: 0.52,
    seasons: ['rabi', 'kharif'],
    typicalAreaRange: [0.4, 30],
    primaryThreats: ['Sorghum Shoot Fly', 'Stem Borer', 'Grain Mold'],
    weatherSensitivities: {
      highTemp: 'Heat stress during pollination lowers grain count per panicle.',
      highHumidity: 'Late rain during maturity triggers grain mold.',
      waterDeficit: 'Extended dry spell at boot stage stunts panicle emergence.'
    }
  },
  'Groundnut (भुईमूग / मूंगफली)': {
    name: 'Groundnut',
    category: 'Oilseed / Legume',
    optimalTempMin: 22,
    optimalTempMax: 33,
    heatStressTemp: 37,
    waterRequirementMm: '500 - 700 mm',
    criticalStage: 'Pegging & Pod Development',
    ndreThreshold: 0.54,
    seasons: ['kharif', 'zaid'],
    typicalAreaRange: [0.2, 15],
    primaryThreats: ['Tikka Leaf Spot', 'Collar Rot', 'White Grub'],
    weatherSensitivities: {
      highTemp: 'Extreme heat (>37°C) impairs peg penetration and pod filling.',
      highHumidity: 'Humid canopy favors Tikka Leaf Spot and Rust spread.',
      waterDeficit: 'Dry topsoil during pegging blocks pod development.'
    }
  },
  'Citrus / Sweet Lime (मोसंबी / संत्रा)': {
    name: 'Citrus / Sweet Lime',
    category: 'Horticulture Orchard',
    optimalTempMin: 20,
    optimalTempMax: 35,
    heatStressTemp: 40,
    waterRequirementMm: '900 - 1200 mm',
    criticalStage: 'Ambia / Mrig Bahar Flowering & Fruit Set',
    ndreThreshold: 0.60,
    seasons: ['perennial'],
    typicalAreaRange: [0.3, 15],
    primaryThreats: ['Citrus Canker', 'Citrus Psylla (Greening)', 'Phytophthora Gummosis'],
    weatherSensitivities: {
      highTemp: 'Sudden heat waves (>40°C) cause premature fruit drop.',
      highHumidity: 'Monsoon splashes spread Citrus Canker and Gummosis.',
      waterDeficit: 'Stress during fruit sizing reduces juice content.'
    }
  },
  'Tomato (टोमॅटो / टमाटर)': {
    name: 'Tomato',
    category: 'Vegetable / Cash Crop',
    optimalTempMin: 18,
    optimalTempMax: 29,
    heatStressTemp: 34,
    waterRequirementMm: '400 - 600 mm',
    criticalStage: 'Flowering & Fruit Setting',
    ndreThreshold: 0.56,
    seasons: ['rabi', 'kharif', 'zaid'],
    typicalAreaRange: [0.05, 5],
    primaryThreats: ['Early / Late Blight', 'Tomato Leaf Curl Virus', 'Fruit Borer'],
    weatherSensitivities: {
      highTemp: 'Temperatures >34°C cause blossom drop and poor fruit set.',
      highHumidity: 'Cool humid conditions trigger Late Blight outbreaks rapidly.',
      waterDeficit: 'Irregular irrigation causes blossom-end rot and fruit cracking.'
    }
  },
  'Chili (मिरची / मिर्च)': {
    name: 'Chili',
    category: 'Vegetable / Spice',
    optimalTempMin: 20,
    optimalTempMax: 32,
    heatStressTemp: 37,
    waterRequirementMm: '450 - 650 mm',
    criticalStage: 'Flowering & Fruit Initiation',
    ndreThreshold: 0.55,
    seasons: ['kharif', 'rabi', 'zaid'],
    typicalAreaRange: [0.05, 5],
    primaryThreats: ['Chili Thrips & Mites (Murda)', 'Anthracnose / Dieback', 'Powdery Mildew'],
    weatherSensitivities: {
      highTemp: 'Hot dry conditions accelerate thrips and mite leaf-curl outbreaks.',
      highHumidity: 'Warm wet canopy spreads Anthracnose fruit rot.',
      waterDeficit: 'Moisture stress triggers heavy flower and bud drop.'
    }
  }
};

export const cropDetectionEngine = {
  /**
   * Resolve exact CROP_PROFILES key from a crop name or alias
   */
  resolveCropKey(cropName) {
    if (!cropName) return null;
    const normalized = cropName.toLowerCase().trim();

    for (const key of Object.keys(CROP_PROFILES)) {
      if (key.toLowerCase() === normalized || key.toLowerCase().includes(normalized) || normalized.includes(key.toLowerCase())) {
        return key;
      }
    }

    const aliasMap = [
      [['papaya', 'papayi', 'papapi', 'पपई', 'पपीता'], 'Papaya (पपई / पपीता)'],
      [['maize', 'corn', 'मका', 'मक्का'], 'Maize / Corn (मका / मक्का)'],
      [['cotton', 'कापूस', 'कपास'], 'Cotton (कापूस / कपास)'],
      [['sugarcane', 'ऊस', 'गन्ना'], 'Sugarcane (ऊस / गन्ना)'],
      [['soybean', 'soya', 'सोयाबीन'], 'Soybean (सोयाबीन)'],
      [['wheat', 'गहू', 'गेहूं'], 'Wheat (गहू / गेहूं)'],
      [['rice', 'paddy', 'भात', 'चावल'], 'Rice / Paddy (भात / चावल)'],
      [['pomegranate', 'डाळिंब', 'अनार'], 'Pomegranate (डाळिंब / अनार)'],
      [['grape', 'द्राक्षे', 'अंगूर'], 'Grapes (द्राक्षे / अंगूर)'],
      [['mango', 'आंबा', 'आम'], 'Mango (आंबा / आम)'],
      [['guinea', 'fodder', 'ginigavat', 'gawat', 'चारा', 'गवत'], 'Guinea Grass / Fodder Grass (गिनी गवत / चारा पिके)'],
      [['custard', 'seetaphal', 'sitaphal', 'सीताफळ'], 'Custard Apple / Seetaphal (सीताफळ)'],
      [['turmeric', 'halad', 'हळद', 'हल्दी'], 'Turmeric (हळद / हल्दी)'],
      [['onion', 'kanda', 'कांदा', 'प्याज'], 'Onion (कांदा / प्याज)'],
      [['banana', 'keli', 'केळी', 'केला'], 'Banana (केळी / केला)'],
      [['chickpea', 'harbara', 'chana', 'हरभरा', 'चना'], 'Chickpea / Harbara (हरभरा / चना)'],
      [['tur', 'toor', 'pigeon pea', 'arhar', 'तूर', 'अरहर'], 'Tur / Pigeon Pea (तूर / अरहर)'],
      [['bajra', 'pearl millet', 'बाजरी', 'बाजरा'], 'Bajra / Pearl Millet (बाजरी / बाजरा)'],
      [['jowar', 'sorghum', 'ज्वारी', 'ज्वार'], 'Jowar / Sorghum (ज्वारी / ज्वार)'],
      [['groundnut', 'peanut', 'भुईमूग', 'मूंगफली'], 'Groundnut (भुईमूग / मूंगफली)'],
      [['citrus', 'sweet lime', 'mosambi', 'orange', 'मोसंबी', 'संत्रा'], 'Citrus / Sweet Lime (मोसंबी / संत्रा)'],
      [['tomato', 'टोमॅटो', 'टमाटर'], 'Tomato (टोमॅटो / टमाटर)'],
      [['chili', 'chilli', 'mirchi', 'मिरची', 'मिर्च'], 'Chili (मिरची / मिर्च)']
    ];

    for (const [keywords, targetKey] of aliasMap) {
      if (keywords.some((kw) => normalized.includes(kw))) {
        return targetKey;
      }
    }
    return null;
  },

  /** Predict from Sentinel-2 signatures and independently confirmed farm labels. */
  async detectCropFromSpectralSignature(boundary, latitude, longitude, hintCrop = null, options = {}) {
    try {
      const isConfiguredLocalLocation = Boolean(
        isKopargaonLocalLocation(latitude, longitude)
      );
      // Current Sentinel-2 COG reads need time to check a local boundary.
      const requestTimeout = isConfiguredLocalLocation ? 60000 : 120000;
      const analysisPayload = {
        boundary_geojson: boundary,
        latitude: Number(latitude),
        longitude: Number(longitude),
        sowing_date: options.sowingDate || null
      };
      let response;
      if (options.farmId) {
        try {
          response = await apiClient.get(`/farms/${encodeURIComponent(options.farmId)}/crop-detection`, { timeout: requestTimeout });
        } catch (lookupError) {
          if (lookupError.response?.status !== 404) throw lookupError;
          response = await apiClient.post('/farms/analyze-boundary', analysisPayload, { timeout: requestTimeout });
        }
      } else {
        response = await apiClient.post('/farms/analyze-boundary', analysisPayload, { timeout: requestTimeout });
      }
      const result = response.data;
      const cropKey = this.resolveCropKey(result.predicted_crop);
      const profile = cropKey ? CROP_PROFILES[cropKey] : null;
      return {
        detectedCropName: result.predicted_crop || 'Uncertain / Unspecified',
        confidenceScore: Math.round((Number(result.confidence) || 0) * 100),
        isCalibrated: false,
        isEstimated: result.prediction_status === 'prediction_available' || result.prediction_status === 'low_confidence',
        predictionStatus: result.prediction_status || (
          result.land_use_status === 'unclassified' ? 'land_use_unverified' : 'non_farm_area'
        ),
        detectionSource: result.detection_source,
        reasoning: result.reasoning || 'No classification details were returned.',
        orchardStatus: result.orchard_status || null,
        fruitSeasonNote: result.fruit_season_note || null,
        topCandidates: (result.top_candidates || []).map((candidate) => ({
          cropKey: candidate.crop || candidate.cropKey,
          score: Math.round((Number(candidate.confidence) || 0) * 100) || candidate.score || 0
        })),
        trainingSamples: result.training_samples || 0,
        classCounts: result.class_counts || {},
        landUseStatus: result.land_use_status || null,
        landUseReason: result.land_use_reason || null,
        vegetationStatus: result.vegetation_status || null,
        vegetationNdvi: result.vegetation_ndvi ?? null,
        greenPixelShare: result.green_pixel_share ?? null,
        vegetationObservationDate: result.vegetation_observation_date || null,
        vegetationReason: result.vegetation_reason || null,
        vegetationSourceUnavailable: result.vegetation_source_unavailable ?? false,
        vegetationIsStale: result.vegetation_is_stale ?? false,
        vegetationDataSource: result.vegetation_data_source || null,
        optimalTempRange: profile ? `${profile.optimalTempMin}°C - ${profile.optimalTempMax}°C` : null,
        criticalStage: profile?.criticalStage || null,
        profile: cropKey ? CROP_PROFILES[cropKey] : null
      };
    } catch (error) {
      return {
        detectedCropName: 'Uncertain / Unspecified',
        confidenceScore: 0,
        isCalibrated: false,
        isEstimated: false,
        predictionStatus: 'satellite_unavailable',
        detectionSource: 'Boundary verification unavailable',
        reasoning: error.response?.data?.detail || 'Boundary analysis failed before a crop result was returned. Retry; if it continues, check the backend log.',
        topCandidates: [],
        landUseStatus: 'unclassified',
        landUseReason: error.response
          ? 'The backend failed while analyzing this boundary; its land use remains unverified.'
          : 'The backend could not be reached, so land use remains unverified.',
        vegetationStatus: 'vegetation_unverified',
        vegetationReason: 'Boundary analysis did not return a current vegetation result.',
        profile: null
      };
    }
  },
  /**
   * Get parameter profile for a specific crop with multi-keyword matching
   */
  getCropProfile(cropName) {
    const key = this.resolveCropKey(cropName);
    if (key && CROP_PROFILES[key]) {
      return CROP_PROFILES[key];
    }
    return CROP_PROFILES['Maize / Corn (मका / मक्का)'];
  },

  /**
   * Evaluate specific weather stress on the detected crop
   */
  evaluateWeatherStress(cropName, currentTemp, humidity, windSpeed) {
    const profile = this.getCropProfile(cropName);
    const warnings = [];

    if (currentTemp > profile.heatStressTemp) {
      warnings.push({
        type: 'Heat Stress Warning',
        severity: 'High',
        message: profile.weatherSensitivities.highTemp
      });
    } else if (currentTemp < profile.optimalTempMin) {
      warnings.push({
        type: 'Cold Growth Reduction',
        severity: 'Moderate',
        message: `Current temperature (${currentTemp}°C) is below optimal range (${profile.optimalTempMin}°C - ${profile.optimalTempMax}°C) for ${profile.name}. Growth velocity is reduced.`
      });
    }

    if (humidity > 70) {
      warnings.push({
        type: 'Fungal Humidity Vector',
        severity: 'Moderate',
        message: profile.weatherSensitivities.highHumidity
      });
    }

    if (warnings.length === 0) {
      warnings.push({
        type: 'Optimal Growth Weather',
        severity: 'Low',
        message: `Micro-climate temperature (${currentTemp}°C) and humidity (${humidity}%) are within the optimal growth window for ${profile.name}.`
      });
    }

    return {
      cropName: profile.name,
      optimalTempRange: `${profile.optimalTempMin}°C - ${profile.optimalTempMax}°C`,
      waterRequirement: profile.waterRequirementMm,
      criticalStage: profile.criticalStage,
      warnings
    };
  }
};
