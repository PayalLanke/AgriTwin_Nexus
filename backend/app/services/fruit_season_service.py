"""Transparent fruit-crop and harvest-window estimates for mapped orchards."""

# Seasonal references: NHB harvest-season tables and grape DPR; ICAR-NRC
# Pomegranate FAQ on crop-specific bahar timing. These are calendar priors,
# not observations that confirm a particular farm's fruit or ripeness.

from __future__ import annotations

from datetime import datetime, timedelta, timezone

_INDIA_TIMEZONE = timezone(timedelta(hours=5, minutes=30))

_FRUIT_HINTS = {
    "mango": "Mango",
    "grapes": "Grapes",
    "pomegranate": "Pomegranate",
    "citrus / sweet lime": "Citrus / Sweet Lime",
    "banana": "Banana",
    "papaya": "Papaya",
    "guava": "Guava",
    "custard apple / seetaphal": "Custard Apple / Seetaphal",
}


def _season_note(crop: str, month: int, near_nashik: bool) -> str:
    month_name = datetime.now(_INDIA_TIMEZONE).strftime("%B")
    if crop == "Mango":
        return (
            f"Maharashtra mango harvest is typically March–June. {month_name} is "
            f"{'within' if 3 <= month <= 6 else 'outside'} that usual harvest window. "
            "A green canopy cannot confirm flowers, fruit set, or ripe mangoes."
        )
    if crop == "Grapes":
        early_nashik = near_nashik and month in (11, 12)
        return (
            "Maharashtra grapes are usually harvested January–March; some Nashik "
            f"pockets have early harvest in November–December. {month_name} is "
            f"{'a possible early harvest period locally' if early_nashik else 'not enough to confirm fruit on this farm'}. "
            "The image cannot confirm grape clusters or ripeness."
        )
    if crop == "Pomegranate":
        if month in (12, 1, 2):
            return (
                f"{month_name} can fall in the winter Mrig-bahar pomegranate harvest "
                "window (roughly December–February). Maharashtra orchards use different "
                "bahars, so this farm may follow another cycle; fruit presence is not visible reliably in this imagery."
            )
        return (
            "Pomegranate harvest timing in Maharashtra varies with the managed bahar "
            "cycle and can occur in different parts of the year. Satellite canopy data "
            "cannot tell this orchard's bahar or confirm ripe fruit."
        )
    if crop == "Citrus / Sweet Lime":
        if month in (10, 11, 4):
            return f"The NHB Maharashtra Mosambi calendar marks {month_name} as a peak period; this does not confirm fruit on this farm."
        if month == 12:
            return "The NHB Maharashtra Mosambi calendar marks December as a lean period; fruit on this specific farm is unconfirmed."
        return "Maharashtra Mosambi harvest timing varies by flowering bahar and variety; satellite canopy data cannot confirm fruit presence."
    if crop == "Banana":
        return "Banana can be harvested through the year in Maharashtra, but this imagery cannot confirm whether a bunch is present or ready."
    return f"A Maharashtra harvest window for {crop} depends on variety and local orchard management; fruit presence is unconfirmed."


def _regional_season_note(month: int, near_nashik: bool) -> str:
    month_name = datetime.now(_INDIA_TIMEZONE).strftime("%B")
    if month in (12, 1, 2):
        grape_note = (
            "Grapes usually peak January–March, with some early harvests in Nashik pockets during November–December."
            if near_nashik else "Maharashtra grapes usually peak January–March."
        )
        return (
            f"Winter outlook for {month_name}: pomegranate from a Mrig-bahar crop may be harvested around "
            f"December–February; {grape_note} Mango is usually harvested March–June, so it is not the "
            "typical winter harvest. These are regional calendar windows, not proof of fruit on this farm."
        )
    if month in (3, 4, 5, 6):
        return (
            f"Seasonal outlook for {month_name}: mango is typically harvested March–June in Maharashtra; "
            "pomegranate timing varies by the farmer-managed bahar, and the main grape harvest is earlier. "
            "These are regional calendar windows, not proof of fruit on this farm."
        )
    return (
        f"Seasonal outlook for {month_name}: pomegranate can be harvested in different months in Maharashtra "
        "because orchards use different bahar cycles. Mango is usually harvested March–June and grapes "
        "January–March. The map and satellite image cannot establish which fruit is actually on this farm."
    )


def estimate_orchard_crop(latitude: float, longitude: float, land_use: dict) -> dict:
    """Use mapped orchard crop tags where available, otherwise give a seasonal prior."""
    month = datetime.now(_INDIA_TIMEZONE).month
    is_maharashtra = 15.5 <= latitude <= 22.5 and 72.5 <= longitude <= 81.5
    near_nashik = 19.0 <= latitude <= 21.0 and 73.5 <= longitude <= 75.2
    hint = str(land_use.get("orchard_crop_hint") or "").strip()
    crop = next((canonical for alias, canonical in _FRUIT_HINTS.items() if alias in hint.lower()), None)
    if not crop and hint.lower() == "grape":
        crop = "Grapes"
    has_mapped_crop = crop is not None

    if crop:
        evidence = "OpenStreetMap orchard/vineyard crop tags"
        reasoning = f"{evidence} indicate {crop}. This is map evidence, not a satellite fruit-species classification."
    elif is_maharashtra:
        # Kopargaon/Nashik's winter orchard prior. It is deliberately unscored;
        # seasonality alone cannot identify a particular orchard's species.
        crop = "Pomegranate" if month in (11, 12, 1, 2) else "Mango" if month in (3, 4, 5, 6) else "Pomegranate"
        evidence = land_use.get("orchard_evidence") or "Regional orchard and season calendar"
        reasoning = (
            f"{evidence} does not specify the fruit species. {crop} is the regional "
            "seasonal leading estimate only; other fruit orchards are possible."
        )
    else:
        crop = "Fruit orchard (species unverified)"
        evidence = land_use.get("orchard_evidence") or "Tree-cover/orchard map evidence"
        reasoning = f"{evidence} does not identify the fruit species, so no single crop can be selected reliably."

    if is_maharashtra:
        season_note = (
            _season_note(crop, month, near_nashik)
            if has_mapped_crop
            else _regional_season_note(month, near_nashik)
        )
    elif has_mapped_crop:
        season_note = (
            f"No Maharashtra-specific harvest timing is applied because this farm is outside Maharashtra. "
            f"The {crop} fruiting/harvest period varies by local variety and climate; current fruit is unconfirmed."
        )
    else:
        season_note = "The boundary appears orchard-like, but neither the fruit species nor a local harvest calendar can be confirmed from these data."
    return {
        "predicted_crop": crop,
        "confidence": 0.0,
        "prediction_status": "low_confidence",
        "number_of_observations": 0,
        "training_samples": 0,
        "class_counts": {},
        "supported_classes": [crop] if crop != "Fruit orchard (species unverified)" else [],
        "top_candidates": [],
        "detection_source": "Orchard & Fruit Season Estimate (Unverified)",
        "reasoning": (
            f"The boundary is a vegetated orchard candidate. {reasoning} "
            "Sentinel-2 confirms canopy/vegetation only; it does not show fruit species or ripe fruit."
        ),
        "fruit_season_note": season_note,
    }
