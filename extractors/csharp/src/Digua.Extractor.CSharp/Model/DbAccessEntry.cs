namespace Digua.Extractor.CSharp.Model;

/// <summary>一個 symbol 送出的一段 SQL、送去哪個連線的線索，EF Core 的存取另外記經過哪個 DbSet 屬性。</summary>
public sealed record DbAccessEntry(string From, string Sql, string? ConnectionHint, EvidenceEntry? Evidence, string? Via = null);
