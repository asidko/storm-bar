# storm-bar

A bottom bar for desktop environments, similar to the one on Android phones. It makes multitasking easy with simple taps and finger swipes on classical desktops such as XFCE, Windows, KDE, GNOME and macOS. It looks and behaves the same on all of them.

## The bar

Four buttons, in this order: **Home, Multitasking, Window, Back**.

The bar sits at the bottom of the screen, is 48 px high and behaves like the navigation bar with buttons on Android:

- **Normally** it is always visible and its space is reserved. A maximized window fills the screen down to the bar and never covers it.
- **When an app goes fullscreen itself** (a video, a game, F11 in a browser), the bar hides. Swiping up from the bottom edge (the lowest 20 px), or pushing the mouse pointer against it, shows the bar over the app for 3 seconds, then it hides again. Pressing a button or moving the mouse pointer over the bar keeps it for another 3 seconds. The bar comes back for good when the app leaves fullscreen or another window takes its place.

The bar is made for touchscreens first, but it also works with a mouse and a touchpad: a click is a tap, and press and drag is a swipe.

### Look

There is one look for normal and e-ink screens: a black bar with white line icons, solid colors, strong contrast and clear outlines. There is no transparency, blur, shadow or animation, because e-ink shows them as smudges and ghosting. A pressed button turns white with a black icon.

The views that the bar opens have a white background, so an e-ink screen doesn't flash black. Every window is a card: a title with the app's icon and name, and a picture of the window's content below it. From the second window of an app on, the title also shows the window's number. Titles are never covered by other cards, and a name that is too long ends with three dots. The picked window or desktop is in front, with a black title and a thick black outline. A thin white line inside the outline makes it stand out from dark content too.

### Home

- **Tap:** hides the current window. The next window becomes the current one, so more taps hide the windows one by one. With the Multitasking view open, a tap only closes the view.
- **Double tap:** hides all windows of the current desktop and shows the desktop. With the Multitasking view open, it closes the view too.
- Home doesn't wait for a second tap: the first one hides the current window at once, and a quick second one hides the rest. Only the order of use waits: the next window counts as the one used last when no second tap comes, so a double tap leaves the order as it was.
- **Swipe up and keep the finger down:** shows the virtual desktops stacked one above another, with desktop 1 at the bottom. They overlap, so that all of them fit: the picked one is whole, and the top of each other one is visible. Each one has its number next to it. The current one is picked first. Move up or down to pick another one (see Picking), and lift the finger to switch.

### Multitasking

- **Tap:** shows all open windows side by side in a horizontal row, like recent apps on Android. Windows of the same app are stacked in one column. The current app is on the left, and the others follow to the right, most recent first. Windows of the same app overlap like a cascade: the most recent one is the lowest and in front, and 25% of each older window's height is hidden behind the next one. With many windows the cards get lower, so the whole stack fits. A row that is narrower than the screen is centered. Swiping sideways scrolls the row, and tapping a window opens it. Tapping Multitasking again, Back (once or twice) or the empty space closes the view. The Window button closes it too, and acts on the current window as usual. Without open windows nothing happens.
- Windows from all virtual desktops are included. Picking one switches to its desktop and brings it to the front.
- The apps keep their order while the view is open. After closing a window, the next window of the same app takes its place. When the app has no more windows, the apps after it move to the left and fill the gap.
- **Swipe a window up** in this view to close it, like on iOS. The window follows the finger. A flick closes it (see Flicks), and so does a slow swipe that goes at least 40% of the card's height: from there on the title is black with a cross, which means that letting go closes the window. Otherwise it drops back. Closing the last window also closes the view.
- **Double tap:** switches to the previous app, to the window used last in it. Another double tap goes back, so it flips between two apps. If only one app is open, it switches to that app's previous window. When no window is visible on the current desktop, it brings back the one used last, also from another desktop. After a double tap on Home that is the window that was the current one before.
- **Swipe up and keep the finger down:** shows the same windows, but the apps overlap like a fan of cards, so all of them fit on the screen (see Fan of cards). The current window is picked first, or the one used last when no window is visible on the current desktop. Move right for the next app and up for the next window of the same app, left and down to go back (see Picking). Coming back to an app picks the same window of it again. Lift the finger to open the picked window.

#### Fan of cards

It has to be clear at a glance which window is picked and what comes next in every direction, also with many apps.

