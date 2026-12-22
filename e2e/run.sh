#!/usr/bin/env bash
# Runs the Maestro flows against a release APK on the connected Android emulators, splitting the
# flows between them when there is more than one. WIPES the app's data on those emulators.
# Start extra instances of one AVD with: emulator -avd <name> -read-only
#
# Usage: e2e/run.sh <apk> [maestro test options]
# Runs every flow in e2e/flows, or only the flow file in E2E_FLOW (e2e/flows/transfer.yaml).
set -euo pipefail

APP_ID=com.itsmariodias.itsamymoney
# Budgets, forecasts and recurring items depend on today's date, so it is always 17 June 2026, 12:00 UTC.
FIXED_TIME_MS=1781697600000
DEVICE_FOLDER=/sdcard/Download/e2e
E2E_DIR="$(cd "$(dirname "$0")" && pwd)"

if [[ $# -lt 1 || ! -f "$1" ]]; then
  echo "Usage: e2e/run.sh <apk> [maestro test options]" >&2
  exit 2
fi
apk=$1
shift

devices=$(adb devices | awk 'NR > 1 && $2 == "device" { print $1 }')
if [[ -z $devices ]]; then
  echo "Connect at least one emulator." >&2
  exit 1
fi
for device in $devices; do
  if [[ $(adb -s "$device" shell getprop ro.boot.qemu | tr -d '\r') != 1 ]]; then
    echo "$device is not an emulator. The flows delete the app's data, so they never run on a real device." >&2
    exit 1
  fi
done

for device in $devices; do
export ANDROID_SERIAL=$device

adb shell settings put global auto_time 0
adb shell settings put global auto_time_zone 0
adb shell su 0 cmd alarm set-timezone UTC
adb shell su 0 cmd alarm set-time "$FIXED_TIME_MS"

# A slow emulator can show "Pixel Launcher isn't responding" over the app. Hide such dialogs, and close
# one that is already open. If our own app crashes or hangs, its flow still fails.
adb shell settings put global hide_error_dialogs 1
adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS > /dev/null

# The confirmation message stays for Android's "Time to take action" setting, at least 2 s. After a
# tap Maestro waits for the screen to settle, which on a slow emulator can outlast 2 s, so give it 6.
adb shell settings put secure accessibility_interactive_ui_timeout_ms 6000

# A whole-number screen scale (480 dpi = 3x). At the default 2.625x, edges sometimes round to a
# different pixel, and Argos reports that as a change.
adb shell wm density 480

# An empty status bar is the same in every screenshot.
adb shell cmd statusbar send-disable-flag clock system-icons notification-icons

# Uninstalling first also allows an APK signed with a different key.
if adb shell pm list packages "$APP_ID" | grep -q "$APP_ID"; then
  adb uninstall "$APP_ID"
fi
adb install "$apk"

# The file picker reopens where it was last used, so start each run from its defaults.
adb shell pm clear com.google.android.documentsui
adb shell rm -rf "$DEVICE_FOLDER"
adb shell mkdir -p "$DEVICE_FOLDER"
adb push "$E2E_DIR/data/baseline.json" "$DEVICE_FOLDER/"
adb shell content call --uri content://media --method scan_volume --arg external_primary
done

device_count=$(grep -c . <<< "$devices")
shard_options=()
if [[ $device_count -gt 1 ]]; then
  shard_options=(--shard-split "$device_count")
fi

maestro --device "$(paste -sd, - <<< "$devices")" test ${shard_options[@]+"${shard_options[@]}"} "$@" "${E2E_FLOW:-$E2E_DIR}"
