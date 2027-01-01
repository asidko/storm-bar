import os
import shutil
import signal
import subprocess
import tempfile
import time
from pathlib import Path

HERE = Path(__file__).parent
BAR = Path(os.environ.get("BAR", HERE.parent.parent / "target/debug/storm-bar"))
HEADROOM = 28
FRAMES_IN_WMCTRL_PLACE = 2


class Desk:
    def __init__(self, display, width=1200, height=800, settings=""):
        self.home = Path(tempfile.mkdtemp(prefix="storm-bar-"))
        self.settings = self.home / "config/storm-bar/config.toml"
        self.settings.parent.mkdir(parents=True)
        self.settings.write_text(settings)
        self.started = []
        self.env = {
            "DISPLAY": f":{display}",
            "HOME": str(self.home),
            "PATH": os.environ["PATH"],
            "XDG_CONFIG_HOME": str(self.home / "config"),
            "XDG_CACHE_HOME": str(self.home / "cache"),
            "XDG_RUNTIME_DIR": str(self.home),
            "GDK_BACKEND": "x11",
            "GIO_USE_VFS": "local",
            "GSETTINGS_BACKEND": "memory",
            "NO_AT_BRIDGE": "1",
        }
        self.start("Xvfb", f":{display}", "-screen", "0", f"{width}x{height}x24", "-nolisten", "tcp", "-noreset")
        self.until(lambda: self.run("xdotool", "getmouselocation", check=False).returncode == 0)
        bus = self.run("dbus-daemon", "--session", "--fork", "--print-address=1", "--print-pid=1").stdout.split()
        self.env["DBUS_SESSION_BUS_ADDRESS"], self.bus = bus[0], int(bus[1])
        self.start("xfwm4", "--compositor=on")
        self.until(lambda: "xfwm4" in self.run("wmctrl", "-m", check=False).stdout.lower())
        self.run("wmctrl", "-n", "4")
        self.until(lambda: self.prop("root", "_NET_NUMBER_OF_DESKTOPS") == "4")
        self.bar_log = None

    def start(self, *command):
        log = open(self.home / f"{Path(command[0]).name}-{len(self.started)}.log", "w+")
        process = subprocess.Popen(command, env=self.env, stdout=log, stderr=log)
        self.started.append(process)
        return process, Path(log.name)

    def run(self, *command, check=True):
        return subprocess.run(command, env=self.env, capture_output=True, text=True, timeout=10, check=check)

    def start_bar(self):
        process, self.bar_log = self.start(str(BAR), "--log-input")
        self.until(lambda: self.bar_top() is not None)
        return process

    def bar_top(self):
        found = self.run("xdotool", "search", "--onlyvisible", "--class", "Storm-bar", check=False).stdout.split()
        tops = sorted(y for x, y, w, h in filter(None, map(self.place, found)) if w > 1)
        covers_screen = tops[:1] == [0]
        return tops[-1] + (HEADROOM if covers_screen else 0) if tops else None

    def place(self, window):
        lines = self.run("xdotool", "getwindowgeometry", "--shell", str(window), check=False).stdout.splitlines()
        return tuple(int(line.split("=")[1]) for line in lines[1:5])

    def color(self, x, y):
        shot = self.run("import", "-window", "root", "-crop", f"1x1+{x}+{y}", "-depth", "8", "txt:-").stdout
        return shot.splitlines()[-1].split("#")[1][:6]

    def composite(self, on):
        self.run("xfconf-query", "-c", "xfwm4", "-p", "/general/use_compositing", "-n", "-t", "bool", "-s", on)
        time.sleep(0.5)

    def write(self, settings):
        self.settings.write_text(settings)
        time.sleep(0.3)

    def open(self, app, icon, *titles):
        _, log = self.start("python3", str(HERE / "window.py"), app, icon, *titles)
        self.until(lambda: all(title in self.windows() for title in titles))
        time.sleep(0.3)
        return log

    def until(self, ready, limit=20):
        end = time.monotonic() + limit
        while not ready():
            if time.monotonic() > end:
                raise TimeoutError
            time.sleep(0.03)

    def prop(self, window, name):
        target = ["-root"] if window == "root" else ["-id", window]
        return self.run("xprop", *target, name, check=False).stdout.partition("=")[2].strip()

    def windows(self):
        found = {}
        for line in self.run("wmctrl", "-l", check=False).stdout.splitlines():
            window, desktop, _, title = line.split(None, 3)
            if title != "storm-bar":
                found[title] = (window, int(desktop))
        return found

    def active(self):
        window = self.run("xprop", "-root", "_NET_ACTIVE_WINDOW").stdout.split("#")[-1].split(",")[0]
        ids = {int(window, 16): title for title, (window, _) in self.windows().items()}
        return ids.get(int(window, 16))

    def desktop(self):
        return int(self.prop("root", "_NET_CURRENT_DESKTOP").split()[-1])

    def state(self, title):
        return self.prop(self.windows()[title][0], "_NET_WM_STATE")

    def frame(self, title):
        window = self.windows()[title][0]
        listed = next(line for line in self.run("wmctrl", "-lG").stdout.splitlines() if line.startswith(window))
        x, y, w, h = map(int, listed.split()[2:6])
        left, right, top, bottom = map(int, self.prop(window, "_NET_FRAME_EXTENTS").split(", "))
        x, y = x - FRAMES_IN_WMCTRL_PLACE * left, y - FRAMES_IN_WMCTRL_PLACE * top
        return (x, y, w + left + right, h + top + bottom)

    def drag(self, points, ms=8, hold=0):
        steps = []
        (x, y), *rest = points
        steps += ["mousemove", x, y, "mousedown", 1, "sleep", 0.02]
        for to_x, to_y, *pause in rest:
            count = max(1, int(max(abs(to_x - x), abs(to_y - y)) / 12))
            for i in range(1, count + 1):
                steps += ["mousemove", round(x + (to_x - x) * i / count), round(y + (to_y - y) * i / count)]
                steps += ["sleep", ms / 1000]
            steps += ["sleep", sum(pause) / 1000]
            x, y = to_x, to_y
        steps += ["sleep", hold / 1000, "mouseup", 1]
        self.run("xdotool", *map(str, steps))

    def tap(self, x, y, times=1):
        self.run("xdotool", *map(str, ["mousemove", x, y] + ["mousedown", 1, "sleep", 0.03, "mouseup", 1, "sleep", 0.05] * times))

    def busy_ms(self, process):
        ticks = Path(f"/proc/{process.pid}/stat").read_text().split()[13:15]
        return sum(map(int, ticks)) * 1000 / os.sysconf("SC_CLK_TCK")

    def stop(self):
        for process in reversed(self.started):
            process.send_signal(signal.SIGTERM)
        for process in self.started:
            try:
                process.wait(3)
            except subprocess.TimeoutExpired:
                process.kill()
        os.kill(self.bus, signal.SIGTERM)
        time.sleep(0.3)
        shutil.rmtree(self.home, ignore_errors=True)
