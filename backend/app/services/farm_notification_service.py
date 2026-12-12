"""Email farm reports and scheduled weather updates to registered farmers."""

import asyncio
import logging
import re
from datetime import datetime
from email.message import EmailMessage
from html import escape
from io import BytesIO
from pathlib import Path
import smtplib
import ssl

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.core.config import settings
from app.database.session import SessionLocal
from app.models.farm import Farm
from app.models.user import User
from app.services.weather_service import WeatherService

logger = logging.getLogger(__name__)

COPY = {
    "en": {
        "farm_report": "Farm prediction and recommendation report",
        "weather_alert": "Farm weather update",
        "hello": "Hello",
        "farm": "Farm",
        "crop": "Crop",
        "prediction": "Crop prediction",
        "prediction_status": "Prediction status",
        "prediction_model": "Model prediction",
        "prediction_estimate": "Low-confidence estimate; check in the field",
        "prediction_selected": "Farmer-selected crop; model prediction is unavailable",
        "prediction_unavailable": "Crop prediction unavailable",
        "area": "Area",
        "sowing_date": "Sowing date",
        "location": "Location",
        "current_conditions": "Current conditions",
        "temperature": "Air temperature",
        "humidity": "Relative humidity",
        "soil_temperature": "Estimated surface soil temperature",
        "soil_moisture": "Estimated surface soil moisture",
        "soil_note": "Soil temperature and moisture are weather-model estimates for the topsoil. They are not on-field sensor readings. Soil NPK and pH were not measured.",
        "today_range": "Today: temperature and humidity range",
        "temperature_range": "Temperature range",
        "humidity_range": "Humidity range",
        "rain_chance": "Rain chance",
        "rainfall": "Rainfall",
        "wind": "Maximum wind",
        "forecast": "Seven-day forecast",
        "recommendations": "Recommendations",
        "field_care": "Field checks",
        "field_care_text": "Check moisture near the roots before watering, avoid waterlogging, and inspect plants for visible damage each week.",
        "fertilizer": "Fertilizer guidance",
        "fertilizer_text": "No specific fertilizer or dose can be recommended because this farm has no measured soil NPK/pH result or verified crop growth stage. Get a soil test and follow its crop-specific advice or ask a local agriculture officer before applying fertilizer.",
        "prediction_note": "A farmer-selected crop is shown as selected, not as a satellite-confirmed prediction. Low-confidence estimates should be checked in the field.",
        "satellite_unavailable": "Live satellite catalogs were unavailable. The displayed crop is a low-confidence regional estimate; current vegetation and crop species were not confirmed.",
        "no_weather": "Weather information is temporarily unavailable.",
        "no_farms": "No farm is registered yet. Add a farm to receive farm-specific weather information.",
        "updated": "This is the latest five-minute farm weather update.",
        "alert_rain": "Rain is likely today. Check field drainage and avoid spraying before rain.",
        "alert_heat": "High heat is forecast today. Check soil moisture near the roots and avoid applying fertilizer to heat-stressed plants.",
        "alert_wind": "Strong wind is forecast. Avoid spraying to reduce drift.",
        "no_alert": "No high-priority weather condition was detected in the available forecast.",
        "day": "Day",
        "high_low": "High / low",
        "source": "Weather source",
        "attachment": "The attached PDF contains the farm, prediction, weather, and recommendation details.",
    },
    "mr": {
        "farm_report": "शेताचा पीक अंदाज आणि सल्ला अहवाल",
        "weather_alert": "शेतासाठी हवामान सूचना",
        "hello": "नमस्कार",
        "farm": "शेत",
        "crop": "पीक",
        "prediction": "पीक अंदाज",
        "prediction_status": "अंदाजाची स्थिती",
        "prediction_model": "मॉडेलचा अंदाज",
        "prediction_estimate": "कमी खात्रीचा अंदाज; शेतात तपासा",
        "prediction_selected": "शेतकऱ्याने निवडलेले पीक; मॉडेलचा अंदाज उपलब्ध नाही",
        "prediction_unavailable": "पीक अंदाज उपलब्ध नाही",
        "area": "क्षेत्रफळ",
        "sowing_date": "पेरणीची तारीख",
        "location": "स्थान",
        "current_conditions": "सध्याची परिस्थिती",
        "temperature": "हवेचे तापमान",
        "humidity": "सापेक्ष आर्द्रता",
        "soil_temperature": "मातीच्या पृष्ठभागाचे अंदाजित तापमान",
        "soil_moisture": "मातीच्या पृष्ठभागाचा अंदाजित ओलावा",
        "soil_note": "मातीचे तापमान आणि ओलावा हे हवामान मॉडेलचे वरच्या मातीसाठीचे अंदाज आहेत; ते शेतातील सेन्सरची मोजमापे नाहीत. मातीतील NPK आणि pH तपासलेले नाहीत.",
        "today_range": "आजची तापमान आणि आर्द्रतेची मर्यादा",
        "temperature_range": "तापमानाची मर्यादा",
        "humidity_range": "आर्द्रतेची मर्यादा",
        "rain_chance": "पावसाची शक्यता",
        "rainfall": "पाऊस",
        "wind": "कमाल वारा",
        "forecast": "सात दिवसांचा अंदाज",
        "recommendations": "शिफारसी",
        "field_care": "शेतातील काळजी",
        "field_care_text": "पाणी देण्यापूर्वी मुळांजवळील ओलावा तपासा, शेतात पाणी साचू देऊ नका आणि दर आठवड्याला पिकाची पाहणी करा.",
        "fertilizer": "खताबाबत मार्गदर्शन",
        "fertilizer_text": "या शेताची NPK/pH माती तपासणी किंवा पिकाची खात्रीशीर वाढीची अवस्था उपलब्ध नसल्यामुळे विशिष्ट खत किंवा मात्रा सांगता येत नाही. माती परीक्षण करून त्यानुसार खत द्या किंवा स्थानिक कृषी अधिकाऱ्यांचा सल्ला घ्या.",
        "prediction_note": "शेतकऱ्याने निवडलेले पीक हे निवडलेले पीक म्हणून दाखवले आहे; उपग्रहाने खात्री केलेला अंदाज म्हणून नाही. कमी खात्रीचा अंदाज शेतात तपासा.",
        "satellite_unavailable": "उपग्रह नोंदसूची सध्या उपलब्ध नव्हती. दाखवलेले पीक हा कमी खात्रीचा स्थानिक अंदाज आहे; सध्याची हिरवळ आणि पिकाची खात्री झालेली नाही.",
        "no_weather": "हवामानाची माहिती सध्या उपलब्ध नाही.",
        "no_farms": "अजून शेत नोंदवलेले नाही. शेताशी संबंधित हवामान माहिती मिळवण्यासाठी शेत जोडा.",
        "updated": "ही शेतीची दर पाच मिनिटांची नवीन हवामान माहिती आहे.",
        "alert_rain": "आज पावसाची शक्यता आहे. शेतातील निचरा तपासा आणि पावसापूर्वी फवारणी टाळा.",
        "alert_heat": "आज जास्त उष्णता अपेक्षित आहे. मुळांजवळील ओलावा तपासा आणि उष्णतेचा ताण असताना खत देऊ नका.",
        "alert_wind": "जोरदार वारा अपेक्षित आहे. औषधाचा फवारा इतरत्र जाणे टाळण्यासाठी फवारणी करू नका.",
        "no_alert": "उपलब्ध अंदाजात मोठा हवामान धोका आढळला नाही.",
        "day": "दिवस",
        "high_low": "कमाल / किमान",
        "source": "हवामान स्रोत",
        "attachment": "जोडलेल्या PDF मध्ये शेत, पीक अंदाज, हवामान आणि शिफारसींची माहिती आहे.",
    },
    "hi": {
        "farm_report": "खेत की फसल भविष्यवाणी और सलाह रिपोर्ट",
        "weather_alert": "खेत के लिए मौसम सूचना",
        "hello": "नमस्ते",
        "farm": "खेत",
        "crop": "फसल",
        "prediction": "फसल का अनुमान",
        "prediction_status": "अनुमान की स्थिति",
        "prediction_model": "मॉडल का अनुमान",
        "prediction_estimate": "कम भरोसे वाला अनुमान; खेत में जांचें",
        "prediction_selected": "किसान द्वारा चुनी फसल; मॉडल का अनुमान उपलब्ध नहीं",
        "prediction_unavailable": "फसल का अनुमान उपलब्ध नहीं",
        "area": "क्षेत्रफल",
        "sowing_date": "बुवाई की तारीख",
        "location": "स्थान",
        "current_conditions": "मौजूदा स्थिति",
        "temperature": "हवा का तापमान",
        "humidity": "सापेक्ष आर्द्रता",
        "soil_temperature": "ऊपरी मिट्टी का अनुमानित तापमान",
        "soil_moisture": "ऊपरी मिट्टी की अनुमानित नमी",
        "soil_note": "मिट्टी का तापमान और नमी मौसम मॉडल के ऊपरी मिट्टी के अनुमान हैं; ये खेत के सेंसर की रीडिंग नहीं हैं। मिट्टी का NPK और pH नहीं मापा गया है।",
        "today_range": "आज तापमान और आर्द्रता की सीमा",
        "temperature_range": "तापमान की सीमा",
        "humidity_range": "आर्द्रता की सीमा",
        "rain_chance": "बारिश की संभावना",
        "rainfall": "बारिश",
        "wind": "अधिकतम हवा",
        "forecast": "सात दिन का पूर्वानुमान",
        "recommendations": "सुझाव",
        "field_care": "खेत की देखभाल",
        "field_care_text": "सिंचाई से पहले जड़ों के पास नमी जांचें, खेत में पानी जमा न होने दें और हर सप्ताह पौधों की जांच करें।",
        "fertilizer": "खाद संबंधी सलाह",
        "fertilizer_text": "मिट्टी की NPK/pH जांच और फसल की निश्चित अवस्था उपलब्ध नहीं है, इसलिए किसी खास खाद या मात्रा की सलाह नहीं दी जा सकती। मिट्टी की जांच कराएं और उसकी फसल-विशिष्ट सलाह मानें या स्थानीय कृषि अधिकारी से पूछें।",
        "prediction_note": "किसान द्वारा चुनी गई फसल को चुनी हुई फसल के रूप में दिखाया गया है, उपग्रह से पुष्ट अनुमान के रूप में नहीं। कम भरोसे वाले अनुमान को खेत में जांचें।",
        "satellite_unavailable": "उपग्रह कैटलॉग अभी उपलब्ध नहीं थे। दिखाई गई फसल कम भरोसे वाला स्थानीय अनुमान है; वर्तमान हरियाली और फसल की पुष्टि नहीं हुई है।",
        "no_weather": "मौसम की जानकारी अभी उपलब्ध नहीं है।",
        "no_farms": "अभी कोई खेत दर्ज नहीं है। खेत से जुड़ी मौसम जानकारी पाने के लिए खेत जोड़ें।",
        "updated": "यह खेत की नवीनतम पांच-मिनट वाली मौसम जानकारी है।",
        "alert_rain": "आज बारिश की संभावना है। खेत की जल निकासी जांचें और बारिश से पहले छिड़काव न करें।",
        "alert_heat": "आज अधिक गर्मी रहने का अनुमान है। जड़ों के पास नमी जांचें और गर्मी से प्रभावित पौधों को खाद न दें।",
        "alert_wind": "तेज हवा का अनुमान है। दवा के बहाव से बचने के लिए छिड़काव न करें।",
        "no_alert": "उपलब्ध पूर्वानुमान में कोई बड़ी मौसम चेतावनी नहीं मिली।",
        "day": "दिन",
        "high_low": "अधिकतम / न्यूनतम",
        "source": "मौसम स्रोत",
        "attachment": "संलग्न PDF में खेत, फसल अनुमान, मौसम और सुझावों की जानकारी है।",
    },
}

