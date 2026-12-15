using System.Runtime.CompilerServices;
using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Reader;

/// <summary>重播每個專案的 dotnet build 取得 csc 參數，載入那個 SDK 的 Roslyn，再建出每個專案的 Compilation。</summary>
public sealed class BuildReplayReader(string artifactsDirectory) : IProjectReader
{
    private const string NoCompilerReason = "build produced no compiler arguments";

    public ReadResult Read(string repositoryRoot)
    {
        var outcomes = ProjectDiscovery.FindProjects(repositoryRoot)
            .Select(projectPath => BuildReplay.RunBuild(projectPath, artifactsDirectory))
            .ToList();
        var roslynTargetsPath = outcomes.Select(outcome => outcome.Build?.RoslynTargetsPath).FirstOrDefault(path => !string.IsNullOrEmpty(path));

        if (roslynTargetsPath is null)
        {
            return new ReadResult([.. outcomes.Select(outcome => CreateSkipped(repositoryRoot, outcome, outcome.FailureReason ?? NoCompilerReason))], null);
        }

        RoslynLoader.UseSdkRoslyn(roslynTargetsPath);

        return LoadCompilations(repositoryRoot, outcomes);
    }

    [MethodImpl(MethodImplOptions.NoInlining)]
    private ReadResult LoadCompilations(string repositoryRoot, IReadOnlyList<BuildOutcome> outcomes)
    {
        AnalyzerProjects.CompileReferencedAnalyzers(outcomes, artifactsDirectory);

        var compilationsByProject = CompilationOrder.CreateCompilations(outcomes);
        var projects = outcomes.Select(outcome => DescribeProject(repositoryRoot, outcome, compilationsByProject)).ToList();
        var compilationsInProjectOrder = outcomes
            .Where(outcome => compilationsByProject.ContainsKey(outcome.ProjectPath))
            .Select(outcome => compilationsByProject[outcome.ProjectPath])
            .ToList();

        return new ReadResult(projects, new CompiledRepository(repositoryRoot, [.. compilationsByProject.Values], compilationsInProjectOrder));
    }

    private static ProjectResult DescribeProject(string repositoryRoot, BuildOutcome outcome, IReadOnlyDictionary<string, Compilation> compilationsByProject)
    {
        if (!compilationsByProject.TryGetValue(outcome.ProjectPath, out var compilation))
        {
            return CreateSkipped(repositoryRoot, outcome, outcome.FailureReason);
        }

        return new ProjectResult(ToRelativePath(repositoryRoot, outcome.ProjectPath), compilation.AssemblyName, true, null, ListReferencedProjects(compilation));
    }

    private static ProjectResult CreateSkipped(string repositoryRoot, BuildOutcome outcome, string? reason)
    {
        return new ProjectResult(ToRelativePath(repositoryRoot, outcome.ProjectPath), null, false, reason, []);
    }

    private static IReadOnlyList<string> ListReferencedProjects(Compilation compilation)
    {
        return compilation.References
            .OfType<CompilationReference>()
            .Select(reference => reference.Compilation.AssemblyName)
            .OfType<string>()
            .Distinct(StringComparer.Ordinal)
            .Order(StringComparer.Ordinal)
            .ToList();
    }

    private static string ToRelativePath(string repositoryRoot, string projectPath) => Path.GetRelativePath(repositoryRoot, projectPath).Replace('\\', '/');
}
