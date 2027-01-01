# storm-bar

**Desktop apps on mobile made easy**

A bottom bar for desktop environments, similar to the one on Android phones. It makes multitasking easy with simple taps and finger swipes on classical desktops such as XFCE, Windows, KDE, GNOME and macOS. It looks and behaves the same on all of them.

## The bar

Four buttons, in this order: **Home, Multitasking, Window, Back**.

The bar sits at the bottom of the screen and is 48 px high. The open apps are a second row of the same height directly above the buttons, which shows up when it is needed or stays visible all the time (see Multitasking).

The bar behaves like the navigation bar with buttons on Android:

- **Normally** it is always visible and its space is reserved. A maximized window fills the screen down to the bar and never covers it.
- **When an app goes fullscreen itself** (a video, a game, F11 in a browser), the bar hides. Swiping up from the bottom edge (the lowest 20 px), or pushing the mouse pointer against it, shows the bar over the app for 3 seconds, then it hides again. Pressing a button or moving the mouse pointer over the bar keeps it for another 3 seconds. An open app row keeps it too. The bar comes back for good when the app leaves fullscreen or another window takes its place.

The bar is made for touchscreens first, but it also works with a mouse and a touchpad: a click is a tap, and press and drag is a swipe.

### Look

The bar has three styles, to choose in the settings:

- **Transparent** (the default): floating capsules of frosted glass, one for the buttons, one for the app row and one for the titles. The screen behind them shines through, blurred. What is pressed or picked lies under a white lens, and the pressed icon and the picked title are red.
- **Light:** one warm white sheet with round upper corners and a soft tile for every button, app and title. What is pressed or picked turns red with dark content, and a pressed button also gets round and wider, while its neighbors make room.
- **Dark:** the same shapes as light on a dark blue-gray sheet, with slightly lighter tiles and a softer red.

All styles have the same sizes, places and touch areas, so a style never changes a gesture. The red is the one of the app icon.

The app row and the titles belong to the bar: same width, same material and no free space between the rows. What is picked differs in shape or brightness too, never only in color. The cross of a thrown icon is on a red tile, and the titles fade because all of these windows go.

In the desktops view of Home, the picked desktop is whole and stands out, with a white frame in the transparent style and rounder corners in the other two.

With the transparent style, a light strip lies behind the capsules while the current window is maximized or fills a side, so that no piece of the wallpaper is left over below it.

#### Normal and e-ink screens

Another setting says what kind of screen it is. Every style has a version for both.

- **Normal:** depth, soft colors and short motion, at most 0.18 s. A pressed button changes at once, without motion. Motion never delays a gesture or moves a touch area, and a system that asks for less motion gets none.
- **E-ink:** the same shapes in black, white and a few grays, without transparency, shadows and motion, because e-ink shows them as smudges and ghosting. Outlines replace depth. A pressed button turns black, or white in the dark style. What is picked has a thick outline. In the transparent style it has a gray lens, and a picked title also a dot. App icons turn gray with a thin contour. The desktops view is white in every style, so the screen doesn't flash black.

### Home

- **Tap:** hides the current window. The next window becomes the current one, so more taps hide the windows one by one. With the app row of Multitasking open, a tap only closes the row.
- **Double tap:** hides all windows of the current desktop and shows the desktop. With the app row open, it closes the row too.
- Home doesn't wait for a second tap: the first one hides the current window at once, and a quick second one hides the rest. Only the order of use waits: the next window counts as the one used last when no second tap comes, so a double tap leaves the order as it was.
- **Swipe up and keep the finger down:** shows the virtual desktops stacked one above another, with desktop 1 at the bottom. They overlap, so that all of them fit: the picked one is whole, and the top of each other one is visible. Each one has its number next to it, highlighted for the picked one. The current one is picked first. Move up or down to pick another one (see Picking), and lift the finger to switch.

### Multitasking

Switches between the open apps. Their icons are the second row of the bar. The windows stay visible above it, so there is no new screen to get used to before switching.

- **Touch:** the row is there as soon as the finger touches the button.
- **Quick slide up and release:** switches to the other window of the current app, the one used before. Doing it again switches back. If the app has only one window, nothing happens.
- **Quick slide to the left and release:** switches to the previous app, to the window used last in it. Doing it again switches back.
- **Slide and keep the finger down:** picks any other window. Up and down always means the windows of an app, left and right always means apps: up starts with the other window of the current app, left with the previous app and right with the older ones (see Picking). Lift the finger to open the picked window. On the current window this changes nothing.
- **Tap:** leaves the row open, so that an icon can be tapped (see below).
- **Double tap:** does the same as the quick slide to the left. It first waits for a possible third tap, so the slide is the faster way.
- **Triple tap:** switches the app row between always visible and only on touch (see Always visible row). It never switches apps on the way.

