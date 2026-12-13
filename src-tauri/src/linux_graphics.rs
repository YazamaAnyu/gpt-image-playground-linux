//! Linux 图形栈兼容处理。
//!
//! WebKitGTK 在 NVIDIA 闭源驱动上会走 DMA-BUF 和显式同步，Wayland 下容易触发
//! `Error 71` 或回退到很慢的绘制路径。透明窗口还会让整窗每帧做 alpha 合成，
//! 叠加圆角裁切后滚动和动画明显变卡。这里在 GTK 初始化前设置显式同步开关，
//! 并在 NVIDIA + Wayland 下默认改用不透明窗口。

use std::path::Path;

pub fn nvidia_proprietary() -> bool {
    Path::new("/proc/driver/nvidia/version").exists()
}

pub fn wayland_session() -> bool {
    std::env::var("XDG_SESSION_TYPE").is_ok_and(|v| v.eq_ignore_ascii_case("wayland"))
        || std::env::var_os("WAYLAND_DISPLAY").is_some()
}

pub fn apply_workarounds() {
    // 必须在 GTK/WebKit 初始化前调用；关闭显式同步通常不损失硬件加速
    if nvidia_proprietary() {
        std::env::set_var("__NV_DISABLE_EXPLICIT_SYNC", "1");
    }
}

/// 透明窗口是否改用不透明窗口。
/// 默认在 NVIDIA + Wayland 下启用，`GPT_IMAGE_PLAYGROUND_OPAQUE_WINDOW`
/// 可用 `1` / `0` 强制打开或关闭，方便对比。
pub fn opaque_window() -> bool {
    match std::env::var("GPT_IMAGE_PLAYGROUND_OPAQUE_WINDOW").as_deref() {
        Ok("1") | Ok("true") | Ok("yes") | Ok("on") => true,
        Ok("0") | Ok("false") | Ok("no") | Ok("off") => false,
        _ => nvidia_proprietary() && wayland_session(),
    }
}