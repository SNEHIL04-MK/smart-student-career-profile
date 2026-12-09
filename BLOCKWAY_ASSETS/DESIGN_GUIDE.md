# BLOCKWAY — Design & Art Direction Guide
**Developer**: SKAIT GAMES  
**Project**: BLOCKWAY (Premium 3D Mobile Puzzle Game)  
**Document**: Visual Design System & Technical Art Specifications  
**Status**: Approved Reference Standards  

---

## 1. Executive Overview & Brand Identity

**BLOCKWAY** is a premium, minimalist 3D mobile puzzle game developed by **SKAIT GAMES**. The core player experience is built around tactile, satisfying 3D arrow-block removal in a clean, modern aesthetic. 

The visual identity combines:
- **Architectural Minimalism**: Clean planes, subtle bevels, and uncluttered viewports.
- **Tactile Materiality**: Soft-matte finishes, realistic diffuse contact shadows, and absence of hyper-glossy or "candy/toy" textures.
- **Immediate Engagement**: Zero friction to enter gameplay.

---

## 2. Core Game Rules & Flow Architecture

### 2.1 Instant-Action Startup Flow
1. **No Login or Signup**: Players are never interrupted by account creation screens, social logins, or permission gates.
2. **No Traditional Home Screen**: There is no static main menu, play button screen, or intermediate lobby.
3. **Animated Splash Loading**: On app launch, the **SKAIT GAMES** logo animation displays for **2–3 seconds** while core engine systems and initial 3D level assets load in the background.
4. **Direct Gameplay Transition**: As soon as loading finishes, the camera transitions immediately into the active 3D puzzle level (e.g., "LEVEL 1").

