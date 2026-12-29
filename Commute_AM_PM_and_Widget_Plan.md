# AM/PM Commute Legs, App Shortcuts, and Home-Screen Widget — Plan

## Implementation status (Android)

Phases 1–3 are implemented for Android. iOS (Quick Actions and a WidgetKit
widget) is deferred. Differences from the plan below:

- `react-native-android-widget` is pinned to 0.22.1, because 0.23.0 and 0.24.0
  were days old at implementation time.
- Incoming links use React Native's built-in `Linking`, not `expo-linking`.
- The widget library throws on import when its native module is missing, so
  it is loaded lazily behind `src/widget/widgetModule.ts`. An old development
  build therefore runs the new JavaScript without the widget instead of
  crashing.
- Shortcuts use the launcher icon (`ic_launcher`) and are titled
  "AM → <stop>" so they stay readable when the launcher truncates them.
- No widget preview image yet; the widget picker shows the app icon.

## 1. Requirement

1. **AM/PM legs.** A saved commute shows an **AM** leg and a **PM** leg instead
   of two unlabeled direction buttons. The user can edit the From and To of
   each leg.
2. **One-tap start from outside the app.** After setting up the commute once,
   the user can start the right leg without going through the app's screens:
   - by long-pressing the app icon, and
   - from a home-screen widget.

## 2. Current state

- A two-way saved route stores `origin` and `destination`. The Saved stops card
  shows "A → B" and "B → A", and highlights the leg whose start point is
  nearest the user.
- A saved route cannot be edited, only deleted.
- The app has the `wakestop://` scheme (`app.config.ts`) but does not handle
  any incoming links.
- Native code is generated from `app.config.ts` (`/android` is gitignored), and
  builds use `expo-dev-client` and EAS. New native features are added with
  config plugins and require a new development build.
- `introComplete` is not persisted, so every cold start plays the intro
  animation (`App.tsx`). A launch from a widget or shortcut must skip it.

## 3. Opinion

### 3.1 AM/PM legs: yes, with two adjustments

Labeling the legs AM and PM is clearer than two arrows. It matches how people
think about a commute, and it gives the widget and shortcuts natural names
("Start AM trip").

**Adjustment 1: PM is the reverse of AM by default.** Most commutes go A → B
in the morning and B → A in the evening. The editor should fill in the PM leg
automatically, with an "Evening trip is the reverse" switch. Turning the switch
off lets the user set PM From/To independently, for example to get off at a
different stop on the way home. This keeps setup to two fields for most people
while still allowing the full flexibility asked for.

**Adjustment 2: time is a hint, not a rule.** Highlight the AM leg before
12:00 and the PM leg after. If the user's location clearly matches the other
leg's start point, highlight that leg instead. This keeps late starts, night
shifts, and half days working. Time never arms or blocks an alarm; it only
chooses which button is highlighted.

### 3.2 Long-press and widget: build app shortcuts first, then the widget

Long-pressing an app icon on Android shows **app shortcuts**. Widgets are added
separately (long-press the home screen → Widgets, or via the "Widgets" entry
some launchers show on the icon menu). Both are worth having, and they solve
the same problem at very different costs:

| | App shortcuts | Home-screen widget |
| --- | --- | --- |
| How the user gets it | Long-press the WakeStop icon | Add from the launcher's widget picker |
| What it shows | "AM · Guru Nanak College → Jeyachandran", "PM · …" | Commute card with AM/PM buttons, highlighted leg, trip status |
| One-tap icon on the home screen | Yes: drag a shortcut out of the menu to pin it | Yes |
| iOS | Yes (Quick Actions) | Needs a separate Swift WidgetKit extension; deferred |
| Effort | Small: one library, about 1 day | Medium: one library, widget UI, update wiring, about 3–5 days |

**Recommendation:** ship shortcuts first, since they already deliver "long-press
the icon and start the trip", then add the widget.

### 3.3 The widget should open the app to start the trip

A widget tap can either run code in the background without showing the app,
or open the app with a deep link. For an alarm app, **open the app**:

- If location or notification permission was revoked, or background location
  was downgraded, a background start fails silently and the user misses the
  stop. When the app is open, the existing permission prompts and warnings in
  `handleStart` still work.
- Android restricts starting location foreground services from the
  background. Widget taps are an allowed exception, but OEM battery managers
  (Xiaomi, Realme, Oppo, Vivo) often break it.
- The user sees the active-trip screen, with WAITING or ARMED, for a second and
  knows the trip really started. They can then lock the phone.

A background start without opening the app can come later as an opt-in, used
only when every permission is already granted.

## 4. Design

### 4.1 Data model

Add AM/PM legs to `SavedRoute` without breaking stored data:

```ts
export type CommuteLeg = {
  from: Destination;
  to: Destination;
};

export type SavedRoute = {
  id: string;
  label: string;
  origin?: Destination;          // existing two-way field
  destination: Destination;      // existing
  radiusMeters: number;
  createdAt: number;
  legs?: {                       // new: AM/PM legs
    am: CommuteLeg;
    pm: CommuteLeg;
    pmIsReverse: boolean;
  };
  favorite?: boolean;            // new: shown on widget and shortcuts
};
```