The two quick slides matter most. They work without looking, because what they open is always in the same place: the current app is right above the thumb and the previous one is to its left.

#### App row

- The icons line up with the buttons: the current app is exactly above Multitasking, and the previous app is to its left, exactly above Home. The older ones follow to the right, most recent first, so the next one is above Window. Windows from all virtual desktops are included, and opening one switches to its desktop.
- The last place at the very right belongs to a gear, which opens the settings (see Settings). It is exactly above Back as long as at most one app follows the one above Multitasking.
- With more apps, the icons above Home and Multitasking keep their places. The others and the gear move closer together, evenly spaced up to the right edge of the screen. They are 32 px wide, and get smaller when there is less than 36 px for each. So all of them are always in sight and nothing has to scroll. Even ten apps on a 360 px wide phone are still 23 px apart.
- When no window is visible on the current desktop, there is no current app. Then the app used last is above Multitasking, and the place above Home is empty. Both quick slides and the double tap open the window used last in it, so after a double tap on Home they bring back the window that was the current one before.
- When only one app is open, its icon is above Multitasking and there is no previous app. The quick slide to the left and the double tap go to its other window then, like the slide up.
- An app with several windows shows how many it has, in a small circle at the corner of its icon.
- Without open windows the row has only the gear. It opens and closes with a tap on the button all the same.

#### Titles

The thumb covers the icons, so while an app is picked, the bar grows upwards and shows the titles of its windows, one per row: the app's icon and name, the number from the second window on, and the page or document that is open. The most recent window is at the bottom. When there are several, the picked one is highlighted like its icon. The icons stay where they are. The titles always cover the windows and never resize them.

A title is 32 px high. With many windows the titles get lower, so that all of them fit and a strip of the screen stays free above them. A text that is too long ends with three dots.

#### Open row

- **Tap an icon:** opens the window used last in that app. An icon is picked as soon as the finger touches it, so its titles show which window that is. The current app is already there, so if it has several windows, a tap on it keeps their titles open to tap one. Another tap on the icon closes them.
- **Throw an icon away:** slide up on it to close the whole app, with all its windows, also those on other desktops. The icon follows the finger. After 48 px it turns into a cross, which means that letting go closes the app. The highlight of a single title disappears then, because all of its windows go. Before that, it drops back and nothing else happens. Only the distance counts, not the speed, so a short quick flick never closes anything. The 48 px are counted after the first 10 px that start the gesture, so it takes about 1 cm of finger travel. The apps after the closed one move to the left and fill the gap. If it was the current app, the next visible window becomes the current one. Closing the last app also closes the row. A single window is closed with the X in its title bar.
- Tapping outside the row, the button again or Back closes it and does nothing else. The Window button closes it too, and acts on the current window as usual.
- When a window opens or closes by itself meanwhile, open titles close, and the row or the settings stay.

#### Always visible row

The row can stay visible all the time. This is a setting, and it is off by default. A triple tap on Multitasking switches it too.

- **Off:** the row appears when Multitasking is touched, as described above. It covers the windows and doesn't resize them.
- **On:** the row is always there and belongs to the bar. Its space is reserved, so the bar is 96 px high and a maximized window ends above the row. The row is also there, with only the gear, when no window is open, and it hides and comes back together with the buttons when an app is fullscreen.

With the row always visible, an icon can be tapped or thrown away at any time. All gestures on the buttons stay the same, except that a tap on Multitasking has nothing to open. Only the titles can be open or closed, by a tap on the current app if it has several windows, and the settings, by a tap on the gear. Both close like an open row.

When the row is switched on or off, the windows adapt at once, also the hidden ones and those on other desktops. Maximized windows and windows thrown to a side fill the new free space. All others keep their size and their place, and only move up if less than 64 px of them would stay visible above the bar. So every title bar stays within reach.

### Window

Acts on the current window, except for the triple tap, which arranges all windows of the current desktop.

- **Tap:** maximizes the window, or restores it if it is already maximized. If the app went fullscreen itself, a tap only ends that. All the other actions of this button end it too.
- **Double tap:** makes the window full width and 75% of the screen height, centered vertically between the top of the screen and the bar. An always visible app row doesn't count as screen here.
- **Triple tap:** cascades the windows (see below).
- **Press and move:** grabs the window as soon as the finger moves a little (10 px) in any direction, with no waiting. The window moves exactly as much as the finger and doesn't jump when it is grabbed. Lifting the finger drops it. The window stops at the top of the screen, and at least 64 px of it stay visible at the other sides. Past that it waits and follows again as soon as the finger turns back, so to move a window far down, push it up to the top first, then move down. A maximized window keeps its size while it is moved, and a tap puts it back in place.
- **Throw:** flick the finger and let go to throw the window to a side of the screen. A short flick right from the button is enough. Up gives it the top half, down the bottom half, left the left half and right the right half. Only a real flick throws (see Flicks). After a normal move, even a fairly fast one, the window stays where it was released. Dragging a window by its title bar works the same way.

