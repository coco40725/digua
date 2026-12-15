namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>呼叫介面或虛擬成員時實際執行的成員：from 呼叫 via，執行的是 to；registration 是決定它的 DI 註冊。</summary>
public sealed record DispatchEntry(string From, string Via, string To, EvidenceEntry? Evidence, EvidenceEntry? Registration);
