#!/bin/sh
set -eu

releases=https://github.com/asidko/storm-bar/releases
url=${STORM_BAR_URL:-$releases/latest/download}
config=${XDG_CONFIG_HOME:-$HOME/.config}
autostart=$config/autostart/storm-bar.desktop
log=${TMPDIR:-/tmp}/storm-bar.log

case ${PREFIX:-} in
*/com.termux/*) bin=$PREFIX/bin ;;
*) bin=$HOME/.local/bin ;;
esac

fail() {
    echo "storm-bar: $1" >&2
    exit 1
}

stop_bar() {
    pkill -x storm-bar 2>/dev/null || true
}

case ${1:-} in
'') ;;
--remove)
    stop_bar
    rm -rf "$bin/storm-bar" "$autostart" "$config/storm-bar" "$log"
    echo "storm-bar is removed, with its settings. Your desktop is as it was before."
    exit 0
    ;;
--tag)
    [ -n "${2:-}" ] || fail "--tag needs a version, for example v1.0.0"
    url=$releases/download/$2
    ;;
*) fail "unknown option $1, there are --tag v1.0.0 and --remove" ;;
esac

case $(uname -m) in
aarch64 | arm64) file=storm-bar-linux-arm64 ;;
x86_64) file=storm-bar-linux-x86_64 ;;
*) fail "there is no build for $(uname -m), please build it from source" ;;
esac

mkdir -p "$bin" "$config/autostart"
temporary=$(mktemp -d)
trap 'rm -rf "$temporary"' EXIT
echo "Downloading $file"
curl -fsSL "$url/$file" -o "$temporary/$file" || fail "cannot download $url/$file"
curl -fsSL "$url/SHA256SUMS" -o "$temporary/SHA256SUMS" || fail "cannot download $url/SHA256SUMS"
(cd "$temporary" && grep " $file\$" SHA256SUMS | sha256sum -c - >/dev/null) || fail "the download is damaged, please try again"
chmod 755 "$temporary/$file"
"$temporary/$file" --version >/dev/null || fail "the program does not run on this device"
mv "$temporary/$file" "$bin/storm-bar.new"
mv "$bin/storm-bar.new" "$bin/storm-bar"

cat >"$autostart" <<END
[Desktop Entry]
Type=Application
Name=storm-bar
Comment=Bottom bar with gestures
Exec=$bin/storm-bar
OnlyShowIn=XFCE;
END

echo "Installed $("$bin/storm-bar" --version) to $bin/storm-bar"
echo "Settings: tap the second button, then the gear at the right"

nohup "$bin/storm-bar" >"$log" 2>&1 </dev/null &
sleep 1
if kill -0 $! 2>/dev/null; then
    echo "The bar is running. It starts together with XFCE from now on."
else
    cat "$log"
    echo "The bar will start together with XFCE. To start it by hand, run: $bin/storm-bar"
fi
