import re
import sys
import time
import traceback

from desk import Desk

HOME, APPS, WINDOW, BACK = 150, 450, 750, 1050
ROW = 776
tests = []


def test(check):
    tests.append(check)
    return check


def settle():
    time.sleep(0.55)


def same(got, want):
    if got != want:
        raise AssertionError(f"got {got!r}, want {want!r}")


def soon(get, want, limit=5):
    end = time.monotonic() + limit
    while get() != want and time.monotonic() < end:
        time.sleep(0.05)
    same(get(), want)


def near(got, want, px=2):
    if any(abs(a - b) > px for a, b in zip(got, want)):
        raise AssertionError(f"got {got!r}, want about {want!r}")


def start_over(d):
    if d.bar_top() != 752:
        d.tap(1100, 20)
    d.write("")
    d.until(lambda: d.bar_top() == 752)
    if d.active() != "todo.txt" and "todo.txt" in d.windows():
        d.run("wmctrl", "-a", "todo.txt")
        settle()


@test
def the_bar_reserves_its_row(d):
    same(d.bar_top(), 752)
    same(d.prop("root", "_NET_WORKAREA").split(", ")[:4], ["0", "0", "1200", "752"])


@test
def quick_slide_up_opens_the_other_window_of_the_app(d):
    same(d.active(), "todo.txt")
    d.drag([(APPS, ROW), (APPS, ROW - 60)], ms=6)
    settle()
    same(d.active(), "notes.txt")
    d.drag([(APPS, ROW), (APPS, ROW - 60)], ms=6)
    settle()
    same(d.active(), "todo.txt")


@test
def quick_slide_left_opens_the_previous_app(d):
    d.drag([(APPS, ROW), (APPS - 60, ROW)], ms=6)
    settle()
    first = d.active()
    d.drag([(APPS, ROW), (APPS - 60, ROW)], ms=6)
    settle()
    same((first, d.active()), ("Maps", "todo.txt"))


@test
def double_tap_on_multitasking_opens_the_previous_app(d):
    d.tap(APPS, ROW, 2)
    settle()
    first = d.active()
    d.tap(APPS, ROW, 2)
    settle()
    same((first, d.active()), ("Maps", "todo.txt"))


@test
def tap_opens_the_row_and_an_icon_opens_its_app(d):
    d.tap(APPS, ROW)
    settle()
    same(d.bar_top(), 704)
    d.tap(HOME, ROW - 48)
    settle()
    same((d.active(), d.bar_top()), ("Maps", 752))
    d.tap(APPS, ROW)
    settle()
    d.tap(HOME, ROW - 48)
    settle()
    same(d.active(), "todo.txt")


@test
def a_touch_outside_closes_the_row(d):
    d.tap(APPS, ROW)
    settle()
    d.tap(1100, 300)
    settle()
    same((d.bar_top(), d.active()), (752, "todo.txt"))


@test
def triple_tap_keeps_the_row_visible(d):
    d.tap(APPS, ROW, 3)
    settle()
    same(d.bar_top(), 704)
    same(d.prop("root", "_NET_WORKAREA").split(", ")[:4], ["0", "0", "1200", "704"])
    same("always_show_apps = true" in d.settings.read_text(), True)
    d.tap(APPS, ROW, 3)
    settle()
    same((d.bar_top(), "always_show_apps = false" in d.settings.read_text()), (752, True))


@test
def a_tap_on_window_maximizes_and_restores(d):
    before = d.frame("todo.txt")
    d.tap(WINDOW, ROW)
    settle()
    same("MAXIMIZED_VERT" in d.state("todo.txt"), True)
    near(d.frame("todo.txt"), (0, 0, 1200, 752))
    d.tap(WINDOW, ROW)
    settle()
    same("MAXIMIZED" in d.state("todo.txt"), False)
    near(d.frame("todo.txt"), before)


@test
def window_moves_with_the_finger(d):
    x, y, w, h = d.frame("todo.txt")
    d.drag([(WINDOW, ROW), (WINDOW + 100, ROW - 60)], hold=250)
    settle()
    near(d.frame("todo.txt"), (x + 100, y - 60, w, h), 14)


