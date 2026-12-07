"""
advisories.py — Generates data-driven hero advisories from hybrid_forecast.csv.

Reads:  outputs/hybrid_forecast.csv
Writes: outputs/advisories.csv (one row per action: 45 cities x 3 categories)

Scenario selection uses the SAME threshold table as ai/alerts.py (single
source of truth in ai/thresholds.py), so the hero and the Alert Center can
never disagree about what counts as hazardous. Every action line cites the
evidence that triggered it — no static strings.

Usage: python ai/advisories.py
"""

import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import pandas as pd

from ai.thresholds import THRESHOLDS, UNITS

INPUT_PATH = 'outputs/hybrid_forecast.csv'
OUTPUT_PATH = 'outputs/advisories.csv'

# Scenario registry: badge, tone, and the headline template.
# Templates receive the evidence dict computed per city.
SCENARIOS = {
    'heavy_rain': {
        'badge': 'Heavy Downpour', 'tone': 'destructive',
        'headline': 'Heavy rain expected. {evidence_rain}',
    },
    'wind': {
        'badge': 'Squally Wind', 'tone': 'destructive',
        'headline': 'Squally wind expected. {evidence_wind}',
    },
    'heat': {
        'badge': 'Heat Alert', 'tone': 'destructive',
        'headline': 'Heat alert. {evidence_temperature}',
    },
    'light_rain': {
        'badge': 'Light Showers', 'tone': 'info',
        'headline': 'Light showers expected. {evidence_rain}',
    },
    'calm': {
        'badge': 'All Clear', 'tone': 'muted',
        'headline': 'No hazard thresholds crossed in the next 72 hours.',
    },
}


def _evidence(df, col, moderate, unit):
    """Citation for the worst window of one variable: value, hours, peak time.

    Copy contract (DESIGN.md, "Copy Contract"): complete sentences, one idea
    each, every number attached to what it measures.
    """
    above = df[df[col] > moderate]
    if above.empty:
        peak = df.loc[df[col].idxmax()]
        return (f"Stays below {moderate:g} {unit} through 72 hours. "
                f"The peak is {peak[col]:.1f} {unit}."), False
    peak = above.loc[above[col].idxmax()]
    hours = len(above)
    return (f"The peak is {peak[col]:.1f} {unit} near {peak['datetime']:%H:%M} IST. "
            f"It stays above {moderate:g} {unit} for {hours} hours."), True


def _actions(scenario, ev):
    """Three (category, action, evidence_key) rows for a scenario.
    ev keys are hybrid_forecast columns -> (peak, hours_above, peak_time, text, crossed).

    Copy contract (DESIGN.md, "Copy Contract"): one sentence, one idea. No
    sentence over 16 words. No semicolons. The reader is deciding whether to
    carry an umbrella, so lead with the outcome and keep each number attached
    to what it measures.
    """
    if scenario == 'heavy_rain':
        peak, hours, _, _, _ = ev['rainfall']
        return [
            ('Personal Gear', f"Rain peaks at {peak:.0f} mm per hour and lasts {hours} hours. Carry rainwear and waterproof footwear.", 'rainfall'),
            ('Transit & Travel', f"Expect waterlogging during the {hours}-hour wet window. Avoid low-lying underpasses.", 'rainfall'),
            ('Work & Outdoors', f"Rain stays above alert levels for {hours} hours. Postpone non-essential field work.", 'rainfall'),
        ]
    if scenario == 'light_rain':
        peak, _, t, _, _ = ev['rainfall']
        return [
            ('Personal Gear', f"Rain peaks at only {peak:.1f} mm per hour near {t:%H:%M}. Keep a compact umbrella handy.", 'rainfall'),
            ('Transit & Travel', f"Roads stay largely dry, with damp patches near {t:%H:%M}. Normal travel is fine.", 'rainfall'),
            ('Work & Outdoors', f"Rain stays light, peaking at {peak:.1f} mm per hour. Outdoor work can continue.", 'rainfall'),
        ]
    if scenario == 'heat':
        peak, hours, t, _, _ = ev['temperature']
        return [
            ('Hydration', f"Temperature hits {peak:.0f}°C near {t:%H:%M}. Carry water and sip through the afternoon.", 'temperature'),
            ('Shade & Timing', f"Temperature stays above 35°C for {hours} hours. Run outdoor errands before 10:00 or after 17:00.", 'temperature'),
            ('Vulnerable Groups', f"Temperature hits {peak:.0f}°C. Check on elderly neighbours and keep children indoors.", 'temperature'),
        ]
    if scenario == 'wind':
        peak, hours, t, _, _ = ev['wind_speed']
        return [
            ('Secure Loose Objects', f"Gusts reach {peak:.0f} km/h near {t:%H:%M}. Bring in awnings, bins and rooftop items.", 'wind_speed'),
            ('Two-Wheelers & Driving', f"Wind stays above 25 km/h for {hours} hours. Expect sideways gusts on exposed roads.", 'wind_speed'),
            ('Outdoor Operations', f"Wind holds near {peak:.0f} km/h. Pause crane work and temporary structures during the peak.", 'wind_speed'),
        ]
    # calm — margins against each threshold, still evidence
    rain_margin = 4 - ev['rainfall'][0]
    temp_margin = 35 - ev['temperature'][0]
    wind_margin = 25 - ev['wind_speed'][0]
    return [
        ('Rain Outlook', f"{ev['rainfall'][3]} There is {rain_margin:.1f} mm of headroom before any alert.", 'rainfall'),
        ('Temperature', f"{ev['temperature'][3]} That sits {temp_margin:.1f}°C below the heat-alert line.", 'temperature'),
        ('Wind', f"{ev['wind_speed'][3]} That sits {wind_margin:.1f} km/h below the wind-alert line.", 'wind_speed'),
    ]