- Only the picked app is open and shows its cards in full width, the same width for every app. The others share the rest of the screen evenly. With less than 104 px for each, they are folded to strips, just wide enough for the app's icon and the name below it, turned on its side. With more room, like next to a single other app or on a wide screen, they show the left part of their cards.
- With more apps the strips get narrower first, from 48 down to 24 px, then the cards, down to 104 px, and only then the strips again.
- The picked window is in front of the others of its app. The ones below it show their title at the bottom, so it isn't covered. Nothing else moves while picking up and down.
- In a folded app with several windows, the one that gets picked when coming back to the app shows its name. The others show only their icon, and their number from the second window on.
- A single app, or a few folded ones, are centered on the screen.

### Window

Acts on the current window, except for the triple tap, which arranges all windows of the current desktop.

- **Tap:** maximizes the window, or restores it if it is already maximized. If the app went fullscreen itself, a tap only ends that. All the other actions of this button end it too.
- **Double tap:** makes the window full width and 75% of the screen height, centered vertically between the top of the screen and the bar.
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
- The vertical step is the free height divided evenly between the windows. With 5 windows on a 1080p screen and a 48 px bar, that is about 55 px, enough for a title bar.
- With more than 5 windows, the 5 most recent are cascaded and the rest are hidden, like with a tap on Home.

## One-hand use

Every gesture that starts on the bar must work with the thumb of the hand that holds the device, without reaching across the screen. That is why gestures start after a few millimeters, count movement and not position, and never make the thumb wait or travel to its target. New gestures have to follow the same rule.

Only one finger controls a gesture, and other touches don't disturb it. A hand that rests on the screen next to the bar doesn't block the buttons.

## Picking

Swiping up from Multitasking or Home picks a window or a desktop with one thumb, using small moves like on a gamepad D-pad. The finger stays near the bar and never has to reach the thing it picks.

- The view opens after 10 px up, the same small distance that starts every gesture. Every further 24 px (about 4 mm) is one step, no matter where on the screen the finger is.
- The swipe that opens the view is not counted, even a long one. The steps begin when the finger gets slower than 0.4 px/ms or turns sideways. It is still getting faster when the view opens, so it has 40 ms to reach that speed.
- Only the stronger direction counts, so a slightly slanted move still goes straight.
- Going back takes the same 24 px, counted from where the finger turned. At the end of a row or column nothing more happens, and moving back works at once.
- A thumb rolls a little when it lifts. A step made by this roll (in the last 50 ms, with less than 10 px of movement) is taken back.
- To cancel, go back to the window or desktop that was picked first, or just lift the finger right after the swipe: the current one stays.

## Flicks

A flick throws a window to a side, or closes it in the Multitasking view. A short flick of the thumb is often slower than a fast move, so speed alone can't tell them apart. What counts is how the finger leaves the screen: a flick lifts while speeding up, a move lifts at a steady speed or slows down first.

- The bar compares the speed of the last 40 ms with the average speed of the last 0.4 s in the same direction. The time before the press counts as rest.
- It is a flick when the end is at least 0.25 px/ms faster than that average. So a small flick works from rest, after a pause and out of a move. A window that has been dragged at a steady speed for at least 0.4 s stays where it is released, no matter how slow or fast, even if the finger is still moving when it lifts. A shorter drag still counts from rest, so a quick one throws.
- After resting for 50 ms before lifting it is never a flick.
- The direction is the stronger one of the last 40 ms.

Some touchscreens hide the first few pixels of a movement and report them late. If the first movement comes more than 50 ms after the press, it counts as made in the last 50 ms. Otherwise a flick after holding the button would look slow.

## Haptics

On devices that can vibrate, the bar can be used by feel:

- **Short tick (15 ms):** a button is pressed, a swipe opens its view, every step while picking, a window closed with a swipe, and a window thrown to a side. No tick while moving means there is nothing further that way.
- **Stronger pulse (40 ms):** a window is grabbed and starts following the finger.

## Tap detection

- The finger may drift up to 10 px during a tap, so a sloppy tap still counts. Holding the button longer is still a tap. Sliding further without starting a swipe cancels it.
- The bar counts the taps first, then runs one action. A double tap never triggers the single-tap action on the way, except on Home (see below).
- It waits 0.25 s for the next tap, from lifting the finger to the next press. A second tap can be as slow as it wants.
- When no further tap is possible, it acts at once. Home acts on every tap at once, because its double tap only continues what the first tap started. Pressing anything else or starting a swipe also ends the wait, and the counted taps run first, so they never hit another window.

## Values

The sizes and times to tune are in `ui/config.js`. They are starting points for a real device: to try another value, add it to the address of the prototype, like `?stepPx=20&tapWaitMs=300`. The fixed sizes of the look (gaps, titles, outlines, icons) are in `ui/views.js` and `ui/bar.css`.

## Open questions

None right now.
