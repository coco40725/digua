use serde::Serialize;

/// 靜態讀不準的原因：透過函式庫監聽、key 執行時才決定、key 是參數而呼叫端也讀不出來。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum MechanismBreakReason {
    LibraryListener,
    DynamicKey,
    UnresolvedParameter,
}