def generate(input_path=INPUT_PATH, output_path=OUTPUT_PATH):
    df = pd.read_csv(input_path, parse_dates=['datetime'])
    rows = []

    for city, cdf in df.groupby('city'):
        cdf = cdf.sort_values('datetime')
        ev = {}
        crossed = {}
        for event, cfg in THRESHOLDS.items():
            col = cfg['column']
            text, did = _evidence(cdf, col, cfg['moderate'], UNITS[event])
            peak_val = cdf[col].max()
            ev[col] = (peak_val, int((cdf[col] > cfg['moderate']).sum()),
                       cdf.loc[cdf[col].idxmax(), 'datetime'], text, did)
            crossed[col] = (cdf[col] > cfg['high']).any() and (cdf[col] > cfg['moderate']).any()

        # Scenario pick: highest crossing severity; tie-break by PRIORITY.
        if crossed['rainfall']:
            scenario = 'heavy_rain'
        elif crossed['wind_speed']:
            scenario = 'wind'
        elif crossed['temperature']:
            scenario = 'heat'
        elif (cdf['rainfall'] > THRESHOLDS['Heavy Rain']['moderate']).any():
            scenario = 'light_rain'
        else:
            scenario = 'calm'

        meta = SCENARIOS[scenario]
        for rank, (category, action, evidence_key) in enumerate(_actions(scenario, ev), start=1):
            rows.append({
                'city': city,
                'scenario': scenario,
                'severity': 'none' if scenario == 'calm' else ('high' if scenario in ('heavy_rain', 'wind') else 'moderate'),
                'badge': meta['badge'],
                'tone': meta['tone'],
                'headline': meta['headline'].format(
                    evidence_rain=ev['rainfall'][3],
                    evidence_temperature=ev['temperature'][3],
                    evidence_wind=ev['wind_speed'][3],
                ),
                'category': category,
                'action': action,
                'evidence': ev[evidence_key][3],
                'rank': rank,
            })

    out = pd.DataFrame(rows)

    # Assertions — never auto-fix, never write a broken file
    if len(out) != df['city'].nunique() * 3:
        raise ValueError(f"Assertion failed: expected 3 rows per city, got {len(out)} total for {df['city'].nunique()} cities")
    if out.isna().any().any():
        raise ValueError("Assertion failed: advisories output contains NaN values")

    out.to_csv(output_path, index=False)
    print(f"Advisories: {len(out)} rows, {out['city'].nunique()} cities, "
          f"scenarios: {out['scenario'].value_counts().to_dict()}")
    return out


if __name__ == '__main__':
    generate()