### Back

Works like the back and forward side buttons on some mice.

- **Tap:** back.
- **Double tap:** forward.

## Window cascade

Shows up to 5 windows of the current desktop at once, hidden ones too, so that the top border of each one is visible and easy to tap.

- Every window gets the double-tap size: full width, 75% of the screen height.
- The most recent window is in front and the lowest, right above the bar, also when it is the only one. It starts exactly at the left edge of the screen, so all of it is visible.
- Each older window sits behind the next one, slightly higher and 12 px further right. The oldest is at the top of the screen. Older windows keep their full width, so their right side runs past the edge of the screen and is not visible.
- The vertical step is the free height divided evenly between the windows. With 5 windows on a 1080p screen that is about 55 px, or 52 px with an always visible app row, enough for a title bar.
- With more than 5 windows, the 5 most recent are cascaded and the rest are hidden, like with a tap on Home.

## Settings

A tap on the gear at the end of the app row opens all settings in a popup right above the row, within reach of the thumb. So nobody has to know about a file or an option. Another tap on the gear closes only the popup. A tap outside, Back or any other button closes it together with the row. An icon of the row that is touched shows its titles instead.

Each change applies at once, also to the popup itself, and the bar remembers it. Only the size and the bottom margin wait until the popup closes, because they would move its buttons away from under the thumb.

- **Style:** transparent, light or dark (see Look). Transparent by default.
- **Screen:** normal or e-ink. Normal by default.
- **Always show apps:** keeps the app row visible. Off by default.
- **Vibration:** on by default (see Haptics).
- **Cover the bottom panel:** off by default (see On a real desktop).
- **Size:** automatic, or a fixed one from 1x to 4x.
- **Bottom margin:** 0 to 48 px, in steps of 8 (see On a real desktop).

The popup is as wide as the bar on a phone and at most 372 px on a larger screen. A line is 44 px high, or less when the screen is too low for all of them. The last three settings have nothing to change in the prototype, so there they are only remembered.

## One-hand use

Every gesture that starts on the bar must work with the thumb of the hand that holds the device, without reaching across the screen. That is why gestures start after a few millimeters, count movement and not position, and never make the thumb wait or travel to its target. New gestures have to follow the same rule.

Only one finger controls a gesture, and other touches don't disturb it. The buttons always react: a press on them takes over from a finger or a hand that is already resting on the screen or on the app row, and lifting that hand later does nothing. The app row takes over from the screen in the same way. Between two fingers on the buttons, or two on the app row, the first one wins.

When the app row is visible, the buttons also react to touches up to 8 px above them, where the icons begin. So a slide that starts a bit too high still works.

## Picking

Sliding up from Multitasking or Home picks a window or a desktop with one thumb, using small moves like on a gamepad D-pad. The finger stays near the bar and never has to reach the thing it picks.

- Picking starts after 10 px up, the same small distance that starts every gesture, and on Multitasking also after 10 px to the left. Every further 24 px (about 4 mm) is one step, no matter where on the screen the finger is.
- The slide that starts it is not counted, even a long one. The steps begin when the finger slows down or turns sideways. It is still getting faster when picking starts, so it has 40 ms to reach its speed.
- On Home, slowing down means less than 0.4 px/ms.
- On Multitasking both quick slides have to pick the right window every time, also when the thumb moves slowly, at a slant or in an arc. So the limit is only 0.25 px/ms, and as long as the slide is quick, only the line from where the finger was pressed to where it is now counts: up or to the left, whichever is more. Down and right are less important, so a slide up may go up to twice as far to the right as up, and a slide to the left up to twice as far down as to the left.
- A quick slide also has to pick the window used last. A slow one, like 50 px in 250 ms, would already reach the next window. So on Multitasking, steps up and down only count from 0.35 s after picking started. Steps to the sides count at once.
- A slide to the right is counted from the press: 24 px pick the first older app, 48 px the second. A clear turn to the right after a slide up works the same way, so a quick hook up and right picks the first older app.
- Moving down picks nothing. Lifting the finger before anything is picked leaves the row open, like a tap.
- Only the stronger direction counts, so a slightly slanted move still goes straight.
- Going back takes the same 24 px, counted from where the finger turned. At the end of a row or column nothing more happens, and moving back works at once. Coming back to an app picks the same window of it again.
- A thumb rolls a little when it lifts. A step made by this roll (in the last 50 ms, with less than 10 px of movement) is taken back, except the step to the right that started picking.
- To cancel, go back to the current window or desktop. After a slide to the side that is the way back to the current app, after a slide up it is one step down. On Home the current desktop is picked first, so lifting the finger right after the swipe changes nothing.

