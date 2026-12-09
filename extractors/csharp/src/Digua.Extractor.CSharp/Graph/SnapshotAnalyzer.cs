using Digua.Extractor.CSharp.Build;
using Digua.Extractor.CSharp.Model;
using Digua.Extractor.CSharp.Roslyn;
using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Graph;

/// <summary>把每個 build 成功的專案建成 Compilation、走訪，合成一份快照。</summary>
public static class SnapshotAnalyzer
{
    public static SnapshotDocument AnalyzeBuilds(string repositoryRoot, string revision, IReadOnlyList<BuildOutcome> outcomes)
    {
        var buffer = new GraphBuffer();
        var compilationsByProject = CompilationOrder.CreateCompilations(outcomes);
        var efCoreModel = EfCoreModel.Collect(compilationsByProject.Values);
        var httpBaseAddresses = HttpBaseAddresses.Collect(compilationsByProject.Values);
        var searchDefaultIndexes = SearchDefaultIndexes.Collect(compilationsByProject.Values);
        var stringValues = CreateStringValues(repositoryRoot, [.. compilationsByProject.Values]);
        var projects = outcomes.Select(outcome => AnalyzeOutcome(repositoryRoot, outcome, compilationsByProject, buffer, efCoreModel, httpBaseAddresses, searchDefaultIndexes, stringValues)).ToList();
        var analyzedAssemblies = projects
            .Where(project => project.Status == ProjectStatus.Analyzed && project.Assembly is not null)
            .Select(project => project.Assembly!)
            .ToHashSet(StringComparer.Ordinal);
        var edges = buffer.Edges
            .Where(edge => analyzedAssemblies.Contains(SymbolIds.FindAssemblyName(edge.To) ?? string.Empty))
            .OrderBy(edge => edge.From, StringComparer.Ordinal)
            .ThenBy(edge => edge.To, StringComparer.Ordinal)
            .ToList();
        var symbols = buffer.Symbols.OrderBy(symbol => symbol.Id, StringComparer.Ordinal).ToList();
        var externalCalls = buffer.ExternalCalls.OrderBy(call => call.From, StringComparer.Ordinal).ThenBy(call => call.Target, StringComparer.Ordinal).ToList();
        var schemaTables = EfCoreSchema.CollectTables(compilationsByProject.Values, repositoryRoot, efCoreModel);
        var graphqlFields = GraphqlFieldTypes.Collect(compilationsByProject.Values);
        var databaseKinds = DatabaseProviders.Collect(compilationsByProject.Values);

        return new SnapshotDocument(1, revision, ExtractionRun.Identity, projects, symbols, edges, buffer.DbAccess, buffer.Unresolved, externalCalls, schemaTables, graphqlFields, databaseKinds);
    }

    private static StringValueEvaluator CreateStringValues(string repositoryRoot, IReadOnlyList<Compilation> compilations)
    {
        var callers = new CallerIndex(compilations, repositoryRoot);
        var optionsSections = OptionsSections.Collect(compilations);
        var configuration = ConfigurationValues.Load(repositoryRoot);

        return new StringValueEvaluator(callers, optionsSections, configuration, compilations);
    }

    private static ProjectEntry AnalyzeOutcome(string repositoryRoot, BuildOutcome outcome, IReadOnlyDictionary<string, Compilation> compilationsByProject, GraphBuffer buffer, EfCoreModel efCoreModel, HttpBaseAddresses httpBaseAddresses, SearchDefaultIndexes searchDefaultIndexes, StringValueEvaluator stringValues)
    {
        var relativePath = Path.GetRelativePath(repositoryRoot, outcome.ProjectPath).Replace('\\', '/');

        if (!compilationsByProject.TryGetValue(outcome.ProjectPath, out var compilation))
        {
            return new ProjectEntry(relativePath, null, ProjectStatus.Skipped, outcome.FailureReason);
        }

        CompilationWalker.WalkCompilation(compilation, repositoryRoot, buffer, efCoreModel, httpBaseAddresses, searchDefaultIndexes, stringValues);

        return new ProjectEntry(relativePath, compilation.AssemblyName, ProjectStatus.Analyzed, null);
    }
}
