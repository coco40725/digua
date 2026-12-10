using Microsoft.CodeAnalysis.CSharp;

namespace Digua.Extractor.CSharp.Reader;

/// <summary>repo 裡被當成分析器或 source generator 引用的專案：不編譯就沒有 dll，所以要另外真的編譯。</summary>
public static class AnalyzerProjects
{
    public static void CompileReferencedAnalyzers(IReadOnlyList<BuildOutcome> outcomes, string artifactsDirectory)
    {
        var projectsByAssembly = outcomes
            .Where(outcome => outcome.Build is not null)
            .GroupBy(outcome => FindAssemblyName(outcome.Build!))
            .ToDictionary(group => group.Key, group => group.First().ProjectPath, StringComparer.OrdinalIgnoreCase);
        var missingAnalyzerNames = outcomes
            .Where(outcome => outcome.Build is not null)
            .SelectMany(outcome => ListMissingAnalyzerNames(outcome.Build!))
            .Distinct(StringComparer.OrdinalIgnoreCase);

        foreach (var analyzerName in missingAnalyzerNames)
        {
            if (projectsByAssembly.TryGetValue(analyzerName, out var analyzerProject))
            {
                BuildReplay.CompileProject(analyzerProject, artifactsDirectory);
            }
        }
    }

    public static string FindAssemblyName(ProjectBuild build)
    {
        var arguments = CSharpCommandLineParser.Default.Parse(build.CompilerArguments, build.ProjectDirectory, sdkDirectory: null);

        return Path.GetFileNameWithoutExtension(arguments.OutputFileName ?? arguments.CompilationName ?? build.ProjectPath);
    }

    private static IEnumerable<string> ListMissingAnalyzerNames(ProjectBuild build)
    {
        var arguments = CSharpCommandLineParser.Default.Parse(build.CompilerArguments, build.ProjectDirectory, sdkDirectory: null);

        return arguments.AnalyzerReferences
            .Select(reference => Path.GetFullPath(reference.FilePath, arguments.BaseDirectory!))
            .Where(analyzerPath => !File.Exists(analyzerPath))
            .Select(Path.GetFileNameWithoutExtension)
            .OfType<string>();
    }
}