## Flicks

A flick throws a window to a side of the screen. A short flick of the thumb is often slower than a fast move, so speed alone can't tell them apart. What counts is how the finger leaves the screen: a flick lifts while speeding up, a move lifts at a steady speed or slows down first.

- The bar compares the speed of the last 40 ms with the average speed of the last 0.4 s in the same direction. The time before the press counts as rest.
- It is a flick when the end is at least 0.25 px/ms faster than that average. So a small flick works from rest, after a pause and out of a move. A window that has been dragged at a steady speed for at least 0.4 s stays where it is released, no matter how slow or fast, even if the finger is still moving when it lifts. A shorter drag still counts from rest, so a quick one throws.
- After resting for 50 ms before lifting it is never a flick.
- The direction is the stronger one of the last 40 ms.

Some touchscreens hide the first few pixels of a movement and report them late. If the first movement comes more than 50 ms after the press, it counts as made in the last 50 ms. Otherwise a flick after holding the button would look slow.

## Haptics

On devices that can vibrate, the bar can be used by feel:

- **Short tick (15 ms):** a button is pressed, picking starts, every step while picking, an app closed with its icon, a window thrown to a side, and a changed setting. No tick while moving means there is nothing further that way.
- **Stronger pulse (40 ms):** a window is grabbed and starts following the finger.

## Tap detection

- The finger may drift up to 10 px during a tap, so a sloppy tap still counts. Holding the button longer is still a tap. Sliding further without starting a swipe cancels it.
- The bar counts the taps first, then runs one action. A double tap never triggers the single-tap action on the way, except on Home and Multitasking (see below).
- It waits 0.25 s for the next tap, from lifting the finger to the next press. A second tap can be as slow as it wants.
- When no further tap is possible, it acts at once. Home acts on every tap at once, because its double tap only continues what the first tap started. Multitasking shows or closes the row at once with the first tap, and only waits after the second one. Pressing anything else or starting a swipe also ends the wait, and the counted taps run first, so they never hit another window.

## On a real desktop

- **Settings** are also in one TOML file, for those who like to edit it. It applies as soon as it is saved, and the popup writes to it.
- **Nothing of the desktop changes.** The bar never edits the settings of the desktop, its panels or its shortcuts. It only lies on top and reserves its space, so quitting or removing it leaves the desktop as it was.
- **Bottom margin:** lifts the bar above the edge, for devices that use the edge for their own swipes, like Android. The strip below continues the background of the bar, but ignores touches. It is 0 by default. Over a fullscreen app the strip hides together with the bar, and the swipe that shows the bar can start up to 20 px above the strip.
- **Panels of the desktop:** they all stay, and windows end at them. The bar sits right above a panel at the bottom. A setting lets the bar cover that panel instead, without changing it.
- **On-screen keyboard:** the bar stays visible right above it.
- **Desktops view:** each window is a simple drawing in its real place, an outline with its icon and title, because desktops don't draw the windows of the other virtual desktops.
- **Vibration** works by itself where the device allows it, and can be switched off.

### XFCE

The first version runs on X11, on XFCE in Termux with Termux:X11 in direct touch mode. It has every feature of the prototype. Remote desktops and Windows come after it.

- **Glass:** the window manager can't blur what is behind a window. So the capsules of the transparent style let only a little of it through, and text on them stays readable over anything.
- **Without the compositor of XFCE** nothing can be transparent. Then every style keeps its round shapes, but is solid and has a thin outline instead of a shadow. Switching the compositor on or off applies at once.
- **No motion:** views appear and close at once in every style, so a slow device keeps up with the finger.
- **Size:** the bar follows the window scaling of XFCE. The settings can set another size.
- **Back and forward** press the side button of the mouse in the middle of the visible part of the current window.
- **Names in the app row:** windows of one app are counted from the second one on, like "Files 2", and the title of the window follows.

## Values

The sizes and times to tune are in `ui/config.js`. They are starting points for a real device: to try another value, add it to the address of the prototype, like `?stepPx=20&tapWaitMs=300`. The fixed sizes of the look are in `ui/apps.js`, `ui/popup.js`, `ui/desktops.js`, `ui/bar.css` and `ui/popup.css`. What makes a style is in `ui/transparent.css` and `ui/tiles.css` (light and dark).

## Open questions

None right now.