@test
def a_maximized_window_moves_too(d):
    d.tap(WINDOW, ROW)
    settle()
    d.drag([(WINDOW, ROW), (WINDOW + 200, ROW - 100)], hold=250)
    settle()
    same("MAXIMIZED" in d.state("todo.txt"), False)
    near(d.frame("todo.txt"), (200, 0, 1200, 752), 14)


@test
def a_throw_fills_half_of_the_screen(d):
    for to, want in (
        ((WINDOW - 150, ROW), (0, 0, 600, 752)),
        ((WINDOW + 150, ROW), (600, 0, 600, 752)),
        ((WINDOW, ROW - 80), (0, 0, 1200, 376)),
    ):
        d.drag([(WINDOW, ROW), to], ms=4)
        settle()
        near(d.frame("todo.txt"), want)


@test
def a_drag_right_after_a_switch_ends_with_a_throw(d):
    d.drag([(APPS, ROW), (APPS, ROW - 60)], ms=6)
    before = d.busy_ms(d.process)
    d.drag([(WINDOW, ROW), (WINDOW + 40, ROW, 1000), (WINDOW - 100, ROW)], ms=4)
    same(d.busy_ms(d.process) - before < 300, True)
    settle()
    same(d.active(), "notes.txt")
    near(d.frame("notes.txt"), (0, 0, 600, 752))


@test
def a_throw_by_the_title_bar_works_too(d):
    x, y, w, h = d.frame("todo.txt")
    d.drag([(300, y + 12), (420, y + 72)], hold=250)
    settle()
    near(d.frame("todo.txt"), (x + 120, y + 60, w, h))
    d.drag([(420, y + 72), (560, y + 72)], ms=4)
    settle()
    near(d.frame("todo.txt"), (600, 0, 600, 752))


@test
def double_tap_on_window_makes_it_wide(d):
    d.tap(WINDOW, ROW, 2)
    settle()
    near(d.frame("todo.txt"), (0, 76, 1200, 600))


@test
def triple_tap_on_window_cascades(d):
    d.tap(WINDOW, ROW, 3)
    settle()
    same(d.active(), "todo.txt")
    near(d.frame("todo.txt"), (0, 152, 1200, 600))
    tops = sorted(d.frame(title)[:2] for title in d.windows())
    near([y for x, y in tops], (152, 114, 76, 38, 0))
    near([x for x, y in tops], (0, 12, 24, 36, 48))


@test
def back_is_the_side_button_of_the_mouse(d):
    d.tap(BACK, ROW)
    settle()
    same(d.editor.read_text().splitlines()[-1:], ["todo.txt 8"])
    d.tap(BACK, ROW, 2)
    settle()
    same(d.editor.read_text().splitlines()[-1:], ["todo.txt 9"])


@test
def home_slides_to_another_desktop_and_back(d):
    d.drag([(HOME, ROW), (HOME, ROW - 120)], ms=45, hold=150)
    settle()
    there = d.desktop()
    same(there > 0, True)
    same(d.active(), None)
    d.drag([(HOME, ROW), (HOME, ROW - 40), (HOME, ROW + 20)], ms=40, hold=150)
    settle()
    same(d.desktop() < there, True)
    d.run("wmctrl", "-s", "0")
    settle()
    same(d.active(), "todo.txt")


@test
def home_hides_the_current_window_and_double_tap_hides_all(d):
    d.tap(HOME, ROW)
    settle()
    same(("HIDDEN" in d.state("todo.txt"), d.active() != "todo.txt"), (True, True))
    d.tap(HOME, ROW, 2)
    settle()
    same([title for title in d.windows() if "HIDDEN" not in d.state(title)], [])


@test
def a_hidden_window_comes_back_from_the_row(d):
    d.drag([(APPS, ROW), (APPS, ROW - 60)], ms=6)
    settle()
    same("HIDDEN" in d.state(d.active()), False)


@test
def fullscreen_hides_the_bar_and_a_swipe_from_the_edge_shows_it(d):
    title = d.active()
    d.run("wmctrl", "-r", ":ACTIVE:", "-b", "add,fullscreen")
    settle()
    same(d.bar_top() in (None, 780), True)
    near(d.frame(title), (0, 0, 1200, 800))
    d.drag([(600, 799), (600, 740)], ms=10)
    time.sleep(0.2)
    same(d.bar_top(), 752)
    d.tap(WINDOW, ROW)
    settle()
    same(("FULLSCREEN" in d.state(title), d.bar_top()), (False, 752))


