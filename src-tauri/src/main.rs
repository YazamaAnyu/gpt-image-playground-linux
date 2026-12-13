// 发布版本不弹出额外的控制台窗口
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    #[cfg(target_os = "linux")]
    gpt_image_playground_lib::linux_graphics::apply_workarounds();
    gpt_image_playground_lib::run()
}
