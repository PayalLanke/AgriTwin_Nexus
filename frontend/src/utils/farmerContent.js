const crops = {
  papaya: { en: 'Papaya', hi: 'पपीता', mr: 'पपई' },
  fodder: { en: 'Fodder grass', hi: 'चारा घास', mr: 'चारा गवत' },
  mango: { en: 'Mango', hi: 'आम', mr: 'आंबा' },
  custard: { en: 'Custard apple', hi: 'सीताफल', mr: 'सीताफळ' },
  wheat: { en: 'Wheat', hi: 'गेहूँ', mr: 'गहू' },
  rice: { en: 'Rice', hi: 'धान', mr: 'भात' },
  sugarcane: { en: 'Sugarcane', hi: 'गन्ना', mr: 'ऊस' },
  cotton: { en: 'Cotton', hi: 'कपास', mr: 'कापूस' },
  soybean: { en: 'Soybean', hi: 'सोयाबीन', mr: 'सोयाबीन' },
  maize: { en: 'Maize (corn)', hi: 'मक्का', mr: 'मका' },
  turmeric: { en: 'Turmeric', hi: 'हल्दी', mr: 'हळद' },
  onion: { en: 'Onion', hi: 'प्याज', mr: 'कांदा' },
  pomegranate: { en: 'Pomegranate', hi: 'अनार', mr: 'डाळिंब' },
  grapes: { en: 'Grapes', hi: 'अंगूर', mr: 'द्राक्षे' },
  banana: { en: 'Banana', hi: 'केला', mr: 'केळी' },
  chickpea: { en: 'Chickpea', hi: 'चना', mr: 'हरभरा' },
  tur: { en: 'Pigeon pea', hi: 'अरहर', mr: 'तूर' },
  bajra: { en: 'Pearl millet', hi: 'बाजरा', mr: 'बाजरी' },
  jowar: { en: 'Sorghum', hi: 'ज्वार', mr: 'ज्वारी' },
  groundnut: { en: 'Groundnut', hi: 'मूंगफली', mr: 'भुईमूग' },
  citrus: { en: 'Sweet lime / citrus', hi: 'मौसंबी / नींबू वर्ग', mr: 'मोसंबी / संत्री' },
  tomato: { en: 'Tomato', hi: 'टमाटर', mr: 'टोमॅटो' },
  chili: { en: 'Chili', hi: 'मिर्च', mr: 'मिरची' }
};

