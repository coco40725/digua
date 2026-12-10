namespace Digua.Extractor.CSharp.Reader;

/// <summary>讀專案的結果：每個專案讀到了沒，以及有專案讀得了時整個 repo 的 Compilation。</summary>
public sealed record ReadResult(IReadOnlyList<ProjectResult> Projects, CompiledRepository? Repository);