CROP_NAMES = {
    "wheat": ("Wheat", "गहू", "गेहूँ"),
    "rice": ("Rice", "भात", "धान"),
    "sugarcane": ("Sugarcane", "ऊस", "गन्ना"),
    "cotton": ("Cotton", "कापूस", "कपास"),
    "soybean": ("Soybean", "सोयाबीन", "सोयाबीन"),
    "maize": ("Maize", "मका", "मक्का"),
    "corn": ("Maize", "मका", "मक्का"),
    "chickpea": ("Chickpea", "हरभरा", "चना"),
    "harbara": ("Chickpea", "हरभरा", "चना"),
    "pigeon pea": ("Pigeon pea", "तूर", "अरहर"),
    "tur": ("Pigeon pea", "तूर", "अरहर"),
    "onion": ("Onion", "कांदा", "प्याज"),
    "pomegranate": ("Pomegranate", "डाळिंब", "अनार"),
    "grape": ("Grapes", "द्राक्षे", "अंगूर"),
    "grapes": ("Grapes", "द्राक्षे", "अंगूर"),
    "banana": ("Banana", "केळी", "केला"),
    "mango": ("Mango", "आंबा", "आम"),
    "papaya": ("Papaya", "पपई", "पपीता"),
    "tomato": ("Tomato", "टोमॅटो", "टमाटर"),
    "chili": ("Chili", "मिरची", "मिर्च"),
    "turmeric": ("Turmeric", "हळद", "हल्दी"),
    "groundnut": ("Groundnut", "भुईमूग", "मूंगफली"),
    "citrus": ("Sweet lime / citrus", "मोसंबी / संत्री", "मौसंबी / नींबू वर्ग"),
    "fodder": ("Fodder grass", "चारा गवत", "चारा घास"),
    "guinea grass": ("Fodder grass", "चारा गवत", "चारा घास"),
    "custard apple": ("Custard apple", "सीताफळ", "सीताफल"),
    "bajra": ("Pearl millet", "बाजरी", "बाजरा"),
    "jowar": ("Sorghum", "ज्वारी", "ज्वार"),
}