- `getCommuteLegs(route)` returns the legs. A route that has `origin` but no
  `legs` (saved by the current version) is read as
  AM = origin → destination, PM = destination → origin. No storage migration
  is needed.
- When saving, keep `origin = am.from` and `destination = am.to` so older code
  paths and duplicate detection keep working.
- One radius per commute, as today.

### 4.2 Leg highlighting

`pickCurrentLeg(legs, radiusMeters, now, currentLocation)`, in
`src/utils/commute.ts`:

1. If the location is known and clearly near one leg's From (the same rule as
   earlier direction suggestion: within max(2 km, 3 × radius) and less than half the
   distance to the other endpoint), return that leg.
2. Otherwise, return `'am'` before 12:00 local time and `'pm'` after.

The Saved stops card, shortcuts, and widget all use this one function, so they
always agree.

### 4.3 Saved stops card

```
Guru Nanak College ↔ Jeyachandran Textiles          ✎   ×
Alarm at 500 m
┌──────────────────────────────────────────────────────┐
│ AM  Guru Nanak College → Jeyachandran Tex…  Start → │  ← highlighted
│     Now                                               │
└──────────────────────────────────────────────────────┘
┌──────────────────────────────────────────────────────┐
│ PM  Jeyachandran Textiles → Guru Nanak Co…  Start → │
└──────────────────────────────────────────────────────┘
```

- AM and PM badges replace the plain arrows.
- The highlighted leg shows "Now", or "Suggested · you're near X" when location
  decided it.
- A new ✎ (edit) button opens the commute editor.
- The ★ favorite toggle lives in the editor.

### 4.4 Commute editor

A new full-screen modal, `src/components/CommuteEditor.tsx`:

- **Name** (optional; defaults to "From ↔ To").
- **AM trip:** From, To. Both reuse `DestinationSearch`, which already accepts
  place search, typed lat/lng, current location, and the map.
- **Evening trip is the reverse** switch, on by default.
  - On: PM is shown read-only as "To → From".
  - Off: PM From and PM To become editable fields.
- **Alarm distance:** `RadiusSelector`.
- **Show on widget and shortcuts** (favorite).
- Validation: each leg's From and To must be farther apart than
  `alarmRearmDistanceMeters(radius)`, the same rule as today.
- Opened from ✎ on a card, and from a new "＋ New commute" button on Saved
  stops.
- The existing Home flow (destination + optional starting point → Save) keeps
  working and creates a commute with PM as the reverse.

The map picker gains targets for each field (`am-from`, `am-to`, `pm-from`,
`pm-to`), extending the existing `MapPickerTarget`.

### 4.5 Launch actions (shared by shortcuts and widget)

One deep-link format starts a leg:

```
wakestop://start?route=<routeId>&leg=am|pm
```

- Pure parser: `parseLaunchAction(url): { routeId, leg } | null` in
  `src/utils/launchAction.ts`.
- `App.tsx` reads `Linking.getInitialURL()` on cold start and listens with
  `Linking.addEventListener('url')` while running (from `expo-linking`).
- Handling:
  1. Skip the intro animation for action launches.
  2. Route not found (deleted): show a notice ("That commute was removed") and
     stay on Saved stops.
  3. No active trip: call `handleStart(leg.to, radius, leg.from)`. The existing
     permission checks and wrong-leg alert apply unchanged.
  4. The same leg is already active: just show the active-trip screen.
  5. A different trip is active: ask "Stop the trip to X and start Y?" Never
     replace a running trip silently.
- A launch action never starts tracking without a tap; the tap on the
  shortcut or widget is the explicit user action
  (`Public_Use_Feature_Roadmap.md:177`).

### 4.6 App shortcuts

Library: `expo-quick-actions` (Android app shortcuts and iOS Quick Actions,
with an Expo config plugin).

- Dynamic shortcuts, refreshed whenever routes change and when the app comes
  to the foreground:
  - For the favorite commute, or the first commute if none is starred:
    "AM · Guru Nanak College → Jeyachandran" and "PM · Jeyachandran →
    Guru Nanak College".
  - The leg returned by `pickCurrentLeg` goes first in the list.
  - At most 4 shortcuts (Android launchers show about 4): up to two
    commutes × AM/PM.
- Each shortcut's action carries the deep link from 4.5.
- Android users can drag a shortcut onto the home screen to get a one-tap
  "AM trip" icon.

### 4.7 Android home-screen widget

Library: `react-native-android-widget` (widgets written in JSX, Expo config
plugin, headless task handler).

**Widget: "WakeStop commute", resizable, default 4 × 2**

| State | Content |
| --- | --- |
| No commute saved | "Set up a commute in WakeStop" → opens Saved stops |
| Idle | Commute name; AM and PM buttons with the current leg highlighted |
| Trip active | "Armed · rings near Jeyachandran" or "Waiting to leave…"; an **Open** button |
| Ringing | "Alarm ringing" → opens the alarm screen |

- Button taps use `OPEN_URI` with the deep link from 4.5.
- The widget shows the favorite commute (v1). Choosing a commute per widget
  instance is a later phase.
