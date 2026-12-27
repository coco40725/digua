namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>一個 symbol 送出的一段 SQL、送去哪個連線的線索；EF Core 的存取記經過哪個 DbSet，手寫 SQL 記認得出的資料庫種類，和哪個類別建物件時傳進來的。</summary>
public sealed record DbAccessEntry(string From, string Sql, string? ConnectionHint, EvidenceEntry? Evidence, string? Via = null, string? Database = null, IReadOnlyList<string>? HeldBy = null);
