namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>一個 symbol 建立或改了哪張表對應的物件；有沒有存進資料庫要看同一條路線有沒有存檔。</summary>
public sealed record EntityChangeEntry(string From, string Table, EvidenceEntry? Evidence);
