/// 一個 crate 的原始碼根目錄，以及它的模組由低到高的分層。
pub struct CrateLayers {
    pub source_root: &'static str,
    pub layers: &'static [&'static [&'static str]],
}

impl CrateLayers {
    #[must_use]
    pub fn locate_layer(&self, module: &str) -> Option<usize> {
        self.layers.iter().position(|layer| layer.contains(&module))
    }
}
