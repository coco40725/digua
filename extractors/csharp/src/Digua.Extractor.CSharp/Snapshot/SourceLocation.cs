namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>symbol 在原始檔裡的位置，行號從 1 起算。</summary>
public sealed record SourceLocation(string Path, int StartLine, int EndLine);
