namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>一個測試測到多真：單元、整合（連到真的資料庫、網路或跑起後端）、e2e（操作瀏覽器）、看不出來。</summary>
public enum TestLevel
{
    Unit,
    Integration,
    E2e,
    Unknown,
}