def email_is_configured() -> bool:
    return bool(settings.SMTP_HOST and settings.SMTP_FROM_EMAIL)


def language_for_farm(user: User, farm: Farm) -> str:
    state = (user.state or "").strip().casefold()
    in_maharashtra_bounds = 15.5 <= farm.latitude <= 22.5 and 72.5 <= farm.longitude <= 81.5
    if state in {"maharashtra", "महाराष्ट्र"} or in_maharashtra_bounds:
        return "mr"
    preference = (user.preferred_language or "en").lower()
    return preference if preference in COPY else "en"


def _text(lang: str, key: str) -> str:
    return COPY.get(lang, COPY["en"]).get(key, COPY["en"][key])


def _fmt(value, unit="", digits=1):
    if value is None:
        return "—"
    try:
        number = float(value)
        shown = str(int(number)) if number.is_integer() else f"{number:.{digits}f}"
        return f"{shown}{unit}"
    except (TypeError, ValueError):
        return f"{value}{unit}"


def _localized_crop(crop: str | None, lang: str) -> str:
    raw = (crop or "Unknown").split("(", 1)[0].strip()
    lower = raw.casefold()
    for key, names in CROP_NAMES.items():
        if lower == key or lower.startswith(f"{key} ") or lower.startswith(f"{key}/"):
            return names[{"en": 0, "mr": 1, "hi": 2}.get(lang, 0)]
    return raw or "Unknown"


