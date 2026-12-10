namespace Digua.Extractor.CSharp.Reader;

/// <summary>一個專案 build 的結果：成功時有 Build，失敗時有原因。</summary>
public sealed record BuildOutcome(string ProjectPath, ProjectBuild? Build, string? FailureReason);
