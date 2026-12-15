using System.Runtime.CompilerServices;
using Digua.Extractor.CSharp.Collectors;
using Digua.Extractor.CSharp.Reader;
using Digua.Extractor.CSharp.Snapshot;

namespace Digua.Extractor.CSharp;

/// <summary>一次 extractor 執行：reader 讀專案，collector 把讀到的東西寫進 builder，builder 組成快照。</summary>
public static class ExtractionRun
{
    public static readonly ExtractorIdentity Identity = new("csharp-roslyn", "0.1.0");

    public static SnapshotDocument ExtractSnapshot(ExtractorRequest request)
    {
        var repositoryRoot = Path.GetFullPath(request.RepositoryRoot);
        var artifactsDirectory = Directory.CreateTempSubdirectory("digua-artifacts-").FullName;

        try
        {
            IProjectReader reader = new BuildReplayReader(artifactsDirectory);
            var readResult = reader.Read(repositoryRoot);
            var builder = new SnapshotBuilder();

            AddProjects(readResult.Projects, builder);

            if (readResult.Repository is not null)
            {
                Collect(readResult.Repository, builder);
            }

            return builder.Build(request.Revision, Identity);
        }
        finally
        {
            Directory.Delete(artifactsDirectory, recursive: true);
        }
    }

    private static void AddProjects(IReadOnlyList<ProjectResult> projects, SnapshotBuilder builder)
    {
        foreach (var project in projects)
        {
            var status = project.IsLoaded ? ProjectStatus.Analyzed : ProjectStatus.Skipped;
            var references = project.References.Count > 0 ? project.References : null;

            builder.AddProject(new ProjectEntry(project.RelativePath, project.AssemblyName, status, project.SkipReason, references));
        }
    }

    [MethodImpl(MethodImplOptions.NoInlining)]
    private static void Collect(CompiledRepository repository, SnapshotBuilder builder)
    {
        foreach (var collector in CollectorSet.Create(repository))
        {
            collector.Collect(repository, builder);
        }
    }
}
