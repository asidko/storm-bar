# storm-bar

A bottom bar for desktop environments, similar to the one on Android phones. It makes multitasking easy with simple taps and finger swipes on classical desktops such as XFCE, Windows, KDE, GNOME and macOS. It looks and behaves the same on all of them.

## The bar

Four buttons, in this order: **Home, Multitasking, Window, Back**.

The bar sits at the bottom of the screen and behaves like the navigation bar with buttons on Android:

- **Normally** it is always visible and its space is reserved. A maximized window fills the screen down to the bar and never covers it.
- **When an app goes fullscreen itself** (a video, a game, F11 in a browser), the bar hides. Swiping up from the bottom edge, or pushing the mouse pointer against it, shows the bar over the app for a few seconds, then it hides again. The bar comes back for good when the app leaves fullscreen.

The bar is made for touchscreens first, but it also works with a mouse and a touchpad: a click is a tap, and press and drag is a swipe.

### Look

There is one look for normal and e-ink screens: a black bar with white line icons, solid colors, strong contrast and clear outlines. There is no transparency, blur, shadow or animation, because e-ink shows them as smudges and ghosting. A pressed button turns white with a black icon.

### Home

- **Tap:** hides all windows and shows the desktop.
- **Swipe up and keep the finger down:** shows the virtual desktops stacked one above another, with desktop 1 at the bottom. The current one is picked first. Move up or down to pick another one (see Picking), and lift the finger to switch.

### Multitasking

- **Tap:** shows all open windows side by side in a horizontal row, like recent apps on Android. Windows of the same app are stacked in one column. The current app is on the left, and the others follow to the right, most recent first. Windows of the same app overlap like a cascade: the most recent one is the lowest and in front, and 25% of each older window's height is hidden behind the next one. With many windows they get smaller, so the whole stack fits.
- Windows from all virtual desktops are included. Picking one switches to its desktop and brings it to the front.
- **Swipe a window up** in this view to close it, like on iOS. The window follows the finger. A quick swipe closes it, and so does a slow one that goes at least 40% of the window's height. Otherwise it drops back. Closing the last window also closes the view.
- **Double tap:** switches to the previous app, to the window used last in it. Another double tap goes back, so it flips between two apps. If only one app is open, it switches to that app's previous window. When all windows are hidden, it brings back the last one.
- **Swipe up and keep the finger down:** shows the same windows, but the apps overlap like a fan of cards, so all of them fit on the screen. The current window is picked first. Move right for the next app and up for the next window of the same app, left and down to go back (see Picking). Lift the finger to open the picked window.

### Window

Acts on the current window, except for the triple tap, which arranges all open windows.

- **Tap:** maximizes the window, or restores it if it is already maximized.
- **Double tap:** makes the window full width and 75% of the screen height, centered vertically between the top of the screen and the bar.
- **Triple tap:** cascades the open windows (see below).
- **Press and move:** grabs the window as soon as the finger moves a little (10 px) in any direction, with no waiting. The window moves exactly as much as the finger and doesn't jump when it is grabbed. Lifting the finger drops it. To move a window far down, push it up to the top first, then move down.
- **Throw:** flick the finger and let go to throw the window to a side of the screen. A short flick right from the button is enough. Up gives it the top half, down the bottom half, left the left half and right the right half. Only a real flick throws. After a normal move, even a fairly fast one, the window stays where it was released. Dragging a window by its title bar works the same way.

### Back

Works like the back and forward side buttons on some mice.

- **Tap:** back.
- **Double tap:** forward.

## Window cascade

Shows up to 5 windows at once, so that the top border of each one is visible and easy to tap.

- Every window gets the double-tap size: full width, 75% of the screen height.
- The most recent window is in front and the lowest. It starts exactly at the left edge of the screen, so all of it is visible.
- Each older window sits behind the next one, slightly higher and slightly further right. The oldest is at the top of the screen. Older windows keep their full width, so their right side runs past the edge of the screen and is not visible.
- The vertical step is the free height divided evenly between the windows. With 5 windows on a 1080p screen and a 48 px bar, that is about 55 px, enough for a title bar.
- With more than 5 windows open, the 5 most recent are cascaded and the rest are minimized.

## One-hand use

Every gesture that starts on the bar must work with the thumb of the hand that holds the device, without reaching across the screen. That is why gestures start after a few millimeters, count movement and not position, and never make the thumb wait or travel to its target. New gestures have to follow the same rule.

## Picking

Swiping up from Multitasking or Home picks a window or a desktop with one thumb, using small moves like on a gamepad D-pad. The finger stays near the bar and never has to reach the thing it picks.

- The view opens after 14 px up, and every further 24 px (about 4 mm) is one step, no matter where on the screen the finger is.
- Only the stronger direction counts, so a slightly slanted move still goes straight.
- At the end of a row or column nothing more happens, and moving back works at once.
- To cancel, go back to where it started, or just lift the finger right after the swipe: the current window or desktop stays.

## Haptics

On devices that can vibrate, the bar can be used by feel:

- **Short tick:** a button is pressed, a swipe opens its view, every step while picking, a window closed with a swipe, and a window thrown to a side. No tick while moving means there is nothing further that way.
- **Stronger pulse:** a window is grabbed and starts following the finger.

## Tap detection

- The finger may drift a little during a tap, so a sloppy tap still counts.
- The bar counts the taps first, then runs one action. A double tap never triggers the single-tap action on the way.
- It waits about 0.3 s for the next tap. This is a starting value, to be tuned on a real device.
- When no further tap is possible, it acts at once. Home only has a single tap, so it reacts instantly.

## Open questions

None right now.