def _forecast_rows(weather: dict) -> list[dict]:
    return weather.get("forecast") or []


def _prediction_for(farm: Farm, detection: dict | None) -> tuple[str, str, str]:
    if detection:
        crop = detection.get("predicted_crop") or farm.model_detected_crop or farm.crop_type
        status = detection.get("prediction_status") or farm.crop_prediction_status or "pending_analysis"
        source = detection.get("detection_source") or ""
        if status == "farmer_selected":
            label_key = "prediction_selected"
        elif status in {"low_confidence", "model_not_trained"} or "Estimate" in source:
            label_key = "prediction_estimate"
        elif status == "prediction_available":
            label_key = "prediction_model"
        elif status == "farmer_confirmed":
            label_key = "prediction_selected"
        else:
            label_key = "prediction_unavailable"
        return crop, label_key, source
    crop = farm.model_detected_crop or farm.farmer_confirmed_crop or farm.farmer_selected_crop or farm.crop_type
    status = farm.crop_prediction_status or "pending_analysis"
    if status == "prediction_available":
        label_key = "prediction_model"
    elif status == "farmer_confirmed":
        label_key = "prediction_selected"
    elif status in {"low_confidence", "model_not_trained"}:
        label_key = "prediction_estimate"
    else:
        label_key = "prediction_selected"
    return crop, label_key, ""


