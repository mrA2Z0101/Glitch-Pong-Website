# Haptics

The iPhone app taps and rumbles along with the match. The website has no haptics.

## What you feel

| Moment | Pattern |
|---|---|
| Your paddle returns the ball | A tap that gets harder and crisper as Heat rises |
| Your Power Strike return | A hard tap with a short buzz after it |
| The other paddle returns the ball | A faint tap |
| You dash | A low thud |
| You pick up a power-up | Two quick ticks |
| You score / you concede | Two rising taps / one dull buzz |
| Critical Heat | A steady low rumble for as long as it lasts |
| The Eye wakes | Three slow thuds and a buzz |
| The Eye's lids burst open | A slam and a long buzz, then a soft thud |
| The Eye throws at you | A sharp double tick |
| You block the Eye's shot / it gets past you | A hard tap / a long buzz |
| You survive the Eye | Three rising taps |
| Countdown 3, 2, 1 and GO | A light tap each, a harder one on GO |
| You win / you lose the match | A rising run of taps / a long dull buzz |
| An achievement unlocks | Two crisp taps |
| A menu button | A light tick |

Who counts as "you":

- Against the AI, the left paddle.
- In local two-player, both paddles, since the phone is shared. Every point feels like a score.
- Online, whichever side you were given.
- In AI vs AI and in the menu's demo rally, nothing plays.

## The setting

**Settings → Controls → HAPTICS**: OFF, LIGHT or FULL. LIGHT plays everything at about half strength. The choice is stored on the phone (`glitchPong_haptics_v1`) and is not part of the save code.

iOS also has its own switches. If the phone's system haptics are off, or it is in Low Power Mode, iOS may play nothing whatever the game asks for.

## Changing how something feels

Every pattern is one line in `PATTERNS` in `glitchpong-native.js`. A pattern is a list of events:

```js
dash: () => [tap(0, 1, 0.15), buzz(0.015, 0.6, 0.05, 0.1)],
```

- `tap(t, i, s)` is a single tap. `buzz(t, i, s, d)` lasts `d` seconds.
- `t` is when it starts, in seconds from the start of the pattern.
- `i` is intensity, 0 to 1.
- `s` is sharpness: 0 is a dull thud, 1 is a crisp tick.

Nothing in Swift needs to change for a new or retuned pattern. To play one from the game, call `haptic("name")` in `glitchpong-site.js`; it already checks that a match is on and that it isn't AI vs AI.

## How it works

- `ios-app/ios/App/App/GlitchHapticsPlugin.swift` is a small Capacitor plugin. It takes the list of events and plays it with Core Haptics. A pattern played with a key (only the Critical Heat rumble has one) can be stopped early.
- `glitchpong-native.js` is the only file that talks to the plugin. On the website the plugin isn't there, so every call does nothing.
- The Critical Heat rumble is a 1.05-second buzz that the game starts again every second, and stops when Critical Heat ends, a point is scored or the game is paused.

`tests/native.test.mjs` covers the JavaScript side with a stand-in plugin, and checks that the Swift plugin declares the same method names the JavaScript calls. It does not run any Swift, and no test can tell you how a pattern feels: that needs a real iPhone. The simulator has no haptics.
