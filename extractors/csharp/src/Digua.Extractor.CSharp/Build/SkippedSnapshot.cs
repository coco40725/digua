using Digua.Extractor.CSharp.Model;

namespace Digua.Extractor.CSharp.Build;

/// <summary>沒有任何專案 build 成功時的快照：只列出每個專案和略過的原因，不載入 Roslyn。</summary>
public static class SkippedSnapshot
{
    public static SnapshotDocument Create(string repositoryRoot, string revision, ExtractorIdentity identity, IReadOnlyList<BuildOutcome> outcomes)
    {
        var projects = outcomes
            .Select(outcome => new ProjectEntry(Path.GetRelativePath(repositoryRoot, outcome.ProjectPath).Replace('\\', '/'), null, ProjectStatus.Skipped, outcome.FailureReason ?? "build produced no compiler arguments"))
            .ToList();

        return new SnapshotDocument(1, revision, identity, projects, [], [], [], [], [], [], [], []);
    }
}
