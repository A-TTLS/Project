# CalorieSnap — AI Calorie Counting, BMI & Daily Calorie Intake Methodology

This document explains the **data sources, AI models, clinical formulas, and scoring logic** used by CalorieSnap to estimate food calories, calculate Body Mass Index (BMI), and determine a suitable daily calorie and macronutrient intake for each user.

---

## 1. Summary of Data Sources & Standards

| Feature | Source / Standard Used | Implementation File |
| :--- | :--- | :--- |
| **Photo Food Recognition & Calorie Estimation** | **Google Gemini Multimodal Vision API** (`gemini-3.8-flash` primary, `gemini-3.5-flash-lite` fallback) + optional on-device **TensorFlow.js** classifier | `Frontend/src/services/visionService.ts` |
| **Local Food Nutrition Lookup** | 1. **Common Campus Foods** (`common_campus_foods.json`)<br>2. **Malaysian Dishes Dataset** (`malaysian_foods.json`)<br>3. **USDA FoodData Central** (`optimized_foods.json` / `.csv`) | `Frontend/src/services/localFoodSearch.ts`<br>`Frontend/public/datasets/` |
| **BMI Calculation & Categories** | **World Health Organization (WHO)** standard BMI formula & adult classification cutoffs | `Frontend/src/context/AppContext.tsx`<br>`Frontend/src/services/bmiTrendAiService.ts` |
| **Suitable Daily Calorie Intake (BMR & TDEE)** | **Mifflin–St Jeor Equation** (1990), **Activity Multipliers**, **Academy of Nutrition and Dietetics** safe clinical floors, and **7,700 kcal/kg** tapered energy-balance model | `Frontend/src/services/nutritionService.ts`<br>`Frontend/src/services/targetService.ts` |
| **Macronutrient Split** | **Adjusted Body Weight (ABW)** protein model (`1.6 g/kg`) + **Atwater factors** (`4 kcal/g` protein, `4 kcal/g` carbs, `9 kcal/g` fat) | `Frontend/src/services/nutritionService.ts`<br>`Frontend/src/services/targetService.ts` |
| **Meal Healthiness Scale (1–10) & AI Advice** | Rule-based nutrition scoring combining macro ratios, calorie density, cooking method, sauces/gravy, recent meal history, and BMI/weight trend | `Frontend/src/services/healthAdviceService.ts` |

---

## 2. How the AI Counts Food Calories & Macros

CalorieSnap uses a **hybrid local-first + multimodal AI pipeline** depending on whether the user scans a photo, selects a food manually, or describes a meal in natural language.

### 2.1 Camera / Gallery Photo Scanning Pipeline

```mermaid
flowchart TD
    A["User snaps photo or picks from gallery"] --> B["Downscale to max 512px JPEG (0.75 quality)"]
    B --> C["Optional user context: description + Portion & Cooking chips"]
    C --> D{"Local TF.js model match?\n(224x224, confidence >= 0.75)"}
    D -- "Yes" --> E["Lookup exact calories & macros\nfrom local Malaysian / USDA datasets"]
    D -- "No / Unavailable" --> F["Google Gemini Vision API\nPrimary: gemini-3.8-flash\nFallback: gemini-3.5-flash-lite"]
    F --> G{"is_food === true?"}
    G -- "No" --> H["Reject photo:\n'No food in this photo'"]
    G -- "Yes" --> I["Structured JSON per item:\nname, portion, cooking_method,\nsauce_or_gravy, kcal, P/C/F"]
    E --> J["Scan Result Screen:\nUser adjusts portion (1/4 to 2x) or edits kcal"]
    I --> J
```

1. **Image Preparation (`ScanScreen.tsx`):**
   - Captured camera frames and gallery photos are resized on an offscreen `<canvas>` to a maximum dimension of **512 px** and compressed to JPEG (`0.75` quality) so uploads remain fast and reliable on mobile networks.
2. **Optional On-Device Local Classifier (`visionService.ts`):**
   - If a TensorFlow.js model is loaded (`/food-model/model.json` and `/food-model/labels.json`), the image is resized to `224 × 224`, normalized to `[-1, 1]`, and classified locally.
   - If top-class confidence is **≥ 0.75** and matches a dish in the local dataset, CalorieSnap retrieves the nutrition values directly from the local datasets (`malaysian_foods.json`, `common_campus_foods.json`, or `optimized_foods.json`).