@test
def a_window_that_refuses_to_close_stays_in_the_row(d):
    d.open("Draft", "text-x-generic", "unsaved")
    settle()
    same(d.active(), "unsaved")
    d.tap(APPS, ROW)
    settle()
    d.drag([(APPS, ROW - 48), (APPS, ROW - 130)], ms=10)
    time.sleep(1.5)
    d.run("wmctrl", "-a", "unsaved")
    settle()
    d.tap(WINDOW, ROW)
    settle()
    same("MAXIMIZED" in d.state("unsaved"), True)
    d.run("xdotool", "windowkill", str(int(d.windows()["unsaved"][0], 16)))
    settle()
    same("unsaved" in d.windows(), False)


@test
def a_window_on_all_desktops_opens_without_leaving_the_desktop(d):
    d.run("wmctrl", "-r", "todo.txt", "-b", "add,sticky")
    settle()
    d.run("wmctrl", "-s", "2")
    settle()
    d.tap(HOME, ROW)
    settle()
    d.drag([(APPS, ROW), (APPS - 60, ROW)], ms=6)
    settle()
    desktop = d.desktop()
    d.run("wmctrl", "-r", "todo.txt", "-b", "remove,sticky")
    d.run("wmctrl", "-r", "todo.txt", "-t", "0")
    d.run("wmctrl", "-s", "0")
    settle()
    same(desktop, 2)


@test
def an_icon_thrown_far_up_closes_the_whole_app(d):
    d.run("wmctrl", "-a", "todo.txt")
    settle()
    d.tap(APPS, ROW)
    settle()
    d.drag([(HOME, ROW - 48), (HOME, ROW - 130)], ms=10)
    settle()
    left = sorted(d.windows())
    same(left == ["notes.txt", "todo.txt"] or left == ["Mail", "Maps", "News"], True)


@test
def settings_apply_when_saved(d):
    d.write("bottom_margin = 30\nscale = 1.5\n")
    same(d.bar_top(), 800 - 45 - 72)
    d.write("bottom_margin = oops")
    same(d.bar_top(), 800 - 45 - 72)
    d.write("")
    same(d.bar_top(), 752)


@test
def every_style_shows_with_and_without_a_compositor(d):
    d.run("wmctrl", "-r", ":ACTIVE:", "-e", "0,0,500,1200,300")
    settle()
    log = len(d.bar_log.read_text())
    behind = d.color(1180, 600)
    is_light = lambda y: min(bytes.fromhex(d.color(600, y))) > 180
    for compositor in ("true", "false", "true"):
        d.composite(compositor)
        for style, screen, sheet in (
            ("light", "normal", "FFF7F6"),
            ("dark", "normal", "18222C"),
            ("dark", "eink", "000000"),
            ("light", "eink", "FFFFFF"),
        ):
            d.write(f'style = "{style}"\nscreen = "{screen}"')
            soon(lambda: (compositor, style, screen, d.color(600, 776)), (compositor, style, screen, sheet))
        d.write('style = "transparent"')
        soon(lambda: (compositor, d.color(600, 776) != sheet), (compositor, True))
        same((compositor, is_light(776), is_light(798)), (compositor, True, True))
        if compositor == "false":
            same(d.color(600, 798), behind)
        d.tap(WINDOW, ROW)
        settle()
        same((compositor, is_light(798)), (compositor, True))
        d.tap(WINDOW, ROW)
        settle()
    same([line for line in d.bar_log.read_text()[log:].splitlines() if "rror" in line], [])