const copy = {
  en: {
    title: 'Simple farm advice',
    selectedFarm: 'Farm',
    crop: 'Crop',
    source: 'Result',
    confirmed: 'Confirmed by you',
    satellite: 'Satellite model result',
    localEstimate: 'Local estimate — please confirm in the field',
    selected: 'Your selected crop — not satellite-confirmed',
    unavailable: 'Crop could not be identified from available data',
    vegetationOnly: 'Satellite can show green plants, but green cover alone cannot tell which crop is growing.',
    steps: 'What to do now',
    confirm: 'Check a few plants in the field and confirm the crop before using crop-specific advice.',
    noWeather: 'Check soil moisture by hand before watering. Do not spray only because this app suggests it.',
    weatherRain: 'Rain is happening or expected soon. Wait for a dry period before spraying.',
    weatherWind: 'Wind is strong. Avoid spraying now to reduce drift.',
    weatherOkay: 'Before watering, check the soil near the roots. Follow the label on any farm product.',
    pageTitle: 'Farm advice', pageSubtitle: 'Simple field checks based on the crop result and available live weather.',
    chooseFarm: 'Choose a farm', noFarms: 'No farms yet. Add a field boundary to get started.',
    refresh: 'Check this field again', checking: 'Checking satellite and field data…',
    refreshUnavailable: 'A boundary is needed to run a new field check.', weatherUnavailable: 'Live weather is not available right now.',
    weatherTitle: 'Local weather', weatherSubtitle: 'Live weather for the selected farm. Missing readings are left blank.',
    temperature: 'Temperature', humidity: 'Humidity', rainfall: 'Rainfall', wind: 'Wind', pressure: 'Air pressure',
    forecast: 'Next 7 days', maxTemperature: 'High', minTemperature: 'Low', rainChance: 'Rain chance',
    noForecast: 'A forecast is not available right now.',
    printSummary: 'Print farm summary', reportNote: 'This summary contains farm details and the crop result only; it does not invent crop health or yield figures.',
    yieldNote: 'A reliable yield estimate needs confirmed crop, planting date, and measured field data across the season. This app does not have enough of those observations, so it will not guess a yield.',
    notifications: 'Notifications', noNotifications: 'No verified farm alerts right now.',
    applyCrop: 'Use this crop',
    selectCrop: 'Choose a crop',
    farmDetails: 'Farm details', selectedCrop: 'Your selected crop', changeCrop: 'Change selected crop',
    sowingDate: 'Planting date', area: 'Field area', location: 'Location', boundary: 'Field boundary',
    observation: 'Latest satellite vegetation check', ndvi: 'Green cover reading (NDVI)',
    satelliteTitle: 'Satellite field check', greenShare: 'Share of clear pixels showing green cover',
    noObservation: 'No clear satellite observation is available for this boundary yet.',
    riskNote: 'This app does not have verified pest or disease measurements for your field, so it will not show a risk score or name a disease. Check plants directly and ask a local agriculture officer before treating.',
    noGreenCover: 'This satellite image did not show enough green cover. A crop was not identified.',
    fieldCheck: 'Make sure the boundary covers a planted field, then try again when a clear satellite image is available.',
    noBoundary: 'No field boundary is saved for this farm.', technical: 'Technical boundary data',
    crops: {
      cereal: ['Check the soil before watering; avoid leaving the field waterlogged.', 'Walk through the field weekly and look for yellow leaves or spots.', 'Remove weeds while they are small.'],
      pulse: ['Avoid standing water around the plants.', 'Check leaves and pods for holes, spots, or insects once a week.', 'Use seed and fertilizer advice from your local agriculture officer.'],
      cane: ['Check that water reaches the rows evenly; do not keep the soil flooded.', 'Remove weeds before they spread.', 'Look for damaged shoots or red patches and ask a local agriculture officer if found.'],
      cotton: ['Check the soil before watering; avoid excess water around roots.', 'Look under leaves for insects and check bolls weekly.', 'Ask a local agriculture officer before treating a pest.'],
      orchard: ['Check leaves, flowers, and fruit for spots or insects.', 'Water near the roots and avoid keeping the tree base flooded.', 'Fruit and flowering seasons vary by variety and weather; check the actual tree before planning harvest.'],
      vegetable: ['Keep soil moisture steady; avoid water collecting around the roots.', 'Check the underside of leaves and remove badly affected leaves.', 'Ask a local agriculture officer before spraying or mixing products.'],
      fodder: ['Keep enough soil moisture for new growth, without flooding the field.', 'Cut grass at the right height and leave healthy growth for regrowth.', 'Check for leaf spots and remove weeds.'],
      general: ['Walk through the field and check a few plants for healthy new growth.', 'Check the soil near the roots before watering.', 'Ask a local agriculture officer if you see spreading damage.']
    }
  },
  hi: {
    title: 'खेती के लिए आसान सलाह',
    selectedFarm: 'खेत', crop: 'फसल', source: 'नतीजा', confirmed: 'आपने फसल की पुष्टि की',
    satellite: 'उपग्रह मॉडल का नतीजा', localEstimate: 'स्थानीय अनुमान — खेत में जाँचें',
    selected: 'आपकी चुनी फसल — उपग्रह से पुष्टि नहीं हुई',
    unavailable: 'मौजूद जानकारी से फसल की पहचान नहीं हो सकी',
    vegetationOnly: 'उपग्रह हरियाली दिखा सकता है, लेकिन केवल हरियाली से फसल का नाम पता नहीं चलता।',
    steps: 'अब क्या करें',
    confirm: 'खेत में कुछ पौधों को देखकर फसल की पुष्टि करें। पुष्टि से पहले फसल-विशेष सलाह पर काम न करें।',
    noWeather: 'पानी देने से पहले मिट्टी को हाथ से जाँचें। केवल इस ऐप की सलाह पर छिड़काव न करें।',
    weatherRain: 'बारिश हो रही है या जल्द हो सकती है। छिड़काव से पहले मौसम साफ होने दें।',
    weatherWind: 'हवा तेज है। दवा उड़ने से बचाने के लिए अभी छिड़काव न करें।',
    weatherOkay: 'पानी देने से पहले जड़ों के पास की मिट्टी जाँचें। खेती के उत्पाद का लेबल पढ़ें।',
    pageTitle: 'खेत की सलाह', pageSubtitle: 'फसल के नतीजे और उपलब्ध मौसम के आधार पर आसान जाँच।',
    chooseFarm: 'खेत चुनें', noFarms: 'अभी कोई खेत नहीं है। शुरू करने के लिए खेत की सीमा जोड़ें।',
    refresh: 'खेत की फिर से जाँच करें', checking: 'उपग्रह और खेत की जानकारी जाँची जा रही है…',
    refreshUnavailable: 'नई जाँच के लिए खेत की सीमा जरूरी है.', weatherUnavailable: 'अभी लाइव मौसम की जानकारी उपलब्ध नहीं है।',
    weatherTitle: 'स्थानीय मौसम', weatherSubtitle: 'चुने हुए खेत का ताज़ा मौसम। उपलब्ध न होने वाली जानकारी खाली रहेगी।',
    temperature: 'तापमान', humidity: 'नमी', rainfall: 'बारिश', wind: 'हवा', pressure: 'वायुदाब',
    forecast: 'अगले 7 दिन', maxTemperature: 'अधिकतम', minTemperature: 'न्यूनतम', rainChance: 'बारिश की संभावना',
    noForecast: 'अभी मौसम का पूर्वानुमान उपलब्ध नहीं है।',
    printSummary: 'खेत का सारांश प्रिंट करें', reportNote: 'इस सारांश में केवल खेत की जानकारी और फसल का नतीजा है; इसमें फसल स्वास्थ्य या उपज के काल्पनिक आँकड़े नहीं हैं।',
    yieldNote: 'उपज का भरोसेमंद अनुमान लगाने के लिए पक्की फसल, बुवाई की तारीख और पूरे मौसम के खेत-माप चाहिए। अभी पर्याप्त जानकारी नहीं है, इसलिए उपज का अंदाज़ा नहीं दिखाया जाएगा।',
    notifications: 'सूचनाएँ', noNotifications: 'अभी खेत के लिए कोई पक्की चेतावनी नहीं है।',
    applyCrop: 'इस फसल को चुनें',
    selectCrop: 'फसल चुनें',
    farmDetails: 'खेत की जानकारी', selectedCrop: 'आपकी चुनी फसल', changeCrop: 'चुनी फसल बदलें',
    sowingDate: 'बुवाई की तारीख', area: 'खेत का क्षेत्रफल', location: 'स्थान', boundary: 'खेत की सीमा',
    observation: 'उपग्रह की नई हरियाली जाँच', ndvi: 'हरियाली का माप (NDVI)',
    satelliteTitle: 'उपग्रह से खेत की जाँच', greenShare: 'साफ उपग्रह पिक्सेल में हरियाली का हिस्सा',
    noObservation: 'इस सीमा के लिए अभी साफ उपग्रह तस्वीर उपलब्ध नहीं है।',
    riskNote: 'इस खेत के लिए ऐप के पास कीट या रोग की पक्की जाँच नहीं है, इसलिए जोखिम अंक या रोग का नाम नहीं दिखाया जाएगा। पौधों को खुद देखें और इलाज से पहले कृषि अधिकारी से पूछें।',
    noGreenCover: 'इस उपग्रह तस्वीर में पर्याप्त हरियाली नहीं दिखी। फसल की पहचान नहीं हुई।',
    fieldCheck: 'सीमा केवल बोए हुए खेत पर बनाएँ। साफ उपग्रह तस्वीर मिलने पर फिर से जाँचें।',
    noBoundary: 'इस खेत की सीमा सहेजी नहीं गई है।', technical: 'तकनीकी सीमा की जानकारी',
    crops: {
      cereal: ['पानी देने से पहले मिट्टी जाँचें; खेत में पानी जमा न रहने दें।', 'हर हफ्ते खेत देखकर पीली पत्तियाँ या धब्बे जाँचें।', 'खरपतवार छोटे हों तभी निकालें।'],
      pulse: ['पौधों के पास पानी जमा न होने दें।', 'हफ्ते में एक बार पत्तियों और फलियों में छेद, धब्बे या कीड़े देखें।', 'बीज और खाद के लिए स्थानीय कृषि अधिकारी की सलाह लें।'],
      cane: ['देखें कि पानी सभी कतारों तक पहुँचे; खेत को लगातार भरा न रखें।', 'खरपतवार फैलने से पहले निकालें।', 'टूटी टहनियाँ या लाल धब्बे दिखें तो कृषि अधिकारी से पूछें।'],
      cotton: ['पानी देने से पहले मिट्टी जाँचें; जड़ों के पास ज्यादा पानी न रखें।', 'पत्तियों के नीचे कीड़े और टिंडों को हर हफ्ते देखें।', 'कीट की दवा से पहले कृषि अधिकारी से पूछें।'],
      orchard: ['पत्तियों, फूलों और फलों पर धब्बे या कीड़े देखें।', 'जड़ों के पास पानी दें; पेड़ के तने के पास पानी जमा न होने दें।', 'फल और फूल का समय किस्म और मौसम पर निर्भर है; कटाई की योजना से पहले पेड़ देखें।'],
      vegetable: ['मिट्टी में नमी बराबर रखें; जड़ों के पास पानी जमा न होने दें।', 'पत्तियों के नीचे देखें और बहुत खराब पत्तियाँ हटा दें।', 'दवा छिड़कने या मिलाने से पहले कृषि अधिकारी से पूछें।'],
      fodder: ['नई घास के लिए मिट्टी में नमी रखें, लेकिन पानी जमा न होने दें।', 'घास सही ऊँचाई पर काटें ताकि वह फिर बढ़ सके।', 'पत्तियों के धब्बे देखें और खरपतवार निकालें।'],
      general: ['खेत में कुछ पौधों को देखकर नई बढ़त जाँचें।', 'पानी देने से पहले जड़ों के पास की मिट्टी जाँचें।', 'फैलता हुआ नुकसान दिखे तो कृषि अधिकारी से पूछें।']
    }
  },
  mr: {
    title: 'शेतासाठी सोपा सल्ला',
    selectedFarm: 'शेत', crop: 'पीक', source: 'निकाल', confirmed: 'तुम्ही पिकाची खात्री केली',
    satellite: 'उपग्रह मॉडेलचा निकाल', localEstimate: 'स्थानिक अंदाज — शेतात तपासा',
    selected: 'तुम्ही निवडलेले पीक — उपग्रहाने खात्री केलेली नाही',
    unavailable: 'उपलब्ध माहितीवरून पीक ओळखता आले नाही',
    vegetationOnly: 'उपग्रह हिरवळ दाखवू शकतो; पण फक्त हिरवळीवरून पिकाचे नाव कळत नाही.',
    steps: 'आता काय करावे',
    confirm: 'शेतातील काही झाडे पाहून पिकाची खात्री करा. खात्री होण्यापूर्वी पीक-विशिष्ट सल्ला वापरू नका.',
    noWeather: 'पाणी देण्यापूर्वी माती हाताने तपासा. फक्त या ॲपच्या सूचनेवरून फवारणी करू नका.',
    weatherRain: 'पाऊस सुरू आहे किंवा लवकर येऊ शकतो. फवारणीपूर्वी हवामान कोरडे होऊ द्या.',
    weatherWind: 'वारा जोरात आहे. औषध वाहून जाण्यापासून बचावासाठी आत्ता फवारणी करू नका.',
    weatherOkay: 'पाणी देण्यापूर्वी मुळांजवळची माती तपासा. शेती उत्पादनाच्या लेबलवरील सूचना पाळा.',
    pageTitle: 'शेतीचा सल्ला', pageSubtitle: 'पिकाचा निकाल आणि उपलब्ध हवामानावर आधारित सोप्या तपासण्या.',
    chooseFarm: 'शेत निवडा', noFarms: 'अजून शेत नाही. सुरुवात करण्यासाठी शेताची सीमा जोडा.',
    refresh: 'शेताची पुन्हा तपासणी करा', checking: 'उपग्रह आणि शेताची माहिती तपासत आहे…',
    refreshUnavailable: 'नवीन तपासणीसाठी शेताची सीमा आवश्यक आहे.', weatherUnavailable: 'सध्या थेट हवामान उपलब्ध नाही.',
    weatherTitle: 'स्थानिक हवामान', weatherSubtitle: 'निवडलेल्या शेतासाठी थेट हवामान. उपलब्ध नसलेली माहिती रिकामी राहील.',
    temperature: 'तापमान', humidity: 'आर्द्रता', rainfall: 'पाऊस', wind: 'वारा', pressure: 'हवेचा दाब',
    forecast: 'पुढील ७ दिवस', maxTemperature: 'कमाल', minTemperature: 'किमान', rainChance: 'पावसाची शक्यता',
    noForecast: 'सध्या हवामानाचा अंदाज उपलब्ध नाही.',
    printSummary: 'शेताचा सारांश छापा', reportNote: 'या सारांशात फक्त शेताची माहिती व पिकाचा निकाल आहे; पिकाचे आरोग्य किंवा उत्पादनाचे बनावट आकडे नाहीत.',
    yieldNote: 'उत्पादनाचा विश्वासार्ह अंदाज देण्यासाठी खात्रीचे पीक, पेरणीची तारीख आणि संपूर्ण हंगामातील शेतमोजमाप आवश्यक आहेत. सध्या पुरेशी माहिती नाही, म्हणून उत्पादनाचा अंदाज दाखवला जाणार नाही.',
    notifications: 'सूचना', noNotifications: 'सध्या शेतासाठी खात्रीशीर सूचना नाहीत.',
    applyCrop: 'हे पीक निवडा',
    selectCrop: 'पीक निवडा',
    farmDetails: 'शेताची माहिती', selectedCrop: 'तुम्ही निवडलेले पीक', changeCrop: 'निवडलेले पीक बदला',
    sowingDate: 'पेरणीची तारीख', area: 'शेताचे क्षेत्रफळ', location: 'ठिकाण', boundary: 'शेताची सीमा',
    observation: 'उपग्रहाची नवीन हिरवळ तपासणी', ndvi: 'हिरवळीचे मोजमाप (NDVI)',
    satelliteTitle: 'उपग्रहाद्वारे शेताची तपासणी', greenShare: 'स्वच्छ उपग्रह पिक्सेलमधील हिरवळीचे प्रमाण',
    noObservation: 'या सीमेसाठी सध्या स्वच्छ उपग्रह निरीक्षण उपलब्ध नाही.',
    riskNote: 'या शेतासाठी ॲपकडे किडी किंवा रोगाची खात्रीशीर तपासणी नाही, म्हणून जोखीम गुण किंवा रोगाचे नाव दाखवले जाणार नाही. झाडे प्रत्यक्ष तपासा आणि उपचारापूर्वी कृषी अधिकाऱ्यांना विचारा.',
    noGreenCover: 'या उपग्रह चित्रात पुरेशी हिरवळ दिसली नाही. पीक ओळखले गेले नाही.',
    fieldCheck: 'सीमा फक्त पेरलेल्या शेतावर काढा. स्वच्छ उपग्रह चित्र मिळाल्यावर पुन्हा तपासा.',
    noBoundary: 'या शेताची सीमा जतन केलेली नाही.', technical: 'तांत्रिक सीमा माहिती',
    crops: {
      cereal: ['पाणी देण्यापूर्वी माती तपासा; शेतात पाणी साचू देऊ नका.', 'दर आठवड्याला पिवळी पाने किंवा डाग तपासा.', 'तण लहान असतानाच काढा.'],
      pulse: ['झाडांजवळ पाणी साचू देऊ नका.', 'आठवड्यातून एकदा पाने व शेंगांवर छिद्रे, डाग किंवा किडी तपासा.', 'बियाणे व खतासाठी स्थानिक कृषी अधिकाऱ्यांचा सल्ला घ्या.'],
      cane: ['सर्व सऱ्यांपर्यंत पाणी पोहोचते का पाहा; शेत सतत पाण्याखाली ठेवू नका.', 'तण पसरण्यापूर्वी काढा.', 'कोंब खराब दिसल्यास किंवा लाल डाग दिसल्यास कृषी अधिकाऱ्यांना विचारा.'],
      cotton: ['पाणी देण्यापूर्वी माती तपासा; मुळांजवळ जास्त पाणी ठेवू नका.', 'पानांच्या खालच्या बाजूला किडी आणि बोंडे तपासा.', 'किडीच्या औषधापूर्वी कृषी अधिकाऱ्यांना विचारा.'],
      orchard: ['पाने, फुले आणि फळांवर डाग किंवा किडी तपासा.', 'मुळांजवळ पाणी द्या; खोडाजवळ पाणी साचू देऊ नका.', 'फळे व फुलांचा हंगाम जात आणि हवामानावर अवलंबून असतो; काढणीपूर्वी झाड प्रत्यक्ष तपासा.'],
      vegetable: ['मातीतील ओलावा सारखा ठेवा; मुळांजवळ पाणी साचू देऊ नका.', 'पानांच्या खालच्या बाजूला तपासा आणि जास्त खराब पाने काढा.', 'फवारणी किंवा औषधे मिसळण्यापूर्वी कृषी अधिकाऱ्यांना विचारा.'],
      fodder: ['नवीन वाढीसाठी मातीत ओलावा ठेवा; पाणी साचू देऊ नका.', 'गवत योग्य उंचीवर कापा, म्हणजे ते पुन्हा वाढेल.', 'पानांवरील डाग तपासा आणि तण काढा.'],
      general: ['शेतातील काही झाडे पाहून नवीन वाढ तपासा.', 'पाणी देण्यापूर्वी मुळांजवळची माती तपासा.', 'नुकसान वाढताना दिसल्यास कृषी अधिकाऱ्यांना विचारा.']
    }
  }
};