3. **Multimodal Vision AI (`gemini-3.8-flash` → fallback `gemini-3.5-flash-lite`):**
   - Sends the base64 JPEG plus any user-supplied **description** and **Portion & cooking modifier tags** (`Half rice`, `Less rice`, `Extra rice`, `Less oil / gravy`, `Extra sambal / sauce`, `Deep-fried`, `Steamed / Soup`) to Google's Gemini REST API with `temperature: 0.2` and `responseMimeType: "application/json"`.
   - The prompt instructs the AI to:
     - Reject non-food images (`is_food: false`).
     - Identify every visible food and drink item separately and sum them into `total_calories`.
     - Estimate realistic portions, `cooking_method`, `sauce_or_gravy`, calories (`kcal`), `protein_g`, `carbs_g`, and `fat_g`.
     - Explicitly account for hidden calorie sources such as **cooking oil, coconut milk (`santan`), frying batter, gravies, and sauces**.
     - Use the user's description and tags to refine portion and preparation estimates without inventing food not visible in the photo.
4. **Post-Scan Portion & Manual Calorie Scaling (`ScanResultScreen.tsx`):**
   - CalorieSnap stores the AI's **1x base values** (`baseKcal`, `baseProtein`, `baseCarbs`, `baseFat`).
   - Selecting a portion multiplier (`1/4`, `1/3`, `1/2`, `1x`, `1.5x`, `2x`) recalculates:
     $$\text{Displayed Value} = \text{round}(\text{Base}_{1\times} \times \text{Multiplier})$$
   - If the user directly edits the calorie number, the app updates the base calorie value and scales Protein, Carbs, and Fat proportionally by $\frac{\text{New Calories}}{\text{Previous Calories}}$.

### 2.2 Manual Entry & Natural-Language Meal Description

- **Local Dataset Priority (`localFoodSearch.ts`):** Manual searches check curated **Common Campus Foods**, **Malaysian Dishes**, and **USDA FoodData Central** first for instant, standardized nutrition values.
- **AI Fallback (`estimateFoodNutritionWithAI` & `describeMealWithAI`):** If a dish is not in the local dataset—or if the user types a full sentence (e.g., *"2 roti canai with dhal and a teh tarik kurang manis"*)—Gemini validates that the entry is real food and estimates standard Malaysian 1-serving calories and macros (capped at `5,000 kcal` per single meal entry for safety).

---

## 3. How BMI & BMI Trend Insights Are Calculated

### 3.1 BMI Formula

CalorieSnap uses the standard **World Health Organization (WHO)** Body Mass Index formula (`AppContext.tsx`):

$$\text{BMI} = \frac{\text{Weight (kg)}}{\left(\text{Height (m)}\right)^2}, \quad \text{where } \text{Height (m)} = \frac{\text{Height (cm)}}{100}$$

Values are rounded to **1 decimal place** (`Math.round((weightKg / (heightM * heightM)) * 10) / 10`).

### 3.2 WHO Adult BMI Categories (`bmiTrendAiService.ts`)

| BMI Range ($\text{kg/m}^2$) | Category |
| :--- | :--- |
| `< 18.5` | **Underweight** |
| `18.5 – 24.9` | **Normal** |
| `25.0 – 29.9` | **Overweight** |
| `≥ 30.0` | **Obese** |

### 3.3 BMI Trend Analysis

When a user has logged **at least 2 valid weigh-ins** (`20 kg < weight < 350 kg`) across dates:
- CalorieSnap calculates $\Delta \text{Weight} = \text{Latest Weight} - \text{First Weight}$ (rounded to `0.1 kg`).
- **Direction rules:**
  - `up`: $\Delta \text{Weight} \ge +0.3\text{ kg}$
  - `down`: $\Delta \text{Weight} \le -0.3\text{ kg}$
  - `steady`: $|\Delta \text{Weight}| < 0.3\text{ kg}$
- The app combines the BMI category, trend direction, and target weight to generate contextual coaching guidance alongside an explicit **non-medical AI disclaimer**.

---

## 4. How Suitable Daily Calorie Intake & Macros Are Calculated

CalorieSnap's recommended daily calorie and macro targets (`nutritionService.ts` and `targetService.ts`) follow clinical sports-nutrition standards aligned with the **Mifflin–St Jeor equation** and the **Academy of Nutrition and Dietetics**.

### Step 1: Basal Metabolic Rate (BMR) — Mifflin–St Jeor Equation

BMR estimates the calories your body burns at complete rest:

$$\text{BMR} = (10 \times \text{Weight}_{\text{kg}}) + (6.25 \times \text{Height}_{\text{cm}}) - (5 \times \text{Age}_{\text{years}}) + S$$

Where the sex constant $S$ is:
- **Male:** $S = +5$
- **Female:** $S = -161$
- **Other / Unspecified:** $S = -78$ (midpoint)

### Step 2: Total Daily Energy Expenditure (TDEE)

BMR is multiplied by the user's daily activity factor:

$$\text{TDEE} = \text{BMR} \times \text{Activity Multiplier}$$

| Activity Level | Multiplier | Typical Daily Lifestyle |
| :--- | :---: | :--- |
| `seated` | `1.20` | Mostly desk / sedentary |
| `light` (default) | `1.375` | Light walking / 1–3 light workouts per week |
| `moderate` | `1.55` | Active campus life / 3–5 moderate workouts per week |
| `very` | `1.725` | Hard daily training / physically demanding routine |

### Step 3: Safe, Tapered Weight-Goal Adjustment

Using the standard energy equivalence of **$7,700\text{ kcal} \approx 1\text{ kg}$ of body weight**, CalorieSnap computes a safe daily calorie adjustment ($\Delta$) based on the difference between `targetWeightKg` and `currentWeightKg`:

1. **Maintenance Deadband:** If $|\text{Target} - \text{Current}| < 0.5\text{ kg}$, then $\Delta = 0\text{ kcal}$ (maintenance).
2. **Weight Loss (`target < current`):**
   - Target pace: up to **$0.5\text{ kg/week}$** ($\approx 550\text{ kcal/day}$ deficit).
   - **Taper near goal:** Over the final $2\text{ kg}$, pace tapers smoothly to $\frac{|\text{Remaining kg}|}{4\text{ weeks}}$ so the transition to maintenance is gradual.
   - **Maximum deficit cap:** Never exceeds **$20\%$ of TDEE**.
3. **Weight Gain (`target > current`):**
   - Target pace: up to **$0.25\text{ kg/week}$** ($\approx 275\text{ kcal/day}$ surplus).
   - **Taper near goal:** Over the final $1\text{ kg}$, pace tapers smoothly to $\frac{|\text{Remaining kg}|}{4\text{ weeks}}$.
   - **Maximum surplus cap:** Never exceeds **$15\%$ of TDEE**.

### Step 4: Clinical Safety Floors & Target Validation

To prevent unsafe crash dieting, the recommended target is rounded to the nearest `10 kcal` and enforced against minimum clinical floors:

$$\text{Daily Calorie Target} = \max\left(\text{Floor},\ \text{round}_{10}(\text{TDEE} + \Delta)\right)$$

| Biological Sex | Minimum Safe Floor | Maximum Custom Target |
| :--- | :---: | :---: |
| **Female** | `1,200 kcal/day` | `4,500 kcal/day` |
| **Male** | `1,500 kcal/day` | `4,500 kcal/day` |
| **Other** | `1,350 kcal/day` | `4,500 kcal/day` |

When users customize their targets manually (`targetService.ts`), CalorieSnap also validates:
- Protein: `30–300 g` · Carbs: `50–600 g` · Fat: `20–200 g`
- Macro energy (`protein×4 + carbs×4 + fat×9`) must stay within **±15%** of the calorie target.

### Step 5: Macronutrient Split (Adjusted Body Weight + Atwater Factors)

1. **Adjusted Body Weight (ABW) for Protein:**
   - If the user's BMI is $\le 25$, $\text{ABW} = \text{Actual Weight}$.
   - If the user's BMI is $> 25$, $\text{Ideal Reference Weight} = 25 \times (\text{Height}_{\text{m}})^2$, and:
     $$\text{ABW} = \text{Reference Weight} + 0.25 \times (\text{Actual Weight} - \text{Reference Weight})$$
   - This prevents overestimating protein needs for users at higher BMI levels.
2. **Protein Target:** $1.6\text{ g/kg}$ of ABW, capped at **$35\%$ of daily calories** ($4\text{ kcal/g}$).
3. **Fat Target:** **$25\%$ of daily calories** divided by $9\text{ kcal/g}$.
4. **Carbohydrates Target:** Remaining daily calories divided by $4\text{ kcal/g}$:
   $$\text{Carbs (g)} = \text{round}\left(\frac{\text{Daily kcal} - (4 \times \text{Protein}_g) - (9 \times \text{Fat}_g)}{4}\right)$$

