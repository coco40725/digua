namespace Digua.Extractor.CSharp.Reader;

/// <summary>一個專案 build 成功後回報的 csc 參數與 MSBuild 屬性。</summary>
public sealed record ProjectBuild(
    string ProjectPath,
    string ProjectDirectory,
    string RoslynTargetsPath,
    IReadOnlyList<string> CompilerArguments);
