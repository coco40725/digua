use crate::view::architecture::{ArchitectureConfig, DeclaredLayers};

/// 架構設定檔在被分析的 repo 裡的位置，相對於根目錄。
pub const ARCHITECTURE_CONFIG_PATH: &str = ".digua/architecture.yml";

/// cli 讀架構設定檔的結果：沒有這個檔、讀得懂、或讀不懂與原因。
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub enum ArchitectureConfigFile {
    #[default]
    Missing,
    Parsed(ArchitectureConfig),
    Invalid(String),
}

impl ArchitectureConfigFile {
    #[must_use]
    pub fn layers(&self) -> DeclaredLayers {
        match self {
            Self::Parsed(config) => config.layers.clone(),
            Self::Missing | Self::Invalid(_) => DeclaredLayers::default(),
        }
    }
}