- **Data:** the widget task handler reads saved routes and the active trip from
  AsyncStorage. It runs in the app's JS bundle, headless.
- **Updates:** call `requestWidgetUpdate` when:
  - routes are saved, edited, or removed;
  - a trip starts or stops;
  - in `tripProcessor`, when `status` or `alarmArmed` changes. Never on every
    GPS fix, to save battery.
  - The widget redraws on a 30-minute schedule (the Android minimum) so the AM
    → PM highlight switches during the day.
- Live distance is **not** shown on the widget in v1. Frequent widget updates
  cost battery, and the persistent notification already shows distance.

### 4.8 iOS

iOS gets Quick Actions through `expo-quick-actions` in Phase 2. A WidgetKit
widget needs a Swift extension (for example through `expo-apple-targets`) and is
deferred.

## 5. Implementation plan

### Phase 1 — AM/PM legs and editor (JavaScript only; no new build)

- `src/types.ts`: `CommuteLeg`, `SavedRoute.legs`, `SavedRoute.favorite`.
- `src/utils/commute.ts`: `getCommuteLegs`, `pickCurrentLeg`,
  `buildCommuteRoute`, `featuredCommutes`.
- `src/services/storage.ts`: `updateSavedRoute`; duplicate detection compares
  legs.
- `src/components/CommuteEditor.tsx`: the new editor modal.
- `App.tsx`:
  - The AM/PM card replaces `TwoWayRouteCard`, adding edit and the "Now" badge.
  - Add "＋ New commute" on Saved stops.
  - Extend the map picker targets.
  - `handleSave` writes `legs` with `pmIsReverse: true`.
- Tests: `tests/commute.test.mjs` for `getCommuteLegs` (legacy and new
  routes) and `pickCurrentLeg` (morning, evening, location override, unknown
  location, custom PM leg).

### Phase 2 — Launch actions and app shortcuts (needs a new dev build)

- Add `expo-linking` (if not already a direct dependency) and
  `expo-quick-actions`, pinned to versions compatible with Expo SDK 57.
- Add the `expo-quick-actions` plugin in `app.config.ts`.
- `src/utils/launchAction.ts`: `buildLaunchUrl` and `parseLaunchAction`.
- `src/services/shortcuts.ts`: `refreshShortcuts(routes, now, location)`.
- `App.tsx`:
  - Handle the initial URL, URL events, and quick-action events.
  - Skip the intro for action launches.
  - Add the active-trip conflict prompt.
- Tests: `tests/launchAction.test.mjs` for valid links, unknown leg, missing
  route ID, and malformed URLs.
- Build: `eas build --profile development --platform android`.

### Phase 3 — Android widget (needs a new dev build)

- Add `react-native-android-widget` and its plugin in `app.config.ts` (widget
  name, description, 4 × 2 size, 30-minute update period, preview image).
- `src/widget/CommuteWidget.tsx`: the widget UI for each state in 4.7, using
  theme colors.
- `src/widget/widgetTaskHandler.ts`: render the widget from AsyncStorage on
  `WIDGET_ADDED`, `WIDGET_UPDATE`, and `WIDGET_RESIZED`.
- `index.ts`: `registerWidgetTaskHandler`.
- `src/services/widget.ts`: `refreshWidget()` wrapping `requestWidgetUpdate`.
  Call it from storage writes, `startTrip`, `stopTrip`, `snoozeTrip`, and
  `tripProcessor` on status changes.
- Assets: a widget preview image.

### Phase 4 — Later, optional

- Choosing a commute per widget instance (widget configuration screen).
- An opt-in background start from the widget when all permissions are granted,
  falling back to opening the app.
- An iOS WidgetKit widget.

## 6. Manual verification

- Create a commute in the editor with PM as the reverse. The card shows AM/PM
  and the correct "Now" leg in the morning and in the evening.
- Turn off "Evening trip is the reverse" and set a different PM stop. The PM
  button starts a trip to that stop.
- Long-press the WakeStop icon: AM and PM shortcuts appear, with the current
  leg first. Tapping one opens the app straight to the armed trip, with no
  intro.
- Drag a shortcut to the home screen and start a trip from that icon.
- Add the widget. It shows the favorite commute. AM/PM taps start the right
  leg. While a trip is active, the widget shows Armed or Waiting. After Stop,
  it returns to idle.
- Revoke location permission, then tap the widget. The app opens and shows the
  permission prompt; there is no silent failure.
- Tap a widget for a deleted commute: a notice appears and no trip starts.
- Tap the PM widget button while the AM trip is active: the conflict prompt
  appears.
- Test on at least one OEM device with aggressive battery management (Xiaomi,
  Realme, Oppo, or Vivo).

## 7. Decisions to confirm

| Question | Recommendation |
| --- | --- |
| PM leg default | Reverse of AM, with a switch to edit separately. |
| AM/PM switch-over time | 12:00, with location overriding. A user setting can come later if needed. |
| Widget start behaviour | Open the app and start (v1). Background start later, opt-in. |
| Which commute the widget shows | The favorite (★) commute in v1; choice per widget later. |
| Order | Phase 1 → shortcuts → widget. |
