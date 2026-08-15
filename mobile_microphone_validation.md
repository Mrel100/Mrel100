# Mobile Microphone Permission Validation

This checklist validates the optional voice-input enhancement without treating it as required for access to Peace With Prince. Complete it on the published HTTPS site; microphone access is commonly restricted on insecure origins or in-app browsers.

| Platform | Scenario | Expected result |
|---|---|---|
| iOS Safari | First voice attempt | The browser requests microphone permission. On approval, dictated words are inserted into the active chat or journal field. |
| iOS Safari | Permission denied | The app shows a calm inline permission message and leaves typing and Send available. |
| iOS Safari | No speech / cancel | The app shows a non-blocking retry-or-type message; no chat error or data loss occurs. |
| Android Chrome | First voice attempt | The browser requests microphone permission. On approval, dictated words are inserted into the active field. |
| Android Chrome | Permission denied | The app explains that microphone access is off and preserves the typed alternative. |
| Android Chrome | Background / interruption | Returning to the app leaves the composer usable; a new voice attempt can be started. |

> Record the device model, OS version, browser version, permission outcome, and pass/fail result. Do not include reflection text or personal information in the test record.

## Release Gate

Voice input is an enhancement, not a prerequisite. Approve release only when all denial, interruption, and typed-fallback scenarios pass on at least one current iOS Safari device and one current Android Chrome device.
