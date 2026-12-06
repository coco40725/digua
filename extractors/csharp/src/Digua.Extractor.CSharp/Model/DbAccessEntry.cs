namespace Digua.Extractor.CSharp.Model;

/// <summary>一個 symbol 送出的一段 SQL，以及送去哪個連線的線索。</summary>
public sealed record DbAccessEntry(string From, string Sql, string? ConnectionHint, EvidenceEntry? Evidence);