### 2.2 Gameplay Mechanics & Constraints
- **Directional Arrow Blocks**: Every block within the puzzle structure displays a directional arrow on its faces indicating its single locked escape trajectory.
- **Unobstructed Exit Path**: When a player taps or swipes a block, it slides along its arrow direction **only if its exit path is 100% clear** of other blocks. If blocked by a neighboring cube, it vibrates/wiggles with tactile haptic feedback and remains in place.
- **Monochromatic Level Rule**: **Every single block in one level must share the exact same color.** Levels are defined by their unified single-color palette (e.g., Level 1 is all Cobalt Blue; subsequent levels may feature Emerald Green, Crimson Red, or Amber, but colors are never mixed within a single level's puzzle structure).

---

## 3. Reference Image Visual Analysis

This design guide is derived directly from the three approved concept reference assets located in `BLOCKWAY_ASSETS/`:

| Asset File | Reference Image | Key Inspected Characteristics |
| :--- | :--- | :--- |
| `MVP_DESIGN/BLOCKWAY_MVP.png` | Main Portrait Gameplay Screen | Studio Day Mode backdrop, centered 3D arrow cube cluster, top HUD (Level, Coins, Gift meter), bottom tactile Undo/Hint buttons, bottom banner ad integration. |
| `BLOCK_DESIGN/BLOCKWAY_SINGLE_BLOCK.png` | Isolated 3D Cube Asset | Elevated 3/4 isometric projection, precise cube geometry with 8–10% fillet bevel radius, smooth matte cobalt blue material, crisp white forward arrow, realistic contact shadow. |
| `GIFT_DESIGN/BLOCKWAY_GIFT_BOX.png` | Mystery Reward Gift Asset | Front 3/4 perspective, brushed satin gold metal finish, fitted lid with under-lip ambient glow, dual-loop satin gold ribbon bow, ambient floating golden sparkle particles. |

---

## 4. Main Game UI Layout

The interface is tailored strictly for portrait mobile orientation (9:16 / 19.5:9 aspect ratios) with deliberate hierarchy that keeps 75%+ of the screen dedicated to the 3D playfield.

```
┌──────────────────────────────────────────────┐
│  [⚙] [⏸]         LEVEL 1        [(🪙) 1,250] │  <- Top Navigation & Currency
│                                 [🎁 75% ──]  │  <- Gift Milestone Progress
│                                              │
│                                              │
│               ▲    ▲                         │
│             ▲ [Cube Cluster] ►               │
│            ◄  [3D Puzzle]   ▼                │
│                 ▼    ◄                       │
│                                              │
│                                              │
│             ( ↶ )         ( 💡 )             │  <- Primary Actions: Undo & Hint
│             Undo          Hint               │
│ ──────────────────────────────────────────── │
│              [ ADS BY GOOGLE ]               │  <- Unobtrusive Bottom Banner
└──────────────────────────────────────────────┘
```

### 4.1 Top Header HUD
- **Left Controls**:
  - **Settings Button** (`⚙`): Squircle shape (44×44dp), clean white/translucent background, subtle drop shadow, dark charcoal glyph (`#334155`).
  - **Pause Button** (`⏸`): Symmetrical 44×44dp squircle adjacent to settings; pauses session timer, audio, and displays pause overlay.
- **Center Header**:
  - **Level Display**: Bold uppercase typography (e.g., `LEVEL 1`) centered horizontally. Color: `#1E293B` (Day Mode) / `#F8FAFC` (Night Mode). High readability.
- **Right Header**:
  - **Coin Pill Badge**: Capsule container with white background, subtle border, gold coin glyph (`$`), and bold numerical balance (e.g., `1,250`).
- **Sub-Header Right**:
  - **Gift Progress Pill**: Positioned directly beneath the coin container. Features a 3D mini gold gift box icon, a smooth progress bar with an amber-orange gradient fill (`#F59E0B` to `#FB923C`), and percentage text (`75%`).

### 4.2 Central 3D Puzzle Viewport
- **Framing**: The interlocking 3D block structure floats precisely in the center of the viewport.
- **Interaction**: Full 360-degree orbital rotation via single-finger swipe on empty space; pinch-to-zoom with constrained min/max clamps.
- **Lighting & Grounding**: Soft diffuse directional lighting casts a natural contact shadow on the invisible floor plane directly below the lowest block, grounding the puzzle in 3D space.

### 4.3 Bottom Action Controls
- **Undo Button** (`↶`):
  - Shape: Large circular tactile button (~68dp diameter).
  - Elevation: Raised double concentric ring border with drop shadow.
  - Color Palette: Gradient Cyan/Teal (`#0EA5E9` to `#14B8A6`).
  - Icon: Thick, crisp white curved counter-clockwise arrow.
- **Hint Button** (`💡`):
  - Shape: Large circular tactile button (~68dp diameter) positioned alongside Undo.
  - Elevation: Raised double concentric ring border with drop shadow.
  - Color Palette: Gradient Vibrant Amber/Orange (`#F97316` to `#FB923C`).
  - Icon: Crisp white illuminated lightbulb with radial filament rays.

### 4.4 Bottom Banner Ad Container
- **Placement**: Fixed to bottom safe area boundary.
- **Dimensions**: Standard mobile adaptive banner format (320×50dp or 360×50dp).
- **Styling**: Clean light background with subtle top separator border; clearly demarcated, unobtrusive, avoiding any interference with touch controls.

---

## 5. 3D Block Design & Materials

The block is the fundamental unit of gameplay and visual identity.

### 5.1 Geometry & Form
- **Shape**: Equilateral cube ($1.0 \times 1.0 \times 1.0$ normalized units).
- **Edge Beveling**: Uniform chamfer/fillet radius equal to **8% to 10%** of edge width. Hard sharp edges are prohibited to avoid looking low-poly or clinical; overly round edges are prohibited to maintain clean cubic stacking.
- **Face Recess**: Arrows are either flush screen-printed or shallowly recessed/embossed (0.5% face depth) with subtle ambient occlusion.

### 5.2 Material Properties (PBR / Mobile Shader)
- **Shader Model**: Standard PBR Surface Shader (Roughness/Metallic workflow).
- **Surface Quality**: Ultra-smooth satin matte finish.
- **Roughness**: `0.38 – 0.45` (diffuse highlight roll-off without mirror glints).
- **Metallic**: `0.0` (pure dielectric insulator).
- **Specular**: `0.20 – 0.25` (subtle light bounce).
- **Subsurface Scattering (Optional / High Tier)**: Very faint subsurface softness to convey tactile, premium composite material.
- **Prohibited Aesthetics**: No high-gloss plastic, no jelly/translucent candy, no cartoon wood/stone grunge.

### 5.3 Color Palette Standards
- **Level 1 Reference Color**: **Solid Cobalt / Royal Blue**
  - Base Albedo: `#2563EB`
  - Lit Face (Key Light): `#3B82F6` / `#60A5FA`
  - Shadow Face: `#1D4ED8`
  - Ambient Occlusion: `#1E3A8A`
- **Monochromatic Rule Across Levels**:
  - Levels use unified single palettes:
    - Level 1: Cobalt Blue (`#2563EB`)
    - Level 2: Emerald Green (`#059669`)
    - Level 3: Amber Coral (`#EA580C`)
    - Level 4: Royal Amethyst (`#7C3AED`)
    - Level 5: Teal Slate (`#0D9488`)
  - **Never mix block colors within one level's structure.**

---

## 6. Directional Arrow Appearance

Every block carries an unmistakable directional arrow determining its escape trajectory.

- **Placement**: Prominently displayed on visible faces indicating the block's movement axis.
- **Form & Anatomy**:
  - Equilateral arrowhead triangle with crisp tip.
  - Rectangular stem centered at base.
  - Total arrow length spans **55% – 60%** of the block face diameter, ensuring effortless readability even when zoomed out.
- **Color**: Solid Pure White (`#FFFFFF`).
- **Contrast**: Maintains a minimum contrast ratio of 4.5:1 against the block's base albedo.
- **Motion Indication**: When tapped with a valid path, the arrow flashes briefly (`#FFFFFF` with bloom) as the block launches along that trajectory.

---

## 7. Mystery Gift Box Design

The Gift Box serves as the secondary progression reward and visual celebration asset.

### 7.1 Geometry & Construction
- **Box Structure**: Rectangular/cubic chest with a distinct overlapping lid rim.
- **Ribbon & Bow**:
  - Two perpendicular metallic bands crossing the center of each face.
  - Sculpted dual-loop ribbon bow with central knot on top face.
  - Graceful soft curves on ribbon loops.

### 7.2 Material & Lighting
- **Material**: Brushed satin gold metal.
  - Base Albedo: `#D4AF37` / `#EAB308`
  - Metallic: `0.85 – 0.92`
  - Roughness: `0.25 – 0.35` (anisotropic brushed sheen)
- **Interior Radiance / Seam Glow**: Warm golden emission (`#FFD700`, Intensity 1.8) radiating outward from the seam between box and lid.
- **Particle System**: Soft floating golden sparkle orbs and bokeh dust (`#FDE047`) drifting gently upward around the box.
- **Usage**:
  - Mini 2D/3D render inside the Top HUD Gift Progress bar.
  - Fullscreen 3D celebration modal when progress reaches 100%.

---

## 8. Environments: Day Mode vs. Night Mode

### 8.1 Day Mode (Primary Reference — `BLOCKWAY_MVP.png`)
- **Background Fill**: Smooth vertical radial gradient from `#F8FAFC` (top) to `#E2E8F0` / `#CBD5E1` (bottom).
- **Environment Lighting**:
  - Key Light: Warm directional light (Angle: 45° elevation, 30° azimuth; Color: `#FFFFFF`, Intensity: 1.1).
  - Fill Light: Soft cool ambient light (`#E0E7FF`, Intensity: 0.45).
  - Floor Plane: Shadow-catcher plane receiving soft contact shadows with Gaussian blur radius.
- **Mood**: Fresh, clean, focused, daytime architectural studio.

### 8.2 Night Mode Specification (Dark Theme Companion)
- **Background Fill**: Deep muted slate-navy gradient from `#0F172A` (top) to `#1E293B` (bottom).
- **Environment Lighting**:
  - Key Light: Directional moonlight (`#93C5FD`, Intensity: 0.95).
  - Fill Light: Low-level ambient fill (`#1E293B`, Intensity: 0.3).
  - Rim Light: Faint cyan edge accent (`#38BDF8`, Intensity: 0.25) to outline block silhouettes against the dark backdrop.
- **UI Adjustments**: Top HUD containers switch to dark slate (`#1E293B` / `#334155`) with white text (`#F8FAFC`). Buttons retain their vibrant teal and orange identities.
- **Mood**: Sleek, immersive, reduced eye strain, premium OLED depth.

---

## 9. Typography, Spacing & Elevation

### 9.1 Font Family & Hierarchy
- **Typeface**: Modern geometric sans-serif (Recommended: **Inter**, **Outfit**, or **SF Pro Display**).

| Element | Weight | Size (sp/pt) | Color (Day) | Color (Night) |
| :--- | :--- | :--- | :--- | :--- |
| **Level Title** (`LEVEL 1`) | Bold (700) | 24 | `#1E293B` | `#F8FAFC` |
| **Coin Counter** (`1,250`) | Semi-Bold (600) | 16 | `#1E293B` | `#F8FAFC` |
| **Gift Progress** (`75%`) | Bold (700) | 12 | `#FFFFFF` | `#FFFFFF` |
| **Button Labels** (`Undo`, `Hint`) | Medium (500) | 13 | `#475569` | `#94A3B8` |

### 9.2 Spacing & Padding Metrics
- **Screen Edge Margin**: 16dp horizontal safe-area padding.
- **Status Bar / Notch Safe Area**: Minimum 24dp top clearance before HUD row.
- **HUD Row Height**: 56dp.
- **Bottom Controls Margin**: 24dp clearance above the banner ad container.
- **Action Button Diameter**: 64dp–68dp with 28dp inter-button spacing.

---

## 10. Implementation Verification Checklist

- [x] All 3 reference image assets inspected (`BLOCKWAY_MVP.png`, `BLOCKWAY_SINGLE_BLOCK.png`, `BLOCKWAY_GIFT_BOX.png`).
- [x] Monochromatic single-color-per-level rule documented.
- [x] Clear-exit-path puzzle mechanic documented.
- [x] Direct-start game flow (no login/signup/home screen, 2–3s SKAIT GAMES splash) documented.
- [x] Day Mode and Night Mode lighting/color schemes specified.
- [x] Button styles, typography, and spacing metrics formalized.
- [x] No code or asset deletion performed.
