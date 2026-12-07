using System.Runtime.CompilerServices;
using Digua.Extractor.CSharp.Build;
using Digua.Extractor.CSharp.Graph;
using Digua.Extractor.CSharp.Model;
using Digua.Extractor.CSharp.Roslyn;

namespace Digua.Extractor.CSharp;

/// <summary>一次 extractor 執行：找專案、build、載入 SDK 的 Roslyn、輸出快照。</summary>
public static class ExtractionRun
{
    public static readonly ExtractorIdentity Identity = new("csharp-roslyn", "0.1.0");

    public static SnapshotDocument ExtractSnapshot(ExtractorRequest request)
    {
        var repositoryRoot = Path.GetFullPath(request.RepositoryRoot);
        var artifactsDirectory = Directory.CreateTempSubdirectory("digua-artifacts-").FullName;

        try
        {
            var outcomes = ProjectDiscovery.FindProjects(repositoryRoot)
                .Select(projectPath => BuildReplay.RunBuild(projectPath, artifactsDirectory))
                .ToList();
            var roslynTargetsPath = outcomes.Select(outcome => outcome.Build?.RoslynTargetsPath).FirstOrDefault(path => !string.IsNullOrEmpty(path));

            if (roslynTargetsPath is null)
            {
                return SkippedSnapshot.Create(repositoryRoot, request.Revision, Identity, outcomes);
            }

            RoslynLoader.UseSdkRoslyn(roslynTargetsPath);

            return AnalyzeWithRoslyn(repositoryRoot, request.Revision, outcomes, artifactsDirectory);
        }
        finally
        {
            Directory.Delete(artifactsDirectory, recursive: true);
        }
    }

    [MethodImpl(MethodImplOptions.NoInlining)]
    private static SnapshotDocument AnalyzeWithRoslyn(string repositoryRoot, string revision, IReadOnlyList<BuildOutcome> outcomes, string artifactsDirectory)
    {
        AnalyzerProjects.CompileReferencedAnalyzers(outcomes, artifactsDirectory);

        return SnapshotAnalyzer.AnalyzeBuilds(repositoryRoot, revision, outcomes);
    }
}
