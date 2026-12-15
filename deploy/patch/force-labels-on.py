#!/usr/bin/env python3
"""让成品默认显示楼名（含手机横屏/竖屏）。

新版在 HTML 中默认开启楼名，重播时保留用户设置，直接发布即可。
旧版打包产物在「进入校园 / 重播开场」时按屏幕尺寸决定楼名显隐：
    let U = matchMedia("(max-width:760px), (max-height:510px) and (pointer:coarse)").matches;
    Pe.classList.toggle("hide-labels", U), ...aria-pressed = String(!U)
即手机端默认隐藏楼名。这与站点要求不符，这里把该判断替换为「始终显示」。
只改动这一处 UI 默认值，不触碰任何建模、材质、灯光与场景数据。

用法：python3 force-labels-on.py <index.html>
幂等：已打过补丁的文件再次执行不会报错。
"""
import sys
import pathlib

OLD = (
    'let U=matchMedia("(max-width:760px), (max-height:510px) and (pointer:coarse)").matches;'
    'Pe.classList.toggle("hide-labels",U),vt("#labels-switch").setAttribute("aria-pressed",String(!U)),'
)
NEW = (
    'Pe.classList.remove("hide-labels"),'
    'vt("#labels-switch").setAttribute("aria-pressed","true"),'
)
ALREADY = NEW
NATIVE = '<button id="labels-switch" aria-pressed="true">'


def main() -> int:
    if len(sys.argv) != 2:
        print("usage: force-labels-on.py <index.html>", file=sys.stderr)
        return 2
    path = pathlib.Path(sys.argv[1])
    html = path.read_text(encoding="utf-8")

    if html.count(OLD) == 1:
        path.write_text(html.replace(OLD, NEW), encoding="utf-8")
        print(f"[patched] 楼名默认显示 -> on  ({path})")
        return 0
    if html.count(ALREADY) >= 1 and html.count(OLD) == 0:
        print(f"[skipped] 已包含补丁，无需重复处理 ({path})")
        return 0
    if html.count(NATIVE) == 1 and OLD not in html and 'id="wx-button"' in html:
        print(f"[skipped] 天气版已默认显示楼名，保留原始文件 ({path})")
        return 0

    print(
        f"[error] 未找到预期片段（命中 {html.count(OLD)} 次），"
        "可能成品已重新构建，请核对 dist/wuxi-university-sandbox.html 的进入校园逻辑",
        file=sys.stderr,
    )
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