function cropKey(value = '') {
  const name = String(value).normalize('NFKD').toLowerCase();
  if (name.includes('papaya') || name.includes('पपीता') || name.includes('पपई')) return 'papaya';
  if (name.includes('fodder') || name.includes('guinea grass') || name.includes('चारा')) return 'fodder';
  if (name.includes('mango') || name.includes('आम') || name.includes('आंबा')) return 'mango';
  if (name.includes('custard') || name.includes('seetaphal') || name.includes('sitaphal') || name.includes('सीताफ')) return 'custard';
  if (name.includes('wheat') || name.includes('गेह') || name.includes('गहू')) return 'wheat';
  if (name.includes('rice') || name.includes('paddy') || name.includes('धान') || name.includes('भात')) return 'rice';
  if (name.includes('sugarcane') || name.includes('गन्ना') || name.includes('ऊस')) return 'sugarcane';
  if (name.includes('cotton') || name.includes('कपास') || name.includes('कापूस')) return 'cotton';
  if (name.includes('soybean') || name.includes('सोयाबीन')) return 'soybean';
  if (name.includes('maize') || name.includes('corn') || name.includes('मक्का') || name.includes('मका')) return 'maize';
  if (name.includes('turmeric') || name.includes('हल्दी') || name.includes('हळद')) return 'turmeric';
  if (name.includes('onion') || name.includes('प्याज') || name.includes('कांदा')) return 'onion';
  if (name.includes('pomegranate') || name.includes('अनार') || name.includes('डाळिंब')) return 'pomegranate';
  if (name.includes('grape') || name.includes('अंगूर') || name.includes('द्राक्ष')) return 'grapes';
  if (name.includes('banana') || name.includes('केला') || name.includes('केळी')) return 'banana';
  if (name.includes('chickpea') || name.includes('harbara') || name.includes('chana') || name.includes('चना') || name.includes('हरभरा')) return 'chickpea';
  if (name.includes('pigeon pea') || name.includes('arhar') || name.includes('तूर') || name.includes('अरहर')) return 'tur';
  if (name.includes('bajra') || name.includes('pearl millet') || name.includes('बाजरा') || name.includes('बाजरी')) return 'bajra';
  if (name.includes('jowar') || name.includes('sorghum') || name.includes('ज्वार') || name.includes('ज्वारी')) return 'jowar';
  if (name.includes('groundnut') || name.includes('peanut') || name.includes('मूंगफली') || name.includes('भुईमूग')) return 'groundnut';
  if (name.includes('citrus') || name.includes('sweet lime') || name.includes('mosambi') || name.includes('मौसंबी') || name.includes('मोसंबी')) return 'citrus';
  if (name.includes('tomato') || name.includes('टमाटर') || name.includes('टोमॅटो')) return 'tomato';
  if (name.includes('chili') || name.includes('chilli') || name.includes('mirchi') || name.includes('मिर्च') || name.includes('मिरची')) return 'chili';
  return null;
}

export function translateCrop(value, language = 'en') {
  const key = cropKey(value);
  if (!key) return value || '—';
  return crops[key][language] || crops[key].en;
}

function cropGroup(key) {
  if (['wheat', 'rice', 'maize', 'bajra', 'jowar'].includes(key)) return 'cereal';
  if (['soybean', 'chickpea', 'tur', 'groundnut'].includes(key)) return 'pulse';
  if (key === 'sugarcane') return 'cane';
  if (key === 'cotton') return 'cotton';
  if (['papaya', 'mango', 'custard', 'pomegranate', 'grapes', 'banana', 'citrus'].includes(key)) return 'orchard';
  if (key === 'fodder') return 'fodder';
  if (['onion', 'turmeric', 'tomato', 'chili'].includes(key)) return 'vegetable';
  return 'general';
}

export function farmerCopy(language = 'en') {
  return copy[language] || copy.en;
}

export function getFarmerActions(crop, language = 'en') {
  const key = cropKey(crop);
  return farmerCopy(language).crops[cropGroup(key)] || farmerCopy(language).crops.general;
}
