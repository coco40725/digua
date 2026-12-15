namespace Digua.Extractor.CSharp.Reader;

/// <summary>一個專案讀完的狀態：路徑相對於 repo 根目錄；讀得了時有組件名和編譯時參考到的 repo 內專案，讀不了時有原因。</summary>
public sealed record ProjectResult(string RelativePath, string? AssemblyName, bool IsLoaded, string? SkipReason, IReadOnlyList<string> References);
