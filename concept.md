# storm-bar

A bottom bar for desktop environments, similar to the one on Android phones. It makes multitasking easy with simple taps and finger swipes on classical desktops such as XFCE, Windows, KDE, GNOME and macOS. It looks and behaves the same on all of them.

## The bar

Four buttons, in this order: **Multitasking, Home, Window, Back**.

The bar sits at the bottom of the screen and behaves like the navigation bar with buttons on Android:

- **Normally** it is always visible and its space is reserved. A maximized window fills the screen down to the bar and never covers it.
- **When an app goes fullscreen itself** (a video, a game, F11 in a browser), the bar hides. Swiping up from the bottom edge, or pushing the mouse pointer against it, shows the bar over the app for a few seconds, then it hides again. The bar comes back for good when the app leaves fullscreen.

The bar is made for touchscreens first, but it also works with a mouse and a touchpad: a click is a tap, and press and drag is a swipe.

### Look

There is one look for normal and e-ink screens: a black bar with white line icons, solid colors, strong contrast and clear outlines. There is no transparency, blur, shadow or animation, because e-ink shows them as smudges and ghosting. A pressed button turns white with a black icon.

### Multitasking

- **Tap:** shows all open windows side by side in a horizontal row, like recent apps on Android. Windows of the same app are stacked vertically in one column. The current app is on the left, right above the button, and the others follow to the right, most recent first. In each column, the most recent window is on top.
- Windows from all virtual desktops are included. Picking one switches to its desktop and brings it to the front.
- **Swipe up and keep the finger down:** shows the same windows, but the apps overlap like a fan of cards, so all of them fit on the screen. Straight up is the current app. Move right to pick another app, and up or down to pick one of its windows. The picked one is in front and highlighted. Lift the finger to open the picked window. Moving back down to the bar cancels.

### Home

- **Tap:** hides all windows and shows the desktop.
- **Swipe up and keep the finger down:** shows the virtual desktops stacked one above another. The one at the height of the finger is selected. Move up or down to go through them, and lift the finger to switch. Moving back down to the bar cancels.

### Window

Acts on the current window, except for the triple tap, which arranges all open windows.

- **Tap:** maximizes the window, or restores it if it is already maximized.
- **Double tap:** makes the window full width and 75% of the screen height, centered vertically between the top of the screen and the bar.
- **Triple tap:** cascades the open windows (see below).
- **Swipe up and hold:** when the finger rests for a moment (about 0.25 s), the window starts following it in any direction, until the finger is lifted. Because moving starts from where the finger rests and not from the bar, there is room to move the window down as well as up.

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

## Tap detection

- The bar counts the taps first, then runs one action. A double tap never triggers the single-tap action on the way.
- It waits about 0.3 s for the next tap. This is a starting value, to be tuned on a real device.
- When no further tap is possible, it acts at once. Home and Multitasking only have a single tap, so they react instantly.

## Open questions

None right now.