### Worked Example

> **Profile:** Female, age `21`, height `162 cm`, weight `60 kg`, target weight `55 kg`, activity `light` (`1.375`)
> 1. **BMI:** $60 / 1.62^2 = \mathbf{22.9}$ (**Normal**)
> 2. **BMR:** $(10 \times 60) + (6.25 \times 162) - (5 \times 21) - 161 = \mathbf{1,347\text{ kcal}}$
> 3. **TDEE:** $1,347 \times 1.375 = \mathbf{1,852\text{ kcal}}$
> 4. **Goal Deficit:** Losing `5 kg` → `0.5 kg/wk` = `-550 kcal/day`, capped at $20\% \times 1,852 = \mathbf{-370\text{ kcal/day}}$
> 5. **Suitable Calorie Intake:** $\text{round}_{10}(1,852 - 370) = \mathbf{1,480\text{ kcal/day}}$ (safely above the `1,200 kcal` floor)
> 6. **Macros:**
>    - **Protein:** $\min(60 \times 1.6,\ (1,480 \times 0.35)/4) = \mathbf{96\text{ g}}$ (`384 kcal`)
>    - **Fat:** $(1,480 \times 0.25)/9 = \mathbf{41\text{ g}}$ (`369 kcal`)
>    - **Carbs:** $(1,480 - 384 - 369)/4 = \mathbf{182\text{ g}}$ (`727 kcal`)

---

## 5. Meal Healthiness Score (1–10) & Personalized AI Advice

For every scanned or logged meal, `healthAdviceService.ts` computes an interpretable **1–10 Healthiness Scale** starting from a neutral baseline of **`6.5`**:

| Factor | Score Adjustment |
| :--- | :---: |
| Oily / deep-fried / coconut milk / rich gravy keywords (from meal name, cooking method, or sauce/gravy) | `-2.2` |
| Very high fat load (`fat ≥ 32 g` or `≥ 48%` of calories from fat, excluding healthy-fat foods like salmon/tuna/avocado/nuts) | `-2.0` |
| High fat load (`fat ≥ 22 g` or `≥ 40%` of calories from fat) | `-1.1` |
| Sugary drink / dessert keywords (e.g., bubble tea, teh tarik, soda) | `-2.0` |
| Very high meal calories (`≥ 900 kcal` / `720–899 kcal`) | `-1.8` / `-1.0` |
| Light, balanced calorie range (`≤ 520 kcal`, not oily/sugary) | `+0.6` |
| Healthy food / cooking keywords (e.g., steamed, boiled, grilled, fish, salad, oats, tofu) | `+1.6` |
| High protein density (`≥ 25 g` or `≥ 25%` of kcal from protein; moderate `≥ 15 g` or `≥ 18%`) | `+1.0` / `+0.5` |

The final clamped score (`1–10`) is then combined with the user's **recent logged meals** (last 14 meals), **weight trend**, **target weight**, and **BMI** to give specific point-form guidance (e.g., warning when repeated oily meals coincide with rising weight above target, or encouraging an occasional balanced cheat meal when recent eating habits have been consistently healthy).

---

## 6. Scientific & Technical References

1. **Mifflin, M. D., St Jeor, S. T., et al. (1990).** *A new predictive equation for resting energy expenditure in healthy individuals.* American Journal of Clinical Nutrition, 51(2), 241–247.
2. **World Health Organization (WHO).** *Body Mass Index (BMI) adult classification standards.*
3. **Academy of Nutrition and Dietetics.** *Clinical energy floor guidelines (`1,200 kcal` female / `1,500 kcal` male) and protein targets (`1.6 g/kg` Adjusted Body Weight).*
4. **USDA FoodData Central.** *Standard reference food & nutrient composition dataset* (`Frontend/public/datasets/optimized_foods.json`).
5. **Malaysian & Campus Food Composition Dataset.** *Curated local dish energy & macronutrient reference* (`Frontend/public/datasets/malaysian_foods.json`, `common_campus_foods.json`).
6. **Atwater General Factor System.** *Metabolizable energy conversion factors (`4 kcal/g` protein, `4 kcal/g` carbohydrates, `9 kcal/g` fat).*
7. **Google Gemini API (`v1beta`).** *Multimodal food image recognition & structured JSON nutrition estimation (`gemini-3.8-flash` / `gemini-3.5-flash-lite`).*
