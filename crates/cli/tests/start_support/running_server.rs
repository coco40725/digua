use std::process::Child;

pub struct RunningServer {
    pub child: Child,
    pub address: String,
}

impl Drop for RunningServer {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}