def _mail_body(farm: Farm, user: User, lang: str, prediction: dict | None, weather: dict) -> str:
    t = lambda key: _text(lang, key)
    crop, status, source = _prediction_for(farm, prediction)
    current = weather.get("current") or {}
    forecast = _forecast_rows(weather)
    lines = [
        f"{t('hello')} {user.full_name},",
        "",
        f"{t('farm')}: {farm.farm_name}",
        f"{t('crop')}: {_localized_crop(farm.crop_type, lang)}",
        f"{t('prediction')}: {_localized_crop(crop, lang)} ({t(status)})",
        f"{t('area')}: {_fmt(farm.area_hectares, ' ha')}",
        f"{t('sowing_date')}: {farm.sowing_date}",
        f"{t('location')}: {farm.latitude:.5f}, {farm.longitude:.5f}",
        "",
        f"{t('current_conditions')}:",
        f"  {t('temperature')}: {_fmt(current.get('temperature_c'), ' °C')}",
        f"  {t('humidity')}: {_fmt(current.get('humidity_percent'), '%', 0)}",
        f"  {t('soil_temperature')}: {_fmt(current.get('soil_temperature_c'), ' °C')}",
        f"  {t('soil_moisture')}: {_fmt(current.get('soil_moisture_m3'), ' m³/m³', 3)}",
        f"  {t('soil_note')}",
        "",
        f"{t('today_range')}:",
    ]
    if forecast:
        today = forecast[0]
        lines += [
            f"  {t('temperature_range')}: {_fmt(today.get('tempMin'), ' °C')} – {_fmt(today.get('tempMax'), ' °C')}",
            f"  {t('humidity_range')}: {_fmt(today.get('humidityMin'), '%', 0)} – {_fmt(today.get('humidityMax'), '%', 0)}",
        ]
    else:
        lines.append(t("no_weather"))

    lines += ["", f"{t('forecast')}:"]
    for day in forecast:
        lines.append(
            f"  {day.get('day', '')} {day.get('date', '')}: "
            f"{_fmt(day.get('tempMin'), '°')}–{_fmt(day.get('tempMax'), '°')}C, "
            f"{_fmt(day.get('humidityMin'), '%', 0)}–{_fmt(day.get('humidityMax'), '%', 0)} RH, "
            f"{t('rain_chance')} {_fmt(day.get('rainProbability'), '%', 0)}"
        )
    lines += [
        "",
        f"{t('recommendations')}:",
        f"- {t('field_care')}: {t('field_care_text')}",
        f"- {t('fertilizer')}: {t('fertilizer_text')}",
        f"- {t('prediction_note')}",
        "",
        t("attachment"),
    ]
    if prediction and prediction.get("vegetation_source_unavailable"):
        lines.insert(-2, f"{t('satellite_unavailable')}")
    if source and lang == "en":
        lines.insert(5, f"Prediction source: {source}")
    return "\n".join(lines)