@test
def the_gear_changes_the_settings(d):
    d.tap(APPS, ROW)
    settle()
    d.tap(BACK, ROW - 48)
    settle()
    for place, setting in (
        ((1156, 404), 'style = "dark"'),
        ((1158, 448), 'screen = "eink"'),
        ((1154, 536), "vibration = false"),
        ((1154, 580), "cover_bottom_panel = true"),
        ((1163, 624), "scale = 1"),
        ((1163, 668), "bottom_margin = 8"),
        ((1163, 668), "bottom_margin = 16"),
    ):
        d.tap(*place)
        d.until(lambda: setting in d.settings.read_text())
    same(d.color(600, 776), "000000")
    same(d.color(600, 798), "000000")
    d.tap(840, 560)
    settle()
    d.tap(1154, 492)
    settle()
    same("always_show_apps = true" in d.settings.read_text(), True)
    d.tap(815, 500)
    settle()
    same(d.bar_top(), 704 - 16)


@test
def a_new_size_waits_until_the_finger_is_lifted(d):
    titles = sorted(d.windows())
    d.tap(APPS, ROW)
    settle()
    d.tap(BACK, ROW - 48)
    settle()
    d.tap(1163, 624, 5)
    d.until(lambda: "scale = 2" in d.settings.read_text())
    d.tap(APPS, ROW - 48)
    settle()
    same((sorted(d.windows()), d.active()), (titles, "todo.txt"))
    d.tap(20, 300)
    settle()
    same(d.bar_top(), 704)


@test
def the_settings_close_like_the_row(d):
    for place in ((BACK, ROW), (815, 500), (HOME, ROW)):
        d.tap(APPS, ROW)
        settle()
        d.tap(BACK, ROW - 48)
        settle()
        open_color = d.color(840, 560)
        d.tap(*place)
        settle()
        same((place, d.bar_top(), d.color(840, 560) != open_color, d.active()), (place, 752, True, "todo.txt"))


@test
def the_bar_covers_a_panel_at_the_bottom_or_sits_above_it(d):
    panel, _ = d.start("xfce4-panel", "--disable-wm-check")
    place = ["xfconf-query", "-c", "xfce4-panel", "-p", "/panels/panel-1/position", "-n", "-t", "string"]
    work_area = lambda: int(d.prop("root", "_NET_WORKAREA").split(", ")[3])
    d.until(lambda: work_area() < 752)
    d.run(*place, "-s", "p=10;x=0;y=0")
    d.until(lambda: d.bar_top() < 740)
    same(work_area(), d.bar_top())
    d.write("cover_bottom_panel = true")
    same((d.bar_top(), work_area()), (752, 752))
    d.write("")
    same(d.bar_top() < 740, True)
    panel.terminate()
    d.until(lambda: d.bar_top() == 752)


@test
def size_follows_the_window_scaling_of_xfce(d):
    d.start("xfsettingsd", "--no-daemon", "--disable-wm-check")
    scaling = ["xfconf-query", "-c", "xsettings", "-p", "/Gdk/WindowScalingFactor", "-n", "-t", "int", "-s"]
    d.run(*scaling, "2")
    d.until(lambda: d.bar_top() == 704)
    d.run(*scaling, "1")
    d.until(lambda: d.bar_top() == 752)


@test
def a_new_bar_replaces_the_old_one(d):
    old = d.process
    d.process = d.start_bar()
    time.sleep(0.3)
    same((old.poll(), d.process.poll()), (0, None))


def main():
    wanted = sys.argv[1:]
    part, parts = 1, 1
    if wanted and re.fullmatch(r"\d+/\d+", wanted[0]):
        part, parts = map(int, wanted.pop(0).split("/"))
    d = Desk(display=76 + part)
    failed = 0
    try:
        d.open("Firefox", "web-browser", "News", "Mail", "Maps")
        d.editor = d.open("Editor", "accessories-text-editor", "notes.txt", "todo.txt")
        d.process = d.start_bar()
        for check in tests[part - 1 :: parts]:
            name = check.__name__.replace("_", " ")
            if wanted and not any(word in name for word in wanted):
                continue
            log = d.bar_log.read_text()
            try:
                start_over(d)
                log = d.bar_log.read_text()
                check(d)
                print("ok    ", name, flush=True)
            except Exception as error:
                failed += 1
                print("FAIL  ", name, "-", error, traceback.extract_tb(error.__traceback__)[1].line)
                print(d.bar_log.read_text().removeprefix(log) if wanted else "", flush=True)
    finally:
        d.stop()
    print(f"{failed} failed")
    return failed > 0


if __name__ == "__main__":
    sys.exit(main())
