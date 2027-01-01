use std::process::{Command, Stdio};
use std::sync::mpsc::{SyncSender, sync_channel};
use std::thread;

pub struct Vibration {
    queue: Option<SyncSender<u32>>,
}

impl Vibration {
    pub fn new() -> Self {
        let found = std::env::var_os("PATH")
            .is_some_and(|paths| std::env::split_paths(&paths).any(|dir| dir.join("termux-vibrate").exists()));
        let queue = found.then(|| {
            let (queue, waiting) = sync_channel::<u32>(1);
            thread::spawn(move || {
                for ms in waiting {
                    let mut command = Command::new("termux-vibrate");
                    command.args(["-f", "-d", &ms.to_string()]).stdin(Stdio::null()).stdout(Stdio::null());
                    let _ = command.stderr(Stdio::null()).status();
                }
            });
            queue
        });
        Self { queue }
    }

    pub fn play(&self, ms: u32) {
        if let Some(queue) = &self.queue {
            let _ = queue.try_send(ms);
        }
    }
}
