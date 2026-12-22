# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

**It's a My Money!** — A cross-platform personal finance app for iOS and Android.
Built with Expo (managed workflow), TypeScript, expo-router, and SQLite for fully local, offline-first data storage.

## Rules

- **Never commit without explicit permission.** Do not run `git commit` unless the user explicitly asks to commit.
- **Always install Expo-compatible package versions.** Run `npx expo install --check` after adding any Expo-related dependency. The project uses Expo SDK 54 — packages from SDK 55+ will cause native build failures. Use `npx expo install <package>` instead of `pnpm add` for Expo packages to get the correct version automatically.
- **Keep backup/restore in sync with the schema.** Any new SQLite table, new column on an existing table, or new user-preference settings key must be added to the JSON backup round-trip. See the [Backup/Restore contract](#backuprestore-contract) for the exact files to touch and the checklist.

## Code Principles

### Deduplication and Reusability

**This is the most important principle in this codebase.** Before writing any new code, check if the same logic or UI already exists. If two or more components share the same behavior, extract it into a shared module.

- **Shared UI components** go in `shared/components/` (e.g., `DatePickerField`, `AccountIcon`, `PeriodSelector`).
- **Shared styles** go in `constants/sheetStyles.ts` — do not duplicate any style that already exists there.
- **Shared types** go in `types/index.ts`.
- **Shared store logic** goes in `shared/store/`.

When adding a feature, always ask: "Does another component already do something similar?" If yes, extract the common part first, then use it in both places. Three similar lines duplicated across files is a signal to extract, not to copy-paste.

### Keep Code Simple

- Prefer flat, readable code over clever abstractions.
- Inline styles only for dynamic values (accentColor, isDark). Static styles go in `StyleSheet.create`.
- Avoid deeply nested ternaries — extract into small helper components or early returns.
- Name things clearly. If a function name needs a comment to explain it, rename the function.

### Dates

**No hand-written date logic.** Every step, count, period boundary, parse and format goes through **date-fns**. Hand-rolled date code is where this app's date bugs came from: `setMonth` on Oct 31 asked for Sep 31, which rolled over to Oct 1, so the period arrows skipped a month; recurring items set for the 31st drifted to the 28th; `toISOString().split('T')[0]` gave the UTC day, not the local one.

- **Storage format is unchanged:** calendar days are `'YYYY-MM-DD'` strings and months are `'YYYY-MM'`, in SQLite, the stores and backups. Timestamps stay `new Date().toISOString()`.
- **`shared/dates.ts` is the boundary.** `parseDay` / `toDay` (and `parseMonth` / `toMonth`) convert between those strings and `Date`. In between, use date-fns: `addMonths`, `differenceInCalendarDays`, `startOfMonth`, `format`, and so on. `todayString`, `addDays`, `previousDay`, `daysBetween`, `shiftMonth` and `monthKeyOf` cover the common string-to-string cases.
- **What stays as strings:** comparing (`t.date < start`) and grouping by `monthKeyOf(t.date)`. The format sorts chronologically, and parsing every row in a hot loop gains nothing.
- **Enforced by lint:** `.eslintrc.js` rejects the `Date` getters and setters (`getMonth`, `setDate`, `getFullYear`, …) and `toLocaleDateString`. date-fns `format` uses its own English locale data, so labels match on Hermes Android and iOS.

## Commands

```bash
# Install dependencies
pnpm install

# Start Expo dev server
pnpm start

# Run on iOS simulator
pnpm ios

# Run on Android emulator/device
pnpm android

# Run tests
pnpm test

# Run a single test file
pnpm test -- path/to/file.test.ts

# Lint
pnpm lint

# Type-check
pnpm typecheck

# Run the E2E flows on the connected Android emulators (wipes the app's data there)
pnpm e2e path/to/app-release.apk
```

## Testing

### Stack
- **Jest** with `ts-jest` preset — configured in `jest.config.js`
- Tests are **co-located** with their source files, named `*.test.ts` (e.g., `features/accounts/useAccountsStore.test.ts`)
- Mock for `expo-sqlite` in `__mocks__/expo-sqlite.ts` (auto-discovered by Jest)

### Strategy
- **BDD / Given-When-Then**: Every test follows scenario-based structure. Each `it()` block reads like a user story.
- **Pure logic first**: Test utility functions (`formatAmount`, `getColors`, `isValidExport`) and Zustand store reducers directly — these are the easiest to test and the most valuable to protect.
- **DB hooks via mock**: Verify that the correct SQL statements and parameters are sent to SQLite, without running a real database. The mock in `__mocks__/expo-sqlite.ts` captures all calls.
- **No component rendering tests**: We test logic and data, not UI. No React test renderer, no `@testing-library/react-native`.

### Why This Strategy
The app is local-first with all business logic in pure functions and Zustand stores. Testing at this layer catches real bugs (wrong SQL, incorrect state transitions, formatting errors) without the brittleness of UI snapshot tests. If a store function computes the wrong balance or a DB hook sends the wrong query, these tests catch it.

### Adding Tests
1. Create `feature-name.test.ts` **next to the source file** it tests (co-located, not in a separate `__tests__/` directory)
2. Use `describe` for features, `it` for scenarios with Given/When/Then comments
3. For DB hook tests, import mock and clear between tests with `jest.clearAllMocks()`
4. Reset Zustand stores in `beforeEach` with `store.setState(initialState)`

### Test File Locations
```
constants/currencies.test.ts          # formatAmount, getCurrencySymbol
constants/dateFormats.test.ts         # formatDate, isValidDateFormat
constants/theme.test.ts               # getColors, ACCENT_COLORS
db/index.test.ts                      # DB hook SQL verification
db/migrations.test.ts                 # Every session ends with foreign keys off
e2e/data/baseline.test.ts             # The E2E backup file passes isValidExport
features/accounts/balanceUtils.test.ts
features/accounts/currencyUtils.test.ts
features/accounts/useAccountsStore.test.ts
features/backup/googleDrive.test.ts
features/backup/useAutoBackup.test.ts
features/backup/useBackupStore.test.ts
features/budgets/budgetCrossings.test.ts
features/budgets/budgetPace.test.ts
features/budgets/budgetStatus.test.ts
features/budgets/periodUtils.test.ts
features/budgets/useBudgetsStore.test.ts
features/forecast/forecastUtils.test.ts
features/goals/goalCrossings.test.ts
features/goals/goalUtils.test.ts
features/goals/legacyGoals.test.ts
features/goals/useGoalsStore.test.ts
features/recurring/dateUtils.test.ts
features/recurring/recurringUtils.test.ts
features/recurring/useRecurringStore.test.ts
features/settings/exportData.test.ts
features/settings/monefy/index.test.ts
features/settings/useSettingsStore.test.ts
features/settings/validation.test.ts
features/statements/statementData.test.ts
features/statements/statementHtml.test.ts
features/transactions/sectionUtils.test.ts
features/transactions/useCategoriesStore.test.ts
features/transactions/useTransactionsStore.test.ts
features/transfers/transferSide.test.ts
features/transfers/useTransfersStore.test.ts
shared/dates.test.ts
shared/icons.test.ts
shared/periodUtils.test.ts
shared/saveToExportFolder.test.ts
shared/store/useUIStore.test.ts
```

### E2E flows (Maestro)
`e2e/` holds Maestro flows that drive a release APK on an Android emulator. They cover what Jest cannot: real SQLite, import/export through the system file picker, and restarts.

- **Build the APK first**: `npx expo prebuild --platform android --clean`, then `./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a` in `android/` with JDK 17 (`x86_64` on Intel and in CI).
- **Emulator only**: `e2e/run.sh` refuses real devices because it uninstalls the app. With several emulators connected it splits the flows between them; start each with `emulator -avd <name> -read-only`. Two work on a 16 GB Mac (the 7 flows took 8 min against 12 on one); with three, flows timed out. The emulator needs a `google_apis` image: the script uses root to set the clock to 17 June 2026, so date-based figures never change.
- **Each flow is a user journey** (`e2e/flows/`) that starts from `subflows/open-new-install.yaml`, sets up its own data and asserts the correct behaviour, even where a known bug makes it fail. Flows run in parallel on separate emulators in CI, so one must never rely on another having run. Don't write flows for single bugs. Steps used by several flows go in `e2e/subflows/`.
- **`e2e/data/baseline.json`** is the made-up backup the flows import. Work out expected totals from the file, not from the app's screen.
- **Finding elements**: use visible text where it is unique, and a kebab-case `testID` (`transaction-amount`, `settings-import-data`) for inputs, amounts and repeated text. `AccountCardPicker` and `DatePickerField` require one. Keep existing IDs when moving or restyling a component.
- **`e2e/flows/screens-light.yaml` and `screens-dark.yaml` are the flows that aren't journeys**: they capture 22 screens (17 light, 5 in Starry Blue) for the visual comparison in Argos. They run in parallel jobs and each upload a part of one Argos build (`--parallel --parallel-total -1`), and the E2E result job finalizes it with the parts that arrived, so a failed half never leaves a build waiting. A new `screens-*.yaml` file joins in without other changes. Add a new screen through `subflows/capture.yaml`, in whichever half keeps the two closest in length, and open sheets on existing items so no cursor blinks. The confirmation message (`toast`, `dark-toast`) goes through `subflows/capture-toast.yaml` instead, which shoots a fixed moment after it appears (it is gone before `capture.yaml` would finish waiting) and then taps it away, since it covers the header. `run.sh` sets "Time to take action" to 6 s on the emulator: after a tap Maestro waits for the screen to settle, which in CI can outlast a 2 s message, so assert a message straight after the step that shows it. Skip them locally with `--exclude-tags=screenshots`. The repo and its screenshots are public, so never run it with a real backup.

## Architecture

### Tech Stack
- **Expo SDK 54** (managed workflow) + **expo-router** (file-based routing)
- **expo-sqlite** — local SQLite database, all data on-device
- **expo-notifications** — local notifications for backup status
- **expo-local-authentication** — biometric lock (fingerprint/Face ID)
- **expo-print** — renders the PDF statement from HTML
- **@react-native-google-signin/google-signin** — Google OAuth for Drive backup
- **react-native-calendars** — cross-platform date picker (shared `DatePickerField` component)
- **react-native-gifted-charts** — charts on the dashboard
- **Zustand** — global state management
- **date-fns** — all date arithmetic, parsing and formatting (see [Dates](#dates))
- **pnpm** — package manager
- **TypeScript** throughout

### Directory Structure
```
app/                                  # expo-router screens (file-based routing)
  (tabs)/                             # Bottom tab navigator
    _layout.tsx                       # Tab layout — FAB, sheets, tab swipe, header, account filter
    index.tsx                         # Dashboard screen
    transactions.tsx                  # Transactions list screen — date-grouped list, category filter chips, group-by-category view
    accounts.tsx                      # Accounts list screen
  _layout.tsx                         # Root layout — SQLiteProvider, migrations, auto backup, recurring check, biometric lock

features/                             # Feature modules (screens + logic co-located)
  accounts/
    AccountFormSheet.tsx              # Create/edit account bottom sheet (Cash vs Investment toggle, current market value field)
    balanceUtils.ts                   # accountFlowAsOf, accountBalanceAsOf, computePnL, aggregatePortfolio, pnlBreakdown
    balanceUtils.test.ts
    currencyUtils.ts                  # getAccountCurrency, buildAccountCurrencyMap
    currencyUtils.test.ts
    useAccountsStore.ts              # Zustand store
    useAccountsStore.test.ts
  transactions/
    AddTransactionSheet.tsx           # Create/edit transaction bottom sheet
    CategoryFormSheet.tsx             # Create/edit category bottom sheet
    useTransactionsStore.ts
    useTransactionsStore.test.ts
    useCategoriesStore.ts             # Zustand store for categories + categoriesOfType() helper
    useCategoriesStore.test.ts
    sectionUtils.ts                   # rollUpByCurrency, netInCurrency, per-day section summaries
    sectionUtils.test.ts
    postSaveAlerts.ts                 # Runs the budget + goal detectors after a manual transaction or transfer save
  transfers/
    TransferSheet.tsx                 # Create/edit transfer bottom sheet
    useTransfersStore.ts
    useTransfersStore.test.ts
    transferSide.ts                   # getTransferSide() — how a transfer reads from one account's view
    transferSide.test.ts
  recurring/
    RecurringListScreen.tsx           # Full-screen modal listing recurring entries (opened from Settings)
    RecurringFormSheet.tsx            # Create/edit recurring transaction bottom sheet
    useRecurringStore.ts              # Zustand store
    useRecurringStore.test.ts
    useRecurringCheck.ts              # AppState-based auto-generation trigger (mirrors useAutoBackup pattern)
    dateUtils.ts                      # advanceDate() — steps a recurring schedule; months counted from the start date via date-fns addMonths, so the 31st clamps and comes back
    dateUtils.test.ts
    recurringUtils.ts                 # getRecurringItemCurrency(), expandOccurrences() — future fire dates of recurring items
    recurringUtils.test.ts
  budgets/
    BudgetsListScreen.tsx             # Full-screen modal listing budgets (opened from Settings)
    BudgetFormSheet.tsx               # Create/edit budget bottom sheet (amount, period, expense-category)
    BudgetsDashboardCard.tsx          # Dashboard widget with per-budget color-coded progress bars
    useBudgetsStore.ts                # Zustand store
    useBudgetsStore.test.ts
    periodUtils.ts                    # currentPeriodRange (ISO Mon–Sun week, month, year), spentInRange, periodLabel
    periodUtils.test.ts
    budgetCrossings.ts                # findCrossings(), findNearingLimit() — pure detectors for the 100% and 80% alerts
    budgetCrossings.test.ts
    budgetStatus.ts                   # budgetStatusColor(), BUDGET_WARNING_PCT
    budgetStatus.test.ts
    budgetPace.ts                     # budgetPace() — projected end-of-period spend and the day it crosses the limit
    budgetPace.test.ts
    budgetAlerts.ts                   # expo-notifications wrapper for "Budget exceeded" and "Budget almost used" alerts
  forecast/
    CashForecastChart.tsx             # Dashboard carousel page: cash balance 90 days back + projected 90 days ahead (dashed)
    CashflowTrendChart.tsx            # Dashboard carousel page: income vs expense bars per month, avg saved, savings rate
    useCashflowTrend.ts               # Monthly rows + summary for the trend page; null when there is nothing to show
    forecastUtils.ts                  # scopeDelta, dailyTrend, balanceForecast, monthlyCashflow, cashflowSummary, niceAxis
    forecastUtils.test.ts
  goals/
    GoalsListScreen.tsx               # Full-screen modal listing goals grouped by account (opened from Settings and the Dashboard card)
    GoalFormSheet.tsx                 # Create/edit goal bottom sheet (name, icon/colour, account, target, optional target date) + Add/Release
    GoalMoveSheet.tsx                 # Manual Add / Release of money between a goal and its account
    GoalSplitField.tsx                # Per-goal amount rows inside AddTransactionSheet (income → into goals, expense → from goals)
    GoalsDashboardCard.tsx            # Dashboard widget with per-goal progress bars (active goals only)
    GoalPaceHint.tsx                  # "€X/month to reach it on time" under a goal with a target date
    ReservedSummaryLine.tsx           # "Reserved · Available" line under a total balance (Accounts total card, Dashboard)
    useGoalsStore.ts                  # Zustand store
    useGoalsStore.test.ts
    useAvailableBalances.ts           # Per-account balance minus what its goals hold
    useReloadGoals.ts                 # Re-reads goals after deletes that can change what they hold
    goalUtils.ts                      # goalProgress, isActiveGoal, monthlyNeeded, reservedByAccount, reservedAcross, availableAsOf, overReservedAfterSave, savedExcluding, validateSplits, moveError, goalStatusColor, targetDateLabel
    goalUtils.test.ts
    legacyGoals.ts                    # Converts pre-016 category-based goals from old backups
    legacyGoals.test.ts
    goalCrossings.ts                  # findReachedGoals(), findOverspentAccounts() — pure detectors for goal alerts
    goalCrossings.test.ts
    goalAlerts.ts                     # expo-notifications wrapper for "Goal reached" and "Goal money spent" alerts
  settings/
    SettingsScreen.tsx                # Settings overlay
    useSettingsStore.ts
    useSettingsStore.test.ts
    validation.ts                     # Export validation helpers
    validation.test.ts
    exportData.ts                     # Reusable JSON export generator (used by manual export + Drive backup)
    exportData.test.ts
    monefy/                           # Monefy backup CSV parser (stub)
  statements/
    StatementSheet.tsx                # Export Statement bottom sheet (account or All, period presets, From/To) — opened from Settings
    statementData.ts                  # buildStatement, buildAccountStatement, defaultStatementRange, STATEMENT_PRESETS
    statementData.test.ts
    statementHtml.ts                  # renderStatementHtml() — print-ready, light-palette HTML; escapeHtml
    statementHtml.test.ts
    exportStatementPdf.ts             # Embeds font + logo, Print.printToFileAsync (A4), returns the PDF's cache URI and filename
  backup/
    googleDrive.ts                    # Google Drive API service (sign-in, upload, folder management)
    googleDrive.test.ts
    useBackupStore.ts                 # Zustand store for backup state
    useBackupStore.test.ts
    useAutoBackup.ts                  # AppState-based auto backup trigger
    notifications.ts                  # expo-notifications wrapper for backup alerts
    GoogleDriveSection.tsx            # Cloud Backup settings UI

shared/                               # Cross-feature reusable code
  components/
    DatePickerField.tsx               # Calendar date picker popup (used by transaction + transfer sheets)
    AccountIcon.tsx                   # Account icon renderer
    AccountCardPicker.tsx             # Horizontal row of selectable account cards (every sheet that picks an account)
    ColorPicker.tsx                   # Color swatches and PRESET_COLORS (category, account and goal sheets)
    IconField.tsx                     # Icon row under the Name field; opens IconPicker (category, account and goal sheets)
    IconPicker.tsx                    # Full-screen searchable list (icon + name rows) of every Material icon (+ FontAwesome 6 brands for accounts)
    SearchModal.tsx                   # Full-screen modal shell with title + search bar (CurrencyPicker, IconPicker)
    SheetFooter.tsx                   # Pinned primary/secondary action row under every sheet's form
    DashboardCard.tsx                 # Rounded card container for every Dashboard section (optionally pressable)
    useCarousel.ts                    # Horizontal paged carousel whose height follows the page in view
    CarouselDots.tsx                  # Tappable page dots for a useCarousel carousel
    PeriodSelector.tsx                # Day/month/year period navigation (logic in shared/periodUtils.ts)
    CurrencyPicker.tsx                # Full-screen searchable currency picker (used by Settings, AccountFormSheet, BudgetFormSheet)
    Themed.tsx                        # Theme-aware Text/View wrappers
    ToastHost.tsx                     # Where showToast's messages appear: app root + each Modal that stays open while one shows
  dates.ts                            # YYYY-MM-DD ↔ Date boundary + string helpers over date-fns (todayString, addDays, daysBetween, shiftMonth, monthKeyOf)
  dates.test.ts
  icons.ts                            # searchIcons, iconDisplayName (mi:/fa6: name shown), iconLabel (screen-reader label) — every Material icon name (+ FontAwesome 6 brands)
  icons.test.ts
  periodUtils.ts                      # PeriodMode, getDateRange, navigatePeriod (month/year land on the last day of the month; today when stepping into the current period), isCurrentPeriod, periodNavLabel, shortPeriodLabel
  periodUtils.test.ts
  saveToExportFolder.ts               # Android: writes an export into the remembered SAF folder (Export Data + Export Statement)
  toast.ts                            # showToast(), showToastAfterSheetCloses() — every confirmation message ("Transaction saved")
  saveToExportFolder.test.ts
  store/
    useReloadStores.ts                # Re-reads every list store from SQLite, for changes no tab focus picks up
    useUIStore.ts                     # UI state (open sheets, selected account filter)
    useUIStore.test.ts

constants/
  currencies.ts                       # formatAmount(), NUMBER_FORMATS, getCurrencySymbol()
  currencies.test.ts
  theme.ts                            # getColors(), ACCENT_COLORS, sheetErrorText
  theme.test.ts
  sheetStyles.ts                      # Shared bottom sheet + date picker styles
  google.ts                           # Google OAuth client IDs (read from Expo constants)

db/
  index.ts                            # Query helper hooks (useAccountsDb, useTransactionsDb, etc.)
  index.test.ts
  migrations.ts                       # Migration runner
  migrations/                         # Versioned migration files (001_initial.ts, ...)

types/
  index.ts                            # All shared TypeScript interfaces

__mocks__/
  expo-sqlite.ts                      # Jest mock for expo-sqlite

app.config.ts                         # Dynamic Expo config (env vars for credentials, version from git tags)
.env.local                            # Local env vars (gitignored) — Google client IDs, EAS project ID
.env.example                          # Template for .env.local
eas.json                              # EAS Build profiles (development + production)

.github/
  workflows/
    ci.yml                            # Lint + type-check on push/PR
    build-android.yml                 # Signed APK build on tag push (v*)
    e2e.yml                           # Maestro flows on an emulator, started by hand
    e2e-build-cache.yml               # On push to main: caches the native E2E build when its fingerprint changed
  actions/
    release-apk/action.yml            # E2E APK: cached native build + repacked JS, or a full build on a miss
```

### Data Layer
The app is **local-first with no backend**. All data lives in SQLite via `expo-sqlite`.

Core entities:
- `accounts` — wallets. `account_type` is `'cash'` or `'investment'`. Investment accounts additionally have a `current_value` (user-entered market value) used for P&L
- `categories` — income and expense categories with icons/colors
- `transactions` — individual income/expense entries linked to an account and category
- `transfers` — money movements between accounts (full CRUD via `TransferSheet`)
- `recurring_transactions` — repeating transaction templates; auto-generate real transactions on app open via `useRecurringCheck`. Every step passes the item's `start_date` to `advanceDate` as the anchor, so an item set for the 31st clamps to the 30th in a short month and goes back to the 31st after it. Stepping from the previous due date alone made the clamped day stick (31st → 28th for good after February). Catch-up — on app open and when a new item has a past start date — goes through `recurringDb.catchUp()` alone, which takes its dates from `dueDatesUntil()` in `recurringUtils.ts`: one entry per missed date up to today and never past `end_date`, then the item switches off once its next date is past the end
- `budgets` — per-category spending limits with weekly/monthly/yearly periods (full CRUD via `BudgetFormSheet`)
- `goals` — savings buckets inside one account, with a name, icon, colour, target and optional deadline (migrations 015/016, full CRUD via `GoalFormSheet`)
- `goal_allocations` — signed movements of money into (+) and out of (−) a goal; optionally linked to the transaction that made them (migration 016)
- `transfers.from_account_id` and `to_account_id` are nullable with `ON DELETE SET NULL` (migration 010) so deleting an account preserves transfer history; the deleted side renders as "Unknown"

`SQLiteProvider` wraps the app in `app/_layout.tsx` and calls `runMigrations` on init (via `useSuspense`).
**Foreign keys are off in every session.** `runMigrations` ends with `PRAGMA foreign_keys = OFF` on every launch, because migrations 009, 010, 014 and 016 end with `PRAGMA foreign_keys=on`, which would otherwise last for the session that ran them (#63). The app depends on it being off: cascades are explicit DELETEs, and rows may keep the id of a deleted account or recurring item. A new migration that rebuilds a table may toggle it, but must not rely on it staying on.
All DB access goes through the hook-based helpers in `db/index.ts` — never raw SQL in components.
New migrations go in `db/migrations/` as `NNN_description.ts` exporting an `up(db)` function, then registered in `db/migrations.ts`.

### Navigation
expo-router with a bottom tab layout (`app/(tabs)/`). Tabs support horizontal swipe via a `PanResponder` in `_layout.tsx`. Modals and detail screens are stacked above the tab navigator.

### FAB (Floating Action Button)
A single expandable speed-dial FAB lives in `app/(tabs)/_layout.tsx`. Tapping it expands to two labeled options: **Transaction** and **Transfer**. Tapping either opens the corresponding sheet and collapses the menu. A dimmed backdrop closes the menu on tap. The FAB icon rotates 45 degrees when expanded. Hidden when the settings overlay is open.

### Bottom Sheets
All sheets (`AddTransactionSheet`, `TransferSheet`, `AccountFormSheet`, `CategoryFormSheet`, `BudgetFormSheet`, `GoalFormSheet`, `GoalMoveSheet`, `RecurringFormSheet`, `StatementSheet`) share the same animation pattern:
- Slide in via `Animated.spring` on `sheetTranslateY`; backdrop (`absoluteFill`, `rgba(0,0,0,0.4)`) snaps to full opacity instantly on open
- Slide out via `Animated.timing`; backdrop fades out after the sheet has fully exited
- Drag handle with `PanResponder` — swipe down to dismiss (dy > 120 or vy > 0.3)
- `ScrollView` uses `automaticallyAdjustKeyboardInsets` for keyboard avoidance (no `KeyboardAvoidingView`)
- Outer container is a plain `View` with `justifyContent: 'flex-end'` — the sheet never moves when the keyboard opens
- "Save & Add Another" resets only `amount` and `note` (and the goal split), preserving other fields
- **First field focus** — never `autoFocus`. It fires on mount, before an Android `Modal`'s window has focus, so the keyboard request is dropped. Each sheet holds a `focusOnOpenRef` on its first field and calls `.focus()` from the open spring's completion callback (create mode only)
- **Actions are pinned under the form** in the shared `SheetFooter`: the primary action, plus a secondary beside it (Save & Add Another, Mark as Complete). It sits directly after the `ScrollView`, which shrinks to make room, so Save stays in reach however long the form gets. Delete stays at the end of the scrolling content, out of thumb range of Save. The footer has no keyboard handling of its own: where the OS resizes the window it rides above the keyboard, and where it does not (edge-to-edge Android, iOS) the keyboard covers it like the rest of the form.

### Shared Components

Components used by multiple features live in `shared/components/`. If you find yourself copying UI logic between two sheets or screens, stop and extract it into a shared component.

Current shared components:
- **`DatePickerField`** — calendar date picker rendered as a modal popup. Includes month navigation, a year picker grid (years from 1977), and full theme support. Used by both `AddTransactionSheet` and `TransferSheet`. Accepts `date` (YYYY-MM-DD string), an `onChange` callback and a `testID`.
- **`AccountIcon`** — renders account icons consistently across all screens.
- **`PeriodSelector`** — month/year navigation used on Dashboard and Transactions.
- **`SearchModal`** — the full-screen modal shell (close button, title, search bar) under both pickers. Accepts `{ visible, title, search, onSearchChange, placeholder, onClose, children }`.
- **`CurrencyPicker`** — full-screen searchable currency picker modal, built on `SearchModal`. Used by `SettingsScreen`, `AccountFormSheet`, and `BudgetFormSheet`. Accepts `{ visible, selectedCode, onSelect, onClose }`.
- **`AccountCardPicker`** — the horizontal row of account cards. Used by `AddTransactionSheet`, `TransferSheet` (twice), `RecurringFormSheet`, `GoalFormSheet`, and `StatementSheet`. Accepts `{ accounts, selectedId, onSelect, testID, scrollRef?, allOption? }`; `allOption` (a label) adds a leading card that is selected when `selectedId` is null and calls `onSelect(null)`.
- **`SheetFooter`** — the pinned action row at the bottom of every sheet. Accepts `{ primary, secondary? }`, each `{ label, onPress }`.
- **`DashboardCard`** — the card every Dashboard section sits in. Accepts `{ children, onPress?, accessibilityLabel? }`; with `onPress` the whole card is a button (Budgets, Goals).
- **`useCarousel` + `CarouselDots`** — a horizontal paged carousel: `useCarousel(pageKeys, pageWidth, verticalPadding?)`. Spread `scrollProps` on an `Animated.ScrollView`, give each page `width: pageWidth`, and wrap each page's content in a View with `onLayout={(e) => onPageLayout(key, e)}` so the height eases between pages of different heights. Heights are stored by page key, never by index: when a page drops out (the forecast on a past period or an investment account), the pages after it shift left without resizing, so they don't re-fire `onLayout`, and an index-keyed height would clip them. `CarouselDots` takes `{ index, onSelect: goTo, accessibilityLabels, activeColor, inactiveColor, size? }`. Used by the Accounts total card (one page per currency) and the Dashboard charts card. It relies on the native horizontal ScrollView winning the gesture over the tab-swipe `PanResponder`.
- **`ColorPicker`** — the Color section (`PRESET_COLORS` swatches). Accepts `{ color, onChange }`. Used by `CategoryFormSheet`, `GoalFormSheet` and `AccountFormSheet`.
- **`IconField`** — the Icon row (current icon on the form's colour, its `iconDisplayName`, a chevron) that opens `IconPicker`. Sits directly under the Name field in each of those sheets. Accepts `{ icon, color, onChange, includeBrands? }`; `AccountFormSheet` passes `includeBrands`. Each form keeps its own `DEFAULT_ICON` for a new item (`label`, `savings`, `account-balance-wallet`); there is no suggested list.
- **`IconPicker`** — full-screen search over every Material icon, plus the FontAwesome 6 brands (stored as `fa6:<name>`) when `includeBrands` is set. An empty search lists every icon. It is a list of rows showing each icon with its family-prefixed name (`iconDisplayName`: `mi:local-grocery-store`, `fa6:cc-visa`; the `mi:` is display only, Material names are stored bare, and a typed prefix is ignored by the search), not a grid, and the list mounts only after the modal's `onShow`: a Modal renders its contents before appearing, and a 60-tile grid mounted with it held the modal back ~2 s. Icons are still stored as plain names, so nothing changes for backup/restore.
  - The names come from the fonts' own JSON lists in `@expo/vector-icons` (`MaterialIcons.json`, `FontAwesome6Free_meta.json`), imported directly so `shared/icons.ts` loads in the jest tests. Material Icons has a few names for some glyphs (`card-giftcard` / `redeem`), so a search can show the same icon twice; that was judged fine in a search, unlike in the old fixed grid.
- **`Themed`** — theme-aware `Text` and `View` wrappers.
- **`showToast(text)`** (`shared/toast.ts`) — the short confirmation after a save or delete: a rounded, accent-coloured card at the top of the screen (black or white text by `isLightColor`) for 2 s, or longer when Android's "Time to take action" accessibility setting asks for it (`AccessibilityInfo.getRecommendedTimeoutMillis`); a tap dismisses it, since it covers the header. Drawn by `react-native-toast-message` through **`ToastHost`** (`shared/components/ToastHost.tsx`). A JS toast is drawn inside the window its host is mounted in, and every React Native `Modal` is a window of its own, so a host is mounted at the app root and inside each Modal that stays open while a message shows: `BudgetsListScreen`, `GoalsListScreen`, `RecurringListScreen`, `GoalFormSheet` (Add/Release), and `AddTransactionSheet` / `TransferSheet` (Save & Add Another). The most recently mounted host shows the message. **From a sheet that closes as it saves, use `showToastAfterSheetCloses(text)`**: it waits 500 ms (the sheet's 220 ms slide + 150 ms fade, plus margin), so the message lands on the screen or list underneath instead of going with the sheet. `Modal.onDismiss` would be exact, but React Native fires it on iOS only. Lint rejects importing `react-native-toast-message` outside these two files.

### State Management
Zustand stores hold in-memory app state derived from the DB. DB writes always happen first, then stores are updated. Stores are not persisted — they are populated from SQLite on startup.

**The tabs only reload when they regain focus**, which closing the Settings overlay or resuming the app does not do. A write made from Settings that changes what other rows show (import, reset, category edit or delete, recurring save or delete) and recurring catch-up must call `useReloadStores()` afterwards.

Every entity has a store: `useAccountsStore`, `useTransactionsStore`, `useTransfersStore`, `useRecurringStore`, `useBudgetsStore`, `useGoalsStore`, `useCategoriesStore`.

**Categories** (`features/transactions/useCategoriesStore.ts`) hold every category of both types in one list, kept in DB order (grouped by type, alphabetical within a type). Filter with the exported `categoriesOfType(categories, type)` helper, memoised — never subscribe with a selector that builds a new array, which re-renders on every store read. The store is filled once in `app/(tabs)/_layout.tsx` for the whole tab shell; `CategoryFormSheet` writes the DB and then calls `upsertCategory`, so every sheet and the settings list update together. Screens showing categories must **not** load their own copy — that is what left the Settings list stale until an app restart.

### Settings
User preferences are persisted in SQLite (`settings` table, key-value) and read into `useSettingsStore` once on app load (`app/_layout.tsx`); from then on the store is the live source and each setter writes SQLite and updates the store together. There is no re-sync on opening Settings — the overlay is never unmounted, so there is no focus event to hang one on.

**The settings overlay stays mounted.** `app/(tabs)/_layout.tsx` keeps `<SettingsScreen isVisible={settingsOpen} />` rendered at all times and only slides it with a `translateX` transform. A `useEffect` with `[]` deps there runs **once per app launch**, not once per open — which is what left the category list stale before categories moved into a store. Anything in Settings that reads the DB directly rather than through a store must depend on `isVisible`.

- **Typed amounts** — read them with `parseAmount()` in `constants/currencies.ts`, never `parseFloat`, which saved "12,50" as 12.
- **Currency** — ISO code (e.g. `USD`). The global setting is the default for new accounts and budgets; actual money is displayed in each account's own currency. `formatAmount()` in `constants/currencies.ts` handles symbol + formatting.
- **Accent color** — hex string stored as `accent_color`. All screens read it from the store; never hardcode `#2f95dc`.
- **Number format** — locale string (`en-US`, `de-DE`, `fr-FR`, `en-IN`, `plain`). Pass as 4th arg to `formatAmount()`.
- **Biometric lock** — boolean. When enabled, locks the app after 3+ seconds in background. Uses `expo-local-authentication`. The 3-second threshold prevents lock during brief external activities (Google Sign-In, share sheets). A device with no screen lock is never locked, since nothing could unlock it. Turning the lock on or off asks for authentication first.
- **Show P&L Stats** — boolean (`show_pct_change`). When enabled, shows percentage change vs. previous period on each account card and the total balance card in the Accounts tab. Defaults to `true`.
- **Cloud Backup** — Google Drive backup settings (see below).
- **Budgets** — per-category spending limits (see below).
- **Goals** — savings buckets inside an account (see below).

### Investment Accounts
Accounts carry an `account_type` column (`'cash' | 'investment'`). Investment accounts also have a nullable `current_value` — the user-entered market value. Everything else (transfers, transactions, delete flow, migration) is shared with cash accounts.

- **Invested amount** — derived by `accountFlowAsOf` in `features/accounts/balanceUtils.ts`: initial balance + net transactions + net transfers. Date-filter aware
- **Market value** — `current_value` on the account. Used by `accountBalanceAsOf` as the account's "worth" on current/future periods; falls back to flow on past periods (no historical valuations are stored)
- **P&L** — `computePnL` returns `{ invested, current, pnl, pnlPct }`. `aggregatePortfolio` sums across all investment accounts. Both accept the same date-range filter
- **Auto-adjust** — when money flows into or out of an investment account (transfer in/out, income/expense), `db/index.ts` atomically shifts `current_value` by the same delta so P&L reflects market drift only, not cashflow. Wrapped in `withTransactionAsync` in `useTransfersDb` and `useTransactionsDb`
- **Form UX** — `AccountFormSheet` shows a Cash/Investment toggle; investment mode reveals a "Current Market Value" field. Editing the invested amount on an existing investment account without touching the current value shifts current by the same delta (so only the market moves reflect P&L)
- **Accounts tab** — sectioned into Cash and Investments. Investment cards show current value as the primary amount and P&L vs invested as the stat line
- **Dashboard** — portfolio donut card. With several investment accounts in view ("Portfolio Allocation"): slices sized by invested amount per account; center shows total invested + aggregate P&L %; legend shows allocation % + per-account current value and P&L %. With one ("Investment" — that account selected, or the only one): `pnlBreakdown()` splits it — in profit the ring is the current value as Invested + Profit (green), in loss it is the invested amount as Current value + Loss (red); center shows current value + return %. Falls back to the single allocation slice when there is no gain or loss to split (e.g. no market value entered). Hidden when zero investment accounts, or when a non-investment account filter is active. Past periods show invested-only allocation (no historical market value)

### Multi-currency
The app supports holding accounts in different currencies. It **never** invents an FX rate — there is no conversion to a base currency anywhere. The user types every amount in the currency it belongs to.

- **Schema** — `accounts.currency` is the per-account ISO code (back-filled from the global setting in migration 011 for accounts created before multi-currency landed). `transfers.to_amount` (migration 012, nullable) holds the destination-side amount when from/to currencies differ; `NULL` means same-currency and `amount` applies on both sides. `budgets.currency` (migration 013) scopes a budget to one currency.
- **Display rule** — at the row level, each transaction/transfer/account is formatted in its own account's currency. At the aggregate level, the app shows **per-currency subtotals** rather than a blended number. `totalsByCurrency(accounts, balanceMap)` in `balanceUtils.ts` returns `Record<code, number>`.
- **Accounts tab total card** — swipeable horizontal carousel (`useCarousel`), one page per currency, primary (global) currency first. Dots inline in the header next to the currency code (no extra vertical space). Single-currency users see the regular card layout.
- **Transfers** — `accountFlowAsOf` debits the source with `amount` and credits the destination with `to_amount ?? amount`. `TransferSheet` shows an "Amount received (XXX)" field only when from/to currencies differ; `useTransfersDb` persists both, and the investment auto-adjust uses each side's own amount. `DeleteTransferModal` shows `100 USD → 92.50 EUR` for cross-currency.
- **Recurring transfers** — blocked at the form when the two accounts have different currencies (a recurring template carries a single amount; cross-currency would require inventing an FX rate every fire). `RecurringFormSheet` shows an inline error and disables save.
- **Dashboard** — when an account is selected, aggregates follow that account's currency. When nothing is selected, `scopedAccounts`/`scopedTransactions`/`scopedTransfers` filter to accounts of the **primary** (global) currency only. A small currency-code tag in the top-right of the balance card surfaces this scope when multiple currencies exist.
- **Where to read currency in row components** — rows carry their own currency: the joins in `db/index.ts` put `account_currency` on `TransactionWithDetails` and `from_account_currency` / `to_account_currency` on `TransferWithDetails`. Read `tx.account_currency || fallbackCurrency` directly; for transfers use `getTransferSide(transfer, viewedAccountId, fallbackCurrency)` in `features/transfers/transferSide.ts` (outgoing → `amount` in the from-account's currency; incoming → `to_amount ?? amount` in the to-account's currency). The single `fallbackCurrency` prop covers rows whose account was deleted — pass the viewed account's currency via `getAccountCurrency`, not the global setting. Do **not** thread an `accountCurrencyById` map through row props.
- **Where to resolve an account's currency** — `features/accounts/currencyUtils.ts`: `getAccountCurrency(accounts, id, fallback)` for one account (used by every entry sheet to lock the amount field's symbol to the selected account) and `buildAccountCurrencyMap(accounts, fallback)` where a lookup map is genuinely needed — the budget helpers, which take plain `Transaction` rows with no join.
- **Which account a new entry pre-selects** — `defaultAccountId(accounts, globalCurrency, selectedAccountId)`: the header's account filter if that account still exists, else the first account in the global currency, else the first account. Transfer and recurring sheets pick the to account with `defaultToAccountId(accounts, fromAccountId)` (another account in the same currency first). Both live in `currencyUtils.ts`; never fall back to `accounts[0]` directly, since accounts sort by name.

### Budgets
Per-category spending limits with weekly, monthly, or yearly periods. Managed from Settings; tracked on the Dashboard.

- **Schema**: `budgets (id, category_id, amount, period, currency, created_at)` with `period ∈ 'weekly' | 'monthly' | 'yearly'`. Income categories are not budgetable (the form filters to `type='expense'`).
- **Period scope** — each budget tracks its own period independent of the Dashboard period filter. `currentPeriodRange()` in `features/budgets/periodUtils.ts`: weekly = ISO Monday–Sunday of current week, monthly = 1st–last of current month, yearly = Jan 1–Dec 31 of current year.
- **Currency scope** — `spentInRange(transactions, categoryId, start, end, { currency, accountCurrencyById })` only counts expenses on accounts of the budget's currency. Same category in two different currencies = two distinct budgets.
- **Uniqueness** — one budget per (category, currency) enforced UX-side: in the create form, picking a category that already has a budget *in the selected currency* switches the form into edit mode for that existing budget.
- **Cascade delete** — deleting a category in Settings also calls `useBudgetsDb().removeByCategory(id)`.
- **Dashboard card** (`BudgetsDashboardCard`) — hidden when no budgets exist; renders one row per budget with a progress bar. Tapping it opens `BudgetsListScreen`.
- **Color thresholds** — `budgetStatusColor()` in `features/budgets/budgetStatus.ts`: `< 80%` green `#4CAF50`, `80–99%` amber `#FFC107`, `≥ 100%` red `#F44336`. Defined once (with `BUDGET_WARNING_PCT`) and used by both the list screen and the dashboard card.
- **Alerts** — when a manual transaction save in `AddTransactionSheet` pushes a budget from `<limit` to `≥limit` for the current period, `findCrossings()` in `budgetCrossings.ts` flags it and `notifyCrossedBudgets()` fires a local notification via `expo-notifications` (Android channel `'budgets'`). `findCrossings` receives `accountCurrencyById` so only budgets matching the transaction's account currency are evaluated. Permission is requested best-effort when the user first saves a budget. Recurring auto-generated transactions don't fire alerts.
- **Pace line** — `budgetPace()` in `budgetPace.ts` projects each budget to the end of its period: spent to date + the daily pace of hand-entered spending (rows with `recurring_transaction_id` are left out of the pace) + future-dated entries and recurring expense occurrences in that category and currency on their own dates. `BudgetsDashboardCard` shows "On pace for X — over by ~date" in amber when the projection crosses the limit. Silent before 20% of the period has passed (`BUDGET_PACE_MIN_ELAPSED`) and once the budget is already over.
- **Heads-up at 80%** — `findNearingLimit()` in `budgetCrossings.ts` flags a budget a save took from under `BUDGET_WARNING_PCT` to at-or-over it while still under 100%; `notifyNearingBudgets()` sends "Budget almost used" (same `'budgets'` channel). A save that jumps straight past 100% only sends "Budget exceeded", so one save never sends both. Both run from `notifyThresholdsCrossed()`.

### Goals
Money set aside inside an account. An account's balance is split into buckets — one per goal — plus whatever is left unreserved. Managed from Settings and the Dashboard card; shown on the Dashboard, the goals list, and the Accounts tab.

- **Schema** (migration 016, which rebuilt the 015 table; `archived_at` from 017): `goals (id, name, icon, color, account_id, target_amount, target_date, archived_at, created_at)` and `goal_allocations (id, goal_id, amount, date, transaction_id, note, created_at)`. A goal has no currency column — it uses its account's (`account_currency` on `GoalWithDetails`).
- **Saved is derived, never stored** — `GOAL_SELECT` in `db/index.ts` sums the goal's allocations into `saved`. Positive rows reserve (income split, manual add); negative rows take out (release, expense paid from the goal). After any allocation write, reload with `setGoals(await goalsDb.getAll())` or `useReloadGoals()` — the store has no per-allocation reducers.
- **Reserved / Available** — `reservedByAccount(goals)` sums saved per account. Available is `availableAsOf()`: the account balance **as of today** minus that, so future-dated income cannot be reserved before its day. Every Available figure uses it through `useAvailableBalances()` — the Add money cap, the goals list, the account cards, both total cards — so they never disagree. On a current period whose end is later than today, Reserved + Available can therefore differ from the card's balance by future-dated rows. The Accounts tab shows Reserved and Available under the balance on cards for accounts with goals, and `ReservedSummaryLine` adds a per-currency "Reserved · Available" line to the Accounts total card and the Dashboard balance card (`reservedAcross` sums the accounts in scope). Current period only — goals have no history, so a past balance cannot be split.
- **Three ways money moves:**
  - **Income split** — `GoalSplitField` in `AddTransactionSheet` lists the selected account's goals, collapsed to one "Put toward goals · Optional" row until tapped (it opens by itself for existing splits and for errors, and `AddTransactionSheet` remounts it via `key` to collapse it again); amounts typed there are written by `transactionsDb.insert/update(tx, goalSplits)` as allocations linked by `transaction_id`, inside the transaction's own `withTransactionAsync`. Update replaces the transaction's splits wholesale.
  - **Spend from a goal** — the same field on an expense ("Paid from goals") writes negative allocations.
  - **Manual Add / Release** — `GoalMoveSheet`, opened from `GoalFormSheet` in edit mode, calls `goalsDb.allocate()` with no transaction. Nothing changes in the account balance, only how much of it is set aside.
- **Overspend alert** — Available is allowed to go negative (an expense not paid from a goal, a transfer out, a falling market value); the sheets never block or warn. After a manual save, `findOverspentAccounts()` in `goalCrossings.ts` compares before/after snapshots and `notifyOverspentAccounts()` sends a "Goal money spent" notification (Android channel `'goals'`) for each account with goals whose Available the save pushed below zero (`overReservedAfterSave`). Measured as of today, so future-dated spend does not alert until its day; a save that leaves an overspent account no worse stays quiet. `AddTransactionSheet` and `TransferSheet` both go through `notifyThresholdsCrossed(takeSaveSnapshot() before, takeSaveSnapshot() after, accounts)`.
- **Validation** (`goalUtils.ts`) — `validateSplits`: splits together ≤ the transaction amount; on spend each ≤ what the goal holds. In edit mode the goal's saved figure first has the transaction's own old splits taken back out (`savedExcluding`). `moveError`: Add ≤ the account's available; Release ≤ the goal's saved. Switching the account or the type in the transaction sheet clears the split.
- **Cascades** — FK enforcement is off at runtime, so every cascade is an explicit DELETE: `transactionsDb.remove`, `removeByAccount`, `removeByCategory` and `removeByRecurring` delete the removed rows' allocations first; `goalsDb.remove` and `removeByAccount` delete the goals' allocations. Account delete in `accounts.tsx` calls `goalsDb.removeByAccount`. Callers reload goals afterwards. An account holding goal money cannot be changed on the goal (`GoalFormSheet` locks it until the money is released).
- **`target_date` is optional and display-only.** It drives the countdown badge (`targetDateLabel`), the overdue colour, and the pace hint: `monthlyNeeded()` spreads what is left over the months to the date (fractional months, never more than the remainder), shown by `GoalPaceHint` in the goals list and the goal form.
- **Completing a goal** — "Mark as Complete" in `GoalFormSheet` sets `archived_at` (`goalsDb.setArchived`); "Restore Goal" clears it. No allocation is written: archived goals keep their saved figure as history but `reservedByAccount` skips them (`isActiveGoal`), which frees the money everywhere Available is shown. They drop out of the dashboard card and the transaction split field, sit in a Completed section at the bottom of the goals list, never fire Goal reached or Goal money spent, and `replaceGoalSplits` leaves their allocations alone when an old transaction is edited.
- **Colours** — `goalStatusColor()`: `≥ 100%` green `#4CAF50`; past `target_date` and under target red `#F44336`; otherwise the accent colour. Shared by the list screen and the dashboard card.
- **Alerts** — `findReachedGoals(prevGoals, currGoals)` in `goalCrossings.ts` judges each side against its own target with a strict under → at-or-over edge, so it fires once, and lowering a target to what is already saved counts. `notifyThresholdsCrossed()` in `features/transactions/postSaveAlerts.ts` runs it alongside the budget check after a transaction save (both `handleSave` and `handleSaveAndContinue`); `notifyGoalsReached()` is the goal half alone, used by `GoalMoveSheet` and by `GoalFormSheet` on save. Add any future post-save threshold check there rather than inlining it twice.
- **Old goals** — migration 016 converted category-based goals: category name/icon/colour become the goal's, the goal lands in the first account of its currency (else the first account), and it starts empty. Old JSON backups go through the same rule via `convertLegacyGoal()` in `legacyGoals.ts`; `isValidGoal` accepts both shapes.
- **Not covered** — recurring income carries no split, and transfers never touch buckets (a transfer out can leave Available negative; it renders red).

### Forecasts & trends
Two Dashboard charts in `features/forecast/`, both built from the stores (no schema, no settings key — nothing for backup/restore). Both cover `accountsInView` in `app/(tabs)/index.tsx`: the selected account, or every account in the primary currency. No FX, as everywhere else. The forecast line uses `react-native-gifted-charts`; the trend bars are plain flex Views (one equal-width column per month, axis from `niceAxis`), after months with data went missing from gifted-charts' `BarChart` inside the carousel (root cause not pinned down).

- **Charts carousel** — Spending by Category, Cash Forecast and Income vs Expenses are pages of one `DashboardCard` carousel (`useCarousel`), so they take one card's height. A page is added only when it has content (spending this period; forecast when not a past period and cash accounts are in view; trend when `useCashflowTrend` is non-null), and the card is hidden when no page qualifies. The `ScrollView` uses a negative horizontal margin to span the card edge to edge, and each page pads itself; chart components take `width` from the Dashboard rather than measuring the window.
- **Cash Forecast** (`CashForecastChart`, `balanceForecast()`) — **cash accounts only**: investments have no market-value history, so projecting them would be invented. Hidden when nothing cash is in view and on past periods. Past points are `accountFlowAsOf` every 7 days up to today. A future point = flow as of that date (so future-dated entries land on their day) + `scopeDelta` of every recurring occurrence up to it (`expandOccurrences`; a transfer counts only when one side is in view) + `dailyTrend × days`. The Y axis comes from `niceAxis()`: round bounds near the data, not zero, so small moves on a large balance show — which is why it must keep its labels, or the bottom of the chart reads as running out of money.
- **`dailyTrend`** — average daily net of **hand-entered** transactions over the last 90 days (rows with a `recurring_transaction_id` are skipped, since the schedule already adds them), divided by the days of history when shorter. `null` under 14 days (`MIN_TREND_DAYS`), and the card then says it is using recurring items only. One-off transfers are not extrapolated.
- **Income vs Expenses** (`CashflowTrendChart`, `useCashflowTrend`, `monthlyCashflow()`) — grouped bars for the 6 months ending at the selected month (12 months of the year in year mode). Income and expense bars count transactions only, like the Income/Expense summary cards. **With one account selected**, that account's transfers are added as grey caps — transfers in on top of the income bar, out on top of the expense bar (`monthlyCashflow`'s `transferView`, amounts via `getTransferSide`) — with a colour key and a "Transfers in / out" detail line. Across several accounts transfers are left off: between accounts in view they are the same money twice. Tapping a month shows its In/Out/Net; Net, "Avg saved" and the savings rate stay transactions-only, because moving money is not earning or spending it (transfers do count as activity, so an account fed only by transfers still gets a chart). `cashflowSummary()` averages from the first month with activity up to the current month, so months before the user started and future months don't drag "Avg saved / month" or the savings rate toward zero.
- The Dashboard loads `useRecurringStore` in its focus effect; before this, only `RecurringListScreen` filled it.

### PDF Statements
Settings → Data → **Export Statement** opens `StatementSheet`: pick All or one account and a range (default the last 12 months, `defaultStatementRange`), and it renders a bank-style PDF. On Android it is saved straight into the export folder, the same one Export Data uses (`saveToExportFolder`, which asks for the folder once and remembers it as `export_directory_uri`); on iOS it opens the share sheet, which has Save to Files.

- **Built from the stores**, not the DB — `useTransactionsStore` / `useTransfersStore` already hold every row. No schema or settings key, so nothing to add to backup/restore.
- **One section per account**: opening balance (`accountFlowAsOf` with `endExclusive: start`), every transaction and transfer in `start..end` inclusive with a running balance, closing balance. Balances are flow, so investment accounts show the amount invested, with the current market value as a footnote.
- **Transfers are rows** ("Transfer to/from X", via `getTransferSide`) so the running balance reaches the closing balance. The **summary** (income, expenses, net, by category) counts transactions only, per currency — no FX, same rule as everywhere else.
- **All accounts** skips accounts with no rows and a zero opening balance; a single chosen account always gets its section.
- **Rendering**: `renderStatementHtml` is pure and always uses the light `THEMES.white` palette (print-friendly) plus the user's accent, number format and date format. Every user string goes through `escapeHtml`, and colours must be plain hex. `exportStatementPdf` embeds LilitaOne and the app icon as base64 (both optional), prints A4 (`margins` on iOS, which ignores CSS `@page` margins), and moves the file to `its-a-my-money-statement-{start}_{end}.pdf` in the cache directory.

### Cloud Backup (Google Drive)
Automatic backups to Google Drive using the same JSON format as manual export.

- **Auth**: `@react-native-google-signin/google-signin` with `drive.file` scope (only accesses files the app creates)
- **API**: Plain `fetch()` to Google Drive REST API v3 — no heavy SDK
- **Storage**: Single file (`its-a-my-money-backup.json`) in a dedicated folder (`It's a My Money! Backups`), overwritten each backup
- **Trigger**: `useAutoBackup` hook listens to `AppState` changes. When the app comes to foreground and the chosen interval has elapsed (a day, a week, or a calendar month — `isBackupDue` in `backupSchedule.ts`), it triggers a backup
- **Notifications**: `expo-notifications` shows local notifications for backup start/completion
- **State**: `useBackupStore` (Zustand) holds backup state; persisted in SQLite `settings` table as key-value pairs
- **UI**: `GoogleDriveSection` component in Settings — connect/disconnect, frequency picker, backup now, last backup time

Backup settings stored in SQLite: `google_drive_enabled`, `google_email`, `google_drive_folder_id`, `google_drive_folder_name`, `backup_frequency`, `last_backup_at`.

### Backup/Restore contract

Both manual JSON export/import and Google Drive backup share one code path. Whenever the schema or settings keys change, the round-trip must be updated in lockstep or restoring a backup will silently drop data (or reject the file).

**Categories are merged on import, not replaced**: one with the same type and name takes the backup's icon and colour, and categories the backup lacks are kept.

**When you add a new SQLite table** (the `goals` table in migration 015 and `goal_allocations` in 016 are worked examples — follow what they touch, including the `goalIdMap` remap in `importAll`):
1. **`features/settings/exportData.ts`** — add a `SELECT` for the table and a new field on `ExportJson`
2. **`db/index.ts`** — add the field to the `ExportData` interface (optional, for backwards compat with old backups) and a wipe + re-insert step in `useImportDb().importAll`, remapping any foreign keys (`category_id`, etc.) via the existing `categoryIdMap` / `recurringIdMap` pattern
3. **`features/settings/validation.ts`** — add an `isValid<Entity>` helper; treat the new array as optional in `isValidExport` so older backups still validate
4. **`features/settings/SettingsScreen.tsx` `doImport`** — reload the corresponding Zustand store after import, and clear it in `handleReset`
5. **Tests** — extend `features/settings/exportData.test.ts` and `validation.test.ts`

**When you add a new column to an existing table** — usually free if the table is exported via `SELECT *` (e.g., `accounts`), but explicit selects (`transactions`, `transfers`, budgets) need the new column in the SELECT, and the `INSERT` in `importAll` needs the matching column + bind parameter. Verify by exporting a row that uses the new column and round-tripping it.

**When you add a new user-preference settings key** (e.g., `date_format`):
1. **`features/settings/exportData.ts`** — read the key alongside the others, add to `ExportJson.settings`
2. **`db/index.ts`** — extend the `ExportData.settings` shape with the optional field
3. **`features/settings/SettingsScreen.tsx` `doImport`** — restore via `settingsDb.set(...)` + Zustand setter. This is the only place an import writes preferences, and only when "Restore preferences" is ticked: `importAll` never touches the `settings` table
4. **`app/_layout.tsx`** — load the key on boot
5. **`features/settings/useSettingsStore.ts`** — add field + setter, its default in `DEFAULT_PREFERENCES`, and its key in `PREFERENCE_KEYS` (Reset All Data deletes those rows; a missing row reads as the default)
6. **Tests** — update `exportData.test.ts` for the new key

**When you add a value to a union type** (a recurring frequency, a budget period): add it to the runtime array in `types/index.ts` — `RECURRING_FREQUENCIES`, `BUDGET_PERIODS` — never to a hand-written union. The types derive from those arrays and `features/settings/validation.ts` checks against the same arrays, so the two cannot drift. This is not theoretical: `'quarterly'` was added to the schema, the type, the form and the list screen but not to the validator, and every backup containing a quarterly recurring entry was rejected as corrupt — manual import and Google Drive restore alike.

**Settings keys that must NOT be exported** (device-specific): `google_drive_enabled`, `google_email`, `google_drive_folder_id`, `google_drive_folder_name`, `backup_frequency`, `last_backup_at`, `last_recurring_check`, `export_directory_uri`. Restoring these onto a different device would break OAuth state and timing.

**Schema version** stays at `1` — additions are made via optional fields so older backups still validate. Only bump the version on breaking changes.

### Environment Variables
Google OAuth credentials and EAS config are injected via environment variables, not hardcoded.

- **`.env.local`** — local env file (gitignored), see `.env.example` for template
- **`app.config.ts`** — dynamic Expo config reads env vars and exposes them via `extra`
- **`constants/google.ts`** — reads credentials from `expo-constants` at runtime

Required env vars:
- `GOOGLE_WEB_CLIENT_ID` — Google OAuth web client ID
- `GOOGLE_IOS_CLIENT_ID` — Google OAuth iOS client ID
- `GOOGLE_IOS_URL_SCHEME` — reversed iOS client ID for OAuth redirect
- `GOOGLE_ANDROID_CLIENT_ID` — Google OAuth Android client ID (for SHA-1 certificate matching)
- `EAS_PROJECT_ID` — EAS Build project ID (optional for local dev)
- `APP_VERSION` — set automatically in CI from git tag (defaults to `0.0.1`)

### Theming
`getColors(isDark)` in `constants/theme.ts` returns the full color set for light/dark mode. The tab bar, headers, and all screens share the same `bg` color — no separate header background.

Dynamic values (accentColor, etc.) cannot go in `StyleSheet.create` — use inline style overrides: `[styles.foo, { color: accentColor }]`.

### Shared Sheet Styles
All bottom sheet components share a common style library in `constants/sheetStyles.ts`. It exports `sheetStyles` — a `StyleSheet.create` object covering modal structure, labels, amount input, type toggle, account picker, date picker modal + year picker, text inputs, color/icon pickers, and action buttons.

Usage pattern in every sheet:
```tsx
import { sheetStyles } from '@/constants/sheetStyles';
// Only define sheet-specific overrides locally:
const localStyles = StyleSheet.create({ ... });
const styles = { ...sheetStyles, ...localStyles };
```

Do not duplicate any style already in `sheetStyles` — add it there instead. `constants/theme.ts` also exports `sheetErrorText` (used inside `sheetStyles` as `errorText`).

### Header
The shared header lives in `app/(tabs)/_layout.tsx` (not in individual screens). It contains:
- Screen title (left)
- **Account filter dropdown** — filters Dashboard and Transactions by account. Hidden on Accounts tab. State lives in `useUIStore` (`selectedAccountId`). Cleared by an effect in the same file when its account leaves the accounts store, and explicitly by reset and import (which can reuse account ids). Dropdown positioned at `insets.top + HEADER_HEIGHT` to avoid safe area overlap.
- Settings gear (right) — opens the settings overlay

### Gestures
- **Tab swipe**: `PanResponder` in `app/(tabs)/_layout.tsx`. Activates on clearly horizontal gestures (|dx|/|dy| > 2.5, dx > 30).
- **Sheet swipe-down**: `PanResponder` on the drag handle in each sheet. Downward drag (dy > 120 or vy > 0.3) dismisses the sheet.

### Delete UX
Swipe-to-delete on rows is **not used** — it conflicted with horizontal tab swipe. Deletion happens from inside the corresponding form sheet (transaction, transfer, account, budget, goal, recurring), using the shared `DeleteModal` in `shared/components/DeleteModal.tsx`. Category deletion in `SettingsScreen` cascades to recurring entries, transactions (and their goal splits), and budgets via the matching `removeByCategory` helpers in `db/index.ts`. Goals are not tied to categories.

### Transaction Filters (transactions.tsx)
All filter state is local to `TransactionsScreen` — nothing in UIStore.

- **`CategoryFilterBar`** — horizontal `ScrollView` of chips derived from the currently visible transactions. A **Transfers** chip is appended when an account is selected and transfers exist in the period. Multi-select; "All" resets. Includes a list/grouped view toggle (two icon buttons).
- **`CategoryGroupRow`** — collapsible row showing category icon, name, count, and net total. Expanded view renders individual transaction or transfer rows. Transfers use `category_id: -1` as a sentinel.
- Filter chain: `filteredTx` (period + account) → `categoryFilteredTx` (chip selection) → `mergedItems` / `categoryGroups`.
- Transfers are hidden in filtered list view and grouped view when a category filter is active and the Transfers chip is not selected.

## CI/CD

### CI (`ci.yml`)
Runs on every push to `main` and on all PRs. Runs `pnpm lint` and `pnpm typecheck`.

### E2E (`e2e.yml`)
Started by hand from the Actions tab, on any branch; run it before tagging a release. A `build` job gets an x86_64 release APK from `.github/actions/release-apk` and lists `e2e/flows/*.yaml`; then **every flow runs in its own job, on its own API 34 emulator, at the same time** (`E2E_FLOW` tells `e2e/run.sh` which one). A run takes about as long as the slowest flow, so adding a flow does not make it longer. The `screens` job sends its images to Argos (`ARGOS_TOKEN` secret). Each job uploads its report and screenshots as `e2e-results-<flow>`, and the `E2E` job passes only when every flow did: that is the check to require. Baselines come only from CI, because rendering differs between emulators.

**The native build is cached** under the app's native fingerprint (`@expo/fingerprint`, taken before prebuild: Expo config, autolinked native modules, config assets, React Native version). On a hit the cached APK is repacked with the current JS bundle (`@expo/repack-app --js-bundle-only`, re-signed with the cached debug keystore), about a minute instead of a nine-minute build; a miss runs prebuild + Gradle and caches the result. Actions caches are per branch and a branch can only read its own and `main`'s, so `e2e-build-cache.yml` runs on every push to `main` and builds only when the fingerprint changed.

**The emulator boots from a cached snapshot.** `.github/actions/emulator` is the one emulator configuration (API 34 `google_apis` x86_64, `pixel_7`). `e2e-build-cache.yml` creates a snapshot when none is cached, and caches it with the AVD and the system image; each flow job restores that and resumes the emulator with `-no-snapshot-save` instead of downloading the image and cold booting (about 80 s). A snapshot only loads on an identical device, so change the device only in that action, and bump the `-v` suffix of its cache key when you do. On a miss, or when a new emulator release refuses the snapshot, the job cold boots as before. The Gradle dependency cache is saved only from `main` for the same reason. A cache entry is never updated, so a new fingerprint, lockfile or snapshot key saves a new entry beside the old; `e2e-build-cache.yml` then deletes `main`'s stale ones (APKs and snapshots for other keys, all but the newest Gradle cache) to keep the repo under GitHub's 10 GB cache limit.

### Android APK build (`build-android.yml`)
Triggers on tag push (`v*`). Uses `expo prebuild --platform android --clean` + Gradle (no EAS account needed). Caches pnpm store and Gradle. Signs with keystore stored as GitHub secrets:
- `KEYSTORE_BASE64` — base64-encoded `.keystore` file
- `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`
- `GOOGLE_WEB_CLIENT_ID`, `GOOGLE_IOS_CLIENT_ID`, `GOOGLE_IOS_URL_SCHEME`, `GOOGLE_ANDROID_CLIENT_ID` — Google OAuth credentials
- `EAS_PROJECT_ID` — EAS project identifier

`APP_VERSION` is set automatically from the tag (e.g., `v1.2.0` → `1.2.0`).

Output APK is named `its-a-my-money-{tag}.apk` and attached to a GitHub release.

The workflow job requires `permissions: contents: write` to create releases.

**Release flow:**
1. Bump `version` in `package.json` to match the release
2. (Optional) Create a **draft** release on GitHub with the tag name and changelog
3. Push the tag: `git tag v1.x.x && git push origin v1.x.x`
4. Workflow builds the APK and creates/updates the release with the APK attached
5. If a draft release exists for the tag, the APK is uploaded to it

The `package.json` bump is cosmetic — `app.config.ts` reads `APP_VERSION`, which CI sets from the
tag, and never reads `package.json`. Keep it in step anyway so the repo does not claim a version it
is seven releases past, as it did through v1.7.0.

**The tag push is the publish.** `softprops/action-gh-release` is called with only `files:`, and its
default is `draft: false`, so uploading the APK flips an existing draft live — there is no separate
publish step to gate on. Have the notes final before pushing the tag. To get a real gate instead,
add `draft: true` to that step in `build-android.yml` and publish by hand afterwards.

**Release notes convention:** the release **name** is the tag (`v1.8.0`) or left empty — never a
descriptive title. `It's a My Money! — vX.Y.Z` is the **first line of the body**; putting it in the
name renders it as a subtitle under the tag, which does not match previous releases. Copy the shape
from the last release before writing new notes:

```
It's a My Money! — v1.8.0

## What's New in v1.8.0

### <Feature area>
- ...

---
Notes

- All data is stored locally on your device. Cloud backup is opt-in and only stores data in your own Google Drive.

---
Built with Expo + SQLite. Vibe coded with Claude Code.
```

Set this at creation time (`gh release create <tag> --draft --notes-file <file>` with no meaningful
`--title`). Two gotchas when correcting a draft after the fact: `gh release view <tag>` cannot find
a draft (GitHub's by-tag endpoint skips drafts), so address it by id via
`gh api repos/<owner>/<repo>/releases`; and confirm `tag_name` is still the real tag afterwards, or
the build's upload step will create a second release instead of attaching the APK to the draft.

### EAS Build
Used for development builds (replacing Expo Go, which cannot handle native modules like Google Sign-In). Configured in `eas.json` with `development` and `production` profiles. `expo-dev-client` is a dev dependency only.

## Monefy Migration

The Monefy backup format is a password-protected ZIP containing a CSV. Parser stub lives in `features/settings/monefy/`.
