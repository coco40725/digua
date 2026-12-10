namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>一條邊或斷點出現在哪個檔案的哪一行。</summary>
public sealed record EvidenceEntry(string Path, int Line);