def _pdf_bytes(farm: Farm, user: User, lang: str, prediction: dict | None, weather: dict) -> bytes:
    pdf_lang = lang
    font_name = "Helvetica"
    font_path = settings.REPORT_PDF_FONT_PATH
    if not font_path:
        for candidate in ("C:/Windows/Fonts/Nirmala.ttc", "C:/Windows/Fonts/Nirmala.ttf", "C:/Windows/Fonts/Mangal.ttf"):
            if Path(candidate).is_file():
                font_path = candidate
                break
    if lang in {"mr", "hi"} and font_path and Path(font_path).is_file():
        try:
            font_name = "AgriTwinDevanagari"
            if font_name not in pdfmetrics.getRegisteredFontNames():
                pdfmetrics.registerFont(TTFont(font_name, font_path, subfontIndex=0, shapable=True))
        except Exception as exc:
            logger.warning("Could not load configured PDF font; using English PDF labels: %s", exc)
            pdf_lang = "en"
            font_name = "Helvetica"
    elif lang in {"mr", "hi"}:
        pdf_lang = "en"

    t = lambda key: _text(pdf_lang, key)
    crop, status, source = _prediction_for(farm, prediction)
    current = weather.get("current") or {}
    story = []
    styles = getSampleStyleSheet()
    title = ParagraphStyle("ReportTitle", parent=styles["Title"], fontName=font_name, fontSize=16, leading=20, alignment=TA_LEFT, shaping=1)
    heading = ParagraphStyle("ReportHeading", parent=styles["Heading2"], fontName=font_name, fontSize=11, leading=14, spaceBefore=8, spaceAfter=5, shaping=1)
    normal = ParagraphStyle("ReportBody", parent=styles["BodyText"], fontName=font_name, fontSize=9, leading=12, wordWrap="CJK", shaping=1)
    cell = ParagraphStyle("ReportCell", parent=normal, fontSize=8, leading=10)

    story.append(Paragraph(escape(t("farm_report")), title))
    story.append(Paragraph(escape(f"{farm.farm_name} · {user.full_name}"), normal))
    story.append(Spacer(1, 4 * mm))
    story.append(Paragraph(escape(t("farm")), heading))
    farm_rows = [
        [t("crop"), _localized_crop(farm.crop_type, pdf_lang)],
        [t("prediction"), f"{_localized_crop(crop, pdf_lang)} ({t(status)})"],
        [t("prediction_status"), t(status)],
        [t("area"), _fmt(farm.area_hectares, " ha")],
        [t("sowing_date"), str(farm.sowing_date)],
        [t("location"), f"{farm.latitude:.5f}, {farm.longitude:.5f}"],
    ]
    story.append(_table(farm_rows, cell))
    if source and pdf_lang == "en":
        story.append(Paragraph(escape(f"Prediction source: {source}"), normal))

    story.append(Paragraph(escape(t("current_conditions")), heading))
    current_rows = [
        [t("temperature"), _fmt(current.get("temperature_c"), " °C")],
        [t("humidity"), _fmt(current.get("humidity_percent"), "%", 0)],
        [t("soil_temperature"), _fmt(current.get("soil_temperature_c"), " °C")],
        [t("soil_moisture"), _fmt(current.get("soil_moisture_m3"), " m³/m³", 3)],
    ]
    story.append(_table(current_rows, cell))
    story.append(Paragraph(escape(t("soil_note")), normal))

    days = _forecast_rows(weather)
    story.append(Paragraph(escape(t("today_range")), heading))
    if days:
        first = days[0]
        range_rows = [
            [t("temperature_range"), f"{_fmt(first.get('tempMin'), ' °C')} – {_fmt(first.get('tempMax'), ' °C')}"] ,
            [t("humidity_range"), f"{_fmt(first.get('humidityMin'), '%', 0)} – {_fmt(first.get('humidityMax'), '%', 0)}"],
        ]
        story.append(_table(range_rows, cell))
    else:
        story.append(Paragraph(escape(t("no_weather")), normal))

    story.append(Paragraph(escape(t("forecast")), heading))
    forecast_rows = [[t("day"), t("high_low"), t("humidity_range"), t("rain_chance")]]
    for day in days:
        forecast_rows.append([
            f"{day.get('day', '')} {day.get('date', '')}",
            f"{_fmt(day.get('tempMax'), '°')} / {_fmt(day.get('tempMin'), '°')}C",
            f"{_fmt(day.get('humidityMin'), '%', 0)} – {_fmt(day.get('humidityMax'), '%', 0)}",
            _fmt(day.get("rainProbability"), "%", 0),
        ])
    if len(forecast_rows) > 1:
        story.append(_table(forecast_rows, cell, widths=[42 * mm, 42 * mm, 44 * mm, 34 * mm]))

    story.append(Paragraph(escape(t("recommendations")), heading))
    story.append(Paragraph(escape(f"{t('field_care')}: {t('field_care_text')}"), normal))
    story.append(Spacer(1, 2 * mm))
    story.append(Paragraph(escape(f"{t('fertilizer')}: {t('fertilizer_text')}"), normal))
    story.append(Spacer(1, 2 * mm))
    story.append(Paragraph(escape(t("prediction_note")), normal))
    if prediction and prediction.get("vegetation_source_unavailable"):
        story.append(Paragraph(escape(t("satellite_unavailable")), normal))
    story.append(Spacer(1, 3 * mm))
    story.append(Paragraph(escape(f"{t('source')}: {weather.get('data_source') or '—'} · {weather.get('last_updated') or datetime.utcnow().isoformat()}"), cell))

    output = BytesIO()
    document = SimpleDocTemplate(output, pagesize=A4, rightMargin=16 * mm, leftMargin=16 * mm, topMargin=14 * mm, bottomMargin=14 * mm, title=t("farm_report"))
    document.build(story)
    return output.getvalue()


