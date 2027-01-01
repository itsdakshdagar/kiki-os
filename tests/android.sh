#!/bin/bash
# Installs the Android app on a simulated phone, opens it, puts it away, brings it back, switches the wake word on, and fails if anything crashed.
set -e; mkdir -p photos; APP=dev.kikios.app
adb install KIKI-OS-simulated.apk; adb shell pm grant $APP android.permission.RECORD_AUDIO; adb shell pm grant $APP android.permission.POST_NOTIFICATIONS
adb logcat -c; adb shell am start -W -n $APP/.MainActivity; sleep 20; adb exec-out screencap -p > photos/android-open.png
adb shell input keyevent KEYCODE_HOME; sleep 2; adb shell am start -W -n $APP/.MainActivity; sleep 5; adb exec-out screencap -p > photos/android-back.png
# The wake word, started the way the app starts it: the name is saved, then the listener runs and fetches its words once.
adb root; adb wait-for-device; sleep 3; HOME_DIR=/data/data/$APP; OWNER=$(adb shell stat -c %u $HOME_DIR | tr -d '\r')
adb shell "mkdir -p $HOME_DIR/shared_prefs && echo '<map><string name=\"name\">Kiki</string></map>' > $HOME_DIR/shared_prefs/wake.xml && chown -R $OWNER:$OWNER $HOME_DIR/shared_prefs && restorecon -R $HOME_DIR/shared_prefs"
adb shell am force-stop $APP; adb shell am start -W -n $APP/.MainActivity; sleep 5; adb shell am start-foreground-service -n $APP/.Wake
for i in $(seq 1 30); do sleep 5; if adb logcat -d -s kiki | grep -q listening; then break; fi; done
adb logcat -d -s kiki; adb logcat -d -s kiki | grep -q listening || { echo "The wake word did not start listening."; exit 1; }
sleep 15; adb exec-out screencap -p > photos/android-wake.png; adb shell dumpsys activity services $APP | grep -q "\.Wake" || { echo "The wake word stopped by itself."; exit 1; }
adb shell pidof $APP; if adb logcat -d | grep -A3 -E "FATAL EXCEPTION|Fatal signal" | grep -F "$APP"; then exit 1; fi; echo "The app opened, went away, came back and listens for its name."
