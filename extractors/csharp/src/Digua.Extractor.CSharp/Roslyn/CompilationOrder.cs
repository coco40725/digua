using Digua.Extractor.CSharp.Build;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;

namespace Digua.Extractor.CSharp.Roslyn;

/// <summary>依專案之間的引用順序建出每個專案的 Compilation，被引用的先建。</summary>
public static class CompilationOrder
{
    public static IReadOnlyDictionary<string, Compilation> CreateCompilations(IReadOnlyList<BuildOutcome> outcomes)
    {
        var pending = outcomes
            .Where(outcome => outcome.Build is { CompilerArguments.Count: > 0 })
            .Select(outcome => (outcome.ProjectPath, Arguments: CompilationFactory.ParseArguments(outcome.Build!)))
            .ToList();
        var projectAssemblyNames = pending.Select(project => FindAssemblyName(project.Arguments)).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var compilationsByAssembly = new Dictionary<string, Compilation>(StringComparer.OrdinalIgnoreCase);
        var compilationsByProject = new Dictionary<string, Compilation>(StringComparer.Ordinal);

        while (pending.Count > 0)
        {
            var ready = pending.Where(project => IsReady(project.Arguments, projectAssemblyNames, compilationsByAssembly)).ToList();
            var batch = ready.Count > 0 ? ready : pending;

            foreach (var (projectPath, arguments) in batch)
            {
                var compilation = CompilationFactory.Create(arguments, compilationsByAssembly);

                compilationsByAssembly[FindAssemblyName(arguments)] = compilation;
                compilationsByProject[projectPath] = compilation;
            }

            pending = pending.Except(batch).ToList();
        }

        return compilationsByProject;
    }

    private static bool IsReady(CSharpCommandLineArguments arguments, HashSet<string> projectAssemblyNames, Dictionary<string, Compilation> compilationsByAssembly)
    {
        return CompilationFactory.ListMissingReferenceNames(arguments)
            .All(referenceName => !projectAssemblyNames.Contains(referenceName) || compilationsByAssembly.ContainsKey(referenceName));
    }

    private static string FindAssemblyName(CSharpCommandLineArguments arguments)
    {
        return Path.GetFileNameWithoutExtension(arguments.OutputFileName ?? arguments.CompilationName ?? string.Empty);
    }
}