def _table(rows: list[list[str]], style: ParagraphStyle, widths=None) -> Table:
    rendered = [[Paragraph(escape(str(value)), style) for value in row] for row in rows]
    table = Table(rendered, colWidths=widths, repeatRows=1 if len(rows) > 2 else 0, hAlign="LEFT")
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#e8f4ec")),
        ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#b6c8bb")),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]))
    return table


def _send_email(recipient: str, subject: str, body: str, attachment: bytes | None = None, filename: str = "farm-report.pdf") -> bool:
    if not email_is_configured():
        return False
    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = f"{settings.SMTP_FROM_NAME} <{settings.SMTP_FROM_EMAIL}>"
    message["To"] = recipient
    message.set_content(body)
    if attachment:
        message.add_attachment(attachment, maintype="application", subtype="pdf", filename=filename)

    try:
        if settings.SMTP_USE_SSL:
            with smtplib.SMTP_SSL(settings.SMTP_HOST, settings.SMTP_PORT, context=ssl.create_default_context(), timeout=20) as smtp:
                if settings.SMTP_USERNAME:
                    smtp.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD.replace(" ", ""))
                smtp.send_message(message)
        else:
            with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=20) as smtp:
                smtp.ehlo()
                if settings.SMTP_USE_TLS:
                    smtp.starttls(context=ssl.create_default_context())
                    smtp.ehlo()
                if settings.SMTP_USERNAME:
                    smtp.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD.replace(" ", ""))
                smtp.send_message(message)
        return True
    except Exception:
        logger.exception("Could not send email to %s", recipient)
        return False


