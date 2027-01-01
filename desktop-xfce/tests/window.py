import sys

import gi

gi.require_version("Gtk", "3.0")
gi.require_version("Gdk", "3.0")
from gi.repository import Gdk, GLib, Gtk

app, icon, *titles = sys.argv[1:]
GLib.set_prgname(app.lower())
Gdk.set_program_class(app)
Gtk.init([])


def pressed(window, event):
    print(f"{window.get_title()} {event.button}", flush=True)


for i, title in enumerate(titles):
    window = Gtk.Window(title=title)
    window.set_icon_name(icon)
    window.add(Gtk.Label(label=f"{app}: {title}"))
    window.set_default_size(600, 400)
    window.move(80 + 60 * i, 60 + 50 * i)
    window.add_events(Gdk.EventMask.BUTTON_PRESS_MASK)
    window.connect("button-press-event", lambda window, event: pressed(window, event) or True)
    if title == "unsaved":
        window.connect("delete-event", lambda window, event: True)
    window.show_all()
Gtk.main()