def send_farm_created_email(farm_id: str) -> None:
    """Analyze a newly saved farm, then email its localized PDF report."""
    if not email_is_configured():
        logger.info("Farm report email skipped: SMTP is not configured.")
        return

    db = SessionLocal()
    try:
        farm = db.query(Farm).filter(Farm.id == farm_id).first()
        if not farm:
            return
        user = db.query(User).filter(User.id == farm.user_id).first()
        if not user or not user.email:
            logger.info("Farm report email skipped: no account email for farm %s.", farm_id)
            return

        detection = None
        try:
            # Reuse the same classification pipeline as the farm page.
            from app.api.v1.farms import get_crop_detection

            detection = get_crop_detection(farm.id, db)
        except Exception:
            logger.exception("Crop analysis failed while preparing farm report %s", farm_id)

        weather = WeatherService.get_current_and_forecast(farm.latitude, farm.longitude)
        farm.last_weather_update = weather
        db.commit()
        db.refresh(farm)

        lang = language_for_farm(user, farm)
        attachment = _pdf_bytes(farm, user, lang, detection, weather)
        safe_name = re.sub(r"[^A-Za-z0-9_-]+", "-", farm.farm_name).strip("-") or "farm"
        subject = f"{_text(lang, 'farm_report')} — {farm.farm_name}"
        _send_email(user.email, subject, _mail_body(farm, user, lang, detection, weather), attachment, f"{safe_name}-farm-report.pdf")
    except Exception:
        db.rollback()
        logger.exception("Could not prepare report email for farm %s", farm_id)
    finally:
        db.close()


def _weather_alerts(weather: dict, lang: str) -> list[str]:
    t = lambda key: _text(lang, key)
    days = _forecast_rows(weather)
    if not days:
        return [t("no_weather")]
    today = days[0]
    alerts = []
    if (today.get("rainProbability") or 0) >= 70 or (today.get("rainfallMm") or 0) >= 10:
        alerts.append(t("alert_rain"))
    if (today.get("tempMax") or 0) >= 40:
        alerts.append(t("alert_heat"))
    if (today.get("windMaxKmh") or 0) >= 30:
        alerts.append(t("alert_wind"))
    return alerts or [t("no_alert")]


def send_periodic_alerts() -> None:
    """Send one five-minute weather update email to every registered account."""
    if not email_is_configured():
        return
    db = SessionLocal()
    try:
        users = db.query(User).all()
        farms_by_user: dict[str, list[Farm]] = {}
        for farm in db.query(Farm).all():
            farms_by_user.setdefault(farm.user_id, []).append(farm)
        db.close()

        for user in users:
            if not user.email:
                continue
            farms = farms_by_user.get(user.id, [])
            language_farm = farms[0] if farms else Farm(latitude=0, longitude=0)
            lang = language_for_farm(user, language_farm)
            lines = [f"{_text(lang, 'hello')} {user.full_name},", "", _text(lang, "updated"), ""]
            if not farms:
                lines.append(_text(lang, "no_farms"))
            else:
                for farm in farms:
                    weather = WeatherService.get_current_and_forecast(farm.latitude, farm.longitude)
                    if weather.get("status") != "available":
                        lines.extend([f"{_text(lang, 'farm')}: {farm.farm_name}", _text(lang, "no_weather"), ""])
                        continue
                    current = weather.get("current") or {}
                    lines.extend([
                        f"{_text(lang, 'farm')}: {farm.farm_name}",
                        f"{_text(lang, 'temperature')}: {_fmt(current.get('temperature_c'), ' °C')}",
                        f"{_text(lang, 'humidity')}: {_fmt(current.get('humidity_percent'), '%', 0)}",
                        f"{_text(lang, 'today_range')}: {_fmt((weather.get('forecast') or [{}])[0].get('tempMin'), '°')}–{_fmt((weather.get('forecast') or [{}])[0].get('tempMax'), '°')} C",
                        *_weather_alerts(weather, lang),
                        "",
                    ])
            _send_email(user.email, _text(lang, "weather_alert"), "\n".join(lines))
    except Exception:
        logger.exception("Periodic farm weather emails could not be sent")
    finally:
        db.close()


async def periodic_alert_loop() -> None:
    """Run email alert checks on the configured interval."""
    while True:
        await asyncio.sleep(settings.ALERT_INTERVAL_SECONDS)
        await asyncio.to_thread(send_periodic_alerts)
